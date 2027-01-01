/**
 * Runs before `npm start` and `npm test`, and says in plain words what is missing.
 * Plain JavaScript without anything new, because it also has to run on an old Node.js.
 * Not as "prestart", because .npmrc switches such scripts off.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const JAVA = 25;
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const needed = JSON.parse(read('../package.json')).engines.node.replace('>=', '');

/** True when `has` is the same as `wants` or newer. */
const isEnough = (has, wants) => {
  const [a, b] = [has, wants].map((version) => version.split('.').map(Number));
  return a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1]);
};
const java = () => {
  // Java writes its version to the error output. On a Mac without Java, this command exists but fails.
  const { stderr } = spawnSync('java', ['-version'], { encoding: 'utf8' });
  return Number(/version "(\d+)/.exec(stderr || '')?.[1] ?? 0);
};

const missing = [];
if (!isEnough(process.versions.node, needed)) {
  missing.push(`Node.js ${needed} or newer. You have ${process.versions.node}.
    Download the version marked LTS from https://nodejs.org and install it.
    With nvm: nvm install --lts
    Then open a new terminal and run: npm install`);
} else if (!existsSync(new URL('../node_modules/vite', import.meta.url))) {
  missing.push(`The packages. Run: npm install
    Did that stop with an error? Then that error says what is wrong.`);
}
const found = java();
if (found < JAVA) {
  missing.push(`Java ${JAVA} or newer. ${found === 0 ? 'No Java was found.' : `You have ${found}.`}
    Download the newest version from https://adoptium.net and install it.
    Then open a new terminal.`);
}
if (missing.length > 0) {
  console.error(`\n  Lampion can't start yet. This is missing:\n\n${missing.map((what) => `  - ${what}`).join('\n\n')}\n`);
  process.exit(1);
}
