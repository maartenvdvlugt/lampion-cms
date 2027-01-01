import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { audienceOfUpload } from '../../packages/core/src/index.ts';
import { as, clearPhotos, manage, no, setUp, storageAs, storageWithoutRules, yes } from './helpers.ts';

setUp();

const name = (letter: string) => `${letter.repeat(20)}.jpg`;
const photo = (audience: string, file = name('a')) => `media/${audience}/${file}`;
const upload = async (who: string | null, path: string, type = 'image/jpeg', bytes = 10) => {
  await storageAs(who).ref(path).put(new Uint8Array(bytes), { contentType: type });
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
  await yes(upload('writer', photo('members', name('d')))); // A custom role needs both lookups.
});

test('only photos and PDF, of a normal size, with an unguessable name', async () => {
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
