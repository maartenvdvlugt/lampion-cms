/**
 * The plug-ins that a website can have, and which ones this website chose.
 *
 * Only names and choices. The server functions are in packages/plugins, and the keys are in
 * Google's Secret Manager. Nothing in here is secret: the admin and the website read it too.
 */
import type { Config } from './config.ts';

/** Who builds and hosts the website. */
export const REBUILD_HOSTS = { netlify: 'Netlify', vercel: 'Vercel', cloudflare: 'Cloudflare' } as const;
export type RebuildHost = keyof typeof REBUILD_HOSTS;

export interface Plugins {
  /**
   * Where Google runs the server functions, near your database: "europe-west1" for the database
   * location `eur3`, and "us-central1" for `nam5`.
   */
  region: string;
  /** Builds the website again after publishing. Not for Next.js, which refreshes by itself. */
  rebuild?: { host: RebuildHost };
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
}

/** Why a plug-in didn't work the last time. */
export type PluginProblem =
  /** The key or secret address is missing, or isn't what this service uses. */
  | 'no-key'
  /** The service doesn't accept the key, or refuses the request. */
  | 'refused'
  /** The service gave no answer, or said that it is too busy. */
  | 'unavailable';
export const PLUGIN_PROBLEMS: readonly PluginProblem[] = ['no-key', 'refused', 'unavailable'];
