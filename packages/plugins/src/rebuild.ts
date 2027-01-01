/**
 * Builds the website again after publishing. For a website of finished files, such as one made
 * with Astro or Eleventy. A website with Next.js refreshes by itself and doesn't need this.
 */
import { COLLECTIONS, type RebuildHost } from '@lampion-cms/core';
import { PluginError, post, report, type Work } from './work.ts';

/** The secret is an address. Without this, a wrong one could send our requests anywhere. */
const ADDRESSES: Record<RebuildHost, RegExp> = {
  netlify: /^https:\/\/api\.netlify\.com\/build_hooks\/[\w-]+$/,
  vercel: /^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\/[\w-]+\/[\w-]+$/,
  cloudflare: /^https:\/\/api\.cloudflare\.com\/client\/v4\/(?:pages\/webhooks|workers\/builds)\/deploy_hooks\/[\w-]+$/,
};

/** An editor often publishes a few things in a row. That should be one build, because hosts count them. */
export const QUIET = 60_000;

export async function rebuild(work: Work): Promise<boolean> {
  const host = work.config.plugins?.rebuild?.host;
  if (host === undefined) return false;
  return report(work, 'rebuild', async () => {
    const address = work.key.trim();
    if (!ADDRESSES[host].test(address)) throw new PluginError('no-key', `LAMPION_REBUILD_ADDRESS isn't a build address of ${host}.`);
    await post(work, { address, body: {} });
  });
}

/**
 * Waits until nothing was published for a minute. Every change writes down its own name, and only
 * the last one finds it still there. Gives back whether this one started the build.
 */
export async function rebuildWhenQuiet(work: Work, change: string): Promise<boolean> {
  const place = work.db.collection(COLLECTIONS.usage).doc('rebuild');
  await place.set({ last: change });
  await work.wait(QUIET);
  const isLast = await work.db.runTransaction(async (transaction) => {
    if ((await transaction.get(place)).data()?.last !== change) return false;
    // Firebase can report one change twice.
    transaction.set(place, { last: null });
    return true;
  });
  return isLast && rebuild(work);
}
