/** The first owner that `npm run setup` makes, with Firebase's own login and database. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Google } from '../../scripts/setup/google.ts';
import { makeOwner, noStranger, ownerNow } from '../../scripts/setup/steps.ts';
import { DEMO, LOCAL } from '../local.ts';

const AUTH = `http://${LOCAL.host}:${LOCAL.authPort}`;
const LOGIN = `${AUTH}/identitytoolkit.googleapis.com/v1`;
const DATABASE = `http://${LOCAL.host}:${LOCAL.firestorePort}/v1`;
const ask = async (address: string, method: string, body?: object, token?: string) => {
  const answer = await fetch(address, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { ok: answer.ok, body: (await answer.json()) as any };
};
/** "owner" is the emulator's word for someone with access to the project. It goes around the rules. */
const google: Google = async (service, method, path, body) => {
  const { ok, body: result } = await ask(`${service === 'firestore' ? DATABASE : LOGIN}/${path}`, method, body, service === 'visitor' ? undefined : 'owner');
  assert.ok(ok, JSON.stringify(result));
  return result;
};
const logIn = (email: string, password: string) => ask(`${LOGIN}/accounts:signInWithPassword?key=demo`, 'POST', { email, password, returnSecureToken: true });

test('setup: the owner chooses a password from the email, and then really is the owner', async () => {
  const email = 'setup-owner@example.com';
  await makeOwner(google, DEMO.projectId, 'demo', null, { email, name: 'Kim' });
  const made = (await ownerNow(google, DEMO.projectId, email))!;
  assert.equal(made.email, email);
  assert.equal(made.login, 'never used');

  const { body } = await ask(`${AUTH}/emulator/v1/projects/${DEMO.projectId}/oobCodes`, 'GET');
  const sent = body.oobCodes.filter((one: { email: string }) => one.email === email);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].requestType, 'PASSWORD_RESET');
  assert.ok((await ask(`${LOGIN}/accounts:resetPassword?key=demo`, 'POST', { oobCode: sent[0].oobCode, newPassword: 'a-long-password' })).ok);
  const { body: login } = await logIn(email, 'a-long-password');
  assert.equal(login.localId, made.uid);
  assert.equal((await ownerNow(google, DEMO.projectId, email))!.login, 'used');

  // Through the security rules: an owner reads the record of someone else, and a stranger doesn't.
  const settings = `${DATABASE}/projects/${DEMO.projectId}/databases/(default)/documents/team?pageSize=5`;
  assert.ok((await ask(settings, 'GET', undefined, login.idToken)).ok);
  assert.ok(!(await ask(settings, 'GET')).ok);
});

test('setup: what stopped halfway is finished with the same id, and a stranger with that address is refused', async () => {
  const email = 'setup-halfway@example.com';
  const broken: Google = (service, method, path, body) => (path.endsWith('/accounts') ? Promise.reject(new Error('no connection')) : google(service, method, path, body));
  await assert.rejects(makeOwner(broken, DEMO.projectId, 'demo', null, { email, name: 'Kim' }));
  const halfway = (await ownerNow(google, DEMO.projectId, email))!;
  assert.equal(halfway.login, 'none');

  const { body: stranger } = await ask(`${LOGIN}/accounts:signUp?key=demo`, 'POST', { email, password: 'of-a-stranger', returnSecureToken: true });
  await assert.rejects(noStranger(google, DEMO.projectId, email, halfway.uid), /isn't an owner/);
  await assert.rejects(makeOwner(google, DEMO.projectId, 'demo', halfway, { email, name: 'Kim' }), /EMAIL_EXISTS/);
  await ask(`${LOGIN}/accounts:delete?key=demo`, 'POST', { idToken: stranger.idToken });

  await noStranger(google, DEMO.projectId, email, halfway.uid);
  await makeOwner(google, DEMO.projectId, 'demo', halfway, { email, name: 'Kim' });
  const finished = (await ownerNow(google, DEMO.projectId, email))!;
  assert.deepEqual(finished, { uid: halfway.uid, email, login: 'never used' });
});
