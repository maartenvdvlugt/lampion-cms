import { withLampion } from '@lampion-cms/next/config';
import { adminAddress } from './project.ts';

export default withLampion({ admin: adminAddress }, {
  // Otherwise Next.js adds its own instructions to AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
});
