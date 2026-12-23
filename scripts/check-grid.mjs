#!/usr/bin/env node
// npm run grid:check -- <url or .html file> [--width 390,1280] [--shot <folder>]
// Opens a screen, measures it against the base grid (kit/layout/on-grid.ts) at each width and prints what is off it.
// --shot saves a picture at each width with the columns drawn over the screen. Exit 0 on the grid, 1 off it, 2 on a bad call or a screen that does not open.
// Needs Node 22.18 or later, which reads the TypeScript import as it is.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { drawGrid, scanGrid } from '../kit/layout/on-grid.ts';

const usage = (why) => {
  console.error(`grid:check: ${why}\nusage: npm run grid:check -- <url or .html file> [--width 390,1280] [--shot <folder>]`);
  process.exit(2);
};
const [target, ...rest] = process.argv.slice(2);
if (!target || target.startsWith('--')) usage('name the screen first');
const opts = { '--width': '390,1280', '--shot': '' };
for (let i = 0; i < rest.length; i += 2) {
  if (!Object.hasOwn(opts, rest[i])) usage(`unknown argument ${rest[i]}`);
  if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) usage(`${rest[i]} needs a value`);
  opts[rest[i]] = rest[i + 1];
}
const widths = opts['--width'].split(',').map(Number);
if (!widths.every((w) => Number.isInteger(w) && w > 0)) usage('--width takes whole pixels, for example 390,1280');
const isUrl = /^https?:\/\//.test(target);
if (!isUrl && !fs.existsSync(target)) usage(`${target} is not a file or an http address`);

let browser, off = 0;
try {
  browser = await chromium.launch();
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const res = await page.goto(isUrl ? target : pathToFileURL(path.resolve(target)).href, { waitUntil: 'load' });
    if (isUrl && !res?.ok()) throw new Error(`the server answered ${res?.status()}`);
    await page.locator('.orr-page').first().waitFor({ timeout: 10_000 }).catch(() => {});
    const r = await page.evaluate(scanGrid);
    off += r.off.length;
    for (const line of r.off) console.log(`${width}px  ${line}`);
    for (const line of r.allowed) console.log(`${width}px  allowed  ${line}`);
    if (!r.off.length) console.log(`${width}px  on the grid, ${r.blocks} block(s) measured`);
    if (opts['--shot']) {
      fs.mkdirSync(opts['--shot'], { recursive: true });
      await page.evaluate(drawGrid);
      await page.screenshot({ path: path.join(opts['--shot'], `grid-${width}.png`), fullPage: true });
    }
    await page.close();
  }
} catch (e) {
  console.error(`grid:check: could not open ${target}: ${e.message.split('\n')[0]}`);
  off = -1;
} finally {
  await browser?.close();
}
process.exit(off < 0 ? 2 : off ? 1 : 0);
