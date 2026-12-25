#!/usr/bin/env node
// npm run tokens:build [-- --out <dir>]
// Source: tokens/ (DTCG). Outputs: the Artifact contract tokens.json, CSS per brand, one Swift file.
// Client brands (artifact/brands/*.tokens.json) pass through head.py, the single brand gate.
// The build prunes its output folder, so it only writes into a folder that is missing, empty, or a previous build (marked by MARKER).
import fs from 'node:fs';
import path from 'node:path';
import { REPO, TOKENS, loadBrand, brandOverlay } from './lib/source.mjs';
import { contract, css, swift, themeSwift } from './lib/emit.mjs';
import { resolve } from './lib/resolve.mjs';
import { colorGate, themeGate } from './lib/gates.mjs';
import { systemGate, neutralGate, systemCss, systemSwift, motionModule } from './lib/system.mjs';
import { checker } from './lib/checks.mjs';
import { fontFallbackGate, modeGroundGate, ringGate, measureGate, trackingGate, navMarkGate, kitScaleGate, radiusCapGate, stepNameGate, stepLineHeightGate } from './lib/limits.mjs';
import { irisBridgeGate, irisBridgeCss } from './lib/bridge.mjs';
import { signatureGate, gridCharacter } from './lib/signature.mjs';
import { gridGate } from './lib/grid.mjs';
import { deriveGround, groundGate, measureGround } from './lib/ground.mjs';

const usage = (why) => {
  console.error(`tokens:build: ${why}\nusage: node tokens/build.mjs [--out <dir>]`);
  process.exit(2);
};
const refuse = (why) => {
  console.error(`tokens:build: ${why}`);
  process.exit(2);
};
const args = process.argv.slice(2);
const generated = path.join(TOKENS, 'generated');
let out = generated;
if (args.includes('--out')) {
  const v = args[args.indexOf('--out') + 1];
  if (v === undefined || v.startsWith('--')) usage('--out needs a folder');
  out = path.resolve(v);
}
// --source <dir>: read base/ and brands/ from another folder (the gate tests seed bad tokens this way).
let source = TOKENS;
if (args.includes('--source')) {
  const v = args[args.indexOf('--source') + 1];
  if (v === undefined || v.startsWith('--')) usage('--source needs a folder');
  source = path.resolve(v);
}
// Resolve symlinks so a link cannot hide where the folder really is; a missing tail is resolved against its nearest existing parent.
const real = (p) => {
  const tail = [];
  let cur = p;
  while (!fs.existsSync(cur)) {
    tail.unshift(path.basename(cur));
    cur = path.dirname(cur);
  }
  return path.join(fs.realpathSync(cur), ...tail);
};
const inside = (parent, child) => !path.relative(parent, child).startsWith('..') && !path.isAbsolute(path.relative(parent, child));
const MARKER = '.orrery-tokens-build';
const realOut = real(out);
if (realOut !== real(generated)) {
  if (inside(realOut, real(REPO)) || inside(real(REPO), realOut)) refuse(`--out ${out} overlaps the repo; use tokens/generated or a folder outside the repo`);
  // Only a missing, empty, or previously built folder may be pruned; anything else is the user's.
  if (fs.existsSync(realOut) && fs.readdirSync(realOut).length && !fs.existsSync(path.join(realOut, MARKER))) refuse(`--out ${out} is not empty and is not a previous token build; use a missing or empty folder`);
}

const checks = checker(source);
const locked = checks.locks();
if (locked.length) {
  console.error(locked.join('\n'));
  process.exit(1);
}

async function build(brand, overlay) {
  const b = loadBrand(brand, overlay, source);
  const bad = [...(overlay ? [] : checks.overrides(brand)), ...checks.source(b)];
  const character = overlay ? undefined : gridCharacter(path.join(source, 'brands', brand));
  for (const m of bad.length ? [] : b.modes) {
    m.tokens = await resolve(brand, m);
    bad.push(...colorGate(m.tokens, `brand ${b.name}, mode ${m.id}`), ...checks.contrast(b, m));
    bad.push(...systemGate(m.tokens, m.doc, `brand ${b.name}, mode ${m.id}`));
    // The limits the source states about itself (tokens/lib/limits.mjs), each waivable by its rule id.
    const where = `brand ${b.name}, mode ${m.id}`;
    bad.push(...gridGate(m.tokens, where, character));
    const limits = {
      'font-fallback': fontFallbackGate(m.tokens, m.doc.font?.$extensions?.['com.orrery']?.fonts ?? [], where),
      'focus-ring-width': ringGate(m.tokens, checks.hairline, where),
      'current-page-marked': navMarkGate(m.tokens, where),
      'kit-hook-scale': kitScaleGate(m.tokens, checks.base, where),
    };
    // Brand orrery itself, not a client brand layered on it (overlay) and not another brand folder.
    if (!overlay && brand === 'orrery') {
      bad.push(...neutralGate(m.tokens, where));
      Object.assign(limits, { 'measure-unit': measureGate(m.tokens, where), 'tracking-floor': trackingGate(m.tokens, where), 'radius-cap': radiusCapGate(m.tokens, where), 'step-name': stepNameGate(m.tokens, where), 'step-line-height': stepLineHeightGate(m.tokens, where) });
    }
    // The colored ground is written into <brand>.system.css, which a client brand has none of.
    if (!overlay) {
      m.ground = deriveGround(m.tokens);
      Object.assign(limits, { 'colored-ground': groundGate(m.tokens, m.ground, where) });
      if (m.ground) checks.ground(b, m, measureGround(m.ground));
    }
    for (const [check, lines] of Object.entries(limits)) bad.push(...checks.waive(b, m, check, lines));
    // Status roles, on brand folders only: a client brand (overlay) sets only its accent and cannot declare opt-outs.
    if (!overlay) bad.push(...checks.status(b, m));
  }
  // The two grounds of a brand with a light and a dark mode, read together once both are resolved.
  if (b.modes.every((m) => m.tokens)) {
    const cross = { 'mode-ground': modeGroundGate(b.modes, `brand ${b.name}`) };
    for (const [check, lines] of Object.entries(cross)) {
      const left = b.modes.map((m) => checks.waive(b, m, check, lines)); // an opt-out in either mode waives it
      if (left.every((l) => l.length)) bad.push(...left[0]);
    }
  }
  // Anti-default tells, on brand folders only: a client brand (overlay) sets three slots and cannot declare opt-outs.
  if (!overlay && b.modes.every((m) => m.tokens)) bad.push(...checks.defaults(b));
  // The signature layer (tokens/lib/signature.mjs), on brand folders only: required for generated brands, checked wherever present.
  if (!overlay) bad.push(...signatureGate(path.join(source, 'brands', brand), b.name, b.modes[0].doc.$extensions?.['com.orrery']?.generated));
  if (bad.length) {
    console.error(bad.join('\n'));
    process.exit(1);
  }
  return b;
}

const files = new Map();
const write = (rel, text) => files.set(rel, text);
write(MARKER, 'Written by npm run tokens:build. A folder with this file may be pruned by the next build.\n');

const orrery = await build('orrery');
// The Iris bridge (opt-in): mapping from bridges/iris.json; a --source folder without one uses the repo's.
const bridgeFile = path.join(fs.existsSync(path.join(source, 'bridges')) ? source : TOKENS, 'bridges/iris.json');
const bridge = JSON.parse(fs.readFileSync(bridgeFile, 'utf8')).map;
const light = orrery.modes.find((m) => m.id === 'light');
const badBridge = irisBridgeGate(bridge, light.tokens, fs.readFileSync(path.join(REPO, 'README.md'), 'utf8'), fs.readFileSync(path.join(REPO, 'src/styles.module.css'), 'utf8'), `brand ${orrery.name}, mode light`);
if (badBridge.length) {
  console.error(badBridge.join('\n'));
  process.exit(1);
}
const shape = contract(orrery.modes);
write('tokens.json', JSON.stringify(shape, null, 2) + '\n');
write(`css/${orrery.name}.css`, css(orrery.modes, orrery.name));
write(`css/${orrery.name}.system.css`, systemCss(orrery.modes, orrery.name));
write(`css/${orrery.name}.iris.css`, irisBridgeCss(bridge, orrery.name));
write('js/orrery.motion.mjs', motionModule(orrery.modes[0].doc));

const brands = [orrery];
const clientDir = path.join(REPO, 'artifact/brands');
for (const f of fs.readdirSync(clientDir).filter((f) => f.endsWith('.tokens.json')).sort()) {
  const b = await build('orrery', brandOverlay(path.join(clientDir, f), shape));
  write(`css/${b.name}.css`, css(b.modes, b.name));
  brands.push(b);
}
write('swift/OrreryTokens.swift', swift(brands) + systemSwift(brands));
// Any other brand folder: checked, then written as its own CSS and system CSS. It stays out of
// the Artifact contract (tokens.json, head.py) and out of OrreryTokens.swift, which needs a light and a dark mode.
const folderBrands = [];
for (const name of checks.brands) {
  if (name === 'orrery') continue;
  const b = await build(name);
  write(`css/${b.name}.css`, css(b.modes, b.name));
  write(`css/${b.name}.system.css`, systemCss(b.modes, b.name));
  folderBrands.push(b);
}
// OrreryTheme.swift: every brand, folder brands and client brands, as one Swift value each.
const roles = Object.keys(JSON.parse(fs.readFileSync(path.join(source, 'base/roles.tokens.json'), 'utf8')).color).filter((k) => !k.startsWith('$'));
const themeBrands = [orrery, ...folderBrands, ...brands.slice(1)];
const badTheme = themeBrands.flatMap((b) => themeGate(b.modes, b.name));
if (badTheme.length) {
  console.error(badTheme.join('\n'));
  process.exit(1);
}
write('swift/OrreryTheme.swift', themeSwift(themeBrands, roles));
write('checks.md', checks.report());

// Everything built: now clear what is stale, then write. A failed build above leaves the folder untouched.
if (fs.existsSync(out)) {
  for (const e of fs.readdirSync(out, { recursive: true, withFileTypes: true })) {
    const f = path.join(e.parentPath, e.name);
    if (!e.isDirectory() && !files.has(path.relative(out, f))) fs.rmSync(f);
  }
  const dirs = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(e.parentPath, e.name));
  for (const d of dirs.sort().reverse()) if (!fs.readdirSync(d).length) fs.rmdirSync(d);
}
for (const [rel, text] of files) {
  const f = path.join(out, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}
console.log([...files.keys()].map((rel) => path.relative(REPO, path.join(out, rel))).join('\n'));
