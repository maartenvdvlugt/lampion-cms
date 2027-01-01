/** The server functions of this website. Only what is in `plugins` in lampion.config.ts. */
import { lampionPlugins } from '@lampion-cms/plugins';
import config from '../lampion.config.ts';
import { adminAddress } from '../project.ts';

export const lampion = lampionPlugins({ config, admin: adminAddress });
