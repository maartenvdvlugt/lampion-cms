import { startAdmin } from '@lampion-cms/admin';
import { DEMO, LOCAL } from '../../local.ts';
import config from '../lampion.config.ts';

startAdmin(document.getElementById('app')!, {
  config,
  firebase: DEMO,
  help: { name: 'Robin', phone: '555 0188', email: 'robin@webstudio.example' },
  local: { ...LOCAL, website: `http://localhost:${LOCAL.websitePort}` },
});
