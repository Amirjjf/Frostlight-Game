import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, normalizePath } from 'vite';
import gameConfig from '../../vite.config.js';

const course = normalizePath(fileURLToPath(new URL('./course.ts', import.meta.url)));

export default defineConfig(mergeConfig(gameConfig, {
  plugins: [{
    name: 'frostlight-test-course',
    enforce: 'pre',
    resolveId(source: string, importer?: string) {
      if (source === '../world' && importer?.endsWith('/src/core/game.ts')) return course;
    },
  }],
}));
