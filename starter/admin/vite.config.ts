import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import config from '../lampion.config.ts';

export default defineConfig(({ command }) => {
  if (command === 'build') allowWebsite(new URL(config.site.url).origin);
  return { server: { port: 5174, strictPort: true } };
});

/** The headers in firebase.json say which website the admin may talk to. This keeps that address right. */
function allowWebsite(address: string): void {
  const file = new URL('../firebase.json', import.meta.url);
  const text = readFileSync(file, 'utf8');
  const before = /frame-src ([^ ;]+)/.exec(text)?.[1];
  if (before === undefined) throw new Error('firebase.json has no "frame-src" in Content-Security-Policy. See docs/hosting-the-admin.md of Lampion.');
  if (before !== address) writeFileSync(file, text.replaceAll(before, address));
}
