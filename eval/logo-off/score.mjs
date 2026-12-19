#!/usr/bin/env node
// npm run eval:logo-off:score -- <round>   Re-scores a round from its raw replies (run.mjs already does this at the end).
// Match: % of lineup product images paired with their own Settings image, per arm, per judge and pooled. The headline is
// the crop match (content tiles); the full-screen "chrome" match is kept as a secondary number. Anchors are scored apart:
// a judge whose crop-match anchor accuracy across its runs is under ANCHOR_BAR is void for the round and left out of the
// pooled numbers. Craft: % of with/without comparisons the with arm won. Stability: agreement across a judge's runs.
// Signature: per brand with a signature.json, the share of its moves (over runs) the judge saw on both the product and the
// Settings screen; `asClaimed` is the looser share seen on every screen the move's own `where` names.
import fs from 'node:fs';
import path from 'node:path';
import { ANCHOR_BAR, OUT, PASS, armOf, isAnchor, readJson, spaceOf, writeJson } from './common.mjs';

const pct = (a, b) => (b ? a / b : null);
/** Signature tallies over a set of signature records: per brand and overall, both-screens and as-claimed, and per move. */
function signatureTally(rs) {
  const by = {};
  for (const r of rs) {
    const b = (by[r.brand] ??= { both: { hit: 0, n: 0 }, asClaimed: { hit: 0, n: 0 }, moves: {} });
    for (const m of r.moves) {
      const a = r.answer.moves[m.id], both = a.product && a.settings;
      const claimed = (m.where !== 'settings' ? a.product : true) && (m.where !== 'product' ? a.settings : true);
      b.both.n++; b.asClaimed.n++; if (both) b.both.hit++; if (claimed) b.asClaimed.hit++;
      const mv = (b.moves[m.id] ??= { name: m.name, where: m.where, n: 0, product: 0, settings: 0, both: 0 });
      mv.n++; if (a.product) mv.product++; if (a.settings) mv.settings++; if (both) mv.both++;
    }
  }
  const fin = (t) => ({ ...t, pct: pct(t.hit, t.n) });
  const brands = Object.fromEntries(Object.entries(by).map(([b, t]) => [b, { both: fin(t.both), asClaimed: fin(t.asClaimed), moves: Object.values(t.moves).map((m) => ({ ...m, product: pct(m.product, m.n), settings: pct(m.settings, m.n), both: pct(m.both, m.n) })) }]));
  const total = (k) => fin(Object.values(by).reduce((a, t) => ({ hit: a.hit + t[k].hit, n: a.n + t[k].n }), { hit: 0, n: 0 }));
  return { runs: rs.length, overall: { both: total('both'), asClaimed: total('asClaimed') }, byBrand: brands };
}

const mode = (xs) => { const c = {}; for (const x of xs) c[x] = (c[x] ?? 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };

export function scoreRound(roundDir) {
  const round = readJson(path.join(roundDir, 'round.json'));
  const rawDir = path.join(roundDir, 'raw');
  const judges = fs.existsSync(rawDir) ? fs.readdirSync(rawDir).filter((j) => fs.statSync(path.join(rawDir, j)).isDirectory()).sort() : [];
  const recs = Object.fromEntries(judges.map((j) => [j, fs.readdirSync(path.join(rawDir, j)).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(rawDir, j, f)))]));

  // Every match run as brand -> brand picks.
  const picksOf = (r) => Object.fromEntries(Object.entries(r.answer.pairs).map(([p, s]) => [r.labels[p], r.labels[s]]));
  const per = {};
  for (const j of judges) {
    const matchesOf = (variant) => recs[j].filter((r) => r.kind === 'match' && (r.variant ?? 'crop') === variant && r.ok).sort((a, b) => a.run - b.run).map(picksOf);
    const matches = matchesOf('crop'), chrome = matchesOf('chrome');
    const crafts = recs[j].filter((r) => r.kind === 'craft' && r.ok);
    const signature = signatureTally(recs[j].filter((r) => r.kind === 'signature' && r.ok));
    const tally = (pred, ms = matches) => { let hit = 0, n = 0; for (const m of ms) for (const [p, s] of Object.entries(m)) if (pred(p)) { n++; if (p === s) hit++; } return { hit, n, pct: pct(hit, n) }; };
    const spaceTally = (arm, ms = matches) => { let hit = 0, n = 0; for (const m of ms) for (const [p, s] of Object.entries(m)) if (armOf(p) === arm) { n++; if (spaceOf(p) === spaceOf(s)) hit++; } return pct(hit, n); };
    const anchor = tally(isAnchor);
    const craftBy = {};
    for (const s of round.spaces) {
      const rs = crafts.filter((r) => r.space === s);
      const wins = rs.filter((r) => r.labels[r.answer.better].endsWith('-with')).length;
      craftBy[s] = { wins, n: rs.length, pct: pct(wins, rs.length), reasons: rs.map((r) => `${r.labels[r.answer.better].endsWith('-with') ? 'with' : 'without'}: ${r.answer.reason}`) };
    }
    const cw = Object.values(craftBy).reduce((n, c) => n + c.wins, 0), cn = Object.values(craftBy).reduce((n, c) => n + c.n, 0);
    const products = round.brands;
    const unanimous = (xs) => xs.length > 1 && xs.every((x) => x === xs[0]);
    per[j] = {
      model: [...new Set(recs[j].flatMap((r) => r.attempts.map((a) => a.model)).filter(Boolean))].join(', '),
      pinnedModel: [...new Set(recs[j].flatMap((r) => r.attempts.map((a) => a.pinnedModel)).filter(Boolean))].join(', ') || null,
      matchRuns: matches.length, chromeRuns: chrome.length, craftRuns: crafts.length,
      failed: recs[j].filter((r) => !r.ok).map((r) => r.task), retried: recs[j].filter((r) => r.attempts.length > 1).map((r) => r.task),
      anchor: { ...anchor, bar: ANCHOR_BAR }, void: !(anchor.n && anchor.pct >= ANCHOR_BAR),
      match: { with: tally((p) => armOf(p) === 'with'), without: tally((p) => armOf(p) === 'without') },
      sameSpace: { with: spaceTally('with'), without: spaceTally('without') },
      chrome: { with: tally((p) => armOf(p) === 'with', chrome), without: tally((p) => armOf(p) === 'without', chrome), anchor: tally(isAnchor, chrome), sameSpace: { with: spaceTally('with', chrome), without: spaceTally('without', chrome) } },
      craft: { overall: { wins: cw, n: cn, pct: pct(cw, cn) }, bySpace: craftBy },
      signature,
      stability: {
        match: pct(products.filter((p) => unanimous(matches.map((m) => m[p]))).length, products.length),
        craft: pct(round.spaces.filter((s) => unanimous(crafts.filter((r) => r.space === s).map((r) => r.labels[r.answer.better]))).length, round.spaces.length),
      },
      costUsd: recs[j].reduce((n, r) => n + (r.costUsd ?? 0), 0),
      tokens: recs[j].reduce((n, r) => n + r.attempts.reduce((m, a) => m + (a.tokens?.total ?? (a.tokens?.input_tokens ?? 0) + (a.tokens?.cache_creation_input_tokens ?? 0) + (a.tokens?.cache_read_input_tokens ?? 0) + (a.tokens?.output_tokens ?? 0)), 0), 0),
      modalPicks: Object.fromEntries(products.map((p) => [p, mode(matches.map((m) => m[p]))])),
      modalCraft: Object.fromEntries(round.spaces.map((s) => [s, mode(crafts.filter((r) => r.space === s).map((r) => (r.labels[r.answer.better].endsWith('-with') ? 'with' : 'without')))])),
    };
  }

  // Pooled over non-void judges (all judges, flagged, if every one is void).
  const counted = judges.filter((j) => !per[j].void);
  const pooledOver = counted.length ? counted : judges;
  const sum = (f) => pooledOver.reduce((n, j) => n + f(per[j]), 0);
  const mWith = pct(sum((p) => p.match.with.hit), sum((p) => p.match.with.n));
  const mWithout = pct(sum((p) => p.match.without.hit), sum((p) => p.match.without.n));
  const craftBy = Object.fromEntries(round.spaces.map((s) => [s, pct(sum((p) => p.craft.bySpace[s].wins), sum((p) => p.craft.bySpace[s].n))]));
  const craftAll = pct(sum((p) => p.craft.overall.wins), sum((p) => p.craft.overall.n));
  const pooled = {
    judges: pooledOver, allVoid: counted.length === 0 && judges.length > 0,
    anchor: pct(sum((p) => p.anchor.hit), sum((p) => p.anchor.n)),
    match: { with: mWith, without: mWithout, lift: mWith != null && mWithout != null ? mWith - mWithout : null },
    sameSpace: { with: pct(sum((p) => (p.sameSpace.with ?? 0) * p.match.with.n), sum((p) => p.match.with.n)), without: pct(sum((p) => (p.sameSpace.without ?? 0) * p.match.without.n), sum((p) => p.match.without.n)) },
    craft: { overall: craftAll, bySpace: craftBy },
    signature: signatureTally(pooledOver.flatMap((j) => recs[j].filter((r) => r.kind === 'signature' && r.ok))),
  };
  const cWith = pct(sum((p) => p.chrome.with.hit), sum((p) => p.chrome.with.n)), cWithout = pct(sum((p) => p.chrome.without.hit), sum((p) => p.chrome.without.n));
  pooled.chrome = { with: cWith, without: cWithout, lift: cWith != null && cWithout != null ? cWith - cWithout : null, anchor: pct(sum((p) => p.chrome.anchor.hit), sum((p) => p.chrome.anchor.n)) };
  pooled.pass = {
    match: mWith != null && mWith >= PASS.match, lift: pooled.match.lift != null && pooled.match.lift >= PASS.matchLift,
    craft: craftAll != null && craftAll >= PASS.craft, craftFloor: Object.values(craftBy).every((v) => v != null && v >= PASS.craftFloor),
  };
  pooled.pass.all = Object.values(pooled.pass).every(Boolean) && !pooled.allVoid;

  // Cross-judge agreement on modal answers.
  const pairsOfJudges = judges.flatMap((a, i) => judges.slice(i + 1).map((b) => [a, b]));
  const crossJudge = pairsOfJudges.map(([a, b]) => ({
    judges: [a, b],
    match: pct(round.brands.filter((p) => per[a].modalPicks[p] && per[a].modalPicks[p] === per[b].modalPicks[p]).length, round.brands.length),
    craft: pct(round.spaces.filter((s) => per[a].modalCraft[s] && per[a].modalCraft[s] === per[b].modalCraft[s]).length, round.spaces.length),
  }));

  // Confusion: rows product brand, columns Settings brand, cell = share of counted runs that made that pairing.
  const order = round.brands;
  const counts = order.map(() => order.map(() => 0));
  let runsCounted = 0;
  for (const j of pooledOver) for (const r of recs[j].filter((x) => x.kind === 'match' && (x.variant ?? 'crop') === 'crop' && x.ok)) {
    runsCounted++;
    for (const [p, s] of Object.entries(picksOf(r))) counts[order.indexOf(p)][order.indexOf(s)]++;
  }

  const n = order.length;
  const formats = round.formats ?? {};
  const formatChance = round.lineup.map((b) => 1 / Math.max(1, order.filter((x) => formats[x] && formats[x] === formats[b]).length || n));
  return {
    round: round.round, judges: per, pooled, crossJudge,
    confusion: { order, counts, runs: runsCounted },
    // Crop tiles are all one square size, so chance is uniform; on full screens format narrows it (chrome match only).
    chance: { crop: 1 / n, chromeFormatAware: formatChance.reduce((a, b) => a + b, 0) / formatChance.length },
    pool: { brands: n, lineup: round.lineup.length, anchors: round.anchors, absentAnchors: round.absentAnchors },
    bar: PASS, anchorBar: ANCHOR_BAR,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const round = process.argv[2];
  if (!round) { console.error('usage: npm run eval:logo-off:score -- <round>'); process.exit(2); }
  const dir = path.join(OUT, round);
  const res = scoreRound(dir);
  writeJson(path.join(dir, 'results.json'), res);
  const f = (x) => (x == null ? '  -' : `${Math.round(x * 100)}%`.padStart(4));
  for (const [j, p] of Object.entries(res.judges)) console.log(`${j.padEnd(7)} crop match with ${f(p.match.with.pct)} without ${f(p.match.without.pct)}  anchors ${f(p.anchor.pct)}${p.void ? ' VOID' : ''}  | chrome with ${f(p.chrome.with.pct)} without ${f(p.chrome.without.pct)} anchors ${f(p.chrome.anchor.pct)}  | craft ${f(p.craft.overall.pct)}`);
  for (const [b, s] of Object.entries(res.pooled.signature.byBrand)) console.log(`signature ${b}: moves on both screens ${f(s.both.pct)}, as claimed ${f(s.asClaimed.pct)} (${s.both.n} move checks)`);
  console.log(`pooled  crop match with ${f(res.pooled.match.with)} without ${f(res.pooled.match.without)}  | chrome with ${f(res.pooled.chrome.with)} without ${f(res.pooled.chrome.without)}  | craft ${f(res.pooled.craft.overall)}  pass ${res.pooled.pass.all}`);
}
