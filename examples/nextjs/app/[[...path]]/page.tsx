import type { Params } from '@lampion-cms/next';
import { lampion } from '../../lampion.ts';
import { wordsIn } from '../../../no-framework/words.ts';
import { Show } from '../Show.tsx';

/** Every page of the website comes through here. */
export default async function Page({ params }: { params: Params }) {
  if (await lampion.isAccount(params)) return <lampion.Account params={params} />;
  return <Show item={await lampion.find(params)} />;
}

export async function generateMetadata({ params }: { params: Params }) {
  if (await lampion.isAccount(params)) return lampion.accountMetadata(params);
  const item = await lampion.find(params);
  // For search results. Without this, the title is the name of the page in the admin, such as "News page".
  const title = item.type === 'newsPage' || item.type === 'bikesPage' ? wordsIn(item.language).pages[item.type] : undefined;
  return lampion.metadata(item, { title });
}

/** Every page is made before the first visitor comes. */
export const generateStaticParams = () => lampion.staticParams();
