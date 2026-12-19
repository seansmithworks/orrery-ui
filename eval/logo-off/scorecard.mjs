// Scorecard PNG for one round: headline numbers (crop match, with the full-screen chrome match beside it), the crop-match
// confusion grid (tile thumbnails on both axes, cell shade = share of counted runs making that pairing, own pair outlined)
// and the craft table (full screens), then the signature table when the round checked any signature.json. Styled with the
// Orrery token CSS.
import fs from 'node:fs';
import path from 'node:path';
import { REPO, isAnchor } from './common.mjs';
import { startImages } from './images.mjs';

const css = ['orrery.css', 'orrery.system.css'].map((f) => fs.readFileSync(path.join(REPO, 'tokens/generated/css', f), 'utf8')).join('\n');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const P = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const label = (b) => (isAnchor(b) ? b.replace('anchor-', '') + ' (anchor)' : b);

export async function renderScorecard(roundDir, res, tileFile, file, outPath) {
  const thumbs = {};
  const img = await startImages();
  try {
    const thumbDir = path.join(path.dirname(file('x', 'product')), '..', 'thumbs');
    for (const b of res.confusion.order) for (const k of ['product', 'settings']) {
      const tile = path.join(thumbDir, `tile-${b}-${k}.png`), full = path.join(thumbDir, `full-${b}-${k}.png`);
      await img.transform(tileFile(b, k), tile, { maxEdge: 160 });
      thumbs[`${b}-${k}`] = `data:image/png;base64,${fs.readFileSync(tile).toString('base64')}`;
      if (k === 'product' && !isAnchor(b)) { await img.transform(file(b, k), full, { maxEdge: 240 }); thumbs[`full-${b}`] = `data:image/png;base64,${fs.readFileSync(full).toString('base64')}`; }
    }

    const { order, counts, runs } = res.confusion;
    const shade = (v) => (v === 0 ? 'transparent' : `color-mix(in srgb, var(--text) ${Math.round(8 + v * 72)}%, transparent)`);
    const grid = `<table class="grid"><tr><th></th>${order.map((b) => `<th class="col"><img src="${thumbs[`${b}-settings`]}"><div>${esc(label(b))}</div></th>`).join('')}</tr>
      ${order.map((p, i) => `<tr><th class="row"><img src="${thumbs[`${p}-product`]}"><div>${esc(label(p))}</div></th>${order.map((s, j) => {
        const v = runs ? counts[i][j] / runs : 0;
        return `<td class="${i === j ? 'own' : ''}" style="background:${shade(v)};color:${v > 0.45 ? 'var(--page)' : 'var(--text)'}">${v ? P(v) : ''}</td>`;
      }).join('')}</tr>`).join('')}</table>`;

    const judges = Object.entries(res.judges);
    const verdict = (v, bar) => (v == null ? '' : v >= bar ? 'pos' : 'neg');
    const craftRows = Object.keys(res.pooled.craft.bySpace).map((s) => `<tr><th class="sp">${s}</th>
      <td><img class="ct" src="${thumbs[`full-${s}-with`]}"></td><td><img class="ct" src="${thumbs[`full-${s}-without`]}"></td>
      ${judges.map(([, j]) => `<td class="num">${P(j.craft.bySpace[s].pct)} <span class="muted">${j.craft.bySpace[s].wins}/${j.craft.bySpace[s].n}</span></td>`).join('')}
      <td class="num ${verdict(res.pooled.craft.bySpace[s], res.bar.craftFloor)}">${P(res.pooled.craft.bySpace[s])}</td></tr>`).join('');

    const judgeRows = judges.map(([name, j]) => `<tr><th>${name}</th><td class="muted">${esc(j.model)}</td>
      <td class="num">${P(j.match.with.pct)}</td><td class="num">${P(j.match.without.pct)}</td>
      <td class="num ${j.void ? 'neg' : 'pos'}">${P(j.anchor.pct)} ${j.void ? 'void' : ''}</td>
      <td class="num muted">${P(j.chrome.with.pct)} / ${P(j.chrome.without.pct)}</td>
      <td class="num">${P(j.craft.overall.pct)}</td><td class="num">${P(j.stability.match)} / ${P(j.stability.craft)}</td>
      <td class="num">${j.matchRuns}+${j.craftRuns}${j.failed.length ? ` <span class="neg">${j.failed.length} failed</span>` : ''}</td></tr>`).join('');

    const pl = res.pooled;
    const sig = pl.signature ?? { runs: 0, byBrand: {} };
    const sigRows = Object.entries(sig.byBrand).flatMap(([b, s]) => s.moves.map((m, i) => `<tr>${i === 0 ? `<th class="sp" rowspan="${s.moves.length}">${esc(label(b))}<div class="muted">${P(s.both.pct)} on both</div></th>` : ''}
      <td>${esc(m.name)}</td><td class="muted">${esc(m.where)}</td><td class="num">${P(m.product)}</td><td class="num">${P(m.settings)}</td><td class="num">${P(m.both)}</td></tr>`)).join('');
    const sigSection = sig.runs ? `<h2>Signature <span class="muted">(share of runs each move was seen; pooled judges)</span></h2>
      <table class="craft"><tr><th></th><th class="muted">move</th><th class="muted">claimed for</th><th class="muted">product</th><th class="muted">Settings</th><th class="muted">both</th></tr>${sigRows}</table>` : '';
    const SG = { 1: ['+1', 'pos'], 0: ['0', 'muted'], '-1': ['\u22121', 'neg'] };
    const gi = res.gateImpact ?? {};
    const giCell = (d) => (d == null ? '<td class="num muted">n/a</td>' : `<td class="num ${SG[d][1]}">${SG[d][0]}</td>`);
    const gateSection = Object.keys(gi).length ? `<h2>Gate impact <span class="muted">(blind pairwise craft, each gate against the one before: +1 better, 0 tie, \u22121 worse)</span></h2>
      <table class="craft"><tr><th></th><th class="muted">P1 lint</th><th class="muted">P2 critic</th><th class="muted">final</th><th class="muted">Claude cost</th></tr>${Object.entries(gi).map(([b, g]) => `<tr><th class="sp">${esc(label(b))}</th>${giCell(g.gates.p1)}${giCell(g.gates.p2)}${giCell(g.gates.final)}<td class="num muted">$${g.costUsd.toFixed(2)} / $${g.capUsd.toFixed(2)}${g.skipped ? ` (${g.skipped} skipped)` : ''}</td></tr>`).join('')}</table>` : '';
    const notes = [
      `Pool: ${res.pool.brands} brands (${res.pool.lineup} lineup + anchors ${res.pool.anchors.map((a) => a.replace('anchor-', '')).join(', ') || 'none'}). Missing anchors: ${res.pool.absentAnchors.map((a) => a.replace('anchor-', '')).join(', ') || 'none'}.`,
      `Crop match: content tiles only (no nav, sidebars, headers, avatars), all one square size at one type scale. Chance ${P(res.chance.crop)}.`,
      `Chrome match (full screens, secondary): with ${P(pl.chrome.with)}, without ${P(pl.chrome.without)}, anchors ${P(pl.chrome.anchor)}. Shared product chrome and phone vs desktop format give pairs away there (format alone: ${P(res.chance.chromeFormatAware)} chance).`,
      `Crop match, right space either arm: with ${P(pl.sameSpace.with)}, without ${P(pl.sameSpace.without)}.`,
      pl.allVoid ? 'Every judge failed the anchor bar: pooled numbers include void judges and do not count.' : `Pooled over ${pl.judges.join(', ')}; void judges are left out.`,
      ...(sig.runs ? [`Signature: a judge saw each brand's signature.json moves and its two screens, and said per move whether it is visibly present on each. Moves on both screens: ${P(sig.overall.both.pct)}; on every screen each move claims: ${P(sig.overall.asClaimed.pct)}.`] : []),
      ...res.crossJudge.map((c) => `Judges ${c.judges.join(' vs ')} agree on ${P(c.match)} of modal pairings and ${P(c.craft)} of modal craft picks.`),
    ];

    const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}
      body{margin:0;padding:40px;background:var(--page);color:var(--text);font:14px/1.4 var(--font-sans);width:fit-content;min-width:1200px}
      h1{font-size:22px;margin:0 0 4px} h2{font-size:15px;margin:32px 0 10px} .muted{color:var(--text-muted)}
      .heads{display:flex;gap:40px;margin:20px 0 8px} .stat b{display:block;font-size:30px;font-variant-numeric:tabular-nums} .stat span{color:var(--text-muted)}
      .pos{color:var(--positive)} .neg{color:var(--negative)}
      table{border-collapse:collapse} th,td{padding:6px 10px;text-align:left;font-weight:normal} .num{text-align:right;font-variant-numeric:tabular-nums}
      .judges th,.judges td{border-bottom:1px solid var(--line)} .judges thead th{color:var(--text-muted);font-size:12px}
      .grid td{width:64px;height:56px;text-align:center;font-size:12px;border:1px solid var(--line);font-variant-numeric:tabular-nums}
      .grid td.own{outline:2px solid var(--text);outline-offset:-2px}
      .grid th{font-size:11px;color:var(--text-muted);vertical-align:bottom;padding:4px}
      .grid th.col{width:64px;text-align:center} .grid th.col img{width:60px;height:60px;object-fit:cover;object-position:top left;border:1px solid var(--line)}
      .grid th.row{display:flex;align-items:center;gap:8px;height:56px;padding:0 8px 0 0} .grid th.row img{width:48px;height:48px;object-fit:cover;object-position:top left;border:1px solid var(--line)}
      .grid th div{max-width:110px;line-height:1.2}
      .craft td,.craft th{border-bottom:1px solid var(--line)} .ct{width:120px;height:75px;object-fit:cover;object-position:top left;border:1px solid var(--line)}
      .notes{max-width:1100px;color:var(--text-muted);padding-left:18px} .notes li{margin:3px 0}
    </style></head><body>
      <h1>Logo-off judging, round ${esc(res.round)}</h1>
      <div class="muted">Names and logos blanked. Match: pair each product screen with its Settings screen. Craft: with-Orrery vs without, same screen. Bar: with ≥ ${P(res.bar.match)} and ${Math.round(res.bar.matchLift * 100)} points over without; craft ≥ ${P(res.bar.craft)}, no space under ${P(res.bar.craftFloor)}.</div>
      <div class="heads">
        <div class="stat"><b class="${verdict(pl.match.with, res.bar.match)}">${P(pl.match.with)}</b><span>crop match, with Orrery</span></div>
        <div class="stat"><b>${P(pl.match.without)}</b><span>crop match, without</span></div>
        <div class="stat"><b class="${verdict(pl.match.lift, res.bar.matchLift)}">${pl.match.lift == null ? '–' : `${pl.match.lift >= 0 ? '+' : ''}${Math.round(pl.match.lift * 100)}`}</b><span>lift, points</span></div>
        <div class="stat"><b class="${verdict(pl.anchor, res.anchorBar)}">${P(pl.anchor)}</b><span>anchor pairs right</span></div>
        <div class="stat"><b class="${verdict(pl.craft.overall, res.bar.craft)}">${P(pl.craft.overall)}</b><span>craft, with wins</span></div>
        ${sig.runs ? `<div class="stat"><b>${P(sig.overall.both.pct)}</b><span>signature on both screens</span></div>` : ''}
        <div class="stat"><b class="${pl.pass.all ? 'pos' : 'neg'}">${pl.pass.all ? 'Pass' : 'Not yet'}</b><span>v1 bar</span></div>
      </div>
      <h2>Judges</h2>
      <table class="judges"><thead><tr><th>judge</th><th>model</th><th>match with</th><th>match without</th><th>anchors</th><th>chrome with / without</th><th>craft</th><th>stable match / craft</th><th>runs</th></tr></thead>${judgeRows}</table>
      <h2>Crop match confusion <span class="muted">(rows: product tile; columns: Settings tile; ${runs} counted runs; outlined = own pair)</span></h2>
      ${grid}
      <h2>Craft <span class="muted">(share of comparisons the with-Orrery screen won)</span></h2>
      <table class="craft"><tr><th></th><th class="muted">with</th><th class="muted">without</th>${judges.map(([n]) => `<th class="muted">${n}</th>`).join('')}<th class="muted">pooled</th></tr>${craftRows}</table>
      ${sigSection}
      ${gateSection}
      <h2>Notes</h2><ul class="notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    </body></html>`;
    await img.renderHtml(html, outPath, { width: 1400, scale: 2 });
  } finally {
    await img.close();
  }
}
