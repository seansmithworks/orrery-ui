// Scorecard PNG for one round: headline numbers, the match confusion grid (thumbnails on both axes, cell shade = share of
// counted runs making that pairing, own pair outlined) and the craft table. Styled with the Orrery token CSS.
import fs from 'node:fs';
import path from 'node:path';
import { REPO, isAnchor } from './common.mjs';
import { startImages } from './images.mjs';

const css = ['orrery.css', 'orrery.system.css'].map((f) => fs.readFileSync(path.join(REPO, 'tokens/generated/css', f), 'utf8')).join('\n');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const P = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const label = (b) => (isAnchor(b) ? b.replace('anchor-', '') + ' (anchor)' : b);

export async function renderScorecard(roundDir, res, file, outPath) {
  const thumbs = {};
  const img = await startImages();
  try {
    for (const b of res.confusion.order) for (const k of ['product', 'settings']) {
      const t = path.join(path.dirname(file(b, k)), '..', 'thumbs', `${b}-${k}.png`);
      if (!fs.existsSync(t)) await img.transform(file(b, k), t, { maxEdge: 200 });
      thumbs[`${b}-${k}`] = `data:image/png;base64,${fs.readFileSync(t).toString('base64')}`;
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
      <td><img class="ct" src="${thumbs[`${s}-with-product`]}"></td><td><img class="ct" src="${thumbs[`${s}-without-product`]}"></td>
      ${judges.map(([, j]) => `<td class="num">${P(j.craft.bySpace[s].pct)} <span class="muted">${j.craft.bySpace[s].wins}/${j.craft.bySpace[s].n}</span></td>`).join('')}
      <td class="num ${verdict(res.pooled.craft.bySpace[s], res.bar.craftFloor)}">${P(res.pooled.craft.bySpace[s])}</td></tr>`).join('');

    const judgeRows = judges.map(([name, j]) => `<tr><th>${name}</th><td class="muted">${esc(j.model)}</td>
      <td class="num">${P(j.match.with.pct)}</td><td class="num">${P(j.match.without.pct)}</td>
      <td class="num ${j.void ? 'neg' : 'pos'}">${P(j.anchor.pct)} ${j.void ? 'void' : ''}</td>
      <td class="num">${P(j.craft.overall.pct)}</td><td class="num">${P(j.stability.match)} / ${P(j.stability.craft)}</td>
      <td class="num">${j.matchRuns}+${j.craftRuns}${j.failed.length ? ` <span class="neg">${j.failed.length} failed</span>` : ''}</td></tr>`).join('');

    const pl = res.pooled;
    const notes = [
      `Pool: ${res.pool.brands} brands (${res.pool.lineup} lineup + anchors ${res.pool.anchors.map((a) => a.replace('anchor-', '')).join(', ') || 'none'}). Missing anchors: ${res.pool.absentAnchors.map((a) => a.replace('anchor-', '')).join(', ') || 'none'}.`,
      `Chance: ${P(res.chance.uniform)} uniform; ${P(res.chance.formatAware)} if a judge pairs phone with phone and desktop with desktop.`,
      `Right space, either arm: with ${P(pl.sameSpace.with)}, without ${P(pl.sameSpace.without)}. Shared product chrome on Settings screens (sidebars, tab bars, headers) gives the space away; the arm is the real test.`,
      pl.allVoid ? 'Every judge failed the anchor bar: pooled numbers include void judges and do not count.' : `Pooled over ${pl.judges.join(', ')}; void judges are left out.`,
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
      .grid th.row{display:flex;align-items:center;gap:8px;height:56px;padding:0 8px 0 0} .grid th.row img{width:72px;height:48px;object-fit:cover;object-position:top left;border:1px solid var(--line)}
      .grid th div{max-width:110px;line-height:1.2}
      .craft td,.craft th{border-bottom:1px solid var(--line)} .ct{width:120px;height:75px;object-fit:cover;object-position:top left;border:1px solid var(--line)}
      .notes{max-width:1100px;color:var(--text-muted);padding-left:18px} .notes li{margin:3px 0}
    </style></head><body>
      <h1>Logo-off judging, round ${esc(res.round)}</h1>
      <div class="muted">Names and logos blanked. Match: pair each product screen with its Settings screen. Craft: with-Orrery vs without, same screen. Bar: with ≥ ${P(res.bar.match)} and ${Math.round(res.bar.matchLift * 100)} points over without; craft ≥ ${P(res.bar.craft)}, no space under ${P(res.bar.craftFloor)}.</div>
      <div class="heads">
        <div class="stat"><b class="${verdict(pl.match.with, res.bar.match)}">${P(pl.match.with)}</b><span>match, with Orrery</span></div>
        <div class="stat"><b>${P(pl.match.without)}</b><span>match, without</span></div>
        <div class="stat"><b class="${verdict(pl.match.lift, res.bar.matchLift)}">${pl.match.lift == null ? '–' : `${pl.match.lift >= 0 ? '+' : ''}${Math.round(pl.match.lift * 100)}`}</b><span>lift, points</span></div>
        <div class="stat"><b class="${verdict(pl.anchor, res.anchorBar)}">${P(pl.anchor)}</b><span>anchor pairs right</span></div>
        <div class="stat"><b class="${verdict(pl.craft.overall, res.bar.craft)}">${P(pl.craft.overall)}</b><span>craft, with wins</span></div>
        <div class="stat"><b class="${pl.pass.all ? 'pos' : 'neg'}">${pl.pass.all ? 'Pass' : 'Not yet'}</b><span>v1 bar</span></div>
      </div>
      <h2>Judges</h2>
      <table class="judges"><thead><tr><th>judge</th><th>model</th><th>match with</th><th>match without</th><th>anchors</th><th>craft</th><th>stable match / craft</th><th>runs</th></tr></thead>${judgeRows}</table>
      <h2>Match confusion <span class="muted">(rows: product screen; columns: Settings screen; ${runs} counted runs; outlined = own pair)</span></h2>
      ${grid}
      <h2>Craft <span class="muted">(share of comparisons the with-Orrery screen won)</span></h2>
      <table class="craft"><tr><th></th><th class="muted">with</th><th class="muted">without</th>${judges.map(([n]) => `<th class="muted">${n}</th>`).join('')}<th class="muted">pooled</th></tr>${craftRows}</table>
      <h2>Notes</h2><ul class="notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    </body></html>`;
    await img.renderHtml(html, outPath, { width: 1400, scale: 2 });
  } finally {
    await img.close();
  }
}
