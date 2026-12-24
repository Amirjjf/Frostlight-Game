import react from '@vitejs/plugin-react';
import { searchForWorkspaceRoot } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  // Worker worktrees live in .worktrees/ and use the main directory's node_modules two levels up.
  server: { fs: { allow: [searchForWorkspaceRoot(process.cwd()), '../../node_modules'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'], exclude: ['.worktrees/**', 'node_modules/**'] },
});
