/** Uploaded photos and files, and the settings that go with them. No screens in here. */
import { allTranslations, COLLECTIONS, contentIn, languagesOf, parseFields, uploadsIn, type Config, type Content, type Draft, type Image, type WebsitePhoto } from '@lampion-cms/core';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { deleteObject, list, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { newCode } from './team.ts';

// ---------- Settings ----------

export interface Project {
  /** The plan of the Firebase project, as the owner says it is. Firebase doesn't tell. */
  plan: 'spark' | 'blaze';
  uploads: boolean;
}

export const watchProject = (db: Firestore, use: (project: Project) => void): (() => void) =>
  onSnapshot(
    doc(db, COLLECTIONS.settings, 'project'),
    (found) => {
      const plan = found.data()?.plan === 'blaze' ? 'blaze' : 'spark';
      use({ plan, uploads: plan === 'blaze' && found.data()?.uploads === true });
    },
    () => {},
  );
export const saveProject = (db: Firestore, project: Project): Promise<void> =>
  setDoc(doc(db, COLLECTIONS.settings, 'project'), project);

/** Fails when Firebase can't store files yet, or when its rules can't read who is on the team. */
export const checkStorage = (storage: FirebaseStorage): Promise<unknown> =>
  list(ref(storage, 'media/public'), { maxResults: 1 });

// ---------- Reading ----------

/** The kinds in `storage.rules`. */
const TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  pdf: 'application/pdf',
} as const;
export type Kind = keyof typeof TYPES;
export const MAX_SIZE = 5 * 1024 * 1024;

/** What an editor says about a file. */
export interface Words {
  name: string;
  /** What is in the photo. */
  alt: string;
  decorative: boolean;
}
export interface Upload extends Words {
  id: string;
  audience: string;
  kind: Kind;
  width: number | null;
  height: number | null;
  size: number;
}
export const pathOfUpload = ({ audience, id, kind }: Pick<Upload, 'audience' | 'id' | 'kind'>): string =>
  `media/${audience}/${id}.${kind}`;

/** The newest ones. `hasMore` when there are older ones too. */
export const watchUploads = (
  db: Firestore,
  count: number,
  use: (uploads: Upload[], hasMore: boolean) => void,
): (() => void) =>
  onSnapshot(
    query(collection(db, COLLECTIONS.media), orderBy('createdAt', 'desc'), limit(count + 1)),
    { includeMetadataChanges: true },
    (found) => {
      // Without a connection Firebase answers "nothing there", which isn't true.
      if (found.empty && found.metadata.fromCache) return;
      const all = found.docs.map((one) => ({ ...one.data(), id: one.id }) as Upload);
      use(all.slice(0, count), all.length > count);
    },
    () => {},
  );

/** What goes in the page when someone chooses this photo. */
export const imageFrom = (one: Upload | WebsitePhoto): Image =>
  'address' in one
    ? { source: 'address', address: one.address, alt: one.alt, decorative: false, width: one.width ?? null, height: one.height ?? null }
    : { source: 'upload', path: pathOfUpload(one), alt: one.alt, decorative: one.decorative, width: one.width, height: one.height };

/** The photos that the readers of a page may see. Without this, visitors could miss a photo. */
export const visibleIn = (audience: string) => (one: Pick<Upload, 'audience'>): boolean =>
  one.audience === 'public' || one.audience === audience;

// ---------- Making a photo ready ----------

export interface Ready {
  blob: Blob;
  kind: Kind;
  width: number | null;
  height: number | null;
}
/** What is wrong with a file, as a name in `t.media.problem`. */
export class BadFile extends Error {
  readonly reason: 'kind' | 'size';
  constructor(reason: 'kind' | 'size') {
    super(reason);
    this.reason = reason;
  }
}

/** Large enough for a sharp photo over the whole width of a screen. */
const MAX_SIDE = 2400;
export function fitted(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const kindOf = (type: string): Kind | undefined =>
  (Object.keys(TYPES) as Kind[]).find((kind) => TYPES[kind] === type);

/**
 * Makes a photo smaller, so the website stays fast and cheap. Drawing it again also removes what
 * a phone hides in it, such as the place where it was taken.
 */
export async function makeReady(file: File): Promise<Ready> {
  if (file.type === TYPES.pdf) {
    if (file.size > MAX_SIZE) throw new BadFile('size');
    // The browser only looks at the name. A PDF says what it is in its first bytes.
    if (!(await file.slice(0, 1024).text()).includes('%PDF-')) throw new BadFile('kind');
    return { blob: file, kind: 'pdf', width: null, height: null };
  }
  const image = document.createElement('img');
  const address = URL.createObjectURL(file);
  try {
    image.src = address;
    await image.decode();
    // Drawing a GIF again would stop its movement. GIFs don't come from a camera.
    if (file.type === TYPES.gif) {
      if (file.size > MAX_SIZE || Math.max(image.naturalWidth, image.naturalHeight) > MAX_SIDE) throw new BadFile('size');
      return { blob: file, kind: 'gif', width: image.naturalWidth, height: image.naturalHeight };
    }
    const size = fitted(image.naturalWidth, image.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), size);
    const paper = canvas.getContext('2d');
    if (!paper) throw new BadFile('kind');
    paper.imageSmoothingQuality = 'high';
    paper.drawImage(image, 0, 0, size.width, size.height);
    // Photos from a camera. Anything else can be see-through, which JPEG can't. Safari makes a PNG
    // when it can't make WebP.
    const wanted = /^image\/(jpe?g|hei[cf])$/.test(file.type) ? TYPES.jpg : TYPES.webp;
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, wanted, 0.85));
    const kind = blob && kindOf(blob.type);
    if (!blob || !kind) throw new BadFile('kind');
    if (blob.size > MAX_SIZE) throw new BadFile('size');
    return { blob, kind, ...size };
  } catch (error) {
    throw error instanceof BadFile ? error : new BadFile('kind');
  } finally {
    URL.revokeObjectURL(address);
  }
}

// ---------- Writing ----------

/** Asks for it, stores the file, and then what we know about it. */
export async function upload(
  storage: FirebaseStorage,
  db: Firestore,
  uid: string,
  audience: string,
  { blob, kind, width, height }: Ready,
  words: Words,
): Promise<Upload> {
  const one: Upload = {
    id: newCode(),
    audience,
    kind,
    name: words.name.trim().slice(0, 200),
    alt: words.decorative ? '' : words.alt.trim(),
    decorative: words.decorative,
    width,
    height,
    size: blob.size,
  };
  // storage.rules only lets a file through that was asked for here.
  const me = doc(db, COLLECTIONS.team, uid);
  await updateDoc(me, { upload: { id: one.id, audience, kind, at: serverTimestamp() } });
  await uploadBytes(ref(storage, pathOfUpload(one)), blob, {
    contentType: TYPES[kind],
    // A file never changes, so a browser can keep it.
    cacheControl: audience === 'public' ? 'public, max-age=31536000, immutable' : 'private, max-age=3600',
  });
  const { id, ...known } = one;
  const batch = writeBatch(db);
  batch.set(doc(db, COLLECTIONS.media, id), { ...known, createdAt: serverTimestamp(), createdBy: uid });
  batch.update(me, { upload: deleteField() });
  await batch.commit();
  return one;
}

/** Pages that already show the photo keep their own description. */
export const describeUpload = (db: Firestore, id: string, words: Partial<Words>): Promise<void> =>
  updateDoc(doc(db, COLLECTIONS.media, id), words);

/**
 * The uploaded files that a page really shows, in every language. Not from the list in `files`: who
 * writes around the admin can put anything in there, and then a photo in use would be deleted.
 */
function filesIn(config: Config, item: Content & Partial<Pick<Draft, 'resting'>>): string[] {
  const type = Object.hasOwn(config.types, item.type) ? config.types[item.type] : undefined;
  // The developer removed this type. Better too careful, because deleting is for good.
  if (!type) return uploadsIn([item.fields, allTranslations(item)]).map(({ path }) => path);
  return languagesOf(config).flatMap((language) => uploadsIn(parseFields(type.fields, contentIn(config, type, item, language).fields).value).map(({ path }) => path));
}

/**
 * The pages that use a file, on the website or in a draft. Not the old versions in the history.
 * Reads every page, which is fine for something that only an owner does now and then.
 */
export async function usesOf(db: Firestore, config: Config, path: string): Promise<Pick<Draft, 'title' | 'type'>[]> {
  const found = new Map<string, Draft>();
  for (const name of [COLLECTIONS.published, COLLECTIONS.drafts]) {
    for (const one of (await getDocs(collection(db, name))).docs) {
      const item = one.data() as Draft;
      if (filesIn(config, item).includes(path)) found.set(one.id, item);
    }
  }
  return [...found.values()];
}

export class StillUsed extends Error {}

/** For good. Only owners can. */
export async function deleteUpload(storage: FirebaseStorage, db: Firestore, config: Config, one: Upload): Promise<void> {
  const path = pathOfUpload(one);
  // Someone may have used it since the screen was opened.
  if ((await usesOf(db, config, path)).length > 0) throw new StillUsed();
  await deleteObject(ref(storage, path)).catch((error: unknown) => {
    // An earlier try got halfway.
    if ((error as { code?: unknown }).code !== 'storage/object-not-found') throw error;
  });
  await deleteDoc(doc(db, COLLECTIONS.media, one.id));
}
