/** Where everything runs when you try Lampion on your own computer. Matches firebase/firebase.json. */
export const LOCAL = {
  host: '127.0.0.1',
  authPort: 9099,
  firestorePort: 8080,
  storagePort: 9199,
  websitePort: 5173,
  adminPort: 5174,
};
/** A project name that starts with "demo-" can never reach a real Firebase project. */
export const DEMO = { projectId: 'demo-lampion', apiKey: 'demo', storageBucket: 'demo-lampion.appspot.com' };
