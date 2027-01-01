/**
 * What docs.lampion.dev/updates.json says: `updates.json` as it was in the newest release, and not
 * as it is now. So an owner never hears about a version that a developer can't get yet.
 */
import { execFileSync } from 'node:child_process';
import { newestRelease } from '../scripts/releases.js';

export function newestUpdates(folder: string): string {
  const git = (...options: string[]) => execFileSync('git', options, { cwd: folder, encoding: 'utf8' });
  const newest = newestRelease(git, 'HEAD');
  return newest ? git('show', `refs/tags/${newest}:updates.json`) : `${JSON.stringify({ latest: '0.0.0', security: '0.0.0' }, null, 2)}\n`;
}
