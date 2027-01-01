import { safeLink } from '@lampion-cms/core';

/** People type "example.com" or an email address. Makes a real link of it, or null. */
export function linkFrom(typed: string): string | null {
  const text = typed.trim();
  const [name, domain, ...more] = text.split('@');
  if (name && domain && more.length === 0 && !/[/:]/.test(text) && isDomain(domain)) return safeLink(`mailto:${text}`);
  // "example.com/prices", but not "localhost" or a word: that is probably a mistake.
  if (isDomain(text.split(/[/?#]/, 1)[0] ?? '')) return safeLink(`https://${text}`);
  return safeLink(text);
}

function isDomain(text: string): boolean {
  const parts = text.split('.');
  return parts.length > 1 && (parts.at(-1) ?? '').length > 1 && parts.every((part) => part !== '' && !/[:@\s]/.test(part));
}
