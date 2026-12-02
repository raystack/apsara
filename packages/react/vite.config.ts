import { exec } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { Features } from 'lightningcss';
import { defineConfig, type Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

const root = import.meta.dirname;
const externals = [
  ...Object.keys(pkg.dependencies),
  ...Object.keys(pkg.peerDependencies)
];

/** Writes `style-no-fonts.css`: `style.css` without the Google Fonts imports. */
const noFonts = (): Plugin => ({
  name: 'apsara-no-fonts',
  apply: 'build',
  writeBundle({ dir = '' }) {
    const css = readFileSync(join(dir, 'style.css'), 'utf8');
    const stripped = css.replace(
      /@import "https:\/\/fonts\.googleapis\.com\/[^"]*";/g,
      ''
    );
    if (stripped === css) this.error('style.css has no Google Fonts @import.');
    writeFileSync(join(dir, 'style-no-fonts.css'), stripped);
  }
});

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
    const failed = await promisify(exec)('tsc -p tsconfig.build.json', {
      cwd: root
    }).then(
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
  css: {
    // Class names carry the file name, and the hash comes from the file path,
    // so a name changes only when its file or class is renamed.
    modules: { generateScopedName: '[name]_[local]__[hash:base64:5]' },
    // Fallbacks for oklch() would add about 11% to style.css (gzip).
    lightningcss: { exclude: Features.Colors }
  },
  build: {
    target: 'esnext',
    sourcemap: true,
    minify: false,
    // Lightning CSS minifies style.css and adds the vendor prefixes that the
    // browsers in `cssTarget` need.
    cssMinify: 'lightningcss',
    cssTarget: ['chrome109', 'firefox115', 'safari15', 'ios15'],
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
  plugins: [declarations(), noFonts()]
});
