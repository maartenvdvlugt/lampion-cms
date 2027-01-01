import { safeImageAddress, safeLink } from './links.ts';
import { isObject, type Problem } from './problems.ts';

/**
 * Where a photo or file is.
 *
 * - `upload`: in Firebase Storage. Needs the Blaze plan.
 * - `address`: part of the website itself ("/photos/shop.jpg") or an https address.
 *   Works on the free plan.
 */
export type Place = { source: 'upload'; path: string } | { source: 'address'; address: string };

export type Image = Place & {
  /** What is in the photo, for people who can't see it. */
  alt: string;
  /** True when the photo only decorates the page, so a description isn't needed. */
  decorative: boolean;
  width: number | null;
  height: number | null;
};

/** A file to download, such as a menu as PDF. */
export type Download = Place & {
  /** The words of the link. */
  label: string;
};

export const IMAGES = ['jpg', 'png', 'webp', 'avif', 'gif'];
export const DOWNLOADS = ['pdf'];

/** Must match the path and file names in firebase/storage.rules. */
const UPLOAD_PATH = new RegExp(
  `^media/([a-z][a-z0-9-]{0,39})/[A-Za-z0-9_-]{20,64}\\.(${[...IMAGES, ...DOWNLOADS].join('|')})$`,
);

/** The audience that may see an uploaded file, or null when the path isn't valid. */
export const audienceOfUpload = (path: string): string | null =>
  UPLOAD_PATH.exec(path)?.[1] ?? null;

/**
 * The address of an uploaded file that everyone may see. `server` is for Firebase's test version.
 * For a file in another audience this answers "no permission".
 */
export const uploadAddress = (bucket: string, path: string, server = 'https://firebasestorage.googleapis.com'): string =>
  `${server}/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media`;

/** A photo that is part of the website itself. Without uploads, an editor can choose from these. */
export interface WebsitePhoto {
  /** In the public folder of the website: "/photos/shop.jpg". */
  address: string;
  /** What is in the photo. The editor can change it for each page. */
  alt: string;
  width?: number;
  height?: number;
}

function parsePlace(
  raw: Record<string, unknown>,
  kinds: string[],
  safeAddress: (value: unknown) => string | null,
): Place | null {
  if (raw.source === 'upload' && typeof raw.path === 'string') {
    const kind = UPLOAD_PATH.exec(raw.path)?.[2];
    return kind !== undefined && kinds.includes(kind) ? { source: 'upload', path: raw.path } : null;
  }
  const address = raw.source === 'address' ? safeAddress(raw.address) : null;
  return address === null ? null : { source: 'address', address };
}

const size = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 20000
    ? value
    : null;

export function parseImage(raw: unknown, path: string, problems: Problem[]): Image | null {
  if (raw === null || raw === undefined) return null;
  const place = isObject(raw) ? parsePlace(raw, IMAGES, safeImageAddress) : null;
  if (!isObject(raw) || place === null) {
    problems.push({ path, code: 'bad-image' });
    return null;
  }
  return {
    ...place,
    alt: typeof raw.alt === 'string' ? raw.alt : '',
    decorative: raw.decorative === true,
    width: size(raw.width),
    height: size(raw.height),
  };
}

export function parseDownload(raw: unknown, path: string, problems: Problem[]): Download | null {
  if (raw === null || raw === undefined) return null;
  const webOnly = (value: unknown) =>
    typeof value === 'string' && /^(?:https?:|\/)/i.test(value) ? safeLink(value) : null;
  const place = isObject(raw) ? parsePlace(raw, DOWNLOADS, webOnly) : null;
  if (!isObject(raw) || place === null) {
    problems.push({ path, code: 'bad-file' });
    return null;
  }
  return { ...place, label: typeof raw.label === 'string' ? raw.label : '' };
}

/** Every uploaded file inside a piece of content, with the place where it is used. */
export function uploadsIn(value: unknown, at = 'fields'): { path: string; at: string }[] {
  if (Array.isArray(value)) return value.flatMap((part, i) => uploadsIn(part, `${at}.${i}`));
  if (!isObject(value)) return [];
  if (value.source === 'upload' && typeof value.path === 'string') {
    return audienceOfUpload(value.path) === null ? [] : [{ path: value.path, at }];
  }
  return Object.entries(value).flatMap(([key, part]) => uploadsIn(part, `${at}.${key}`));
}
