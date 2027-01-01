/** Reads and changes CHANGELOG.md, where the text of each release comes from. */
const NEXT = 'Not released yet';
const headingOf = (name: string) => `## ${name}`;

/** What is below the heading of a version. Null when there is no such heading. */
export function notesOf(changelog: string, name: string): string | null {
  const lines = changelog.split('\n');
  const start = lines.indexOf(headingOf(name));
  if (start < 0) return null;
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

/** Puts what isn't released yet under the new version. Null when nobody wrote down what is new. */
export function withRelease(changelog: string, version: string): string | null {
  if (!notesOf(changelog, NEXT)) return null;
  return changelog.replace(`${headingOf(NEXT)}\n`, `${headingOf(NEXT)}\n\n${headingOf(version)}\n`);
}
