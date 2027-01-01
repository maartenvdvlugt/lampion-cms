/** The version of Lampion. `npm run release` changes it, here and in every package. */
export const VERSION = '0.9.0';

const PATTERN = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export const isVersion = (value: unknown): value is string => typeof value === 'string' && PATTERN.test(value);

/** Whether version `a` came before `b`. Both have to be a version, such as "1.4.0". */
export function isOlder(a: string, b: string): boolean {
  const [x, y] = [a, b].map((one) => one.split('.').map(Number)) as [number[], number[]];
  const i = x.findIndex((part, at) => part !== y[at]);
  return i >= 0 && x[i]! < y[i]!;
}
