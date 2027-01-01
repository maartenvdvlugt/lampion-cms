/**
 * The only place that decides which links are allowed.
 *
 * A link can run code on the website when it starts with "javascript:", so we
 * list what is allowed and refuse everything else.
 */
const ALLOWED_PROTOCOLS = ['https:', 'http:', 'mailto:', 'tel:'];

// Browsers ignore some of these inside an address, which can hide what it really is.
const SPACES_CONTROLS_BACKSLASH = /[\s\\\p{Cc}\p{Cf}]/u;

/** Gives the link back when it is safe to put in an `href`, and otherwise null. */
export function safeLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const link = value.trim();
  if (link === '' || link.length > 2000 || SPACES_CONTROLS_BACKSLASH.test(link)) return null;

  if (link.startsWith('#')) return link;
  // "/contact" stays on this website, "//example.com" doesn't.
  if (link.startsWith('/')) return link.startsWith('//') ? null : link;

  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.includes(url.protocol)) return null;
  // "https://your-bank.com@example.com" opens example.com.
  if (url.username !== '' || url.password !== '') return null;
  return link;
}

/** An image on the web or on the website itself. Stricter than a link. */
export function safeImageAddress(value: unknown): string | null {
  const link = safeLink(value);
  if (link === null) return null;
  return link.startsWith('/') || link.toLowerCase().startsWith('https://') ? link : null;
}
