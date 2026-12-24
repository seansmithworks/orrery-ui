#!/usr/bin/env node
// node eval/faults/clean.mjs [--shard 1/3] [--out <file>]
// The other half of the count: the finished-screen checks (artifact/check/screen.js) on work nobody planted anything in, and what they say about
// it. The 54 saved lane 2 builds (Orrery, plain React, shadcn), the valid trees of gen/examples, the kit's own example pages and the page
// checker's clean pages. A finding here is a real mistake or a false alarm, and a person has to say which: eval/faults/README.md. Needs a browser.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { REPO } from './flaws.mjs';
import { startViewer } from '../../gen/loop/viewer.mjs';
import { screenTrees } from '../../gen/loop/screen.mjs';
import { screen } from '../lane2/browse.mjs';
import { workCell } from '../lane2/cell.mjs';
import { OUT, allScenarios, readJson } from '../lane2/common.mjs';
import { startLane2 } from '../lane2/render.mjs';

const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i === -1 ? d : process.argv[i + 1]; };
const [shard, shards] = opt('shard', '1/1').split('/').map(Number);
const mine = (list) => list.filter((_, i) => i % shards === shard - 1);
const SCREEN_JS = fs.readFileSync(path.join(REPO, 'artifact/check/screen.js'), 'utf8');
const looked = []; // { where, findings }
const say = (where, findings) => { looked.push({ where, findings }); console.log(`${findings.length ? 'FOUND' : 'clean'}  ${where}${findings.map((f) => `\n         ${f}`).join('')}`); };

// The saved builds, as lane 2 draws them.
const scenarios = Object.fromEntries(allScenarios().map((s) => [s.id, s]));
const rs = await startLane2();
try {
  for (const run of mine(fs.readdirSync(OUT).filter((c) => fs.existsSync(path.join(OUT, c, 'meta.json'))).sort())) {
    const { condition, scenario } = readJson(path.join(OUT, run, 'meta.json'));
    say(`build ${run}`, (await screen(rs, workCell(`clean-${run}`, path.join(OUT, run, 'src'), condition), condition, scenarios[scenario])).details);
  }
} finally { await rs.close(); }

// Answers drawn from data.
const trees = mine(fs.readdirSync(path.join(REPO, 'gen/examples')).filter((f) => f.startsWith('valid-')));
(await screenTrees(trees.map((f) => readJson(path.join(REPO, 'gen/examples', f))))).forEach((found, i) => say(`tree ${trees[i]}`, found));

// Pages: the kit's own examples, served, and the page checker's clean pages, opened as files.
const kit = fs.readdirSync(path.join(REPO, 'example/fixtures')).filter((f) => /^kit-.*\.html$/.test(f)).map((f) => `fixtures/${f}`);
const pages = mine([...['kit.html', ...kit].map((f) => ['example', f]), ...['artifact/template.html', 'artifact/check/fixtures/kitchen-sink.html', 'artifact/check/fixtures/kitchen-sink-branded.html'].map((f) => ['file', f])]);
const viewer = await startViewer(), browser = await chromium.launch();
try {
  for (const [kind, f] of pages) {
    const found = new Map();
    for (const width of [1280, 375]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
      await page.goto(kind === 'file' ? pathToFileURL(path.join(REPO, f)).href : `${viewer.url}/${f}`, { waitUntil: 'load' });
      await page.waitForTimeout(800);
      await page.evaluate(SCREEN_JS);
      for (const x of await page.evaluate((phone) => globalThis.orreryScreen(document, { phone }), width === 375)) { const k = `${x.check}: ${x.selector} ${x.detail}`; if (!found.has(k)) found.set(k, `${width}px`); }
      await page.close();
    }
    say(`page ${f}`, [...found].map(([k, at]) => `${at}: ${k}`));
  }
} finally { await browser.close(); viewer.stop(); }

const counts = {};
for (const { findings } of looked) for (const c of new Set(findings.map((f) => /: ([a-z-]+): /.exec(f)?.[1]))) counts[c] = (counts[c] ?? 0) + 1;
console.log(`\n${looked.length} looked at, ${looked.filter((l) => l.findings.length).length} with a finding. Places per check: ${Object.entries(counts).map(([c, n]) => `${c} ${n}`).join(', ') || 'none'}`);
if (opt('out')) fs.writeFileSync(opt('out'), `${JSON.stringify(looked)}\n`);
process.exit(0);
