import { fileURLToPath } from 'node:url';
import { withLampion } from '@lampion-cms/next/config';

export default withLampion(
  { admin: 'http://localhost:5174' },
  {
    // Only because this example is inside the Lampion repository. Your own website needs none of this.
    turbopack: { root: fileURLToPath(new URL('../..', import.meta.url)) },
    agentRules: false,
    // `npm run typecheck` does this for the whole repository.
    typescript: { ignoreBuildErrors: true },
  },
);
