import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { audienceOfUpload } from '../../packages/core/src/index.ts';
import { as, askUpload, clearPhotos, inDays, manage, no, now, put, setUp, storageAs, storageWithoutRules, withoutRules, yes } from './helpers.ts';

setUp();

const name = (letter: string) => `${letter.repeat(20)}.jpg`;
const photo = (audience: string, file = name('a')) => `media/${audience}/${file}`;
/** Only stores it. Without asking first, that is always refused. */
const store = async (who: string | null, path: string, type = 'image/jpeg', bytes = 10) => {
  await storageAs(who).ref(path).put(new Uint8Array(bytes), { contentType: type });
};
/** As if this person asked, a minute ago. */
const asked = (who: string, upload: object) => withoutRules((db) => updateDoc(doc(db, 'team', who), { upload: { at: inDays(0), ...upload } }));
/** Asks as well, and tries to store it also when asking was refused. */
const upload = async (who: string | null, path: string, type?: string, bytes?: number) => {
  if (who !== null) await askUpload(who, path).catch(() => {});
  await store(who, path, type, bytes);
};
const open = (who: string | null, path: string) => storageAs(who).ref(path).getMetadata();
const list = (who: string | null, audience: string) => storageAs(who).ref(`media/${audience}`).listAll();

// Uploads stay in the test database until they are removed.
beforeEach(clearPhotos);

const withPhotos = () =>
  storageWithoutRules(async (storage) => {
    for (const audience of ['public', 'members', 'gold']) {
      await storage.ref(photo(audience)).put(new Uint8Array(10), { contentType: 'image/jpeg' });
    }
  });

test('photos follow the audience of the page', async () => {
  await withPhotos();
  const access: [string | null, string[]][] = [
    [null, ['public']],
    ['nobody', ['public']],
    ['pending', ['public']],
    ['member', ['public', 'members']],
    ['expired', ['public', 'members']],
    ['gold', ['public', 'members', 'gold']],
    ['editor', ['public', 'members', 'gold']],
    ['writer', ['public', 'members', 'gold']],
  ];
  for (const [who, allowed] of access) {
    for (const audience of ['public', 'members', 'gold']) {
      await (allowed.includes(audience) ? yes : no)(open(who, photo(audience)));
    }
  }
});

test('visitors can not list photos, because some are not published yet', async () => {
  await withPhotos();
  for (const who of [null, 'nobody', 'gold']) {
    for (const audience of ['public', 'members', 'gold']) await no(list(who, audience));
  }
  await yes(list('editor', 'public'));
});

test('only people who may edit content can add photos', async () => {
  for (const who of [null, 'nobody', 'member', 'gold', 'sly']) await no(upload(who, photo('public', name('b'))));
  await yes(upload('editor', photo('public', name('c'))));
  await yes(upload('writer', photo('members', name('d'))));
});

test('only photos and PDF, of a normal size, with an unguessable name', async () => {
  // As if asking worked, so that only the file itself is checked here.
  const upload = async (who: string, path: string, type = 'image/jpeg', bytes = 10) => {
    const [, audience = '', file = ''] = path.split('/');
    const [id, kind = ''] = file.split('.');
    if (id) await asked(who, { id, audience, kind });
    await store(who, path, type, bytes);
  };
  const path = photo('public', name('e'));
  for (const type of ['image/svg+xml', 'text/html', 'video/mp4', '']) {
    await no(upload('editor', path, type));
  }
  await no(upload('editor', path, 'image/jpeg', 5 * 1024 * 1024 + 1));
  const wrong = ['short.jpg', `${'e'.repeat(20)}.svg`, `${'e'.repeat(20)}xjpg`, `${'e'.repeat(20)}.html.jpg`, `folder/${name('e')}`];
  for (const file of wrong) {
    await no(upload('editor', photo('public', file)));
    assert.equal(audienceOfUpload(photo('public', file)), null, file);
  }
  await no(upload('editor', photo('Public', name('e'))));
  await no(upload('editor', name('e')));
  assert.equal(audienceOfUpload(path), 'public');
  // A kind that doesn't fit the name.
  await no(upload('editor', path, 'image/png'));
  await no(upload('editor', path, 'application/pdf'));
  await no(upload('editor', photo('public', `${'p'.repeat(20)}.pdf`), 'image/jpeg'));
  await yes(upload('editor', path, 'image/jpeg', 5 * 1024 * 1024));
  for (const kind of ['png', 'webp', 'avif', 'gif']) {
    await yes(upload('editor', photo('public', `${'k'.repeat(20)}.${kind}`), `image/${kind}`));
  }
  await yes(upload('editor', photo('public', `${'p'.repeat(20)}.pdf`), 'application/pdf'));
});

test('storing a file only works after asking for exactly that file, while uploads are on', async () => {
  const path = photo('members', name('g'));
  await no(store('owner', path));
  await yes(askUpload('editor', path));
  await no(store('owner', path)); // Someone else asked.
  await no(store('editor', photo('public', name('g'))));
  await no(store('editor', photo('members', name('z'))));
  await no(store('editor', photo('members', `${'g'.repeat(20)}.pdf`), 'application/pdf'));
  await yes(store('editor', path));

  for (const wrong of [{ id: 'short' }, { at: inDays(1) }, { audience: 'Public' }, { kind: 'svg' }, { more: 1 }]) await no(askUpload('editor', photo('public', name('h')), wrong));
  // Asked too long ago.
  await asked('editor', { id: 'i'.repeat(20), audience: 'public', kind: 'jpg' });
  await yes(store('editor', photo('public', name('i'))));
  await asked('editor', { id: 'j'.repeat(20), audience: 'public', kind: 'jpg', at: inDays(-1) });
  await no(store('editor', photo('public', name('j'))));

  await yes(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: false }));
  for (const who of ['owner', 'editor', 'writer']) {
    await no(askUpload(who, photo('public', name('k'))));
    await no(store(who, photo('public', name('k'))));
  }
  await withoutRules((db) => put(db, 'settings/project', {}));
  await no(askUpload('owner', photo('public', name('k'))));
});

test('switching uploads off also stops what was asked for before', async () => {
  const path = photo('public', name('m'));
  const about = { audience: 'public', kind: 'jpg', name: 'x', alt: '', decorative: false, width: 8, height: 6, size: 9, createdAt: now(), createdBy: 'editor' };
  await yes(askUpload('editor', path));
  await yes(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: false }));
  await no(store('editor', path));
  await no(put(as('editor'), `media/${'m'.repeat(20)}`, about));
  await yes(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: true }));
  await yes(store('editor', path));
  await yes(put(as('editor'), `media/${'m'.repeat(20)}`, about));
  // Stopping is always allowed, and nobody asks for someone else.
  await yes(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: false }));
  await yes(updateDoc(doc(as('editor'), 'team/editor'), { upload: deleteField() }));
  await yes(put(as('owner'), 'settings/project', { plan: 'blaze', uploads: true }));
  await no(updateDoc(doc(as('owner'), 'team/editor'), { upload: { id: 'm'.repeat(20), audience: 'public', kind: 'jpg', at: now() } }));
  await no(updateDoc(doc(as('editor'), 'team/editor'), { role: 'owner', upload: { id: 'm'.repeat(20), audience: 'public', kind: 'jpg', at: now() } }));
});

test('a photo is never replaced, and only an owner deletes it', async () => {
  await withPhotos();
  const path = photo('public');
  await no(upload('editor', path));
  await no(storageAs('editor').ref(path).updateMetadata({ contentType: 'text/html' }));
  for (const who of [null, 'gold', 'editor', 'writer', 'sly']) await no(storageAs(who).ref(path).delete());
  await yes(storageAs('owner').ref(path).delete());
});

test('someone who was removed from the team can not use photos any more', async () => {
  await withPhotos();
  await yes(open('editor', photo('members')));
  await yes(manage(as('owner'), 'owner', 'editor', null));
  await no(open('editor', photo('members')));
  await no(upload('editor', photo('public', name('f'))));
});
