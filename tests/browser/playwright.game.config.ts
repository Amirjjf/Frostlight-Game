import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: process.env.FROST_TITLE_TIMING === '1' ? 'title.spec.ts' : 'game.spec.ts',
  outputDir: './test-results/game',
  globalSetup: './start-game.ts',
  fullyParallel: true,
  workers: 3,
  globalTimeout: 180_000,
  timeout: 75_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: 'http://127.0.0.1:4179',
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--enable-unsafe-swiftshader'] },
    viewport: { width: 800, height: 450 },
  },
});
