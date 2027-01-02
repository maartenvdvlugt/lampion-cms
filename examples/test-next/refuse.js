/**
 * Runs inside the Next.js website during the tests. While the file in LAMPION_TEST_REFUSE exists,
 * Firestore refuses everything, as it does when the free use of the day is finished.
 *
 * It also refuses a question that Next.js could answer with what an older build kept. Each build has
 * its own number, and a website that runs has the one it was built with.
 */
import { existsSync } from 'node:fs';

const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (!String(input?.url ?? input).includes('/databases/(default)/documents')) return real(input, init);
  const headers = new Headers(init?.headers ?? input?.headers);
  const build = headers.get('X-Lampion-Build');
  const isBuilding = process.env.NEXT_PHASE === 'phase-production-build';
  const isOld = !headers.has('Authorization') && (!build || (!isBuilding && build === process.env.LAMPION_BUILD));
  const isRefused = isOld || existsSync(process.env.LAMPION_TEST_REFUSE ?? '');
  return isRefused ? Promise.resolve(new Response('{}', { status: isOld ? 418 : 429 })) : real(input, init);
};
