/** Makes one file of the plug-ins and the config, because Google only gets this folder. */
import { defineConfig } from 'vite';

export default defineConfig({
  // Google installs these two itself, from package.json.
  build: { ssr: 'index.ts', target: 'node24', rolldownOptions: { external: [/^firebase-(admin|functions)\//] } },
  ssr: { noExternal: true },
});
