import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { normalizePath, searchForWorkspaceRoot, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Use the binary shipped alongside the compat wrapper so the browser can stream it. */
function rapierBinary(): Plugin {
  const require = createRequire(import.meta.url);
  const directory = dirname(require.resolve('@dimforge/rapier3d-compat'));
  const wrapper = normalizePath(join(directory, 'rapier.mjs'));
  const asset = 'rapier_wasm3d_bg.wasm';
  return {
    name: 'frost-rapier-binary',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (normalizePath(id) !== wrapper) return;
      // The pinned wrapper passes an inline byte array to wasm-bindgen, which also accepts a URL.
      const inline = /module_or_path:[\w$]+\.toByteArray\("[A-Za-z0-9+/]{100000,}={0,2}"\)\.buffer/;
      if (!inline.test(code)) this.error('Rapier’s initialization changed. Check how it loads its WASM binary.');
      const url = JSON.stringify('./' + asset + '?url&no-inline');
      return `import frostRapierWasm from ${url};\n${code.replace(inline, 'module_or_path:frostRapierWasm')}`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const wasm = Object.values(bundle ?? {}).find((entry) => entry.type === 'asset' && entry.names.includes(asset));
        if (!wasm) return;
        return [{
          tag: 'link',
          attrs: { rel: 'preload', as: 'fetch', href: './' + wasm.fileName, type: 'application/wasm', crossorigin: 'anonymous' },
          injectTo: 'head-prepend',
        }];
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), rapierBinary()],
  resolve: { dedupe: ['three'] },
  // Bundling these up front keeps Vite from finding them mid-load, which would load three.js twice.
  optimizeDeps: {
    include: [
      'three', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/utils/BufferGeometryUtils.js', 'three-mesh-bvh', 'postprocessing', 'n8ao',
      '@dimforge/rapier3d-compat', 'react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'zustand', 'zustand/vanilla',
    ],
  },
  // Worker worktrees live in .worktrees/ and use the main directory's node_modules two levels up.
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), '../../node_modules'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  // A test process needs almost 1 GB, and up to four workers test at the same time on a computer with 16 GB.
  test: { maxWorkers: 2, include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'], exclude: ['.worktrees/**', 'node_modules/**'] },
});
