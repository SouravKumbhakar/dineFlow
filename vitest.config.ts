import path from 'node:path';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@dineflow/shared': path.resolve(import.meta.dirname, 'packages/shared/src/index.ts'),
      '@api': path.resolve(import.meta.dirname, 'apps/api/src'),
      '@web': path.resolve(import.meta.dirname, 'apps/web/src'),
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: [
      'apps/api/src/**/*.test.ts',
      'packages/shared/src/**/*.test.ts',
    ],
  },
});
