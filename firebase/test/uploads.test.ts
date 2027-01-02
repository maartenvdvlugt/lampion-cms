/** The Media screen and the bin of the admin, against the real security rules. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { collection, getDocs, query, updateDoc, doc, where } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import { DOWNLOADS, IMAGES } from '../../packages/core/src/media.ts';
import type { Draft } from '../../packages/core/src/index.ts';
import { checkStorage, deleteUpload, describeUpload, imageFrom, pathOfUpload, StillUsed, upload, usesOf, type Kind, type Ready } from '../../packages/admin/src/media-data.ts';
import { deleteForGood, finishDeleting, Gone, NotWhatWasChecked, saveEdits, setInBin } from '../../packages/admin/src/store.ts';
import bikeShop from '../../examples/bike-shop/lampion.config.ts';
import { as, clearPhotos, draftBy, edited, no, now, publish, purge, put, read, remove, see, setUp, storageAs, withoutRules, yes } from './helpers.ts';

setUp();
beforeEach(clearPhotos);

const files = (who: string) => storageAs(who) as unknown as FirebaseStorage;
const ready = (kind: Kind = 'jpg'): Ready => ({ blob: new Blob(['photo']), kind, width: 800, height: 600 });
const words = { name: 'canal', alt: ' A bike ', decorative: false };
const add = (who = 'editor', audience = 'public') => upload(files(who), as(who), who, audience, ready(), words);
const ID = 'n'.repeat(32);
/** Asks to store that file first, which the rules want to see. */
const putNote = async (who: string, id: string, data: ReturnType<typeof note>) => {
  await withoutRules((db) => updateDoc(doc(db, 'team', who), { upload: { id, audience: data.audience, kind: data.kind, at: now() } }).catch(() => {}));
  return put(as(who), `media/${id}`, data);
};
const note = (who = 'editor', wrong: object = {}) => ({
  audience: 'public', kind: 'jpg', name: 'x', alt: 'x', decorative: false, width: 800, height: 600, size: 10, createdAt: now(), createdBy: who, ...wrong,
});

test('uploading stores the file and what is known about it', async () => {
  const one = await add();
  await yes(storageAs('owner').ref(pathOfUpload(one)).getMetadata());
  const { createdAt, ...known } = await read<Record<string, unknown>>(`media/${one.id}`);
  assert.ok(createdAt);
  assert.deepEqual(known, {
    audience: 'public', kind: 'jpg', name: 'canal', alt: 'A bike', decorative: false, width: 800, height: 600, size: 5, createdBy: 'editor',
  });
  await no(add('member'));
  await no(add('sly'));
});

test('notes about files: the team reads them, and only people who edit content write them', async () => {
  await no(put(as('editor'), `media/${ID}`, note())); // Never asked.
  await yes(putNote('editor', ID, note()));
  for (const wrong of [{ audience: 'members' }, { kind: 'pdf' }]) await no(put(as('editor'), `media/${ID}`, note('editor', wrong)));
  await yes(see(as('writer'), `media/${ID}`));
  for (const who of ['nobody', 'member', 'gold']) {
    await no(see(as(who), `media/${ID}`));
    await no(getDocs(collection(as(who), 'media')));
    await no(putNote(who, 'm'.repeat(32), note(who)));
  }
  await no(putNote('sly', 'm'.repeat(32), note('sly')));
});

test('notes about files: the same kinds as in the content, and nothing strange', async () => {
  for (const [i, kind] of [...IMAGES, ...DOWNLOADS].entries()) {
    await yes(putNote('editor', String(i).repeat(32), note('editor', { kind, width: null, height: null })));
  }
  const wrong = [
    { kind: 'svg' }, { audience: '../x' }, { name: 1 }, { name: 'x'.repeat(201) }, { alt: 'x'.repeat(1001) }, { decorative: 'no' },
    { width: 0 }, { height: '1' }, { size: 5 * 1024 * 1024 + 1 }, { createdBy: 'owner' }, { createdAt: new Date(0) }, { extra: 1 },
  ];
  for (const part of wrong) await no(putNote('editor', ID, note('editor', part)));
  const { alt, ...incomplete } = note();
  await no(putNote('editor', ID, incomplete as ReturnType<typeof note>));
  await no(putNote('editor', 'short', note()));
  await yes(putNote('editor', ID, note()));
});

test('only the words of a file can change', async () => {
  const one = await add();
  await describeUpload(as('editor'), one.id, { alt: 'A red bike' });
  assert.equal((await read<{ alt: string }>(`media/${one.id}`)).alt, 'A red bike');
  for (const change of [{ audience: 'members' }, { kind: 'pdf' }, { createdBy: 'owner' }, { alt: 1 }]) {
    await no(updateDoc(doc(as('editor'), 'media', one.id), change));
  }
  await no(describeUpload(as('member'), one.id, { alt: 'x' }));
});

test('a file that is used stays, in a draft and on the website', async () => {
  const one = await add('owner');
  const path = pathOfUpload(one);
  const before = await read<Draft>('drafts/home');
  await put(as('editor'), 'drafts/home', await edited('home', 'editor', { fields: { ...before.fields, photo: imageFrom(one) } }));
  await assert.rejects(deleteUpload(files('owner'), as('owner'), bikeShop, one), StillUsed);
  await publish(as('editor'), 'editor', 'home');
  await put(as('editor'), 'drafts/home', await edited('home', 'editor', { fields: { ...before.fields, photo: null } }));
  // Gone from the draft, but visitors still see it.
  assert.deepEqual((await usesOf(as('owner'), bikeShop, path)).map(({ type }) => type), ['home']);
  await assert.rejects(deleteUpload(files('owner'), as('owner'), bikeShop, one), StillUsed);
  await yes(storageAs('owner').ref(path).getMetadata());

  await publish(as('editor'), 'editor', 'home');
  await no(deleteUpload(files('editor'), as('editor'), bikeShop, one));
  await no(remove(as('editor'), `media/${one.id}`));
  await deleteUpload(files('owner'), as('owner'), bikeShop, one);
  await assert.rejects(async () => storageAs('owner').ref(path).getMetadata(), { code: 'storage/object-not-found' });
  assert.equal(await read(`media/${one.id}`), undefined);
});

test('a file that only a translation uses, stays too', async () => {
  const one = await add('owner');
  const path = pathOfUpload(one);
  await withoutRules(async (db) => {
    await updateDoc(doc(db, 'drafts', 'home'), { translations: { nl: { slug: null, values: { 'fields.photo': imageFrom(one) }, madeFrom: {}, files: [], hidden: false } } });
  });
  const ownPhoto = { ...bikeShop, types: { ...bikeShop.types, home: { ...bikeShop.types.home, fields: { ...bikeShop.types.home.fields, photo: { ...bikeShop.types.home.fields.photo, localized: true } } } } };
  assert.equal((await usesOf(as('owner'), ownPhoto, path)).length, 1);
});

test('what a page says about its own files is never believed', async () => {
  const one = await add();
  const path = pathOfUpload(one);
  const { fields } = await read<Draft>('drafts/home');
  const store = (wrong: object) => withoutRules((db) => updateDoc(doc(db, 'drafts', 'home'), wrong));
  // In use, and not in the list.
  await store({ fields: { ...fields, photo: imageFrom(one) }, files: [] });
  await assert.rejects(deleteUpload(files('owner'), as('owner'), bikeShop, one), StillUsed);
  // In the list, or in a place that no page shows, and not in use.
  const values = { 'fields.nope': imageFrom(one) };
  await store({ fields: { ...fields, photo: null, nope: imageFrom(one) }, files: [path], translations: { nl: { slug: null, values, madeFrom: {}, files: [path], hidden: false } } });
  assert.deepEqual(await usesOf(as('owner'), bikeShop, path), []);
  await deleteUpload(files('owner'), as('owner'), bikeShop, one);
});

test('deleting works again after a try that stopped halfway', async () => {
  const one = await add('owner');
  await storageAs('owner').ref(pathOfUpload(one)).delete();
  await deleteUpload(files('owner'), as('owner'), bikeShop, one);
  assert.equal(await read(`media/${one.id}`), undefined);
});

test('Settings can tell whether Firebase stores files for the team', async () => {
  await yes(checkStorage(files('owner')));
  await no(checkStorage(files('nobody')));
});

test('the bin: an owner empties it for good, with the history', async () => {
  const versions = async () => {
    let count = 0;
    await withoutRules(async (db) => {
      count = (await getDocs(query(collection(db, 'versions'), where('item', '==', 'bin-1')))).size;
    });
    return count;
  };
  await put(as('editor'), 'drafts/bin-1', draftBy('editor', 'news', { title: 'Old' }));
  await publish(as('editor'), 'editor', 'bin-1');
  // On the website, so not in the bin.
  await assert.rejects(deleteForGood(as('owner'), 'bin-1', 'owner'), NotWhatWasChecked);
  assert.equal(await versions(), 1);

  await withoutRules(async (db) => {
    await remove(db, 'published/bin-1');
    await updateDoc(doc(db, 'drafts', 'bin-1'), { deletedAt: now() });
  });
  await no(deleteForGood(as('editor'), 'bin-1', 'editor'));
  assert.equal(await versions(), 1);
  await deleteForGood(as('owner'), 'bin-1', 'owner');
  assert.equal(await versions(), 0);
  assert.equal(await read('drafts/bin-1'), undefined);
  assert.equal((await read<{ done: boolean }>('purged/bin-1')).done, true);
  assert.ok(await read('versions/first-home'));
  // Someone who still had it open as something new can't bring it back.
  const again = saveEdits(as('editor'), bikeShop, { id: 'bin-1', type: 'news' }, 'editor', { title: 'Back' }, {}, true);
  await assert.rejects(again, Gone);
});

test('the bin: what stopped halfway is finished later, and putting something back keeps its history', async () => {
  for (const id of ['bin-1', 'bin-2']) {
    await put(as('editor'), `drafts/${id}`, draftBy('editor', 'news', { title: id }));
    await publish(as('editor'), 'editor', id);
    await remove(as('editor'), `published/${id}`);
    await setInBin(as('editor'), bikeShop, id, 'editor', true);
  }
  const versions = async (id: string) => (await getDocs(query(collection(as('owner'), 'versions'), where('item', '==', id)))).size;
  await purge(as('owner'), 'owner', 'bin-1');
  assert.equal(await versions('bin-1'), 1);
  await finishDeleting(as('owner'));
  assert.equal(await versions('bin-1'), 0);

  // At the same moment: it is back with its history, or it is gone.
  await Promise.allSettled([setInBin(as('editor'), bikeShop, 'bin-2', 'editor', false), deleteForGood(as('owner'), 'bin-2', 'owner')]);
  const isThere = (await read('drafts/bin-2')) !== undefined;
  assert.equal(await versions('bin-2'), isThere ? 1 : 0);
});
