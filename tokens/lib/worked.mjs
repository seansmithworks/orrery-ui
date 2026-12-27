// What a person's own brand has worked out for it and not given: the words on a fill, the line color beside a pale
// accent, the chart shades, and which way hover and press shade. mine.mjs works them out when the brand is made, and
// brand-folder.mjs again at each build, for every value the person has not changed since.
import { channels, nearest, ratio } from './readable.mjs';
import { kitMixes } from './ground.mjs';

/** `from` moved toward `to` by `share`, in sRGB, to the 8 bits the CSS holds. */
export const mix = (from, to, share) => {
  const [a, b] = [channels(from), channels(to)];
  return `#${a.map((v, i) => Math.round((v + (b[i] - v) * share) * 255).toString(16).padStart(2, '0')).join('')}`;
};

let amounts;
/** The least contrast `words` have on `fill` at rest, hovered and pressed, when hover and press tint the fill with `state`. */
export const held = (words, fill, state = words) => {
  const { rest, hover, press } = (amounts ??= kitMixes());
  return Math.min(...[rest, hover, press].map((share) => ratio(words, mix(fill, state, share))));
};

/** The first of `inks` that reads on `fill` in all three states, else the first that reads at rest. */
export const wordsOn = (fill, inks) => inks.find((ink) => held(ink, fill) >= 4.5) ?? inks.find((ink) => ratio(ink, fill) >= 4.5) ?? '#000000';

/** Where the words don't hold through press, the fill shades away from them instead: black under light words, white under dark. Else null. */
export const stateFor = (words, fill) => (held(words, fill) >= 4.5 ? null : ratio(words, '#000000') > ratio(fill, '#000000') ? '#000000' : '#ffffff');

/** The line color: the accent where it already reads on every surface, else the nearest shade of it that does. */
export function lineOf(c) {
  const seen = (hex) => [c.page, c['layer-1'], c['layer-2'], c.field, c.floating].every((g) => ratio(hex, g) >= 3);
  return seen(c.accent) ? c.accent : (nearest(c.accent, seen) ?? c.text);
}

/** The chart shades and the words on each. They are of the line color, so a bar is seen however pale the accent is. */
export function shadesOf({ page, text }, line) {
  const out = {};
  [mix(page, line, 0.15), mix(page, line, 0.35), mix(page, line, 0.65), line, text].forEach((hex, i) => {
    out[`scale-${i + 1}`] = hex;
    out[`scale-${i + 1}-ink`] = [text, page, '#ffffff', '#000000'].find((ink) => ratio(ink, hex) >= 4.5) ?? '#000000';
  });
  return out;
}

/** The inks a brand's words on a fill are picked from, in order. */
export const inks = ({ page, text }) => [page, '#ffffff', text, '#000000'];

/**
 * Which way hover and press shade each filled part that has words, where not toward the words: { accent, negative,
 * selected, toggle }, only the ones that differ. A pressed toggle is filled solid only when kit.chosen-fill is over 0.5.
 */
export function statesOf(c, chosenFill) {
  const out = {};
  for (const role of ['accent', 'negative', 'selected']) {
    const state = c[role] && c[`on-${role}`] && stateFor(c[`on-${role}`], c[role]);
    if (state) out[role] = state;
  }
  if (chosenFill > 0.5) {
    if (out.selected) out.toggle = out.selected;
  } else if (c.selected && c.text) {
    // Tinted, its words are the text color. Where the tint leaves them too little to press toward, it shades away. The
    // screen lays a see-through tint over in rounded steps, so the margin is a step wider than 4.5.
    const tinted = ['page', 'layer-1', 'layer-2', 'field', 'floating'].filter((g) => c[g]).map((g) => mix(c[g], c.selected, Math.min(1, chosenFill * 1.8)));
    const weak = tinted.find((fill) => ratio(c.text, fill) >= 4.5 && held(c.text, fill) < 4.55);
    if (weak) out.toggle = ratio(c.text, '#000000') > ratio(weak, '#000000') ? '#000000' : '#ffffff';
  }
  return out;
}
