import {defineConfig} from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@lib': path.resolve(import.meta.dirname, 'lib'),
    },
  },
});
