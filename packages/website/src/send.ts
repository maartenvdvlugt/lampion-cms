/**
 * Sends what a visitor typed in a form. Runs in the browser, straight to Firestore.
 *
 * There is no server in between, so this also works on Firebase's free plan. What a stranger can
 * store is decided by `/messages` in firebase/firestore.rules, and not here.
 */
import { COLLECTIONS, isObject, MAX_PER_HOUR, messageId, newMessage, TRAP, type FormInLanguage, type StoredMessage, type Typed } from '@lampion-cms/core';

export interface MessageTarget {
  projectId: string;
  /** Only for Firebase's test version, such as "http://127.0.0.1:8080". */
  server?: string | undefined;
}

/** How many numbers to try. When most are taken, a robot is busy and the website is "full" this hour. */
const TRIES = 8;

/** True when the message arrived. False when it didn't: then show `form.failed`. */
export async function sendMessage(target: MessageTarget, form: FormInLanguage, typed: Typed): Promise<boolean> {
  // A robot hears that it worked, so it has no reason to try something else.
  if (typed(TRAP)) return true;
  const { message, problems } = newMessage(form, typed);
  if (problems.length > 0) return false;
  try {
    let now = new Date();
    const places = Array.from({ length: MAX_PER_HOUR }, (_, place) => place);
    for (let tries = 0; tries < TRIES; tries++) {
      const [place] = places.splice(Math.floor(Math.random() * places.length), 1);
      const answer = await store(target, messageId(now, place!), message);
      if (answer.ok) return true;
      // Refused: this number is taken, the clock of this computer is wrong, or forms are switched off.
      if (answer.status !== 403 && answer.status !== 409) return false;
      if (tries === 0) {
        const { open, time } = await ask(target);
        if (!open) return false;
        now = time;
      }
    }
  } catch {
    // No connection.
  }
  return false;
}

const documents = ({ projectId }: MessageTarget) => `projects/${projectId}/databases/(default)/documents`;
const post = (target: MessageTarget, what: string, body: object) =>
  fetch(`${target.server ?? 'https://firestore.googleapis.com'}/v1/${documents(target)}:${what}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const store = (target: MessageTarget, id: string, { form, language, fields }: StoredMessage) =>
  post(target, 'commit', {
    writes: [{
      update: {
        name: `${documents(target)}/${COLLECTIONS.messages}/${id}`,
        fields: {
          form: { stringValue: form },
          language: { stringValue: language },
          fields: { stringValue: fields },
          read: { booleanValue: false },
        },
      },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: { exists: false },
    }],
  });

/** Whether forms are switched on, and what time it really is. */
async function ask(target: MessageTarget): Promise<{ open: boolean; time: Date }> {
  const answer: unknown = await (await post(target, 'batchGet', { documents: [`${documents(target)}/${COLLECTIONS.settings}/forms`] })).json();
  const row: unknown = Array.isArray(answer) ? answer[0] : undefined;
  if (!isObject(row) || typeof row.readTime !== 'string') return { open: false, time: new Date() };
  const fields = isObject(row.found) ? row.found.fields : undefined;
  const open = isObject(fields) && isObject(fields.open) && fields.open.booleanValue === true;
  return { open, time: new Date(row.readTime) };
}
