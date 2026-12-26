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
  page: 'the page', text: 'your text color', accent: 'your accent', 'accent-line': 'your line color', 'on-accent': 'your words-on-accent color',
  'text-muted': 'your quiet text color', 'field-border': 'the field border', selected: 'the selected fill', 'on-selected': 'the mark on a selected fill',
};
const name = (role) => NAMES[role] ?? `color.${role}`;
const noun = (role) => ({ text: 'text color', accent: 'accent color', 'accent-line': 'line color', 'on-accent': 'words-on-accent color', 'text-muted': 'quiet text color' })[role] ?? `color.${role}`;
const NEEDS = { 4.5: 'words need 4.5:1', 3: 'a button, border or focus ring needs 3:1' };
const short = (r) => (Math.floor(r * 100) / 100).toFixed(2);

/**
 * Words contrast failures. The verdict is not made here: `failed` is what the repo's check refused, as [{ role, surface,
 * need }] in role names without "color."; `pairs` is everything that has to hold; `colors` is role -> "#rrggbb"; and
 * `points(role)` is the role whose color it takes (itself when it has its own). Returns one paragraph for each color
 * to change, naming the nearest color that passes everywhere it is used, or saying that none can. `prefer(role, hex)`
 * is what a suggestion should also do when it can; `fix(role, hex)` words how to take it; `mode` opens each line.
 */
export function explain({ failed, pairs, colors, points = (role) => role, prefer = () => true, mode, fix }) {
  /** A role that only points at another is named as that other when the other fails on its own account. */
  const owner = (role) => {
    const to = points(role);
    const own = to !== role && failed.some((f) => (f.role === to || f.surface === to) && ![f.role, f.surface].some((x) => x !== to && points(x) === to));
    return own ? to : role;
  };
  const rows = failed.map((f) => {
    let [a, b] = [owner(f.role), owner(f.surface)];
    if (a === b) [a, b] = [f.role, f.surface];
    return { ...f, a, b };
  });
  /** Everything one color has to read against, and how strongly. Roles that point at it move with it. */
  const against = (role) => {
    const at = (name) => (name === role ? role : points(name));
    const found = new Map();
    for (const p of pairs) {
      const [a, b] = [at(p.role), at(p.surface)];
      if (a === b || (a !== role && b !== role)) continue;
      const other = a === role ? b : a;
      found.set(other, Math.max(p.need, found.get(other) ?? 0));
    }
    return [...found].filter(([other]) => colors[other]);
  };
  const passing = (role) => {
    const reads = (hex) => against(role).every(([other, need]) => ratio(hex, colors[other]) >= need);
    return nearest(colors[role], (hex) => reads(hex) && prefer(role, hex)) ?? nearest(colors[role], reads);
  };
  const said = new Set(), out = [];
  for (const row of rows) {
    // Change the ink on the page, but the fill under its words: an accent is judged before what is written on it. A role
    // that was pointed at the color it sits on is the one to change, whichever side it is.
    const pointed = (role) => points(role) !== role && [row.a, row.b].includes(points(role));
    const swap = pointed(row.b) || (!pointed(row.a) && (row.a.startsWith('on-') || row.a === 'page'));
    const [first, second] = swap ? [row.b, row.a] : [row.a, row.b];
    if (said.has(first)) continue;
    said.add(first);
    const lines = [...new Set(rows.filter((f) => f.a === first || f.b === first).map((f) => {
      const [ink, ground] = f.a === 'page' ? [f.b, f.a] : [f.a, f.b];
      return `${mode}: ${name(ink)} ${colors[ink]} on ${name(ground)} ${colors[ground]} is ${short(ratio(colors[ink], colors[ground]))}:1; ${NEEDS[f.need] ?? `it needs ${f.need}:1`}.`;
    }))];
    if (pointed(first)) lines.push(`  color.${first} points at color.${points(first)}, so the two are one color.`);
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
