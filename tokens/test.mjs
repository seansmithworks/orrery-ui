#!/usr/bin/env node
// node tokens/test.mjs: every tokens gate passes on the real tree and fails on a seeded bad input.
// Seeds live in temp folders; nothing in the repo is changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS, loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { colorGate, snapshotGate, cssGate, headOutput, themeGate } from './lib/gates.mjs';
import { irisBridgeGate } from './lib/bridge.mjs';
import { KIT_RANGE, systemCss, systemGate } from './lib/system.mjs';
import { checkTests } from './test-checks.mjs';
import { ruleTests } from './rules/test-rules.mjs';
import { ciTests } from './test-ci.mjs';
import { describedTests } from './test-described.mjs';
import { groundTests } from './test-ground.mjs';
import { spreadTests } from './test-spread.mjs';
import { promiseTests } from './test-promises.mjs';

const SNAPSHOT = path.join(REPO, 'artifact/snapshot');
const BRAND = path.join(REPO, 'artifact/brands/example.tokens.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-tokens-test-'));
const run = (script, ...args) => spawnSync(process.execPath, [path.join(TOKENS, script), ...args], { encoding: 'utf8' });

// A copy of the Artifact snapshot with one change to tokens.json.
function seededSnapshot(name, change) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir);
  fs.copyFileSync(path.join(SNAPSHOT, 'bundle.css'), path.join(dir, 'bundle.css'));
  const tok = JSON.parse(fs.readFileSync(path.join(SNAPSHOT, 'tokens.json'), 'utf8'));
  change(tok);
  fs.writeFileSync(path.join(dir, 'tokens.json'), JSON.stringify(tok));
  return dir;
}

// A copy of the token source (base/ and brands/) with one text change in one file.
function seededSource(name, file, from, to) {
  const src = path.join(tmp, name);
  fs.cpSync(path.join(TOKENS, 'base'), path.join(src, 'base'), { recursive: true });
  fs.cpSync(path.join(TOKENS, 'brands'), path.join(src, 'brands'), { recursive: true });
  const text = fs.readFileSync(path.join(src, file), 'utf8');
  assert.equal(text.split(from).length, 2, `${file} should hold ${from} exactly once`);
  fs.writeFileSync(path.join(src, file), text.replace(from, to));
  return src;
}

// A copy of the token source with the Iris bridge mapping edited.
function seededBridge(name, change) {
  const src = path.join(tmp, name);
  for (const d of ['base', 'brands', 'bridges']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
  const file = path.join(src, 'bridges/iris.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  change(doc.map);
  fs.writeFileSync(file, JSON.stringify(doc, null, 2));
  return src;
}

// The files the registry's checks point at, which its self-check looks for.
const readRules = () => JSON.parse(fs.readFileSync(path.join(TOKENS, 'rules/rules.json'), 'utf8'));
const readRefs = () => readRules().map((r) => r.check).filter((c) => c?.kind === 'test').map((c) => c.ref);

const tests = {
  'real tree: tokens:check passes'() {
    const r = run('check.mjs');
    assert.equal(r.status, 0, r.stderr);
  },

  '[artifact-contract-matches] snapshotGate: snapshot gate: a changed snapshot value fails, naming the key'() {
    // usage text is in the contract but not in the CSS, so only this gate may fail.
    const r = run('check.mjs', '--snapshot', seededSnapshot('usage', (tok) => { tok.color.tokens[0].usage += ' (seeded)'; }));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^snapshot mismatch: tokens\/generated\/tokens\.json vs .*tokens\.json: first difference at color\.tokens\.0\.usage: /m);
    assert.doesNotMatch(r.stderr, /head\.py mismatch/);
  },

  'snapshotGate: a key only one side has, a list of another length and a value of another type are each a difference, whichever side has it'() {
    const says = (a, b) => snapshotGate(a, b, 'f') ?? null;
    assert.equal(says({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] }), null);
    assert.match(says({ a: 1 }, { a: 1, b: 2 }), /first difference at b: generated missing, snapshot 2$/);
    assert.match(says({ a: 1, b: 2 }, { a: 1 }), /first difference at b: generated 2, snapshot missing$/);
    assert.match(says({ a: [1] }, { a: [1, 2] }), /first difference at a\.1: generated missing, snapshot 2$/);
    assert.match(says({ a: { 0: 1 } }, { a: [1] }), /first difference at a: /);
    assert.match(says({ a: '1' }, { a: 1 }), /first difference at a: /);
  },

  'head.py gate: a changed color fails with no brand and with the brand, naming the declaration'() {
    const r = run('check.mjs', '--snapshot', seededSnapshot('page', (tok) => { tok.color.tokens.find((t) => t.name === 'page').value.light = '#fffffe'; }));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^head\.py mismatch: tokens\/generated\/css\/orrery\.css vs artifact\/head\.py: first difference at :root \| --page: generated "#ffffff", head\.py "#fffffe"$/m);
    assert.match(r.stderr, /^head\.py mismatch: tokens\/generated\/css\/northwind-kiln\.css vs artifact\/head\.py --brand artifact\/brands\/example\.tokens\.json: first difference at :root \| --page: /m);
  },

  'tokens:check: a build that fails, a stale generated file, a broken registry and a bad DESIGN.md each fail the command itself, naming why, and nothing else passes in their place'() {
    // The gates are tested on their own elsewhere. This runs the command in a copy of the repo, so a gate whose result it drops shows.
    const root = path.join(tmp, 'check-root');
    const copy = ['tokens', 'artifact', 'src', 'kit', 'scripts', 'DESIGN.md', 'README.md', ...new Set(readRefs())];
    for (const p of copy) if (!fs.existsSync(path.join(root, p))) fs.cpSync(path.join(REPO, p), path.join(root, p), { recursive: true });
    fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'dir');
    const check = () => spawnSync(process.execPath, [path.join(root, 'tokens/check.mjs')], { encoding: 'utf8' });
    const clean = check();
    assert.equal(clean.status, 0, clean.stderr);
    assert.match(clean.stdout, /^tokens:check: /);
    const seed = (file, change, expected) => {
      const f = path.join(root, file), was = fs.readFileSync(f, 'utf8'), now = change(was);
      assert.notEqual(now, was, `${file}: the seed changed nothing`);
      fs.writeFileSync(f, now);
      try {
        const r = check();
        assert.equal(r.status, 1, `${file}: exit ${r.status}, ${r.stdout}`);
        assert.equal(r.stdout, '', `${file}: a failing run still printed its all clear`);
        assert.match(r.stderr, expected);
      } finally { fs.writeFileSync(f, was); }
    };
    const json = (change) => (t) => { const d = JSON.parse(t); change(d); return JSON.stringify(d, null, 2); };
    // The build stops on a gate of its own, then crashes outright: both have to reach the exit code.
    const mode = fs.readdirSync(path.join(TOKENS, 'brands/orrery/modes'))[0], color = (d) => Object.keys(d.color).find((k) => !k.startsWith('$'));
    seed(`tokens/brands/orrery/modes/${mode}`, json((d) => { delete d.color[color(d)]; }), /^check failed: Command failed: .*build\.mjs/m);
    seed('tokens/build.mjs', (t) => t.replace(/^(?:#!.*\n)?/, (first) => `${first}throw new Error("seeded");\n`), /^check failed: /m);
    seed('tokens/generated/checks.md', (t) => `${t}\nedited by hand\n`, /^differs from source: tokens\/generated\/checks\.md$/m);
    seed('artifact/snapshot/tokens.json', () => 'not json', /^check failed: /m);
    seed('artifact/head.py', (t) => `raise SystemExit("seeded")\n${t}`, /^check failed: /m);
    // Each fault is in a rule or a line of its own, or in whichever rule is there today, so no wording of either file is relied on.
    const own = { id: 'seeded-rule', layer: 'floor', statement: 'Seeded.', applies: ['source'], check: null, reason: { kind: 'judgment', text: 'Seeded.' } };
    const tested = readRules().find((r) => r.check?.test?.startsWith(`[${r.id}] `)).id;
    const without = (d) => d.splice(d.findIndex((r) => r.id === tested), 1);
    seed('tokens/rules/rules.json', json((d) => { d.push({ ...own, layer: 'neither', unnamed: 'Seeded.' }); }), /^rules registry: seeded-rule has layer "neither"/m);
    seed('tokens/rules/rules.json', json(without), new RegExp(`^rules registry: a seeded test is titled \\[${tested}\\]`, 'm'));
    seed('tokens/rules/rules.json', json((d) => { d.push(own); }), /^rules registry: seeded-rule is not named in DESIGN\.md/m);
    seed('DESIGN.md', (t) => `${t}\n\nA \`--no-such-variable\`.\n`, /^DESIGN\.md:\d+: `--no-such-variable` is not defined/m);
    seed('DESIGN.md', (t) => `${t}\n\nA line. Rule: \`no-such-rule\`.\n`, /^DESIGN\.md:\d+: rule `no-such-rule` is not in tokens\/rules\/rules\.json/m);
    fs.renameSync(path.join(root, 'DESIGN.md'), path.join(root, 'moved.md'));
    const gone = check();
    assert.equal(gone.status, 1, gone.stdout);
    assert.match(gone.stderr, /^DESIGN\.md is missing;/m);
    for (const args of [['--snapshot'], ['--fast'], ['--snapshot', 'a', 'b']]) assert.equal(run('check.mjs', ...args).status, 2, args.join(' '));
  },

  '[head-py-matches] cssGate: head.py gate alone: generated CSS that drifts from head.py fails while the snapshot gate passes'() {
    const contract = JSON.parse(fs.readFileSync(path.join(TOKENS, 'generated/tokens.json'), 'utf8'));
    assert.equal(snapshotGate(contract, JSON.parse(fs.readFileSync(path.join(SNAPSHOT, 'tokens.json'), 'utf8')), 'artifact/snapshot/tokens.json'), null);
    for (const [name, brand] of [['orrery', null], ['northwind-kiln', BRAND]]) {
      const css = fs.readFileSync(path.join(TOKENS, `generated/css/${name}.css`), 'utf8');
      const head = headOutput(SNAPSHOT, brand);
      assert.equal(cssGate(css, head, `css/${name}.css`, 'head.py'), null);
      const changed = cssGate(css.replace('--space-8: 8px;', '--space-8: 9px;'), head, `css/${name}.css`, 'head.py');
      assert.match(changed, /first difference at :root \| --space-8: generated "9px", head\.py "8px"$/);
      const dropped = cssGate(css.replace('  --radius-panel: 10px;\n', ''), head, `css/${name}.css`, 'head.py');
      assert.match(dropped, /first difference at :root \| --radius-panel: generated missing, head\.py "10px"$/);
      const added = cssGate(css, head.replace('--space-8: 8px;', ''), `css/${name}.css`, 'head.py');
      assert.match(added, /first difference at :root \| --space-8: generated "8px", head\.py missing$/);
    }
    // Two empty files agree on nothing, and that is not a pass.
    assert.match(cssGate('', '', 'css/x.css', 'head.py'), /: no token declarations found$/);
  },

  '[hex-matches-components] colorGate: color gate: hex and components that disagree fail, naming the token'() {
    const srgb = (components, hex) => ({ colorSpace: 'srgb', components, hex });
    const shadow = (color) => [{ color, offsetX: { value: 0, unit: 'px' }, offsetY: { value: 1, unit: 'px' }, blur: { value: 2, unit: 'px' }, spread: { value: 0, unit: 'px' } }];
    assert.deepEqual(colorGate({ 'color.accent': { type: 'color', value: srgb([0.1216, 0.3725, 0.5451], '#1F5F8B') }, 'shadow.lift': { type: 'shadow', value: shadow({ colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.05 }) } }, 'test'), []);
    const bad = colorGate({ 'color.accent': { type: 'color', value: srgb([1, 0, 0], '#00ff00') }, 'shadow.lift': { type: 'shadow', value: shadow(srgb([0, 0, 0], '#000001')) } }, 'brand orrery, mode light');
    assert.equal(bad.length, 2);
    assert.match(bad[0], /^color mismatch: color\.accent \(brand orrery, mode light\): hex #00ff00 does not match components \[1,0,0\] \(#ff0000\)$/);
    assert.match(bad[1], /^color mismatch: shadow\.lift /);
  },

  'build: exits 1 and writes nothing when a color in the source has a hex that disagrees with its components'() {
    const src = path.join(tmp, 'bad-source');
    fs.cpSync(path.join(TOKENS, 'base'), path.join(src, 'base'), { recursive: true });
    fs.cpSync(path.join(TOKENS, 'brands'), path.join(src, 'brands'), { recursive: true });
    const light = path.join(src, 'brands/orrery/modes/light.tokens.json');
    const text = fs.readFileSync(light, 'utf8');
    assert.ok(text.includes('"hex": "#ffffff"'));
    fs.writeFileSync(light, text.replace('"hex": "#ffffff"', '"hex": "#fffffe"'));
    const out = path.join(tmp, 'bad-out');
    const r = run('build.mjs', '--source', src, '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^color mismatch: .*hex #fffffe does not match components/m);
    assert.equal(fs.existsSync(out), false);
  },

  'build: --out with no value is a usage error'() {
    const r = run('build.mjs', '--out');
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^usage: node tokens\/build\.mjs \[--out <dir>\]$/m);
  },

  'build: stale files in a previous build are removed, a foreign folder is refused untouched, and an --out inside the repo is refused'() {
    const out = path.join(tmp, 'out');
    assert.equal(run('build.mjs', '--out', out).status, 0);
    fs.mkdirSync(path.join(out, 'css/old'), { recursive: true });
    for (const f of ['stale.txt', 'css/retired-brand.css', 'css/old/deep.css']) fs.writeFileSync(path.join(out, f), 'stale');
    const r = run('build.mjs', '--out', out);
    assert.equal(r.status, 0, r.stderr);
    const files = fs.readdirSync(out, { recursive: true }).filter((f) => fs.statSync(path.join(out, f)).isFile()).sort();
    // Brand folders are found the way the build finds them, so a new brand does not need this list edited.
    const folders = fs.readdirSync(path.join(TOKENS, 'brands'), { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'orrery').map((e) => e.name);
    const clients = fs.readdirSync(path.join(REPO, 'artifact/brands')).filter((f) => f.endsWith('.tokens.json')).map((f) => JSON.parse(fs.readFileSync(path.join(REPO, 'artifact/brands', f), 'utf8')).$extensions['com.orrery'].name);
    const expected = ['.orrery-tokens-build', 'checks.md', 'css/orrery.css', 'css/orrery.iris.css', 'css/orrery.system.css', 'js/orrery.motion.mjs', 'swift/OrreryTheme.swift', 'swift/OrreryTokens.swift', 'tokens.json', ...folders.flatMap((b) => [`css/${b}.css`, `css/${b}.system.css`]), ...clients.map((b) => `css/${b}.css`)];
    assert.deepEqual(files, expected.sort());
    assert.ok(folders.length && clients.length, 'the real tree has brand folders and a client brand');
    assert.equal(fs.existsSync(path.join(out, 'css/old')), false);
    const foreign = path.join(tmp, 'foreign');
    fs.mkdirSync(path.join(foreign, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(foreign, 'notes.txt'), 'mine');
    fs.writeFileSync(path.join(foreign, 'sub/a.md'), 'mine');
    const kept = run('build.mjs', '--out', foreign);
    assert.equal(kept.status, 2);
    assert.deepEqual(fs.readdirSync(foreign, { recursive: true }).sort(), ['notes.txt', 'sub', 'sub/a.md']);
    const refused = run('build.mjs', '--out', path.join(TOKENS, 'base'));
    assert.equal(refused.status, 2);
    assert.equal(fs.existsSync(path.join(TOKENS, 'base/core.tokens.json')), true);
  },

  '[springs-match-src] motion: the promoted springs equal src/motion.ts, and a changed spring fails naming it'() {
    const real = run('motion.test.mjs');
    assert.equal(real.status, 0, real.stdout + real.stderr);
    const r = run('motion.test.mjs', '--source', seededSource('spring', 'base/motion.tokens.json', '"damping": 42.5', '"damping": 43'));
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /^FAIL  source: iris-open equals DEFAULT_OPEN_SPRING$/m);
    assert.match(r.stdout, /^FAIL  web: irisOpen /m);
    assert.doesNotMatch(r.stdout, /^FAIL  .*iris-close/m);
  },

  '[hit-target-token] systemGate: hit target: a value under 44 fails the build, naming the token, and writes nothing'() {
    const out = path.join(tmp, 'hit-out');
    const r = run('build.mjs', '--source', seededSource('hit', 'base/scales.tokens.json', '"value": 44,', '"value": 40,'), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^hit target too small: target\.hit-target-min \(brand orrery, mode light\) is 40px; the floor is 44px$/m);
    assert.equal(fs.existsSync(out), false);
  },
  'spring: a spring with a field that has no conversion rule fails the build, naming the spring, and writes nothing'() {
    const out = path.join(tmp, 'spring-out');
    const r = run('build.mjs', '--source', seededSource('spring-rule', 'base/motion.tokens.json', '"damping": 42.5,', '"damping": 42.5,\n            "bounce": 0.2,'), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^spring not converted: iris-open \(brand orrery, mode light\) has no conversion rule for \{ stiffness, damping, bounce, mass \}/m);
    assert.equal(fs.existsSync(out), false);
  },

  'kit hook: one that points outside font, spacing, radius and border, or holds a literal font stack, fails the build, naming the hook'() {
    const build = (name, value) => {
      const out = path.join(tmp, `${name}-out`), src = path.join(tmp, name);
      for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
      const file = path.join(src, 'base/kit.tokens.json'), doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      doc.kit['font-display'] = { ...doc.kit['font-display'], ...value };
      fs.writeFileSync(file, JSON.stringify(doc));
      const r = run('build.mjs', '--source', src, '--out', out);
      assert.equal(fs.existsSync(out), false);
      assert.equal(r.status, 1, r.stderr);
      return r.stderr;
    };
    assert.match(build('kit-alias', { $type: 'dimension', $value: '{type.size.14}' }), /^kit hook not written: kit\.font-display \(brand orrery, mode light\) points at \{type\.size\.14\};/m);
    assert.match(build('kit-font', { $type: 'fontFamily', $value: ['Georgia', 'serif'] }), /^kit hook not written: kit\.font-display \(brand orrery, mode light\) is a literal font stack;/m);
  },

  'systemGate: kit hook range: a share or a switch outside its range fails the build, naming the hook, the mode, the value and the range, and writes nothing; the ends of a range pass'() {
    const out = path.join(tmp, 'kit-range-out'), src = path.join(tmp, 'kit-range');
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    const file = path.join(src, 'brands/orrery/modes/dark.tokens.json'), doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    doc.kit = { ...doc.kit, 'chosen-fill': { $value: 0.6 } };
    fs.writeFileSync(file, JSON.stringify(doc));
    const r = run('build.mjs', '--source', src, '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.equal(r.stderr, 'kit hook out of range: kit.chosen-fill (brand orrery, mode dark) is 0.6; use 0 to 0.12, or 1\n');
    assert.equal(fs.existsSync(out), false);
    const gate = (name, value) => systemGate({ [`kit.${name}`]: { type: 'number', value, original: value } }, { kit: { [name]: {} } }, 'x').filter((l) => l.startsWith('kit hook out of range'));
    const share = 'use 0 to 0.12, or 1', to1 = 'use 0 to 1', either = 'use 0 or 1';
    const cases = {
      'chosen-fill': [[0, 0.1, 0.12, 1], [-0.1, 0.13, 0.2, 0.99, 1.1], share],
      'nav-active-fill': [[0, 0.1, 0.12, 1], [-0.1, 0.13, 0.2, 0.99, 1.1], share],
      'floating-edge': [[0, 0.2, 1], [-0.1, 1.1], to1],
      'floating-lift': [[0, 0.05, 0.1], [-0.1, 0.11, 1], 'use 0 to 0.1'],
      'callout-tint': [[0, 0.08, 1], [-0.1, 8], to1],
      'secondary-fill': [[0, 1], [0.5, 2], either],
      'fill-edge': [[0, 1], [0.5, 2], either],
      'tabbar-active-fill': [[0, 1], [0.5, 2], either],
      'message-bubble-selected': [[0, 1], [0.5, 2], either],
      ...Object.fromEntries(['control-shadow', 'figure-mono', 'field-rule', 'tabs-fill', 'section-side', 'message-band', 'figure-rule', 'row-frame', 'table-grid', 'table-head-fill'].map((k) => [k, [[0, 1], [0.5, 2], either]])),
      'weight-ask': [[300, 400, 900], [0, 100, 950], 'use 300 to 900'],
    };
    assert.deepEqual(Object.keys(cases).sort(), Object.keys(KIT_RANGE).sort());
    for (const [name, [good, bad, use]] of Object.entries(cases)) {
      for (const v of good) assert.deepEqual(gate(name, v), [], `${name} ${v}`);
      for (const v of [...bad, NaN]) assert.deepEqual(gate(name, v), [`kit hook out of range: kit.${name} (x) is ${v}; ${use}`]);
    }
  },
  'kit hooks: a length hook keeps its range, and the line names the hook, the value and what it may be': async () => {
    const [mode] = loadBrand('orrery').modes, tokens = await resolve('orrery', mode);
    const says = (name, value, unit) => systemGate({ ...tokens, [`kit.${name}`]: { type: 'dimension', original: { value, unit }, value: { value, unit } } }, mode.doc, 'x').filter((l) => l.includes(`kit.${name} `));
    for (const [name, good, bad, use] of [
      ['control-pad', [8, 16, 32], [0, 7, 48], '8px to 32px'],
      ['icon-size', [12, 20, 28], [0, 8, 48], '12px to 28px'],
      ['thread-gap', [8, 24, 64], [0, 4, 120], '8px to 64px'],
      ['radius-button', [0, 6, 28, 9999], [-1, 40, 1000], '0px to 28px, or 9999px for a pill'],
    ]) {
      for (const v of good) assert.deepEqual(says(name, v, 'px'), [], `${name} ${v}`);
      for (const v of bad) assert.deepEqual(says(name, v, 'px'), [`kit hook out of range: kit.${name} (x) is ${v ? `${v}px` : 0}; use ${use}`]);
      assert.equal(says(name, 2, 'em').length, 1, `${name} in em`);
    }
    for (const v of [-0.1, 0, 0.08, 0.5]) assert.deepEqual(says('word-room', v, 'em'), []);
    for (const [v, unit] of [[-0.2, 'em'], [1, 'em'], [2, 'px']]) assert.deepEqual(says('word-room', v, unit), [`kit hook out of range: kit.word-room (x) is ${v}${unit}; use -0.1em to 0.5em`]);
  },
  'elevation: --elevation-1-reach is how far the drawn shadow falls to the sides in any mode, and 0px where none is drawn': async () => {
    const reach = async (brand) => {
      const modes = [];
      for (const m of loadBrand(brand).modes) modes.push({ ...m, tokens: await resolve(brand, m) });
      return /--elevation-1-reach: (\d+)px;/.exec(systemCss(modes, brand))?.[1];
    };
    // Launch lifts its cards in light alone, and one layout serves both modes.
    for (const [brand, px] of [['orrery', '0'], ['ledger', '0'], ['riot', '6'], ['launch', '10']]) assert.equal(await reach(brand), px, brand);
  },
  'kit hooks: a step hook takes a type step that has a line height, inside its range, and writes the pair; a control is 32px to 56px and says when it is shorter than the hit target': async () => {
    const px = (value) => ({ value, unit: 'px' });
    const [mode] = loadBrand('orrery').modes, doc = mode.doc, tokens = await resolve('orrery', mode);
    const kit = (k, original, value) => ({ ...tokens, [`kit.${k}`]: { ...tokens[`kit.${k}`], original, value } });
    const step = (k, n) => kit(k, `{type.size.${n}}`, tokens[`type.size.${n}`].value);
    const says = (t) => systemGate(t, doc, 'x').join(), css = (t) => systemCss([{ doc, tokens: t }], 'probe');
    assert.equal(says(step('step-body', '16')), '');
    assert.match(css(step('step-body', '16')), /--kit-size-body: var\(--type-size-16\);\n  --kit-line-body: var\(--type-line-height-16\);/);
    assert.match(css(step('step-figure-l', '64')), /--kit-size-figure-l: var\(--type-size-64\);[^]*--kit-size-figure-l-narrow: var\(--type-size-44\);/);
    assert.match(css(step('step-read', '14')), /--kit-size-read: var\(--type-size-14\);[^]*--kit-size-typed: var\(--type-size-16\);/);
    assert.match(says(step('step-title', '16')), /kit steps out of order: kit\.step-title \(x\) is 16px and kit\.step-read is 16px/);
    assert.match(says(step('step-body', '30')), /kit hook out of range: kit\.step-body \(x\) is 30px; use 13px to 20px/);
    assert.match(says(kit('step-body', '{spacing.space-16}', px(16))), /kit\.step-body \(x\).*point it at a type step that has a line height/);
    assert.match(says(kit('control-height', px(28), px(28))), /kit hook out of range: kit\.control-height \(x\) is 28px; use 32px to 56px/);
    for (const [h, tight] of [[36, 1], [44, 0], [56, 0]]) assert.match(css(kit('control-height', px(h), px(h))), new RegExp(`--kit-control-height: ${h}px;\\n  --kit-control-tight: ${tight};`));
  },
  'kit hooks: the README points at base/kit.tokens.json, every hook there says what it draws or is named in the README, and the README names no hook that is gone'() {
    const { kit } = JSON.parse(fs.readFileSync(path.join(TOKENS, 'base/kit.tokens.json'), 'utf8')), readme = fs.readFileSync(path.join(TOKENS, 'README.md'), 'utf8');
    const line = readme.split('\n').find((l) => l.startsWith('- **Kit hooks** (`base/kit.tokens.json`)')) ?? '';
    const untold = (hooks, text) => Object.keys(hooks).filter((k) => !k.startsWith('$') && !hooks[k].$description?.trim() && !text.includes(`\`kit.${k}\``));
    assert.match(line, /That file is the full list/);
    assert.deepEqual(untold(kit, line), []);
    assert.deepEqual(untold({ probe: { $value: 0 }, told: { $value: 0, $description: 'A told hook.' } }, line), ['probe'], 'a hook with no description that the README does not name is found');
    const named = [...line.matchAll(/`kit\.([a-z0-9-]+)`/g)].map((m) => m[1]);
    assert.deepEqual(named.filter((k) => !kit[k]), []);
    assert.deepEqual(Object.keys(KIT_RANGE).filter((k) => !named.includes(k)), [], 'every hook with a range is named beside the rule about it');
  },

  'elevation: a level with a drawing nobody builds fails the build, naming the level'() {
    const src = path.join(tmp, 'elev-unknown');
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    const file = path.join(src, 'brands/orrery/elevation.tokens.json'), doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    const [level, drawn] = Object.entries(doc.elevation).find(([, v]) => v.$extensions?.['com.orrery']?.draw);
    drawn.$extensions['com.orrery'].draw = 'glow';
    fs.writeFileSync(file, JSON.stringify(doc));
    const r = run('build.mjs', '--source', src, '--out', path.join(tmp, 'glow-out'));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`^elevation not drawn: elevation\\.${level} \\(brand orrery, mode \\w+\\) has draw "glow"; use fill, hairline or shadow$`, 'm'));
  },

  'elevation: a level that chooses shadow is drawn with it, its outline too when it has one, and fails the build when it names no shadow'() {
    const src = path.join(tmp, 'elev-shadow'), out = path.join(tmp, 'shadow-out');
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    const file = path.join(src, 'brands/orrery/elevation.tokens.json'), doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    const level = doc.elevation['level-1'];
    level.$extensions['com.orrery'].draw = 'shadow';
    fs.writeFileSync(file, JSON.stringify(doc));
    const bare = run('build.mjs', '--source', src, '--out', out);
    assert.equal(bare.status, 1, bare.stderr);
    assert.match(bare.stderr, /^elevation not drawn: elevation\.level-1\.shadow \(brand orrery, mode light\) must point at a role, for example \{shadow\.shadow-lift\}/m);
    assert.equal(fs.existsSync(out), false);
    level.shadow = { $type: 'shadow', $value: '{shadow.shadow-lift}', $description: 'The lift.' };
    fs.writeFileSync(file, JSON.stringify(doc));
    const r = run('build.mjs', '--source', src, '--out', out);
    assert.equal(r.status, 0, r.stderr);
    const css = fs.readFileSync(path.join(out, 'css/orrery.system.css'), 'utf8');
    assert.match(css, /--elevation-1-border: var\(--line-width\) solid var\(--line\);\n  --elevation-1-shadow: var\(--shadow-lift\);/);
  },

  'elevation: a part that is not an alias to a role fails the build, naming the part, and writes nothing'() {
    const out = path.join(tmp, 'alias-out');
    const literal = '{ "colorSpace": "srgb", "components": [1, 1, 1], "hex": "#ffffff" }';
    const r = run('build.mjs', '--source', seededSource('elev-alias', 'brands/orrery/elevation.tokens.json', '"$value": "{color.page}"', `"$value": ${literal}`), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^elevation not drawn: elevation\.level-0\.fill \(brand orrery, mode light\) must point at a role/m);
    assert.equal(fs.existsSync(out), false);
  },

  'brand solar: a contrast pair that fails stops the build, naming brand solar, and writes nothing'() {
    const out = path.join(tmp, 'solar-contrast-out');
    // text-muted from 62% ink to 20%: unreadable on the page.
    const r = run('build.mjs', '--source', seededSource('solar-contrast', 'brands/solar/modes/dark.tokens.json', '"alpha": 0.62', '"alpha": 0.2'), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^contrast: brand solar, mode dark: color\.text-muted on color\.page is \d+\.\d+:1, needs 4\.5:1 \(text\), or opt out in /m);
    assert.equal(fs.existsSync(out), false);
  },

  'brand solar: a missing required role stops the build, naming brand solar, and writes nothing'() {
    const out = path.join(tmp, 'solar-role-out');
    const r = run('build.mjs', '--source', seededSource('solar-role', 'brands/solar/modes/dark.tokens.json', '"line-dashed": {', '"line-dotted": {'), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^required role: brand solar, mode dark: color\.line-dashed is missing, or opt out in /m);
    assert.equal(fs.existsSync(out), false);
  },

  '[iris-bridge-matches-fallbacks] irisBridgeGate: the real build emits an opt-in file with the six mapped variables and nothing else'() {
    const out = path.join(tmp, 'bridge-out');
    assert.equal(run('build.mjs', '--out', out).status, 0);
    const css = fs.readFileSync(path.join(out, 'css/orrery.iris.css'), 'utf8');
    assert.match(css, /^\/\* Orrery Iris bridge, brand orrery\. Generated by npm run tokens:build .*Do not edit\.\n {3}OPT-IN: /);
    const decls = css.split('\n').filter((l) => l.startsWith('  --'));
    assert.deepEqual(decls, ['surface-elevated: var(--page)', 'text: var(--text)', 'accent: var(--accent)', 'surface-border-width: var(--line-width)', 'trigger-radius: var(--radius-round)', 'sheet-padding: var(--space-24)'].map((d) => `  --orrery-iris-${d};`));
  },

  '[iris-bridge-matches-fallbacks] irisBridgeGate: a mapped variable that README.md does not document fails the build, naming it, and writes nothing'() {
    const out = path.join(tmp, 'bridge-undoc-out');
    const r = run('build.mjs', '--source', seededBridge('bridge-undoc', (m) => m.push({ var: '--orrery-iris-not-public', role: 'color.page' })), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^iris bridge: --orrery-iris-not-public is not a public variable documented in README\.md$/m);
    assert.equal(fs.existsSync(out), false);
  },

  '[iris-bridge-matches-fallbacks] irisBridgeGate: a mapped role that does not exist fails the build, naming the variable and the role, and writes nothing'() {
    const out = path.join(tmp, 'bridge-role-out');
    const r = run('build.mjs', '--source', seededBridge('bridge-role', (m) => { m[0].role = 'color.no-such-role'; }), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^iris bridge: --orrery-iris-surface-elevated maps to color\.no-such-role, which is not a role in the source \(brand orrery, mode light\)$/m);
    assert.equal(fs.existsSync(out), false);
  },

  '[iris-bridge-matches-fallbacks] irisBridgeGate: a role whose light value no longer equals the Iris literal fails the build, naming both values, and writes nothing'() {
    const out = path.join(tmp, 'bridge-value-out');
    const r = run('build.mjs', '--source', seededSource('bridge-value', 'base/core.tokens.json', '"value": 9999,', '"value": 9998,'), '--out', out);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^iris bridge: --orrery-iris-trigger-radius maps to radius\.radius-round \(brand orrery, mode light\) = 9998px, but Iris falls back to 9999px in src\/styles\.module\.css$/m);
    assert.equal(fs.existsSync(out), false);
  },

  '[iris-bridge-matches-fallbacks] irisBridgeGate: hex case and #fff match, a changed Iris literal fails, and every use site is compared'() {
    const map = [{ var: '--orrery-iris-text', role: 'color.text' }];
    const tokens = { 'color.text': { type: 'color', value: { colorSpace: 'srgb', components: [1, 1, 1], hex: '#ffffff' } } };
    const readme = '| `--orrery-iris-text` | `#fff` |\n';
    const css = (a, b) => `.a { color: var(--orrery-iris-text, ${a}); } .b { color: var(--orrery-iris-text, ${b}); }`;
    assert.deepEqual(irisBridgeGate(map, tokens, readme, css('#FFF', '#ffffff'), 'test'), []);
    const bad = irisBridgeGate(map, tokens, readme, css('#ffffff', '#fffffe'), 'test');
    assert.deepEqual(bad, ['iris bridge: --orrery-iris-text maps to color.text (test) = #ffffff, but Iris falls back to #fffffe in src/styles.module.css']);
  },

  'themeGate: OrreryTheme.swift: a brand whose modes are not light and dark, or one mode, fails, naming the brand and its modes'() {
    assert.deepEqual(themeGate([{ id: 'light' }, { id: 'dark' }], 'test'), []);
    assert.deepEqual(themeGate([{ id: 'dark' }], 'test'), []);
    assert.deepEqual(themeGate([{ id: 'light' }, { id: 'dim' }], 'riot'), ['theme not written: brand riot has modes dim,light; OrreryTheme needs light and dark, or one fixed mode']);
  },

  'themeGate: the real build writes swift/OrreryTheme.swift with one theme per brand folder and client brand'() {
    const out = path.join(tmp, 'theme-out');
    assert.equal(run('build.mjs', '--out', out).status, 0);
    const swift = fs.readFileSync(path.join(out, 'swift/OrreryTheme.swift'), 'utf8');
    const ids = [...swift.matchAll(/^ {8}id: "([^"]+)",$/gm)].map((m) => m[1]).sort();
    const folders = fs.readdirSync(path.join(TOKENS, 'brands')).filter((f) => !f.startsWith('.'));
    const clients = fs.readdirSync(path.join(REPO, 'artifact/brands')).filter((f) => f.endsWith('.tokens.json')).map((f) => JSON.parse(fs.readFileSync(path.join(REPO, 'artifact/brands', f), 'utf8')).$extensions['com.orrery'].name);
    assert.deepEqual(ids, [...folders, ...clients].sort());
    assert.match(swift, /static let solar = OrreryTheme\([\s\S]*?fixedScheme: \.dark\n/);
  },

  ...checkTests({ tmp, run }),
  ...ruleTests({ tmp, run }),
  ...ciTests(),
  ...describedTests(),
  ...groundTests({ tmp, run }),
  ...promiseTests(),
  ...spreadTests(),
};

let failed = 0;
try {
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn();
      console.log(`ok    ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').join('\n      ')}`);
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`tokens/test.mjs: ${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
