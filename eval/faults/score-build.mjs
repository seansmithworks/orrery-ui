#!/usr/bin/env node
// node eval/faults/score-build.mjs static|rendered <build>   Scores one host build with the checks Orrery has for a finished screen and
// prints one JSON line: { "<gate>": ["finding", ...] }. An empty list is a pass. Runs against the repo it sits in, so a changed
// checker is the one that is used. Static needs no browser.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { HERE, REPO } from './flaws.mjs';

const [mode, build] = process.argv.slice(2);
const src = path.join(HERE, 'builds', build);
const node = (...args) => spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 26 });
const lines = (r) => `${r.stdout}${r.stderr}`.split('\n').filter((l) => l.trim());
const out = {};

if (mode === 'static') {
  // Every rule of the source checker, as brand orrery: the builds are Orrery's own look, so its house rules apply too.
  const r = node('tokens/rules/check-source.mjs', '--brand', 'orrery', src);
  out['source rules'] = r.status === 0 ? [] : lines(r).filter((l) => !l.startsWith('rules:check:'));
  if (fs.existsSync(path.join(src, 'tree.json'))) {
    const g = node('gen/check.mjs', path.join(src, 'tree.json'));
    out['tree checker'] = g.status === 0 ? [] : lines(g);
  }
  if (fs.existsSync(path.join(src, 'solution.tsx'))) {
    const { catalog, kitOnly, typecheck } = await import('../lib/scorers.mjs');
    const cell = path.join(REPO, 'eval/results/.faults', build);
    fs.rmSync(cell, { recursive: true, force: true });
    fs.cpSync(src, cell, { recursive: true });
    for (const [name, fn] of [['kit-only scorer', kitOnly], ['build typecheck', typecheck], ['catalog scorer', catalog]]) {
      const s = fn(cell);
      out[name] = s.pass ? [] : s.details;
    }
  }
} else if (fs.existsSync(path.join(src, 'index.html'))) {
  const r = node('artifact/check/check.mjs', path.join(src, 'index.html'), '--json');
  const [page] = JSON.parse(r.stdout);
  out['page checker'] = page.loadError ? [`load error: ${page.loadError}`] : page.rules.filter((x) => !x.pass).flatMap((x) => x.items.filter((i) => !i.detail.startsWith('warning:')).map((i) => `${x.rule}: ${i.selector} ${i.detail}`));
} else if (fs.existsSync(path.join(src, 'tree.json'))) {
  const { screenTrees } = await import('../../gen/loop/screen.mjs');
  [out['finished screen']] = await screenTrees([JSON.parse(fs.readFileSync(path.join(src, 'tree.json'), 'utf8'))]);
} else if (fs.existsSync(path.join(src, 'solution.tsx'))) {
  const os = await import('node:os');
  const { browse } = await import('../lane2/browse.mjs');
  const { workCell, brandLiterals } = await import('../lane2/cell.mjs');
  const { allScenarios } = await import('../lane2/common.mjs');
  const { startLane2 } = await import('../lane2/render.mjs');
  const scenario = allScenarios().find((s) => s.id === `workspace-${build}`) ?? { steps: [] };
  const cell = workCell(`faults-${build}`, src, 'orrery');
  // The harness loads a build's own stylesheet beside it, after the kit's.
  if (fs.existsSync(path.join(cell.dir, 'solution.css'))) cell.css.push(path.join(cell.dir, 'solution.css'));
  const shots = process.env.FAULT_SHOTS ?? fs.mkdtempSync(path.join(os.tmpdir(), 'fault-shots-'));
  const rs = await startLane2(['orrery']);
  try {
    const b = await browse(rs, cell, 'orrery', scenario, path.join(shots, 'thumb'), path.join(shots, 'full'));
    out['axe'] = b.axe.pass ? [] : b.axe.details;
    out['keyboard'] = b.keyboard.pass ? [] : b.keyboard.details;
    out['hit target'] = b['hit-target'].pass ? [] : b['hit-target'].details;
    out['finished screen'] = b.screen.pass ? [] : b.screen.details;
    out['brand'] = [...b.brandVisual.details, ...brandLiterals(cell, 'orrery')];
  } finally { await rs.close(); }
}
console.log(`SCORES ${JSON.stringify(out)}`);
process.exit(0);
