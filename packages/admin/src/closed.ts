/**
 * When the admin refuses to open. No React and no Firebase, because it comes before both.
 *
 * - `framed`: another website shows the admin inside itself. It could hide it, and let someone
 *   click "Publish" while they think they click something else. The headers in
 *   docs/hosting-the-admin.md stop that too, but a developer can forget those.
 * - `sameAddress`: the website and the admin share an address. Every script on the website,
 *   also one from someone else, could then use the login of the editor.
 */
import type { Texts } from './texts.ts';

export type Reason = 'framed' | 'sameAddress';

interface View {
  self: unknown;
  top: unknown;
  location: { origin: string };
}

export function whyClosed({ self, top, location }: View, website: string): Reason | null {
  if (top !== self) return 'framed';
  return new URL(website).origin === location.origin ? 'sameAddress' : null;
}

export function stayClosed(element: HTMLElement, reason: Reason, t: Texts['closed']): void {
  const main = document.createElement('main');
  main.className = 'door';
  const text = document.createElement('p');
  text.textContent = t[reason];
  main.append(text);
  if (reason === 'framed') {
    const link = document.createElement('a');
    Object.assign(link, { href: location.href, target: '_blank', rel: 'noopener', textContent: t.open });
    main.append(link);
  }
  element.replaceChildren(main);
}
