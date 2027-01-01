/**
 * One page while someone works on it. It lives longer than a screen, so typing isn't
 * lost when they go to another page before it is saved.
 */
import { COLLECTIONS, newDraft, type Config, type Draft, type PreviewContent, type Problem, type Published, type Version } from '@lampion-cms/core';
import { doc, onSnapshot, type DocumentReference, type Firestore } from 'firebase/firestore';
import { changedParts, partsOf, problemsIn, same, valuesOf, withEdits, type Part, type Values } from './content.ts';
import { Conflict, NotWhatWasChecked, publishDraft, readHistory, readVersion, restoreVersion, saveEdits, undoPublishing, type Entry } from './store.ts';

export type Saving =
  | 'saved'
  /** Typed a moment ago, or on its way to the database. */
  | 'busy'
  /** No connection. Tries again by itself. */
  | 'waiting'
  /** Firebase refused it. Trying again won't help. */
  | 'refused'
  | 'conflict';

export interface PageState {
  loaded: boolean;
  saving: Saving;
  /** What the editor sees: the saved draft with their newest typing on top. */
  values: Values;
  /** What visitors see, or null when the page isn't on the website. */
  live: Values | null;
  publishedAt: Date | null;
  /** The version in the history that is on the website now. */
  version: string | null;
  changes: Part[];
  problems: Problem[];
  /** The parts that someone else changed too, with their version. */
  conflicts: { path: string; theirs: unknown }[];
}

const PAUSE = 800;
const RETRY = 5000;

export class Page {
  readonly name: string;
  readonly parts: Part[];
  readonly #db: Firestore;
  readonly #config: Config;
  readonly #uid: string;

  // `undefined` means: not loaded yet.
  #draft: Draft | null | undefined;
  #published: Published | null | undefined;
  #edits: Record<string, unknown> = {};
  #from: Record<string, unknown> = {};
  #conflicts: string[] = [];
  #saving: Saving = 'saved';
  #timer: ReturnType<typeof setTimeout> | undefined;
  #save: Promise<void> | undefined;
  #listeners = new Set<() => void>();
  #state: PageState;

  constructor(db: Firestore, config: Config, name: string, uid: string) {
    this.name = name;
    this.parts = partsOf(config, name);
    this.#db = db;
    this.#config = config;
    this.#uid = uid;
    this.#state = this.#read();
  }

  // ---------- For the screens ----------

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
        doc(this.#db, collection, this.name) as DocumentReference<T>,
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
        if (!draft || !this.#draft || draft.revision >= this.#draft.revision) this.#draft = draft;
      }),
      follow<Published>(COLLECTIONS.published, (published) => (this.#published = published)),
    ];
    return () => {
      for (const stop of stops) stop();
      clearTimeout(this.#timer);
    };
  }

  change(path: string, value: unknown): void {
    if (!(path in this.#edits)) this.#from[path] = this.#saved()[path];
    this.#edits[path] = value;
    if (this.#saving !== 'conflict') this.#saveIn(PAUSE);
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

  /** Publishes what the editor sees now. Throws when that isn't what is saved. */
  async publish(): Promise<string> {
    const seen = this.#state.values;
    await this.flush();
    if (this.hasUnsaved) throw new Error('Not saved.');
    if (!this.#draft || !same(seen, this.#state.values)) throw new NotWhatWasChecked();
    return publishDraft(this.#db, this.name, this.#uid, {
      revision: this.#draft.revision,
      isOnWebsite: this.#state.live !== null,
    });
  }

  /** What the website shows in a preview: the draft, also what isn't saved yet. */
  preview(): { id: string; data: PreviewContent } {
    const { type, section, audience, slug, title, description, fields, translations } = this.#content();
    return { id: this.name, data: { type, section, audience, slug, title, description, fields, translations } };
  }

  // ---------- History ----------

  history(count: number): Promise<Entry[]> {
    return readHistory(this.#db, this.name, count);
  }
  version(id: string): Promise<Version | null> {
    return readVersion(this.#db, this.name, id);
  }
  /** An old version replaces the draft, also changes that aren't published. */
  async restore(version: Version): Promise<void> {
    await this.flush();
    if (this.hasUnsaved) throw new Error('Not saved.');
    this.#draft = await restoreVersion(this.#db, this.#config, this.name, this.#uid, version, this.#draft?.revision ?? null);
    this.#changed();
  }
  undoPublishing(version: string): Promise<void> {
    return undoPublishing(this.#db, this.#config, this.name, this.#uid, version);
  }

  // ---------- Inside ----------

  #saved(): Values {
    return valuesOf(this.#config, this.name, this.#draft ?? null);
  }

  #forget(path: string): void {
    delete this.#edits[path];
    delete this.#from[path];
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
    if (!this.hasUnsaved) {
      this.#saving = 'saved';
      return this.#changed();
    }
    const sent = { ...this.#edits };
    this.#saving = 'busy';
    this.#changed();
    try {
      if (globalThis.navigator?.onLine === false) throw new Error('No connection.');
      const draft = await saveEdits(this.#db, this.#config, this.name, this.#uid, sent, this.#from);
      if (!this.#draft || draft.revision >= this.#draft.revision) this.#draft = draft;
      for (const path of Object.keys(sent)) {
        // Typed more while it was saving? Then that still has to be saved.
        if (this.#edits[path] === sent[path]) this.#forget(path);
        else this.#from[path] = sent[path];
      }
      if (this.hasUnsaved) this.#saveIn(PAUSE);
      else this.#saving = 'saved';
    } catch (error) {
      if (error instanceof Conflict) {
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
    const merged = withEdits(draft, this.#edits);
    return draft ? { ...draft, ...merged } : newDraft(this.#config, this.name, { uid: '', now: null }, merged);
  }

  #read(): PageState {
    const published = this.#published ?? null;
    const content = this.#content();
    const values = valuesOf(this.#config, this.name, content);
    const live = published && valuesOf(this.#config, this.name, published);
    const saved = this.#conflicts.length > 0 ? this.#saved() : {};
    return {
      loaded: this.#draft !== undefined && this.#published !== undefined,
      saving: this.#saving,
      values,
      live,
      publishedAt: (published?.publishedAt as { toDate(): Date } | undefined)?.toDate() ?? null,
      version: published?.version ?? null,
      changes: changedParts(this.parts, live ?? valuesOf(this.#config, this.name, null), values),
      problems: problemsIn(this.#config, this.name, content),
      conflicts: this.#conflicts.map((path) => ({ path, theirs: saved[path] })),
    };
  }
}

const REFUSED = new Set<unknown>(['permission-denied', 'unauthenticated', 'invalid-argument', 'resource-exhausted']);
