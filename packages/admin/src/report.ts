/**
 * The tips for the whole website, for the screen "Accessibility".
 *
 * The free plan of Firebase has a limit for reading. So the fixed pages, which the admin has
 * already, are always in here. The items of a list are only read when someone opens the screen,
 * once until the admin is opened again, and in steps.
 */
import { COLLECTIONS, type Config, type Draft, type Published } from '@lampion-cms/core';
import { collection, getDocsFromServer, limit, query, startAfter, where, type Firestore, type QueryDocumentSnapshot } from 'firebase/firestore';
import type { Place } from './content.ts';
import type { Desk } from './desk.ts';
import type { Page } from './editing.ts';
import { solvedIn, tipsIn, type Tip } from './tips.ts';

/** How many items of a list are read at a time. */
export const STEP = 100;

export interface PageTips {
  place: Place;
  /** Of an item. Empty for a fixed page. */
  title: string;
  tips: Tip[];
  /** Solved, but not on the website yet. */
  solved: number;
}
export interface ListCheck {
  type: string;
  state: 'waiting' | 'reading' | 'done' | 'failed';
  /** How many items are checked. */
  count: number;
  hasMore: boolean;
}
export interface ReportState {
  loaded: boolean;
  /** Only what has a tip, or had one until just now. */
  pages: PageTips[];
  lists: ListCheck[];
  /** How many tips there are in everything that is checked. */
  count: number;
}

interface Found {
  drafts: Map<string, Draft>;
  last: QueryDocumentSnapshot | undefined;
  state: ListCheck['state'];
  hasMore: boolean;
}

export class Report {
  readonly #db: Firestore;
  readonly #config: Config;
  readonly #desk: Desk;
  readonly #found = new Map<string, Found>();
  readonly #listeners = new Set<() => void>();
  /** An item that didn't change isn't checked again. */
  readonly #known = new WeakMap<object, Tip[]>();
  #state: ReportState | undefined;

  constructor(db: Firestore, config: Config, desk: Desk) {
    this.#db = db;
    this.#config = config;
    this.#desk = desk;
  }

  readonly getState = (): ReportState => (this.#state ??= this.#read());
  readonly subscribe = (listener: () => void): (() => void) => {
    const stop = this.#desk.subscribe(() => {
      this.#state = undefined;
      listener();
    });
    this.#listeners.add(listener);
    // Something may have changed while nobody was listening.
    this.#state = undefined;
    return () => {
      stop();
      this.#listeners.delete(listener);
    };
  };

  /** Reads the lists that aren't read yet. */
  checkLists(): void {
    for (const list of this.#desk.lists) {
      const { state = 'waiting' } = this.#found.get(list.type) ?? {};
      if (!list.getState().loaded && (state === 'waiting' || state === 'failed')) void this.readMore(list.type);
    }
  }

  async readMore(type: string): Promise<void> {
    const found = this.#found.get(type) ?? { drafts: new Map<string, Draft>(), last: undefined, state: 'waiting' as const, hasMore: false };
    if (found.state === 'reading') return;
    this.#set(type, { ...found, state: 'reading' });
    try {
      const after = found.last ? [startAfter(found.last)] : [];
      // Not from the browser's own copy: without a connection that is empty, and looks like "no tips".
      const { docs } = await getDocsFromServer(query(collection(this.#db, COLLECTIONS.drafts), where('type', '==', type), ...after, limit(STEP)));
      const drafts = new Map([...found.drafts, ...docs.map((one) => [one.id, one.data() as Draft] as const)]);
      this.#set(type, { drafts, last: docs.at(-1) ?? found.last, state: 'done', hasMore: docs.length === STEP });
    } catch {
      this.#set(type, { ...found, state: 'failed' });
    }
  }

  #set(type: string, found: Found): void {
    this.#found.set(type, found);
    this.#state = undefined;
    this.#listeners.forEach((listener) => listener());
  }

  #tipsOf(type: string, content: Draft | Published): Tip[] {
    const tips = this.#known.get(content) ?? tipsIn(this.#config, type, content);
    this.#known.set(content, tips);
    return tips;
  }

  #read(): ReportState {
    const pages: PageTips[] = this.#desk.pages.map(fromPage);
    const lists = this.#desk.lists.map((list): ListCheck => {
      const { type } = list;
      const items = new Map<string, PageTips>();
      const open = list.getState();
      const found = this.#found.get(type);
      const rows = open.loaded
        ? open.rows
        : [...(found?.drafts ?? [])].filter(([, { deletedAt }]) => deletedAt === null).map(([id, draft]) => ({ id, draft, live: null }));
      for (const { id, draft, live } of rows) {
        const tips = this.#tipsOf(type, draft);
        items.set(id, { place: { id, type }, title: draft.title, tips, solved: live ? solvedIn(this.#tipsOf(type, live), tips) : 0 });
      }
      // What someone opened is newer, also what isn't saved yet.
      for (const page of this.#desk.itemsOf(type)) {
        if (!page.state.loaded) continue;
        if (page.state.isNew || page.state.inBin) items.delete(page.id);
        else items.set(page.id, fromPage(page));
      }
      pages.push(...items.values());
      return {
        type,
        state: open.loaded ? 'done' : (found?.state ?? 'waiting'),
        count: items.size,
        hasMore: !open.loaded && (found?.hasMore ?? false),
      };
    });
    return {
      loaded: this.#desk.pages.every((page) => page.state.loaded),
      pages: pages.filter(({ tips, solved }) => tips.length > 0 || solved > 0),
      lists,
      count: pages.reduce((sum, { tips }) => sum + tips.length, 0),
    };
  }
}

const fromPage = ({ id, type, state }: Page): PageTips => ({
  place: { id, type },
  title: String(state.values.title ?? ''),
  tips: state.loaded ? state.tips : [],
  solved: state.loaded ? state.solved : 0,
});
