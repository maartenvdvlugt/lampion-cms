/** Makes one file of the plug-ins and the config, because Google only gets this folder. */
import { defineConfig } from 'vite';

export default defineConfig({
  build: { ssr: 'index.ts', target: 'node24' },
  // Google installs these two itself, from package.json.
  ssr: { noExternal: true, external: ['firebase-admin', 'firebase-functions'] },
});
