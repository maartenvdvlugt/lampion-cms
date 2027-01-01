/** Everything this website reads from Lampion goes through here. */
import { createLampion } from '@lampion-cms/next';
import config from '../bike-shop/lampion.config.ts';
import { DEMO, LOCAL } from '../local.ts';

export const admin = `http://localhost:${LOCAL.adminPort}`;

// `local` is only for trying Lampion on your own computer. Your own website doesn't have it.
export const lampion = createLampion(config, { firebase: DEMO, admin, local: LOCAL });
