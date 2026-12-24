import { fileURLToPath } from 'node:url';
import type { FullConfig } from '@playwright/test';
import { build, preview } from 'vite';

/** Serves a fresh production build, so the tests load what players load. */
export default async function startGame(config: FullConfig) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL!);
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const outDir = fileURLToPath(new URL('./test-results/dist', import.meta.url));
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
  const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { host: hostname, port: Number(port), strictPort: true } });
  return () => server.close();
}
