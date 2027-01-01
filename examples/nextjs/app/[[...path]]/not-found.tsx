import { lampion } from '../../lampion.ts';
import { showForMember } from '../members.tsx';

/** Nobody can see here whether a page for members exists, until they log in. */
export default function NotFound() {
  return (
    <lampion.MembersOnly show={showForMember}>
      <title>Not found | Kade Cycles</title>
      <h1>This page isn’t on the website</h1>
    </lampion.MembersOnly>
  );
}
