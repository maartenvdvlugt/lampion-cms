import { safeLink } from '@lampion-cms/core';

/** People type "example.com" or an email address. Makes a real link of it, or null. */
export function linkFrom(typed: string): string | null {
  const text = typed.trim();
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)) return safeLink(`mailto:${text}`);
  // "example.com/prices", but not "localhost" or a word: that is probably a mistake.
  if (/^[^\s/:@#?]+\.[^\s/:@#?.]{2,}(?:[/?#]|$)/.test(text)) return safeLink(`https://${text}`);
  return safeLink(text);
}
