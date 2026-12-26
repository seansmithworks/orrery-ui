// Colored grounds: what every color role becomes on a solid block of the brand's accent (data-ground="accent" in kit/ground/ground.css).
// Nothing is picked by hand. deriveGround works each role out from the brand's accent, on-accent and status roles, and groundGate
// measures the result against checks/contrast.pairs.json `ground`, at rest and with the kit's own hover and press amounts laid over.
// The colors reach the page as custom properties on :root in <brand>.system.css: --ground-accent-<role> is the role on the block, and
// --ground-page-<role> keeps the role's own value, which a menu or dialog opened from the block goes back to.
import fs from 'node:fs';
import path from 'node:path';
import { REPO, TOKENS } from './source.mjs';
import { contrastRatio, oklch } from './checks.mjs';

const KIT = path.join(REPO, 'kit/kit.css'), TABLE = path.join(REPO, 'kit/table/table.css');
const PAIRS = path.join(TOKENS, 'checks/contrast.pairs.json');

// ---- Color. Everything is opaque sRGB, rounded to the 8 bits the CSS holds, so what is measured is what is written.
const BLACK = [0, 0, 0], WHITE = [1, 1, 1];
const round = (c) => c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255) / 255);
export const hexOf = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
/** CSS color-mix(in srgb, a, b t). */
export const mix = (a, b, t) => a.map((v, i) => v * (1 - t) + b[i] * t);
export const ratio = (fg, bg) => contrastRatio({ components: fg }, { components: bg });
const lightness = (c) => oklch(c)[0];
const encode = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const inGamut = (c) => c.every((v) => v >= -0.0005 && v <= 1.0005);
/** sRGB of an OKLCH color, its chroma taken in until it fits. */
export function fromOklch([l, c, h]) {
  const at = (chroma) => {
    const a = chroma * Math.cos((h * Math.PI) / 180), b = chroma * Math.sin((h * Math.PI) / 180);
    const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
    return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S].map((v) => (v < 0 ? 12.92 * v : encode(v)));
  };
  let chroma = c;
  while (chroma > 0 && !inGamut(at(chroma))) chroma = Math.max(0, chroma - 0.002);
  return round(at(chroma));
}

/** The kit's own state amounts, read from its CSS so the build measures what the kit draws. */
export function kitMixes(css = fs.readFileSync(KIT, 'utf8'), table = fs.readFileSync(TABLE, 'utf8')) {
  const of = (name) => {
    const m = new RegExp(`${name}:\\s*([\\d.]+)%`).exec(css);
    if (!m) throw new Error(`ground: kit/kit.css has no ${name}; the build measures hover and press with it`);
    return Number(m[1]) / 100;
  };
  const chosen = /min\(var\(--kit-chosen-fill\), ([\d.]+)\)/.exec(table);
  if (!chosen) throw new Error('ground: kit/table/table.css has no tint for a selected row; the build measures the words on it');
  return { rest: 0, hover: of('--orr-hover-mix'), press: of('--orr-press-mix'), 'table-hover': of('--orr-row-hover-mix'), chosen: Number(chosen[1]), firm: 1 - of('--orr-tone-share') };
}
export const groundPairs = () => {
  const { required, ground } = JSON.parse(fs.readFileSync(PAIRS, 'utf8'));
  return ground.pairs.map((p) => ({ ...p, needs: required[p.kind] }));
};

// The amounts a drawing starts from. STRAWMAN (Sean's call): how far a surface steps off the block, in OKLab lightness, and how far a quiet
// mark steps back from the ink, as a share. Contrast is never traded for them: a mark gives way until its pairs pass.
const STEP = { 'layer-1': 0.035, 'layer-2': 0.075, field: 0.085 };
const ROOM = 0.45; // a step takes no more than this share of the way to black or white, so a field on a bright block is not a white hole
const QUIET = { 'text-muted': 0.3, 'field-border': 0.4, 'line-strong': 0.4, line: 0.78 };
const SHARES = [0.12, 0.3, 0.5, 0.74, 1]; // the value ramp, block to ink
const STATUS = ['positive', 'negative', 'caution'];

// The states of checks/contrast.pairs.json `ground`. On a row (a table's or a DataList's) a word firms toward the text role as the row fills.
const ON_ROW = ['row-hover', 'row-press', 'table-hover', 'chosen'];
/** The word and what is behind it in one state. A table's hover and a chosen row are tints of the state ink, or of the ink where that is null. */
const drawn = (word, fill, name, { mixes, state, ink }) => {
  const fg = ON_ROW.includes(name) ? mix(word, ink, mixes.firm) : word;
  // These two are see-through on the page, and a screen lays a see-through color over in 255 steps, each rounded: the fill can land a step nearer
  // the word than the sum says, and a word worked out to 4.50 shows at 4.48. So that step is counted.
  if (name === 'table-hover' || name === 'chosen') return [round(fg), round(mix(fill, state ?? ink, mixes[name])).map((v, i) => v + Math.sign(fg[i] - v) / 255)];
  return [fg, mix(fill, state ?? fg, mixes[name.replace('row-', '')])];
};
/** The least contrast `word` has on `fill` over the states a pair names. */
export const worst = (word, fill, states, look) => Math.min(...states.map((name) => ratio(...drawn(word, fill, name, look))));

/** `color` moved toward `end` by the least that passes, or `end` when nothing does. */
const until = (color, end, passes) => {
  for (let i = 0; i <= 100; i++) { const c = round(mix(color, end, i / 100)); if (passes(c)) return c; }
  return end;
};

/**
 * The roles on one brand's accent, in one mode: { colors: { role: [r, g, b] }, state, hooks, ink, chosen }. `state` is the ink hover and press lay over a
 * fill, or null for the label's own color, as on the page. `hooks` holds the kit hooks a tint cannot carry here, `ink` the words'
 * color and `chosen` the share of a chosen row's tint. null when the brand has no
 * accent or on-accent, or either is see-through or not sRGB.
 */
export function deriveGround(tokens, { mixes = kitMixes(), pairs = groundPairs() } = {}) {
  const solid = (role) => { const v = tokens[`color.${role}`]?.value; return v && v.colorSpace === 'srgb' && (v.alpha ?? 1) === 1 ? round(v.components) : null; };
  const page = solid('accent'), ink = solid('on-accent');
  if (!page || !ink) return null;
  const inkIsLight = lightness(ink) > lightness(page), far = inkIsLight ? BLACK : WHITE;
  const c = { page, floating: page, text: ink, accent: ink, 'accent-line': ink, selected: ink, 'selected-line': ink };
  // A chosen row is a table's tint, or the brand's own where that is a tint and a deeper one.
  const tint = tokens['kit.chosen-fill']?.value;
  mixes = { ...mixes, chosen: typeof tint === 'number' && tint < 0.5 ? Math.max(mixes.chosen, tint) : mixes.chosen };
  // A role passes when every pair that has it as its color, on a surface already worked out, passes.
  const look = (state) => ({ mixes, state, ink });
  const passes = (role, state) => (v) => pairs.filter((p) => p.role === role && c[p.surface]).every((p) => worst(v, c[p.surface], p.states, look(state)) >= p.needs);
  const room = (toward) => ROOM * Math.abs(lightness(toward) - lightness(page));
  const step = (toward, by) => until(page, toward, (v) => Math.abs(lightness(v) - lightness(page)) >= Math.min(by, room(toward)));
  const shows = (toward) => room(toward) >= STEP['layer-1'];

  // Raised fills and the state ink go one way together, or a press would sink a button into the block. Toward the ink, as on the page, when the
  // ink still reads there while pressed; away from it when not.
  const toInk = (state, v) => worst(ink, v, ['rest', 'hover', 'press'], look(state)) >= 4.5;
  const raised = toInk(null, step(ink, STEP['layer-2'])) || !shows(far) ? ink : far;
  const state = raised === ink ? null : far;
  c['layer-1'] = step(raised, STEP['layer-1']);
  c['layer-2'] = step(raised, STEP['layer-2']);
  // A field goes away from the ink, which only gains contrast: deeper than a block with light ink, paler than one with dark. Where the block is
  // too near that end to show it, it goes toward the ink.
  c.field = shows(far) ? step(far, STEP.field) : step(ink, STEP.field / 2);

  // Quiet marks: the ink, set back into the block as far as their pairs allow. A brand whose plain line is a strong one on its own page (3:1
  // or more) has strong edges here too: each is set back from the ink no further than that page sets that same edge back from its text.
  const [paper, print] = ['page', 'text'].map((role) => tokens[`color.${role}`]?.value);
  const own = (role) => { const v = tokens[`color.${role}`]?.value; return paper && print && v ? contrastRatio(v, paper) : 0; };
  const strong = own('line') >= 3;
  const quiet = (role, by = QUIET[role]) => round(mix(ink, page, strong && own(role) ? Math.min(by, Math.max(0, 1 - Math.log(own(role)) / Math.log(own('text')))) : by));
  c['text-muted'] = until(round(mix(ink, page, QUIET['text-muted'])), ink, passes('text-muted', state));
  for (const role of ['field-border', 'line-strong']) c[role] = until(quiet(role), ink, passes(role, state));
  c['line-dashed'] = until(quiet('line-dashed', QUIET['line-strong']), ink, passes('line-strong', state));
  c.line = until(quiet('line'), ink, (v) => !strong || ratio(v, page) >= 3);
  // A control that is off has this line for its edge, so it is never a heavier one than a live control's.
  for (const role of ['line-strong', 'field-border']) if (ratio(c.line, page) > ratio(c[role], page)) c.line = c[role];

  // The label on a fill of the ink: the block's own color, deepened until it reads while pressed.
  const label = (role) => until(page, far, passes(role, state));
  c['on-accent'] = label('on-accent');
  c['on-selected'] = label('on-selected');
  // Status words keep their hue and move toward the ink's end until they read, and until a label reads on them as a fill.
  for (const role of STATUS) {
    const own = solid(role);
    if (!own) continue;
    const [l, chroma, h] = oklch(own), end = inkIsLight ? 1 : 0, reads = passes(role, state);
    const ok = (v) => reads(v) && pairs.filter((p) => p.surface === role).every((p) => worst(far, v, p.states, look(state)) >= p.needs);
    c[role] = ink;
    for (let i = 0; i <= 100; i++) { const v = fromOklch([l + ((end - l) * i) / 100, chroma, h]); if (ok(v)) { c[role] = v; break; } }
    c[`on-${role}`] = label(`on-${role}`);
  }
  SHARES.forEach((t, i) => {
    const fill = round(mix(page, ink, t)), role = `scale-${i + 1}`;
    c[role] = fill;
    c[`${role}-ink`] = [ink, c['on-accent'], BLACK, WHITE].find((v) => ratio(v, fill) >= 4.5);
  });

  // A chosen place is a tint of the ink under the ink. Where that tint would cost the words their contrast, it is solid instead.
  // A callout's wash is a pale or a deep one whatever it stands on; here it is the card's step with a hairline, and its sign says the tone.
  const hooks = { 'callout-tint': 0 };
  for (const [hook, share] of [['chosen-fill', (v) => Math.min(1, v * 1.8)], ['nav-active-fill', (v) => v]]) {
    const own = tokens[`kit.${hook}`]?.value;
    if (typeof own === 'number' && own > 0 && own < 1 && !toInk(state, mix(page, ink, share(own)))) hooks[hook] = 1;
  }
  // A role the brand opted out of has nothing to turn.
  const colors = Object.fromEntries(Object.entries(c).filter(([role]) => tokens[`color.${role}`]));
  return { colors, state, hooks, ink, chosen: mixes.chosen };
}

/** `color` moved along OKLCH lightness, either way, to the nearest value that passes; its hex, or null. */
export function nearest(color, passes) {
  const [l, c, h] = oklch(color);
  for (let i = 1; i <= 500; i++) for (const to of [l - i / 500, l + i / 500]) if (to >= 0 && to <= 1) { const v = fromOklch([to, c, h]); if (passes(v)) return hexOf(v); }
  return null;
}

/** Every pair of one brand and mode, measured: [{ role, surface, kind, needs, ratio, state }], `state` the one it is least in. */
export function measureGround(ground, { mixes = kitMixes(), pairs = groundPairs() } = {}) {
  const look = { mixes: { ...mixes, chosen: ground.chosen }, state: ground.state, ink: ground.ink };
  return pairs.filter((p) => ground.colors[p.role] && ground.colors[p.surface]).map((p) => {
    const [fg, bg] = [ground.colors[p.role], ground.colors[p.surface]];
    const all = p.states.map((state) => ({ state, ratio: worst(fg, bg, [state], look) })).sort((a, b) => a.ratio - b.ratio);
    return { ...p, ...all[0] };
  });
}

/** Failure lines for one mode: an accent that cannot be a block, or a pair that does not read on it, each with the nearest value that would. */
export function groundGate(tokens, ground, where, options = {}) {
  if (!tokens['color.accent'] || !tokens['color.on-accent']) return []; // opted out of: no block
  if (!ground) return [`colored ground: ${where}: color.accent and color.on-accent must be opaque srgb colors for data-ground="accent" to be worked out from them`];
  const two = (r) => (Math.floor(r * 100) / 100).toFixed(2);
  const { page, text } = ground.colors;
  const rows = measureGround(ground, options).filter((r) => r.ratio < r.needs);
  // Text on the block is the brand's own pair, and every other role is worked out from it: fix that one first.
  if (ratio(text, page) < 4.5) {
    const accent = nearest(page, (v) => ratio(text, v) >= 4.5), on = nearest(text, (v) => ratio(v, page) >= 4.5);
    return [`colored ground: ${where}: color.on-accent (${hexOf(text)}) on color.accent (${hexOf(page)}) is ${two(ratio(text, page))}:1, needs 4.5:1; the nearest that passes: ${[accent && `color.accent ${accent}`, on && `color.on-accent ${on}`].filter(Boolean).join(', or ')}`];
  }
  return rows.map((r) => {
    const bg = ground.colors[r.surface], look = { mixes: { ...(options.mixes ?? kitMixes()), chosen: ground.chosen }, state: ground.state, ink: ground.ink };
    const near = nearest(ground.colors[r.role], (v) => worst(v, bg, r.states, look) >= r.needs);
    return `colored ground: ${where}: ${r.role} (${hexOf(ground.colors[r.role])}) on ${r.surface} (${hexOf(bg)}), ${r.state}, is ${two(r.ratio)}:1, needs ${r.needs}:1${near ? `; the nearest ${r.role} that passes is ${near}` : ''}`;
  });
}

// ---- CSS. Everything sits on :root, so a page that puts the brand on another element carries it along. kit/ground/ground.css does the turning.
const leaves = (g) => Object.entries(g ?? {}).filter(([k]) => !k.startsWith('$'));
const HOOKS = ['chosen-fill', 'nav-active-fill', 'callout-tint'];

/** The --ground-accent-* declarations of one mode, as lines with no indent. */
export const groundDeclarations = (ground) => [
  ...Object.entries(ground.colors).map(([role, c]) => `--ground-accent-${role}: ${hexOf(c)};`),
  `--ground-accent-state: ${ground.state ? hexOf(ground.state) : 'currentColor'};`,
  `--ground-accent-tint: ${hexOf(ground.state ?? ground.ink)};`,
  // An outline on the block is the whole line-strong, and a bare link and its ring take the ink.
  '--ground-accent-edge: 100%;',
  '--ground-accent-link: currentColor;',
  '--ground-accent-ring: var(--ring-width) solid var(--ground-accent-text);',
  ...HOOKS.map((hook) => `--ground-accent-${hook}: ${ground.hooks[hook] ?? `var(--kit-${hook})`};`),
];

/** The variables only a block sets (kit/ground/ground.css). Every brand's CSS clears them, so a brand scoped to an element inside a block has none of
 *  the block's. */
export const blockOnly = ['state', 'tint', 'edge', 'link', 'ring'].map((name) => `--ground-${name}: initial;`);

/** What a floating part goes back to: each role's own value, held under a second name that a block does not turn. */
export const pageDeclarations = (doc, ground) => [
  ...leaves(doc.color).map(([role]) => role).filter((role) => ground.colors[role]).map((role) => `--ground-page-${role}: var(--${role});`),
  ...HOOKS.map((hook) => `--ground-page-${hook}: var(--kit-${hook});`),
];
