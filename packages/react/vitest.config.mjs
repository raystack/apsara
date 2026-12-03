/// <reference types="vitest" />
import { configDefaults, defineConfig } from 'vitest/config';

// Rolldown's native binding rejects values from a VM context.
const bundleTests = '**/bundle.test.ts';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    css: {
      modules: {
        classNameStrategy: 'stable'
      }
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'vm',
          pool: 'vmForks',
          exclude: [...configDefaults.exclude, bundleTests]
        }
      },
      {
        extends: true,
        test: { name: 'bundle', pool: 'forks', include: [bundleTests] }
      }
    ]
  },
  resolve: {
    alias: {
      '~/': new URL('./', import.meta.url).pathname
    }
  }
});
