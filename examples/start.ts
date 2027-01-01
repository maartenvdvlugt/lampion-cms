/** Starts the example website and its admin. `npm start` first starts Firebase's test version. */
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { adminHeaders } from './headers.ts';
import { LOCAL } from './local.ts';
import { PASSWORD, PEOPLE, seed } from './seed.ts';

export async function start(): Promise<() => Promise<void>> {
  await seed();
  const servers: ViteDevServer[] = [];
  for (const [folder, port] of [['no-framework', LOCAL.websitePort], ['bike-shop/admin', LOCAL.adminPort]] as const) {
    const server = await createServer({
      root: fileURLToPath(new URL(folder, import.meta.url)),
      // Two servers at once may not share one cache.
      cacheDir: fileURLToPath(new URL(`../node_modules/.vite/${folder}`, import.meta.url)),
      logLevel: 'warn',
      server: { port, strictPort: true, headers: port === LOCAL.adminPort ? adminHeaders() : {} },
    });
    servers.push(await server.listen());
  }
  return async () => {
    await Promise.all(servers.map((server) => server.close()));
  };
}

if (import.meta.main) {
  await start();
  console.log(`
  Lampion is running.

    Website   http://localhost:${LOCAL.websitePort}
    Admin     http://localhost:${LOCAL.adminPort}

    Log in as ${PEOPLE.noor.email} (owner) or ${PEOPLE.daan.email} (editor)
    Password  ${PASSWORD}

  Everything you change is gone when you stop. Stop with Ctrl+C.
`);
}
