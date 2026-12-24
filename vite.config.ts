import react from '@vitejs/plugin-react';
import { searchForWorkspaceRoot } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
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
  test: { include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'], exclude: ['.worktrees/**', 'node_modules/**'] },
});
