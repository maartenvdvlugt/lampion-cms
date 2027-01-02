/**
 * The pages of docs.lampion.dev, in the order of the menu. Each one is a file in `docs`.
 * A new file there needs a line here, or the build stops.
 */
export interface Page {
  /** The name of the file, without `.md`. Also the address, so don't change it once it is online. */
  name: string;
  /** In the menu. Short. */
  label: string;
  /** What you find there, in one sentence. For search engines and AI tools. */
  about: string;
}
export interface Group {
  label: string;
  /** For people who work on Lampion itself. AI tools may skip these. */
  contributors?: true;
  pages: readonly Page[];
}

export const HOME = 'README';

export const groups: readonly Group[] = [
  {
    label: 'Start here',
    pages: [
      { name: HOME, label: 'Welcome', about: 'What Lampion is, and what to read first.' },
      { name: 'try-it', label: 'Try it on your computer', about: 'Start the example website and its admin, without a Firebase account.' },
      { name: 'set-up', label: 'Set up a website', about: 'Every step from a new Firebase project to a website that your client can change.' },
      { name: 'firebase-by-hand', label: 'Firebase by hand', about: 'Every step of setting up Firebase in its console, instead of with one command.' },
      { name: 'ai-assistants', label: 'Build with an AI assistant', about: 'Prompts to copy for Claude Code, Codex, Copilot, Antigravity and others, and how to convert an existing website.' },
    ],
  },
  {
    label: 'Build your website',
    pages: [
      { name: 'content-model', label: 'Describe your content', about: 'Types, all kinds of fields, reading content, rich text, photos, and how everything is stored.' },
      { name: 'ready-made-sets', label: 'Ready-made sets', about: 'Products, events, a blog, a team, locations and questions to start from.' },
      { name: 'nextjs', label: 'With Next.js', about: 'Pages, lists, preview, search engines and new content right after publishing.' },
      { name: 'languages', label: 'Languages and regions', about: 'More languages, translated addresses, and prices per country.' },
      { name: 'forms', label: 'Contact forms', about: 'Put a contact form on your website, and what stops spam.' },
      { name: 'plug-ins', label: 'Plug-ins', about: 'Optional extras that need a secret key, such as an email for each message, your own login emails and building the website after publishing.' },
      { name: 'accessibility', label: 'Accessibility', about: 'The tips that editors see, what you check yourself, and how to try the admin with a screen reader.' },
      { name: 'ai-instructions-for-websites', label: 'Instructions for AI tools', about: 'The text for AGENTS.md in a website that uses Lampion. It says how to use it, and what never to do.' },
    ],
  },
  {
    label: 'Go live safely',
    pages: [
      { name: 'before-you-go-live', label: 'Before you go live', about: 'A list to tick off: access, security, costs, accessibility and handing it over.' },
      { name: 'hosting-the-admin', label: 'Hosting the admin', about: 'Why the admin needs its own address, and the headers that protect it.' },
      { name: 'security-rules', label: 'The security rules', about: 'Who can read and change what, and what the rules don’t protect against.' },
      { name: 'updating', label: 'Update Lampion', about: 'How an owner hears about a new version, how to update a website, and what the admin asks for that.' },
      { name: 'costs', label: 'What it can cost', about: 'What is free, what happens when that is used up, and how to avoid a surprise.' },
    ],
  },
  {
    label: 'Work on Lampion',
    contributors: true,
    pages: [
      { name: 'architecture', label: 'How it is built', about: 'Which part goes where, and why.' },
      { name: 'dependencies', label: 'Dependencies', about: 'Which packages Lampion uses, why, and what we build ourselves.' },
      { name: 'threat-model', label: 'The threat model', about: 'What someone could try against a Lampion website, what stops them, and which test proves it.' },
      { name: 'security-review', label: 'The security review', about: 'Questions to find security mistakes that no test knows yet.' },
    ],
  },
];
