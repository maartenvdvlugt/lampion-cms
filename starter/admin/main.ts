import { startAdmin } from '@lampion-cms/admin';
import config from '../lampion.config.ts';
import { firebase, websiteAddress } from '../project.ts';

startAdmin(document.getElementById('app')!, {
  config,
  firebase,
  website: websiteAddress,
  // Visitors see a change right after publishing.
  refresh: true,
  // Who can your client ask for help? It is in the menu of the admin.
  // help: { name: 'Robin', phone: '555 0188', email: 'robin@webstudio.example' },
});
