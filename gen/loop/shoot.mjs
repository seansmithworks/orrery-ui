// node gen/loop/shoot.mjs --out <dir> [--brands orrery,ledger,riot] [--only <id>[,<id>]]
// Draws every valid tree in <out>/trees with the real renderer (example/gen, ?tree=@post) under each brand and
// screenshots it at 1440 wide to <out>/screens/<id>-<brand>.png. The page checks each tree before drawing it.
// Needs Playwright's browser; run with NODE_PATH pointing at a node_modules that holds playwright if the repo has none.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { drawTree, startViewer } from './viewer.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const out = path.resolve(flag('out', ''));
if (!flag('out')) { console.error('usage: node gen/loop/shoot.mjs --out <dir> [--brands a,b] [--only id]'); process.exit(2); }
const brands = flag('brands', 'orrery,ledger,riot').split(',');
const only = flag('only')?.split(',');

const { url: base, stop } = await startViewer();

fs.mkdirSync(path.join(out, 'screens'), { recursive: true });
const ids = fs.readdirSync(path.join(out, 'trees')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => !only || only.includes(id));
const browser = await chromium.launch();
const failed = [];
let shots = 0;
try {
  for (const id of ids) {
    const tree = JSON.parse(fs.readFileSync(path.join(out, 'trees', `${id}.json`), 'utf8'));
    for (const brand of brands) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      if (!(await drawTree(page, base, tree, brand))) failed.push(`${id}-${brand}`);
      await page.screenshot({ path: path.join(out, 'screens', `${id}-${brand}.png`), fullPage: true });
      shots++;
      await page.close();
    }
  }
} finally {
  await browser.close();
  stop();
}
console.log(`${shots} screenshots in ${path.join(out, 'screens')}`);
if (failed.length) { console.error(`renderer refused: ${failed.join(', ')}`); process.exit(1); }
