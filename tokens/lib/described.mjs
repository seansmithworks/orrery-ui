// A brand is what its own files say it is. $description in brand.tokens.json names colors, corners and line weights, and signature.json names
// the reference its moves come from; these gates read those words against the values, so a bad merge or a half-done refresh shows.
// Only words with one plain reading are read: a mood ("soft", "loud"), a font's name or a color after "not" is left alone. The way out is to
// make the two agree: put the value back, or rewrite the description. Run by tokens/check.mjs. Every function returns failure lines.
import { colorOklch, contrastRatio } from './checks.mjs';

// Hue ranges in OKLCH, wide on purpose: a word covers every shade a person would call by it. `pale` words are met by a tint.
const HUES = {
  red: [5, 45], crimson: [0, 40], scarlet: [15, 50], brick: [15, 60], terracotta: [20, 70], rust: [20, 70], copper: [30, 80], orange: [35, 80],
  amber: [55, 100], gold: [65, 110], yellow: [80, 120], olive: [90, 135], lime: [105, 145], green: [120, 185], emerald: [135, 180], teal: [170, 225],
  turquoise: [170, 220], petrol: [180, 245], cyan: [180, 230], blue: [220, 285], navy: [230, 290], indigo: [255, 300], violet: [270, 320],
  purple: [280, 335], plum: [310, 370], magenta: [320, 370], pink: [325, 380], brown: [30, 95],
};
const PALE = { cream: [55, 115], ivory: [55, 120], mint: [135, 190], lilac: [275, 335], lavender: [270, 320], rose: [335, 390], blush: [335, 410], peach: [30, 80] };
const STRONG_CHROMA = 0.04, PALE_CHROMA = 0.002;
// What a brand's own colors are: not the status roles (green for good is every brand's) and not the chart ramp.
const OWN = ['page', 'layer-1', 'layer-2', 'text', 'text-muted', 'accent', 'selected', 'field', 'floating', 'line-strong'];
const GROUND = /^(ground|page|paper|sheet|background|canvas)$/;

const px = (v) => (v.unit === 'px' ? v.value : v.value * 16);

/** The colors a description promises, as [{ word, role }]: role is accent or page when the words beside it say so, null for anywhere. */
export function colorWords(text) {
  const out = [];
  for (const clause of String(text).split(/[.;:,()]|\band\b|\bover\b|\bwith\b/)) {
    const ws = clause.match(/[A-Za-z]+/g) ?? [];
    ws.forEach((w, i) => {
      if (!(w in HUES || w in PALE) || ws.slice(Math.max(0, i - 3), i).some((x) => /^(not|no|never|without|instead)$/i.test(x))) return;
      const next = ws.slice(i + 1, i + 4);
      out.push({ word: w, role: next.includes('accent') ? 'accent' : next.some((x) => GROUND.test(x)) ? 'page' : null });
    });
  }
  return out;
}

const isWord = (word, color) => {
  const lch = color && colorOklch(color);
  if (!lch) return null; // a color this cannot read is not judged
  const [from, to] = HUES[word] ?? PALE[word], [, c, h] = lch;
  return c >= (word in PALE ? PALE_CHROMA : STRONG_CHROMA) && [h, h + 360].some((x) => x >= from && x <= to);
};

/** What a brand's description promises and its values do not hold. `modes` are the brand's resolved modes, { id, tokens }. */
export function describedGate(description, modes, brand) {
  const bad = [];
  const fail = (says, is) => bad.push(`not as described: brand ${brand} says ${JSON.stringify(says)}, and ${is}; put the value back, or rewrite $description in its brand.tokens.json`);
  for (const { word, role } of colorWords(description)) {
    const seen = modes.flatMap((m) => (role ? [role] : OWN).map((r) => isWord(word, m.tokens[`color.${r}`]?.value)));
    if (seen.includes(true) || seen.every((x) => x === null)) continue;
    const hex = modes.map((m) => `${m.tokens[`color.${role ?? 'accent'}`]?.value.hex ?? 'a color'} in ${m.id}`).join(', ');
    fail(role ? `${word} ... ${role}` : word, role ? `its color.${role} is ${hex}` : `none of its own colors is (color.accent is ${hex})`);
  }
  const text = String(description), t = modes[0]?.tokens ?? {};
  const line = t['border.line-width']?.value, panel = t['radius.radius-panel']?.value, control = t['radius.radius-control']?.value;
  const n = /(\d+(?:\.\d+)?)px (?:[a-z]+ )?(?:rules|lines|borders|strokes)\b/.exec(text);
  if (line) {
    if (n && px(line) !== Number(n[1])) fail(n[0], `its border.line-width is ${px(line)}px`);
    const heavy = /\b(?:heavy|thick|chunky) (?:[a-z]+ )?(?:rules|lines|borders)\b/i.exec(text), fine = /\b(?:thin|fine|hairline) (?:rules|lines|borders)\b|\bhairlines\b/i.exec(text);
    if (heavy && px(line) < 2) fail(heavy[0], `its border.line-width is ${px(line)}px`);
    if (fine && px(line) > 1.5) fail(fine[0], `its border.line-width is ${px(line)}px`);
  }
  if (panel && control) {
    const big = Math.max(px(panel), px(control)), is = `its corners are ${px(panel)}px and ${px(control)}px`;
    const says = (re, ok) => { const m = re.exec(text); if (m && !ok) fail(m[0], is); };
    says(/\bnothing (?:is )?round(?:ed)?\b|\bno (?:round(?:ed)? )(?:corners|edges)\b|(?<!near[- ]|nearly |almost )\b(?:square|sharp|hard) (?:corners|edges)\b|\bzero radi(?:us|i)\b/i, big === 0);
    says(/\b(?:near[- ]|nearly |almost )square corners\b/i, big <= 4);
    says(/\b(?:tight|small) (?:radi(?:us|i)|corners)\b/i, big <= 8);
    says(/\b(?:large|big|generous|very round) (?:radi(?:us|i)|corners)\b/i, big >= 12);
  }
  return bad;
}

// Two text colors alone tell the current item from the rest only this far apart: WCAG technique G183, for a mark made by color alone.
export const COLOR_ALONE = 3;
const over = (c, bg) => { const a = c.alpha ?? 1; return { colorSpace: 'srgb', components: c.components.map((v, i) => v * a + bg.components[i] * (1 - a)) }; };
/**
 * The current navigation item stands out by more than a shade of its text: a fill, a line under it or a heavier label (kit/sidebar/sidebar.css), or
 * a text color 3:1 from the others'. The build's own gate (limits.mjs, navMarkGate) stops only an item with no difference at all.
 */
export function navStrengthGate(tokens, where) {
  const v = (name) => tokens[`kit.${name}`]?.value, color = (name) => tokens[`color.${name}`]?.value;
  const fill = v('nav-active-fill'), line = v('nav-active-underline'), weight = v('nav-active-weight'), rest = v('weight-label');
  const [text, muted, page] = ['text', 'text-muted', 'page'].map(color);
  if (fill === undefined || !line || !text || !muted || !page || [text, muted, page].some((c) => c.colorSpace !== 'srgb')) return [];
  if (fill > 0 || line.value > 0 || weight - rest >= 100) return [];
  const apart = contrastRatio(over(text, page), over(muted, page));
  return apart >= COLOR_ALONE ? [] : [`current page barely marked: ${where} draws the current navigation item with no fill, no underline and the weight of every other label, and its text is only ${apart.toFixed(1)}:1 from theirs; set kit.nav-active-fill, kit.nav-active-underline or a kit.nav-active-weight a step up`];
}

const PLAIN = new Set('the that this with from into each every other than their them they which where when only same used uses sets drawn small large light bold main first last left right accent color colour column columns row rows line lines number numbers figure figures card cards panel item items block label text title page screen screens list corner corners border button heading headings value values mark marks strip section state states'.split(' '));
const stems = (t) => new Set((String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => ({ w, s: w.replace(/(?:ies|es|s)$/, '') })).map(({ w, s }) => (PLAIN.has(w) || PLAIN.has(s) ? `(${s})` : s)));
/** At least one move of a signature carries what its origin names: a telling word of it, or two of its plain ones ("bold", "column"). */
export function originGate(doc, brand) {
  if (!doc?.origin?.signature || !Array.isArray(doc.moves)) return [];
  const origin = stems(`${doc.origin.signature} ${String(doc.origin.reference).replace(/-/g, ' ')}`);
  const carries = doc.moves.some((m) => { const shared = [...stems(`${m.name} ${m.what} ${m.see}`)].filter((s) => origin.has(s)); return shared.some((s) => !s.startsWith('(')) || shared.length > 1; });
  return carries ? [] : [`signature without its origin: brand ${brand}: signature.json comes from ${JSON.stringify(doc.origin.signature)} (${doc.origin.reference}), and none of its moves (${doc.moves.map((m) => m.name).join(', ')}) draws any of it; write the move that does, or name the origin these come from`];
}
