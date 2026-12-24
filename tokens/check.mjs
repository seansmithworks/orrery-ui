#!/usr/bin/env node
// npm run tokens:check [-- --snapshot <dir>]: rebuild into a temp dir, then seven gates.
//   1. drift: the rebuild equals the committed tokens/generated/.
//   2. snapshot: the generated contract tokens.json deep-equals <snapshot>/tokens.json.
//   3. head.py: each generated CSS file declares the same tokens as head.py's output, with no brand and for every client brand.
//   4. rules: tokens/rules/rules.json is sound (every rule has a check that resolves and is tested, or a stated reason).
//   5. DESIGN.md: every variable, token path and export it names exists, and it states no literal color, px or ms value (tokens/lib/designmd.mjs).
//   6. DESIGN.md and the registry name the same rules, in the same layer (designRulesGate, same file).
//   7. every brand folder is what its own files say: its description, the notes on its tokens (tokens/lib/notes.mjs), a current page that shows, a signature that carries its origin (tokens/lib/described.mjs).
// --snapshot defaults to artifact/snapshot, the folder head.py reads.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO, TOKENS, loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { brandsGate } from './lib/described.mjs';
import { snapshotGate, cssGate, headOutput, driftGate } from './lib/gates.mjs';
import { readRules, ruleProblems } from './rules/registry.mjs';
import { designMdGate, designRulesGate } from './lib/designmd.mjs';

const args = process.argv.slice(2);
let snapshot = path.join(REPO, 'artifact/snapshot');
if (args.length) {
  if (args.length !== 2 || args[0] !== '--snapshot') {
    console.error('usage: node tokens/check.mjs [--snapshot <dir>]');
    process.exit(2);
  }
  snapshot = path.resolve(args[1]);
}
const rel = (f) => path.relative(REPO, f);

const committed = path.join(TOKENS, 'generated');
const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-tokens-'));

const drift = [];
const gates = [];
try {
  execFileSync(process.execPath, [path.join(TOKENS, 'build.mjs'), '--out', fresh], { stdio: ['ignore', 'ignore', 'inherit'] });
  drift.push(...driftGate(committed, fresh));

  const snapshotFile = path.join(snapshot, 'tokens.json');
  const contract = JSON.parse(fs.readFileSync(path.join(fresh, 'tokens.json'), 'utf8'));
  gates.push(snapshotGate(contract, JSON.parse(fs.readFileSync(snapshotFile, 'utf8')), rel(snapshotFile)));

  const brandDir = path.join(REPO, 'artifact/brands');
  const brandFiles = fs.readdirSync(brandDir).filter((f) => f.endsWith('.tokens.json')).sort().map((f) => path.join(brandDir, f));
  for (const brandFile of [null, ...brandFiles]) {
    const name = brandFile ? JSON.parse(fs.readFileSync(brandFile, 'utf8')).$extensions['com.orrery'].name : 'orrery';
    const label = `artifact/head.py${brandFile ? ` --brand ${rel(brandFile)}` : ''}`;
    gates.push(cssGate(fs.readFileSync(path.join(fresh, 'css', `${name}.css`), 'utf8'), headOutput(snapshot, brandFile), `tokens/generated/css/${name}.css`, label));
  }
} catch (e) {
  gates.push(`check failed: ${e.message.split('\n')[0]}`);
} finally {
  fs.rmSync(fresh, { recursive: true, force: true });
}

const brands = fs.readdirSync(path.join(TOKENS, 'brands')).filter((d) => fs.existsSync(path.join(TOKENS, 'brands', d, 'brand.tokens.json'))).sort();
const described = await brandsGate(brands, async (name) => {
  const read = (file) => { const f = path.join(TOKENS, 'brands', name, file); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
  const { modes } = loadBrand(name);
  for (const m of modes) m.tokens = await resolve(name, m);
  return { description: read('brand.tokens.json').$description, elevation: read('elevation.tokens.json')?.$description, modes, signature: read('signature.json') };
});

const registry = readRules();
const designMd = path.join(REPO, 'DESIGN.md');
const designProblems = [];
if (fs.existsSync(designMd)) {
  const text = fs.readFileSync(designMd, 'utf8');
  designProblems.push(...designMdGate(text), ...(Array.isArray(registry.rules) ? designRulesGate(text, registry.rules) : []));
} else designProblems.push('DESIGN.md is missing; it is the source of truth for design decisions and names the tokens');

const bad = [...drift, ...gates.filter(Boolean), ...described, ...ruleProblems(), ...designProblems];
if (bad.length) {
  console.error(bad.join('\n') + (drift.length ? '\nRun npm run tokens:build and commit tokens/generated/.' : ''));
  process.exit(1);
}
console.log('tokens:check: tokens/generated/ matches the source, the Artifact snapshot and head.py; the rules registry is sound; DESIGN.md names only what exists, states no values and agrees with the registry; every brand is as its files describe it');
