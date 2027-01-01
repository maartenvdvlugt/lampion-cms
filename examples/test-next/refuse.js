/**
 * Runs inside the Next.js website during the tests. While the file in LAMPION_TEST_REFUSE exists,
 * Firestore refuses everything, as it does when the free use of the day is finished.
 */
import { existsSync } from 'node:fs';

const real = globalThis.fetch;
globalThis.fetch = (input, init) =>
  existsSync(process.env.LAMPION_TEST_REFUSE ?? '') && String(input?.url ?? input).includes('/databases/(default)/documents')
    ? Promise.resolve(new Response('{}', { status: 429 }))
    : real(input, init);
