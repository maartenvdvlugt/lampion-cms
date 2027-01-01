/** Your Firebase project, and where everything is. Nothing here is secret. */
import config from './lampion.config.ts';

/** From the Firebase console: Project settings, General, Your apps. */
export const firebase = {
  projectId: 'my-project',
  apiKey: 'paste it here',
  authDomain: 'my-project.firebaseapp.com',
  // Only for uploading photos and files. See "Uploading photos" in docs/set-up.md of Lampion.
  // storageBucket: 'my-project.firebasestorage.app',
};

const onMyComputer = process.env.NODE_ENV === 'development';
export const adminAddress = onMyComputer ? 'http://localhost:5174' : 'https://my-project.web.app';
export const websiteAddress = onMyComputer ? 'http://localhost:3000' : config.site.url;
