import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: 'game.spec.ts',
  outputDir: './test-results/game',
  globalSetup: './start-game.ts',
  fullyParallel: true,
  workers: 2,
  globalTimeout: 59_000,
  timeout: 27_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: 'http://127.0.0.1:4179',
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--enable-unsafe-swiftshader'] },
    viewport: { width: 800, height: 450 },
  },
});
