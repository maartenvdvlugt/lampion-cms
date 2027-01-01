/** Tells the website that something changed, so visitors don't have to wait for it. */

/** `type` is the type of content that changed. Never fails, because the change itself is saved. */
export type TellWebsite = (type: string) => Promise<void>;

/**
 * For a website that has the address `/lampion/refresh`, such as one with `@lampion-cms/next`.
 * Nothing secret goes along, and no login. When it doesn't work, the website finds the change
 * by itself a little later.
 */
export const tellWebsiteAt = (website: string): TellWebsite => async (type) => {
  try {
    const answer = await fetch(new URL('/lampion/refresh', website), { method: 'POST', body: type, credentials: 'omit', signal: AbortSignal.timeout(5000) });
    if (!answer.ok) console.warn(`Lampion: the website answered ${answer.status} to "refresh".`);
  } catch (error) {
    console.warn('Lampion: the website did not answer to "refresh".', error);
  }
};
