/**
 * The server functions of the plug-ins that are in lampion.config.ts. They run at Google, in your
 * own Firebase project:
 *
 *   export const lampion = lampionPlugins({ config, admin: adminAddress });
 */
import { setTimeout } from 'node:timers/promises';
import { COLLECTIONS, type Config } from '@lampion-cms/core';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentWritten, type DocumentOptions } from 'firebase-functions/firestore';
import { defineSecret } from 'firebase-functions/params';
import { emailMessage, emailTest } from './messages.ts';
import { sendOwnEmail, type OwnEmailWork } from './own-emails.ts';
import { rebuild, rebuildWhenQuiet } from './rebuild.ts';
import type { Work } from './work.ts';

export interface PluginOptions {
  config: Config;
  /** The address of the admin, for links in emails. */
  admin?: string;
}

export function lampionPlugins({ config, admin }: PluginOptions) {
  const { region, rebuild: rebuilds, email } = config.plugins ?? {};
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
      onDocumentWritten(when(`${collection}/{id}`, options), async ({ id: event }) => {
        // Of this one change, and not of the document: two changes of one page are two events.
        await rebuildWhenQuiet(workWith(address.value()), event);
      });
    return {
      rebuildAfterPublishing: afterChange(COLLECTIONS.published),
      rebuildAfterSorting: afterChange(COLLECTIONS.orders),
      rebuildNow: onDocumentWritten(when(`${COLLECTIONS.settings}/rebuild`, options), async () => {
        await rebuild(workWith(address.value()));
      }),
    };
  }

  function emailFunctions() {
    const key = defineSecret('LAMPION_EMAIL_KEY');
    const options = { secrets: [key] };
    const work = (): OwnEmailWork => ({ ...workWith(key.value()), auth: getAuth(), admin });
    return {
      emailForMessage: onDocumentCreated(when(`${COLLECTIONS.messages}/{id}`, options), async ({ id, data }) => {
        await emailMessage(work(), id, data?.data());
      }),
      emailInOwnWords: onDocumentCreated(when(`${COLLECTIONS.emails}/{id}`, options), async ({ data }) => {
        if (data) await sendOwnEmail(work(), data.ref);
      }),
      emailTest: onDocumentWritten(when(`${COLLECTIONS.settings}/emailTest`, options), async ({ id, data }) => {
        await emailTest(work(), id, data?.after.data());
      }),
    };
  }

  return { ...(rebuilds && rebuildFunctions()), ...(email && emailFunctions()) };
}
