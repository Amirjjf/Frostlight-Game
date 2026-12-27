import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

// Every worktree has its own port, so that they can test at the same time.
const folder = basename(resolve(fileURLToPath(new URL('../../', import.meta.url))));
const port = 4179 + [...folder].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 100;

export default defineConfig({
  testDir: '.',
  testMatch: process.env.FROST_TITLE_TIMING === '1' ? 'title.spec.ts' : 'game.spec.ts',
  outputDir: './test-results/game',
  globalSetup: './start-game.ts',
  fullyParallel: true,
  // One browser with the game takes about 2 GB, and the workers of the team have theirs open too.
  workers: 1,
  globalTimeout: 900_000,
  timeout: 75_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--enable-unsafe-swiftshader'] },
    viewport: { width: 800, height: 450 },
  },
});
