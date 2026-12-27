/**
 * node tools/turn.mjs vitest|playwright ...: runs a test suite when no other worktree is running one, because two at once fill the
 * memory of the computer. The turn is a local port, so it is free again however the holder ends. Suites of the same
 * worktree may run side by side.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { dirname, join } from 'node:path';

const PORT = 47113;
const PATIENCE_MS = 4 * 60_000;
const here = process.cwd().toLowerCase();

const take = () => new Promise((resolve) => {
  const server = createServer((socket) => { socket.on('error', () => {}); socket.end(here); });
  server.once('error', () => resolve(null));
  server.listen(PORT, '127.0.0.1', () => resolve(server));
});
const holder = () => new Promise((resolve) => {
  let name = '';
  const socket = connect(PORT, '127.0.0.1');
  socket.on('data', (data) => { name += data; });
  socket.on('error', () => resolve(''));
  socket.on('close', () => resolve(name));
});

const start = Date.now();
let told = false, turn = await take();
while (!turn) {
  const who = await holder();
  if (who === here) break;
  if (Date.now() - start > PATIENCE_MS) {
    console.error('Another worktree is still running its tests. Nothing was tested here. Run the same command again.');
    process.exit(75);
  }
  if (!told) console.log(`Waiting for the tests of ${who || 'another worktree'} to finish`);
  told = true;
  await new Promise((resolve) => setTimeout(resolve, 1000));
  turn = await take();
}

const [tool, ...args] = process.argv.slice(2);
const [name, file] = { vitest: ['vitest', 'vitest.mjs'], playwright: ['@playwright/test', 'cli.js'] }[tool];
const script = join(dirname(createRequire(import.meta.url).resolve(`${name}/package.json`)), file);
const child = spawn(process.execPath, [script, ...args], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
