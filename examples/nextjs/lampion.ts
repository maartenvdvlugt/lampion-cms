/** Everything this website reads from Lampion goes through here. */
import { createLampion } from '@lampion-cms/next';
import config from '../bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from '../local.ts';
import { wordsIn } from '../no-framework/words.ts';

export const admin = `http://localhost:${LOCAL.adminPort}`;

// `local` is only for trying Lampion on your own computer. Your own website doesn't have it.
export const lampion = createLampion(config, {
  firebase: DEMO,
  admin,
  local: LOCAL,
  // The same names as in the menu. Items of a list, such as a news post, keep their own title.
  titleOf: ({ type, language }) => {
    const pages: Partial<Record<string, string>> = wordsIn(language).pages;
    return pages[type];
  },
});
