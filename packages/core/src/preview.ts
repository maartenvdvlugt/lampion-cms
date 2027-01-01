/**
 * How the admin shows changes that aren't published yet.
 *
 * The admin opens the website inside a frame. The website asks for the preview, and the
 * admin hands over the draft, from one browser window to the other. So the website never
 * needs a login, and drafts stay closed to visitors.
 */
import type { Content } from './items.ts';
import { isObject } from './problems.ts';

/** What the admin hands over. Read `data` with `parseItem`, like everything else. */
export interface Preview {
  id: string;
  data: unknown;
}
export type PreviewContent = Omit<Content, 'schema' | 'sort' | 'files' | 'revision'>;

const ASK = 'lampion:ask-for-preview';
const GIVE = 'lampion:preview';

/**
 * For the website. Gives the item to show instead of the published one, or null for visitors.
 *
 * `admin` is the address of your admin. Other websites can also put yours in a frame, and
 * what they send is ignored.
 */
export function askForPreview(admin: string, patience = 2000): Promise<Preview | null> {
  if (window.parent === window) return Promise.resolve(null);
  const origin = new URL(admin).origin;
  return new Promise((resolve) => {
    const finish = (preview: Preview | null) => {
      removeEventListener('message', listen);
      clearTimeout(timer);
      resolve(preview);
    };
    const listen = (event: MessageEvent<unknown>) => {
      if (event.origin !== origin || event.source !== window.parent) return;
      const { data } = event;
      if (!isObject(data) || data.kind !== GIVE || typeof data.id !== 'string') return;
      finish({ id: data.id, data: data.data });
    };
    const timer = setTimeout(() => finish(null), patience);
    addEventListener('message', listen);
    window.parent.postMessage({ kind: ASK }, origin);
  });
}

/** For the admin. Answers every time the website in the frame asks. Gives back how to stop. */
export function givePreview(
  frame: HTMLIFrameElement,
  website: string,
  preview: () => { id: string; data: PreviewContent },
  onAsked: () => void,
): () => void {
  const { origin } = new URL(website);
  const listen = (event: MessageEvent<unknown>) => {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    if (!isObject(event.data) || event.data.kind !== ASK) return;
    frame.contentWindow?.postMessage({ kind: GIVE, ...preview() }, origin);
    onAsked();
  };
  addEventListener('message', listen);
  return () => removeEventListener('message', listen);
}
