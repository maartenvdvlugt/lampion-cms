/**
 * Who may do what. This copy is for the admin, to hide buttons that won't work.
 * The real check is in firebase/firestore.rules, and a test keeps the two equal.
 */
export const RIGHTS = [
  /** Write drafts and move them to the bin. */
  'content.edit',
  /** Put content on the website, take it off, and put the old version back. */
  'content.publish',
  /** Delete content and photos for good. */
  'content.purge',
  /** Approve, block and remove visitors. */
  'visitors.manage',
  'settings.manage',
  /** Read and delete what visitors sent with a form. Messages hold personal data. */
  'messages.manage',
] as const;
export type Right = (typeof RIGHTS)[number];

/**
 * Managing the team isn't in this list, because only owners can do that. As a
 * right, it would let someone with a custom role make themselves owner.
 */
export const ROLES: Readonly<Record<'owner' | 'editor', readonly Right[]>> = {
  owner: RIGHTS,
  editor: ['content.edit', 'content.publish', 'messages.manage'],
};

/** Rights that can also be given for one section, written as "content.edit:news". */
export type RightInSection = `${'content.edit' | 'content.publish'}:${string}`;

export const can = (
  rights: readonly (Right | RightInSection)[],
  right: Right,
  section?: string,
): boolean =>
  rights.includes(right) ||
  (section !== undefined &&
    (right === 'content.edit' || right === 'content.publish') &&
    rights.includes(`${right}:${section}`));
