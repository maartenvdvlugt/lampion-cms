/** The files of a website that come straight from Lampion. For a new website, and for an update. */
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import hosting from '../examples/bike-shop/admin/firebase.json' with { type: 'json' };
import { PACKAGES } from './packages.ts';

export const root = fileURLToPath(new URL('..', import.meta.url));

/** The same rules for everyone, and never changed for one website. */
export const RULES = ['firebase/firestore.rules', 'firebase/firestore.indexes.json', 'firebase/storage.rules'];
export const copyRules = (folder: string): void => RULES.forEach((file) => cpSync(join(root, file), join(folder, file)));

/** Lampion isn't on npm yet, so each package is a file in the folder `lampion`. */
export const ourPackages = (files: readonly string[]): Record<string, string> =>
  Object.fromEntries(PACKAGES.map((one, i) => [`@lampion-cms/${one}`, `file:lampion/${files[i]}`]));

interface Header {
  key: string;
  value: string;
}
/** How the admin is hosted, with the address of this website in its headers. */
export const hostingFor = (website: string) =>
  JSON.parse(JSON.stringify(hosting.hosting).replaceAll('https://kadecycles.example', website).replace('"dist"', '"admin/dist"')) as typeof hosting.hosting;

const CSP = 'Content-Security-Policy';
const partsOf = (policy: string): Map<string, string[]> =>
  new Map(policy.split(';').map((part) => part.trim().split(/\s+/)).filter(([name]) => name).map(([name, ...sources]) => [name!, sources]));

/** Adds what a new version needs to the headers that a website has. What the developer added stays. */
export function withNewHeaders(now: readonly Header[], wanted: readonly Header[]): Header[] {
  const result = now.map((header) => {
    const other = wanted.find(({ key }) => key === header.key);
    if (header.key !== CSP || !other) return header;
    const parts = partsOf(header.value);
    for (const [name, sources] of partsOf(other.value)) {
      const old = parts.get(name);
      if (sources.includes("'none'") && old) continue;
      const all = [...new Set([...(old ?? []).filter((one) => one !== "'none'"), ...sources])];
      parts.set(name, all);
    }
    return { ...header, value: [...parts].map((part) => part.flat().join(' ')).join('; ') };
  });
  return [...result, ...wanted.filter(({ key }) => !now.some((header) => header.key === key))];
}

export const readJson = (file: string): any => JSON.parse(readFileSync(file, 'utf8'));

/** What a new website has until there is a Firebase project. */
export const NO_PROJECT = 'my-project';
export const isProjectId = (value: string): boolean => /^[a-z0-9-]+$/.test(value);

/** Fills in the Firebase project, everywhere it is named. Also works a second time, with another project. */
export function fillProject(folder: string, { projectId, apiKey }: { projectId: string; apiKey?: string }): void {
  if (!isProjectId(projectId)) throw new Error(`"${projectId}" isn't a Project ID.`);
  if (apiKey !== undefined && !/^[\w-]+$/.test(apiKey)) throw new Error('This isn\'t the apiKey of a web app.');
  const file = join(folder, 'project.ts');
  let text = readFileSync(file, 'utf8');
  const old = /projectId: '([a-z0-9-]+)'/.exec(text)?.[1];
  if (old === undefined) throw new Error('project.ts has no projectId.');
  // The addresses that Firebase makes from the name. An own address for the admin stays.
  text = text.replace(`projectId: '${old}'`, `projectId: '${projectId}'`);
  for (const start of ["'", 'https://']) for (const end of ['firebaseapp.com', 'web.app', 'firebasestorage.app']) text = text.replaceAll(`${start}${old}.${end}`, `${start}${projectId}.${end}`);
  if (apiKey !== undefined) text = text.replace(/apiKey: '[^']*'/, `apiKey: '${apiKey}'`);
  writeFileSync(file, text);
  writeFileSync(join(folder, '.firebaserc'), `${JSON.stringify({ projects: { default: projectId } }, null, 2)}\n`);
}
