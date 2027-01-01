/** The admin itself, against the real security rules. */
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { doc, updateDoc } from 'firebase/firestore';
import type { Draft, Published, Version } from '../../packages/core/src/index.ts';
import { valuesOf } from '../../packages/admin/src/content.ts';
import { Desk } from '../../packages/admin/src/desk.ts';
import { Page } from '../../packages/admin/src/editing.ts';
import { Conflict, NotWhatWasChecked, publishDraft, publishOrder, saveEdits } from '../../packages/admin/src/store.ts';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { as, draftBy, edited, manage, no, publish, put, read, remove, setUp, withoutRules } from './helpers.ts';

setUp();

const HEADING = 'fields.heading';
const from = async (page: string) => valuesOf(bikeShop, page, await read<Draft>(`drafts/${page}`));
const save = async (who: string, page: string, edits: Record<string, unknown>, start?: Awaited<ReturnType<typeof from>>) =>
  saveEdits(as(who), bikeShop, { id: page, type: page }, who, edits, start ?? (await from(page)));

/** A page that is open in someone's admin, until the test is done. */
const open = async (t: TestContext, who: string, name: string) => {
  const page = new Page(as(who), bikeShop, { id: name, type: name }, who);
  t.after(page.watch());
  await until(page, () => page.state.loaded);
  return page;
};
const until = (page: Pick<Page, 'subscribe'>, ready: () => boolean) =>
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
  const publishing = publishDraft(db, bikeShop, 'home', 'editor', { revision: draft.revision, isOnWebsite: true });
  await assert.rejects(publishing, NotWhatWasChecked);
  assert.equal((await read<Published>('published/home')).fields.heading, undefined);
});

test('a draft with mistakes is not published, also when the screen missed it', async () => {
  const draft = await save('editor', 'home', { [HEADING]: '' });
  const publishing = publishDraft(as('editor'), bikeShop, 'home', 'editor', { revision: draft.revision, isOnWebsite: true });
  await assert.rejects(publishing, NotWhatWasChecked);
});

test('two people publish the same address at the same moment: only one gets it', async () => {
  const fields = { date: '2027-01-01', text: [{ id: 'a', type: 'quote', text: 'Hi', source: '' }] };
  for (let round = 0; round < 5; round++) {
    const both = { owner: `one-${round}`, editor: `two-${round}` };
    for (const [who, id] of Object.entries(both)) await put(as(who), `drafts/${id}`, draftBy(who, 'news', { title: `Trip ${round}`, fields }));
    const done = await Promise.allSettled(
      Object.entries(both).map(([who, id]) => publishDraft(as(who), bikeShop, id, who, { revision: 1, isOnWebsite: false })),
    );
    assert.deepEqual(done.map(({ status }) => status).sort(), ['fulfilled', 'rejected']);
    assert.ok(done.some((one) => one.status === 'rejected' && one.reason instanceof NotWhatWasChecked));
  }
});

test('an old version of a page does not change who may see it', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'For everyone');
  await page.publish();
  const [old] = await page.history(1);
  await put(as('editor'), 'drafts/home', await edited('home', 'editor', { audience: 'members' }));
  await publish(as('editor'), 'editor', 'home');
  await until(page, () => page.state.version !== old?.id);
  await page.restore(old!.version);
  assert.equal((await read<Draft>('drafts/home')).audience, 'members');
});

test('something that was off the website does not come back with an older text', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'Taken off for a reason');
  await page.publish();
  await page.takeOff();
  await until(page, () => page.state.live === null);
  page.change(HEADING, 'New');
  const version = await page.publish();
  await until(page, () => page.state.version === version);
  assert.equal(await page.canUndoPublishing(), false);
  await assert.rejects(page.undoPublishing(version), NotWhatWasChecked);
  page.change(HEADING, 'Newer');
  const next = await page.publish();
  await until(page, () => page.state.version === next);
  assert.equal(await page.canUndoPublishing(), true);
});

test('back on the website after it was taken off: old addresses still work', async () => {
  const db = as('editor');
  const fields = { date: '2027-01-01', text: [{ id: 'a', type: 'quote', text: 'Hi', source: '' }] };
  await put(db, 'drafts/trip-1', draftBy('editor', 'news', { title: 'Old name', fields }));
  await publish(db, 'editor', 'trip-1');
  await remove(db, 'published/trip-1');
  const draft = await read<Draft>('drafts/trip-1');
  await put(db, 'drafts/trip-1', { ...draftBy('editor', 'news', { title: 'New name', fields }), createdAt: draft.createdAt, revision: 2 });
  await publishDraft(db, bikeShop, 'trip-1', 'editor', { revision: 2, isOnWebsite: false });
  assert.deepEqual((await read<Published>('published/trip-1')).slugs, ['new-name', 'old-name']);
});

test('back on the website after it was taken off: an old address that someone else has now stays theirs', async () => {
  const db = as('editor');
  const fields = { date: '2027-01-01', text: [{ id: 'a', type: 'quote', text: 'Hi', source: '' }] };
  const trip = (title: string) => draftBy('editor', 'news', { title, fields });
  await put(db, 'drafts/trip-1', trip('Same name'));
  await publish(db, 'editor', 'trip-1');
  await remove(db, 'published/trip-1');
  await put(db, 'drafts/trip-2', trip('Same name'));
  await publishDraft(db, bikeShop, 'trip-2', 'editor', { revision: 1, isOnWebsite: false });
  await put(db, 'drafts/trip-1', { ...trip('New name'), createdAt: (await read<Draft>('drafts/trip-1')).createdAt, revision: 2 });
  const version = await publishDraft(db, bikeShop, 'trip-1', 'editor', { revision: 2, isOnWebsite: false });
  assert.deepEqual((await read<Published>('published/trip-1')).slugs, ['new-name']);
  assert.deepEqual((await read<Version>(`versions/${version}`)).slugs, ['new-name']);
  assert.deepEqual((await read<Published>('published/trip-2')).slugs, ['same-name']);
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

/** A list that is open in someone's admin, until the test is done. */
const openList = async (t: TestContext, who: string, type: string) => {
  const desk = new Desk(as(who), bikeShop, who);
  const list = desk.list(type)!;
  desk.watch(list);
  t.after(() => desk.stop());
  await until(list, () => list.getState().loaded);
  const item = async (id: string) => {
    const page = desk.page({ id, type })!;
    desk.watch(page);
    await until(page, () => page.state.loaded);
    return page;
  };
  return { list, item, titles: () => list.getState().rows.map(({ title }) => title) };
};

test('a new item: nothing is stored before someone types, and the address follows the title', async (t) => {
  const { item, list } = await openList(t, 'editor', 'news');
  const page = await item('new-item');
  assert.equal(page.state.isNew, true);
  await page.flush();
  assert.equal(await read('drafts/new-item'), undefined);

  page.change('title', 'Spring');
  assert.equal(page.state.values.slug, 'spring');
  await page.flush();
  page.change('title', 'Spring opening');
  page.change('fields.date', '2027-03-01');
  page.change('fields.text', [{ id: 'a', type: 'text', parts: [{ type: 'paragraph', text: [{ text: 'Hi' }] }] }]);
  await page.publish();
  const live = await read<Published>('published/new-item');
  assert.deepEqual([live.title, live.slug, live.section], ['Spring opening', 'spring-opening', 'news']);

  // Once it is on the website, links to it exist. So only a person changes the address.
  await until(page, () => page.state.live !== null);
  page.change('title', 'Other title');
  assert.equal(page.state.values.slug, 'spring-opening');
  page.change('slug', 'other');
  await page.publish();
  await until(list, () => list.isTaken('other', ''));
  assert.equal(list.isTaken('spring-opening', ''), true);
  assert.equal(list.isTaken('spring-opening', 'new-item'), false);
});

test('two items never get the same address', async (t) => {
  const { item } = await openList(t, 'editor', 'news');
  const page = await item('second');
  // "post" is on the website already, with this address.
  page.change('title', 'Post');
  assert.equal(page.state.values.slug, 'post-2');
  page.change('slug', 'post');
  assert.ok(page.state.problems.some(({ code }) => code === 'slug-taken'));
});

test('an address that is used already is not published, also when the screen missed it', async (t) => {
  const text = [{ id: 'a', type: 'quote', text: 'Hi', source: '' }];
  // No list is open here, so the screen doesn't know which addresses are used.
  const publishAt = async (id: string, slug: string, dutch?: string) => {
    const page = new Page(as('editor'), bikeShop, { id, type: 'news' }, 'editor');
    t.after(page.watch());
    await until(page, () => page.state.loaded);
    page.change('title', id);
    page.change('slug', slug);
    page.change('fields.date', '2027-03-20');
    page.change('fields.text', text);
    if (dutch) {
      page.change('in/nl/title', id);
      page.change('in/nl/slug', dutch);
    }
    return page.publish({ main: true, translations: dutch ? ['nl'] : [] });
  };
  await assert.rejects(publishAt('item-2', 'post'), NotWhatWasChecked);
  assert.equal(await read('published/item-2'), undefined);
  await publishAt('item-3', 'third', 'derde');
  await assert.rejects(publishAt('item-4', 'derde'), NotWhatWasChecked);
  await assert.rejects(publishAt('item-5', 'fifth', 'derde'), NotWhatWasChecked);
  // Its own address is no problem.
  await publishAt('item-3', 'third', 'derde');
});

test('off the website, into the bin and back', async (t) => {
  const { item, list, titles } = await openList(t, 'editor', 'news');
  const page = await item('post');
  await page.takeOff();
  assert.equal(await read('published/post'), undefined);
  assert.equal((await read<Draft>('drafts/post')).title, 'post');
  await until(list, () => list.getState().rows.find(({ id }) => id === 'post')?.live === null);

  const again = await until(page, () => page.state.live === null).then(() => item('post'));
  again.change('title', 'Typed just before');
  await again.setInBin(true);
  await until(list, () => list.getState().bin.length === 1);
  assert.deepEqual([titles(), list.getState().bin[0]?.title], [['Secret'], 'Typed just before']);
  assert.equal(again.state.inBin, true);
  await again.setInBin(false);
  await until(list, () => list.getState().bin.length === 0);
  assert.equal(await read('published/post'), undefined);
});

test('into the bin also takes it off the website', async (t) => {
  const { item } = await openList(t, 'editor', 'news');
  await (await item('post')).setInBin(true);
  assert.equal(await read('published/post'), undefined);
  assert.notEqual((await read<Draft>('drafts/post')).deletedAt, null);
});

test('an order by hand is on the website after publishing it, and never over the one of someone else', async (t) => {
  const db = as('editor');
  for (const id of ['a-1', 'b-1', 'c-1']) await put(db, `drafts/${id}`, draftBy('editor', 'bikes', { title: id }));
  const { list, titles } = await openList(t, 'editor', 'bikes');
  await until(list, () => titles().length === 3);
  // Stored: b, a. New ones come last.
  assert.deepEqual(titles(), ['b-1', 'a-1', 'c-1']);
  list.move('c-1', -1);
  list.move('c-1', -1);
  assert.deepEqual([titles(), list.getState().orderChanged], [['c-1', 'b-1', 'a-1'], true]);
  assert.deepEqual((await read<{ ids: string[] }>('orders/bikes')).ids, ['b-1', 'a-1']);
  await list.publishOrder();
  assert.deepEqual([await read('orders/bikes'), list.getState().orderChanged], [{ section: 'bikes', ids: ['c-1', 'b-1', 'a-1'] }, false]);

  list.move('c-1', 1);
  list.undoOrder();
  assert.deepEqual(titles(), ['c-1', 'b-1', 'a-1']);
  list.move('c-1', 1);
  // Someone without the newest order, because their connection is slow.
  await assert.rejects(publishOrder(as('owner'), bikeShop, 'bikes', ['a-1'], ['b-1', 'a-1']), NotWhatWasChecked);
});

test('what was deleted for good stays away, also when someone still had it open', async (t) => {
  // One screen hears about it. The other one has no connection, and saves later.
  const { item } = await openList(t, 'editor', 'news');
  const listening = await item('post');
  const away = new Page(as('editor'), bikeShop, { id: 'post', type: 'news' }, 'editor');
  const leave = away.watch();
  await until(away, () => away.state.loaded);
  leave();
  listening.change('title', 'Typed just before');
  away.change('title', 'Typed on the train');
  await withoutRules(async (db) => {
    for (const name of ['published', 'drafts']) await remove(db, `${name}/post`);
  });
  await until(listening, () => listening.state.saving === 'deleted');
  await away.flush();
  assert.equal(away.state.saving, 'deleted');
  for (const page of [listening, away]) {
    page.change('title', 'Typed after');
    assert.equal(page.hasUnsaved, false);
    await page.flush();
    await assert.rejects(page.publish(), NotWhatWasChecked);
  }
  assert.equal(await read('drafts/post'), undefined);
});

test('each language is published on its own', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change('in/nl/title', 'Welkom');
  page.change('in/nl/fields.heading', 'Hallo');
  page.change(HEADING, 'Hello');
  await page.publish({ main: false, translations: ['nl'] });
  const live = await read<Published>('published/home');
  assert.equal(live.fields.heading, undefined);
  assert.deepEqual(live.translations.nl?.values, { title: 'Welkom', 'fields.heading': 'Hallo' });
  await until(page, () => page.state.toPublish === 1);

  page.change('in/nl/fields.heading', 'Dag');
  await page.publish({ main: true, translations: [] });
  const next = await read<Published>('published/home');
  assert.equal(next.fields.heading, 'Hello');
  assert.equal(next.translations.nl?.values['fields.heading'], 'Hallo');
});

test('a language that is left out takes its texts off the website', async (t) => {
  const page = await open(t, 'editor', 'home');
  const onWebsite = async () => {
    const live = await read<Published>('published/home');
    return [live, await read<Version>(`versions/${live.version}`)].some((one) => JSON.stringify(one).includes('Geheim'));
  };
  page.change(HEADING, 'Hi');
  page.change('in/nl/title', 'Geheim');
  await page.publish();
  assert.equal(await onWebsite(), true);
  page.change('in/nl/hidden', true);
  const hidden = await page.publish();
  await until(page, () => page.state.version === hidden);
  assert.deepEqual([await onWebsite(), page.state.toPublish], [false, 0]);
  // Also when only another language is published.
  page.change('in/nl/hidden', false);
  await until(page, () => page.state.languages[0]?.hidden === false);
  const back = await page.publish();
  await until(page, () => page.state.version === back);
  assert.equal(await onWebsite(), true);
  page.change('in/nl/hidden', true);
  page.change(HEADING, 'Hey');
  const other = await page.publish({ main: true, translations: [] });
  await until(page, () => page.state.version === other);
  assert.equal(await onWebsite(), false);
  // Saving something else, or publishing it, changes nothing about that.
  page.change(HEADING, 'Hello');
  const next = await page.publish();
  await until(page, () => page.state.version === next);
  assert.equal(await onWebsite(), false);
  assert.equal(page.state.values['in/nl/title'], 'Geheim');

  page.change('in/nl/hidden', false);
  const shown = await page.publish();
  await until(page, () => page.state.version === shown);
  assert.equal(await onWebsite(), true);
  // Putting the version before it back leaves it out again, and keeps the text in the draft.
  await page.undoPublishing(shown);
  assert.equal(await onWebsite(), false);
  assert.equal((await read<Draft>('drafts/home')).resting.nl?.values.title, 'Geheim');
});

test('texts of a left-out language never go on the website, also when a draft still has them', async () => {
  const hidden = { slug: null, values: { title: 'Geheim' }, madeFrom: {}, files: [], hidden: true };
  await withoutRules((db) => updateDoc(doc(db, 'drafts/home'), { 'fields.heading': 'Hi', translations: { nl: hidden }, resting: {} }));
  await publishDraft(as('editor'), bikeShop, 'home', 'editor', { revision: 1, isOnWebsite: true }, { main: true, translations: [] });
  const live = await read<Published>('published/home');
  assert.ok(!JSON.stringify([live, await read<Version>(`versions/${live.version}`)]).includes('Geheim'));
  assert.equal((await read<Draft>('drafts/home')).resting.nl?.values.title, 'Geheim');
});

test('leaving out a language also leaves out its countries, from the first time on', async () => {
  const config = { ...bikeShop, site: { ...bikeShop.site, otherLanguages: { nl: {}, 'nl-BE': {}, 'en-US': {} } } };
  const db = as('editor');
  const edit = async (edits: Record<string, unknown>) => {
    const draft = await read<Draft>('drafts/repairs');
    return saveEdits(db, config, { id: 'repairs', type: 'repairs' }, 'editor', edits, valuesOf(config, 'repairs', draft ?? null), !draft);
  };
  const first = await edit({ [HEADING]: 'Repairs', 'in/nl/title': 'Reparaties', 'in/nl-BE/title': 'Herstellingen', 'in/en-US/hidden': true });
  await publishDraft(db, config, 'repairs', 'editor', { revision: first.revision, isOnWebsite: false }, { main: true, translations: ['nl', 'nl-BE'] });
  const live = await read<Published>('published/repairs');
  assert.deepEqual([live.translations['en-US']?.hidden, live.translations['nl-BE']?.values.title], [true, 'Herstellingen']);

  const second = await edit({ 'in/nl/hidden': true });
  await publishDraft(db, config, 'repairs', 'editor', { revision: second.revision, isOnWebsite: true }, { main: false, translations: ['nl'] });
  const next = await read<Published>('published/repairs');
  assert.deepEqual([Object.keys(next.translations).sort(), /Herstellingen|Reparaties/.test(JSON.stringify(next))], [['en-US', 'nl'], false]);
});

test('putting the old version back after publishing keeps every language right', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change(HEADING, 'Hello');
  await page.publish();
  page.change('in/nl/title', 'Welkom');
  const first = await page.publish();
  await until(page, () => page.state.version === first);
  // The version before it had no Dutch, so Dutch would stay on the website.
  assert.equal(await page.canUndoPublishing(), false);

  page.change('in/nl/title', 'Hoi');
  const second = await page.publish();
  await until(page, () => page.state.version === second);
  assert.equal(await page.canUndoPublishing(), true);
  // Someone is still working on the next translation. That must not get lost.
  page.change('in/nl/title', 'Goedendag');
  await page.flush();
  await assert.rejects(page.undoPublishing(second), NotWhatWasChecked);
  page.change('in/nl/title', 'Hoi');
  const third = await page.publish();
  await until(page, () => page.state.version === third);
  page.change('in/nl/title', 'Dag');
  const fourth = await page.publish();
  await page.undoPublishing(fourth);
  assert.equal((await read<Published>('published/home')).translations.nl?.values.title, 'Hoi');
});

test('two people translate the same text: nobody loses text without choosing', async (t) => {
  const page = await open(t, 'editor', 'home');
  page.change('in/nl/title', 'Mijn titel');
  await save('owner', 'home', { 'in/nl/title': 'Hun titel' });
  await page.flush();
  assert.equal(page.state.saving, 'conflict');
  page.resolve('in/nl/title', 'mine');
  await page.flush();
  assert.equal((await read<Draft>('drafts/home')).translations.nl?.values.title, 'Mijn titel');
});

test('the address in another language follows the title, until it is on the website', async (t) => {
  const page = new Page(as('editor'), bikeShop, { id: 'spring-1', type: 'news' }, 'editor');
  t.after(page.watch());
  await until(page, () => page.state.loaded);
  page.change('title', 'Spring ride');
  page.change('fields.date', '2027-03-20');
  page.change('fields.text', [{ id: 'a', type: 'quote', text: 'Hi', source: '' }]);
  page.change('in/nl/title', 'Lenterit');
  await page.publish();
  const live = await read<Published>('published/spring-1');
  assert.deepEqual(live.slugs, ['spring-ride', 'nl/lenterit']);
  await until(page, () => page.state.toPublish === 0);
  page.change('in/nl/title', 'Grote lenterit');
  assert.equal(page.state.values['in/nl/slug'], 'lenterit');
});
