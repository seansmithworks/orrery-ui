#!/usr/bin/env node
// node gen/loop/screen.mjs <tree.json> [...] [--brand orrery] [--json]
// Draws each tree and runs the finished-screen checks on it (artifact/check/screen.js and crowding.js) at 1280 and 375 wide, for a person who asked for
// less motion. gen/check.mjs reads a tree as data; what only shows once it is drawn is judged here. Exits 1 on a finding. Needs a browser.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { chromium } from 'playwright';
import { drawTree, startViewer } from './viewer.mjs';

const CHECKS = ['screen.js', 'crowding.js'].map((f) => fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)), '../../artifact/check', f), 'utf8'));

/** Findings per tree, in order: [["1280px: check: selector detail", ...], ...]. */
export async function screenTrees(trees, brand = 'orrery') {
  const viewer = await startViewer();
  const browser = await chromium.launch();
  try {
    const out = [];
    for (const tree of trees) {
      const found = new Map();
      for (const width of [1280, 375]) {
        const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
        if (!(await drawTree(page, viewer.url, tree, brand))) found.set('not drawn: gen/check.mjs refuses this tree', `${width}px`);
        else {
          for (const js of CHECKS) await page.evaluate(js);
          for (const f of await page.evaluate((phone) => [...globalThis.orreryScreen(document, { phone }), ...globalThis.orreryCrowding(document)], width === 375)) {
            const key = `${f.check}: ${f.selector} ${f.detail}`;
            if (!found.has(key)) found.set(key, `${width}px`);
          }
        }
        await page.close();
      }
      out.push([...found].map(([f, at]) => `${at}: ${f}`));
    }
    return out;
  } finally {
    await browser.close();
    viewer.stop();
  }
}

if (process.argv[1] && import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--brand');
  const brand = at === -1 ? 'orrery' : args.splice(at, 2)[1];
  const files = args.filter((a) => a !== '--json');
  if (!files.length || !brand) { console.error('usage: node gen/loop/screen.mjs <tree.json> [...] [--brand orrery] [--json]'); process.exit(2); }
  const found = await screenTrees(files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))), brand);
  if (args.includes('--json')) console.log(JSON.stringify(Object.fromEntries(files.map((f, i) => [f, found[i]]))));
  else files.forEach((f, i) => console.log(`${found[i].length ? 'FAIL' : 'PASS'}  ${f}${found[i].map((x) => `\n  ${x}`).join('')}`));
  process.exit(found.some((f) => f.length) ? 1 : 0);
}
