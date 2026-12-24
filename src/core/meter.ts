import type { WebGLRenderer } from 'three';
import type { FrameStats } from '../contracts';

/** Measures real frame intervals and whole-frame draw statistics, including post-processing passes. */
export function createFrameMeter(renderer: WebGLRenderer) {
  renderer.info.autoReset = false;
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown');
  let samples: number[] | null = null;
  let last = 0;
  return {
    begin(now: number) {
      renderer.info.reset();
      if (samples && last) samples.push(now - last);
      last = now;
    },
    end() {
      // With VSync disabled, wait for the GPU during benchmarks so queued submissions cannot inflate FPS.
      if (samples) gl.finish();
    },
    async measure(seconds: number): Promise<FrameStats> {
      samples = [];
      last = 0;
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
      const sorted = samples.sort((a, b) => a - b);
      samples = null;
      const mean = sorted.reduce((a, b) => a + b, 0) / Math.max(sorted.length, 1);
      return {
        gpu,
        fps: mean ? 1000 / mean : 0,
        frameMsP95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },
  };
}
