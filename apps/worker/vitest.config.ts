import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Match the API test setup so @repo/shared resolves to workspace source.
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    root: './',
    include: ['**/*.spec.ts'],
  },
});
