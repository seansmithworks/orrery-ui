// Contrast failures in plain words, with the nearest color that passes. Used by the two places a person's own brand is
// read: tokens/lib/mine.mjs (their answers) and tokens/lib/brand-folder.mjs (the source they keep and edit).
import { contrastRatio, oklch } from './checks.mjs';

export const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const srgb = (hex) => ({ colorSpace: 'srgb', components: channels(hex).map((c) => +c.toFixed(4)), hex });
/** "#abc", "abc" or "#aabbcc" as "#aabbcc"; null for anything else. */
export function readHex(text) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(text).trim());
  return m && `#${(m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toLowerCase()}`;
}
export const ratio = (a, b) => contrastRatio(srgb(a), srgb(b));
export const lightness = (hex) => oklch(channels(hex))[0];

// OKLab to sRGB (Björn Ottosson). Chroma comes down until the color is one a screen can draw.
function linear(L, C, h) {
  const [a, b] = [C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export function hexOf(L, C, h) {
  let rgb = linear(L, C, h);
  for (let chroma = C; rgb.some((v) => v < -0.0005 || v > 1.0005) && chroma > 0.001; chroma *= 0.95) rgb = linear(L, chroma * 0.95, h);
  const byte = (v) => {
    const c = Math.min(1, Math.max(0, v));
    return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0');
  };
  return `#${rgb.map(byte).join('')}`;
}

/** The color nearest to `hex` in lightness, with its hue, that `ok` accepts. Null when no lightness does, black and white included. */
export function nearest(hex, ok) {
  if (ok(hex)) return hex;
  const [L, C, h] = oklch(channels(hex));
  for (let step = 1; step <= 1000; step++)
    for (const at of [L - step / 1000, L + step / 1000]) {
      if (at < 0 || at > 1) continue;
      const found = hexOf(at, C, h);
      if (ok(found)) return found;
    }
  return ['#000000', '#ffffff'].find(ok) ?? null;
}

const NAMES = {
  page: 'the page', text: 'your text color', accent: 'your accent', 'on-accent': 'your words-on-accent color',
  'text-muted': 'your quiet text color', 'field-border': 'the field border', selected: 'the selected fill', 'on-selected': 'the mark on a selected fill',
};
const name = (role) => NAMES[role] ?? `color.${role}`;
const noun = (role) => ({ text: 'text color', accent: 'accent color', 'on-accent': 'words-on-accent color', 'text-muted': 'quiet text color' })[role] ?? `color.${role}`;
const NEEDS = { 4.5: 'words need 4.5:1', 3: 'a button, border or focus ring needs 3:1' };
const short = (r) => (Math.floor(r * 100) / 100).toFixed(2);

/**
 * `pairs` is every [{ role, surface, need }] that must hold, in role names without "color."; `colors` is role -> "#rrggbb";
 * `root` says which role a role is (selected is the accent when it only points at it). Returns one paragraph for each
 * color that fails, naming the nearest color that passes everywhere it is used, or saying that none can. `fix(role, hex)`
 * words how to take that color; `mode` opens the line.
 */
export function explain({ pairs, colors, root = (role) => role, mode, fix }) {
  const all = pairs.filter((p) => colors[p.role] && colors[p.surface]).map((p) => ({ ...p, a: root(p.role), b: root(p.surface) })).filter((p) => p.a !== p.b);
  const failing = all.filter((p) => ratio(colors[p.a], colors[p.b]) < p.need);
  /** Everything one color has to read against, and how strongly. */
  const against = (role) => {
    const found = new Map();
    for (const p of all.filter((p) => p.a === role || p.b === role)) {
      const other = p.a === role ? p.b : p.a;
      found.set(other, Math.max(p.need, found.get(other) ?? 0));
    }
    return [...found];
  };
  const passing = (role) => nearest(colors[role], (hex) => against(role).every(([other, need]) => ratio(hex, colors[other]) >= need));
  const said = new Set(), out = [];
  for (const p of failing) {
    // Change the ink on the page, but the fill under its words: an accent is judged before what is written on it.
    const [first, second] = p.a.startsWith('on-') || p.a === 'page' ? [p.b, p.a] : [p.a, p.b];
    if (said.has(first)) continue;
    said.add(first);
    const lines = failing.filter((f) => f.a === first || f.b === first).map((f) => {
      const [ink, ground] = f.a === 'page' ? [f.b, f.a] : [f.a, f.b];
      return `${mode}: ${name(ink)} ${colors[ink]} on ${name(ground)} ${colors[ground]} is ${short(ratio(colors[ink], colors[ground]))}:1; ${NEEDS[f.need] ?? `it needs ${f.need}:1`}.`;
    });
    const better = passing(first);
    if (better) lines.push(`  Nearest ${noun(first)} that passes: ${better}${fix(first, better)}`);
    else {
      const needs = against(first).map(([other, need]) => `${need}:1 against ${name(other)} ${colors[other]}`);
      lines.push(`  No ${noun(first)} can be ${needs.length === 2 ? 'both ' : ''}${needs.slice(0, -1).join(', ')}${needs.length > 1 ? ' and ' : ''}${needs.at(-1)}.`);
      const other = passing(second);
      lines.push(other ? `  Change ${name(second)} instead. Nearest that passes: ${other}${fix(second, other)}` : `  No ${noun(second)} passes either, so change both.`);
    }
    out.push(lines.join('\n'));
  }
  return out;
}
