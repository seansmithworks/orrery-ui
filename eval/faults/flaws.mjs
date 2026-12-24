#!/usr/bin/env node
// The planted flaws: load, validate, apply. `node eval/faults/flaws.mjs [layer]` checks that every entry still applies to this tree
// (each `find` occurs exactly once), and changes nothing.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');
// FAULTS_SET=fresh, unseen or fourth reads another planted set beside the first one, with verdicts and results of its own: eval/faults/fresh/, unseen/, fourth/.
export const SET = path.join(HERE, process.env.FAULTS_SET ?? '');
export const LAYERS = ['primitive', 'component', 'product', 'brand', 'check'];

export function load(layers = LAYERS) {
  return layers.flatMap((layer) => {
    const file = path.join(SET, 'flaws', `${layer}.json`);
    if (!fs.existsSync(file)) return [];
    return JSON.parse(fs.readFileSync(file, 'utf8')).map((f) => {
      if (f.layer !== layer) throw new Error(`${f.id}: layer "${f.layer}" is in ${layer}.json`);
      return f;
    });
  });
}

/** The new text of every file an entry changes: Map(file -> string, or null when deleted). Throws when an edit no longer applies. */
export function plan(flaw, root = REPO) {
  const out = new Map();
  for (const e of flaw.edits) {
    const file = path.normalize(e.file);
    if (path.isAbsolute(file) || file.startsWith('..')) throw new Error(`${flaw.id}: ${e.file} is outside the repo`);
    const abs = path.join(root, file);
    const now = () => out.get(file) ?? (fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null);
    if (e.delete) { if (now() === null) throw new Error(`${flaw.id}: ${file} does not exist`); out.set(file, null); continue; }
    if (e.write !== undefined) { out.set(file, e.write); continue; }
    const text = now();
    if (text === null) throw new Error(`${flaw.id}: ${file} does not exist`);
    if (e.append !== undefined) { out.set(file, text + e.append); continue; }
    if (typeof e.find !== 'string' || typeof e.replace !== 'string') throw new Error(`${flaw.id}: ${file}: an edit is find and replace, append, write or delete`);
    const n = text.split(e.find).length - 1;
    if (n === 0 || (n > 1 && !e.all)) throw new Error(`${flaw.id}: ${file}: "${e.find.slice(0, 60)}" occurs ${n} times, expected ${e.all ? 'at least once' : 'once'}`);
    out.set(file, text.split(e.find).join(e.replace));
  }
  for (const [file, text] of out) {
    if (text !== null && fs.existsSync(path.join(root, file)) && fs.readFileSync(path.join(root, file), 'utf8') === text) throw new Error(`${flaw.id}: ${file} is unchanged by the edit`);
  }
  return out;
}

export function apply(flaw, root) {
  const files = plan(flaw, root);
  for (const [file, text] of files) {
    const abs = path.join(root, file);
    if (text === null) fs.rmSync(abs);
    else { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, text); }
  }
  return [...files.keys()];
}

/** A fingerprint of the planted set, its hosts and the runner, so results of another version are not added up with these. */
export function setHash() {
  const files = [path.relative(HERE, path.join(SET, 'flaws')), 'builds'].flatMap((d) => fs.readdirSync(path.join(HERE, d), { recursive: true }).map((f) => path.join(d, f))).filter((f) => fs.statSync(path.join(HERE, f)).isFile()).sort();
  const h = createHash('sha256');
  for (const f of [...files, 'flaws.mjs', 'run.mjs', 'score-build.mjs']) h.update(`${f}\0${fs.readFileSync(path.join(HERE, f), 'utf8')}\0`);
  return h.digest('hex').slice(0, 12);
}

/** Problems with the set as a whole, one line each. */
export function problems(flaws, root = REPO) {
  const out = [], ids = new Set();
  for (const f of flaws) {
    if (ids.has(f.id)) out.push(`${f.id}: duplicate id`);
    ids.add(f.id);
    if (!['flaw', 'control'].includes(f.kind)) out.push(`${f.id}: kind must be flaw or control`);
    for (const k of ['title', 'why']) if (!f[k]) out.push(`${f.id}: no ${k}`);
    try { plan(f, root); } catch (e) { out.push(e.message); }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const flaws = load(process.argv[2] ? [process.argv[2]] : LAYERS);
  const bad = problems(flaws);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  console.log(`${flaws.filter((f) => f.kind === 'flaw').length} flaws and ${flaws.filter((f) => f.kind === 'control').length} controls apply cleanly`);
}
