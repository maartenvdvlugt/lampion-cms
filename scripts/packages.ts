/**
 * Turns the packages into files that any project can install: plain JavaScript, with the types
 * next to it. In this repository everything runs straight from the TypeScript, without this step.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (...path: string[]) => join(root, ...path);
export const PACKAGES = ['core', 'website', 'visitors', 'search', 'next', 'editor', 'admin', 'plugins'] as const;

interface Manifest {
  name: string;
  version: string;
  private?: true;
  exports: string | Record<string, string>;
  [more: string]: unknown;
}

export function run(command: string, options: string[], cwd = root): string {
  // On Windows npm is a script, which only starts in a shell. A shell needs quotes around a folder with a space.
  const inShell = process.platform === 'win32' && command === 'npm';
  const { status, stdout, stderr } = spawnSync(command, inShell ? options.map((one) => `"${one}"`) : options, { cwd, encoding: 'utf8', shell: inShell });
  if (status !== 0) throw new Error(`"${command} ${options.join(' ')}" failed.\n${stdout}${stderr}`);
  return stdout;
}

/** From "./src/index.ts" to what Node.js and TypeScript each need. */
const built = (path: string) => {
  const name = path.replace(/^\.\/src\//, './').replace(/\.tsx?$/, '');
  return { types: `${name}.d.ts`, default: `${name}.js` };
};

/** Makes an installable file of each package in `folder`, and gives back their names. */
export function buildPackages(folder: string): string[] {
  rmSync(at('dist'), { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  return PACKAGES.map((name) => {
    const from = at('packages', name);
    const to = at('dist', name);
    mkdirSync(to, { recursive: true });
    writeFileSync(
      join(to, 'tsconfig.json'),
      JSON.stringify({
        extends: '../../tsconfig.json',
        compilerOptions: {
          // packages/next is checked the way Next.js does it. See examples/nextjs/tsconfig.json.
          ...(name === 'next' && { module: 'esnext', moduleResolution: 'bundler', types: ['node', 'next'] }),
          noEmit: false,
          declaration: true,
          rewriteRelativeImportExtensions: true,
          rootDir: `../../packages/${name}/src`,
          outDir: '.',
        },
        include: [`../../packages/${name}/src`],
        exclude: [],
      }),
    );
    run(process.execPath, [at('node_modules/typescript/bin/tsc'), '-p', join(to, 'tsconfig.json')]);
    rmSync(join(to, 'tsconfig.json'));
    // Styles and fonts.
    for (const file of globSync('**/*.{css,woff2,txt}', { cwd: join(from, 'src') })) {
      mkdirSync(dirname(join(to, file)), { recursive: true });
      cpSync(join(from, 'src', file), join(to, file));
    }
    cpSync(at('LICENSE'), join(to, 'LICENSE'));
    const { private: _, exports, ...manifest } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')) as Manifest;
    const entries = typeof exports === 'string' ? { '.': exports } : exports;
    writeFileSync(
      join(to, 'package.json'),
      JSON.stringify({ ...manifest, exports: Object.fromEntries(Object.entries(entries).map(([key, path]) => [key, built(path)])) }, null, 2),
    );
    const [packed] = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', folder], to)) as [{ filename: string }];
    return packed.filename;
  });
}
