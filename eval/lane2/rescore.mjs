#!/usr/bin/env node
// node eval/lane2/rescore.mjs --css <file> --out <dir> [--shard 1/6] [--only <substring>]
// Scores the committed lane 2 builds again with another brand.css and writes <out>/<run>.json and <out>/shots/<run>/. The scores beside
// the builds are not touched. It answers one question: what would the numbers be with this stylesheet, all else the same?
// node eval/lane2/rescore.mjs --compare <dir with before-1, before-2, after-1, after-2>   writes eval/results/lane-2-rescore.{json,md}.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRAND_CSS, CONDITIONS, HEADLINE, OUT, RESULTS, allScenarios, readJson } from './common.mjs';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i === -1 ? null : process.argv[i + 1]; };
const runs = fs.readdirSync(OUT).filter((c) => fs.existsSync(path.join(OUT, c, 'meta.json'))).sort();

if (arg('compare')) compare(arg('compare'));
else await score();

async function score() {
  const [k, n] = (arg('shard') ?? '1/1').split('/').map(Number);
  const mine = runs.filter((c) => !arg('only') || c.includes(arg('only'))).filter((_, i) => i % n === k - 1);
  const out = path.resolve(arg('out')), css = fs.readFileSync(path.resolve(arg('css')), 'utf8'), kept = fs.readFileSync(BRAND_CSS, 'utf8');
  const { scoreLane2Cell } = await import('./score.mjs');
  const { startLane2 } = await import('./render.mjs');
  const byId = Object.fromEntries(allScenarios().map((s) => [s.id, s]));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(BRAND_CSS, css); // every host page loads this one file
  const rs = await startLane2();
  try {
    for (const c of mine) {
      const meta = readJson(path.join(OUT, c, 'meta.json'));
      const s = await scoreLane2Cell(rs, { id: c, srcDir: path.join(OUT, c, 'src'), condition: meta.condition, scenario: byId[meta.scenario], shotsDir: path.join(out, 'shots', c), fullDir: path.join(os.tmpdir(), 'rescore-full', c) });
      fs.writeFileSync(path.join(out, `${c}.json`), JSON.stringify(s, null, 2) + '\n');
      console.log(`${c.padEnd(40)} ${HEADLINE.map((h) => `${h} ${s[h].score.toFixed(2)}`).join('  ')}  total ${s.total.toFixed(3)}`);
    }
  } finally {
    await rs.close();
    fs.writeFileSync(BRAND_CSS, kept);
  }
}

function compare(dir) {
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const f3 = (v) => v.toFixed(3);
  const PASSES = ['before-1', 'before-2', 'after-1', 'after-2'];
  const rows = runs.map((run) => {
    const meta = readJson(path.join(OUT, run, 'meta.json'));
    const at = { saved: readJson(path.join(OUT, run, 'scores.json')), ...Object.fromEntries(PASSES.map((p) => [p, readJson(path.join(dir, p, `${run}.json`))])) };
    return { run, scenario: meta.scenario, condition: meta.condition, at };
  });
  const pick = (s) => Object.fromEntries([...HEADLINE.map((h) => [h, s[h].score]), ['total', s.total]]);
  const same = (a, b) => [...HEADLINE, 'total'].every((h) => Math.abs((a[h].score ?? a[h]) - (b[h].score ?? b[h])) < 1e-9);
  const noisy = rows.filter((r) => !same(r.at['before-1'], r.at['before-2']) || !same(r.at['after-1'], r.at['after-2']));
  const moved = rows.filter((r) => !same(r.at['before-1'], r.at['after-1']));
  const facts = (s) => JSON.stringify([...HEADLINE.map((h) => [s[h].details, s[h].ratios, s[h].total])]);
  const underneath = rows.filter((r) => !moved.includes(r) && facts(r.at['before-1']) !== facts(r.at['after-1']));
  const drifted = rows.filter((r) => !same(r.at.saved, r.at['before-1']));
  const total = (rs, p) => mean(rs.map((r) => r.at[p].total));
  const order = (rs, p) => CONDITIONS.map((c) => [c, total(rs.filter((r) => r.condition === c), p)]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c, v], i, all) => `${i ? (f3(v) === f3(all[i - 1][1]) ? ' = ' : ' > ') : ''}${c} ${f3(v)}`).join('');
  const scenarios = [...new Set(rows.map((r) => r.scenario))].sort();
  const table = (head, body) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');
  const why = (r, a, b) => HEADLINE.filter((h) => r.at[a][h].score !== r.at[b][h].score).map((h) => `${h} ${f3(r.at[a][h].score)} to ${f3(r.at[b][h].score)}${r.at[b][h].details[0] ? ` (${(r.at[b][h].score < r.at[a][h].score ? r.at[b] : r.at[a])[h].details[0]?.replace(/\|/g, '/') ?? ''})` : ''}`).join('; ');
  const md = ['# Lane 2 builds scored again with the rebuilt brand.css', '',
    'The 54 committed builds, nothing regenerated and no model used. **saved**: the scores committed beside the builds. **before**: scored today with the old `brand.css`. **after**: scored today with the rebuilt one. Before and after differ in that file alone, so only their difference is its effect; saved to before is everything else that changed since: the kit, the scorers, the browser. Each was scored twice.', '',
    '## Order by total', '', table(['', 'saved', 'before', 'after'], [['all', ...['saved', 'before-1', 'after-1'].map((p) => order(rows, p))], ...scenarios.map((s) => [s, ...['saved', 'before-1', 'after-1'].map((p) => order(rows.filter((r) => r.scenario === s), p))])]), '',
    '## By scorer', '', table(['condition', 'scorer', 'saved', 'before', 'after'], CONDITIONS.flatMap((c) => [...HEADLINE, 'total'].map((h) => [c, h, ...['saved', 'before-1', 'after-1'].map((p) => f3(mean(rows.filter((r) => r.condition === c).map((r) => (h === 'total' ? r.at[p].total : r.at[p][h].score)))))]))), '',
    `## Moved by the stylesheet (${moved.length} of ${rows.length})`, '', ...(moved.length ? moved.map((r) => `- \`${r.run}\` ${f3(r.at['before-1'].total)} to ${f3(r.at['after-1'].total)}: ${why(r, 'before-1', 'after-1')}`) : ['None.']), '',
    `## Measured differently, scored the same (${underneath.length} of ${rows.length})`, '', underneath.length ? `The page changed enough to move a measurement or a finding, not a score: ${underneath.map((r) => `\`${r.run}\``).join(', ')}.` : 'None.', '',
    `## Moved since the scores were saved, by something else (${drifted.length} of ${rows.length})`, '', ...(drifted.length ? drifted.map((r) => `- \`${r.run}\` ${f3(r.at.saved.total)} to ${f3(r.at['before-1'].total)}: ${why(r, 'saved', 'before-1')}`) : ['None.']), '',
    `## Not the same twice (${noisy.length} of ${rows.length})`, '', ...(noisy.length ? noisy.map((r) => `- \`${r.run}\`: before ${PASSES.slice(0, 2).map((p) => f3(r.at[p].total)).join(', ')}; after ${PASSES.slice(2).map((p) => f3(r.at[p].total)).join(', ')}`) : ['None.']), ''].join('\n');
  fs.writeFileSync(path.join(RESULTS, 'lane-2-rescore.md'), md);
  fs.writeFileSync(path.join(RESULTS, 'lane-2-rescore.json'), JSON.stringify(rows.map((r) => ({ run: r.run, scenario: r.scenario, condition: r.condition, ...Object.fromEntries(['saved', ...PASSES].map((p) => [p, pick(r.at[p])])) })), null, 1) + '\n');
  console.log(md);
}
