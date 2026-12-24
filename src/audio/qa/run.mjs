import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const outDir = resolve(root, 'src/audio/qa/test-results/dist');
const recordings = resolve(root, '.team/audio');
const args = process.argv.slice(2);
const onlyLive = args.includes('--live');
const onlyOffline = args.includes('--offline');
const warnings = [];

await build({
  root, logLevel: 'error',
  build: {
    outDir,
    emptyOutDir: true,
    rolldownOptions: { input: [resolve(root, 'index.html'), resolve(root, 'src/audio/qa/render.html')] },
  },
});
const previewServer = await preview({
  root, logLevel: 'error', build: { outDir }, preview: { host: '127.0.0.1', port: 0 },
});
const address = previewServer.httpServer.address();
assert(address && typeof address === 'object', 'Vite preview has a local port');
const url = `http://127.0.0.1:${address.port}`;

const median = (data) => {
  const sorted = data.slice().sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
const rounded = (value, places = 2) => Number(value.toFixed(places));

async function offline(browser) {
  const page = await browser.newPage();
  await page.goto(`${url}/src/audio/qa/render.html`);
  const review = await page.evaluate(() => window.reviewFrostlightAudio());
  const clips = review.clips.map(({ audio, ...clip }) => clip);
  const groupRmsDbfs = Object.fromEntries(['effects', 'ambience', 'interface'].map((bus) =>
    [bus, rounded(median(clips.filter((clip) => clip.bus === bus && clip.variant === 0).map((clip) => clip.stats.activeRmsDbfs)))],
  ));
  await mkdir(recordings, { recursive: true });
  for (const { id, audio } of review.clips) {
    if (audio) await writeFile(resolve(recordings, `${id}.wav`), Buffer.from(audio, 'base64'));
  }
  await writeFile(resolve(recordings, 'measurements.json'), JSON.stringify({
    chrome: browser.version(), sampleRate: review.rate, groupRmsDbfs, clips,
  }, null, 2) + '\n');

  const failures = [];
  for (const { id, variant, stats, loopJump } of clips) {
    const name = `${id} variant ${variant + 1}`;
    if (stats.peakDbfs > -3 || stats.peakDbfs < -65) failures.push(`${name} peak ${stats.peakDbfs} dBFS`);
    if (stats.edgeDbfs > -62 || stats.edgeJumpDbfs > -67) failures.push(`${name} edge ${stats.edgeDbfs} / ${stats.edgeJumpDbfs} dBFS`);
    if (stats.dc > 0.00006) failures.push(`${name} DC ${stats.dc}`);
    if (!(stats.centroidHz >= 55 && stats.centroidHz <= 2350) || stats.above4kPercent > 2.5) {
      failures.push(`${name} brightness ${stats.centroidHz} Hz, ${stats.above4kPercent}% above 4 kHz`);
    }
    if (loopJump !== undefined && loopJump > 0.0015) failures.push(`${name} loop seam ${loopJump}`);
  }
  if (groupRmsDbfs.ambience > groupRmsDbfs.effects - 3) failures.push('Ambience is too loud for the effects');
  if (groupRmsDbfs.interface > groupRmsDbfs.effects - 5) failures.push('Interface is too loud for the effects');
  assert.deepEqual(failures, [], 'Offline render quality');
  const mix = clips.find(({ id }) => id === 'street-mix').stats;
  const stress = clips.find(({ id }) => id === 'stress-mix').stats;
  console.log(`Offline Chrome ${browser.version()}, ${clips.length} renders, ${review.clips.filter(({ audio }) => audio).length} WAVs`);
  console.log(`Street peak ${rounded(mix.peakDbfs)} dBFS, all slots occupied peak ${rounded(stress.peakDbfs)} dBFS`);
  console.log(`Median active RMS in dBFS ${JSON.stringify(groupRmsDbfs)}`);
  await page.close();
}

async function live(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error') warnings.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const probe = { contexts: [], analyser: null };
    window.audioProbe = probe;
    window.AudioContext = class extends Native {
      constructor(...options) {
        super(...options);
        probe.contexts.push(this);
      }
    };
    const nativeConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...options) {
      if (destination instanceof AudioDestinationNode && this.context instanceof Native) {
        probe.analyser = this.context.createAnalyser();
        nativeConnect.call(this, probe.analyser);
      }
      return nativeConnect.call(this, destination, ...options);
    };
  });
  const rms = () => page.evaluate(() => {
    const analyser = window.audioProbe.analyser;
    if (!analyser) return 0;
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    return Math.sqrt(data.reduce((sum, sample) => sum + sample * sample, 0) / data.length);
  });
  const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('frostlight.settings') ?? '{}'));
  const running = () => page.evaluate(() => window.audioProbe.contexts.map(({ state }) => state));
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  const openSettings = async () => {
    await menu.getByRole('button', { name: 'Settings' }).click({ timeout: 30_000 });
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  };
  await page.goto(`${url}/?quality=low&debug`);
  await expect(menu).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Lighting the lamps of the city…')).toBeHidden({ timeout: 18_000 });
  assert.deepEqual(await running(), [], 'No AudioContext before a real gesture');
  await openSettings();
  await expect.poll(running, { timeout: 8_000 }).toEqual(['running']);
  await expect.poll(rms, { timeout: 8_000 }).toBeGreaterThan(0.0003);

  const slider = page.getByRole('slider', { name: 'Sound volume' });
  const mute = page.getByRole('checkbox', { name: 'Mute sound' });
  const full = async () => {
    await slider.press('End');
    await expect.poll(async () => (await settings()).volume).toBe(1);
    await expect.poll(rms).toBeGreaterThan(0.0005);
  };
  await full();
  const fullLevel = await rms();
  const track = await slider.boundingBox();
  assert(track, 'The volume slider is visible');
  await slider.click({ position: { x: track.width / 2, y: track.height / 2 } });
  await expect.poll(async () => Math.abs((await settings()).volume - 0.5)).toBeLessThan(0.04);
  await expect.poll(rms).toBeLessThan(fullLevel * 0.58);
  await expect.poll(rms).toBeGreaterThan(0.00006);
  await slider.press('Home');
  await expect.poll(async () => (await settings()).volume).toBe(0);
  await expect.poll(rms).toBeLessThan(0.00002);
  await full();
  await mute.check();
  await expect.poll(async () => (await settings()).muted).toBe(true);
  await expect.poll(rms).toBeLessThan(0.00002);
  await page.reload();
  await expect(menu).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Lighting the lamps of the city…')).toBeHidden({ timeout: 18_000 });
  assert.deepEqual(await running(), [], 'The next session waits for its own gesture');
  await page.keyboard.press('ArrowDown');
  await expect.poll(running).toEqual(['running']);
  await openSettings();
  await expect(mute).toBeChecked();
  await expect(slider).toHaveValue('1');
  await expect.poll(running).toEqual(['running']);
  await expect.poll(rms).toBeLessThan(0.00002);
  await mute.uncheck();
  await expect.poll(rms).toBeGreaterThan(0.0005);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  await expect.poll(running).toEqual(['closed']);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(warnings.filter((message) => /AudioContext|autoplay|Web Audio/iu.test(message)), []);
  console.log('Live Chrome passed gesture unlock, real output, volume, mute persistence, and disposal');
  if (warnings.length) console.log(`Other Chrome warnings ${JSON.stringify([...new Set(warnings)])}`);
  await page.close();
}

let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--enable-unsafe-swiftshader'],
  });
  if (!onlyLive) await offline(browser);
  if (!onlyOffline) await live(browser);
} finally {
  await browser?.close();
  await previewServer.close();
}
