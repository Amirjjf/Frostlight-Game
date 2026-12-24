// Screenshots and frame statistics from a real GPU browser.
//   node tools/shots.mjs [--dir .] [--out .team/shots] [--views a,b] [--query quality=high] [--measure 0] [--port 5199]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const root = resolve(arg('dir', '.'));
const out = resolve(arg('out', '.team/shots'));
const query = arg('query', 'quality=high');
const seconds = Number(arg('measure', '0'));
mkdirSync(out, { recursive: true });

const server = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'error', server: { port: Number(arg('port', '5199')), hmr: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 400)));
  page.on('pageerror', (e) => { failed = true; console.log('[page error]', e.message); });
  const first = arg('views', '').split(',').filter(Boolean);
  const start = Date.now();
  await page.goto(`${url}?view=${first[0] ?? 'menu'}&freeze=12&${query}`);
  await page.waitForFunction(() => window.__frost, null, { timeout: 60000 });
  await page.evaluate(() => window.__frost.ready);
  console.log(`ready in ${((Date.now() - start) / 1000).toFixed(1)}s`);
  const views = first.length ? first : await page.evaluate(() => window.__frost.views());
  for (const view of views) {
    await page.evaluate((v) => window.__frost.showView(v), view);
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(out, `${view}.png`) });
    let line = `${view}`;
    if (seconds) {
      await page.evaluate(() => window.__frost.freeze(null));
      const s = await page.evaluate((n) => window.__frost.measure(n), seconds);
      await page.evaluate(() => window.__frost.freeze(12));
      line += `  ${s.fps.toFixed(1)} fps, p95 ${s.frameMsP95.toFixed(1)} ms, ${s.drawCalls} draws, ${(s.triangles / 1e6).toFixed(2)}M tris, ${s.gpu}`;
    }
    console.log(line);
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
