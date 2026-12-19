#!/usr/bin/env node
// npm run brand:seed -- [--seed <n>] [--product "<one line>"]
// Prints a brand direction card in Markdown, before any token is written. It reads the product line, finds its domain
// by keyword (tokens/checks/references.json), and draws a non-software reference from that domain first, with a small
// seeded chance of one from outside it. Type, ground, accent sector, corners, density, page structure, two candidate
// signature components and data display all come from that reference's tags; the seeded random only breaks ties.
// A round is up to ROUND consecutive seeds for one product (1 to 10, 11 to 20...): within it a reference is never
// repeated while an unused one is left, and ties prefer values earlier seeds of the round did not take.
// Every pool is checked against tokens/checks/defaults.json first, so a card cannot point at a Claude default.
// The card also proposes the composition axes of signature.json from the drawn values (references.json, composition) and asks
// for the signature moves; npm run brand:new writes both into the scaffold.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKENS } from './lib/source.mjs';
import { readClasses } from './lib/round.mjs';

const read = (f) => JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks', f), 'utf8'));
const DEFAULTS = read('defaults.json'), POOLS = read('references.json'), CLASSES = readClasses(), SIGNATURE = read('signature.schema.json');
const lower = (s) => s.toLowerCase();
const fontFamilies = (defaults) => new Set(defaults.tells.filter((t) => t.kind === 'font').flatMap((t) => t.families.map(lower)));
const defaultFamilies = fontFamilies(DEFAULTS);
const notDefault = (families) => families.filter((f) => !defaultFamilies.has(lower(f)));
// Classes a card may never draw: the default display class itself, and the platform face.
const NEVER = ['display-serif', 'system'];
// Round 1's ruler readouts were a Claude tell: no signature or data display may offer one.
const BANNED = /\bruler/i;
export const ROUND = 10;
const CROSS = 0.15; // chance a seed draws from outside the product's domain

const overlaps = (a = {}, b = {}) => (a.min ?? -Infinity) <= (b.max ?? Infinity) && (b.min ?? -Infinity) <= (a.max ?? Infinity);
/** Why the pools could produce a default, one line each; empty when every possible draw passes the anti-default check. */
export function poolProblems(pools = POOLS, defaults = DEFAULTS, classes = CLASSES) {
  const bad = [];
  const families = fontFamilies(defaults);
  const paper = defaults.tells.find((t) => t.kind === 'ground');
  for (const [id, g] of Object.entries(pools.grounds)) {
    if (['l', 'c', 'h'].every((k) => overlaps(g.oklch[k], paper.oklch[k]))) bad.push(`seed: ground ${id} overlaps ${paper.id} (${JSON.stringify(paper.oklch)})`);
  }
  for (const pool of ['body', 'mono']) for (const f of pools[pool]) if (families.has(lower(f))) bad.push(`seed: ${pool} pool family ${f} is in tokens/checks/defaults.json`);
  // Every drawable density, structure and corner value proposes a composition value the signature schema accepts.
  const axes = SIGNATURE.properties.composition.properties;
  for (const [axis, from] of [['density', 'density'], ['hierarchy', 'structure'], ['grid', 'structure'], ['surface', 'corners']]) {
    for (const v of Object.keys(pools[from])) {
      const to = pools.composition?.[axis]?.[v];
      if (!axes[axis].enum.includes(to)) bad.push(`seed: ${from} ${v} proposes composition.${axis} ${JSON.stringify(to)}, which tokens/checks/signature.schema.json does not accept (${axes[axis].enum.join(', ')})`);
    }
  }
  for (const [id, text] of Object.entries(pools.data)) if (BANNED.test(text) || BANNED.test(id)) bad.push(`seed: data display ${id} offers a ruler readout, a round-1 Claude tell`);
  const sectors = classes.hue.sectors.map((s) => s.id), domains = Object.keys(pools.domains);
  for (const d of domains) if (!pools.references.some((r) => r.domains.includes(d))) bad.push(`seed: domain ${d} has no reference`);
  for (const r of pools.references) {
    const at = `seed: reference ${r.id}`;
    for (const t of r.type) {
      if (!classes.type[t]) bad.push(`${at} names type class ${t}, which tokens/checks/classes.json does not declare`);
      else if (NEVER.includes(t)) bad.push(`${at} names type class ${t}, which a card may never draw`);
      else if (!classes.type[t].families.some((f) => !families.has(lower(f)))) bad.push(`${at} names type class ${t}, whose every family is a default`);
    }
    for (const h of r.hue) if (!sectors.includes(h)) bad.push(`${at} names hue ${h}, which is not a sector in tokens/checks/classes.json`);
    for (const axis of ['ground', 'corners', 'density', 'structure', 'data']) for (const v of r[axis]) if (!pools[axis === 'ground' ? 'grounds' : axis][v]) bad.push(`${at} names ${axis} ${v}, which tokens/checks/references.json does not declare`);
    if (!Array.isArray(r.domains) || !r.domains.length || r.domains.some((d) => !domains.includes(d))) bad.push(`${at} must name one or more domains from: ${domains.join(', ')}`);
    if (!Array.isArray(r.signature) || r.signature.length < 2 || r.signature.length > 4) bad.push(`${at} must offer 2 to 4 candidate signature components`);
    else for (const sig of r.signature) if (BANNED.test(sig)) bad.push(`${at} offers a ruler signature, a round-1 Claude tell: ${sig}`);
  }
  return bad;
}

/** The domains a product line names, by whole-word keyword; the best-scoring ones win. Empty when none match. */
export function productDomains(product, pools = POOLS) {
  const text = ` ${lower(product ?? '').replace(/[^a-z0-9]+/g, ' ')} `;
  const scores = Object.entries(pools.domains).map(([id, d]) => [id, d.keywords.filter((k) => text.includes(` ${lower(k)} `)).length]);
  const best = Math.max(0, ...scores.map(([, n]) => n));
  return best ? scores.filter(([, n]) => n === best).map(([id]) => id) : [];
}

// mulberry32: a small seeded generator, so a seed always prints the same card.
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (r, list) => list[Math.floor(r() * list.length)];
const shuffled = (list, r) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};
// One fixed order of references. Each next reference is the one whose tags add the most values no earlier reference
// offered (a constant seed breaks ties), so a short walk through it already spans the pools.
const TAGS = ['type', 'hue', 'ground', 'corners', 'density', 'structure', 'data'];
const ORDER = (() => {
  const r = rng(20261218), left = shuffled(POOLS.references, r), seen = new Set(), out = [];
  const gain = (ref) => TAGS.reduce((n, a) => n + ref[a].filter((v) => !seen.has(`${a}:${v}`)).length, 0);
  while (left.length) {
    const best = left.reduce((b, ref) => (gain(ref) > gain(b) ? ref : b));
    left.splice(left.indexOf(best), 1);
    out.push(best);
    for (const a of TAGS) for (const v of best[a]) seen.add(`${a}:${v}`);
  }
  return out;
})();

// A product line becomes part of the random seed, so two products on the same seed number break ties differently.
const hash = (text) => [...(text ?? '')].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const AXES = ['type', 'hue', 'ground', 'corners', 'density', 'structure', 'data', 'body', 'mono', 'signature'];

/** One seed's draw, given what the earlier seeds of its round took. */
function drawOne(seed, product, used) {
  const r = rng(seed ^ hash(product));
  const domains = productDomains(product);
  const inDomain = ORDER.filter((ref) => !domains.length || ref.domains.some((d) => domains.includes(d)));
  const outside = ORDER.filter((ref) => !inDomain.includes(ref));
  const pool = outside.length > 0 && r() < CROSS ? outside : inDomain;
  const ref = pool.find((x) => !used.ref.has(x.id)) ?? ORDER.find((x) => !used.ref.has(x.id)) ?? pool[(seed - 1) % pool.length];
  const choose = (axis, list, n = 1) => {
    const fresh = shuffled(list.filter((v) => !used[axis].has(v)), r), stale = shuffled(list.filter((v) => used[axis].has(v)), r);
    return [...fresh, ...stale].slice(0, n);
  };
  // Out of the domain when the roll said so, or when the round has used every reference in it.
  const d = { ref, cross: !inDomain.includes(ref), domains };
  for (const a of ['type', 'hue', 'ground', 'corners', 'density', 'structure', 'data']) [d[a]] = choose(a, ref[a]);
  d.faces = shuffled(notDefault(CLASSES.type[d.type].families), r).slice(0, 3);
  // Never the same family for display and body or mono.
  const faces = new Set(d.faces.map(lower));
  [d.body] = choose('body', POOLS.body.filter((f) => !faces.has(lower(f))));
  [d.mono] = choose('mono', POOLS.mono.filter((f) => !faces.has(lower(f))));
  d.signatures = choose('signature', ref.signature, 2);
  return d;
}

/** The draw for one seed and product: its round's earlier seeds are drawn first, in order, so the result is reproducible. */
export function draw(seed, product) {
  const used = Object.fromEntries([...AXES, 'ref'].map((a) => [a, new Set()]));
  let d;
  for (let s = seed - ((((seed - 1) % ROUND) + ROUND) % ROUND); s <= seed; s++) {
    d = drawOne(s, product, used);
    used.ref.add(d.ref.id);
    for (const a of AXES) for (const v of [].concat(a === 'signature' ? d.signatures : d[a])) used[a].add(v);
  }
  return d;
}

/** The composition axes a draw proposes for signature.json: each read from a value the reference drew. */
export function composition(d) {
  const c = POOLS.composition;
  return { density: c.density[d.density], hierarchy: c.hierarchy[d.structure], grid: c.grid[d.structure], surface: c.surface[d.corners], numbers: d.data };
}

/** The card for one seed, as Markdown. */
export function card(seed, product) {
  const d = draw(seed, product), ref = d.ref, comp = composition(d);
  const hue = CLASSES.hue.sectors.find((s) => s.id === d.hue).h;
  const paper = DEFAULTS.tells.find((t) => t.kind === 'ground').oklch;
  const display = DEFAULTS.tells.find((t) => t.id === 'default-display').families;
  const ui = DEFAULTS.tells.filter((t) => t.fails === 'co-occur').flatMap((t) => t.families);
  const or = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0]);
  const world = !d.domains.length ? 'no domain found in the product line, so any reference'
    : `${d.domains.map((x) => POOLS.domains[x].label).join(', ')}${d.cross ? '; this reference is from outside it, for surprise' : ''}`;
  return [
    `## Brand seed ${seed}: ${ref.name}`,
    '',
    `Product: ${product || '(none given)'}. World: ${world}.`,
    '',
    'The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md). Start with `npm run brand:new`, which marks the brand generated (`"generated": true` in `$extensions.com.orrery` of its brand.tokens.json) so the anti-default gate checks it; a brand made by hand must set it.',
    '',
    `- **Reference**: ${ref.name}. Borrow: ${ref.borrow}.`,
    `- **Display type**: ${CLASSES.type[d.type].label}. Try ${or(d.faces)}.`,
    `- **Body and mono**: ${d.body} for UI; ${d.mono} for mono.`,
    `- **Ground**: ${POOLS.grounds[d.ground].label}: ${POOLS.grounds[d.ground].page}.`,
    `- **Accent hue**: ${d.hue} sector, OKLCH h ${hue.min} to ${hue.max}.`,
    `- **Corners**: ${POOLS.corners[d.corners]}.`,
    `- **Density**: ${POOLS.density[d.density]}.`,
    `- **Page structure**: ${POOLS.structure[d.structure]}.`,
    `- **Signature component, pick one**: ${d.signatures[0]}; or ${d.signatures[1]}.`,
    `- **Data shown as**: ${POOLS.data[d.data]}.`,
    `- **Composition (signature.json)**: density ${comp.density}, hierarchy ${comp.hierarchy}, grid ${comp.grid}, surface ${comp.surface}, numbers ${comp.numbers}. Drawn from the reference's density, page structure, corners and data; keep each or change it from the reference.`,
    `- **Signature moves (signature.json), write 2 or 3**: the first draws from the signature component you picked, and \`origin.signature\` names it. Each move is one concrete sentence a reviewer can point at in a screenshot, says where it appears (product, settings or both), and how to see it. Every "both" move must show on the product screen and on Settings. No edge bands or left stripes, no eyebrows, no mono caps, no mono outside code, no moods.`,
    '- **Status colours**: define positive, negative and caution (each with its on- pair) in every mode; keep each clearly apart from the accent.',
    '',
    `Avoiding (tokens/checks/defaults.json): a display face from ${display.join(', ')}; the warm paper ground (light page L ${paper.l.min} and up, C ${paper.c.min} to ${paper.c.max}, h ${paper.h.min} to ${paper.h.max}); an overused UI and mono pair (${ui.join(', ')}).`,
    '',
    `Check: npm run tokens:build (the anti-default gate), then npm run brand:round with the round's other brands. Reprint: npm run brand:seed -- --seed ${seed}${product ? ` --product ${JSON.stringify(product)}` : ''}`,
  ].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const usage = (why) => {
    console.error(`brand:seed: ${why}\nusage: node tokens/seed.mjs [--seed <n>] [--product "<one line>"]`);
    process.exit(2);
  };
  const value = (flag) => {
    if (!args.includes(flag)) return undefined;
    const v = args[args.indexOf(flag) + 1];
    if (v === undefined || v.startsWith('--')) usage(`${flag} needs a value`);
    return v;
  };
  const known = new Set(['--seed', '--product']);
  for (let i = 0; i < args.length; i += 2) if (!known.has(args[i])) usage(`unknown argument ${args[i]}`);
  const s = value('--seed');
  if (s !== undefined && !/^\d+$/.test(s)) usage('--seed needs a whole number');
  const problems = poolProblems();
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(card(s === undefined ? 1 + Math.floor(Math.random() * 9999) : Number(s), value('--product')));
}
