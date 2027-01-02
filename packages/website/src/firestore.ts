/**
 * Reads published content straight from Firestore's own web address, with `fetch`.
 *
 * There is no key. So Firebase treats the website as any visitor, and the security rules keep
 * everything back that isn't public. Only `forMember` reads more, with the login of one visitor.
 * Without the Firebase package, a framework such as Next.js can remember each answer and knows
 * when to ask again.
 */
import { COLLECTIONS, isObject } from '@lampion-cms/core';

/** One stored document, still unchecked. Read `data` with `parseItem`. */
export interface Stored {
  id: string;
  data: Record<string, unknown>;
}

/** `type` is the type of content that the answer depends on. Start from `headers` when you add one. */
export type RequestOptions = (type: string, headers: Record<string, string>) => RequestInit;

export interface Database {
  projectId: string;
  /** Only for Firebase's test version, such as "http://127.0.0.1:8080". */
  server: string | undefined;
  /** More options for each `fetch`. */
  request: RequestOptions;
  /** Who may see what is asked for. The rules refuse every question without this. */
  audience: string;
  /** Proof of who is asking, from Firebase's login. Undefined for a visitor who isn't logged in. */
  token: string | undefined;
}

type Filter = { fieldFilter: { field: { fieldPath: string }; op: string; value: Value } };
/** How Firestore writes a value: `{ stringValue: 'Hello' }`. */
type Value = Record<string, unknown>;

export interface Question {
  type: string;
  /** Any of these, in `slugs`. */
  slugs?: readonly string[];
  /** Only these parts, when a whole document isn't needed. */
  only?: readonly string[];
  sort?: 'ASCENDING' | 'DESCENDING';
  limit?: number;
  after?: Stored;
}

const text = (value: string): Value => ({ stringValue: value });
const list = (values: readonly string[]): Value => ({ arrayValue: { values: values.map(text) } });

const documents = ({ projectId }: Database) => `projects/${projectId}/databases/(default)/documents`;
const addressOf = (database: Database) =>
  `${database.server ?? 'https://firestore.googleapis.com'}/v1/${documents(database)}`;

/** Finds published items for one audience. */
export async function findPublished(database: Database, question: Question): Promise<Stored[]> {
  const { type, slugs, only, sort, limit, after } = question;
  const nameOf = (one: string): Value => ({ referenceValue: `${documents(database)}/${COLLECTIONS.published}/${one}` });
  const is = (fieldPath: string, value: Value, op = 'EQUAL'): Filter => ({ fieldFilter: { field: { fieldPath }, op, value } });
  const query = {
    from: [{ collectionId: COLLECTIONS.published }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [
          is('audience', text(database.audience)),
          is('type', text(type)),
          ...(slugs === undefined ? [] : [is('slugs', list(slugs), 'ARRAY_CONTAINS_ANY')]),
        ],
      },
    },
    ...(only && { select: { fields: only.map((fieldPath) => ({ fieldPath })) } }),
    ...(sort && { orderBy: ['sort', '__name__'].map((fieldPath) => ({ field: { fieldPath }, direction: sort })) }),
    ...(limit !== undefined && { limit }),
    ...(after && { startAt: { values: [write(after.data.sort), nameOf(after.id)], before: false } }),
  };
  const answer = await ask(database, type, ':runQuery', JSON.stringify({ structuredQuery: query }));
  const rows: unknown = await answer.json();
  return (Array.isArray(rows) ? rows : []).flatMap((row: unknown) => {
    const found = isObject(row) ? row.document : undefined;
    return isObject(found) && typeof found.name === 'string'
      ? [{ id: found.name.slice(found.name.lastIndexOf('/') + 1), data: readMap(found.fields) }]
      : [];
  });
}

/** One published item. Null when there is none, or when this visitor may not see it: the rules don't say which. */
export async function findOne(database: Database, type: string, id: string): Promise<Stored | null> {
  // Anything else could make another address of it.
  if (!/^[\w-]{1,64}$/.test(id)) return null;
  const answer = await ask(database, type, `/${COLLECTIONS.published}/${id}`, null, [403, 404]);
  if (!answer.ok) return null;
  const found: unknown = await answer.json();
  return isObject(found) ? { id, data: readMap(found.fields) } : null;
}

/** The order that an editor made by hand, or null. */
export async function findOrder(database: Database, type: string): Promise<Record<string, unknown> | null> {
  const answer = await ask(database, type, `/${COLLECTIONS.orders}/${type}`, null, [404]);
  if (answer.status === 404) return null;
  const found: unknown = await answer.json();
  return isObject(found) ? readMap(found.fields) : null;
}

/** This visitor may not see it: not a member, not any more, or a login that is too old. */
export class NotForYou extends Error {}

async function ask(database: Database, type: string, path: string, body: string | null, fine: number[] = []): Promise<Response> {
  const headers: Record<string, string> = body === null ? {} : { 'Content-Type': 'application/json' };
  const { token } = database;
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  const answer = await fetch(addressOf(database) + path, {
    method: body === null ? 'GET' : 'POST',
    headers,
    body,
    // Nothing may keep an answer for one visitor and give it to another.
    ...(token === undefined ? database.request(type, headers) : { cache: 'no-store' as const }),
  });
  if (answer.ok || fine.includes(answer.status)) return answer;
  if (token !== undefined && (answer.status === 401 || answer.status === 403)) throw new NotForYou();
  const why =
    answer.status === 403 ? 'The security rules refused it. Did you put them in this Firebase project? See "Set up Firebase" in the docs of Lampion.'
    : answer.status === 404 ? `There is no Firestore database in the project "${database.projectId}". Check the projectId, and that you created the database.`
    : answer.status === 429 ? 'The free use of Firestore for today may be finished.'
    // Firestore says in its own words which index is missing, with a link to make it.
    : (await answer.text()).slice(0, 600);
  throw new Error(`Lampion couldn't read "${type}" from Firestore (${answer.status}). ${why}`);
}

/** From how Firestore writes a value to an ordinary one. A time becomes text, such as "2027-01-31T09:00:00Z". */
function readValue(raw: unknown): unknown {
  if (!isObject(raw)) return null;
  const [kind, value] = Object.entries(raw)[0] ?? [];
  switch (kind) {
    case 'stringValue':
    case 'booleanValue':
    case 'timestampValue':
      return value;
    case 'integerValue':
    case 'doubleValue':
      return Number(value);
    case 'arrayValue':
      return isObject(value) && Array.isArray(value.values) ? value.values.map(readValue) : [];
    case 'mapValue':
      return readMap(isObject(value) ? value.fields : undefined);
    default:
      // Nothing, or a kind that Lampion never stores.
      return null;
  }
}
const readMap = (fields: unknown): Record<string, unknown> =>
  Object.fromEntries(Object.entries(isObject(fields) ? fields : {}).map(([name, value]) => [name, readValue(value)]));

/** Only for what a list is sorted by: text, a number or nothing. */
const write = (value: unknown): Value =>
  typeof value === 'string' ? text(value) : typeof value === 'number' ? { doubleValue: value } : { nullValue: null };
