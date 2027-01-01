/**
 * Starts the example website and its admin. `npm start` first starts Firebase's test version.
 * `npm run start:next` uses the same website made with Next.js.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { adminHeaders } from './headers.ts';
import { LOCAL } from './local.ts';
import { PASSWORD, PEOPLE, seed } from './seed.ts';

const folderOf = (name: string) => fileURLToPath(new URL(name, import.meta.url));

/** `next` shows changes in the code right away. `next built` is what visitors of a real website get. */
export type Website = 'plain' | 'next' | 'next built';

export async function start(website: Website = 'plain'): Promise<() => Promise<void>> {
  await seed();
  // The admin reads this in bike-shop/admin/main.ts.
  process.env.VITE_WEBSITE = website === 'plain' ? 'plain' : 'next';
  const servers: ViteDevServer[] = [];
  const serve = async (folder: string, port: number, headers: Record<string, string>) => {
    const server = await createServer({
      root: folderOf(folder),
      // Two servers at once may not share one cache.
      cacheDir: fileURLToPath(new URL(`../node_modules/.vite/${folder}`, import.meta.url)),
      logLevel: 'warn',
      server: { port, strictPort: true, headers },
    });
    servers.push(await server.listen());
  };
  const next = website === 'plain' ? null : await startNext(website === 'next built');
  if (next === null) await serve('no-framework', LOCAL.websitePort, {});
  await serve('bike-shop/admin', LOCAL.adminPort, adminHeaders());
  return async () => {
    await Promise.all(servers.map((server) => server.close()));
    if (next?.exitCode === null) {
      next.kill();
      await once(next, 'exit');
    }
  };
}

const runNext = (...options: string[]) =>
  spawn(process.execPath, [fileURLToPath(import.meta.resolve('next/dist/bin/next')), ...options], {
    cwd: folderOf('nextjs'),
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
  });

export async function buildNext(): Promise<void> {
  const [code] = await once(runNext('build'), 'exit');
  if (code !== 0) throw new Error('Building the Next.js website failed.');
}

async function startNext(built: boolean): Promise<ChildProcess> {
  if (built) await buildNext();
  // While you work, Next.js also keeps what it read before. The test version of Firebase starts again.
  else await rm(folderOf('nextjs/.next'), { recursive: true, force: true });
  const next = runNext(built ? 'start' : 'dev', '--port', String(LOCAL.websitePort));
  process.once('exit', () => next.kill());
  const address = `http://localhost:${LOCAL.websitePort}/robots.txt`;
  for (let tries = 0; next.exitCode === null && tries < 300; tries++) {
    if (await fetch(address).then(({ ok }) => ok, () => false)) return next;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  next.kill();
  throw new Error(`The Next.js website didn't start. Does something else use port ${LOCAL.websitePort}?`);
}

if (import.meta.main) {
  await start(process.argv[2] === 'next' ? 'next' : 'plain');
  console.log(`
  Lampion is running.

    Website   http://localhost:${LOCAL.websitePort}
    Admin     http://localhost:${LOCAL.adminPort}

    Log in as ${PEOPLE.noor.email} (owner) or ${PEOPLE.daan.email} (editor)
    Password  ${PASSWORD}

  Everything you change is gone when you stop. Stop with Ctrl+C.
`);
}
