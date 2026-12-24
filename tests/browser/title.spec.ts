import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1920, height: 1080 } });

test('records fresh production title timings and GPU clocks', async ({ page }) => {
  const sampler = spawn('nvidia-smi', ['--query-gpu=clocks.sm', '--format=csv', '-lms', '200']);
  const clocks: string[] = [];
  sampler.stdout.setEncoding('utf8').on('data', (sample: string) => clocks.push(sample));
  sampler.on('error', (error) => clocks.push(error.message));
  try {
    await page.goto('/?debug&quality=high');
    await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Lighting the lamps of the city…')).toBeHidden();
    await page.evaluate(() => performance.mark('frost:title-visible'));
    const timings = await page.evaluate(async () => {
      await window.__frost!.ready;
      const gl = document.querySelector<HTMLCanvasElement>('#scene')!.getContext('webgl2')!;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown',
        marks: Object.fromEntries(performance.getEntriesByType('mark')
          .filter(({ name }) => name.startsWith('frost:'))
          .map(({ name, startTime }) => [name, Math.round(startTime)])),
      };
    });
    console.log(JSON.stringify({ ...timings, clocks: [...new Set(clocks.join('').trim().split(/\r?\n/))] }));
    expect(timings.marks['frost:title-visible']).toBeGreaterThan(timings.marks['frost:begin']);
  } finally {
    sampler.kill();
  }
});
