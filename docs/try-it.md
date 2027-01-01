# Try it on your computer

See what Lampion does, with an example website. You don't need a Firebase account, and nothing leaves your computer.

## Start it

You need [Node.js](https://nodejs.org) 24.12 or newer, and [Java](https://adoptium.net) 25 or newer. Java runs Firebase's test version. Check what you have with `node -v` and `java -version`.

```sh
git clone https://github.com/maartenvdvlugt/lampion-cms
cd lampion-cms
npm run newest
npm start
```

The first time, this downloads Firebase's test version. Wait until you see "Lampion is running".

## Look around

1. Open the admin at <http://localhost:5174>. Log in as `noor@example.com` with the password `lampion-demo`.
2. Open **Repairs** and change a price. It saves by itself.
3. Choose **Preview** to see the page with your change. Visitors don't see it yet.
4. Choose **Check and publish**, and then **Publish**.
5. Choose **See it** to open the example website with your new price. Or choose **Put the old version back**. **History** has every version.
6. Open **News** and choose **New post**. Or open **Bikes for sale**, move a bike with the arrows, and choose **Publish order**.
7. Open **People** and invite someone. Nothing is really sent: the test version keeps the email to confirm the address, and prints its link in your terminal.
8. Open **Settings**, choose **Blaze** and switch on uploading. Then add a photo in **Media**. Here it is free: nothing is sent to Google.

To see the admin as on a phone, make the window narrow. Everything you change is gone when you stop with Ctrl+C.

The website is plain HTML. To see the same one [made with Next.js](nextjs.md), use `npm run start:next` instead. That one also has pages for members. Open **Club** and log in as `mila@example.com`, with the same password as the owner. Sem (`sem@example.com`) is still waiting: approve Sem in the admin, under **People**.

## Next

Do you want this for your own website? [Set up a website with Lampion](set-up.md).
