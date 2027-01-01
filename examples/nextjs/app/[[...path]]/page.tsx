import type { Params } from '@lampion-cms/next';
import { lampion } from '../../lampion.ts';
import { Show } from '../Show.tsx';

/** Every page of the website comes through here. */
export default async function Page({ params }: { params: Params }) {
  if (await lampion.isAccount(params)) return <lampion.Account params={params} />;
  return <Show item={await lampion.find(params)} />;
}

/** The title in search results. Without one here, it is the name of the page in the admin. */
const TITLES: Partial<Record<string, string>> = { newsPage: 'News', bikesPage: 'Bikes for sale' };

export async function generateMetadata({ params }: { params: Params }) {
  if (await lampion.isAccount(params)) return lampion.accountMetadata(params);
  const item = await lampion.find(params);
  return lampion.metadata(item, { title: TITLES[item.type] });
}

/** Every page is made before the first visitor comes. */
export const generateStaticParams = () => lampion.staticParams();
