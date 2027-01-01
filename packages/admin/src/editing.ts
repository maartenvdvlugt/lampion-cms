/**
 * One page while someone works on it. It lives longer than a screen, so typing isn't
 * lost when they go to another page before it is saved.
 */
import { COLLECTIONS, isIn, MAX_SLUG, newDraft, slugFrom, type Config, type Draft, type PreviewContent, type Published, type Version, type What } from '@lampion-cms/core';
import { doc, onSnapshot, type DocumentReference, type Firestore } from 'firebase/firestore';
import { changesOf, hasOpenFiles, partsOf, problemsIn, same, valuesOf, withAllEdits, type Changes, type PageProblem, type Part, type Place, type Values } from './content.ts';
import type { TellWebsite } from './tell-website.ts';
import { Conflict, Gone, NotWhatWasChecked, publishDraft, readHistory, readVersion, restoreVersion, saveEdits, setInBin, takeOff, undoPublishing, wasReplaced, type Entry } from './store.ts';
import { solvedIn, tipsIn, type Tip } from './tips.ts';
import { canPublish, inLanguage, splitPath } from './translating.ts';

export type Saving =
  | 'saved'
  /** Typed a moment ago, or on its way to the database. */
  | 'busy'
  /** No connection. Tries again by itself. */
  | 'waiting'
  /** Firebase refused it. Trying again won't help. */
  | 'refused'
  | 'conflict'
  /** Someone deleted it for good. What was typed here is gone too. */
  | 'deleted';

export interface PageState extends Changes {
  loaded: boolean;
  saving: Saving;
  /** What the editor sees: the saved draft with their newest typing on top. */
  values: Values;
  /** What visitors see, or null when the page isn't on the website. */
  live: Values | null;
  publishedAt: Date | null;
  /** The version in the history that is on the website now. */
  version: string | null;
  /** In the main language. */
  problems: PageProblem[];
  /** True for a new item without a letter in it. Nothing is stored yet. */
  isNew: boolean;
  inBin: boolean;
  /** It isn't for everyone, but has uploads that are. */
  hasOpenFiles: boolean;
  /** The parts that someone else changed too, with their version. */
  conflicts: { path: string; theirs: unknown }[];
  /** What would help more visitors. Never stops publishing. */
  tips: Tip[];
  /** How many tips are solved here, while the page on the website still has them. */
  solved: number;
}

const PAUSE = 800;
const RETRY = 5000;

export class Page {
  readonly id: string;
  /** The name in lampion.config.ts. */
  readonly type: string;
  readonly parts: Part[];
  readonly #db: Firestore;
  readonly #config: Config;
  readonly #uid: string;
  /** True when something else on the website has this address. */
  readonly #isTaken: (slug: string) => boolean;
  readonly #tellWebsite: TellWebsite;

  // `undefined` means: not loaded yet.
  #draft: Draft | null | undefined;
  #published: Published | null | undefined;
  /** True after the database had it. When it is missing later, someone deleted it. */
  #wasThere = false;
  #edits: Record<string, unknown> = {};
  #from: Record<string, unknown> = {};
  #conflicts: string[] = [];
  #saving: Saving = 'saved';
  #timer: ReturnType<typeof setTimeout> | undefined;
  #save: Promise<void> | undefined;
  #listeners = new Set<() => void>();
  #state: PageState;

  constructor(db: Firestore, config: Config, place: Place, uid: string, isTaken: (slug: string) => boolean = () => false, tellWebsite: TellWebsite = async () => {}) {
    this.id = place.id;
    this.type = place.type;
    this.parts = partsOf(config, place.type);
    this.#isTaken = isTaken;
    this.#tellWebsite = tellWebsite;
    this.#db = db;
    this.#config = config;
    this.#uid = uid;
    this.#state = this.#read();
  }

  // ---------- For the screens ----------

  /** Who may see it on the website. */
  get audience(): string {
    return (this.#edits.audience as string | undefined) ?? this.#draft?.audience ?? this.#config.types[this.type]?.audience ?? 'public';
  }

  get state(): PageState {
    return this.#state;
  }
  readonly getState = (): PageState => this.#state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Follows the page in the database. Gives back how to stop. */
  watch(): () => void {
    const follow = <T>(collection: string, use: (data: T | null) => void) =>
      onSnapshot(
        doc(this.#db, collection, this.id) as DocumentReference<T>,
        // Without this, "nothing there" from the browser's own copy would not be confirmed later.
        { includeMetadataChanges: true },
        (found) => {
          // Without a connection Firebase answers "nothing there", which isn't true.
          if (!found.exists() && found.metadata.fromCache) return;
          use(found.data() ?? null);
          this.#changed();
        },
        // Happens when someone is removed from the team. The admin closes itself then.
        () => {},
      );
    const stops = [
      follow<Draft>(COLLECTIONS.drafts, (draft) => {
        if (!draft && this.#wasThere) return this.#end();
        if (!draft || !this.#draft || draft.revision >= this.#draft.revision) this.#draft = draft;
        if (!draft) return;
        this.#wasThere = true;
        if (this.#saving === 'deleted') this.#saving = 'saved';
      }),
      follow<Published>(COLLECTIONS.published, (published) => (this.#published = published)),
    ];
    return () => {
      for (const stop of stops) stop();
      clearTimeout(this.#timer);
    };
  }

  change(path: string, value: unknown): void {
    if (this.#saving === 'deleted') return;
    if (!(path in this.#edits)) this.#from[path] = this.#saved()[path];
    const before = this.#state.values;
    this.#edits[path] = value;
    const place = splitPath(path);
    if ((place?.path ?? path) === 'title') this.#followTitle(before, String(value ?? ''), place?.language);
    if (this.#saving !== 'conflict') this.#saveIn(PAUSE);
    this.#changed();
  }

  /** The address follows the title, until the item is on the website or someone chose another address. */
  #followTitle(before: Values, title: string, other?: string): void {
    const live = this.#published ?? null;
    if (live !== null && (other === undefined || isIn(this.#config, live, other))) return;
    if (!this.parts.some(({ path }) => path === 'slug')) return;
    const language = other ?? this.#config.site.language;
    const at = (path: string) => (other === undefined ? path : inLanguage(other, path));
    const old = String(before[at('slug')] ?? '');
    const made = slugFrom(String(before[at('title')] ?? ''), language);
    if (old !== '' && old.replace(/-\d+$/, '') !== made && old !== made) return;
    const next = slugFrom(title, language);
    let slug = next;
    for (let copy = 2; slug !== '' && this.#isTaken(slug); copy++) slug = `${next.slice(0, MAX_SLUG - 4)}-${copy}`;
    if (slug !== old) this.change(at('slug'), slug);
  }

  /** Something outside this page changed, such as which addresses are taken. */
  refresh(): void {
    this.#changed();
  }

  /** Back to what is on the website. */
  undo(path: string): void {
    if (this.#state.live) this.change(path, this.#state.live[path]);
  }

  /** Ends a conflict: either their version stays, or ours goes over it. */
  resolve(path: string, keep: 'mine' | 'theirs'): void {
    if (keep === 'theirs') this.#forget(path);
    else this.#from[path] = this.#saved()[path];
    this.#conflicts = this.#conflicts.filter((other) => other !== path);
    if (this.#conflicts.length === 0) this.#saveIn(0);
    this.#changed();
  }

  get hasUnsaved(): boolean {
    return Object.keys(this.#edits).length > 0;
  }

  /** Saves now instead of after a pause. Ends when everything is saved, or when that failed. */
  async flush(): Promise<void> {
    await this.#save;
    while (this.hasUnsaved && this.#conflicts.length === 0) {
      clearTimeout(this.#timer);
      await this.#saveNow();
      if (this.#saving !== 'busy') break;
    }
  }

  /** Publishes what the editor sees now, in these languages. Throws when that isn't what is saved. */
  async publish(what: Required<What> = { main: true, translations: this.#state.languages.filter(canPublish).map(({ language }) => language) }): Promise<string> {
    const seen = this.#state.values;
    await this.flush();
    if (this.hasUnsaved) throw new Error('Not saved.');
    if (!this.#draft || !same(seen, this.#state.values)) throw new NotWhatWasChecked();
    const before = this.#published;
    const version = await publishDraft(this.#db, this.#config, this.id, this.#uid, {
      revision: this.#draft.revision,
      isOnWebsite: this.#state.live !== null,
    }, what);
    await this.#tell(before);
    return version;
  }

  /** What the website shows in a preview: the draft, also what isn't saved yet. */
  preview(): { id: string; data: PreviewContent } {
    const { type, section, audience, slug, title, searchTitle, description, fields, translations } = this.#content();
    return { id: this.id, data: { type, section, audience, slug, title, searchTitle, description, fields, translations } };
  }

  // ---------- Only for an item of a list ----------

  async takeOff(): Promise<void> {
    const before = this.#published;
    await takeOff(this.#db, this.id);
    await this.#tell(before);
  }
  async setInBin(inBin: boolean): Promise<void> {
    await this.flush();
    if (this.hasUnsaved) throw new Error('Not saved.');
    const before = this.#published;
    this.#draft = await setInBin(this.#db, this.#config, this.id, this.#uid, inBin);
    this.#changed();
    if (inBin) await this.#tell(before);
  }

  // ---------- History ----------

  history(count: number): Promise<Entry[]> {
    return readHistory(this.#db, this.id, count);
  }
  version(id: string): Promise<Version | null> {
    return readVersion(this.#db, this.id, id);
  }
  /** An old version replaces the draft, also changes that aren't published. */
  async restore(version: Version): Promise<void> {
    await this.flush();
    if (this.hasUnsaved) throw new Error('Not saved.');
    this.#draft = await restoreVersion(this.#db, this.#config, this.id, this.#uid, version, this.#draft?.revision ?? null);
    this.#changed();
  }
  /** Whether visitors saw another version right before this one. */
  async canUndoPublishing(): Promise<boolean> {
    const [, before] = await this.history(2);
    return before !== undefined && !!this.#published && wasReplaced(before.version, this.#published);
  }
  async undoPublishing(version: string): Promise<void> {
    const before = this.#published;
    await undoPublishing(this.#db, this.#config, this.id, this.#uid, version);
    await this.#tell(before);
  }

  // ---------- Inside ----------

  /** With the addresses from before too: visitors shouldn't find the old page there. */
  #tell(before: Published | null | undefined): Promise<void> {
    return this.#tellWebsite(this.type, [...new Set([...(before?.slugs ?? []), ...(this.#published?.slugs ?? [])])]);
  }

  #saved(): Values {
    return valuesOf(this.#config, this.type, this.#draft ?? null);
  }

  #forget(path: string): void {
    delete this.#edits[path];
    delete this.#from[path];
  }

  /** It was deleted for good. Nothing that is still open here may bring it back. */
  #end(): void {
    clearTimeout(this.#timer);
    this.#draft = null;
    this.#edits = {};
    this.#from = {};
    this.#conflicts = [];
    this.#saving = 'deleted';
  }

  #saveIn(wait: number): void {
    clearTimeout(this.#timer);
    this.#saving = 'busy';
    this.#timer = setTimeout(() => void this.#saveNow(), wait);
  }

  /** One at a time, because two saves at once would look like two people. */
  #saveNow(): Promise<void> {
    return (this.#save ??= this.#saveOnce().finally(() => (this.#save = undefined)));
  }

  async #saveOnce(): Promise<void> {
    if (this.#saving === 'deleted') return;
    if (!this.hasUnsaved) {
      this.#saving = 'saved';
      return this.#changed();
    }
    const sent = { ...this.#edits };
    this.#saving = 'busy';
    this.#changed();
    try {
      if (globalThis.navigator?.onLine === false) throw new Error('No connection.');
      const draft = await saveEdits(this.#db, this.#config, this, this.#uid, sent, this.#from, !this.#draft && !this.#wasThere);
      if (!this.#draft || draft.revision >= this.#draft.revision) this.#draft = draft;
      for (const path of Object.keys(sent)) {
        // Typed more while it was saving? Then that still has to be saved.
        if (this.#edits[path] === sent[path]) this.#forget(path);
        else this.#from[path] = sent[path];
      }
      if (this.hasUnsaved) this.#saveIn(PAUSE);
      else this.#saving = 'saved';
    } catch (error) {
      if (error instanceof Gone) {
        this.#end();
      } else if (error instanceof Conflict) {
        this.#conflicts = error.paths;
        this.#saving = 'conflict';
      } else if (REFUSED.has((error as { code?: unknown }).code)) {
        this.#saving = 'refused';
      } else {
        this.#saveIn(RETRY);
        this.#saving = 'waiting';
      }
    }
    this.#changed();
  }

  #changed(): void {
    this.#state = this.#read();
    for (const listener of this.#listeners) listener();
  }

  /** The draft with the newest typing on top. */
  #content(): Draft {
    const draft = this.#draft ?? null;
    const merged = withAllEdits(this.#config, this.type, draft, this.#edits);
    return draft ? { ...draft, ...merged } : newDraft(this.#config, this.type, { uid: '', now: null }, merged);
  }

  #read(): PageState {
    const published = this.#published ?? null;
    const content = this.#content();
    const values = valuesOf(this.#config, this.type, content);
    const changes = changesOf(this.#config, this, content, published);
    const live = published && valuesOf(this.#config, this.type, published);
    const saved = this.#conflicts.length > 0 ? this.#saved() : {};
    const tips = tipsIn(this.#config, this.type, content);
    return {
      loaded: this.#draft !== undefined && this.#published !== undefined,
      saving: this.#saving,
      values,
      live,
      publishedAt: (published?.publishedAt as { toDate(): Date } | undefined)?.toDate() ?? null,
      version: published?.version ?? null,
      ...changes,
      languages: changes.languages.map((one) =>
        one.slug !== content.slug && this.#isTaken(String(one.slug))
          ? { ...one, problems: [...one.problems, { path: 'slug', code: 'slug-taken' as const }] }
          : one,
      ),
      problems: [
        ...problemsIn(this.#config, this.id, content),
        ...(content.slug !== null && this.#isTaken(content.slug) ? [{ path: 'slug', code: 'slug-taken' as const }] : []),
      ],
      isNew: !this.#draft && !this.hasUnsaved,
      inBin: (this.#draft?.deletedAt ?? null) !== null,
      hasOpenFiles: hasOpenFiles(content),
      conflicts: this.#conflicts.map((path) => ({ path, theirs: saved[path] })),
      tips,
      solved: published ? solvedIn(tipsIn(this.#config, this.type, published), tips) : 0,
    };
  }
}

const REFUSED = new Set<unknown>(['permission-denied', 'unauthenticated', 'invalid-argument', 'resource-exhausted']);
