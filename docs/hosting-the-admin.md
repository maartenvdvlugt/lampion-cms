# Hosting the admin

> [!NOTE]
> Lampion can't be installed yet. This page says what the place where you host the admin has to do.

## Its own address

Give the admin its own address, such as `admin.example.com`. On the same address as the website, every script on the website could use the login of an editor, also a script from someone else. The admin refuses to open there.

Another port, subdomain or domain is fine. Another folder, such as `example.com/admin`, is not.

## Headers

A header is a line that the host sends along with every file. These tell the browser what it must not allow. Copy them from [the example for Firebase Hosting](../examples/bike-shop/admin/firebase.json), and change `https://kadecycles.example` to the address of your website. It is in there twice: `frame-src` is for the preview, and `connect-src` for telling the website that something is published.

| Header | What it stops |
| --- | --- |
| `Content-Security-Policy` with `frame-ancestors 'none'` | Another website that shows your admin invisibly inside itself, so that an editor clicks "Publish" without knowing it. This is called clickjacking |
| `X-Frame-Options` | The same, in old browsers |
| The rest of `Content-Security-Policy` | Scripts from anywhere else, and sending content to an unknown address |
| `Cross-Origin-Opener-Policy` | A website that opened the admin and then keeps control over its window |
| `X-Content-Type-Options` | A file that the browser runs as something else |
| `Referrer-Policy` | Telling other websites the address of your admin |

The admin also checks by itself whether it is inside another website, and then doesn't open. So a forgotten header isn't a disaster, but the headers are the stronger protection.

On another host, set the same headers in its own way. Most hosts have a settings file for it. To check, open the admin, and look at the first file under Network in the developer tools of your browser.

These headers are for the admin only. Your website has to let the admin put it in a frame, for the [preview](architecture.md#preview).

If you switch on reCAPTCHA for logins in Firebase, the policy also has to allow the addresses that Google names for it.

## Settings in Firebase

To upload photos and files, your project needs the Blaze plan. Google then charges for what you use, and a budget alert only warns you. In the Firebase console, open **Storage** and choose **Get started**. Install `storage.rules`, and allow it when Firebase asks whether Storage may read the database. Give the admin the `storageBucket` from your Firebase config. Then an owner switches uploading on under **Settings** in the admin.

In the Firebase console, open **Authentication**, then **Settings**, then **Authorized domains**. Add the address of the admin, such as `admin.example.com`. Then the email that someone gets after an invitation leads back to it.

In the Firebase console, open **Authentication**, then **Settings**, then **User actions**. Check that **Email enumeration protection** is on. Without it, a stranger can ask Firebase which email addresses have a login. It is on by default for projects made after 15 September 2023.
