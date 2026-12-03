import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundle, PACKAGE_ROOT } from '~/test-utils/bundle';

/* Per-key tree-shaking needs the PURE annotations, no side effects, and no aggregate map. */

const ICONS_DIR = join(PACKAGE_ROOT, 'icons');

const IMPORTED = ['CheckIcon', 'CopyIcon', 'XIcon'] as const;
const NOT_IMPORTED = [
  'ClearIcon',
  'ErrorIcon',
  'FilterIcon',
  'ArrowUpIcon',
  'CoPilotIcon',
  'ChevronDownIcon'
] as const;

/** `createIcon('XIcon', X)`, quoted so `XIcon` cannot match `ClearIcon`. */
const registration = (name: string) =>
  new RegExp(`createIcon\\(\\s*["']${name}["']`);

// The bundle is a pure function of the source tree, so build it once.
let cached: string | undefined;
const bundleOnce = () =>
  (cached ??= bundle(
    `import { ${IMPORTED.join(', ')} } from ${JSON.stringify(
      join(ICONS_DIR, 'icons')
    )};\n` + `export const icons = [${IMPORTED.join(', ')}];\n`
  ));

describe('icon bundle', () => {
  it('includes only the icons the fixture imports', () => {
    const code = bundleOnce();

    for (const name of IMPORTED) {
      expect(code, `${name} should be in the bundle`).toMatch(
        registration(name)
      );
    }

    for (const name of NOT_IMPORTED) {
      expect(code, `${name} must not be in the bundle`).not.toMatch(
        registration(name)
      );
    }
  }, 120_000);

  it('pulls in only the lucide icons those three need', () => {
    const code = bundleOnce();

    // The lucide import list is the real cost to the consumer.
    const lucideImport = code.match(
      /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/
    );
    expect(lucideImport, 'the bundle should import from lucide-react').not.toBe(
      null
    );

    const names = (lucideImport?.[1] ?? '')
      .split(',')
      .map(part => part.split(/\s+as\s+/)[0].trim())
      .filter(Boolean)
      .sort();

    expect(names).toEqual(['Check', 'Copy', 'X']);
  }, 120_000);
});
