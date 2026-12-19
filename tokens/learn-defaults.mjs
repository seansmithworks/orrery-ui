#!/usr/bin/env node
// npm run brand:learn -- <folder> [--min <n>] [--write]
// Rebuilds the Claude-default list from a round of builds made without Orrery: each subfolder of <folder>
// (or each .html/.css file in it, when it has no subfolders) is one build. It reads the primary font families
// (font-family declarations, var() resolved, and Google Fonts links) and the page background (html, body or :root,
// var() resolved), then proposes every family used by at least --min builds (default 2) that the list lacks, placed by
// its class in tokens/checks/classes.json, or its generic fallback: serif to default-display, monospace to
// overused-mono, anything else to overused-sans. --write adds them to tokens/checks/defaults.json. Backgrounds are
// reported against the warm-paper band, never written: a band is a judgment, the list of names is not.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS } from './lib/source.mjs';
import { oklch, inBand } from './lib/checks.mjs';
import { readClasses, groundBand } from './lib/round.mjs';

const usage = (why) => {
  console.error(`brand:learn: ${why}\nusage: node tokens/learn-defaults.mjs <folder> [--min <n>] [--write]`);
  process.exit(2);
};
const args = process.argv.slice(2);
const write = args.includes('--write');
let min = 2;
if (args.includes('--min')) {
  min = Number(args[args.indexOf('--min') + 1]);
  if (!Number.isInteger(min) || min < 1) usage('--min needs a whole number of builds');
}
const folder = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--min');
if (!folder || !fs.existsSync(folder)) usage('name a folder of builds');

const DEFAULTS = path.join(TOKENS, 'checks/defaults.json');
const defaults = JSON.parse(fs.readFileSync(DEFAULTS, 'utf8'));
const classes = readClasses();

const textOf = (f) => {
  const t = fs.readFileSync(f, 'utf8');
  return f.endsWith('.css') ? t : t + '\n' + [...t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
};
const filesIn = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => /\.(html|css)$/.test(f) && fs.statSync(f).isFile());
const subdirs = fs.readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(folder, e.name));
const builds = subdirs.length ? subdirs.map((d) => ({ name: path.basename(d), files: filesIn(d) })) : filesIn(folder).map((f) => ({ name: path.basename(f), files: [f] }));

// Custom properties (first declaration wins), so var(--x) and var(--x, fallback) resolve.
const varsOf = (css) => {
  const vars = new Map();
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) if (!vars.has(m[1])) vars.set(m[1], m[2].trim());
  return vars;
};
const deref = (v, vars, depth = 0) => (depth > 8 ? v : v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (_, name, fb) => deref(vars.get(name) ?? fb ?? '', vars, depth + 1)));
const stack = (v) => v.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
const GENERIC = ['serif', 'sans-serif', 'monospace', 'cursive', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'inherit', 'initial'];

function parseColor(v) {
  v = v.trim().toLowerCase();
  let m;
  if ((m = v.match(/#([0-9a-f]{3,8})\b/))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  }
  if ((m = v.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/))) return [m[1], m[2], m[3]].map((x) => +x / 255);
  return null;
}

const seen = new Map(); // family -> { builds:Set, generic }
const grounds = [];
for (const b of builds) {
  const css = b.files.map(textOf).join('\n');
  const vars = varsOf(css);
  const families = new Map();
  for (const m of css.matchAll(/font-family\s*:\s*([^;}"]+)/g)) {
    const s = stack(deref(m[1], vars));
    const primary = s.find((f) => !GENERIC.includes(f));
    if (primary) families.set(primary, s.find((f) => ['serif', 'sans-serif', 'monospace'].includes(f)) ?? null);
  }
  for (const m of css.matchAll(/fonts\.googleapis\.com\/css2\?([^"')\s]+)/g)) {
    for (const f of m[1].split('&').filter((p) => p.startsWith('family=')).map((p) => decodeURIComponent(p.slice(7).split(':')[0]).replace(/\+/g, ' '))) if (!families.has(f)) families.set(f, null);
  }
  for (const [f, generic] of families) {
    const e = seen.get(f) ?? { builds: new Set(), generic };
    e.builds.add(b.name);
    e.generic ??= generic;
    seen.set(f, e);
  }
  let bg = null;
  for (const m of css.matchAll(/(^|[}\s,])(html|body|:root)\s*(?:,[^{]*)?\{([^}]*)\}/g)) {
    const d = m[3].match(/background(?:-color)?\s*:\s*([^;}]+)/);
    if (d && (bg = parseColor(deref(d[1], vars)))) break;
  }
  grounds.push({ build: b.name, bg });
}

const tellOf = (family, generic) => {
  const cls = Object.entries(classes.type).find(([, c]) => c.families.some((x) => x.toLowerCase() === family.toLowerCase()));
  const g = cls?.[1].generic ?? generic;
  return g === 'serif' ? 'default-display' : g === 'monospace' ? 'overused-mono' : 'overused-sans';
};
const listed = (family) => defaults.tells.some((t) => t.kind === 'font' && t.families.some((x) => x.toLowerCase() === family.toLowerCase()));
// A system face is what the platform draws, not a choice; it is never proposed.
const system = (family) => classes.type.system.families.some((x) => x.toLowerCase() === family.toLowerCase());
const proposals = [...seen].filter(([f, e]) => e.builds.size >= min && !listed(f) && !system(f)).map(([f, e]) => ({ family: f, tell: tellOf(f, e.generic), builds: [...e.builds].sort() }));

console.log(`# Defaults learned from ${builds.length} builds in ${folder}\n`);
console.log('## Families\n\n| Family | Builds | In defaults.json |\n| --- | --- | --- |');
for (const [f, e] of [...seen].sort((a, b) => b[1].builds.size - a[1].builds.size || a[0].localeCompare(b[0]))) console.log(`| ${f} | ${e.builds.size} | ${listed(f) ? 'yes' : system(f) ? 'system face' : e.builds.size >= min ? `proposed: ${tellOf(f, e.generic)}` : 'no'} |`);
const paper = defaults.tells.find((t) => t.id === 'warm-paper-ground');
console.log('\n## Page grounds\n\n| Build | OKLCH | Band | Warm paper |\n| --- | --- | --- | --- |');
for (const g of grounds) {
  if (!g.bg) { console.log(`| ${g.build} | not found | | |`); continue; }
  const c = oklch(g.bg);
  console.log(`| ${g.build} | ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(1)} | ${groundBand(classes, c)} | ${inBand(c, paper.oklch) ? 'inside' : 'outside'} |`);
}
if (!proposals.length) { console.log(`\nNo family used by ${min} or more builds is missing from tokens/checks/defaults.json.`); process.exit(0); }
console.log(`\n## ${write ? 'Added' : 'Proposed (run with --write to add)'}\n`);
for (const p of proposals) console.log(`- ${p.family} to ${p.tell} (${p.builds.join(', ')})`);
if (write) {
  for (const p of proposals) defaults.tells.find((t) => t.id === p.tell).families.push(p.family);
  fs.writeFileSync(DEFAULTS, JSON.stringify(defaults, null, 2) + '\n');
}
