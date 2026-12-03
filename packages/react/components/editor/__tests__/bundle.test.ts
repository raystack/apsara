// @vitest-environment node
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundle, PACKAGE_ROOT } from '~/test-utils/bundle';

/* An app that never imports MarkdownAdapter must not ship marked. */

const PACKAGE_INDEX = join(PACKAGE_ROOT, 'index.tsx');

describe('Markdown bundle cost', () => {
  it('ships marked only to an app that imports the adapter', () => {
    const editorOnly = bundle(
      `import { Editor } from ${JSON.stringify(PACKAGE_INDEX)};\n` +
        'export const editor = Editor;\n'
    );
    expect(editorOnly).toContain('Editor.Content');
    expect(editorOnly).not.toMatch(/from ['"]marked['"]/);

    const withAdapter = bundle(
      `import { MarkdownAdapter } from ${JSON.stringify(PACKAGE_INDEX)};\n` +
        'export const adapter = MarkdownAdapter.create();\n'
    );
    expect(withAdapter).toMatch(/from ['"]marked['"]/);
  }, 180_000);
});

/* PromptInput runs on the core store, so it must not ship the rich editor. */

describe('PromptInput bundle cost', () => {
  it('leaves out the rich editor features', () => {
    const promptInput = bundle(
      `import { PromptInput } from ${JSON.stringify(PACKAGE_INDEX)};\n` +
        'export const input = PromptInput;\n'
    );
    expect(promptInput).toContain('PromptInput.Editor');
    for (const name of [
      'prosemirror-schema-list',
      'prosemirror-inputrules',
      'prosemirror-dropcursor',
      'prosemirror-gapcursor'
    ]) {
      expect(promptInput).not.toMatch(new RegExp(`from ['"]${name}['"]`));
    }
    expect(promptInput).not.toContain('RichEditorStore = class');
  }, 180_000);
});
