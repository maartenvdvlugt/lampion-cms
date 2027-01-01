'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Menu({ links }: { links: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === path ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
