// Draws a screen-as-data tree with the real renderer (example/gen, ?tree=@post) for a script that has a browser page: shoot.mjs, screen.mjs.
import net from 'node:net';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';

const repo = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); });
  s.on('error', rej);
});

/** Starts the example server: { url, stop }. Throws with its log when it does not come up. */
export async function startViewer() {
  const port = await freePort();
  const vite = spawn(path.join(repo, 'node_modules/.bin/vite'), ['example', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  vite.stdout.on('data', (d) => (log += d));
  vite.stderr.on('data', (d) => (log += d));
  const stop = () => vite.kill('SIGTERM');
  process.on('exit', stop);
  for (let i = 0; i < 100 && !log.includes('Local'); i++) await new Promise((r) => setTimeout(r, 200));
  if (!log.includes('Local')) { stop(); throw new Error(`vite did not start:\n${log}`); }
  return { url: `http://127.0.0.1:${port}`, stop };
}

/** Draws `tree` on `page` in a brand, fonts loaded. False when the renderer refused it. */
export async function drawTree(page, base, tree, brand = 'orrery') {
  await page.goto(`${base}/gen/index.html?tree=@post&brand=${brand}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'post');
  const ok = await page.evaluate((t) => window.drawTree(t), tree);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return ok;
}
