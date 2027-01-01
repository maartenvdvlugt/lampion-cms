/**
 * The headers of the example admin, changed to work on your own computer. They are the ones in
 * bike-shop/admin/firebase.json, so the tests in the browser also show that they don't break the admin.
 */
import config from './bike-shop/lampion.config.ts';
import hosting from './bike-shop/admin/firebase.json' with { type: 'json' };
import { LOCAL } from './local.ts';

export const adminHeaders = (): Record<string, string> =>
  Object.fromEntries(
    (hosting.hosting.headers[0]?.headers ?? []).map(({ key, value }) => [
      key,
      value
        .replaceAll(config.site.url, `http://localhost:${LOCAL.websitePort}`)
        .replace('https://firestore.googleapis.com', `http://${LOCAL.host}:${LOCAL.firestorePort} http://${LOCAL.host}:${LOCAL.authPort}`)
        .replace('https://firebasestorage.googleapis.com', `http://${LOCAL.host}:${LOCAL.storagePort}`)
        // Photos of a website on your own computer have no https.
        .replace('img-src', `img-src http://localhost:${LOCAL.websitePort} http://${LOCAL.host}:${LOCAL.storagePort}`),
    ]),
  );
