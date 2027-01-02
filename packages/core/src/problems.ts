/** What can be wrong with content. The admin turns a code into words an editor knows. */
export type ProblemCode =
  | 'required'
  | 'wrong-kind'
  | 'too-long'
  | 'too-many'
  | 'not-an-option'
  | 'bad-email'
  | 'bad-phone'
  | 'bad-link'
  | 'bad-image'
  | 'bad-file'
  | 'bad-date'
  | 'bad-time'
  | 'closes-before-opening'
  | 'out-of-range'
  | 'bad-slug'
  /** The item isn't on the website in this language. */
  | 'not-in-language'
  | 'file-not-visible'
  | 'unknown-type'
  | 'wrong-section'
  | 'wrong-id';

export interface Problem {
  /** Where it is, for example "fields.prices.0.price". */
  path: string;
  code: ProblemCode;
}

/** A value that is always safe to use, plus everything that was wrong with the original. */
export interface Parsed<T> {
  value: T;
  problems: Problem[];
}

/** Not `push(...more)`, because JavaScript stops with an error when there are very many. */
export const addAll = (problems: Problem[], more: readonly Problem[]): void => {
  for (const problem of more) problems.push(problem);
};

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
