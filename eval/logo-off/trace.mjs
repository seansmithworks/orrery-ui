#!/usr/bin/env node
// Gate trace: what each lineup gate (P0 build, P1 lint, P2 critic, final) changed, and whether it made the screen better.
//   record   node eval/logo-off/trace.mjs record --round r3 --brand code-with --screen product --gate p1 --shot <png> [--data '<json>']
//   score    node eval/logo-off/trace.mjs score  --round r3 [--brand code-with] [--judges claude,gpt] [--max-claude-usd 0.5]
//   dispute  node eval/logo-off/trace.mjs dispute --round r3 --brand code-with --screen product --finding f1 --with <png> --without <png>
// Layout: eval/results/trace/<round>/<brand>/<screen>/<gate>.png, <brand>/trace.json, <brand>/strip-<screen>.png, <round>/gate-impact.json
// (run.mjs puts gate-impact.json on the round's scorecard). Test-only override: --out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO, RESULTS, readJson, writeJson } from './common.mjs';
import { craftTask } from './tasks.mjs';
import { ask, defaultJudges } from './judges.mjs';
import { startImages } from './images.mjs';

export const TRACE = path.join(RESULTS, 'trace');
export const GATES = ['p0', 'p1', 'p2', 'final'];
export const CAP_USD = 0.5; // Claude spend per brand per round
const JUDGE_EDGE = 1000; // judge images are downscaled to this long edge: fewer image tokens, same craft read
// A finding that names these is a clutter/ornament/noise finding: the builder may fix it or dispute it to the judges, never rebut it alone.
export const NOISE = /clutter|ornament|decorat|\bnois(?:e|y)\b|\bbusy\b|too much going on|too many (?:marks|elements|details|borders|rules|lines|accents|pins)|pin ?hole|double rule|extra rule|competing (?:marks|elements|rules|borders|accents)/i;
const isNoise = (f) => f.noise === true || NOISE.test(`${f.kind ?? ''} ${f.text ?? ''}`);

const brandDir = (out, round, brand) => path.join(out, round, brand);
const tracePath = (out, round, brand) => path.join(brandDir(out, round, brand), 'trace.json');
const load = (out, round, brand) => (fs.existsSync(tracePath(out, round, brand)) ? readJson(tracePath(out, round, brand)) : { round, brand, screens: {}, costUsd: 0 });
const save = (out, t) => writeJson(tracePath(out, t.round, t.brand), t);

/**
 * Noise findings the builder has not legitimately closed. `kept` needs a recorded dispute the judges won (score > 0); `fixed` needs a
 * snapshot taken after the p2 one that differs from it (`finalShot` is the final snapshot, being recorded or already recorded).
 */
export function vetoProblems(findings = [], { p2Shot, finalShot } = {}) {
  const changed = p2Shot && finalShot && !fs.readFileSync(p2Shot).equals(fs.readFileSync(finalShot));
  return findings.filter(isNoise).flatMap((f) => {
    const id = f.id ?? f.text;
    if (f.status === 'kept') return f.dispute?.score > 0 ? [] : [`finding ${id}: marked kept with no dispute the judges won; run \`dispute\``];
    if (f.status === 'fixed') return changed ? [] : [`finding ${id}: marked fixed but no final snapshot that differs from the p2 one exists`];
    return [`finding ${id}: names clutter/ornament/noise and is "${f.status}"; fix it, or run \`dispute\` and keep it only if the judges prefer it`];
  });
}

/** Copies a screenshot in as one gate of one screen and merges what the gate found. Returns the trace. */
export function recordGate({ out = TRACE, round, brand, screen, gate, shot, data = {} }) {
  if (!GATES.includes(gate)) throw new Error(`gate must be one of ${GATES.join(', ')}`);
  if (!fs.existsSync(shot)) throw new Error(`no screenshot at ${shot}`);
  const t = load(out, round, brand);
  const s = (t.screens[screen] ??= { gates: {} });
  if (gate === 'p2' && data.findings) {
    // A finding's text and kind are fixed at first record, and only dispute() can write `dispute` or the `kept` verdict.
    const merged = [...(s.gates.p2?.findings ?? [])];
    for (const f of data.findings) {
      const i = merged.findIndex((p) => f.id && p.id === f.id);
      if (i === -1) merged.push({ ...f, dispute: undefined, status: f.status === 'kept' ? 'open' : f.status, noise: isNoise(f) });
      else { const { text, kind, noise, dispute: _d, ...rest } = f; merged[i] = { ...merged[i], ...rest, status: f.status === 'kept' ? merged[i].status : (f.status ?? merged[i].status) }; }
    }
    const bad = merged.filter((f) => f.status === 'rebutted' && isNoise(f));
    if (bad.length) throw new Error(`critic veto: ${bad.map((f) => f.id ?? f.text).join(', ')} names clutter/ornament/noise and cannot be rebutted by the builder; fix it or \`dispute\` it`);
    data = { ...data, findings: merged };
  }
  if (gate === 'final') {
    const open = Object.entries(t.screens).flatMap(([n, sc]) => vetoProblems(sc.gates.p2?.findings, { p2Shot: sc.gates.p2 && path.join(brandDir(out, round, brand), sc.gates.p2.shot), finalShot: n === screen ? shot : sc.gates.final && path.join(brandDir(out, round, brand), sc.gates.final.shot) }).map((p) => `${n}: ${p}`));
    if (open.length) throw new Error(`critic veto still open:\n  ${open.join('\n  ')}`);
  }
  const dest = path.join(brandDir(out, round, brand), screen, `${gate}.png`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(shot, dest);
  s.gates[gate] = { ...(s.gates[gate] ?? {}), ...data, shot: `${screen}/${gate}.png`, at: new Date().toISOString() };
  save(out, t);
  return t;
}

/** Pairwise craft judging of `later` against `earlier`, blind. Score per judge in [-1, 1]: +1 later always wins. Skips Claude past the cap. */
export async function judgePair({ later, earlier, seed, judges, runs = 1, budget }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-trace-'));
  const img = await startImages();
  const small = {};
  try {
    for (const [k, p] of [['with', later], ['without', earlier]]) { small[k] = path.join(dir, `${k}.png`); await img.transform(p, small[k], { maxEdge: JUDGE_EDGE }); }
  } finally { await img.close(); }
  const [w, h] = (() => { const b = fs.readFileSync(small.with); return [b.readUInt32BE(16), b.readUInt32BE(20)]; })();
  const estUsd = ((w * h) / 750 * 2 * 6.25) / 1e6 + 0.01; // two images at the cache-write rate, plus output
  try {
    const out = {};
    await Promise.all(judges.map(async (judge) => {
      const wins = []; let calls = 0, usd = 0, skipped = 0;
      for (let r = 1; r <= runs; r++) {
        if (judge === 'claude' && budget.spent + estUsd > budget.cap) { skipped++; continue; }
        const task = craftTask('gate', `${seed}:${r}`, (b) => (b.endsWith('-with') ? small.with : small.without));
        const res = await ask(judge, task);
        const cost = res.attempts.reduce((n, a) => n + (a.costUsd ?? 0), 0);
        calls++; usd += cost; if (judge === 'claude') budget.spent += cost;
        if (res.ok) wins.push(task.truth[res.answer.better].endsWith('-with') ? 1 : -1);
      }
      out[judge] = { score: wins.length ? wins.reduce((a, b) => a + b, 0) / wins.length : null, votes: wins, calls, skipped, costUsd: usd };
    }));
    return out;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** Pooled score across judges (null when nobody answered), and the delta it gives: +1 improved, 0 tie, -1 worse. */
export function pool(perJudge) {
  const s = Object.values(perJudge).map((j) => j.score).filter((x) => x != null);
  const score = s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
  return { score, delta: score == null ? null : Math.sign(score) };
}

const GATE_PAIRS = [['p0', 'p1'], ['p1', 'p2'], ['p2', 'final']];

/** Scores every consecutive gate pair of every recorded screen of one brand. */
export async function scoreBrand({ out = TRACE, round, brand, judges = defaultJudges(), runs = 1, capUsd = CAP_USD }) {
  const t = load(out, round, brand);
  const budget = { spent: 0, cap: capUsd };
  const impact = { screens: {}, gates: {}, costUsd: 0, calls: 0, skipped: 0 };
  for (const [screen, s] of Object.entries(t.screens)) {
    const row = impact.screens[screen] = {};
    for (const [a, b] of GATE_PAIRS) {
      if (!s.gates[a] || !s.gates[b]) { row[b] = { delta: null, note: `missing ${!s.gates[a] ? a : b}` }; continue; }
      const per = await judgePair({ earlier: path.join(brandDir(out, round, brand), s.gates[a].shot), later: path.join(brandDir(out, round, brand), s.gates[b].shot), seed: `${round}:${brand}:${screen}:${b}`, judges, runs, budget });
      const p = pool(per);
      const calls = Object.values(per).reduce((n, j) => n + j.calls, 0), skipped = Object.values(per).reduce((n, j) => n + j.skipped, 0);
      row[b] = { ...p, judges: per, byteIdentical: fs.readFileSync(path.join(brandDir(out, round, brand), s.gates[a].shot)).equals(fs.readFileSync(path.join(brandDir(out, round, brand), s.gates[b].shot))) };
      impact.calls += calls; impact.skipped += skipped;
    }
  }
  for (const [, b] of GATE_PAIRS) {
    const sc = Object.values(impact.screens).map((r) => r[b]?.score).filter((x) => x != null);
    impact.gates[b] = sc.length ? Math.sign(sc.reduce((a, c) => a + c, 0)) : null;
  }
  impact.costUsd = budget.spent; impact.capUsd = capUsd;
  t.gateImpact = impact; t.costUsd = budget.spent;
  save(out, t);
  for (const screen of Object.keys(t.screens)) await renderStrip({ out, round, brand, screen, trace: t });
  return impact;
}

const css = ['orrery.css', 'orrery.system.css'].map((f) => fs.readFileSync(path.join(REPO, 'tokens/generated/css', f), 'utf8')).join('\n');
const SIGN = { 1: ['+1 better', 'pos'], 0: ['0 tie', 'muted'], '-1': ['\u22121 worse', 'neg'] };

/** The four snapshots in a row, the delta of each gate under its snapshot. */
export async function renderStrip({ out = TRACE, round, brand, screen, trace }) {
  const t = trace ?? load(out, round, brand), s = t.screens[screen], imp = t.gateImpact?.screens?.[screen] ?? {};
  const img = await startImages();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-strip-'));
  try {
    const cells = [];
    for (const g of GATES) {
      const shot = s.gates[g]?.shot;
      let src = '';
      if (shot) { const small = path.join(dir, `${g}.png`); await img.transform(path.join(brandDir(out, round, brand), shot), small, { maxEdge: 520 }); src = `data:image/png;base64,${fs.readFileSync(small).toString('base64')}`; }
      const d = imp[g];
      const [label, cls] = d?.delta == null ? [g === 'p0' ? 'start' : d?.note ?? 'not scored', 'muted'] : SIGN[d.delta];
      const info = g === 'p1' ? `${s.gates.p1?.lintHits ?? '?'} lint hits` : g === 'p2' ? `${(s.gates.p2?.findings ?? []).length} findings` : '';
      cells.push(`<div class="cell"><div class="gate">${g}</div>${src ? `<img src="${src}">` : '<div class="none">no shot</div>'}<div class="delta ${cls}">${label}</div><div class="muted">${info}</div></div>`);
    }
    const cost = t.gateImpact ? `Claude $${t.gateImpact.costUsd.toFixed(3)} of $${t.gateImpact.capUsd.toFixed(2)} cap${t.gateImpact.skipped ? `, ${t.gateImpact.skipped} call(s) skipped at the cap` : ''}` : '';
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
      body{margin:0;padding:28px;background:var(--page);color:var(--text);font:14px/1.4 var(--font-sans);width:fit-content}
      h1{font-size:16px;margin:0 0 14px;font-weight:600} .row{display:flex;gap:20px} .cell{width:520px} .gate{font-weight:600;margin-bottom:6px}
      img{display:block;width:520px;border:1px solid var(--line)} .none{height:200px;border:1px dashed var(--line);display:grid;place-items:center;color:var(--text-muted)}
      .delta{font-size:20px;font-weight:600;margin-top:8px;font-variant-numeric:tabular-nums} .muted{color:var(--text-muted)} .pos{color:var(--positive)} .neg{color:var(--negative)}
    </style></head><body><h1>${brand} \u00b7 ${screen} \u00b7 round ${round} <span class="muted">${cost}</span></h1><div class="row">${cells.join('')}</div></body></html>`;
    await img.renderHtml(html, path.join(brandDir(out, round, brand), `strip-${screen}.png`), { width: 2200, scale: 1 });
  } finally { await img.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}

/** Writes <round>/gate-impact.json (every traced brand) for the scorecard. */
export function writeRoundImpact(out, round) {
  const brands = {};
  for (const b of fs.readdirSync(path.join(out, round), { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const t = load(out, round, b.name);
    if (t.gateImpact) brands[b.name] = { gates: t.gateImpact.gates, costUsd: t.gateImpact.costUsd, capUsd: t.gateImpact.capUsd, skipped: t.gateImpact.skipped };
  }
  writeJson(path.join(out, round, 'gate-impact.json'), { round, brands });
}

/** Disputed element: the screen with it against the screen without it. Kept only if the judges prefer the one with it. */
export async function dispute({ out = TRACE, round, brand, screen, finding, withEl, withoutEl, judges = defaultJudges(), runs = 1, capUsd = CAP_USD }) {
  const t = load(out, round, brand);
  const f = t.screens[screen]?.gates.p2?.findings?.find((x) => x.id === finding);
  if (!f) throw new Error(`no p2 finding "${finding}" on ${brand} ${screen}; record it first`);
  const budget = { spent: t.costUsd ?? 0, cap: capUsd };
  const before = budget.spent;
  const per = await judgePair({ later: withEl, earlier: withoutEl, seed: `${round}:${brand}:${screen}:${finding}`, judges, runs, budget });
  const p = pool(per);
  f.status = p.score != null && p.score > 0 ? 'kept' : 'must-remove';
  f.dispute = { score: p.score, judges: per, at: new Date().toISOString() };
  t.costUsd = budget.spent;
  save(out, t);
  return { status: f.status, score: p.score, costUsd: budget.spent - before };
}

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? dflt : process.argv[i + 1]; };
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd] = process.argv.slice(2);
  const round = arg('round'), out = arg('out', TRACE), judges = arg('judges')?.split(',') ?? defaultJudges();
  try {
    if (!round) throw new Error('--round is required');
    if (cmd === 'record') {
      const data = arg('data-file') ? readJson(arg('data-file')) : arg('data') ? JSON.parse(arg('data')) : {};
      recordGate({ out, round, brand: arg('brand'), screen: arg('screen', 'product'), gate: arg('gate'), shot: arg('shot'), data });
      console.log(`recorded ${arg('brand')} ${arg('screen', 'product')} ${arg('gate')}`);
    } else if (cmd === 'score') {
      const brands = arg('brand') ? [arg('brand')] : fs.readdirSync(path.join(out, round), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      for (const brand of brands) {
        const imp = await scoreBrand({ out, round, brand, judges, runs: Number(arg('runs', 1)), capUsd: Number(arg('max-claude-usd', CAP_USD)) });
        console.log(`${brand}: ${Object.entries(imp.gates).map(([g, d]) => `${g} ${d == null ? 'n/a' : d > 0 ? '+1' : d < 0 ? '-1' : '0'}`).join('  ')}  | ${imp.calls} calls, Claude $${imp.costUsd.toFixed(3)} of $${imp.capUsd.toFixed(2)} cap${imp.skipped ? `, ${imp.skipped} skipped at the cap` : ''}`);
      }
      writeRoundImpact(out, round);
    } else if (cmd === 'dispute') {
      const r = await dispute({ out, round, brand: arg('brand'), screen: arg('screen', 'product'), finding: arg('finding'), withEl: arg('with'), withoutEl: arg('without'), judges, runs: Number(arg('runs', 1)), capUsd: Number(arg('max-claude-usd', CAP_USD)) });
      console.log(`${arg('finding')}: ${r.status} (score ${r.score}, Claude $${r.costUsd.toFixed(3)})${r.status === 'must-remove' ? '  -> remove the element, then record p2 again with status "fixed"' : ''}`);
    } else throw new Error('usage: trace.mjs record|score|dispute --round <id> ...');
  } catch (e) { console.error(e.message); process.exit(1); }
}
