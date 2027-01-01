import { adminAddress } from '../../project.ts';

export default function NotFound() {
  return (
    <>
      <h1>This page isn’t on the website</h1>
      {/* Visitors never see this. */}
      {process.env.NODE_ENV === 'development' && <p>Is it new? Publish it in <a href={adminAddress}>the admin</a>. Then load this page again.</p>}
    </>
  );
}
