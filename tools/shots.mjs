// node tools/shots.mjs [--set review|motion] [--contact] [--measure [seconds]]
//                     [--dir .] [--out .team/shots] [--views a,b] [--query quality=high] [--port 5199]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const argv = process.argv.slice(2);
const measureIndex = argv.indexOf('--measure');
if (measureIndex !== -1 && (!argv[measureIndex + 1] || argv[measureIndex + 1].startsWith('--'))) {
  argv[measureIndex] = '--measure=3';
}
const { values: options } = parseArgs({
  args: argv,
  options: {
    dir: { type: 'string', default: '.' },
    out: { type: 'string', default: '.team/shots' },
    views: { type: 'string', default: '' },
    query: { type: 'string', default: 'quality=high' },
    measure: { type: 'string', default: '0' },
    port: { type: 'string', default: '5199' },
    set: { type: 'string' },
    contact: { type: 'boolean' },
  },
});
if (options.set && !['review', 'motion'].includes(options.set)) {
  throw new Error(`Unknown set "${options.set}". Use --set review or --set motion.`);
}
const seconds = Number(options.measure);
if (!Number.isFinite(seconds) || seconds < 0) throw new Error('--measure requires a non-negative number of seconds.');
const root = resolve(options.dir);
const out = resolve(options.out);
const selected = options.views.split(',').filter(Boolean);
const viewport = { width: 1920, height: 1080 };
const districts = ['square', 'row', 'market', 'lane', 'lake', 'hill'];
const motionFrames = 6;
const gpuFlags = ['--use-angle=d3d11', '--enable-gpu', '--force_high_performance_gpu', '--ignore-gpu-blocklist'];
const timingFlags = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
let pageFailed = false;

function gameUrl(url, motion = false) {
  const address = new URL(url);
  address.searchParams.set('quality', 'high');
  if (options.set) address.searchParams.set('seed', '1');
  if (!motion) {
    address.searchParams.set('view', selected[0] ?? 'menu');
    address.searchParams.set('freeze', '12');
  }
  for (const [key, value] of new URLSearchParams(options.query)) address.searchParams.set(key, value);
  if (motion) for (const key of ['view', 'freeze', 'play']) address.searchParams.delete(key);
  return address;
}

async function openGame(browser, url, motion = false) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) console.log(`[${message.type()}] ${message.text()}`);
  });
  page.on('pageerror', (error) => {
    pageFailed = true;
    console.error('[page error]', error.message);
  });
  const start = Date.now();
  await page.goto(gameUrl(url, motion).href);
  await page.waitForFunction(() => window.__frost, null, { timeout: 60_000 });
  await page.evaluate(() => window.__frost.ready);
  console.log(`Game ready in ${((Date.now() - start) / 1000).toFixed(1)} s`);
  return page;
}

async function staticViews(page) {
  // An explicit list continues to filter named views. Each selected view gets both lighting states in review.
  const names = selected.length ? selected : await page.evaluate(() => window.__frost.views());
  const views = names.map((name) => ({ name, view: name }));
  if (options.set !== 'review') return views;
  for (const restoration of [0, 1]) {
    const state = restoration === 0 ? 'dormant' : 'restored';
    for (const view of names) views.push({ name: `${view}-${state}`, view, restoration });
  }
  // The camera stays on the open street and Pip turns, so no house can stand between them.
  const pipViews = [
    { name: 'pip-front', pip: [-1.2, 0, 84], heading: 0, eye: [0, 0.35, 2.35], fov: 40 },
    { name: 'pip-side', pip: [-1.2, 0, 84], heading: Math.PI / 2, eye: [0, 0.35, 2.35], fov: 40 },
    { name: 'pip-back', pip: [-1.2, 0, 84], heading: Math.PI, eye: [0, 0.35, 2.35], fov: 40 },
    { name: 'pip-mid', pip: [-1.2, 0, 84], heading: 0.5, eye: [1.2, 0.9, 6.3], fov: 45 },
    { name: 'pip-40m', pip: [2.1, 0, 51], heading: 0.3, eye: [-2.7, 0.4, 40], fov: 30 },
  ];
  // Show Pip on the fully lit street after taking the paired city views.
  views.push(...pipViews.map((view) => ({ ...view, restoration: 1 })));
  return views;
}

async function show(page, shot, freeze) {
  await page.evaluate(({ shot, districts, freeze }) => {
    const game = window.__frost;
    game.freeze(freeze);
    if (shot.restoration !== undefined) {
      for (const district of districts) game.setRestoration(district, shot.restoration);
    }
    if (shot.view) {
      game.showView(shot.view);
    } else {
      game.teleport(shot.pip, shot.heading);
      const target = [shot.pip[0], shot.pip[1] + 0.72, shot.pip[2]];
      game.setCamera(target.map((value, i) => value + shot.eye[i]), target, shot.fov);
    }
    return new Promise((resolve) => {
      // Wait until the game has rendered the new camera and lighting.
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
  }, { shot, districts, freeze });
}

async function forEachView(page, visit) {
  const freeze = Number(new URL(page.url()).searchParams.get('freeze'));
  for (const shot of await staticViews(page)) {
    await show(page, shot, freeze);
    await visit(shot.name);
  }
}

async function measure(page) {
  const probe = await page.evaluate(() => window.__frost.measure(0.25));
  if (!/\bNVIDIA\b/i.test(probe.gpu)) {
    throw new Error(`Measurement requires the NVIDIA GPU. Chrome reported "${probe.gpu}".`);
  }
  const views = [];
  await forEachView(page, async (view) => {
    await page.evaluate(() => window.__frost.freeze(null));
    const stats = await page.evaluate((duration) => window.__frost.measure(duration), seconds);
    if (stats.fps <= 0 || stats.frameMsP95 <= 0) throw new Error(`Chrome returned no frame timings for "${view}".`);
    views.push({ view, ...stats });
  });
  console.log(`${probe.gpu} | VSync disable requested | Provisional timings`);
  console.table(views.map(({ view, fps, frameMsP95, drawCalls, triangles }) => ({
    View: view, FPS: fps.toFixed(1), 'p95 (ms)': frameMsP95.toFixed(2), 'Draw calls': drawCalls, Triangles: triangles,
  })));
  const report = {
    gpu: probe.gpu, viewport, seconds, query: new URL(page.url()).search,
    chromeTimingFlags: timingFlags, synchronizeGpu: true, provisional: true, views,
  };
  await writeFile(resolve(out, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
}

// Runs in Chrome for both contact sheets and motion captures.
function makeSheet({ count, columns, width, height }) {
  const margin = 12;
  const caption = 32;
  const canvas = document.createElement('canvas');
  canvas.width = margin + columns * (width + margin);
  canvas.height = margin + Math.ceil(count / columns) * (height + caption + margin);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b1030';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e9f0fa';
  const draw = (source, label, index) => {
    const x = margin + (index % columns) * (width + margin);
    const y = margin + Math.floor(index / columns) * (height + caption + margin);
    const scale = Math.min(width / source.width, height / source.height);
    const w = source.width * scale;
    const h = source.height * scale;
    ctx.drawImage(source, x + (width - w) / 2, y + (height - h) / 2, w, h);
    ctx.fillText(label, x + 3, y + height + 22, width - 6);
  };
  return { canvas, draw };
}

const png = (data) => Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
const safeName = (name) => name.replace(/[^\w.-]/g, '_');

async function contactSheets(browser, images) {
  const page = await browser.newPage();
  try {
    for (let offset = 0; offset < images.length; offset += 6) {
      const batch = images.slice(offset, offset + 6);
      const entries = await Promise.all(batch.map(async ({ name, path }) => ({
        name, data: `data:image/png;base64,${(await readFile(path)).toString('base64')}`,
      })));
      const sheet = await page.evaluateHandle(makeSheet, {
        count: batch.length, columns: Math.min(batch.length, 2), width: 768, height: 432,
      });
      try {
        const data = await sheet.evaluate(async ({ canvas, draw }, entries) => {
          for (const [index, entry] of entries.entries()) {
            const image = new Image();
            image.src = entry.data;
            await image.decode();
            draw(image, entry.name, index);
          }
          return canvas.toDataURL('image/png');
        }, entries);
        const path = resolve(out, `contact-${options.set ?? 'views'}-${offset / 6 + 1}.png`);
        await writeFile(path, png(data));
        console.log(path);
      } finally {
        await sheet.dispose();
      }
    }
  } finally {
    await page.close();
  }
}

async function recordMotion(page, name, interval) {
  const sheet = await page.evaluateHandle(makeSheet, { count: motionFrames, columns: 3, width: 640, height: 360 });
  try {
    return await sheet.evaluateHandle(({ canvas, draw }, { name, interval, count }) => {
      const scene = document.querySelector('#scene');
      const game = window.__frost;
      const start = performance.now();
      let first;
      let next = 0;
      let index = 0;
      let airborne = false;
      const done = new Promise((resolve, reject) => {
        const tick = (now) => {
          if (now - start > 10_000) {
            reject(new Error(`Timed out capturing ${name}. Pip did not reach the required motion.`));
            return;
          }
          const motion = game.playerMotion();
          airborne ||= !motion.grounded && motion.verticalSpeed > 0.5;
          const matches = {
            walking: motion.grounded && motion.speed > 1.8 && motion.speed < 3.2,
            running: motion.grounded && motion.speed > 4,
            turning: Math.abs(motion.turn) > 1,
            jumping: airborne && !motion.grounded,
            landing: airborne && motion.grounded,
            idling: motion.grounded && motion.speed < 0.04,
          };
          if ((first !== undefined || matches[name]) && now >= next) {
            first ??= now;
            draw(scene, `${name}  +${Math.round(now - first)} ms`, index++);
            next = first + index * interval;
            if (index === count) {
              resolve();
              return;
            }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      // This handle can be monitored after the real key events have been sent.
      done.catch(() => {});
      return { canvas, done };
    }, { name, interval, count: motionFrames });
  } finally {
    await sheet.dispose();
  }
}

async function motionSheets(page) {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByText('Lighting the lamps of the city…').waitFor({ state: 'hidden' });
  const spawn = await page.evaluate(() => window.__frost.playerPosition());
  const reset = async () => {
    await page.evaluate((position) => window.__frost.teleport(position, Math.PI), spawn);
    await page.waitForFunction(() => window.__frost.playerMotion().grounded);
  };
  const images = [];
  const save = async (name, recording) => {
    const data = await recording.evaluate(async ({ canvas, done }) => {
      await done;
      return canvas.toDataURL('image/png');
    });
    const path = resolve(out, `motion-${name}.png`);
    await writeFile(path, png(data));
    images.push({ name, path });
    console.log(path);
  };

  const captureClip = async (name, interval, keys) => {
    await reset();
    const recording = await recordMotion(page, name, interval);
    try {
      for (const key of keys) await page.keyboard.down(key);
      await save(name, recording);
    } finally {
      await recording.dispose();
      for (const key of keys.reverse()) await page.keyboard.up(key);
    }
  };
  await captureClip('walking', 140, ['w']);
  await captureClip('running', 105, ['Shift', 'w']);
  await captureClip('turning', 70, ['d']);

  await reset();
  const jump = await recordMotion(page, 'jumping', 70);
  let land;
  try {
    land = await recordMotion(page, 'landing', 75);
    await page.keyboard.down('Space');
    try {
      // Finish capturing both sequences before encoding a PNG on the game thread.
      await land.evaluate(({ done }) => done);
    } finally {
      await page.keyboard.up('Space');
    }
    await save('jumping', jump);
    await save('landing', land);
  } finally {
    await land?.dispose();
    await jump.dispose();
  }
  await captureClip('idling', 700, []);
  return images;
}

async function capture(browser, url) {
  const page = await openGame(browser, url, options.set === 'motion');
  let images = [];
  try {
    if (options.set === 'motion') {
      images = await motionSheets(page);
    } else {
      await forEachView(page, async (name) => {
        const path = resolve(out, `${safeName(name)}.png`);
        await page.screenshot({ path, timeout: 30_000 });
        images.push({ name, path });
        console.log(path);
      });
    }
  } finally {
    await page.close();
  }
  if (options.contact) await contactSheets(browser, images);
}

async function withChrome(args, task) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...gpuFlags, ...args] });
  try {
    await task(browser);
  } finally {
    await browser.close();
  }
}

await mkdir(out, { recursive: true });
const server = await createServer({
  root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'error',
  server: { port: Number(options.port), hmr: false },
});
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  // The timing browser exits before any screenshot or contact sheet is written.
  if (seconds) await withChrome(timingFlags, async (browser) => measure(await openGame(browser, url)));
  await withChrome([], (browser) => capture(browser, url));
} finally {
  await server.close();
}
if (pageFailed) process.exitCode = 1;
