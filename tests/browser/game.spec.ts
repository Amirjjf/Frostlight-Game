import { expect, test as base, type Page } from '@playwright/test';
import type { Vec3 } from '../../src/contracts';

const test = base.extend<{ consoleIssues: string[] }>({
  consoleIssues: [async ({ page }, use) => {
    const issues: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        issues.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => issues.push(error.message));
    await use(issues);
    expect(issues, 'Chrome console warnings and errors').toEqual([]);
  }, { auto: true }],
});

const position = (page: Page) => page.evaluate(() => window.__frost!.playerPosition());
const motion = (page: Page) => page.evaluate(() => window.__frost!.playerMotion());
const horizontalDistance = (first: Vec3, second: Vec3) => Math.hypot(first[0] - second[0], first[2] - second[2]);

async function newGame(page: Page) {
  const response = await page.goto('/?quality=low&debug', { waitUntil: 'commit' });
  expect(response?.ok()).toBe(true);
  const loading = page.getByText('Lighting the lamps of the city…');
  // Building the city blocks the page for a while, longer on a busy computer. Load time has its own measurement.
  await expect(loading).toBeVisible({ timeout: 20_000 });
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await expect(menu).toBeVisible({ timeout: 20_000 });
  await expect(loading).toBeHidden();
  await menu.getByRole('button', { name: 'New game' }).click();
  await expect(menu).toBeHidden();
  await page.evaluate(() => window.__frost!.ready);
}

test('loads, walks, runs, jumps and continues at the saved position after reload', async ({ page }) => {
  await newGame(page);
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  const start = await position(page);

  await page.keyboard.down('w');
  await expect.poll(async () => horizontalDistance(start, await position(page))).toBeGreaterThan(0.6);
  const walkSpeed = (await motion(page)).speed;
  expect(walkSpeed).toBeGreaterThan(1.7);
  expect(walkSpeed).toBeLessThan(3.2);

  await page.keyboard.down('Shift');
  const runStart = await position(page);
  try {
    await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(walkSpeed * 1.5);
    await expect.poll(async () => horizontalDistance(runStart, await position(page))).toBeGreaterThan(0.8);
  } finally {
    await page.keyboard.up('Shift');
    await page.keyboard.up('w');
  }

  await expect.poll(async () => (await motion(page)).speed).toBeLessThan(0.1);
  const ground = await position(page);
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction((y) => window.__frost!.playerPosition()[1] > y + 0.35, ground[1]);
  } finally {
    await page.keyboard.up('Space');
  }
  await expect.poll(async () => (await motion(page)).grounded).toBe(true);
  const saved = await position(page);
  expect(horizontalDistance(start, saved)).toBeGreaterThan(1.4);

  await page.reload();
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  await menu.getByRole('button', { name: 'Continue' }).click();
  await expect(menu).toBeHidden();
  await expect.poll(async () => horizontalDistance(saved, await position(page))).toBeLessThan(0.05);
  expect((await position(page))[1]).toBeCloseTo(saved[1], 1);
});

test('Esc pauses and resumes with or without capture, and settings apply in place', async ({ page }) => {
  await newGame(page);
  const pause = page.getByRole('navigation', { name: 'Pause menu' });
  const canvas = page.locator('#scene');

  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();

  const lock = async () => {
    await canvas.click();
    await page.waitForFunction(() => document.pointerLockElement?.id === 'scene');
  };
  await lock();
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await page.waitForFunction(() => document.pointerLockElement === null);

  await pause.getByRole('button', { name: 'Settings' }).click();
  const low = page.getByRole('radio', { name: 'Low' });
  const medium = page.getByRole('radio', { name: 'Medium' });
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('low');
  await medium.check();
  await expect(medium).toBeChecked();
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('medium');
  await low.check();
  await expect(low).toBeChecked();
  expect(await page.evaluate(() => window.__frost!.quality())).toBe('low');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(pause).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();

  await lock();
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => (await motion(page)).speed).toBeGreaterThan(1);
    // Headless Chrome can deliver Esc through the page, so also exercise lock loss without a keydown.
    await page.evaluate(() => document.exitPointerLock());
    await expect(pause).toBeVisible();
    const stopped = await position(page);
    await pause.getByRole('button', { name: 'Resume' }).click();
    await expect(pause).toBeHidden();
    const resumed = await page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      return window.__frost!.playerPosition();
    });
    expect(horizontalDistance(stopped, resumed)).toBeLessThan(0.03);
  } finally {
    await page.keyboard.up('w');
  }
});
