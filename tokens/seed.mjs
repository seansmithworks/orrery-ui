#!/usr/bin/env node
// npm run brand:seed -- [--seed <n>] [--product "<one line>"]
// Prints a brand direction card in Markdown, before any token is written. It draws a non-software reference first
// (tokens/checks/references.json); type, ground, accent sector, corners, density, page structure, signature component
// and data display all come from that reference's tags, and the seeded random only breaks ties between tags.
// Consecutive seeds never repeat a reference until the pool runs out, so one round of brands takes seeds 1, 2, 3...
// Every pool is checked against tokens/checks/defaults.json first, so a card cannot point at a Claude default.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKENS } from './lib/source.mjs';
import { readClasses } from './lib/round.mjs';

const read = (f) => JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks', f), 'utf8'));
const DEFAULTS = read('defaults.json'), POOLS = read('references.json'), CLASSES = readClasses();
const lower = (s) => s.toLowerCase();
const defaultFamilies = new Set(DEFAULTS.tells.filter((t) => t.kind === 'font').flatMap((t) => t.families.map(lower)));
const notDefault = (families) => families.filter((f) => !defaultFamilies.has(lower(f)));
// Classes a card may never draw: the default display class itself, and the platform face.
const NEVER = ['display-serif', 'system'];

const overlaps = (a = {}, b = {}) => (a.min ?? -Infinity) <= (b.max ?? Infinity) && (b.min ?? -Infinity) <= (a.max ?? Infinity);
/** Why the pools could produce a default, one line each; empty when every possible draw passes the anti-default check. */
export function poolProblems(pools = POOLS, defaults = DEFAULTS, classes = CLASSES) {
  const bad = [];
  const paper = defaults.tells.find((t) => t.kind === 'ground');
  for (const [id, g] of Object.entries(pools.grounds)) {
    if (['l', 'c', 'h'].every((k) => overlaps(g.oklch[k], paper.oklch[k]))) bad.push(`seed: ground ${id} overlaps ${paper.id} (${JSON.stringify(paper.oklch)})`);
  }
  for (const pool of ['body', 'mono']) for (const f of pools[pool]) if (defaultFamilies.has(lower(f))) bad.push(`seed: ${pool} pool family ${f} is in tokens/checks/defaults.json`);
  const sectors = classes.hue.sectors.map((s) => s.id);
  for (const r of pools.references) {
    const at = `seed: reference ${r.id}`;
    for (const t of r.type) {
      if (!classes.type[t]) bad.push(`${at} names type class ${t}, which tokens/checks/classes.json does not declare`);
      else if (NEVER.includes(t)) bad.push(`${at} names type class ${t}, which a card may never draw`);
      else if (!notDefault(classes.type[t].families).length) bad.push(`${at} names type class ${t}, whose every family is a default`);
    }
    for (const h of r.hue) if (!sectors.includes(h)) bad.push(`${at} names hue ${h}, which is not a sector in tokens/checks/classes.json`);
    for (const axis of ['ground', 'corners', 'density', 'structure', 'data']) for (const v of r[axis]) if (!pools[axis === 'ground' ? 'grounds' : axis][v]) bad.push(`${at} names ${axis} ${v}, which tokens/checks/references.json does not declare`);
    if (typeof r.signature !== 'string' || !r.signature) bad.push(`${at} has no signature component`);
  }
  return bad;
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
// One fixed order of references, walked by seed number: seeds 1 to N are N different references. Each next reference
// is the one whose tags add the most values no earlier reference offered (a constant seed breaks ties), so a short round
// already spans the pools.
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

const AXES = ['type', 'hue', 'ground', 'corners', 'density', 'structure', 'data', 'body', 'mono'];
/**
 * The draw for one seed: its reference, then one value per axis from that reference's tags (body and mono from their pools).
 * A tie between tags goes first to a value no earlier seed of the same round took (a round is a run of ORDER.length
 * consecutive seeds), and only then to the seeded random, so seeds 1 to 4 spread across the tags instead of repeating one.
 */
export function draw(seed) {
  const at = (((seed - 1) % ORDER.length) + ORDER.length) % ORDER.length;
  const used = Object.fromEntries(AXES.map((a) => [a, new Set()]));
  for (let s = seed - at; s < seed; s++) { const d = draw(s); for (const a of AXES) used[a].add(d[a]); }
  const ref = ORDER[at], r = rng(seed);
  const choose = (axis, list) => { const fresh = list.filter((v) => !used[axis].has(v)); return pick(r, fresh.length ? fresh : list); };
  const d = { ref };
  for (const a of AXES) d[a] = choose(a, a === 'body' || a === 'mono' ? POOLS[a] : ref[a]);
  d.faces = shuffled(notDefault(CLASSES.type[d.type].families), r).slice(0, 3);
  return d;
}

/** The card for one seed, as Markdown. */
export function card(seed, product) {
  const d = draw(seed), ref = d.ref, type = d.type, sector = d.hue, ground = d.ground, faces = d.faces;
  const hue = CLASSES.hue.sectors.find((s) => s.id === sector).h;
  const paper = DEFAULTS.tells.find((t) => t.kind === 'ground').oklch;
  const display = DEFAULTS.tells.find((t) => t.id === 'default-display').families;
  const ui = DEFAULTS.tells.filter((t) => t.fails === 'co-occur').flatMap((t) => t.families);
  const or = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0]);
  return [
    `## Brand seed ${seed}: ${ref.name}`,
    '',
    `Product: ${product || '(none given)'}`,
    '',
    'The reference comes first and every line below comes from it. Write each token from its line and say which part of the reference it borrows (docs/plans/lineup/brand-brief.md).',
    '',
    `- **Reference**: ${ref.name}. Borrow: ${ref.borrow}.`,
    `- **Display type**: ${CLASSES.type[type].label}. Try ${or(faces)}.`,
    `- **Body and mono**: ${d.body} for UI; ${d.mono} for mono.`,
    `- **Ground**: ${POOLS.grounds[ground].label}: ${POOLS.grounds[ground].page}.`,
    `- **Accent hue**: ${sector} sector, OKLCH h ${hue.min} to ${hue.max}.`,
    `- **Corners**: ${POOLS.corners[d.corners]}.`,
    `- **Density**: ${POOLS.density[d.density]}.`,
    `- **Page structure**: ${POOLS.structure[d.structure]}.`,
    `- **Signature component**: ${ref.signature}.`,
    `- **Data shown as**: ${POOLS.data[d.data]}.`,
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
