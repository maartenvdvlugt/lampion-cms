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

/**
 * Where your admin is. This is the only place. See "An own address for the admin" in
 * docs/set-up.md of Lampion before you change it, such as to https://admin.my-website.example
 */
const admin = 'https://my-project.web.app';

const onMyComputer = process.env.NODE_ENV === 'development';
export const adminAddress = onMyComputer ? 'http://localhost:5174' : admin;
export const websiteAddress = onMyComputer ? 'http://localhost:3000' : config.site.url;
