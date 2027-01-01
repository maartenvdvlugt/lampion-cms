# What a website can cost

Short version: stay on Firebase's free plan (Spark) if you can. Then nobody ever gets a bill. Only [uploading photos](set-up.md#uploading-photos-and-what-that-can-cost) and [plug-ins](plug-ins.md) need the paid plan (Blaze).

## What is free

On the free plan, Firestore gives you 50,000 reads and 20,000 changes a day. One read is one item, such as a page or a bike. The day ends at midnight in California, which is in the morning in Europe.

A website made with [Next.js](nextjs.md) uses very little of that. It remembers each page, and only reads Firestore again after you publish, or once an hour. A website that reads Firestore in the browser of each visitor uses a few reads for every page they open.

## When the free use of the day is finished

Nobody gets a bill. Firestore stops answering until the next day:

- **Next.js:** pages that it remembers stay online, and keep showing what they showed. A new page isn't there yet, and a page that you take off stays visible until Firestore answers again.
- **Without Next.js:** pages have no content, unless they were made before, while building.
- **The admin:** nobody can load or save anything.

## Can someone do this on purpose?

Yes. Public content can be read by anyone, as often as they like. That is true for every website: enough visitors at once can take it offline. The difference is in who pays. On the free plan, the worst that can happen is a day without the admin. On the paid plan there is **no maximum**.

It does take effort. In October 2026, Google asked $0.03 for 100,000 reads, and $0.12 for each GB sent after the first 10 GB of the month. So a bill of about $120 needs 1,000 GB of downloads. Look at [the prices of today](https://cloud.google.com/firestore/pricing), and at those of [Cloud Storage](https://cloud.google.com/storage/pricing) for photos.

## On the paid plan

1. Set a [budget alert](set-up.md#uploading-photos-and-what-that-can-cost) with a low amount, such as 5. It warns you, and stops nothing.
2. Let it go to a mailbox that someone reads, also after you hand over the website.
3. Got an alert that you don't understand? In the Firebase console, **Usage and billing** shows what is used.

## Plug-ins

Google counts how often a [plug-in](plug-ins.md) runs and for how long. In January 2027, 2 million runs a month were free, with a good amount of computer time, and a website for a shop uses a tiny part of that. Look at [the prices of today](https://firebase.google.com/pricing). Storing the code of the plug-in, and its keys, can cost a few cents a month.

The service behind it has its own price or limit, such as the number of builds at your host.

## What we don't advise

**App Check.** This Firebase service refuses requests that don't come from your own app. You switch it on for the whole database at once. Your website's server would then be refused too, because it reads without a login or a key. To get through, it would need a service account key, and that key goes around every [security rule](security-rules.md). That is a bigger risk than a bill. Google also says that App Check doesn't stop all abuse.

**Switching off billing automatically.** Google [describes how](https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications), with two warnings. Everything in the project stops, also what is free, and some of it may be deleted for good. And it can come too late, because the costs themselves arrive with a delay, sometimes of more than a day.

**Counting on a spend cap.** Google has [spend caps](https://firebase.google.com/docs/projects/billing/spend-caps) that do stop a service, but not for the database, photos or hosting.
