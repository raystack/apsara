import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const PACKAGE_ROOT = resolve(import.meta.dirname, '..');

// Vite runs in its own process: Rolldown's native binding rejects values from
// the VM context that the tests run in.
const script = `
import { build } from 'vite';

const [entry, root] = process.argv.slice(1);
const result = await build({
  configFile: false,
  logLevel: 'silent',
  resolve: { alias: { '~': root } },
  build: {
    write: false,
    minify: false,
    target: 'esnext',
    lib: { entry, formats: ['es'] },
    rolldownOptions: { external: /^[^./~\\0]/ }
  }
});
const chunks = [result].flat().flatMap(({ output }) => output);
process.stdout.write(chunks.map(chunk => chunk.code ?? '').join('\\n'));
`;

/** Bundles `source` as an app does, with every dependency left external. */
export function bundle(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'apsara-bundle-'));
  try {
    const entry = join(dir, 'fixture.ts');
    writeFileSync(entry, source);
    return execFileSync(
      process.execPath,
      ['--input-type=module', '--eval', script, entry, PACKAGE_ROOT],
      {
        cwd: PACKAGE_ROOT,
        env: { ...process.env, NODE_ENV: 'production' },
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024
      }
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
