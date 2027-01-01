'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Menu({ label, links }: { label: string; links: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <nav aria-label={label}>
      {links.map(([href, name]) => (
        <Link key={href} href={href} aria-current={href === path ? 'page' : undefined}>
          {name}
        </Link>
      ))}
    </nav>
  );
}
