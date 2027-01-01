/**
 * A date with a time is stored as the clock on the wall shows it: "2027-05-01T19:30".
 * So a concert at half past seven stays at half past seven, also when the clock changes.
 * To know which moment that is in the world, you need the time zone of the website.
 */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // 30 February would silently become 2 March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export const isDateTime = (value: string): boolean =>
  /^.{10}T(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value) && isDate(value.slice(0, 10));

/** How far the clock in a time zone is ahead of UTC at a moment, in milliseconds. */
function ahead(time: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(time);
  const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - time;
}

/**
 * The moment in the world, for example to leave out events that are over.
 * A time that is skipped when the clock goes forward becomes an hour later.
 */
export function momentOf(dateTime: string, timeZone: string): Date {
  const asUtc = new Date(`${dateTime}:00Z`).getTime();
  // The day before and the day after, because the clock can change in between.
  const DAY = 86_400_000;
  const [before, after] = [ahead(asUtc - DAY, timeZone), ahead(asUtc + DAY, timeZone)];
  const first = asUtc - before;
  return new Date(ahead(first, timeZone) === before || ahead(asUtc - after, timeZone) !== after ? first : asUtc - after);
}

/** "2027-05-01T19:30:00+02:00", the way search engines and calendars want it. */
export function withOffset(dateTime: string, timeZone: string): string {
  const moment = momentOf(dateTime, timeZone).getTime();
  const minutes = Math.round(ahead(moment, timeZone) / 60_000);
  const two = (value: number) => String(Math.trunc(Math.abs(value))).padStart(2, '0');
  const local = new Date(moment + minutes * 60_000).toISOString().slice(0, 19);
  return `${local}${minutes < 0 ? '-' : '+'}${two(minutes / 60)}:${two(minutes % 60)}`;
}
