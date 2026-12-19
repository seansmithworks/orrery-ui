#!/usr/bin/env node
// npm run eval:logo-off -- --round <id> [--judges claude,gpt] [--runs 3] [--max-usd 5] [--estimate]
// Masks every screen, then asks each judge, RUNS times with a different seeded order each run, to (1) pair every product
// screen with its Settings screen, (2) pick the better-made of each space's with/without product screens and (3) for every
// lineup brand with a signature.json (eval/fixtures/logo-off/signatures.json), say per move whether it shows on each screen. Every reply
// lands in eval/results/logo-off/<round>/raw/<judge>/<task>.json (resumable: done tasks are skipped). Scores and the
// scorecard follow (score.mjs, scorecard.mjs). Test-only overrides: --screens, --anchors, --out, --work, --spaces, --signatures.
import fs from 'node:fs';
import path from 'node:path';
import { ANCHOR_DIR, CROPS, MASKS, OUT, REPO, RESULTS, RUNS, SCREENS, SIGNATURES, SPACES, TILE, WORK, pool, readJson, screenFile, writeJson } from './common.mjs';
import { craftTask, matchTask, signatureTask } from './tasks.mjs';
import { signatureProblems } from '../../tokens/lib/signature.mjs';
import { JUDGE_PINS, ask, defaultJudges } from './judges.mjs';
import { startImages } from './images.mjs';
import { scoreRound } from './score.mjs';
import { renderScorecard } from './scorecard.mjs';

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? dflt : process.argv[i + 1]; };

/**
 * The signature moves per lineup brand: `map` is a JSON file of lineup brand -> signature.json path (relative to the repo, or
 * absolute). A missing map means no signature task. Each signature.json must pass the build's own check (tokens/lib/signature.mjs).
 */
export function readSignatures(map, lineup) {
  if (!map || !fs.existsSync(map)) return {};
  const entries = Object.entries(readJson(map));
  const unknown = entries.filter(([b]) => !lineup.includes(b)).map(([b]) => b);
  if (unknown.length) throw new Error(`${map} names brands not in the lineup: ${unknown.join(', ')}`);
  return Object.fromEntries(entries.map(([brand, rel]) => {
    const f = path.resolve(REPO, rel);
    const doc = readJson(f), bad = signatureProblems(doc, brand);
    if (bad.length) throw new Error(`${f}:\n  ${bad.join('\n  ')}`);
    return [brand, doc.moves];
  }));
}

export async function runRound({ round, judges = defaultJudges(), runs = RUNS, maxUsd = 5, estimateOnly = false, screens = SCREENS, anchors = ANCHOR_DIR, out = OUT, work = WORK, spaces = SPACES, masks = MASKS, crops = CROPS, signatures = SIGNATURES, trace = path.join(RESULTS, 'trace'), scorecardPath }) {
  const P = pool({ screens, anchors, spaces });
  if (P.missing.length) throw new Error(`lineup screens missing:\n  ${P.missing.join('\n  ')}`);
  const sigMoves = readSignatures(signatures, P.lineup);
  const roundDir = path.join(out, round);
  const maskedDir = path.join(work, round, 'masked');
  const tileDir = path.join(work, round, 'tiles');
  const maskMap = readJson(masks), cropMap = readJson(crops);

  // 1. Masked full screens (craft, and the secondary "chrome" match) and masked content tiles (the headline match).
  // These are the only images any judge sees. Every screen needs a crop.
  const img = await startImages();
  try {
    for (const brand of P.brands) for (const kind of ['product', 'settings']) {
      const src = screenFile(brand, kind, { screens, anchors });
      const key = path.basename(src), rects = maskMap[key] ?? [];
      if (!cropMap[key]) throw new Error(`no crop for ${key} in ${crops}`);
      const full = path.join(maskedDir, `${brand}-${kind}.png`), tile = path.join(tileDir, `${brand}-${kind}.png`);
      await img.transform(src, full, { rects }); // always regenerated, so an edited masks.json or crops.json takes effect
      await img.transform(src, tile, { rects, crop: cropMap[key], tile: TILE });
    }
  } finally {
    await img.close();
  }
  const file = (brand, kind) => path.join(maskedDir, `${brand}-${kind}.png`);
  const tileFile = (brand, kind) => path.join(tileDir, `${brand}-${kind}.png`);

  // 2. Tasks: per run, the crop match and the full-screen (chrome) match over the whole pool, one craft per space, and one
  // signature check per brand with a signature.json (on the masked full screens), all seeded by round + run.
  const tasks = [];
  for (let r = 1; r <= runs; r++) {
    tasks.push({ id: `match-r${r}`, run: r, ...matchTask(P.brands, `${round}:${r}`, tileFile, 'crop') });
    tasks.push({ id: `chrome-r${r}`, run: r, ...matchTask(P.brands, `${round}:${r}`, file, 'chrome') });
    for (const s of spaces) tasks.push({ id: `craft-${s}-r${r}`, run: r, ...craftTask(s, `${round}:${r}`, file) });
    for (const [b, moves] of Object.entries(sigMoves)) tasks.push({ id: `signature-${b}-r${r}`, run: r, ...signatureTask(b, moves, `${round}:${r}`, file) });
  }

  // Cost estimate (Claude only; codex runs on the ChatGPT plan login). Image tokens ~ w*h/750 at the judge size.
  const imgTokens = (p) => { const b = fs.readFileSync(p); return Math.ceil((b.readUInt32BE(16) * b.readUInt32BE(20)) / 750); };
  const inTok = tasks.reduce((n, t) => n + t.images.reduce((m, i) => m + imgTokens(i.path), 0) + 600, 0);
  const estimate = { claudeCalls: judges.includes('claude') ? tasks.length : 0, claudeInputTokens: judges.includes('claude') ? inTok : 0 };
  estimate.claudeUsd = +((estimate.claudeInputTokens * 6.25) / 1e6 + estimate.claudeCalls * 0.01).toFixed(2); // cache-write rate, plus output
  console.log(`round ${round}: ${P.brands.length} brands (${P.anchors.length} anchors; absent: ${P.absentAnchors.join(', ') || 'none'}), ${tasks.length} tasks x ${judges.join(', ')}`);
  console.log(`estimate: ${estimate.claudeCalls} Claude calls, ~${estimate.claudeInputTokens} input tokens, ~$${estimate.claudeUsd} (retries not included)`);
  if (estimateOnly) return { estimate };
  if (estimate.claudeUsd > maxUsd) throw new Error(`estimate $${estimate.claudeUsd} is over --max-usd ${maxUsd}; not running`);

  // Portrait (phone) vs landscape (desktop) per brand: on full screens a judge can pair by format alone, so the scorer
  // reports that chance for the chrome match. Crop tiles are all square.
  const formats = Object.fromEntries(P.brands.map((b) => { const h = fs.readFileSync(file(b, 'product')); return [b, h.readUInt32BE(20) > h.readUInt32BE(16) ? 'portrait' : 'landscape']; }));
  writeJson(path.join(roundDir, 'round.json'), { round, judges, runs, brands: P.brands, lineup: P.lineup, anchors: P.anchors, absentAnchors: P.absentAnchors, spaces, formats, estimate, pins: JUDGE_PINS(), masks: path.relative(out, masks), signatures: Object.keys(sigMoves) });

  // 3. Judge. Judges in parallel, each judge's tasks in order. A judge stops on a hard Claude spend cap.
  let spent = 0;
  await Promise.all(judges.map(async (judge) => {
    for (const t of tasks) {
      const rec = path.join(roundDir, 'raw', judge, `${t.id}.json`);
      if (fs.existsSync(rec)) { spent += readJson(rec).costUsd ?? 0; continue; }
      if (spent > maxUsd) { console.log(`${judge}: spend cap reached, skipping ${t.id}`); continue; }
      const t0 = Date.now();
      const r = await ask(judge, t);
      const costUsd = r.attempts.reduce((n, a) => n + (a.costUsd ?? 0), 0);
      spent += costUsd;
      writeJson(rec, {
        judge, task: t.id, kind: t.kind, variant: t.variant, run: t.run, space: t.space, brand: t.brand, moves: t.moves, seed: t.seed, ms: Date.now() - t0, costUsd, ok: r.ok,
        labels: Object.fromEntries(t.images.map((i) => [i.label, i.brand])), judgeFiles: t.images.map((i) => `${i.label}.png`), truth: t.truth, answer: r.answer, attempts: r.attempts, prompt: t.prompt,
      });
      console.log(`${judge.padEnd(7)} ${t.id.padEnd(18)} ${r.ok ? 'ok' : 'FAILED'}${r.attempts.length > 1 ? ' (retried)' : ''}  ${((Date.now() - t0) / 1000).toFixed(0)}s  $${costUsd.toFixed(3)}`);
    }
  }));

  // 4. Score and draw.
  const results = scoreRound(roundDir);
  const impact = path.join(trace, round, 'gate-impact.json'); // written by `eval:trace score`; absent until the builders have traced
  if (fs.existsSync(impact)) results.gateImpact = readJson(impact).brands;
  writeJson(path.join(roundDir, 'results.json'), results);
  await renderScorecard(roundDir, results, tileFile, file, scorecardPath ?? path.join(roundDir, 'scorecard.png'));
  return { estimate, results };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const round = arg('round');
  if (!round) { console.error('usage: npm run eval:logo-off -- --round <id> [--judges claude,gpt] [--estimate]'); process.exit(2); }
  const opts = {
    round, runs: Number(arg('runs', RUNS)), maxUsd: Number(arg('max-usd', 5)), estimateOnly: process.argv.includes('--estimate'),
    judges: arg('judges')?.split(','), crops: arg('crops'), signatures: arg('signatures'), screens: arg('screens'), anchors: arg('anchors'), out: arg('out'), work: arg('work'), spaces: arg('spaces')?.split(','), scorecardPath: arg('scorecard'),
  };
  for (const k of Object.keys(opts)) if (opts[k] === undefined) delete opts[k];
  try { await runRound(opts); } catch (e) { console.error(e.message); process.exit(1); }
}
