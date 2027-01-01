import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collection, doc, getDocs, orderBy, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { restoredDraft, type Changes, type Draft, type Published, type Version } from '../../packages/core/src/index.ts';
import {
  as, draftBy, edited, ITEMS, newVersionId, no, now, publish, purge, put, read, remove, see, setUp, stranger, yes, withoutRules,
} from './helpers.ts';

setUp();

const save = async (uid: string, id: string, changes: Changes = {}, wrong: object = {}) =>
  put(as(uid), `drafts/${id}`, await edited(id, uid, changes, wrong));
const bin = { deletedAt: now() };

test('everyone sees exactly what is meant for them', async () => {
  const access: Record<string, string[]> = {
    stranger: ['public'],
    nobody: ['public'],
    pending: ['public'],
    member: ['public', 'members'],
    expired: ['public', 'members'],
    gold: ['public', 'members', 'gold'],
    editor: ['public', 'members', 'gold'],
  };
  for (const [name, allowed] of Object.entries(access)) {
    const db = name === 'stranger' ? stranger() : as(name);
    for (const [id, audience] of Object.entries(ITEMS)) {
      await (allowed.includes(audience) ? yes : no)(see(db, `published/${id}`));
    }
    for (const audience of ['public', 'members', 'gold']) {
      const list = getDocs(query(collection(db, 'published'), where('audience', '==', audience)));
      await (allowed.includes(audience) ? yes : no)(list);
    }
  }
});

test('visitors never see drafts or the history', async () => {
  for (const db of [stranger(), as('nobody'), as('member'), as('gold')]) {
    for (const path of ['drafts/secret', 'drafts/home', 'versions/first-home']) await no(see(db, path));
    for (const name of ['drafts', 'versions']) {
      await no(getDocs(query(collection(db, name), where('audience', '==', 'public'))));
    }
  }
});

test('visitors can not change the website', async () => {
  const copy = await read<Published>('published/home');
  for (const [name, db] of [['x', stranger()], ['nobody', as('nobody')], ['gold', as('gold')]] as const) {
    await no(publish(db, name, 'home'));
    await no(put(db, 'published/new', copy));
    await no(remove(db, 'published/home'));
    await no(remove(db, 'versions/first-home'));
    await no(remove(db, 'drafts/home'));
    await no(put(db, 'orders/bikes', { section: 'bikes', ids: [] }));
  }
});

test('an editor writes, publishes, changes, puts an old version back and takes off', async () => {
  const db = as('editor');
  const live = () => read<Published>('published/spring-1');
  await yes(put(db, 'drafts/spring-1', draftBy('editor', 'news', { title: 'Spring' })));
  const first = await yes(publish(db, 'editor', 'spring-1'));
  await yes(save('editor', 'spring-1', { title: 'Summer', slug: 'summer' }));
  assert.equal((await live()).title, 'Spring');
  await yes(publish(db, 'editor', 'spring-1'));

  // In one step: the old content becomes the draft, and is published as a new version.
  const old = await read<Version>(`versions/${first}`);
  const draft = restoredDraft<unknown>(bikeShop, await read<Draft>('drafts/spring-1'), old, { uid: 'editor', now: now() });
  await yes(publish(db, 'editor', 'spring-1', { draft }));
  const back = await live();
  assert.deepEqual([back.title, back.slug, back.slugs], ['Spring', 'spring', ['spring', 'summer']]);

  await yes(remove(db, 'published/spring-1'));
  await no(see(stranger(), 'published/spring-1'));
  const history = await yes(
    getDocs(query(collection(db, 'versions'), where('item', '==', 'spring-1'), orderBy('publishedAt', 'desc'))),
  );
  assert.deepEqual(history.docs.map((version) => version.get('title')), ['Spring', 'Summer', 'Spring']);
  await yes(publish(db, 'editor', 'spring-1'));
});

test('only the saved draft can go on the website', async () => {
  const db = as('editor');
  const wrong: [string, object][] = [
    ['home', { title: 'Never saved' }],
    ['home', { fields: { heading: 'Never saved' } }],
    ['ride', { audience: 'public' }],
    ['home', { sort: 'x' }],
    ['home', { files: ['x'] }],
    ['home', { revision: 9 }],
  ];
  // Also when the version in the history tells the same story.
  for (const [id, change] of wrong) await no(publish(db, 'editor', id, { published: change, version: change }));
  for (const change of [
    { publishedAt: new Date(0) },
    { firstPublishedAt: new Date(0) },
    { updatedBy: 'editor' },
  ]) {
    await no(publish(db, 'editor', 'home', { published: change }));
  }
  for (const slugs of ['all', Array.from({ length: 201 }, (_, i) => `s${i}`)]) {
    await no(publish(db, 'editor', 'home', { published: { slugs }, version: { slugs } }));
  }
  await no(publish(db, 'editor', 'secret', { published: { firstPublishedAt: new Date(0) } }));
  await yes(publish(db, 'editor', 'home'));
});

test('every language can be published on its own, and only as it was saved', async () => {
  const db = as('editor');
  const live = async () => {
    const { title, translations } = await read<Published>('published/home');
    return [title, Object.entries(translations).map(([language, { values }]) => `${language} ${String(values.title)}`).sort().join()];
  };
  const inLanguage = (title: string) => ({ slug: null, values: { title }, madeFrom: {}, files: [], hidden: false });
  const write = (round: number) =>
    yes(save('editor', 'home', {
      title: `Main ${round}`,
      translations: { de: inLanguage(`${round}`), fr: inLanguage(`${round}`) },
    }));

  await write(1);
  await yes(publish(db, 'editor', 'home', { what: { translations: ['de'] } }));
  assert.deepEqual(await live(), ['Main 1', 'de 1']);

  await write(2);
  await yes(publish(db, 'editor', 'home', { what: { translations: [] } }));
  assert.deepEqual(await live(), ['Main 2', 'de 1']);

  await write(3);
  await yes(publish(db, 'editor', 'home', { what: { main: false, translations: ['de'] } }));
  assert.deepEqual(await live(), ['Main 2', 'de 3']);

  await write(4);
  const wrong = (change: object) => publish(db, 'editor', 'home', { what: { main: false }, published: change, version: change });
  await no(wrong({ title: 'Invented' }));
  await no(wrong({ title: 'Main 3' })); // It was a draft once.
  await no(wrong({ translations: { de: inLanguage('Invented') } }));
  await no(wrong({ translations: { de: inLanguage('2') } }));
  await no(wrong({ translations: { es: inLanguage('4') } }));
  // German is still in the draft, so nobody can take it off the website by leaving it out.
  for (const translations of [{}, { fr: inLanguage('4') }]) await no(wrong({ translations }));
  await yes(save('editor', 'home', { translations: { fr: inLanguage('4') } }));
  await yes(publish(db, 'editor', 'home', { what: { main: false } }));
  assert.deepEqual(await live(), ['Main 2', 'fr 4']);

  // The draft is now for members only. A translation of it must not become public.
  await yes(save('editor', 'home', { audience: 'members' }));
  await no(publish(db, 'editor', 'home', { what: { main: false } }));
  await yes(publish(db, 'editor', 'home'));
});

test('addresses can be in every script', async () => {
  const db = as('editor');
  for (const slug of ['fiets-2', '自転車-修理', 'новый-велосипед', 'दुकान', 'دراجة']) {
    await yes(put(db, `drafts/${newVersionId()}`, draftBy('editor', 'news', { title: 'x', slug })));
  }
});

test('the history is complete, honest and can not be changed', async () => {
  const db = as('editor');
  for (const change of [
    { title: 'Invented' },
    { publishedBy: 'owner' },
    { publishedAt: new Date(0) },
    { slugs: ['x'] },
    { translations: { de: {} } },
    { item: 'contact' },
    { extra: 1 },
  ]) {
    await no(publish(db, 'editor', 'home', { version: change }));
  }
  // Publishing without a new version, or with one that is already there.
  const published = { ...(await read<Published>('published/home')), publishedAt: now() };
  await no(put(db, 'published/home', { ...published, version: newVersionId() }));
  await no(put(db, 'published/home', published));
  // A version without publishing.
  await no(put(db, `versions/${newVersionId()}`, await read<Version>('versions/first-home')));
  await no(publish(db, 'editor', 'home', { published: { version: 'short' } }));

  await no(updateDoc(doc(db, 'versions/first-home'), { title: 'Invented' }));
  await no(updateDoc(doc(as('owner'), 'versions/first-home'), { title: 'Invented' }));
  await no(remove(db, 'versions/first-home'));
  // An owner too, as long as the item is there.
  await no(remove(as('owner'), 'versions/first-home'));
});

test('a version needs an id of its own that can not be guessed', async () => {
  const db = as('editor');
  const draft = await read<Draft>('drafts/home');
  const { createdAt: _1, createdBy: _2, updatedAt: _3, updatedBy: _4, deletedAt: _5, resting, ...content } = draft;
  const current = await read<Published>('published/home');
  for (const [id, works] of [['short', false], [newVersionId(), true]] as const) {
    const shared = { ...content, slugs: [], publishedAt: now() };
    const batch = writeBatch(db);
    batch.set(doc(db, 'published/home'), { ...shared, version: id, firstPublishedAt: current.firstPublishedAt });
    batch.set(doc(db, 'versions', id), { ...shared, item: 'home', publishedBy: 'editor' });
    await (works ? yes : no)(batch.commit());
  }
  // What visitors can't see stays in the draft.
  for (const place of ['published', 'versions']) {
    const shared = { ...content, slugs: [], publishedAt: now() };
    const id = newVersionId();
    const batch = writeBatch(db);
    batch.set(doc(db, 'published/home'), { ...shared, version: id, firstPublishedAt: current.firstPublishedAt, ...(place === 'published' && { resting }) });
    batch.set(doc(db, 'versions', id), { ...shared, item: 'home', publishedBy: 'editor', ...(place === 'versions' && { resting }) });
    await no(batch.commit());
  }
});

test('the order of a list: for people who may publish it, and apart from the items', async () => {
  const order = { section: 'bikes', ids: ['a', 'b'] };
  await yes(see(stranger(), 'orders/bikes'));
  await yes(put(as('editor'), 'orders/bikes', order));
  await yes(put(as('editor'), 'orders/other', order));
  for (const change of [{ ids: 'a' }, { ids: Array(1001).fill('a') }, { section: 'a:b' }, { extra: 1 }]) {
    await no(put(as('editor'), 'orders/bikes', { ...order, ...change }));
  }
  await no(put(as('editor'), 'orders/a-b', order));
  await no(remove(as('editor'), 'orders/bikes'));
  await no(put(as('writer'), 'orders/bikes', order));
  await no(put(as('newsEditor'), 'orders/bikes', order));
  await no(put(as('newsEditor'), 'orders/bikes', { ...order, section: 'news' }));
  await no(put(as('newsEditor'), 'orders/clubRides', { ...order, section: 'news' }));
  await yes(put(as('newsEditor'), 'orders/news', { ...order, section: 'news' }));
});

test('nobody overwrites the work of someone else without seeing it', async () => {
  const mine = await edited('home', 'editor', { title: 'Mine' });
  await yes(save('owner', 'home', { title: 'Theirs' }));
  await no(put(as('editor'), 'drafts/home', mine));
  assert.equal((await read<Draft>('drafts/home')).title, 'Theirs');
  await yes(save('editor', 'home', { title: 'Mine' }));
});

test('when two people save at the same moment, only one of them succeeds', async () => {
  for (let round = 0; round < 3; round++) {
    const results = await Promise.allSettled([
      put(as('editor'), 'drafts/home', await edited('home', 'editor')),
      put(as('owner'), 'drafts/home', await edited('home', 'owner')),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1, JSON.stringify(results));
  }
});

test('a draft needs a complete and honest wrapper', async () => {
  const db = as('editor');
  const good = draftBy('editor', 'news', { title: 'x' });
  const bad: Record<string, unknown>[] = [
    { schema: 2 },
    { type: 'a:b' },
    { section: 'news:x' },
    { section: 7 },
    { audience: 'Public' },
    { audience: null },
    { slug: '../home' },
    { slug: 'a'.repeat(101) },
    { slug: 'a\u202eb' },
    { translations: [] },
    { translations: null },
    { translations: { 'de/x': {} } },
    { translations: { DE: {} } },
    { translations: { 'de,x': {} } },
    { translations: Object.fromEntries(Array.from({ length: 31 }, (_, i) => [`de-x${i + 10}`, {}])) },
    { title: 'x'.repeat(201) },
    { searchTitle: 'x'.repeat(201) },
    { searchTitle: null },
    { description: 'x'.repeat(501) },
    { fields: 'x' },
    { sort: true },
    { sort: 'x'.repeat(201) },
    { files: 'x' },
    { files: Array(201).fill('x') },
    { revision: 2 },
    { createdBy: 'owner' },
    { updatedBy: 'owner' },
    { createdAt: new Date(0) },
    { updatedAt: new Date(0) },
    { deletedAt: now() },
    { resting: 'x' },
    { resting: { 'not a language': {} } },
    { extra: 1 },
  ];
  for (const change of bad) await no(put(db, 'drafts/x-1', { ...good, ...change }));
  // Not in a draft from before this existed.
  for (const key of Object.keys(good).filter((name) => name !== 'resting')) {
    const { [key as keyof Draft]: _, ...rest } = good;
    await no(put(db, 'drafts/x-1', rest));
  }
  await no(put(db, `drafts/${'x'.repeat(65)}`, good));
  await yes(put(db, 'drafts/x-1', good));
  await no(save('editor', 'x-1', {}, { createdBy: 'owner' }));
  await no(save('editor', 'x-1', {}, { type: 'home' }));
  await no(save('editor', 'x-1', {}, { createdAt: new Date(0) }));
  await no(save('editor', 'x-1', {}, { updatedBy: 'owner' }));
});

test('the bin: off the website first, and only an owner deletes for good', async () => {
  const db = as('editor');
  await no(save('editor', 'post', {}, bin)); // Still on the website.
  await no(remove(as('owner'), 'drafts/post')); // Not in the bin.
  await yes(remove(db, 'published/post'));
  await no(save('editor', 'post', {}, { deletedAt: new Date(0) }));
  await yes(save('editor', 'post', {}, bin));
  await no(publish(db, 'editor', 'post'));
  await yes(save('editor', 'post', {}, { deletedAt: null })); // Out of the bin again.
  await yes(save('editor', 'post', {}, bin));
  for (const uid of ['editor', 'writer']) await no(remove(as(uid), 'drafts/post'));
  // Only together with a note, and that note only together with deleting it.
  const owner = as('owner');
  await put(db, 'drafts/post-1', draftBy('editor', 'news', { title: 'Old' }));
  await publish(db, 'editor', 'post-1');
  const { version } = await read<Published>('published/post-1');
  await no(purge(owner, 'owner', 'post-1')); // Not in the bin.
  await remove(db, 'published/post-1');
  await yes(save('editor', 'post-1', {}, bin));
  await no(remove(owner, 'drafts/post-1'));
  await no(put(owner, 'purged/post-1', { purgedAt: now(), purgedBy: 'owner', done: false }));
  for (const wrong of [{ done: true }, { purgedBy: 'editor' }, { more: 1 }]) await no(purge(owner, 'owner', 'post-1', wrong));
  await no(purge(owner, 'owner', 'post')); // The id of a fixed page is always needed again.
  await no(remove(owner, `versions/${version}`)); // Someone can still put it back.
  await no(purge(db, 'editor', 'post-1'));
  await yes(purge(owner, 'owner', 'post-1'));

  // The id never comes back, and only then the history can go.
  for (const uid of ['owner', 'editor']) await no(put(as(uid), 'drafts/post-1', draftBy(uid, 'news', { title: 'Again' })));
  await no(remove(db, `versions/${version}`));
  await yes(remove(owner, `versions/${version}`));
  await no(updateDoc(doc(owner, 'purged/post-1'), { purgedBy: 'editor' }));
  await yes(updateDoc(doc(owner, 'purged/post-1'), { done: true }));
  await no(updateDoc(doc(owner, 'purged/post-1'), { done: false }));
  await no(remove(owner, 'purged/post-1'));
});

test('later: a writer makes drafts and never changes the website', async () => {
  const db = as('writer');
  await yes(put(db, 'drafts/idea-1', draftBy('writer', 'news', { title: 'Idea' })));
  await yes(save('writer', 'home'));
  await no(publish(db, 'writer', 'idea-1'));
  await no(publish(db, 'writer', 'home'));
  await no(remove(db, 'published/home'));
  await no(save('writer', 'home', {}, bin));
});

test('later: an editor of one type stays inside it', async () => {
  const db = as('newsEditor');
  await yes(save('newsEditor', 'post'));
  await yes(publish(db, 'newsEditor', 'post'));
  await yes(remove(db, 'published/post'));
  await yes(publish(db, 'newsEditor', 'post'));

  await no(save('newsEditor', 'home'));
  await no(publish(db, 'newsEditor', 'home'));
  await no(remove(db, 'published/home'));
  await no(put(db, 'drafts/x-1', draftBy('newsEditor', 'home')));
  // Saying that it belongs somewhere else would be a way around it.
  await no(save('newsEditor', 'home', {}, { section: 'news' }));
  await no(save('newsEditor', 'home', {}, { type: 'news' }));
});

test('later: an editor of one type can not take over another page', async () => {
  const db = as('newsEditor');
  const news = { section: 'news' };
  await yes(remove(as('owner'), 'published/contact'));
  await no(publish(db, 'newsEditor', 'contact', { published: news, version: news }));
  // The section says News, but the type decides.
  await yes(save('owner', 'home', {}, news));
  await no(publish(db, 'newsEditor', 'home'));
  await yes(publish(as('editor'), 'editor', 'home'));
});

test('nobody puts something in the place of another page', async () => {
  const db = as('newsEditor');
  for (const place of ['home', 'repairs']) {
    await withoutRules(async (all) => {
      for (const name of ['published', 'drafts']) await remove(all, `${name}/${place}`);
    });
    const page = draftBy('newsEditor', place);
    await no(put(db, `drafts/${place}`, page));
    await no(put(db, `drafts/${place}`, { ...page, section: 'news' }));
    for (const who of ['newsEditor', 'editor', 'owner']) {
      await no(put(as(who), `drafts/${place}`, draftBy(who, 'news', { title: 'Here' })));
    }
    await yes(put(as('editor'), `drafts/${place}`, draftBy('editor', place)));
  }
  await yes(put(db, 'drafts/news-1', draftBy('newsEditor', 'news')));
});
