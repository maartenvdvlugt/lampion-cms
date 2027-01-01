import { lampion } from '../../../lampion.ts';

/** The admin calls this after publishing, so visitors see the change right away. */
export const POST = lampion.refresh;
