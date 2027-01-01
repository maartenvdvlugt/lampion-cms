/** Shows the finished website on your own computer, at the same addresses as online. */
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

export async function show(port: number): Promise<{ address: string; stop: () => Promise<void> }> {
  const server = await preview({
    configFile: false,
    root: fileURLToPath(new URL('./', import.meta.url)),
    appType: 'mpa',
    logLevel: 'error',
    preview: { port, host: 'localhost' },
  });
  return { address: server.resolvedUrls!.local[0]!, stop: () => server.close() };
}
