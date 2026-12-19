// Logo-off judging: shared paths, the screen pool and a seeded shuffle.
// A "brand" here is one screen pair: a product screen and a Settings screen. Lineup brands are <space>-<arm>
// (code-with, code-without, ...); anchors are real products (anchor-linear, ...) used only to calibrate judges.
import fs from 'node:fs';
import path from 'node:path';
import { EVAL, REPO, RESULTS } from '../lib/common.mjs';

export { EVAL, REPO, RESULTS };
export const FIXTURES = path.join(EVAL, 'fixtures/logo-off');
export const SCREENS = path.join(FIXTURES, 'screens'); // committed lineup screens, unmasked, long edge MAX_EDGE
export const MASKS = path.join(FIXTURES, 'masks.json'); // per-image mask rectangles, as fractions of width/height
export const CROPS = path.join(FIXTURES, 'crops.json'); // per-image content crop for the match test, as fractions
export const SIGNATURES = path.join(FIXTURES, 'signatures.json'); // optional: lineup brand -> its brand's signature.json (repo-relative), for the signature task
export const OUT = path.join(RESULTS, 'logo-off'); // committed: one folder per round (raw replies, results.json)
export const WORK = path.join(RESULTS, '.work-logo-off'); // gitignored: anchors and masked judge images
export const ANCHOR_DIR = path.join(WORK, 'anchors'); // real-product screenshots, never committed
export const SPACES = ['code', 'chat', 'health', 'invest'];
export const ARMS = ['with', 'without'];
export const ANCHORS = ['linear', 'stripe', 'vercel', 'notion']; // Arc and Revolut replaced: unreachable (see README)
export const RUNS = 3;
export const MAX_EDGE = 1280;
export const TILE = 400; // match tiles: every content crop (about 390 CSS px square, so type sits at one scale) is fitted into this square
export const ANCHOR_BAR = 0.9; // a judge round with anchor accuracy under this is void
export const PASS = { match: 0.85, matchLift: 0.2, craft: 0.5, craftFloor: 0.35 };

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const writeJson = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n'); };

/** Source file for one screen of one brand, wherever it lives (lineup fixtures or the local anchor folder). */
export function screenFile(brand, kind, { screens = SCREENS, anchors = ANCHOR_DIR } = {}) {
  if (brand.startsWith('anchor-')) return path.join(anchors, `${brand}-${kind}.png`);
  return path.join(screens, kind === 'product' ? `${brand}.png` : `${brand}-settings.png`);
}

/** The match pool: every lineup brand plus every anchor whose two screens exist. Lineup brands are required. */
export function pool(opts = {}) {
  const spaces = opts.spaces ?? SPACES;
  const lineup = spaces.flatMap((s) => ARMS.map((a) => `${s}-${a}`));
  const missing = lineup.flatMap((b) => ['product', 'settings'].map((k) => screenFile(b, k, opts)).filter((f) => !fs.existsSync(f)));
  const anchors = (opts.anchorNames ?? ANCHORS).map((a) => `anchor-${a}`);
  const present = anchors.filter((b) => ['product', 'settings'].every((k) => fs.existsSync(screenFile(b, k, opts))));
  return { lineup, anchors: present, absentAnchors: anchors.filter((a) => !present.includes(a)), missing, brands: [...lineup, ...present] };
}

export const isAnchor = (brand) => brand.startsWith('anchor-');
export const armOf = (brand) => (isAnchor(brand) ? 'anchor' : brand.split('-')[1]);
export const spaceOf = (brand) => (isAnchor(brand) ? brand : brand.split('-')[0]);

// Seeded shuffle (mulberry32 over a string hash), so every run's order is reproducible from round + run.
function hash(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
export function rng(seed) {
  let a = hash(String(seed));
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(list, seed) {
  const r = rng(seed), out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
