import type { Params } from '@lampion-cms/next';
import { lampion } from '../../lampion.ts';
import { Show } from '../Show.tsx';

/** Every page of the website comes through here. */
export default async function Page({ params }: { params: Params }) {
  if (await lampion.isAccount(params)) return <lampion.Account params={params} />;
  return <Show item={await lampion.find(params)} />;
}

export const generateMetadata = async ({ params }: { params: Params }) =>
  (await lampion.isAccount(params)) ? lampion.accountMetadata(params) : lampion.metadata(await lampion.find(params));
/** Every page is made before the first visitor comes. */
export const generateStaticParams = () => lampion.staticParams();
