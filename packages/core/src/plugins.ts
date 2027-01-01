/**
 * The plug-ins that a website can have, and which ones this website chose.
 *
 * Only names and choices. The server functions are in packages/plugins, and the keys are in
 * Google's Secret Manager. Nothing in here is secret: the admin and the website read it too.
 */
import type { Config } from './config.ts';
import { isPlainEmail } from './contact.ts';
import { isButtonColor } from './emails.ts';

/** Who builds and hosts the website. */
export const REBUILD_HOSTS = { netlify: 'Netlify', vercel: 'Vercel', cloudflare: 'Cloudflare' } as const;
export type RebuildHost = keyof typeof REBUILD_HOSTS;

/** Who sends the emails. */
export const EMAIL_SERVICES = { ahasend: 'AhaSend', lettermint: 'Lettermint', resend: 'Resend' } as const;
export type EmailService = keyof typeof EMAIL_SERVICES;
export interface EmailPlugin {
  service: EmailService;
  /** The address that emails come from. Its domain has to be confirmed at the service. */
  from: string;
  /** Only for AhaSend: the id of your account. Not secret. */
  account?: string;
  /** The color of your website, for the button in emails. Dark enough for white words: "#1d4ed8". */
  color?: string;
}
/** An owner chooses at most this many people who get an email for each message. Also in firestore.rules. */
export const MAX_RECIPIENTS = 5;

export interface Plugins {
  /**
   * Where Google runs the server functions, near your database: "europe-west1" for the database
   * location `eur3`, and "us-central1" for `nam5`.
   */
  region: string;
  /** Builds the website again after publishing. Not for Next.js, which refreshes by itself. */
  rebuild?: { host: RebuildHost };
  /** Sends emails, such as for a new message from a form. */
  email?: EmailPlugin;
}

const REGION = /^[a-z]+-[a-z]+\d{1,2}$/;

export function checkPlugins({ plugins }: Config, mistakes: string[]): void {
  if (plugins === undefined) return;
  if (!REGION.test(plugins.region)) {
    mistakes.push(`plugins.region is "${plugins.region}", but must be a region of Google Cloud, such as "europe-west1".`);
  }
  if (plugins.rebuild && !Object.hasOwn(REBUILD_HOSTS, plugins.rebuild.host)) {
    mistakes.push(`plugins.rebuild.host is "${plugins.rebuild.host}", but must be one of: ${Object.keys(REBUILD_HOSTS).join(', ')}.`);
  }
  if (plugins.email) checkEmail(plugins.email, mistakes);
}

function checkEmail({ service, from, account, color }: EmailPlugin, mistakes: string[]): void {
  if (!Object.hasOwn(EMAIL_SERVICES, service)) {
    mistakes.push(`plugins.email.service is "${service}", but must be one of: ${Object.keys(EMAIL_SERVICES).join(', ')}.`);
  }
  if (!isPlainEmail(from)) mistakes.push(`plugins.email.from is "${from}", but must be only an email address, such as "website@example.com".`);
  if (color !== undefined && !isButtonColor(color)) {
    mistakes.push(`plugins.email.color is "${color}", but must be a color such as "#1d4ed8", dark enough to read white words on.`);
  }
  if (service === 'ahasend' && !/^[0-9a-f-]{36}$/.test(account ?? '')) {
    mistakes.push('plugins.email.account must be the id of your account at AhaSend, such as "3f2b8c1e-…". See docs/plug-ins.md of Lampion.');
  }
}

/** Why a plug-in didn't work the last time. */
export type PluginProblem =
  /** The key or secret address is missing, or isn't what this service uses. */
  | 'no-key'
  /** The service doesn't accept the key, or refuses the request. */
  | 'refused'
  /** The service gave no answer, or said that it is too busy. */
  | 'unavailable'
  /** Firebase doesn't let the plug-in make the link for a login. */
  | 'no-rights';
export const PLUGIN_PROBLEMS: readonly PluginProblem[] = ['no-key', 'refused', 'unavailable', 'no-rights'];
