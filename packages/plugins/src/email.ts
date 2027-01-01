/** Hands an email to the service that the developer chose. They all want the same things, in other words. */
import { isPlainEmail, type EmailPlugin, type EmailService } from '@lampion-cms/core';
import { PluginError, post, type Request, type Work } from './work.ts';

export interface Email {
  /** One person. So nobody sees the address of someone else. */
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Where an answer goes. Without it: the address that the email comes from. */
  replyTo?: string | null;
  /** The same for the same email, so that trying again never sends two. */
  key: string;
}

/** Sender and email, ready for a header: on one line and without signs that mean something there. */
const inHeader = (text: string, max: number): string => text.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, max);
const nameIn = (text: string): string => inHeader(text.replace(/["<>\\,;:@()[\]]/g, ' '), 60);

interface Ready {
  from: string;
  name: string;
  to: string;
  subject: string;
  text: string;
  html: string | undefined;
  replyTo: string | null;
}
type ToRequest = (plugin: EmailPlugin, key: string, email: Ready) => Request;
/** None of them may follow who opens an email or clicks in it. */
const SERVICES: Record<EmailService, ToRequest> = {
  ahasend: ({ account }, key, { from, name, to, subject, text, html, replyTo }) => ({
    address: `https://api.ahasend.com/v2/accounts/${account}/messages`,
    headers: { Authorization: `Bearer ${key}` },
    body: {
      from: { email: from, name }, recipients: [{ email: to }], subject, text_content: text, ...(html && { html_content: html }),
      ...(replyTo && { reply_to: { email: replyTo } }), tracking: { open: false, click: false },
    },
  }),
  lettermint: (_, key, { from, name, to, subject, text, html, replyTo }) => ({
    address: 'https://api.lettermint.co/v1/send',
    headers: { 'x-lettermint-token': key },
    body: {
      from: `"${name}" <${from}>`, to: [to], subject, text, ...(html && { html }),
      ...(replyTo && { reply_to: [replyTo] }), settings: { track_opens: false, track_clicks: false },
    },
  }),
  resend: (_, key, { from, name, to, subject, text, html, replyTo }) => ({
    address: 'https://api.resend.com/emails',
    headers: { Authorization: `Bearer ${key}` },
    body: { from: `"${name}" <${from}>`, to: [to], subject, text, ...(html && { html }), ...(replyTo && { reply_to: replyTo }) },
  }),
};

/** Sends one email. Throws a `PluginError` when the service doesn't take it. */
export async function send(work: Work, { to, subject, text, html, replyTo, key: id }: Email): Promise<void> {
  const plugin = work.config.plugins?.email;
  if (!plugin) return;
  const key = work.key.trim();
  // A key with a line in it could add a header of its own.
  if (!/^[\x21-\x7e]{8,300}$/.test(key)) throw new PluginError('no-key', "LAMPION_EMAIL_KEY is missing, or isn't a key.");
  if (!isPlainEmail(to)) throw new PluginError('refused', "the address isn't an ordinary email address.");
  const request = SERVICES[plugin.service](plugin, key, {
    from: plugin.from,
    name: nameIn(work.config.site.name),
    to,
    subject: inHeader(subject, 150),
    text,
    html,
    replyTo: replyTo && isPlainEmail(replyTo) ? replyTo : null,
  });
  const answer = await post(work, { ...request, headers: { ...request.headers, 'Idempotency-Key': id } });
  if (plugin.service !== 'ahasend') return;
  // AhaSend says for each address whether it takes it, also when the request itself was fine.
  const { data } = (await answer.json().catch(() => ({}))) as { data?: { status?: unknown }[] };
  if (Array.isArray(data) && data.some((one) => one?.status === 'error')) throw new PluginError('refused', 'the service refused the address.');
}
