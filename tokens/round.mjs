#!/usr/bin/env node
// npm run brand:round -- <brand folder>... | --round <file.json>
// The round check (tokens/lib/round.mjs): no two brands named together may match on display type class,
// ground band and accent hue sector. A brand folder is tokens/brands/<name> in any checkout; its base/ is read from
// two folders up. A round file is { "round": ["<brand folder>", ...] }, paths relative to the file.
// Prints each brand's axes, then one line per matching pair; exits 1 on a match, 2 on a bad argument.
import fs from 'node:fs';
import path from 'node:path';
import { loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { readClasses, brandAxes, roundGate } from './lib/round.mjs';

const usage = (why) => {
  console.error(`brand:round: ${why}\nusage: node tokens/round.mjs <brand folder>... | --round <file.json>`);
  process.exit(2);
};
const args = process.argv.slice(2);
let dirs = args;
if (args[0] === '--round') {
  if (args.length !== 2) usage('--round takes one file');
  const file = path.resolve(args[1]);
  const list = JSON.parse(fs.readFileSync(file, 'utf8')).round;
  if (!Array.isArray(list)) usage(`${args[1]} has no "round" list`);
  dirs = list.map((d) => path.resolve(path.dirname(file), d));
}
dirs = dirs.map((d) => path.resolve(d));
if (dirs.length < 2) usage('name at least two brand folders');
for (const d of dirs) if (!fs.existsSync(path.join(d, 'brand.tokens.json'))) usage(`${d} is not a brand folder (no brand.tokens.json)`);

// Only generated brands are held to the anti-default gate, so a round may list nothing else.
const unmarked = dirs.map((d) => [path.basename(d), loadBrand(path.basename(d), null, path.dirname(path.dirname(d)))])
  .filter(([, b]) => b.modes[0].doc.$extensions?.['com.orrery']?.generated !== true).map(([name]) => name);
if (unmarked.length) {
  console.error(unmarked.map((n) => `brand:round: brand ${n} is not marked generated; add "generated": true under $extensions.com.orrery in tokens/brands/${n}/brand.tokens.json (npm run brand:new scaffolds it already set), or the anti-default gate skips it`).join('\n'));
  process.exit(1);
}

const classes = readClasses();
const axes = [];
for (const d of dirs) {
  const name = path.basename(d), root = path.dirname(path.dirname(d));
  const b = loadBrand(name, null, root);
  for (const m of b.modes) m.tokens = await resolve(name, m);
  axes.push(brandAxes(b, classes));
}
console.log('| Brand | Display | Type class | Ground | Accent sector |\n| --- | --- | --- | --- | --- |');
for (const a of axes) console.log(`| ${a.brand} | ${a.display} | ${a.type} | ${a.ground} (${a.mode}) | ${a.hue} |`);
const unclassified = axes.filter((a) => a.type.startsWith('unclassified'));
if (unclassified.length) console.log(`\nUnclassified display faces, compared by name only; add them to tokens/checks/classes.json: ${unclassified.map((a) => a.display).join(', ')}`);
const bad = roundGate(axes);
if (bad.length) {
  console.error('\n' + bad.join('\n'));
  process.exit(1);
}
console.log(`\nbrand:round: ${axes.length} brands, no two match on all three axes`);
