import { lampion } from '../../../../lampion.ts';

/** The text of every page, for the search of visitors. Made once, and again after publishing. */
export const GET = lampion.searchFile;
export const generateStaticParams = lampion.searchLanguages;
export const dynamic = 'force-static';
