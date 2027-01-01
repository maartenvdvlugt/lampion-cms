/** The admin itself, against the real security rules. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { Draft, Published, Version } from '../../packages/core/src/index.ts';
import { valuesOf } from '../../packages/admin/src/content.ts';
import { Page } from '../../packages/admin/src/editing.ts';
import { Conflict, NotWhatWasChecked, publishDraft, saveEdits } from '../../packages/admin/src/store.ts';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { as, draftBy, manage, no, publish, put, read, remove, setUp } from './helpers.ts';

setUp();

const HEADING = 'fields.heading';
const from = async (page: string) => valuesOf(bikeShop, page, await read<Draft>(`drafts/${page}`));
const save = async (who: string, page: string, edits: Record<string, unknown>, start?: Awaited<ReturnType<typeof from>>) =>
  saveEdits(as(who), bikeShop, page, who, edits, start ?? (await from(page)));

/** A page that is open in someone's admin, until the test is done. */
const open = async (t: TestContext, who: string, name: string) => {
  const page = new Page(as(who), bikeShop, name, who);
  t.after(page.watch());
  await until(page, () => page.state.loaded);
  return page;
};
const until = (page: Page, ready: () => boolean) =>
  new Promise<void>((done) => {
    if (ready()) return done();
    const stop = page.subscribe(() => {
      if (!ready()) return;
      stop();
      done();
    });
  });

test('saving changes the draft, and only publishing changes the website', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'Hel');
  page.change(HEADING, 'Hello');
  assert.equal(page.state.values[HEADING], 'Hello');
  await page.flush();
  assert.equal(page.state.saving, 'saved');
  assert.equal((await read<Draft>('drafts/home')).fields.heading, 'Hello');
  assert.equal((await read<Published>('published/home')).fields.heading, undefined);

  await page.publish();
  const live = await read<Published>('published/home');
  assert.equal(live.fields.heading, 'Hello');
  assert.equal((await read<Version>(`versions/${live.version}`)).publishedBy, 'editor');
  await until(page, () => page.state.changes.length === 0);
});

test('a page that has never been saved gets its first draft', async (t) => {
  const page = await open(t, 'editor', 'repairs');
  assert.equal(page.state.live, null);
  page.change(HEADING, 'Repairs');
  await page.publish();
  assert.equal((await read<Published>('published/repairs')).fields.heading, 'Repairs');
});

test('two people change different parts: both changes stay', async () => {
  const start = await from('contact');
  await save('owner', 'contact', { 'fields.phone': '555 1' }, start);
  await save('editor', 'contact', { 'fields.email': 'a@b.nl' }, start);
  const { fields } = await read<Draft>('drafts/contact');
  assert.deepEqual([fields.phone, fields.email], ['555 1', 'a@b.nl']);
});

test('two people change the same part: nobody loses text without choosing', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'Mine');
  await save('owner', 'home', { [HEADING]: 'Theirs' });
  await page.flush();
  assert.equal(page.state.saving, 'conflict');
  assert.equal((await read<Draft>('drafts/home')).fields.heading, 'Theirs');
  await until(page, () => page.state.conflicts[0]?.theirs === 'Theirs');
  await assert.rejects(page.publish());

  page.resolve(HEADING, 'mine');
  await page.flush();
  assert.equal((await read<Draft>('drafts/home')).fields.heading, 'Mine');

  page.change(HEADING, 'Mine again');
  await save('owner', 'home', { [HEADING]: 'Theirs again' });
  await page.flush();
  await until(page, () => page.state.conflicts[0]?.theirs === 'Theirs again');
  page.resolve(HEADING, 'theirs');
  assert.equal(page.state.values[HEADING], 'Theirs again');
  assert.equal(page.hasUnsaved, false);
});

test('typing goes on while it is saving', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'One');
  const saving = page.flush();
  page.change(HEADING, 'One two');
  await saving;
  assert.equal(page.state.values[HEADING], 'One two');
  assert.equal((await read<Draft>('drafts/home')).fields.heading, 'One two');
});

test('only what was checked is published', async () => {
  const db = as('editor');
  const draft = await save('editor', 'home', { [HEADING]: 'Checked' });
  await save('owner', 'home', { 'fields.text': 'Added later' });
  const publishing = publishDraft(db, 'home', 'editor', { revision: draft.revision, isOnWebsite: true });
  await assert.rejects(publishing, NotWhatWasChecked);
  assert.equal((await read<Published>('published/home')).fields.heading, undefined);
});

test('back on the website after it was taken off: old addresses still work', async () => {
  const db = as('editor');
  await put(db, 'drafts/trip', draftBy('editor', 'news', { title: 'Old name' }));
  await publish(db, 'editor', 'trip');
  await remove(db, 'published/trip');
  const draft = await read<Draft>('drafts/trip');
  await put(db, 'drafts/trip', { ...draftBy('editor', 'news', { title: 'New name' }), createdAt: draft.createdAt, revision: 2 });
  await publishDraft(db, 'trip', 'editor', { revision: 2, isOnWebsite: false });
  assert.deepEqual((await read<Published>('published/trip')).slugs, ['new-name', 'old-name']);
});

test('someone without access can not save, and keeps their text', async (t) => {
  await no(save('member', 'home', { [HEADING]: 'Hacked' }, {}));
  await no(save('member', 'repairs', { [HEADING]: 'Hacked' }, {}));
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'Still here');
  // The owner removes this editor while they are typing.
  await manage(as('owner'), 'owner', 'editor', null);
  await page.flush();
  assert.equal(page.state.saving, 'refused');
  assert.equal(page.state.values[HEADING], 'Still here');
});

test('a conflict names the part', async () => {
  const start = await from('home');
  await save('owner', 'home', { [HEADING]: 'A', 'fields.text': 'A' }, start);
  const late = save('editor', 'home', { [HEADING]: 'B', 'fields.text': 'A' }, start);
  await assert.rejects(late, (error) => error instanceof Conflict && error.paths.join() === HEADING);
});

test('two people save at the same moment', async () => {
  for (let round = 0; round < 5; round++) {
    const start = await from('contact');
    await Promise.all([
      save('owner', 'contact', { 'fields.phone': `555 ${round}` }, start),
      save('editor', 'contact', { 'fields.email': `${round}@b.nl` }, start),
    ]);
    const { fields } = await read<Draft>('drafts/contact');
    assert.deepEqual([fields.phone, fields.email], [`555 ${round}`, `${round}@b.nl`]);
  }
  const start = await from('home');
  const both = await Promise.allSettled([
    save('owner', 'home', { [HEADING]: 'A' }, start),
    save('editor', 'home', { [HEADING]: 'B' }, start),
  ]);
  const refused = both.filter((result) => result.status === 'rejected');
  assert.equal(refused.length, 1);
  assert.ok(refused[0]?.reason instanceof Conflict);
});

test('history: an old version becomes the draft, and the website only changes after publishing', async (t) => {
  const page = await open(t, 'editor', 'home');
  for (const text of ['One', 'Two']) {
    page.change(HEADING, text);
    await page.publish();
  }
  const [two, one] = await page.history(2);
  assert.deepEqual([two?.version.fields.heading, one?.version.fields.heading], ['Two', 'One']);
  await until(page, () => page.state.version === two?.id);

  await page.restore(one!.version);
  assert.equal(page.state.values[HEADING], 'One');
  assert.equal((await read<Published>('published/home')).fields.heading, 'Two');
  await page.publish();
  assert.equal((await read<Published>('published/home')).fields.heading, 'One');
  assert.equal((await page.history(10)).length, 4);
  assert.equal(await page.version('first-contact'), null);
});

test('right after publishing: the old version back in one step, and never over newer work', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'One');
  await page.publish();
  page.change(HEADING, 'Two');
  const second = await page.publish();
  await page.undoPublishing(second);
  assert.equal((await read<Published>('published/home')).fields.heading, 'One');
  assert.equal((await read<Draft>('drafts/home')).fields.heading, 'One');
  await assert.rejects(page.undoPublishing(second), NotWhatWasChecked);

  await until(page, () => page.state.values[HEADING] === 'One');
  page.change(HEADING, 'Three');
  const third = await page.publish();
  await save('owner', 'home', { 'fields.text': 'Newer work' });
  await assert.rejects(page.undoPublishing(third), NotWhatWasChecked);
  assert.equal((await read<Draft>('drafts/home')).fields.text, 'Newer work');
});
