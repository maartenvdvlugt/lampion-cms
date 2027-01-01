/**
 * The server functions of the plug-ins that are in lampion.config.ts. They run at Google, in your
 * own Firebase project:
 *
 *   export const lampion = lampionPlugins({ config });
 */
import { setTimeout } from 'node:timers/promises';
import { COLLECTIONS, type Config } from '@lampion-cms/core';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten, type DocumentOptions } from 'firebase-functions/firestore';
import { defineSecret } from 'firebase-functions/params';
import { rebuild, rebuildWhenQuiet } from './rebuild.ts';
import type { Work } from './work.ts';

export interface PluginOptions {
  config: Config;
}

export function lampionPlugins({ config }: PluginOptions) {
  const { region, rebuild: rebuilds } = config.plugins ?? {};
  if (region === undefined) throw new Error('lampion.config.ts has no "plugins". See docs/plug-ins.md of Lampion.');
  if (getApps().length === 0) initializeApp();

  const workWith = (key: string): Work => ({ config, db: getFirestore(), key, fetch, wait: (ms) => setTimeout(ms) });
  /** One computer at a time at most, so a mistake or a flood can't get expensive. */
  const when = (document: string, more: Partial<DocumentOptions>): DocumentOptions => ({
    document, region, maxInstances: 1, memory: '256MiB', timeoutSeconds: 60, ...more,
  });

  function rebuildFunctions() {
    const address = defineSecret('LAMPION_REBUILD_ADDRESS');
    const options = { secrets: [address], timeoutSeconds: 180 };
    const afterChange = (collection: string) =>
      onDocumentWritten(when(`${collection}/{id}`, options), async ({ id }) => {
        await rebuildWhenQuiet(workWith(address.value()), id);
      });
    return {
      rebuildAfterPublishing: afterChange(COLLECTIONS.published),
      rebuildAfterSorting: afterChange(COLLECTIONS.orders),
      rebuildNow: onDocumentWritten(when(`${COLLECTIONS.settings}/rebuild`, options), async () => {
        await rebuild(workWith(address.value()));
      }),
    };
  }

  return { ...(rebuilds && rebuildFunctions()) };
}
