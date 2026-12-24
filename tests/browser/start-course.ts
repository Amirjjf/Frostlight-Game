import { fileURLToPath } from 'node:url';
import type { FullConfig } from '@playwright/test';
import { createServer } from 'vite';

export default async function startCourse(config: FullConfig) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL!);
  const server = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: fileURLToPath(new URL('./vite.course.config.ts', import.meta.url)),
    server: { host: hostname, port: Number(port), strictPort: true },
  });
  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  return () => server.close();
}
