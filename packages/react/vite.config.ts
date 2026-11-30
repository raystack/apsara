import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import browserslist from 'browserslist';
import cssnano from 'cssnano';
import { browserslistToTargets, Features, transform } from 'lightningcss';
import postcss from 'postcss';
import { defineConfig, type Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

const root = import.meta.dirname;
const externals = [
  ...Object.keys(pkg.dependencies),
  ...Object.keys(pkg.peerDependencies)
];
const targets = browserslistToTargets(browserslist(pkg.browserslist));

/**
 * Adds vendor prefixes with Lightning CSS, then minifies with cssnano 7.
 * cssnano 7 writes rules in the same form as the 1.x builds, so an app that
 * loads 1.x and this version drops the 1.x rules that this version repeats.
 */
const minifyCss = async (code: string, path: string) => {
  const prefixed = transform({
    filename: path,
    code: Buffer.from(code),
    targets,
    // Fallbacks for oklch() would add about 11% to style.css (gzip).
    exclude: Features.Colors
  }).code.toString();
  // `from` lets cssnano read the browserslist in package.json.
  const result = await postcss([cssnano()]).process(prefixed, { from: path });
  return result.css;
};

/**
 * Minifies `style.css` and writes `style-no-fonts.css`. Each output writes
 * its own `style.css`, so this runs after each one.
 */
const stylesheets = (): Plugin => ({
  name: 'apsara-stylesheets',
  apply: 'build',
  async writeBundle({ dir = '' }) {
    const path = join(dir, 'style.css');
    const css = await minifyCss(readFileSync(path, 'utf8'), path);
    const noFonts = css.replace(
      /@import "https:\/\/fonts\.googleapis\.com\/[^"]*";/g,
      ''
    );
    if (noFonts === css) this.error('style.css has no Google Fonts @import.');
    writeFileSync(path, css);
    writeFileSync(join(dir, 'style-no-fonts.css'), noFonts);
  }
});

const tsc = join(
  dirname(createRequire(import.meta.url).resolve('typescript/package.json')),
  'bin/tsc'
);
const execFileAsync = promisify(execFile);

/** Matches a module specifier after `from`, `import(`, or a bare `import`. */
const SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*|^import\s*)(['"])([^'"]+)\2/gm;

/**
 * Runs tsc, which writes to `dist` (`tsconfig.build.json`), then writes a
 * `.d.cts` copy of each `.d.ts`. tsc keeps `~/` aliases and extensionless
 * paths as written, and neither resolves under `node16`, so each one becomes
 * a relative `.js` or `.cjs` path.
 */
const declarations = (): Plugin => ({
  name: 'apsara-declarations',
  apply: 'build',
  async writeBundle({ dir = '', format }) {
    if (format !== 'es') return;
    // tsc writes the declarations even when it reports a type error.
    const failed = await execFileAsync(process.execPath, [
      tsc,
      '-p',
      join(root, 'tsconfig.build.json')
    ]).then(
      () => undefined,
      (error: { stdout: string; stderr: string }) => error
    );
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' });
    for (const file of files.filter(file => file.endsWith('.d.ts'))) {
      const path = join(dir, file);
      const esm = readFileSync(path, 'utf8')
        // The CSS ships as style.css.
        .replace(/^import '[^']+\.css';\n/m, '')
        .replace(SPECIFIER, (match, prefix, quote, specifier: string) => {
          // Watch mode keeps the declarations of deleted modules, and their
          // specifiers already end in `.js`.
          if (!/^(\.|~\/)/.test(specifier) || specifier.endsWith('.js')) {
            return match;
          }
          const target = specifier.startsWith('~/')
            ? join(dir, specifier.slice(2))
            : resolve(dirname(path), specifier);
          const js = existsSync(`${target}.d.ts`)
            ? `${target}.js`
            : existsSync(join(target, 'index.d.ts'))
              ? join(target, 'index.js')
              : this.error(`${file} imports ${specifier}, which has no types.`);
          const relativePath = relative(dirname(path), js);
          return `${prefix}${quote}${relativePath.startsWith('.') ? '' : './'}${relativePath}${quote}`;
        });
      writeFileSync(path, esm);
      writeFileSync(
        path.replace(/\.d\.ts$/, '.d.cts'),
        esm.replace(/(\.\.?\/[^'"]*)\.js(['"])/g, '$1.cjs$2')
      );
      // Files that only hold types are not in the module graph.
      const source = join(root, file.slice(0, -'.d.ts'.length));
      for (const ext of ['.ts', '.tsx']) {
        if (existsSync(source + ext)) this.addWatchFile(source + ext);
      }
    }
    if (failed) this.error(`tsc failed:\n${failed.stdout}${failed.stderr}`);
  }
});

export default defineConfig({
  resolve: { alias: { '~': root } },
  // The JSX runtime stays `react/jsx-runtime` when NODE_ENV is development.
  oxc: { jsx: { development: false } },
  // The class names stay the same as in the Rollup builds. An app that loads
  // two Apsara versions applies both sheets to a shared name. The pattern
  // hashes paths from the working directory, which is this package.
  css: { modules: { generateScopedName: '[name]_[local]__[hash:base64:5]' } },
  build: {
    target: 'esnext',
    sourcemap: true,
    minify: false,
    lib: {
      entry: ['index.tsx', 'icons/index.tsx', 'hooks/index.tsx'],
      cssFileName: 'style'
    },
    rolldownOptions: {
      external: id =>
        externals.some(name => id === name || id.startsWith(`${name}/`)),
      // `preserveModules` keeps each module's 'use client' in its own file.
      checks: { moduleLevelDirective: false },
      output: { preserveModules: true, exports: 'named' }
    }
  },
  plugins: [declarations(), stylesheets()]
});
