#!/usr/bin/env node
// npm run brand:new -- <name> --seed <n> --product "<one line>"
// For a brand a person already has, from their app's folder: node <orrery-ui>/tokens/new-brand.mjs --mine --help
// Scaffolds tokens/brands/<name>/: brand.tokens.json (marked generated, so the anti-default gate runs on it),
// elevation.tokens.json, modes/light.tokens.json, signature.json and seed.md (the seed card). Every font and color the builder must
// choose is a placeholder, and so is every signature move and the reference signature it draws from; tokens:build fails, naming
// each one, until it is replaced (tokens/lib/checks.mjs, PLACEHOLDER_*; tokens/lib/signature.mjs, PLACEHOLDER_TEXT). The
// signature's composition axes are written as the seed card proposes them, and the base grid (the kit.layout-* tokens) in that
// composition's grid character and density, so the brand's first screen already sits on it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKENS } from './lib/source.mjs';
import { PLACEHOLDER_COLOR, PLACEHOLDER_FONT, leafPaths } from './lib/checks.mjs';
import { PLACEHOLDER_TEXT, SIGNATURE_FILE } from './lib/signature.mjs';
import { gridTokens } from './lib/grid.mjs';
import { card, composition, draw } from './seed.mjs';
import { mineCli, USAGE as MINE } from './lib/mine.mjs';

const write = (file, doc) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc, null, 2) + '\n');
};

/** Writes the scaffold into `<root>/brands/<name>/`. Returns the folder. Throws with a reason on a bad name or an existing folder. */
export function scaffold(name, seed, product, root = TOKENS) {
  if (!/^[a-z][a-z0-9-]*$/.test(name ?? '')) throw new Error('the brand name must be lowercase letters, digits and hyphens, starting with a letter');
  const dir = path.join(root, 'brands', name);
  if (fs.existsSync(dir)) throw new Error(`${path.relative(process.cwd(), dir)} already exists`);
  const d = draw(seed, product), comp = composition(d);
  const roles = leafPaths(JSON.parse(fs.readFileSync(path.join(root, 'base/roles.tokens.json'), 'utf8')).color).map((p) => p.split('.').at(-1));
  const placeholderFont = (slot) => ({ $value: [`${PLACEHOLDER_FONT}${slot}`, slot === 'mono' ? 'monospace' : 'sans-serif'] });
  write(path.join(dir, 'brand.tokens.json'), {
    $description: `Brand ${name}: generated from seed ${seed}. Replace every placeholder (fonts, colors) from seed.md and docs/plans/lineup/brand-brief.md, then say in a line what this brand is.`,
    $extensions: { 'com.orrery': { name, modes: ['light'], unlocked: ['*'], generated: true } },
    font: { $type: 'fontFamily', $extensions: { 'com.orrery': { fonts: [] } }, sans: placeholderFont('sans'), mono: placeholderFont('mono') },
    kit: { $description: `The base grid, ${comp.grid} and ${comp.density} (signature.json, composition). Change it here and there together.`, ...gridTokens(comp) },
  });
  write(path.join(dir, 'elevation.tokens.json'), {
    $description: `Brand ${name} draws elevation as fill plus hairline; change it from seed.md if the reference calls for another.`,
    elevation: {
      'level-0': { $extensions: { 'com.orrery': { draw: 'fill' } }, fill: { $type: 'color', $value: '{color.page}' } },
      ...Object.fromEntries([1, 2].map((n) => [`level-${n}`, {
        $extensions: { 'com.orrery': { draw: 'hairline' } },
        fill: { $type: 'color', $value: `{color.layer-${n}}` },
        line: { $type: 'color', $value: '{color.line}' },
        'line-width': { $type: 'dimension', $value: '{border.line-width}' },
      }])),
    },
  });
  write(path.join(dir, 'modes/light.tokens.json'), {
    $extensions: { 'com.orrery': { mode: { id: 'light', name: 'Light' } } },
    color: { $type: 'color', ...Object.fromEntries(roles.map((r) => [r, { $value: PLACEHOLDER_COLOR }])) },
  });
  const move = (n) => ({
    name: `${PLACEHOLDER_TEXT} move ${n}: a short name`,
    what: `${PLACEHOLDER_TEXT} what it is, in one concrete sentence${n === 1 ? ', drawn from the signature component you picked' : ''}`,
    where: 'both',
    see: `${PLACEHOLDER_TEXT} how a reviewer can see it in a screenshot of each screen it appears on`,
  });
  write(path.join(dir, SIGNATURE_FILE), {
    origin: { reference: d.ref.id, signature: `${PLACEHOLDER_TEXT} one of: ${d.signatures.join('; ')}` },
    moves: [move(1), move(2)],
    composition: comp,
  });
  write(path.join(dir, 'seed.md'), card(seed, product) + '\n');
  return dir;
}

const run = process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
// --mine: a person's own brand from a few answers, in their app (lib/mine.mjs). Nothing below applies to it.
if (run && process.argv.includes('--mine')) mineCli(process.argv.slice(2));
else if (run) {
  const args = process.argv.slice(2);
  const USAGE = 'usage: node tokens/new-brand.mjs <name> --seed <n> --product "<one line>"';
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`${MINE}\n\nA new brand of this repo, with placeholders to fill in:\n\n  ${USAGE.replace('usage: ', '')}`);
    process.exit(0);
  }
  const usage = (why) => {
    console.error(`brand:new: ${why}\n${USAGE}`);
    process.exit(2);
  };
  const [name, ...rest] = args;
  if (!name || name.startsWith('--')) usage('name the brand first');
  const value = (flag) => {
    const i = rest.indexOf(flag);
    if (i === -1) usage(`${flag} is required`);
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) usage(`${flag} needs a value`);
    return v;
  };
  for (let i = 0; i < rest.length; i += 2) if (!['--seed', '--product', '--into'].includes(rest[i])) usage(`unknown argument ${rest[i]}`);
  const seed = value('--seed'), product = value('--product');
  if (!/^\d+$/.test(seed)) usage('--seed needs a whole number');
  const into = rest.includes('--into') ? path.resolve(value('--into')) : TOKENS; // --into: a folder holding base/ and brands/ (the tests use it)
  try {
    const dir = scaffold(name, Number(seed), product, into);
    console.log(`brand:new: wrote ${path.relative(process.cwd(), dir)} (brand.tokens.json, elevation.tokens.json, modes/light.tokens.json, signature.json, seed.md), marked generated.\nnpm run tokens:build fails, naming each placeholder, until every font, color and signature move is replaced. Next: read seed.md and docs/plans/lineup/brand-brief.md.`);
  } catch (e) {
    console.error(`brand:new: ${e.message}`);
    process.exit(1);
  }
}
