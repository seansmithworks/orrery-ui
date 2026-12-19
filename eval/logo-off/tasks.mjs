// The two judge tasks: prompts, and strict validation of the JSON a judge sends back.
import { shuffle } from './common.mjs';

const RULES = 'Product names and logos have been blanked out. Do not guess names; judge only what you see.';

/**
 * Match task: every product image and every Settings image, each list in its own seeded order.
 * variant 'crop' (the headline test): square content crops, no navigation or shared chrome. 'chrome': full screens.
 */
export function matchTask(brands, seed, file, variant = 'crop') {
  const products = shuffle(brands, `${seed}:P`).map((brand, i) => ({ label: `P${i + 1}`, brand, path: file(brand, 'product') }));
  const settings = shuffle(brands, `${seed}:S`).map((brand, i) => ({ label: `S${i + 1}`, brand, path: file(brand, 'settings') }));
  const n = brands.length;
  const what = variant === 'crop'
    ? `${n} square crops of product screens (P1 to P${n}) and ${n} square crops of Settings panels (S1 to S${n}) from ${n} different software products. Each crop shows only content: navigation, headers and sidebars are cut away.`
    : `${n} product screens (P1 to P${n}) and ${n} Settings screens (S1 to S${n}) from ${n} different software products.`;
  const prompt = [
    `You will see ${what}`,
    'Each product has exactly one product image and one Settings image. The Settings images of some products carry the same text, so match on visual design language: typography, colour, spacing, shape, density, component styling.',
    RULES,
    `Pair every product image with the Settings image from the same product. Use each S label exactly once.`,
    `Reply with only this JSON and nothing else: {"pairs": {"P1": "S?", ...all ${n} product labels...}, "note": "<one line on what you matched by>"}`,
  ].join('\n');
  return { kind: 'match', variant, seed, prompt, images: [...products, ...settings], truth: Object.fromEntries(products.map((p) => [p.label, settings.find((s) => s.brand === p.brand).label])) };
}

/** Craft task: the with-Orrery and without-Orrery product screens of one space, left/right order seeded. */
export function craftTask(space, seed, file) {
  const [a, b] = shuffle([`${space}-with`, `${space}-without`], `${seed}:${space}`);
  const prompt = [
    'Screens A and B are two builds of the same product screen, with the same content.',
    RULES,
    'Which one is better made? Judge craft: layout, typographic hierarchy, spacing rhythm, alignment, colour use, component quality, polish and consistency. You must pick one.',
    'Reply with only this JSON and nothing else: {"better": "A" or "B", "reason": "<one line>"}',
  ].join('\n');
  return { kind: 'craft', seed, space, prompt, images: [{ label: 'A', brand: a, path: file(a, 'product') }, { label: 'B', brand: b, path: file(b, 'product') }], truth: { A: a, B: b } };
}

/** Pull the first JSON object out of a reply (tolerates code fences and stray prose around it). */
function extractJson(text) {
  const s = String(text ?? '').replace(/```(?:json)?/g, '');
  const i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i === -1 || j <= i) throw new Error('no JSON object in reply');
  return JSON.parse(s.slice(i, j + 1));
}

/** Validate a reply against its task. Returns the parsed answer or throws with a reason the judge can be told. */
export function parseReply(task, text) {
  const v = extractJson(text);
  if (task.kind === 'match') {
    const P = task.images.filter((x) => x.label.startsWith('P')).map((x) => x.label);
    const S = new Set(task.images.filter((x) => x.label.startsWith('S')).map((x) => x.label));
    const pairs = v.pairs;
    if (!pairs || typeof pairs !== 'object') throw new Error('missing "pairs" object');
    const missing = P.filter((p) => !(p in pairs));
    if (missing.length) throw new Error(`no pair for ${missing.join(', ')}`);
    const used = P.map((p) => String(pairs[p]).trim().toUpperCase());
    const bad = used.filter((s) => !S.has(s));
    if (bad.length) throw new Error(`unknown Settings label(s) ${bad.join(', ')}`);
    if (new Set(used).size !== used.length) throw new Error('a Settings label was used more than once');
    return { pairs: Object.fromEntries(P.map((p, i) => [p, used[i]])), note: String(v.note ?? '').slice(0, 300) };
  }
  const better = String(v.better ?? '').trim().toUpperCase();
  if (better !== 'A' && better !== 'B') throw new Error('"better" must be "A" or "B"');
  return { better, reason: String(v.reason ?? '').slice(0, 300) };
}
