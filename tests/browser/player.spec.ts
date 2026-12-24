import { expect, test } from '@playwright/test';

test('Pip moves under real keyboard input and comes to a stop at a wall', async ({ page }) => {
  await page.goto('/?quality=low');
  await page.getByRole('button', { name: /start game|new game/i }).click();
  await page.evaluate(() => window.__frost!.ready);
  const position = () => page.evaluate(() => window.__frost!.playerPosition());
  const start = await position();
  await page.locator('#scene').click();

  await page.keyboard.down('w');
  try {
    await expect.poll(async () => start[2] - (await position())[2]).toBeGreaterThan(0.8);
    await expect.poll(async () => (await position())[2]).toBeLessThan(-2.35);
    const stopped = await position();
    await page.evaluate(async () => {
      for (let frame = 0; frame < 24; frame++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    });
    const end = await position();
    expect(end[2]).toBeGreaterThan(-2.44);
    expect(Math.abs(end[2] - stopped[2])).toBeLessThan(0.06);
    expect(Math.abs(end[0] - start[0])).toBeLessThan(0.1);
    expect(end[1]).toBeCloseTo(start[1], 1);
  } finally {
    await page.keyboard.up('w');
  }
});
