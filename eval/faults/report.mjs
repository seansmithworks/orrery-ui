#!/usr/bin/env node
// npm run eval:faults:report [-- <dir with static*.json and rendered*.json>]
// Joins the runs with the verdicts (written before any check ran) and the attribution notes (read after), and writes
// eval/faults/results/summary.json, RESULTS.md and chart.svg.
import fs from 'node:fs';
import path from 'node:path';
import { LAYERS, SET, load, setHash } from './flaws.mjs';

const OUT = path.join(SET, 'results');
const dir = process.argv[2] ?? OUT;
const readAll = (re) => fs.readdirSync(dir).filter((f) => re.test(f)).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const verdicts = JSON.parse(fs.readFileSync(path.join(SET, 'verdicts.json'), 'utf8'));
// A check can fail on a flaw without seeing it (a parser that rejects a selector it does not know). { "<id>": { "<check>": "why" } }
const accidentsFile = path.join(SET, 'accidents.json');
const accidents = fs.existsSync(accidentsFile) ? JSON.parse(fs.readFileSync(accidentsFile, 'utf8')) : {};
// A clean look-alike a check reports on purpose. It still counts as a false alarm, and is listed with the reason. { "<id>": { "<check>": "why" } }
const designFile = path.join(SET, 'by-design.json');
const byDesign = fs.existsSync(designFile) ? JSON.parse(fs.readFileSync(designFile, 'utf8')) : {};
// These say that something changed, not that something is wrong, so a rule they back is not a claim to notice this flaw.
const LOCK_CLAIMS = new Set(['artifact-contract-matches', 'kit-baseline']);

const runs = readAll(/^(static|rendered|swift)(-\d+)?\.json$/);
// Every entry a mode set out to run has to be there and finished, or a lost shard would read as misses.
const gaps = ['static', 'rendered', 'swift'].flatMap((mode) => {
  const of = runs.filter((r) => r.mode === mode), have = new Set(of.flatMap((r) => r.results.map((x) => x.id)));
  if (!of.length && mode === 'swift' && process.env.FAULTS_SET) return []; // the second set is not run on a Mac
  if (!of.length) return [{ static: 'the code checks have not run', rendered: 'the browser checks have not run', swift: 'the Swift tests have not run, so a token flaw only they would notice counts as missed' }[mode]];
  return [...new Set(of.flatMap((r) => r.expected))].filter((id) => !have.has(id)).map((id) => `${id}: no ${mode} result`);
}).concat(runs.flatMap((r) => r.results.flatMap((x) => (x.broken ?? []).map((b) => `${x.id}: ${b}`))));
// Results of another commit, or of an older version of the planted set or its runner, are not results of this one.
const commits = [...new Set(runs.map((r) => r.commit ?? 'unknown'))];
if (commits.length > 1) gaps.push(`results from ${commits.length} commits: ${commits.join(', ')}`);
if (runs.some((r) => r.set !== setHash())) gaps.push('results of another version of the planted set or its runner');
const isReal = (id) => (c) => !accidents[id]?.[c.check];
// The browser runs leave out a flaw that a code check caught. If that catch has since been ruled an accident, the browser checks still owe an answer.
const anyReal = new Set(runs.flatMap((r) => r.results.filter((x) => x.caught.some(isReal(x.id))).map((x) => x.id)));
const inBrowser = new Set(runs.filter((r) => r.mode === 'rendered').flatMap((r) => r.results.map((x) => x.id)));
for (const id of new Set(runs.flatMap((r) => r.skipped ?? []))) if (!anyReal.has(id) && !inBrowser.has(id)) gaps.push(`${id}: the browser checks skipped it as already caught, and that catch no longer counts`);
const seen = new Set(runs.flatMap((r) => r.results.map((x) => x.id)));
for (const f of load()) if (!seen.has(f.id)) gaps.push(`${f.id}: no result at all, left out`);
if (gaps.length && !process.argv.includes('--partial')) { console.error(`not adding up an unfinished run (--partial to do it anyway):\n${gaps.join('\n')}`); process.exit(1); }
const down = [...new Set(runs.flatMap((r) => r.down))].sort();
const merged = new Map();
for (const run of runs) for (const r of run.results) {
  const m = merged.get(r.id) ?? { caught: [], locks: [], ran: [], down: [] };
  merged.set(r.id, { caught: [...m.caught, ...r.caught], locks: [...new Set([...m.locks, ...r.locks])], ran: [...new Set([...m.ran, ...r.ran])], down: [...m.down, ...r.ran.filter((c) => run.down.includes(c))] });
}

const rows = load().filter((f) => merged.has(f.id)).map((f) => {
  const m = merged.get(f.id), v = verdicts[f.id] ?? {};
  const real = m.caught.filter(isReal(f.id));
  const claimed = v.claimed && !LOCK_CLAIMS.has(v.claimed) ? v.claimed : null;
  const state = f.kind === 'control' ? (real.length ? 'false alarm' : m.down.length ? 'not tested, its check is down' : 'quiet') : real.length ? 'caught' : claimed ? 'missed, a check claims it' : 'missed, no check looks';
  return { id: f.id, layer: f.layer, kind: f.kind, title: f.title, verdict: v.verdict, harm: v.harm, state, claimed, checks: [...new Set(real.map((c) => c.check))], automatic: real.some((c) => c.ci), says: real[0]?.says?.[0] ?? null, accident: m.caught.filter((c) => accidents[f.id]?.[c.check]).map((c) => c.check), design: state === 'false alarm' && real.every((c) => byDesign[f.id]?.[c.check]) ? [...new Set(real.map((c) => byDesign[f.id][c.check]))].join(' ') : null, locks: m.locks, down: m.down };
});
const count = (list, s) => list.filter((r) => r.state.startsWith(s)).length;
const table = LAYERS.filter((layer) => rows.some((r) => r.layer === layer)).map((layer) => {
  const flaws = rows.filter((r) => r.layer === layer && r.kind === 'flaw'), controls = rows.filter((r) => r.layer === layer && r.kind === 'control');
  return { layer, flaws: flaws.length, caught: count(flaws, 'caught'), claimed: count(flaws, 'missed, a check'), unseen: count(flaws, 'missed, no'), controls: controls.length - count(controls, 'not tested'), falseAlarms: count(controls, 'false alarm') };
});
const total = table.reduce((a, t) => { for (const k of ['flaws', 'caught', 'claimed', 'unseen', 'controls', 'falseAlarms']) a[k] = (a[k] ?? 0) + t[k]; return a; }, {});
const valid = rows.filter((r) => r.kind === 'flaw' && r.verdict === 'valid');
const downMisses = rows.filter((r) => r.kind === 'flaw' && r.state.startsWith('missed') && r.down.length), untested = rows.filter((r) => r.state.startsWith('not tested'));
const byCheck = {};
for (const r of rows.filter((x) => x.kind === 'flaw')) for (const c of r.checks) (byCheck[c] ??= []).push(r.id);

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'summary.json'), `${JSON.stringify({ commit: commits.join(', '), ...(gaps.length ? { unfinished: gaps } : {}), total, table, down, byCheck: Object.fromEntries(Object.entries(byCheck).map(([k, v]) => [k, v.length])), rows }, null, 1)}\n`);

// ---- Chart: one square per flaw, one row per layer. Colors: dataviz reference palette, validated on #ffffff.
const NAME = { primitive: 'Primitives', component: 'Components', product: 'Products', brand: 'Brands', check: 'Checks themselves' };
const COLOR = { caught: '#257de0', claimed: '#f47230', unseen: '#c9c8c2' };
const S = 22, G = 3, X = 190, W = 1000, ROW = 74, TOP = 128;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${TOP + ROW * table.length + (gaps.length ? 48 : 28)}" width="${W}" role="img" aria-label="${total.caught} of ${total.flaws} planted flaws caught" font-family="Inter, 'Helvetica Neue', Arial, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>`;
svg += `<text x="32" y="48" font-size="26" font-weight="600" fill="#0b0b0b">Orrery's checks caught ${total.caught} of ${total.flaws} planted flaws</text>`;
let lx = 32;
for (const [k, label] of [['caught', `Caught (${total.caught})`], ['claimed', `Missed, though a check says it covers this (${total.claimed})`], ['unseen', `Missed, nothing looks for it (${total.unseen})`]]) {
  svg += `<rect x="${lx}" y="76" width="14" height="14" rx="3" fill="${COLOR[k]}"/><text x="${lx + 21}" y="88" font-size="15" fill="#52514e">${esc(label)}</text>`;
  lx += 46 + label.length * 7.4;
}
table.forEach((t, i) => {
  const y = TOP + i * ROW, per = 26;
  svg += `<text x="32" y="${y + 17}" font-size="16" font-weight="500" fill="#0b0b0b">${NAME[t.layer]}</text>`;
  const cells = rows.filter((r) => r.layer === t.layer && r.kind === 'flaw').map((r) => ({ r, k: r.state === 'caught' ? 'caught' : r.claimed ? 'claimed' : 'unseen' })).sort((a, b) => ['caught', 'claimed', 'unseen'].indexOf(a.k) - ['caught', 'claimed', 'unseen'].indexOf(b.k));
  cells.forEach(({ r, k }, j) => { svg += `<rect x="${X + (j % per) * (S + G)}" y="${y + Math.floor(j / per) * (S + G)}" width="${S}" height="${S}" rx="4" fill="${COLOR[k]}"><title>${esc(r.title)}: ${r.state}</title></rect>`; });
  svg += `<text x="${X + Math.min(per, cells.length) * (S + G) + 12}" y="${y + 17}" font-size="16" font-weight="600" fill="#0b0b0b">${t.caught} of ${t.flaws}</text>`;
});
svg += `<text x="32" y="${TOP + ROW * table.length + 6}" font-size="14" fill="#52514e">${total.falseAlarms === 0 ? 'No' : total.falseAlarms} false alarm${total.falseAlarms === 1 ? '' : 's'} on ${total.controls} clean look-alikes.${downMisses.length ? ` ${downMisses.length} of the misses wait on a check that is itself broken today.` : ''}</text>`;
if (gaps.length) svg += `<text x="32" y="${TOP + ROW * table.length + 28}" font-size="14" font-weight="600" fill="#b3261e">Unfinished: ${esc(gaps.length > 1 ? `${gaps.length} results are missing or do not match` : `${gaps[0]}.`)}</text>`;
svg += '</svg>\n';
fs.writeFileSync(path.join(OUT, 'chart.svg'), svg);

// ---- RESULTS.md
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;
const list = (rs) => rs.map((r) => `- ${r.title} (\`${r.id}\`, ${r.harm}${r.claimed ? `; claimed by \`${r.claimed.split(' source rules:')[0]}\`` : ''}${r.locks.length ? `; only ${r.locks.join(' and ')} moved` : ''}${r.accident.length ? `; ${r.accident.join(', ')} failed for another reason` : ''})${r.design ? `. By design, and still counted: ${r.design}` : ''}`).join('\n');
const flaws = rows.filter((r) => r.kind === 'flaw');
fs.writeFileSync(path.join(OUT, 'RESULTS.md'), `# Planted flaws: results

Results of commit \`${commits.map((c) => c.slice(0, 7)).join(', ')}\`, generated by \`npm run eval:faults:report\`. How it works and what it cannot see: \`eval/faults/README.md\`.

![${total.caught} of ${total.flaws} planted flaws caught](chart.svg)
${gaps.length ? `\n**Unfinished.** What is missing from the numbers below:\n\n${gaps.map((g) => `- ${g}`).join('\n')}\n` : ''}
| Layer | Caught | Missed, a check claims it | Missed, no check looks | False alarms |
| --- | --- | --- | --- | --- |
${table.map((t) => `| ${NAME[t.layer]} | ${t.caught} of ${t.flaws} | ${t.claimed} | ${t.unseen} | ${t.falseAlarms} of ${t.controls} |`).join('\n')}
| **All** | **${total.caught} of ${total.flaws} (${pct(total.caught, total.flaws)})** | ${total.claimed} | ${total.unseen} | ${total.falseAlarms} of ${total.controls} |

Without the ${flaws.length - valid.length} flaws judged arguable beforehand: ${count(valid, 'caught')} of ${valid.length} (${pct(count(valid, 'caught'), valid.length)}). Caught by a check that runs on every pull request: ${flaws.filter((r) => r.state === 'caught' && r.automatic).length} of ${total.caught}; the rest only when someone runs the build or self-test checks.${down.length ? ` Down on the clean repo, so unable to catch anything: ${down.join(', ')}. ${downMisses.length ? `${downMisses.length} of the misses are flaws it is there to notice (${downMisses.map((r) => `\`${r.id}\``).join(', ')}), and ` : ''}${untested.length} control${untested.length === 1 ? ' was' : 's were'} not tested for the same reason and left out.` : ''}

## Missed, though a check says it covers this

${list(flaws.filter((r) => r.state === 'missed, a check claims it')) || 'None.'}

## Missed, no check looks for it

${LAYERS.map((l) => [l, flaws.filter((r) => r.layer === l && r.state === 'missed, no check looks')]).filter(([, rs]) => rs.length).map(([l, rs]) => `### ${NAME[l]}\n\n${list(rs)}`).join('\n\n')}

## Caught

| Flaw | Check |
| --- | --- |
${flaws.filter((r) => r.state === 'caught').map((r) => `| ${r.title} | ${r.checks.join(', ')} |`).join('\n')}

## False alarms

${list(rows.filter((r) => r.state === 'false alarm')) || 'None.'}
`);
console.log(`${total.caught} of ${total.flaws} caught, ${total.claimed} missed though claimed, ${total.unseen} missed with no check, ${total.falseAlarms} of ${total.controls} false alarms -> ${path.relative(process.cwd(), OUT)}`);
