import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { rebuild, rebuildWhenQuiet } from '../../packages/plugins/src/rebuild.ts';
import { empty, read, service, workWith } from './helpers.ts';

beforeEach(empty);
const key = 'https://api.netlify.com/build_hooks/5c23354f454e1350f8543e78';

test('rebuild: a few changes in a row are one build', async () => {
  const { sent, fetch } = service();
  /** Publishes something, and gives back how to let the minute end. */
  const publish = (change: string) =>
    new Promise<() => Promise<boolean>>((isWaiting) => {
      const minute = Promise.withResolvers<void>();
      const wait = () => {
        isWaiting(() => (minute.resolve(), started));
        return minute.promise;
      };
      const started = rebuildWhenQuiet(workWith({ key, fetch, wait }), change);
    });
  const first = await publish('one');
  const second = await publish('two');
  assert.equal(await first(), false);
  assert.equal(await second(), true);
  // Firebase can report the same change again.
  const same = [await publish('three'), await publish('three')];
  assert.deepEqual((await Promise.all(same.map((end) => end()))).toSorted(), [false, true]);
  assert.deepEqual(sent.map(({ address }) => address), [key, key]);
  assert.equal((await read('plugins/rebuild'))?.problem, null);
});

test('rebuild: a secret that is not a build address is never called', async () => {
  const wrong = [
    '', 'https://evil.example/build_hooks/abc', 'http://api.netlify.com/build_hooks/abc', 'https://api.netlify.com@evil.example/build_hooks/abc',
    'https://api.netlify.com/build_hooks/abc?x=1', 'https://api.netlify.com/build_hooks/../api/v1/sites', 'https://api.vercel.com/v1/integrations/deploy/prj_a/b',
    `${key}\nhttps://evil.example`,
  ];
  for (const one of wrong) {
    const { sent, fetch } = service();
    assert.equal(await rebuild(workWith({ key: one, fetch })), false, one);
    assert.deepEqual(sent, []);
    assert.equal((await read('plugins/rebuild'))?.problem, 'no-key');
  }
});

test('plug-ins: try again when a service is busy, and tell the owner what is wrong', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const busy = service(503, 0, 200);
  assert.equal(await rebuild(workWith({ key, fetch: busy.fetch })), true);
  assert.equal(busy.sent.length, 3);

  const down = service(0);
  assert.equal(await rebuild(workWith({ key, fetch: down.fetch })), false);
  assert.equal(down.sent.length, 3);
  assert.equal((await read('plugins/rebuild'))?.problem, 'unavailable');

  const refused = service(404);
  assert.equal(await rebuild(workWith({ key, fetch: refused.fetch })), false);
  assert.equal(refused.sent.length, 1);
  assert.equal((await read('plugins/rebuild'))?.problem, 'refused');
  // Whoever can read the log shouldn't get the key with it.
  assert.ok(log.mock.callCount() > 0);
  for (const { arguments: said } of log.mock.calls) assert.doesNotMatch(said.join(' '), /build_hooks|5c23354f/);
});

test('rebuild: only when the developer chose it', async () => {
  const { sent, fetch } = service();
  const work = workWith({ key, fetch });
  const { plugins: _, ...without } = work.config;
  assert.equal(await rebuild({ ...work, config: without }), false);
  assert.deepEqual(sent, []);
});
