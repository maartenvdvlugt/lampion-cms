/** Everything that is open in this admin: the fixed pages, the lists, and items someone looked at. */
import { COLLECTIONS, inOrder, inTitleOrder, type Config, type Draft, type Published } from '@lampion-cms/core';
import { collection, doc, onSnapshot, query, where, type Firestore } from 'firebase/firestore';
import { isFixed, listsOf, pagesOf, same, type Place } from './content.ts';
import { Page } from './editing.ts';
import { publishOrder } from './store.ts';
import type { TellWebsite } from './tell-website.ts';

export interface Row {
  id: string;
  title: string;
  draft: Draft;
  live: Published | null;
}
export interface ListState {
  loaded: boolean;
  /** In the order of the website. What isn't published is in it too. */
  rows: Row[];
  bin: Row[];
  /** The order differs from the one on the website. */
  orderChanged: boolean;
}

/** All items of one type. */
export class ItemList {
  readonly type: string;
  readonly byHand: boolean;
  readonly #db: Firestore;
  readonly #config: Config;
  readonly #tellWebsite: TellWebsite;
  #drafts: Map<string, Draft> | undefined;
  #live: Map<string, Published> | undefined;
  #stored: string[] | undefined;
  /** The order someone is making, until it is published. */
  #moved: string[] | undefined;
  #listeners = new Set<() => void>();
  #state: ListState = { loaded: false, rows: [], bin: [], orderChanged: false };

  constructor(db: Firestore, config: Config, type: string, tellWebsite: TellWebsite) {
    this.#tellWebsite = tellWebsite;
    this.type = type;
    this.byHand = config.types[type]?.order === 'by hand';
    this.#db = db;
    this.#config = config;
  }

  readonly getState = (): ListState => this.#state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  watch(): () => void {
    const follow = <T>(name: string, use: (found: Map<string, T>) => void) =>
      onSnapshot(
        query(collection(this.#db, name), where('type', '==', this.type)),
        // Without this, "nothing there" from the browser's own copy would not be confirmed later.
        { includeMetadataChanges: true },
        (found) => {
          // Without a connection Firebase answers "nothing there", which isn't true.
          if (found.empty && found.metadata.fromCache) return;
          use(new Map(found.docs.map((one) => [one.id, one.data() as T])));
          this.#changed();
        },
        () => {},
      );
    const stops = [
      follow<Draft>(COLLECTIONS.drafts, (found) => (this.#drafts = found)),
      follow<Published>(COLLECTIONS.published, (found) => (this.#live = found)),
    ];
    if (this.byHand) {
      const order = doc(this.#db, COLLECTIONS.orders, this.type);
      stops.push(onSnapshot(order, { includeMetadataChanges: true }, (found) => {
        if (!found.exists() && found.metadata.fromCache) return;
        this.#stored = (found.data()?.ids as string[] | undefined) ?? [];
        this.#changed();
      }, () => {}));
    }
    return () => stops.forEach((stop) => stop());
  }

  /** True when another item on the website uses this address, now or in the past, in any language. */
  isTaken(slug: string, by: string): boolean {
    return [...(this.#live ?? [])].some(([id, { slugs }]) => id !== by && slugs.some((one) => one === slug || one.endsWith(`/${slug}`)));
  }

  move(id: string, step: -1 | 1): void {
    const ids = this.#state.rows.map((row) => row.id);
    const from = ids.indexOf(id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    this.#moved = ids.toSpliced(from, 1).toSpliced(to, 0, id);
    this.#changed();
  }
  undoOrder(): void {
    this.#moved = undefined;
    this.#changed();
  }
  async publishOrder(): Promise<void> {
    const ids = this.#state.rows.map((row) => row.id);
    await publishOrder(this.#db, this.#config, this.type, ids, this.#stored ?? []);
    this.#stored = ids;
    this.undoOrder();
    await this.#tellWebsite(this.type);
  }

  #changed(): void {
    this.#state = this.#read();
    for (const listener of this.#listeners) listener();
  }

  #read(): ListState {
    const { language } = this.#config.site;
    const all = [...(this.#drafts ?? [])].map(([id, draft]): Row => {
      const live = this.#live?.get(id) ?? null;
      return { id, title: draft.title, draft, live };
    });
    const order = this.#config.types[this.type]?.order;
    const shown = all.filter(({ draft }) => draft.deletedAt === null);
    const sorted = typeof order === 'object' ? inFieldOrder(shown, order.first) : inTitleOrder(shown, language);
    const inOrderOf = (ids: string[] | undefined) =>
      this.byHand ? inOrder(this.#config, this.type, sorted, { section: sorted[0]?.draft.section, ids: ids ?? [] }) : sorted;
    const rows = inOrderOf(this.#moved ?? this.#stored);
    const ids = (list: Row[]) => list.map(({ id }) => id);
    return {
      loaded: this.#drafts !== undefined && this.#live !== undefined && (!this.byHand || this.#stored !== undefined),
      rows,
      bin: inTitleOrder(all.filter(({ draft }) => draft.deletedAt !== null), language),
      orderChanged: this.#moved !== undefined && !same(ids(rows), ids(inOrderOf(this.#stored))),
    };
  }
}

/** The order the database gives the website. `sort` is the field in the config, made by packages/core. */
function inFieldOrder(rows: Row[], first: 'highest' | 'lowest'): Row[] {
  const compare = (a: Row, b: Row): number => {
    const [x, y] = [a.draft.sort, b.draft.sort];
    if (x === y || x === null || y === null) return a.id < b.id ? -1 : 1;
    // The database puts numbers before texts.
    return (typeof x === typeof y ? x < y : typeof x === 'number') ? -1 : 1;
  };
  // Without a date or number it can't be on the website yet. On top, so nobody forgets it.
  const isLoose = ({ draft }: Row) => Number(draft.sort === null);
  return rows.toSorted((a, b) => isLoose(b) - isLoose(a) || (first === 'highest' ? compare(b, a) : compare(a, b)));
}

export class Desk {
  /** The fixed pages. */
  readonly pages: Page[];
  readonly lists: ItemList[];
  readonly #items = new Map<string, Page>();
  readonly #watching = new Map<object, () => void>();
  readonly #make: (place: Place) => Page;
  readonly #listeners = new Set<() => void>();

  constructor(db: Firestore, config: Config, uid: string, tellWebsite: TellWebsite = async () => {}) {
    this.lists = listsOf(config).map((type) => new ItemList(db, config, type, tellWebsite));
    this.#make = (place) => {
      const list = this.list(place.type);
      const page = new Page(db, config, place, uid, (slug) => list?.isTaken(slug, place.id) ?? false, tellWebsite);
      page.subscribe(this.#changed);
      return page;
    };
    this.lists.forEach((list) => list.subscribe(this.#changed));
    this.pages = pagesOf(config).map((name) => this.#make({ id: name, type: name }));
  }

  /** Hears about every change in everything that is open. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
  readonly #changed = (): void => this.#listeners.forEach((listener) => listener());
  /** The items of a list that someone opened. */
  itemsOf(type: string): Page[] {
    return [...this.#items.values()].filter((page) => page.type === type);
  }

  list(type: string): ItemList | undefined {
    return this.lists.find((list) => list.type === type);
  }
  /** Always the same one for the same place, so typing isn't lost when someone goes to another screen. */
  page(place: Place): Page | undefined {
    if (isFixed(place)) return this.pages.find(({ id }) => id === place.id);
    const page = this.#items.get(place.id) ?? this.#make(place);
    this.#items.set(place.id, page);
    return page;
  }

  /** Follows the database until `stop`. Only what someone opened, because every item that is read counts. */
  watch(...what: (Page | ItemList | undefined)[]): void {
    for (const one of what) {
      if (!one || this.#watching.has(one)) continue;
      const stops = [one.watch()];
      if (one instanceof ItemList) {
        stops.push(one.subscribe(() => this.#items.forEach((page) => page.type === one.type && page.refresh())));
      }
      this.#watching.set(one, () => stops.forEach((stop) => stop()));
    }
  }
  stop(): void {
    this.#watching.forEach((stop) => stop());
    this.#watching.clear();
  }

  get hasUnsaved(): boolean {
    return this.#all.some((page) => page.hasUnsaved);
  }
  async save(): Promise<void> {
    await Promise.all(this.#all.map((page) => page.flush()));
  }
  get #all(): Page[] {
    return [...this.pages, ...this.#items.values()];
  }
}
