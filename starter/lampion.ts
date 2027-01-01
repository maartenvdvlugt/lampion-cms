/** Everything this website reads from Lampion goes through here. */
import { createLampion } from '@lampion-cms/next';
import config from './lampion.config.ts';
import { adminAddress, firebase } from './project.ts';

export const lampion = createLampion(config, { firebase, admin: adminAddress });
