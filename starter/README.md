# My website

Made with [Lampion](https://github.com/maartenvdvlugt/lampion-cms).

| Command | What it does |
| --- | --- |
| `npm run dev` | The website on your own computer, at <http://localhost:3000> |
| `npm run admin` | The admin on your own computer, at <http://localhost:5174> |
| `npm run deploy:admin` | Puts the admin on Firebase Hosting |
| `npm run deploy:rules` | Puts the security rules in your Firebase project |
| `npm run deploy:plugins` | Puts the [plug-ins](https://github.com/maartenvdvlugt/lampion-cms/blob/main/docs/plug-ins.md) in your Firebase project, when you use them |
| `npm run deploy:storage` | The same for uploaded photos and files, when you switch on uploading |

On your own computer you see and change the real content, in your Firebase project.

| File | What is in it |
| --- | --- |
| `lampion.config.ts` | What editors can change |
| `project.ts` | Your Firebase project and the addresses |
| `app/Show.tsx`, `app/website.css` | What the website looks like |
