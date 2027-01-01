/** Everything this website reads from Lampion goes through here. */
import { createLampion } from '@lampion-cms/next';
import config from './lampion.config.ts';
import { adminAddress, firebase } from './project.ts';

/** What visitors see as the title. The other pages have their name in the admin. */
const TITLES: Partial<Record<string, string>> = { home: 'Home', newsPage: 'News' };

export const lampion = createLampion(config, { firebase, admin: adminAddress, titleOf: ({ type }) => TITLES[type] });
