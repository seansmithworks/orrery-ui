// Tests for the build-time checks (lock list, overrides, opt-outs, required roles, contrast, status roles, the limits in lib/limits.mjs). Run by tokens/test.mjs.
// Every seed is a temp copy of base/ and brands/ built with --source; nothing in the repo is changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS, loadBrand, merge } from './lib/source.mjs';
import { checker, setPaths, unlocks, contrastRatio, oklch, colorOklch, defaultTells, notePairs, optOutHint, overrideGate, readPaths, readsAs, sameColor, statusMeaning, statusApart, SAME_COLOR, STATUS_CHROMA, STATUS_HUE } from './lib/checks.mjs';
import { fontFallbackGate, modeGroundGate, ringGate, measureGate, trackingGate, navMarkGate, kitScaleGate, radiusCapGate, stepNameGate, stepLineHeightGate } from './lib/limits.mjs';
import { readClasses, typeClass, groundBand, hueSector, roundGate } from './lib/round.mjs';
import { poolProblems, draw, card, composition } from './seed.mjs';
import { signatureProblems, validate } from './lib/signature.mjs';
import { neutralGate, systemGate } from './lib/system.mjs';
import { gridGate, gridTokens } from './lib/grid.mjs';

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const PAIRS = readJson(path.join(TOKENS, 'checks/contrast.pairs.json'));
const SCHEMA = readJson(path.join(TOKENS, 'checks/brand.schema.json'));
const DEFAULTS = readJson(path.join(TOKENS, 'checks/defaults.json'));
const SIGNATURE_SCHEMA = readJson(path.join(TOKENS, 'checks/signature.schema.json'));
const SIGNATURE_EXAMPLE = readJson(path.join(TOKENS, 'checks/signature.example.json'));
const srgb = (hex) => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)), hex });
// hatchway's light page (lineup round 1): warm cream, inside the warm-paper band.
const CREAM = srgb('#f2ede3');
// scale-2 light (#c7c7cc): as text-muted it sits 1.68:1 on the white page.
const TOO_PALE = { colorSpace: 'srgb', components: [0.7804, 0.7804, 0.8], hex: '#c7c7cc' };

export function checkTests({ tmp, run }) {
  let n = 0;
  // A temp source copy; `change` gets the folder and an edit(relative file, fn) helper.
  function seeded(change) {
    const src = path.join(tmp, `checks-src-${++n}`);
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    const edit = (rel, fn) => {
      const f = path.join(src, rel), doc = readJson(f);
      fn(doc);
      fs.writeFileSync(f, JSON.stringify(doc, null, 2));
    };
    change(edit, src);
    const out = path.join(tmp, `checks-out-${n}`);
    return { out, r: run('build.mjs', '--source', src, '--out', out) };
  }
  const brandExt = (doc) => doc.$extensions['com.orrery'];
  // Marks a seeded brand as generated, so the anti-default check runs on it.
  const gen = (e) => { e.generated = true; };
  const paleMuted = (edit) => edit('brands/orrery/modes/light.tokens.json', (d) => { d.color['text-muted'].$value = TOO_PALE; d.color['field-border'].$value = '{color.text}'; });
  // A second product brand: brand orrery's files under another name, carrying the worked signature example (a generated brand needs one).
  const addBrand = (edit, src, name, change = () => {}) => {
    fs.cpSync(path.join(src, 'brands/orrery'), path.join(src, 'brands', name), { recursive: true });
    // Brand orrery's grid is an inset column, so the example says so too (gridGate).
    fs.writeFileSync(path.join(src, 'brands', name, 'signature.json'), JSON.stringify({ ...SIGNATURE_EXAMPLE, composition: { ...SIGNATURE_EXAMPLE.composition, grid: 'inset-column' } }, null, 2));
    edit(`brands/${name}/brand.tokens.json`, (d) => { brandExt(d).name = name; change(brandExt(d)); });
  };

  return {
    'checks: the real tree builds, and the report lists every pair for brand orrery in light and dark and flags the pre-existing failures'() {
      const { out, r } = seeded(() => {});
      assert.equal(r.status, 0, r.stderr);
      const report = fs.readFileSync(path.join(out, 'checks.md'), 'utf8');
      const orrery = report.split('### Brand orrery')[1].split('### Brand')[0];
      assert.match(orrery, /^\| Role \| On \| Kind \| Needs \| light \| dark \|$/m);
      for (const p of PAIRS.pairs) assert.match(orrery, new RegExp(`^\\| ${p.role} \\| ${p.surface} \\| ${p.kind} \\| ${PAIRS.required[p.kind]} \\| \\d+\\.\\d\\d( FAILS, opted out)? \\| \\d+\\.\\d\\d( FAILS, opted out)? \\|$`, 'm'));
      assert.match(orrery, /^\| color\.line-dashed \| color\.page \| ui \| 3 \| 2\.57 FAILS, opted out \| 3\.87 \|$/m);
      assert.match(report, /^- brand orrery: opt-out 1 \(contrast color\.line-dashed on color\.page, mode light\): pre-existing, pending Sean's review$/m);
      assert.match(report, /^### Brand northwind-kiln$/m);
    },

    '[contrast-aa-tokens] contrast: a text role set too close to its surface fails, naming brand, mode, both roles and both ratios, and writes nothing'() {
      const { out, r } = seeded(paleMuted);
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.text-muted on color\.page is 1\.68:1, needs 4\.5:1 \(text\), or opt out in /m);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.text-muted on color\.layer-1 is \d\.\d\d:1, needs 4\.5:1 \(text\), or opt out in /m);
      assert.doesNotMatch(r.stderr, /mode dark/);
      assert.equal(fs.existsSync(out), false);
    },

    'contrast: the ratio is the WCAG one, and a see-through color is laid over its surface first'() {
      const c = (...components) => ({ colorSpace: 'srgb', components });
      assert.equal(contrastRatio(c(0, 0, 0), c(1, 1, 1)), 21);
      assert.equal(contrastRatio(c(1, 1, 1), c(1, 1, 1)), 1);
      assert.equal(contrastRatio({ ...c(0, 0, 0), alpha: 0 }, c(1, 1, 1)), 1);
      // #767676 on white is the well-known 4.54:1.
      assert.equal(contrastRatio(c(0.4627, 0.4627, 0.4627), c(1, 1, 1)).toFixed(2), '4.54');
    },

    '[contrast-aa-tokens] contrast: a color that is not srgb, as the text or as its surface, fails as unmeasured in every color space, and is never passed over'() {
      const c = checker(), b = loadBrand('orrery');
      assert.deepEqual(c.source(b), []);
      const m = b.modes.find((x) => x.id === 'light');
      const pair = (fg, bg) => c.contrast(b, { ...m, tokens: { 'color.on-accent': { value: fg }, 'color.accent': { value: bg } } });
      const white = { colorSpace: 'srgb', components: [1, 1, 1] }, black = { colorSpace: 'srgb', components: [0, 0, 0] };
      assert.deepEqual(pair(white, black), []);
      // The DTCG color spaces, and one no format has. Components are black on black: unreadable, so a pass can only mean nobody looked.
      for (const colorSpace of ['srgb-linear', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'display-p3', 'a98-rgb', 'prophoto-rgb', 'rec2020', 'xyz-d65', 'xyz-d50', 'seeded-space']) {
        const other = { colorSpace, components: [0, 0, 0] };
        for (const [fg, bg] of [[other, black], [black, other], [other, other]]) assert.deepEqual(pair(fg, bg), ['contrast: brand orrery, mode light: color.on-accent on color.accent cannot be measured: only srgb colors are supported'], `${fg.colorSpace} on ${bg.colorSpace}`);
      }
      const { out, r } = seeded((edit) => edit('brands/orrery/modes/light.tokens.json', (d) => { d.color['text-muted'].$value = { colorSpace: 'oklch', components: [0.9, 0, 0] }; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.text-muted on color\.page cannot be measured: only srgb colors are supported$/m);
      assert.equal(fs.existsSync(out), false);
    },

    '[contrast-aa-tokens] contrast: the bar is 4.5 for text and 3 for ui, to the hundredth, and an opt-out covers only its own mode'() {
      assert.deepEqual(PAIRS.required, { text: 4.5, ui: 3 });
      const c = checker(), b = loadBrand('orrery');
      const own = [{ check: 'contrast', role: 'color.text-muted', surface: 'color.page', mode: 'light', reason: 'Seeded.' }];
      for (const m of b.modes) m.doc = { ...m.doc, $extensions: { ...m.doc.$extensions, 'com.orrery': { ...brandExt(m.doc), optOut: own } } };
      c.source(b);
      const on = (mode, role, surface, fg) => c.contrast(b, { ...b.modes.find((x) => x.id === mode), tokens: { [role]: { value: srgb(fg) }, [surface]: { value: srgb('#ffffff') } } });
      // Neighbouring greys on white, either side of each bar: 4.54 and 4.48, 3.03 and 2.99.
      assert.deepEqual(on('light', 'color.text', 'color.page', '#767676'), []);
      assert.match(on('light', 'color.text', 'color.page', '#777777')[0], /color\.text on color\.page is 4\.47:1, needs 4\.5:1 \(text\)(?=, or opt out in |$)/);
      assert.deepEqual(on('light', 'color.accent-line', 'color.page', '#949494'), []);
      assert.match(on('light', 'color.accent-line', 'color.page', '#959595')[0], /color\.accent-line on color\.page is 2\.9\d:1, needs 3:1 \(ui\)(?=, or opt out in |$)/);
      // The opt-out names mode light: the same pale text in dark is a failure.
      assert.deepEqual(on('light', 'color.text-muted', 'color.page', '#c7c7cc'), []);
      assert.equal(on('dark', 'color.text-muted', 'color.page', '#c7c7cc').length, 1);
    },

    '[contrast-aa-tokens] contrast: the pair list holds every pair DESIGN.md and the role notes promise, at the right bar'() {
      const has = (role, surface, kind) => assert.ok(PAIRS.pairs.some((p) => p.role === `color.${role}` && p.surface === `color.${surface}` && p.kind === kind), `no ${kind} pair ${role} on ${surface} in tokens/checks/contrast.pairs.json`);
      // Foundations, Color: each status role reads as text on page, layer-1 and layer-2, and as a fill with its own ink.
      for (const s of ['positive', 'negative', 'caution']) { for (const on of ['page', 'layer-1', 'layer-2']) has(s, on, 'text'); has(`on-${s}`, s, 'text'); }
      for (const on of ['page', 'layer-1', 'layer-2']) { has('text', on, 'text'); has('accent-line', on, 'ui'); }
      for (const on of ['page', 'layer-1', 'field', 'floating']) has('text-muted', on, 'text');
      for (const on of ['page', 'layer-1', 'field', 'floating']) has('selected-line', on, 'ui');
      for (const on of ['page', 'layer-1', 'field']) has('field-border', on, 'ui');
      for (const fill of ['accent', 'selected']) has(`on-${fill}`, fill, 'text');
      for (const on of ['field', 'floating']) has('text', on, 'text');
      for (const n of [1, 2, 3, 4, 5]) has(`scale-${n}-ink`, `scale-${n}`, 'text');
    },

    '[required-roles] source: required roles: a role missing from one mode fails, naming brand, mode and role'() {
      const { out, r } = seeded((edit) => edit('brands/orrery/modes/dark.tokens.json', (d) => { delete d.color['text-muted']; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^required role: brand orrery, mode dark: color\.text-muted is missing, or opt out in /m);
      assert.doesNotMatch(r.stderr, /mode light/);
      assert.equal(fs.existsSync(out), false);
    },

    'required roles: the list is every leaf of base/roles.tokens.json, so a role added there is required at once'() {
      const { r } = seeded((edit) => edit('base/roles.tokens.json', (d) => { d.color['seeded-role'] = { $description: 'Seeded.' }; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^required role: brand orrery, mode light: color\.seeded-role is missing, or opt out in /m);
      assert.match(r.stderr, /^required role: brand orrery, mode dark: color\.seeded-role is missing, or opt out in /m);
    },

    'required roles: a brand missing a status role or its ink fails, naming brand, mode and role'() {
      const { out, r } = seeded((edit) => edit('brands/ledger/modes/dark.tokens.json', (d) => { delete d.color.negative; delete d.color['on-caution']; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^required role: brand ledger, mode dark: color\.negative is missing, or opt out in /m);
      assert.match(r.stderr, /^required role: brand ledger, mode dark: color\.on-caution is missing, or opt out in /m);
      assert.doesNotMatch(r.stderr, /mode light|brand orrery/);
      assert.equal(fs.existsSync(out), false);
    },

    'contrast: a status role too pale to read as text, or under its ink, fails, naming brand, mode and both roles'() {
      // ledger's scale-2 mint (#b9e8d3) as positive: unreadable as text on the light page, and white ink on it fails too.
      const PALE_GREEN = { colorSpace: 'srgb', components: [0.7255, 0.9098, 0.8275], hex: '#b9e8d3' };
      const { out, r } = seeded((edit) => edit('brands/ledger/modes/light.tokens.json', (d) => { d.color.positive.$value = PALE_GREEN; }));
      assert.equal(r.status, 1, r.stderr);
      for (const surface of ['page', 'layer-1', 'layer-2']) assert.match(r.stderr, new RegExp(`^contrast: brand ledger, mode light: color\\.positive on color\\.${surface} is \\d\\.\\d\\d:1, needs 4\\.5:1 \\(text\\), or opt out in `, 'm'));
      assert.match(r.stderr, /^contrast: brand ledger, mode light: color\.on-positive on color\.positive is \d\.\d\d:1, needs 4\.5:1 \(text\), or opt out in /m);
      assert.doesNotMatch(r.stderr, /mode dark|negative|caution/);
      assert.equal(fs.existsSync(out), false);
    },

    '[brand-lock] locks: lock list: a brand that inherits the default list and sets a locked path fails, naming brand and path'() {
      const { out, r } = seeded((edit, src) => addBrand(edit, src, 'acme', (e) => { delete e.unlocked; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^lock: brand acme sets locked path color\.page in modes\/light\.tokens\.json \(it may set: color\.accent, color\.on-accent, font\.sans\)$/m);
      assert.match(r.stderr, /^lock: brand acme sets locked path font\.mono in brand\.tokens\.json /m);
      assert.doesNotMatch(r.stderr, /locked path (color\.accent|color\.on-accent|font\.sans) /);
      assert.doesNotMatch(r.stderr, /brand orrery/);
      assert.equal(fs.existsSync(out), false);
    },

    'lock list: a brand that lists no modes, or a lock list that is not a list, fails instead of being checked on nothing'() {
      for (const modes of [undefined, []]) {
        const { r } = seeded((edit) => edit('brands/solar/brand.tokens.json', (d) => { brandExt(d).modes = modes; }));
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, /^brand: brand solar: brand\.tokens\.json must list its modes in \$extensions\.com\.orrery\.modes$/m);
      }
      const { r } = seeded((edit) => edit('brands/solar/brand.tokens.json', (d) => { brandExt(d).unlocked = '*'; }));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^lock: brand solar: \$extensions\.com\.orrery\.unlocked must be a list of paths$/m);
    },

    'lock list: a brand that unlocks everything passes and is checked like brand orrery; its own narrower list is enforced'() {
      const open = seeded((edit, src) => addBrand(edit, src, 'acme'));
      assert.equal(open.r.status, 0, open.r.stderr);
      assert.match(fs.readFileSync(path.join(open.out, 'checks.md'), 'utf8'), /^### Brand acme$/m);
      const narrow = seeded((edit, src) => addBrand(edit, src, 'acme', (e) => { e.unlocked = ['color.*', 'elevation.*', 'font.sans', 'kit.*', 'shadow.*']; }));
      assert.equal(narrow.r.status, 1, narrow.r.stderr);
      assert.deepEqual(narrow.r.stderr.trim().split('\n'), ['lock: brand acme sets locked path font.mono in brand.tokens.json (it may set: color.*, elevation.*, font.sans, kit.*, shadow.*)']);
    },

    'lock list: the default list is exactly what the real client brand file sets, and head.py still accepts that file'() {
      const example = setPaths(readJson(path.join(REPO, 'artifact/brands/example.tokens.json')));
      assert.deepEqual(example.sort(), [...SCHEMA.defaultUnlocked].sort());
      assert.equal(unlocks(SCHEMA.defaultUnlocked, 'color.page'), false);
      // The real build runs the file through head.py; a rejection would exit non-zero.
      const { out, r } = seeded(() => {});
      assert.equal(r.status, 0, r.stderr);
      assert.equal(fs.existsSync(path.join(out, 'css/northwind-kiln.css')), true);
    },

    '[opt-out-reasons] readOptOuts: opt-out: one with no reason fails, naming the brand and the opt-out'() {
      for (const reason of [undefined, '', '   ']) {
        const { out, r } = seeded((edit) => {
          paleMuted(edit);
          edit('brands/orrery/brand.tokens.json', (d) => (brandExt(d).optOut ??= []).push({ check: 'contrast', role: 'color.text-muted', surface: 'color.page', mode: 'light', reason }));
        });
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, /^opt-out: brand orrery: opt-out \d+ \(contrast color\.text-muted on color\.page, mode light\) has no reason$/m);
        assert.equal(fs.existsSync(out), false);
      }
    },

    'opt-out: one with a reason lets that pair through, is listed in the report, and covers nothing else'() {
      const optOut = (surface) => ({ check: 'contrast', role: 'color.text-muted', surface, mode: 'light', reason: 'seeded reason' });
      const both = seeded((edit) => {
        paleMuted(edit);
        edit('brands/orrery/brand.tokens.json', (d) => (brandExt(d).optOut ??= []).push(optOut('color.page'), optOut('color.layer-1'), optOut('color.field'), optOut('color.floating')));
      });
      assert.equal(both.r.status, 0, both.r.stderr);
      const report = fs.readFileSync(path.join(both.out, 'checks.md'), 'utf8');
      assert.match(report, /^- brand orrery: opt-out \d+ \(contrast color\.text-muted on color\.page, mode light\): seeded reason$/m);
      assert.match(report, /^\| color\.text-muted \| color\.page \| text \| 4\.5 \| 1\.68 FAILS, opted out \| 7\.64 \|$/m);
      const one = seeded((edit) => {
        paleMuted(edit);
        edit('brands/orrery/brand.tokens.json', (d) => (brandExt(d).optOut ??= []).push(optOut('color.page')));
      });
      assert.equal(one.r.status, 1, one.r.stderr);
      assert.match(one.r.stderr, /^contrast: brand orrery, mode light: color\.text-muted on color\.layer-1 /m);
      assert.doesNotMatch(one.r.stderr, /on color\.page /);
    },

    'opt-out: a role opted out with a reason is not required and its pairs are skipped; with no reason it fails'() {
      const drop = (reason) => seeded((edit, src) => {
        addBrand(edit, src, 'acme', (e) => { e.optOut = [{ role: 'color.line-dashed', reason }]; });
        for (const m of ['light', 'dark']) edit(`brands/acme/modes/${m}.tokens.json`, (d) => { delete d.color['line-dashed']; });
      });
      const ok = drop('acme draws no dashed borders');
      assert.equal(ok.r.status, 0, ok.r.stderr);
      const report = fs.readFileSync(path.join(ok.out, 'checks.md'), 'utf8');
      assert.match(report, /^- brand acme: opt-out 1 \(role color\.line-dashed\): acme draws no dashed borders$/m);
      assert.match(report.split('### Brand acme')[1], /^\| color\.line-dashed \| color\.page \| ui \| 3 \| opted out \| opted out \|$/m);
      const bad = drop('');
      assert.equal(bad.r.status, 1, bad.r.stderr);
      assert.match(bad.r.stderr, /^opt-out: brand acme: opt-out 1 \(role color\.line-dashed\) has no reason$/m);
    },

    'opt-out: one that names an unknown check, pair or role fails instead of silently doing nothing'() {
      const cases = [
        [{ check: 'lock', reason: 'x' }, /opt-out \d+ \(check lock\) names an unknown check \(known: contrast, anti-default, .*\)$/m],
        [{ check: 'contrast', role: 'color.text-muted', surface: 'color.layer-2', reason: 'x' }, /opt-out \d+ \(contrast color\.text-muted on color\.layer-2\) names a pair that is not in tokens\/checks\/contrast\.pairs\.json$/m],
        [{ check: 'contrast', role: 'color.text-muted', surface: 'color.page', mode: 'dim', reason: 'x' }, /opt-out \d+ \(contrast color\.text-muted on color\.page, mode dim\) names a mode the brand does not have$/m],
        [{ reason: 'x' }, /opt-out \d+ \(empty\) names no role and no check$/m],
        [{ role: 'color.nope', reason: 'x' }, /opt-out \d+ \(role color\.nope\) names a role that base\/roles\.tokens\.json does not require$/m],
      ];
      for (const [entry, line] of cases) {
        const { r } = seeded((edit) => edit('brands/orrery/brand.tokens.json', (d) => (brandExt(d).optOut ??= []).push(entry)));
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, line);
      }
    },

    '[anti-default-tokens] defaults: anti-default: a default display face fails the build, naming brand, tell, slot and family and how to escape, and writes nothing'() {
      const { out, r } = seeded((edit, src) => {
        addBrand(edit, src, 'acme', gen);
        edit('brands/acme/brand.tokens.json', (d) => { d.font.display = { $value: ['Fraunces', 'Georgia', 'serif'] }; });
      });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^anti-default: brand acme: default-display: font\.display is "Fraunces", a Claude-default display face \(Fraunces, Newsreader, .*\)\. Pick outside tokens\/checks\/defaults\.json .*, or opt out in \$extensions\.com\.orrery\.optOut with \{ "check": "anti-default", "tell": "default-display", "reason": "<why>" \}$/m);
      assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
      assert.equal(fs.existsSync(out), false);
    },

    'anti-default: a warm paper light page fails, naming the measured OKLCH; the same page in a dark mode does not'() {
      const { r } = seeded((edit, src) => {
        addBrand(edit, src, 'acme', gen);
        edit('brands/acme/modes/light.tokens.json', (d) => { d.color.page.$value = CREAM; });
      });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^anti-default: brand acme: warm-paper-ground: color\.page, mode light is oklch\(0\.947 0\.014 84\.6\), inside the warm paper ground \(L >= 0\.93, C 0\.005 to 0\.05, h 45 to 115\)\. /m);
      const dark = seeded((edit, src) => {
        addBrand(edit, src, 'acme', gen);
        edit('brands/acme/modes/dark.tokens.json', (d) => { d.color.page.$value = CREAM; d.color['layer-1'].$value = CREAM; });
      });
      assert.doesNotMatch(dark.r.stderr, /anti-default/);
    },

    'anti-default: only generated brands are checked: Inter with JetBrains Mono builds clean unmarked and fails marked; Inter alone passes marked'() {
      const fonts = (mono) => (d) => { d.font.sans = { $value: ['Inter', 'sans-serif'] }; if (mono) d.font.mono = { $value: ['JetBrains Mono', 'monospace'] }; };
      const unmarked = seeded((edit, src) => { addBrand(edit, src, 'acme'); edit('brands/acme/brand.tokens.json', fonts(true)); });
      assert.equal(unmarked.r.status, 0, unmarked.r.stderr);
      const alone = seeded((edit, src) => { addBrand(edit, src, 'acme', gen); edit('brands/acme/brand.tokens.json', fonts(false)); });
      assert.equal(alone.r.status, 0, alone.r.stderr);
      const pair = seeded((edit, src) => { addBrand(edit, src, 'acme', gen); edit('brands/acme/brand.tokens.json', fonts(true)); });
      assert.equal(pair.r.status, 1, pair.r.stderr);
      assert.match(pair.r.stderr, /^anti-default: brand acme: overused-sans: font\.sans is "Inter", an overused UI face \(.*\), and the brand trips 2 default tells \(overused-sans, overused-mono\)\. /m);
      assert.match(pair.r.stderr, /^anti-default: brand acme: overused-mono: font\.mono is "JetBrains Mono", /m);
      const bad = seeded((edit, src) => addBrand(edit, src, 'acme', (e) => { e.generated = 'yes'; }));
      assert.match(bad.r.stderr, /^anti-default: brand acme: \$extensions\.com\.orrery\.generated must be true or false$/m);
    },

    '[anti-default-tokens] defaults: anti-default: a generated brand that sets a type role in mono fails as mono for non-code content, naming the role; the sans default passes and a waiver with a reason builds clean'() {
      const monoData = (d) => { d.type = { sans: { data: { $value: { fontFamily: '{font.mono}', fontSize: '{type.size.12-5}', fontWeight: 400, lineHeight: 1.5, letterSpacing: { value: 0, unit: 'px' } } } } }; };
      const clean = seeded((edit, src) => addBrand(edit, src, 'acme', gen));
      assert.doesNotMatch(clean.r.stderr, /mono-for-non-code/);
      const { out, r } = seeded((edit, src) => { addBrand(edit, src, 'acme', gen); edit('brands/acme/brand.tokens.json', monoData); });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^anti-default: brand acme: mono-for-non-code: type\.sans\.data is \{font\.mono\}, mono for non-code content \(a type role in font\.mono; mono is for code only\)\. /m);
      assert.equal(fs.existsSync(out), false);
      const waived = seeded((edit, src) => {
        addBrand(edit, src, 'acme', (e) => { gen(e); e.optOut = [...(e.optOut ?? []), { check: 'anti-default', tell: 'mono-for-non-code', reason: 'a terminal product: its figures are command output' }]; });
        edit('brands/acme/brand.tokens.json', monoData);
      });
      assert.doesNotMatch(waived.r.stderr, /mono-for-non-code/);
      const literal = { name: 'x', modes: [{ id: 'light', tokens: { 'type.sans.label': { type: 'typography', value: { fontFamily: ['Space Mono', 'monospace'] }, original: { fontFamily: ['Space Mono', 'monospace'] } } } }] };
      assert.deepEqual(defaultTells(literal, DEFAULTS).map((h) => `${h.tell.id} ${h.where} ${h.measured}`), ['mono-for-non-code type.sans.label "Space Mono"']);
    },

    'anti-default: the warm-paper band edges: chroma from 0.005, hue 45 to 115, in OKLCH'() {
      const paper = (L, C, h) => ({ name: 'x', modes: [{ id: 'light', tokens: { 'color.page': { value: { colorSpace: 'oklch', components: [L, C, h] } } } }] });
      const hit = (L, C, h) => defaultTells(paper(L, C, h), DEFAULTS).some((x) => x.tell.id === 'warm-paper-ground');
      assert.equal(hit(0.95, 0.0055, 80), true, 'chroma just over the floor');
      assert.equal(hit(0.95, 0.0045, 80), false, 'chroma just under the floor');
      assert.equal(hit(0.95, 0.02, 46), true, 'hue just over 45');
      assert.equal(hit(0.95, 0.02, 44), false, 'hue just under 45');
      assert.equal(hit(0.95, 0.02, 114), true, 'hue just under 115');
      assert.equal(hit(0.95, 0.02, 116), false, 'hue just over 115');
      assert.equal(hit(0.925, 0.02, 80), false, 'lightness under 0.93');
    },

    'anti-default: a page in another color space is converted, not skipped; a space the check cannot read fails, naming it'() {
      const page = (value) => ({ name: 'acme', modes: [{ id: 'light', doc: { $extensions: { 'com.orrery': { generated: true } } }, tokens: { 'color.page': { value }, 'font.sans': { type: 'fontFamily', value: ['Karla'] } } }] });
      // hatchway's cream, #f2ede3, written four other ways.
      for (const value of [
        { colorSpace: 'display-p3', components: [0.9452, 0.9294, 0.8946] },
        { colorSpace: 'hsl', components: [40, 36.4, 91.6] },
        { colorSpace: 'srgb-linear', components: [0.8879, 0.8469, 0.7682] },
        { colorSpace: 'oklch', components: [0.947, 0.014, 84.6] },
      ]) assert.match(checker().defaults(page(value)).join('\n'), /^anti-default: brand acme: warm-paper-ground: color\.page, mode light is oklch\(0\.94\d 0\.01\d 8\d\.\d\)/, value.colorSpace);
      assert.equal(colorOklch({ colorSpace: 'hwb', components: [0, 0, 0] }).map((v) => v.toFixed(3)).join(' '), '0.628 0.258 29.234');
      assert.deepEqual(checker().defaults(page({ colorSpace: 'rec2100-pq', components: [0.5, 0.5, 0.5] })), ['anti-default: brand acme: warm-paper-ground: color.page, mode light is in color space rec2100-pq, which the check cannot read; write it in srgb, display-p3, oklch or another space tokens/lib/checks.mjs converts']);
    },

    'anti-default: a waiver with a reason lets its one tell through and is listed in the report; with no reason or an unknown tell it fails'() {
      const brand = (waiver) => seeded((edit, src) => {
        // The cream page drops text-muted under AA; that check is not under test here.
        addBrand(edit, src, 'acme', (e) => { gen(e); e.optOut.push({ check: 'contrast', reason: 'seeded cream page' }, waiver); });
        edit('brands/acme/brand.tokens.json', (d) => { d.font.display = { $value: ['Fraunces', 'serif'] }; });
        edit('brands/acme/modes/light.tokens.json', (d) => { d.color.page.$value = CREAM; });
      });
      const one = brand({ check: 'anti-default', tell: 'default-display', reason: 'seeded reason' });
      assert.equal(one.r.status, 1, one.r.stderr);
      assert.doesNotMatch(one.r.stderr, /default-display:/);
      assert.match(one.r.stderr, /^anti-default: brand acme: warm-paper-ground: /m);
      const both = seeded((edit, src) => {
        addBrand(edit, src, 'acme', (e) => { gen(e); e.optOut.push({ check: 'contrast', reason: 'seeded cream page' }, ...['default-display', 'warm-paper-ground'].map((tell) => ({ check: 'anti-default', tell, reason: 'pre-dates the gate' }))); });
        edit('brands/acme/brand.tokens.json', (d) => { d.font.display = { $value: ['Fraunces', 'serif'] }; });
        edit('brands/acme/modes/light.tokens.json', (d) => { d.color.page.$value = CREAM; });
      });
      assert.equal(both.r.status, 0, both.r.stderr);
      assert.match(fs.readFileSync(path.join(both.out, 'checks.md'), 'utf8'), /^- brand acme: opt-out 4 \(anti-default default-display\): pre-dates the gate$/m);
      const noReason = brand({ check: 'anti-default', tell: 'default-display', reason: '' });
      assert.match(noReason.r.stderr, /^opt-out: brand acme: opt-out 4 \(anti-default default-display\) has no reason$/m);
      const unknown = brand({ check: 'anti-default', tell: 'serif', reason: 'x' });
      assert.match(unknown.r.stderr, new RegExp(`^opt-out: brand acme: opt-out 4 \\(anti-default serif\\) names an unknown tell \\(known: ${DEFAULTS.tells.map((t) => t.id).join(', ')}\\)$`, 'm'));
    },

    'anti-default: hand-made brands skip the check: the real tree passes with no waiver, and brand ledger copied with the marker fails'() {
      const { out, r } = seeded(() => {});
      assert.equal(r.status, 0, r.stderr);
      assert.doesNotMatch(fs.readFileSync(path.join(out, 'checks.md'), 'utf8'), /anti-default/);
      const marked = seeded((edit, src) => {
        fs.cpSync(path.join(src, 'brands/ledger'), path.join(src, 'brands/ledger2'), { recursive: true });
        edit('brands/ledger2/brand.tokens.json', (d) => { Object.assign(brandExt(d), { name: 'ledger2', generated: true }); });
      });
      assert.equal(marked.r.status, 1, marked.r.stderr);
      assert.match(marked.r.stderr, /^anti-default: brand ledger2: overused-sans: font\.sans is "Manrope", /m);
    },

    '[hit-target-token] [reduced-motion-form] systemGate: a hit target in another unit, a spring with no rule, a reduced form nobody draws and an elevation part that is no role each fail alone'() {
      const px = (value, unit = 'px') => ({ value: { value, unit } });
      const doc = (spring, extra = {}) => ({ $extensions: { 'com.orrery': { motion: { spring: { snap: { $reduced: 'opacity', ...spring } } } } }, ...extra });
      const good = { stiffness: 300, damping: 30 }, hit = { 'target.hit-target-min': px(44) };
      const gate = (tokens, d = doc(good)) => systemGate(tokens, d, 'test');
      assert.deepEqual(gate(hit), []);
      assert.deepEqual(gate({ 'target.hit-target-min': px(48) }), []);
      assert.deepEqual(gate({}), ['hit target missing: target.hit-target-min (test)']);
      for (const t of [px(43), px(43.9), px(0), px(44, 'rem'), px(NaN)]) assert.match(gate({ 'target.hit-target-min': t }).join('\n'), /^hit target too small: target\.hit-target-min \(test\) is .*; the floor is 44px$/, JSON.stringify(t));
      assert.deepEqual(gate(hit, doc({ ...good, mass: 1 })), []);
      for (const s of [{ stiffness: 300 }, { damping: 30 }, { ...good, velocity: 2 }, { duration: 0.4, bounce: 0.2 }]) assert.match(gate(hit, doc(s)).join('\n'), /^spring not converted: snap \(test\) has no conversion rule for/, JSON.stringify(s));
      for (const s of [{ ...good, damping: 0 }, { ...good, stiffness: -1 }, { ...good, mass: 0 }, { ...good, damping: '30' }]) assert.match(gate(hit, doc(s)).join('\n'), /^spring not converted: snap \(test\) \w+ must be a number above 0$/, JSON.stringify(s));
      for (const $reduced of ['opacity', 'none', 'instant']) assert.deepEqual(gate(hit, doc({ ...good, $reduced })), [], $reduced);
      for (const $reduced of [undefined, '', 'fade', 'transform', true]) assert.match(gate(hit, doc({ ...good, $reduced })).join('\n'), /^reduced motion form missing: snap \(test\) has \$reduced/, String($reduced));
      const level = (draw, parts) => gate({ ...hit, ...Object.fromEntries(Object.entries(parts).map(([k, original]) => [`elevation.level-1.${k}`, { original }])) }, doc(good, { elevation: { 'level-1': { $extensions: { 'com.orrery': { draw } } } } }));
      const line = { fill: '{color.layer-1}', line: '{color.line}', 'line-width': '{border.hairline}' };
      assert.deepEqual([level('fill', line), level('hairline', line)], [[], []]);
      for (const part of Object.keys(line)) for (const v of ['#fff', undefined]) assert.deepEqual(level('hairline', { ...line, [part]: v }), [`elevation not drawn: elevation.level-1.${part} (test) must point at a role, for example {color.layer-1}`], part);
    },

    '[brand-orrery-neutral] neutralGate: each page, layer and text role is held under the same chroma, missing or in another space fails, and other roles may have a hue'() {
      const roles = ['page', 'layer-1', 'layer-2', 'text', 'text-muted'], grey = srgb('#808080');
      const gate = (change = {}) => neutralGate(Object.fromEntries(Object.entries({ ...Object.fromEntries(roles.map((r) => [r, grey])), accent: srgb('#ff0000'), ...change }).map(([r, value]) => [`color.${r}`, { value }])), 'test');
      assert.deepEqual(gate(), []);
      for (const r of roles) {
        assert.match(gate({ [r]: srgb('#f5f0e8') }).join('\n'), new RegExp(`^not neutral: color\\.${r} \\(test\\) is #f5f0e8, OKLCH chroma`), r);
        assert.deepEqual(gate({ [r]: undefined }), [`not neutral: color.${r} (test) is missing`]);
        assert.deepEqual(gate({ [r]: { colorSpace: 'oklch', components: [0.9, 0, 0] } }), [`not neutral: color.${r} (test) is in oklch; the neutral gate reads srgb`]);
      }
      // Hue is what is refused, whichever it is: a grey a shade off is not one.
      for (const hex of ['#f5f5f7', '#6e6e73', '#ffffff', '#000000']) assert.deepEqual(gate({ page: srgb(hex) }), [], hex);
      for (const hex of ['#ffeeee', '#eeffee', '#eeeeff', '#fff5e0']) assert.equal(gate({ page: srgb(hex) }).length, 1, hex);
    },

    '[signature-moves] signatureProblems: every banned word is found in every field a move has, a reference and a number format have to exist, and placeholders are named'() {
      const problems = (change) => { const d = structuredClone(SIGNATURE_EXAMPLE); change(d); return signatureProblems(d, 'acme').join('\n'); };
      const say = (text, field = 'what') => problems((d) => { d.moves[1][field] = text; });
      for (const [id, texts] of Object.entries({
        'edge-band': ['A left band marks it.', 'Side stripes mark it.', 'A leading bar marks it.', 'An edge border marks it.', 'An accent bar marks it.', 'A border-left marks it.', 'A stripe down its leading side.', 'Bars at the left of rows.'],
        eyebrow: ['An eyebrow.', 'A kicker.', 'An overline.', 'A pretitle.'],
        'mono-caps': ['Set in small caps.', 'Tracked capitals.', 'Letter-spaced caps.', 'Mono uppercase.', 'All-caps labels in mono.'],
        'mono-outside-code': ['Set in mono.', 'Set in monospace.', 'Monospaced dates.'],
        mood: ['A sense of ease.', 'It feels right.', 'A feeling.', 'Good vibes.', 'A mood.', 'Calm rows.', 'Elegant rows.', 'Premium rows.', 'Sleek rows.', 'Modern rows.', 'Clean rows.', 'Minimal rows.', 'Minimalist rows.', 'Delightful rows.'],
      })) for (const text of texts) for (const field of ['name', 'what', 'see']) assert.match(say(text, field), new RegExp(`moves\\[1\\]\\.${field} names a banned move \\(${id}: `), `${field}: ${text}`);
      for (const text of ['Rows sit left of the figure.', 'Commands in mono.', 'Hashes in monospace.', 'A cleaner cut at 4px.', 'Capital letters open each row.']) assert.doesNotMatch(say(text), /banned/, text);
      assert.match(say('One. Two.'), /moves\[1\]\.what is more than one sentence/);
      assert.match(problems((d) => { d.moves[1].name = ` ${d.moves[0].name.toUpperCase()} `; }), /two moves share a name$/);
      assert.match(problems((d) => { d.origin.reference = 'nowhere'; }), /origin\.reference "nowhere" is not a reference id/);
      assert.match(problems((d) => { d.origin.signature = 'Made up.'; }), /origin\.signature is not one of reference /);
      assert.match(problems((d) => { d.composition.numbers = 'loud'; }), /composition\.numbers (?:is "loud"|.*loud)/);
      assert.match(problems((d) => { d.moves[0].what = 'REPLACE: a move'; }), /^placeholder: brand acme: signature\.json moves\[0\]\.what is still the scaffold placeholder/);
    },

    '[anti-default-tokens] defaultTells: every face a round review recorded is a tell, in any slot and any case'() {
      // What the first list held and the round reviews added. A face that is meant to be free again leaves this list too.
      const recorded = ['Space Grotesk', 'Space Mono', 'Manrope', 'Plus Jakarta Sans', 'Bricolage Grotesque', 'Work Sans', 'Public Sans', 'Source Code Pro', 'Inter', 'Fraunces', 'JetBrains Mono'];
      const trips = (family, slot = 'sans') => defaultTells({ name: 'x', modes: [{ id: 'light', tokens: { [`font.${slot}`]: { type: 'fontFamily', value: [family, 'sans-serif'] } } }] }, DEFAULTS).map((h) => h.tell.id);
      for (const f of recorded) for (const slot of ['sans', 'mono', 'display']) for (const name of [f, f.toLowerCase()]) assert.equal(trips(name, slot).length, 1, `${name} in font.${slot}`);
      assert.deepEqual(trips('Karla'), []);
    },

    '[brand-round-distinct] roundGate: round: two brands that match on display type class, ground band and accent sector fail, naming both; one differing axis passes'() {
      const classes = readClasses();
      const axes = (brand, display, page, accent) => ({ brand, display, type: typeClass(classes, display), ground: groundBand(classes, oklch(srgb(page).components)), hue: hueSector(classes, oklch(srgb(accent).components)) });
      // hatchway and steady (lineup round 1): Fraunces on cream with a burnt orange accent.
      const hatchway = axes('hatchway', 'Fraunces', '#f2ede3', '#b33d16'), steady = axes('steady', 'Fraunces', '#f1eee5', '#a63f1b');
      assert.deepEqual([hatchway.type, hatchway.ground, hatchway.hue], ['display-serif', 'light-warm', 'vermilion']);
      assert.deepEqual(roundGate([hatchway, steady]), ['round: brands hatchway and steady match on all three axes: display type display-serif (Fraunces, Fraunces), ground light-warm, accent sector vermilion. Change at least one axis on one of them (npm run brand:seed draws a different direction).']);
      // Newsreader is the same class as Fraunces, so a different family alone does not escape.
      assert.equal(roundGate([hatchway, axes('parley', 'Newsreader', '#f2ede3', '#b33d16')]).length, 1);
      assert.deepEqual(roundGate([hatchway, axes('x', 'Fraunces', '#f2ede3', '#1f5f8b')]), []);
      assert.deepEqual(roundGate([hatchway, axes('x', 'Fraunces', '#e9ebee', '#b33d16')]), []);
      assert.deepEqual(roundGate([hatchway, axes('x', 'Zilla Slab', '#f2ede3', '#b33d16')]), []);
      assert.equal(typeClass(classes, 'No Such Face'), 'unclassified: No Such Face');
    },

    'round: the CLI prints each brand\'s axes and passes on the real brand folders; fewer than two folders is a usage error'() {
      // brand:round only takes generated brands, so the real brands are copied and marked first.
      const src = path.join(tmp, `round-real-${++n}`);
      for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
      const dirs = checker().brands.map((b) => path.join(src, 'brands', b));
      for (const d of dirs) {
        const f = path.join(d, 'brand.tokens.json'), doc = readJson(f);
        brandExt(doc).generated = true;
        fs.writeFileSync(f, JSON.stringify(doc, null, 2));
      }
      const r = run('round.mjs', ...dirs);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^\| orrery \| system-ui \| system \| light-neutral \(light\) \| achromatic \|$/m);
      assert.equal(run('round.mjs').status, 2);
    },

    'seed: every pool passes the anti-default list, and a pool that points at a default is caught'() {
      assert.deepEqual(poolProblems(), []);
      const pools = readJson(path.join(TOKENS, 'checks/references.json'));
      pools.body.push('Inter');
      pools.grounds.cream = { label: 'cream', page: 'x', oklch: { l: { min: 0.94, max: 0.97 }, c: { min: 0.01, max: 0.03 }, h: { min: 70, max: 90 } } };
      pools.references[0].type.push('display-serif');
      pools.mono.push('Space Mono');
      pools.references[1].signature = ['a ruler readout under the figure', 'a stamp'];
      pools.references[2].signature = ['only one'];
      pools.data.ruler = 'a ruler: values as ticks on one scale';
      const bad = poolProblems(pools);
      assert.ok(bad.some((l) => /^seed: body pool family Inter is in tokens\/checks\/defaults\.json$/.test(l)), bad.join('\n'));
      assert.ok(bad.some((l) => /^seed: ground cream overlaps warm-paper-ground /.test(l)), bad.join('\n'));
      assert.ok(bad.some((l) => /names type class display-serif, which a card may never draw$/.test(l)), bad.join('\n'));
      assert.ok(bad.includes('seed: mono pool family Space Mono is in tokens/checks/defaults.json'), bad.join('\n'));
      assert.ok(bad.some((l) => /offers a ruler signature, a round-1 Claude tell: a ruler readout under the figure$/.test(l)), bad.join('\n'));
      assert.ok(bad.some((l) => /must offer 2 to 4 candidate signature components$/.test(l)), bad.join('\n'));
      assert.ok(bad.includes('seed: data display ruler offers a ruler readout, a round-1 Claude tell'), bad.join('\n'));
      const unmapped = readJson(path.join(TOKENS, 'checks/references.json'));
      unmapped.composition.surface.soft = 'glossy';
      delete unmapped.composition.grid['frame-grid'];
      const lines = poolProblems(unmapped);
      assert.ok(lines.includes('seed: corners soft proposes composition.surface "glossy", which tokens/checks/signature.schema.json does not accept (flat, layered, ruled)'), lines.join('\n'));
      assert.ok(lines.some((l) => l.startsWith('seed: structure frame-grid proposes composition.grid undefined')), lines.join('\n'));
    },

    'seed: a seed always prints the same card, every draw avoids the defaults, and seeds 1 to 4 are four references that pass the round check'() {
      assert.equal(card(3, 'p'), card(3, 'p'));
      const classes = readClasses();
      const families = new Set(DEFAULTS.tells.filter((t) => t.kind === 'font').flatMap((t) => t.families));
      for (let seed = 1; seed <= 40; seed++) {
        const d = draw(seed);
        for (const f of [...d.faces, d.body, d.mono]) assert.ok(!families.has(f), `seed ${seed} draws default ${f}`);
        assert.ok(d.ref.type.includes(d.type) && d.ref.hue.includes(d.hue) && d.ref.ground.includes(d.ground), `seed ${seed} strays from its reference`);
        assert.ok(classes.type[d.type].families.includes(d.faces[0]));
      }
      const round = [1, 2, 3, 4].map((seed) => draw(seed));
      assert.equal(new Set(round.map((d) => d.ref.id)).size, 4);
      assert.equal(new Set(round.map((d) => d.type)).size, 4);
      const r = spawnSync(process.execPath, [path.join(TOKENS, 'seed.mjs'), '--seed', '1', '--product', 'a code host'], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^## Brand seed 1: /);
      assert.match(r.stdout, /^Product: a code host\. World: developer tools/m);
      for (const field of ['Reference', 'Display type', 'Body and mono', 'Ground', 'Accent hue', 'Corners', 'Density', 'Page structure', 'Signature component, pick one', 'Data shown as']) assert.match(r.stdout, new RegExp(`^- \\*\\*${field}\\*\\*: `, 'm'));
    },

    'seed: the product picks the reference world; cards offer two signatures, never a ruler, and never one family for display and body'() {
      const refs = readJson(path.join(TOKENS, 'checks/references.json')).references;
      for (const [product, domain] of [['personal health app', 'health'], ['code hosting', 'code'], ['AI chat', 'chat'], ['a budgeting tool for freelancers', 'finance']]) {
        let inside = 0;
        for (let seed = 1; seed <= 40; seed++) {
          const d = draw(seed, product);
          assert.deepEqual(d.domains, [domain], product);
          assert.equal(d.cross, !d.ref.domains.includes(domain), `${product} seed ${seed}: cross is flagged exactly when the reference is outside ${domain}`);
          if (!d.cross) inside++;
          assert.equal(d.signatures.length, 2);
          assert.notEqual(d.signatures[0], d.signatures[1]);
          assert.ok(d.signatures.every((x) => d.ref.signature.includes(x)));
          assert.ok(!d.faces.includes(d.body) && !d.faces.includes(d.mono), `${product} seed ${seed}: ${d.body} or ${d.mono} is also a display option`);
          assert.doesNotMatch(card(seed, product), /\bruler/i);
        }
        assert.ok(inside >= 26, `${product}: ${inside} of 40 draws in its own world`);
      }
      // Seed 19, no product, offered Albert Sans for display and body before the fix.
      for (let seed = 1; seed <= 200; seed++) { const d = draw(seed); assert.ok(!d.faces.includes(d.body), `seed ${seed}`); }
      assert.equal(draw(1, 'something unheard of').domains.length, 0);
      assert.ok(refs.length >= 30);
      assert.ok(refs.every((r) => r.signature.length >= 2 && r.signature.length <= 4));
    },

    'learn: families used by two or more builds without Orrery are proposed, placed by class or generic, and nothing is written without --write'() {
      const dir = path.join(tmp, `learn-${++n}`);
      const page = (fonts, bg) => `<style>:root{--paper:${bg};--serif:${fonts[0]};--sans:${fonts[1]}}body{background:var(--paper)}h1{font-family:var(--serif)}p{font-family:var(--sans)}</style>`;
      for (const [name, html] of [['a', page(['"Sora Serif", Georgia, serif', 'Inter, sans-serif'], '#f2ede3')], ['b', page(['"Sora Serif", serif', '"Mona Sans", sans-serif'], '#ffffff')], ['c', page(['Zilla Slab, serif', '"Mona Sans", sans-serif'], '#f2ede3')]]) {
        fs.mkdirSync(path.join(dir, name), { recursive: true });
        fs.writeFileSync(path.join(dir, name, 'index.html'), html);
      }
      const before = fs.readFileSync(path.join(TOKENS, 'checks/defaults.json'), 'utf8');
      const r = run('learn-defaults.mjs', dir);
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^- Sora Serif to default-display \(a, b\)$/m);
      assert.match(r.stdout, /^- Mona Sans to overused-sans \(b, c\)$/m);
      assert.doesNotMatch(r.stdout, /^- (Zilla Slab|Inter) /m);
      assert.match(r.stdout, /^\| a \| 0\.947 0\.014 84\.6 \| light-warm \| inside \|$/m);
      assert.match(r.stdout, /^\| b \| 1\.000 0\.000 \d+\.\d \| light-neutral \| outside \|$/m);
      assert.equal(fs.readFileSync(path.join(TOKENS, 'checks/defaults.json'), 'utf8'), before);
    },

    'brand:new: scaffolds a generated brand with its seed card; the build fails naming every placeholder; replacing them builds clean'() {
      const src = path.join(tmp, `new-brand-${++n}`);
      for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
      const made = run('new-brand.mjs', 'acme', '--seed', '3', '--product', 'a shipping tracker', '--into', src);
      assert.equal(made.status, 0, made.stderr);
      const dir = path.join(src, 'brands/acme');
      for (const f of ['brand.tokens.json', 'elevation.tokens.json', 'modes/light.tokens.json', 'signature.json', 'seed.md']) assert.ok(fs.existsSync(path.join(dir, f)), f);
      const sig = readJson(path.join(dir, 'signature.json'));
      assert.equal(sig.origin.reference, draw(3, 'a shipping tracker').ref.id);
      assert.deepEqual(sig.composition, composition(draw(3, 'a shipping tracker')), 'the composition axes are the seed card\'s proposal');
      assert.deepEqual(validate(SIGNATURE_SCHEMA, sig), [], 'the scaffold has the schema\'s shape; only its placeholders fail');
      assert.equal(brandExt(readJson(path.join(dir, 'brand.tokens.json'))).generated, true);
      const { $description: _why, ...kit } = readJson(path.join(dir, 'brand.tokens.json')).kit;
      assert.deepEqual(kit, gridTokens(sig.composition), 'the scaffold sets up the base grid in the composition it proposes');
      assert.equal(fs.readFileSync(path.join(dir, 'seed.md'), 'utf8'), card(3, 'a shipping tracker') + '\n');
      assert.equal(run('new-brand.mjs', 'acme', '--seed', '3', '--product', 'x', '--into', src).status, 1, 'an existing brand is not overwritten');
      assert.equal(run('new-brand.mjs', 'Bad Name', '--seed', '3', '--product', 'x', '--into', src).status, 1);
      assert.equal(run('new-brand.mjs', 'other', '--product', 'x', '--into', src).status, 2);
      const out = path.join(tmp, `new-brand-out-${n}`);
      const bad = run('build.mjs', '--source', src, '--out', out);
      assert.equal(bad.status, 1, bad.stderr);
      assert.match(bad.stderr, /^placeholder: brand acme, mode light: color\.accent is still the scaffold placeholder #ff00ff; replace it /m);
      assert.match(bad.stderr, /^placeholder: brand acme: font\.sans is still the scaffold placeholder "REPLACE-sans"; /m);
      assert.match(bad.stderr, /^placeholder: brand acme: font\.mono is still the scaffold placeholder "REPLACE-mono"; /m);
      for (const p of ['origin.signature', 'moves[0].name', 'moves[0].what', 'moves[0].see', 'moves[1].name', 'moves[1].what', 'moves[1].see']) assert.match(bad.stderr, new RegExp(`^placeholder: brand acme: signature\\.json ${p.replace(/[.[\]]/g, '\\$&')} is still the scaffold placeholder; `, 'm'));
      assert.doesNotMatch(bad.stderr, /^signature: /m, 'placeholders are reported alone');
      assert.equal(fs.existsSync(out), false);
      // Replace every placeholder: ledger's light colors and two families outside tokens/checks/defaults.json. Only then does it build, with the anti-default gate on.
      const filled = readJson(path.join(TOKENS, 'brands/ledger/modes/light.tokens.json'));
      const mode = readJson(path.join(dir, 'modes/light.tokens.json'));
      mode.color = filled.color;
      fs.writeFileSync(path.join(dir, 'modes/light.tokens.json'), JSON.stringify(mode, null, 2));
      const brand = readJson(path.join(dir, 'brand.tokens.json'));
      brand.font.sans = { $value: ['Sora', 'sans-serif'] };
      brand.font.mono = { $value: ['Commit Mono', 'monospace'] };
      fs.writeFileSync(path.join(dir, 'brand.tokens.json'), JSON.stringify(brand, null, 2));
      const sigOnly = run('build.mjs', '--source', src, '--out', out);
      assert.equal(sigOnly.status, 1, 'fonts and colors filled, signature still placeholders');
      assert.deepEqual(sigOnly.stderr.trim().split('\n').filter((l) => !l.startsWith('placeholder: brand acme: signature.json ')), []);
      const ref = readJson(path.join(TOKENS, 'checks/references.json')).references.find((r) => r.id === sig.origin.reference);
      fs.writeFileSync(path.join(dir, 'signature.json'), JSON.stringify({ ...sig, origin: { ...sig.origin, signature: ref.signature[0] }, moves: SIGNATURE_EXAMPLE.moves }, null, 2));
      const ok = run('build.mjs', '--source', src, '--out', out);
      assert.equal(ok.status, 0, ok.stderr);
      assert.ok(fs.existsSync(path.join(out, 'css/acme.css')));
    },

    'brand:round: rejects a listed brand without the generated marker, saying how to add it, and names only that brand'() {
      const src = path.join(tmp, `round-marker-${++n}`);
      fs.cpSync(path.join(TOKENS, 'base'), path.join(src, 'base'), { recursive: true });
      for (const b of ['ledger', 'console']) fs.cpSync(path.join(TOKENS, 'brands', b), path.join(src, 'brands', b), { recursive: true });
      const f = path.join(src, 'brands/console/brand.tokens.json'), doc = readJson(f);
      brandExt(doc).generated = true;
      fs.writeFileSync(f, JSON.stringify(doc, null, 2));
      const r = run('round.mjs', path.join(src, 'brands/ledger'), path.join(src, 'brands/console'));
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^brand:round: brand ledger is not marked generated; add "generated": true under \$extensions\.com\.orrery in tokens\/brands\/ledger\/brand\.tokens\.json /m);
      assert.doesNotMatch(r.stderr, /brand console/);
    },

    '[grid-tokens] gridGate: other columns, a pane ratio the columns do not divide into or the page has no room for, a lead outside 0 to 1, no gutter, or a grid character the tokens do not draw fails the build, naming the brand and the token'() {
      const build = (edit, character) => {
        const src = path.join(tmp, `grid-${++n}`), out = path.join(tmp, `grid-out-${n}`);
        for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
        const file = path.join(src, 'brands/riot/brand.tokens.json'), brand = readJson(file);
        edit(brand.kit, brand);
        fs.writeFileSync(file, JSON.stringify(brand, null, 2));
        if (character) {
          const example = readJson(path.join(TOKENS, 'checks/signature.example.json'));
          example.composition.grid = character;
          fs.writeFileSync(path.join(src, 'brands/riot/signature.json'), JSON.stringify(example, null, 2));
        }
        const r = run('build.mjs', '--source', src, '--out', out);
        return { ...r, wrote: fs.existsSync(out) };
      };
      for (const [edit, line] of [
        [(k) => { k['layout-split'].$value = 1.7; }, /^off the grid: kit\.layout-split \(brand riot, mode light\) is 1\.7, which does not divide 12 columns; use 1, 2, 3$/m],
        [(k) => { k['layout-split'].$value = 5; }, /^off the grid: kit\.layout-split \(brand riot, mode light\) is 5, so the panes need 920px to stand side by side and kit\.layout-max-width is 880px; use 1, 2, 3$/m],
        [(k) => { k['layout-max-width'].$value = { value: 400, unit: 'px' }; }, /; no ratio fits; widen kit\.layout-max-width to 506px or more$/m],
        [(k) => { k['layout-gutter'].$value = { value: 3, unit: 'rem' }; }, /^off the grid: kit\.layout-gutter \(brand riot, mode light\) is in rem; /m],
        [(k, d) => { d.grid = { 'grid-columns': { $value: 10 } }; }, /^off the grid: grid\.grid-columns \(brand riot, mode light\) is 10; /m],
        [(k) => { k['layout-split'].$value = 4; }, /^off the grid: kit\.layout-split \(brand riot, mode light\) is 4, /m],
        [(k) => { k['layout-lead'].$value = 1.2; }, /^off the grid: kit\.layout-lead \(brand riot, mode light\) is 1\.2; /m],
        [(k) => { k['layout-gap'].$value = { value: 0, unit: 'px' }; }, /^off the grid: kit\.layout-gap \(brand riot, mode light\) is 0; /m],
      ]) {
        const r = build(edit);
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, line);
        assert.equal(r.wrote, false);
      }
      // riot is asymmetric (lead 0, 2 to 1): that character builds, and every other one is named.
      const own = build(() => {}, 'asymmetric');
      assert.equal(own.status, 0, own.stderr);
      for (const other of ['full-bleed', 'inset-column', 'even-grid']) {
        const r = build(() => {}, other);
        assert.equal(r.status, 1, other);
        assert.match(r.stderr, new RegExp(`^off the grid: brand riot, mode light: signature\\.json says ${other}, which means `, 'm'));
      }
      // Every character and density brand:new can write passes the gate it is held to.
      const px = (v) => ({ '{spacing.layout-wide}': 1600, '{spacing.layout-report}': 1240, '{spacing.space-12}': 12, '{grid.grid-gutter-tight}': 16, '{grid.grid-gutter-standard}': 24 })[v] ?? v.value ?? v;
      for (const grid of SIGNATURE_SCHEMA.properties.composition.properties.grid.enum) {
        for (const density of SIGNATURE_SCHEMA.properties.composition.properties.density.enum) {
          const kit = gridTokens({ grid, density });
          const tokens = { 'grid.grid-columns': { value: 12 }, 'grid.grid-max-width': { value: { value: 1440 } }, 'spacing.layout-label': { value: { value: 140 } }, 'spacing.layout-rail': { value: { value: 300 } }, 'kit.layout-header-gap': { value: { value: 32 } }, 'kit.layout-section-gap': { value: { value: 48 } }, 'kit.layout-seam': { value: { value: 48 } }, ...Object.fromEntries(Object.entries(kit).map(([k, t]) => [`kit.${k}`, { value: px(t.$value) }])) };
          assert.deepEqual(gridGate(tokens, 'x', grid), [], `${grid} ${density}`);
        }
      }
    },

    '[grid-tokens] gridGate: a header gap that is not between the layout gap and the section gap, a section gap under twice the layout gap or a seam under twice the gutter fails the build, naming the brand and the token; one exactly twice passes'() {
      const build = (kit) => {
        const src = path.join(tmp, `rhythm-${++n}`), out = path.join(tmp, `rhythm-out-${n}`);
        for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
        const file = path.join(src, 'brands/riot/brand.tokens.json'), brand = readJson(file);
        for (const [name, step] of Object.entries(kit)) brand.kit[name] = { $value: `{spacing.space-${step}}` };
        fs.writeFileSync(file, JSON.stringify(brand, null, 2));
        const r = run('build.mjs', '--source', src, '--out', out);
        return { ...r, wrote: fs.existsSync(out) };
      };
      // riot: a gutter of 16, 32 under the header and 48 between sections.
      for (const [kit, line] of [
        [{ 'layout-header-gap': 16 }, /^off the rhythm: kit\.layout-header-gap \(brand riot, mode light\) is 16px; it must be more than kit\.layout-gap \(16px\) and less than kit\.layout-section-gap \(48px\)/m],
        [{ 'layout-header-gap': 48 }, /^off the rhythm: kit\.layout-header-gap \(brand riot, mode light\) is 48px; /m],
        [{ 'layout-header-gap': 20, 'layout-section-gap': 24 }, /^off the rhythm: kit\.layout-section-gap \(brand riot, mode light\) is 24px; it must be at least twice kit\.layout-gap \(16px\)/m],
        [{ 'layout-seam': 24 }, /^off the rhythm: kit\.layout-seam \(brand riot, mode light\) is 24px; it must be at least twice kit\.layout-gap \(16px\)/m],
      ]) {
        const r = build(kit);
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, line);
        assert.equal(r.stderr.match(/^off the rhythm: /gm).length, r.stderr.match(/^off the rhythm: .*brand riot/gm).length, 'no other brand is named');
        assert.equal(r.wrote, false);
      }
      const least = build({ 'layout-header-gap': 20, 'layout-section-gap': 32, 'layout-seam': 32 });
      assert.equal(least.status, 0, least.stderr);
    },

    '[signature-moves] signatureGate: signature: a banned move (edge band, left stripe, eyebrow, mono caps, mono outside code, a mood) fails the build, naming the brand, the move, the field and the pattern; the worked example passes'() {
      const clean = seeded((edit, src) => addBrand(edit, src, 'acme', gen));
      assert.equal(clean.r.status, 0, clean.r.stderr);
      const cases = [
        ['what', 'Every row carries a 3px accent stripe on its left edge.', 'edge-band'],
        ['see', 'Each block has a left-edge band in the accent colour.', 'edge-band'],
        ['what', 'Each list row gets a border-left in the brand hue.', 'edge-band'],
        ['what', 'A coloured bar runs down the left of every card.', 'edge-band'],
        ['name', 'Section eyebrows', 'eyebrow'],
        ['what', 'A kicker above each heading names its group.', 'eyebrow'],
        ['what', 'Every section title is set in tracked caps.', 'mono-caps'],
        ['see', 'Small labels in uppercase monospace above each figure.', 'mono-caps'],
        ['what', 'Figures and dates are set in monospaced type so columns align.', 'mono-outside-code'],
        ['what', 'The page carries a sense of calm through generous spacing.', 'mood'],
        ['see', 'It feels premium.', 'mood'],
      ];
      for (const [field, text, id] of cases) {
        const { out, r } = seeded((edit, src) => {
          addBrand(edit, src, 'acme', gen);
          const f = path.join(src, 'brands/acme/signature.json'), doc = readJson(f);
          doc.moves[1][field] = text;
          fs.writeFileSync(f, JSON.stringify(doc, null, 2));
        });
        assert.equal(r.status, 1, `${text}\n${r.stderr}`);
        assert.match(r.stderr, new RegExp(`^signature: brand acme: signature\\.json moves\\[1\\]\\.${field} names a banned move \\(${id}: "[^"]+"\\): `, 'm'), text);
        assert.equal(fs.existsSync(out), false);
      }
      // Concrete moves that only sound close pass: a shared rule at the column edge, mono for code, a rule between rows.
      const ok = (what) => signatureProblems({ ...SIGNATURE_EXAMPLE, moves: [{ ...SIGNATURE_EXAMPLE.moves[0], what }, SIGNATURE_EXAMPLE.moves[1]] }, 'x');
      for (const what of ['Every list row hangs off a 2px rule at the left of the content column.', 'Commands and file paths are set in mono, as code.', 'A hairline rule separates rows, with 2.5px gaps, e.g. in tables.']) assert.deepEqual(ok(what), [], what);
      // Capitals do not change the answer: a banned word that opens a sentence is banned, and one that says code is still code.
      for (const [what, id] of [['Eyebrows name each group.', 'eyebrow'], ['MONOSPACED figures line up in columns.', 'mono-outside-code']]) assert.match(ok(what).join('\n'), new RegExp(`names a banned move \\(${id}: `), what);
      assert.deepEqual(ok('Code and paths are set in mono.'), []);
    },

    'signature: a generated brand needs one and a hand-made brand does not; shape, reference, numbers and one-sentence errors are named'() {
      const missing = seeded((edit, src) => { addBrand(edit, src, 'acme', gen); fs.rmSync(path.join(src, 'brands/acme/signature.json')); });
      assert.equal(missing.r.status, 1);
      assert.match(missing.r.stderr, /^signature: brand acme is marked generated but has no signature\.json; /m);
      const handMade = seeded((edit, src) => { addBrand(edit, src, 'acme'); fs.rmSync(path.join(src, 'brands/acme/signature.json')); });
      assert.equal(handMade.r.status, 0, handMade.r.stderr);
      const problems = (change) => { const d = structuredClone(SIGNATURE_EXAMPLE); change(d); return signatureProblems(d, 'acme'); };
      assert.deepEqual(problems((d) => { d.moves = d.moves.slice(0, 1); }), ['signature: brand acme: signature.json moves has 1; it needs 2 to 3']);
      assert.deepEqual(problems((d) => { d.moves.push(d.moves[0]); }), ['signature: brand acme: signature.json moves has 4; it needs 2 to 3']);
      assert.deepEqual(problems((d) => { d.moves[0].where = 'everywhere'; }), ['signature: brand acme: signature.json moves[0].where is "everywhere"; use one of product, settings, both']);
      assert.deepEqual(problems((d) => { delete d.moves[1].see; d.mood = 'x'; }), ['signature: brand acme: signature.json moves[1].see is missing', 'signature: brand acme: signature.json mood is not a field of the signature schema']);
      assert.deepEqual(problems((d) => { d.composition.density = 'compact'; }), ['signature: brand acme: signature.json composition.density is "compact"; use one of airy, regular, dense']);
      assert.deepEqual(problems((d) => { d.origin.reference = 'moon'; }), ['signature: brand acme: signature.json origin.reference "moon" is not a reference id in tokens/checks/references.json']);
      assert.match(problems((d) => { d.origin.signature = 'a timetable'; })[0], /^signature: brand acme: signature\.json origin\.signature is not one of reference railway-timetable's signatures \("a time column: bold hours, light minutes"; /);
      assert.match(problems((d) => { d.composition.numbers = 'sparkline'; })[0], /^signature: brand acme: signature\.json composition\.numbers is "sparkline"; use a key of data /);
      assert.deepEqual(problems((d) => { d.moves[0].what = 'Bold hours. Light minutes.'; }), ['signature: brand acme: signature.json moves[0].what is more than one sentence; say what the move is in one']);
      assert.deepEqual(problems((d) => { d.moves[1].name = d.moves[0].name.toUpperCase(); }), ['signature: brand acme: signature.json two moves share a name']);
      const notJson = seeded((edit, src) => { addBrand(edit, src, 'acme'); fs.writeFileSync(path.join(src, 'brands/acme/signature.json'), '{'); });
      assert.match(notJson.r.stderr, /^signature: brand acme: signature\.json is not valid JSON: /m);
    },

    '[role-note-contrast] notePairs: a note that says a role reads on a surface where it fails contrast fails the build, naming brand, mode and ratio; what a note rules out is not a promise'() {
      const base = readJson(path.join(TOKENS, 'base/roles.tokens.json'));
      assert.ok(notePairs(base).length > 0);
      // The hairline is far too faint for text on any surface.
      for (const [role, note, line] of [
        ['line', 'The hairline. Reads on `page` and `layer-2`.', 'color.line on color.layer-2'],
        ['layer-2', 'Second layer: insets and chips. Text on it is `text` or `line`.', 'color.line on color.layer-2'],
      ]) {
        const { out, r } = seeded((edit) => edit('base/roles.tokens.json', (d) => { d.color[role].$description = note; }));
        assert.equal(r.status, 1, note);
        assert.match(r.stderr, new RegExp(`^contrast: brand orrery, mode light: ${line} is \\d+\\.\\d\\d:1, needs 4\\.5:1 \\(text\\), or opt out in `, 'm'));
        assert.equal(fs.existsSync(out), false);
      }
      // What a note rules out, or says about another role, is not a promise.
      const read = (note) => notePairs({ color: { ...base.color, probe: { $description: note } } }).filter((p) => p.from.startsWith('probe')).map((p) => `${p.role} ${p.surface} ${p.kind}`);
      assert.deepEqual(read('Reads on `page` only, never on `layer-2`; on `layer-1` use `text`. Not text on an `accent` fill.'), ['color.probe color.page text']);
      assert.deepEqual(read('Its edge is a `line-strong` border that reads at 3:1 against `page`. Reads at 3:1 against `field`.'), ['color.probe color.field ui']);
      assert.deepEqual(read('Text on it is `text`, never `text-muted`; as a fill its text is `on-positive`.'), ['color.text color.probe text', 'color.on-positive color.probe text']);
    },

    "[brand-override-value] overrides: a brand entry that lost its $value, holds a bare value, or names a role or kit hook nothing reads fails, naming the brand, the file and the path; a brand's own color that another token points at passes"() {
      const seed = (brand, file, change) => seeded((edit) => edit(`brands/${brand}/${file}`, change)).r;
      const lost = seed('launch', 'brand.tokens.json', (d) => { d.kit['row-rule'] = {}; (d.radius ??= {})['radius-panel'] = { $description: 'Soft.' }; });
      assert.equal(lost.status, 1);
      for (const p of ['radius\\.radius-panel', 'kit\\.row-rule']) assert.match(lost.stderr, new RegExp(`^no value: brand launch, brand\\.tokens\\.json, names ${p} with no \\$value`, 'm'));
      // A group with nothing in it names no token; one the base does not have is a stray name.
      const empty = seed('riot', 'brand.tokens.json', (d) => { d.kit = {}; d.border = {}; });
      assert.equal(empty.status, 0, empty.stderr);
      assert.match(seed('riot', 'brand.tokens.json', (d) => { d.borders = {}; }).stderr, /^no value: brand riot, brand\.tokens\.json, names borders with no \$value/);
      assert.match(seed('riot', 'brand.tokens.json', (d) => { d.kit['chart-grid'] = { value: 0, unit: 'px' }; }).stderr, /^no value: brand riot, brand\.tokens\.json, writes kit\.chart-grid\.value as 0, which is not a token/);
      assert.match(seed('riot', 'brand.tokens.json', (d) => { d.kit['chart-curve'] = 1; }).stderr, /^no value: brand riot, brand\.tokens\.json, writes kit\.chart-curve as 1/);
      assert.match(seed('ledger', 'modes/dark.tokens.json', (d) => { delete d.color.positive.$value; }).stderr, /^no value: brand ledger, modes\/dark\.tokens\.json, names color\.positive with no \$value/);
      assert.match(seed('console', 'brand.tokens.json', (d) => { d.kit['nav-activ-weight'] = { $value: 600 }; }).stderr, /^unknown kit hook: brand console, brand\.tokens\.json, sets kit\.nav-activ-weight/);
      assert.match(seed('ledger', 'modes/light.tokens.json', (d) => { d.color.gain = d.color.positive; }).stderr, /^unknown role: brand ledger, modes\/light\.tokens\.json, sets color\.gain/);
      // A brand's own color is read when a role points at it, through another of its own colors too, and not when only an unread color does.
      const own = (change) => seeded((edit) => { for (const m of ['light', 'dark']) edit(`brands/ledger/modes/${m}.tokens.json`, (d) => { d.color['bank-green'] = { $value: d.color.accent.$value }; change(d.color); }); }).r;
      const green = own((c) => { c.leaf = { $value: '{color.bank-green}' }; c.accent.$value = '{color.leaf}'; c.selected.$value = '{color.bank-green}'; });
      assert.equal(green.status, 0, green.stderr);
      assert.match(own((c) => { c.leaf = { $value: '{color.bank-green}' }; }).stderr, /^unknown role: brand ledger, modes\/dark\.tokens\.json, sets color\.bank-green, .*\nunknown role: .* sets color\.leaf, /);
      // Any name an alias can hold is read, not only lowercase words; a spare step of a pasted palette is told what to do.
      for (const name of ['deep_navy', 'bleu-foncé', '900', 'Deep Navy']) {
        const named = own((c) => { c[name] = { $value: c.text.$value }; c.text.$value = `{color.${name}}`; c.selected.$value = `{color.${name}}`; delete c['bank-green']; });
        assert.equal(named.status, 0, `${name}: ${named.stderr}`);
      }
      assert.match(own(() => {}).stderr, /sets color\.bank-green, .* so nothing reads it; remove it, or point a role at it \(/);
      assert.deepEqual([...readPaths([{ color: { accent: { $value: '{color.green}' }, a: { $value: '{color.b}' } } }], { color: { accent: {} } })], ['color.green']);
      // A note beside values the modes set claims no value of its own; a note on a group claims no token.
      const note = seeded((edit) => edit('brands/ledger/brand.tokens.json', (d) => { d.color = { $description: 'Bank green on cool gray.', accent: { $description: 'The green of the bank notes.' } }; d.radius.$description = 'Soft.'; })).r;
      assert.equal(note.status, 0, note.stderr);
      // In a mode file a note may stand over the value the brand's own file sets; an entry with nothing in it lost the mode's value.
      const over = (entry) => seeded((edit, src) => {
        const { positive } = readJson(path.join(src, 'brands/ledger/modes/dark.tokens.json')).color;
        edit('brands/ledger/brand.tokens.json', (d) => { (d.color ??= {}).positive = { $value: positive.$value }; });
        edit('brands/ledger/modes/dark.tokens.json', (d) => { d.color.positive = entry; });
      }).r;
      const kept = over({ $description: 'Gains.' });
      assert.equal(kept.status, 0, kept.stderr);
      assert.match(over({}).stderr, /^no value: brand ledger, modes\/dark\.tokens\.json, names color\.positive with no \$value, so it sets nothing, silently; /);
      // A group that only names its web fonts claims no token.
      assert.deepEqual(overrideGate({ font: { $extensions: { 'com.orrery': { fonts: [] } } } }, {}, 'x'), []);
      assert.deepEqual(checker().brands.flatMap((b) => checker().overrides(b)), []);
    },

    '[roles-hold-no-color] overrides: a color role given a value in the base roles file fails, naming the role'() {
      const { out, r } = seeded((edit) => edit('base/roles.tokens.json', (d) => { d.color.tip = { $value: srgb('#0a5cc0'), $description: 'A tip.' }; }));
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^role with a value: color\.tip in base\/roles\.tokens\.json has a \$value; /);
      assert.equal(fs.existsSync(out), false);
    },

    "[status-meaning] statusMeaning: success and failure colors in each other's place fail, naming brand, mode and role, also when brand orrery holds the swap; a blue success color passes"() {
      const swap = (brand, mode) => seeded((edit) => edit(`brands/${brand}/modes/${mode}.tokens.json`, (d) => { [d.color.positive, d.color.negative] = [d.color.negative, d.color.positive]; })).r;
      const ledger = swap('ledger', 'dark');
      assert.equal(ledger.status, 1);
      assert.match(ledger.stderr, /^status meaning: color\.positive \(brand ledger, mode dark\) is #[0-9a-f]{6}, the hue brand orrery gives color\.negative; /m);
      assert.match(ledger.stderr, /^status meaning: color\.negative \(brand ledger, mode dark\) is #[0-9a-f]{6}, the hue brand orrery gives color\.positive; /m);
      assert.match(swap('orrery', 'light').stderr, /^status meaning: color\.positive \(brand \w+, mode light\) .* here or in brand orrery\?\), or opt out in /m);
      const ref = Object.fromEntries([['positive', '#15702f'], ['negative', '#cf222e'], ['caution', '#875a00']].map(([k, v]) => [`color.${k}`, { value: srgb(v) }]));
      const read = (positive, negative, caution) => statusMeaning(Object.fromEntries(Object.entries({ positive, negative, caution }).map(([k, v]) => [`color.${k}`, { value: srgb(v) }])), ref, 'x').map((l) => /color\.(\w+)/.exec(l)[1]);
      assert.deepEqual(read('#0a5cc0', '#a83a00', '#7a6000'), [], 'blue for good and orange for bad, a color-blind safe pair');
      assert.deepEqual(read('#b3261e', '#b30000', '#875a00'), ['positive'], 'one reversed role is enough');
      assert.deepEqual(read('#15702f', '#875a00', '#cf222e'), ['negative', 'caution'], 'warning and failure traded');
      assert.deepEqual(read('#444444', '#333333', '#555555'), [], 'grays carry no hue to read');
      // A brand that means it says so.
      const { r } = seeded((edit) => {
        edit('brands/ledger/modes/dark.tokens.json', (d) => { for (const p of ['', 'on-']) [d.color[`${p}positive`], d.color[`${p}negative`]] = [d.color[`${p}negative`], d.color[`${p}positive`]]; });
        edit('brands/ledger/brand.tokens.json', (d) => { brandExt(d).optOut = [{ check: 'status-meaning', mode: 'dark', reason: 'Gains are red in this market.' }]; });
      });
      assert.equal(r.status, 0, r.stderr);
    },

    '[status-apart] statusApart: a status role the same color as the accent, the selected fill or another status role, or a hair off it, fails, naming both; a green accent beside a different green passes, and so do grays'() {
      const set = (role, to) => seeded((edit) => edit('brands/riot/modes/dark.tokens.json', (d) => { d.color.negative.$value = srgb('#ff4b2b'); d.color[role].$value = to(d); })).r;
      assert.match(set('negative', (d) => d.color.accent.$value).stderr, /^status not told apart: color\.negative and color\.accent \(brand riot, mode dark\) are the same color to the eye \(#[0-9a-f]{6} and #[0-9a-f]{6}\); /m);
      assert.match(set('caution', () => srgb('#ff5030')).stderr, /^status not told apart: color\.negative and color\.caution \(brand riot, mode dark\) /m);
      const read = (positive, accent) => statusApart(Object.fromEntries(Object.entries({ positive, accent }).map(([k, v]) => [`color.${k}`, { value: srgb(v) }])), 'x').length;
      assert.equal(read('#3a7408', '#0a6b4d'), 0, 'ledger: bank green beside its own green for gains');
      assert.equal(read('#0c6d4f', '#0a6b4d'), 1, 'a hair off the accent is still the accent');
      assert.equal(read('#111111', '#111111'), 0, 'ink for good news in an ink-only brand spends no status color');
    },

    '[mode-ground] modeGroundGate: a dark mode copied from light, and two modes traded, fail, naming the brand; one page color kept in both modes passes, and so does a saturated or dark light page over a darker dark one'() {
      const page = (brand, change) => seeded((edit, src) => {
        const [light, dark] = ['light', 'dark'].map((m) => readJson(path.join(src, `brands/${brand}/modes/${m}.tokens.json`)).color);
        for (const [m, color] of Object.entries(change(light, dark))) edit(`brands/${brand}/modes/${m}.tokens.json`, (d) => { d.color = color; });
      }).r;
      const copied = page('launch', (light) => ({ dark: light }));
      assert.equal(copied.status, 1);
      // Launch keeps its own dark shadows: the colors alone make it a copy. The opt-out is named once.
      assert.match(copied.stderr, /^mode ground: every color of brand launch is the same in light and in dark, [^{]*\{ "check": "mode-ground", "reason": "<why>" \}$/m);
      const fixed = page('launch', (light) => ({ dark: { ...light, accent: { $value: '{color.text}' }, 'on-accent': { $value: '{color.page}' } } }));
      assert.equal(fixed.status, 0, fixed.stderr);
      assert.match(page('riot', (light, dark) => ({ light: dark, dark: light })).stderr, /^mode ground: color\.page \(brand riot\) is #[0-9a-f]{6} in light and #[0-9a-f]{6} in dark, so the light page is darker than the dark one; /m);
      const modes = (pages, text = {}) => modeGroundGate(Object.entries(pages).map(([id, hex]) => ({ id, tokens: { 'color.page': { value: srgb(hex) }, 'color.text': { value: srgb(text[id] ?? '#808080') } } })), 'x').length;
      const two = { light: '#0a5cc0', dark: '#cf222e' };
      assert.deepEqual([modes({ light: '#f5e400', dark: '#f5e400' }, two), modes({ light: '#fafafa', dark: '#fbfbfb' }, two), modes({ light: '#fafafa', dark: '#fbfbfb' }), modes({ light: '#cccccc', dark: '#ffffff' }, two)], [0, 0, 1, 1]);
      assert.deepEqual([modes({ light: '#1f3bd6', dark: '#0a1240' }), modes({ light: '#222222', dark: '#000000' }), modes({ light: '#111111' }), modes({ dark: '#ffffff' })], [0, 0, 0, 0]);
    },

    '[focus-ring-width] ringGate: a focus ring as thin as a hairline fails in the base and in a brand, naming both widths, and a thicker one passes, in px or rem'() {
      const px = (value) => ({ $value: { value, unit: 'px' } });
      const base = seeded((edit) => edit('base/core.tokens.json', (d) => { d.border['ring-width'].$value = d.border['line-width'].$value; })).r;
      assert.match(base.stderr, /^focus ring too thin: border\.ring-width \(brand orrery, mode light\) is (\d+px); it must be wider than the \1 hairline \(/m);
      const brand = seeded((edit) => edit('brands/riot/brand.tokens.json', (d) => { (d.border ??= {})['ring-width'] = px(0.5); })).r;
      assert.match(brand.stderr, /^focus ring too thin: border\.ring-width \(brand riot, mode light\) is 0\.5px; /m);
      assert.doesNotMatch(brand.stderr, /brand orrery/);
      const ring = (value, unit, line = 1) => ringGate({ 'border.ring-width': { value: { value, unit } }, 'border.line-width': { value: { value: line, unit: 'px' } } }, 1, 'x').length;
      assert.deepEqual([ring(3, 'px'), ring(0.1875, 'rem'), ring(0.0625, 'rem'), ring(0, 'px'), ring(3, 'px', 3), ring(1, 'px', 0.5)], [0, 0, 1, 1, 0, 0]);
    },

    "[measure-unit] measureGate: a prose measure in rem or px fails in the base, naming the value, and another em length passes, as does a brand's own unit"() {
      const measure = (value, unit) => measureGate({ 'spacing.layout-measure': { value: { value, unit } } }, 'x').length;
      const { r } = seeded((edit) => edit('base/core.tokens.json', (d) => { d.spacing['layout-measure'].$value = { value: 640, unit: 'px' }; }));
      assert.match(r.stderr, /^measure unit: spacing\.layout-measure \(brand orrery, mode light\) is 640px; /m);
      assert.deepEqual([measure(40, 'rem'), measure(66, 'ch'), measure(38, 'em')], [1, 1, 0]);
      const brand = seeded((edit) => edit('brands/riot/brand.tokens.json', (d) => { d.spacing = { 'layout-measure': { $value: { value: 40, unit: 'rem' } } }; })).r;
      assert.equal(brand.status, 0, brand.stderr);
    },

    "[font-fallback] fontFallbackGate: a font stack that is only the brand's web fonts fails, naming the token and the stack; an installed face or any generic passes"() {
      const { r } = seeded((edit) => edit('brands/ledger/brand.tokens.json', (d) => { d.font.mono.$value = ['JetBrains Mono', 'Manrope']; }));
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^font fallback: font\.mono \(brand ledger, mode light\) is "JetBrains Mono", "Manrope", only fonts loaded from the web; /m);
      const url = 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&family=Fraunces&display=swap';
      const stack = (...value) => fontFallbackGate({ 'font.display': { type: 'fontFamily', value } }, [url], 'x').length;
      assert.deepEqual([stack('Space Grotesk'), stack('Fraunces'), stack('Fraunces', 'Georgia'), stack('Space Grotesk', 'sans-serif'), stack('Georgia'), stack('system-ui')], [1, 1, 0, 0, 0, 0]);
    },

    "[tracking-floor] trackingGate: a tracking step tighter than every type role fails in the base, naming the step and the tightest role; one a role carries passes, and so does a brand's tighter display type"() {
      const tight = (value, file = 'base/scales.tokens.json') => seeded((edit) => edit(file, (d) => { (d.tracking ??= { $type: 'dimension' })['tracking-tight'] = { $value: { value, unit: 'em' } }; })).r;
      assert.match(tight(-0.06).stderr, /^tracking too tight: tracking\.tracking-tight \(brand orrery, mode light\) is -0\.06em; the tightest type role, type\.sans\.title, carries -0\.\d+em/m);
      assert.equal(tight(-0.045, 'brands/riot/brand.tokens.json').status, 0);
      assert.equal(tight(-0.01).status, 0);
    },

    '[current-page-marked] navMarkGate: a current navigation item with no fill, no underline, no other weight and the color of every other row fails, naming the brand and both colors; any one difference passes, the text color alone included'() {
      const px = (value) => ({ value, unit: 'px' });
      // One color for both text roles, and no fill, line or weight of its own: nothing is left to tell the current item by.
      const nav = (hooks, brand) => seeded((edit) => {
        edit(hooks, (d) => { for (const [k, v] of Object.entries({ 'nav-active-fill': 0, 'nav-active-weight': 500, 'weight-label': 500, 'nav-active-underline': px(0) })) d.kit[k] = { ...d.kit[k], $value: v }; });
        if (brand) edit(`brands/${brand}/modes/light.tokens.json`, (d) => { d.color['text-muted'].$value = '{color.text}'; });
      }).r;
      const base = 'base/kit.tokens.json', riot = 'brands/riot/brand.tokens.json';
      assert.match(nav(base, 'orrery').stderr, /^current page not marked: brand orrery, mode light draws the current navigation item with no fill, no underline, the weight of every other label \(500\) and color\.text #[0-9a-f]{6} beside color\.text-muted #[0-9a-f]{6}, /m);
      assert.match(nav(riot, 'riot').stderr, /^current page not marked: brand riot, mode light /m);
      for (const file of [base, riot]) assert.equal(nav(file).status, 0, 'the current row reads text and the others text-muted, which is a mark');
      const hooks = (fill, line, weight, muted = '#111111') => navMarkGate({ ...Object.fromEntries(Object.entries({ 'nav-active-fill': fill, 'nav-active-underline': px(line), 'nav-active-weight': weight, 'weight-label': 500 }).map(([k, value]) => [`kit.${k}`, { value }])), 'color.text': { value: srgb('#111111') }, 'color.text-muted': { value: srgb(muted) } }, 'x').length;
      // Muted text can be the text color, see-through: solar's is, and it is a different color on the page.
      const faded = seeded((edit) => edit('brands/solar/brand.tokens.json', (d) => { for (const [k, v] of Object.entries({ 'nav-active-fill': 0, 'nav-active-weight': 500, 'weight-label': 500, 'nav-active-underline': px(0) })) d.kit[k] = { $value: v }; })).r;
      assert.equal(faded.status, 0, faded.stderr);
      assert.deepEqual([hooks(0, 0, 500), hooks(0, 0, 500, '#121212'), hooks(1, 0, 500), hooks(0, 1, 500), hooks(0, 0, 400), hooks(0, 0, 500, '#555555')], [1, 1, 0, 0, 0, 0]);
    },

    '[kit-hook-scale] kitScaleGate: a kit space or corner that is a literal or points at another scale fails, naming the hook, as does a number outside the range its base note states, whatever note the brand writes; a step or 0 passes'() {
      const kit = (file, name, value) => seeded((edit) => edit(file, (d) => { d.kit[name] = { ...d.kit[name], $value: value }; })).r;
      const px = (value) => ({ value, unit: 'px' });
      const base = 'base/kit.tokens.json', brand = 'brands/console/brand.tokens.json';
      assert.match(kit(base, 'row-pad', px(10)).stderr, /^off the space scale: kit\.row-pad \(brand orrery, mode light\) is 10px; /m);
      assert.match(kit(brand, 'layout-gap', '{radius.radius-panel}').stderr, /^off the space scale: kit\.layout-gap \(brand console, mode light\) is \{radius\.radius-panel\}; /m);
      assert.match(kit(brand, 'radius-chip', px(5)).stderr, /^off the radius scale: kit\.radius-chip \(brand console, mode light\) is 5px; /m);
      assert.match(kit(brand, 'figure-fraction-mix', 8).stderr, /^out of range: kit\.figure-fraction-mix \(brand console, mode light\) is 8; its note says 0 to 1, or opt out in /m);
      // A hook KIT_RANGE holds is systemGate's: one line, and no opt-out offered.
      assert.equal(kit(brand, 'callout-tint', 8).stderr, ['light', 'dark'].map((m) => `kit hook out of range: kit.callout-tint (brand console, mode ${m}) is 8; use 0 to 1\n`).join(''));
      // A brand's own note does not switch the check off, and does not switch one on.
      const base0 = readJson(path.join(TOKENS, base)), noted = (name, t) => kitScaleGate({ [`kit.${name}`]: t }, base0, 'x').length;
      const own = seeded((edit) => edit(brand, (d) => { d.kit['figure-fraction-mix'] = { $value: 1.5, $description: 'More than muted.' }; })).r;
      assert.match(own.stderr, /^out of range: kit\.figure-fraction-mix \(brand console, mode light\) is 1\.5; /m);
      assert.equal(noted('layout-gutter', { type: 'dimension', value: px(56), original: '{spacing.layout-gutter}' }), 0);
      assert.equal(noted('row-pad', { type: 'dimension', value: px(760), original: '{spacing.layout-read}' }), 1);
      assert.equal(noted('layout-gap', { type: 'dimension', value: px(24), original: '{grid.grid-gutter-standard}' }), 0);
      assert.equal(noted('layout-gap', { type: 'dimension', value: px(16), original: '{grid.grid-margin-mobile}' }), 1);
      assert.equal(kit(brand, 'row-pad', px(0)).status, 0);
      assert.equal(kit(base, 'layout-section-gap', '{spacing.space-40}').status, 0);
    },

    '[radius-cap] radiusCapGate: a corner over the 12px cap fails in the base, naming the token, and a brand folder may go over it'() {
      const px = (value) => ({ $value: { value, unit: 'px' } });
      const base = seeded((edit) => edit('base/core.tokens.json', (d) => { d.radius['radius-control'] = px(14); })).r;
      assert.match(base.stderr, /^radius over the cap: radius\.radius-control \(brand orrery, mode light\) is 14px; nothing but radius-round is larger than 12px, or opt out in /m);
      const brand = seeded((edit) => edit('brands/launch/brand.tokens.json', (d) => { (d.radius ??= {})['radius-panel'] = px(24); })).r;
      assert.equal(brand.status, 0, brand.stderr);
    },

    '[step-name] stepNameGate: a space, type or breakpoint step that is not the size its name says fails, naming the step and both sizes'() {
      const step = (file, change) => seeded((edit) => edit(file, change)).r;
      assert.match(step('base/core.tokens.json', (d) => { d.spacing['space-20'].$value.value = 18; }).stderr, /^step misnamed: spacing\.space-20 \(brand orrery, mode light\) is 18px; its name says 20px, or opt out in /m);
      assert.match(step('base/core.tokens.json', (d) => { d.type.size['12-5'].$value.value = 13; }).stderr, /^step misnamed: type\.size\.12-5 \(brand orrery, mode light\) is 13px; its name says 12\.5px, or opt out in /m);
      assert.match(step('base/scales.tokens.json', (d) => { d.breakpoint['breakpoint-768'].$value.value = 800; }).stderr, /^step misnamed: breakpoint\.breakpoint-768 /m);
    },

    '[step-line-height] stepLineHeightGate: a line height step more than a tenth off the role set at its size fails, naming the step, the role and both values; a role a few hundredths off passes'() {
      const { r } = seeded((edit) => edit('base/scales.tokens.json', (d) => { d.type['line-height']['16'].$value = 3; }));
      assert.match(r.stderr, /^line height drift: type\.line-height\.16 \(brand orrery, mode light\) is 3, and type\.sans\.body, set at the same size, is \d+\.\d+; /m);
      const tokens = (step, role) => ({ 'type.line-height.16': { type: 'number', value: step }, 'type.sans.body': { type: 'typography', value: { lineHeight: role }, original: { fontSize: '{type.size.16}' } } });
      assert.deepEqual([[1.6, 1.65], [1.6, 1.5], [1.6, 1.3], [1.2, 1.6]].map(([s, l]) => stepLineHeightGate(tokens(s, l), 'x').length), [0, 0, 1, 1]);
    },

    'opt-outs: a status or limit check is waived by its rule id, in one mode or all; one with a role is refused'() {
      const nav = (optOut) => seeded((edit) => { edit('brands/solar/modes/dark.tokens.json', (d) => { d.color['text-muted'].$value = '{color.text}'; }); edit('brands/solar/brand.tokens.json', (d) => { d.kit['nav-active-underline'].$value = { value: 0, unit: 'px' }; d.kit['nav-active-fill'].$value = 0; d.kit['nav-active-weight'].$value = 500; d.kit['weight-label'] = { $value: 500 }; brandExt(d).optOut = [optOut]; }); });
      const ok = nav({ check: 'current-page-marked', reason: 'The page title sits in the nav.' });
      assert.equal(ok.r.status, 0, ok.r.stderr);
      assert.match(fs.readFileSync(path.join(ok.out, 'checks.md'), 'utf8'), /^- brand solar: opt-out 1 \(check current-page-marked\): The page title sits in the nav\.$/m);
      assert.match(nav({ check: 'current-page-marked', role: 'color.text', reason: 'x' }).r.stderr, /names a role or a surface; only a contrast opt-out names a pair$/m);
      // A failure names the entry that waives it, once, and that entry, pasted in with a reason, does.
      const told = (r) => r.stderr.trim().split('\n').map((l) => l.split(', or opt out in $extensions.com.orrery.optOut with ')).map((p) => { assert.equal(p.length, 2, r.stderr); return JSON.parse(p[1]); });
      const paste = (change) => (outs) => seeded((edit, src) => { change(edit, src); edit('brands/ledger/brand.tokens.json', (d) => { brandExt(d).optOut = outs; }); }).r;
      for (const build of [
        paste((edit) => edit('brands/ledger/modes/light.tokens.json', (d) => { d.color['text-muted'].$value = TOO_PALE; })),
        paste((edit, src) => { const { color } = readJson(path.join(src, 'brands/ledger/modes/light.tokens.json')); edit('brands/ledger/modes/dark.tokens.json', (d) => { d.color = color; }); }),
        paste((edit) => edit('brands/ledger/modes/dark.tokens.json', (d) => { d.color.accent.$value = d.color.positive.$value; })),
        paste((edit) => edit('brands/ledger/brand.tokens.json', (d) => { d.kit['row-pad'] = { $value: { value: 10, unit: 'px' } }; })),
      ]) {
        const failed = build([]);
        assert.equal(failed.status, 1);
        // A failure read in one mode offers an opt-out for that mode alone.
        for (const l of failed.stderr.split('\n').filter((x) => /^(contrast|status[^:]*):.*, mode \w+: .*or opt out in/.test(x))) assert.match(l, new RegExp(`"mode": "${/, mode (\w+):/.exec(l)[1]}"`), l);
        const again = build(told(failed));
        assert.equal(again.status, 0, again.stderr);
      }
      assert.equal(optOutHint({ client: true }, { check: 'contrast' }), '', 'a client-document brand cannot opt out');
      // Every rule id the build waives is one the schema lists.
      const waived = [...fs.readFileSync(path.join(TOKENS, 'build.mjs'), 'utf8').matchAll(/'([a-z-]+)': \w+Gate\(/g)].map((m) => m[1]);
      assert.deepEqual([...waived, 'status-meaning', 'status-apart', 'contrast', 'anti-default'].sort(), [...SCHEMA.optOut.checks].sort());
    },

    '[status-meaning] [status-apart] readsAs: a hue belongs to the nearest status role up to its limit, the short way round, a gray to none; two colors are one up to the noticeable difference, laid over the page first'() {
      const lch = (l, c, h) => ({ colorSpace: 'oklch', components: [l, c, h] }), tokens = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [`color.${k}`, { value }]));
      const ref = tokens({ positive: lch(0.5, 0.15, 150), negative: lch(0.5, 0.15, 10), caution: lch(0.5, 0.15, 75) }), read = (c, h) => readsAs(lch(0.5, c, h), ref);
      assert.deepEqual([read(0.15, 150 + STATUS_HUE - 1), read(0.15, 150 + STATUS_HUE + 1), read(0.15, 350), read(0.15, 90), read(STATUS_CHROMA + 0.002, 150), read(STATUS_CHROMA - 0.002, 150)], ['positive', null, 'negative', 'caution', 'positive', null]);
      assert.deepEqual([STATUS_HUE, STATUS_CHROMA, SAME_COLOR], [45, 0.04, 0.02], 'the numbers tokens/README.md gives');
      assert.deepEqual([0.519, 0.521].map((l) => sameColor(lch(0.5, 0, 0), lch(l, 0, 0))), [true, false]);
      const faint = (hex, alpha) => ({ ...srgb(hex), alpha }), white = srgb('#ffffff');
      assert.deepEqual([sameColor(faint('#000000', 0.5), srgb('#808080'), white), sameColor(faint('#000000', 0.5), srgb('#000000'), white), sameColor(faint('#000000', 0.5), { ...srgb('#000000'), components: [0.5, 0, 0] }, lch(1, 0, 0))], [true, false, false]);
      const apart = (o) => statusApart(tokens(o), 'x').length;
      assert.deepEqual([apart({ positive: lch(0.5, 0.15, 150), selected: lch(0.5, 0.15, 150) }), apart({ positive: lch(0.5, 0.045, 150), accent: lch(0.5, 0.035, 150) }), apart({ page: white, positive: faint('#15702f', 0.5), accent: srgb('#8ab897') })], [1, 1, 1]);
    },

    '[focus-ring-width] [mode-ground] [current-page-marked] [tracking-floor] [radius-cap] [step-name] [step-line-height] the limits read a rem at 16px, hold a step to its unit, and stop exactly where they say'() {
      const len = (value, unit = 'px') => ({ value: { value, unit } }), page = { value: srgb('#ffffff') };
      assert.deepEqual([0.07, 0.06].map((v) => ringGate({ 'border.ring-width': len(v, 'rem') }, 1, 'x').length), [0, 1]);
      const ground = (light, dark) => modeGroundGate([['light', light, '#111111'], ['dark', dark, '#0a5cc0']].map(([id, p, t]) => ({ id, tokens: { 'color.page': { value: srgb(p) }, 'color.text': { value: srgb(t) } } })), 'x').length;
      assert.deepEqual([ground('#ffffff', '#e8e8e8'), ground('#e8e8e8', '#ffffff')], [0, 1], 'two pale pages, the light one lighter, are a choice');
      const nav = (muted) => navMarkGate({ 'kit.nav-active-fill': { value: 0 }, 'kit.nav-active-underline': len(0), 'kit.nav-active-weight': { value: 500 }, 'kit.weight-label': { value: 500 }, 'color.page': page, 'color.text': { value: srgb('#111111') }, 'color.text-muted': { value: muted } }, 'x').length;
      assert.deepEqual([nav({ ...srgb('#111111'), alpha: 0.99 }), nav({ ...srgb('#111111'), alpha: 0.6 })], [1, 0]);
      const track = (value, unit = 'em') => trackingGate({ 'type.sans.title': { type: 'typography', value: { letterSpacing: { value: -0.02, unit: 'em' } } }, 'tracking.tracking-tight': len(value, unit) }, 'x').length;
      assert.deepEqual([track(-0.02), track(-0.021), track(1, 'px'), track(0, 'px')], [0, 1, 1, 0]);
      assert.deepEqual([len(12), len(12.5), len(1, 'rem')].map((t) => radiusCapGate({ 'radius.radius-panel': t }, 'x').length), [0, 1, 1]);
      assert.equal(radiusCapGate({ 'radius.radius-round': len(999) }, 'x').length, 0);
      assert.deepEqual([len(12), len(12.5), len(12, 'rem')].map((t) => stepNameGate({ 'spacing.space-12': t }, 'x').length), [0, 1, 1]);
      const drift = (own) => stepLineHeightGate({ 'type.line-height.16': { type: 'number', value: own }, 'type.sans.body': { type: 'typography', value: { lineHeight: 1 }, original: { fontSize: '{type.size.16}' } } }, 'x').length;
      assert.deepEqual([1.1, 1.12, 0.9, 0.88].map(drift), [0, 1, 0, 1]);
    },

    '[kit-hook-scale] kitScaleGate: every name that means space is held to the space scale, as is a note that says so, and a share stays between 0 and 1'() {
      const t = (type, value, original = value) => ({ type, value, original }), off = t('dimension', { value: 10, unit: 'px' });
      const gate = (name, token, note) => kitScaleGate({ [`kit.${name}`]: token }, { kit: { [name]: { $description: note } } }, 'x').length;
      for (const w of ['pad', 'padding', 'gap', 'gutter', 'margin', 'space', 'spacing', 'inset', 'offset', 'indent']) assert.deepEqual([gate(w, off), gate(`row-${w}`, off), gate(`${w}-x`, off), gate(`${w}s`, off)], [1, 1, 1, 0], w);
      assert.deepEqual([gate('probe', off, 'A step of the space scale.'), gate('probe', off, 'A step of the radius scale.'), gate('probe', off, 'A width.')], [1, 1, 0]);
      assert.deepEqual([-0.1, 0, 0.5, 1, 1.1].map((v) => gate('probe', t('number', v), 'A share, 0 to 1.')), [1, 0, 0, 0, 1]);
      assert.deepEqual([0, 0.5, 1].map((v) => gate('probe', t('number', v), 'Set 0 or 1.')), [0, 1, 0]);
    },

    '[brand-override-value] overrides: a null value is no value, a note passes only where every mode sets the value, and any brand token outside color and kit reads what it points at'() {
      assert.match(overrideGate({ color: { accent: { $value: null } } }, { color: { accent: {} } }, 'x').join(), /^no value: x names color\.accent with no \$value/);
      const row = { $value: { value: 0, unit: 'px' } }, noted = (...modes) => seeded((edit) => {
        edit('brands/ledger/brand.tokens.json', (d) => { d.kit['row-pad'] = { $description: 'Tight rows.' }; });
        for (const m of modes) edit(`brands/ledger/modes/${m}.tokens.json`, (d) => { (d.kit ??= {})['row-pad'] = row; });
      }).r;
      for (const mode of ['light', 'dark']) assert.match(noted(mode).stderr, /^no value: brand ledger, brand\.tokens\.json, names kit\.row-pad with no \$value/m, mode);
      const both = noted('light', 'dark');
      assert.equal(both.status, 0, both.stderr);
      assert.deepEqual([...readPaths([{ shadow: { card: { $value: '{color.ink}' } } }], {})], ['color.ink']);
    },

    '[role-note-contrast] notePairs: a note is read to its first except or but, marks and set text are text on the role, and a text promise is not met by a pair held to the ui ratio'() {
      const roles = readJson(path.join(TOKENS, 'base/roles.tokens.json'));
      const read = (note) => notePairs({ color: { ...roles.color, probe: { $description: note } } }).filter((p) => p.from.startsWith('probe')).map((p) => `${p.role} ${p.surface} ${p.kind}`);
      for (const word of ['except on', 'but not', 'never on', 'not on']) assert.deepEqual(read(`Reads on \`page\` ${word} \`layer-1\`.`), ['color.probe color.page text'], word);
      for (const note of ['Marks on it are `text`.', 'Set text on it in `text`.', 'Text on it is `text`.']) assert.deepEqual(read(note), ['color.text color.probe text'], note);
      const root = path.join(tmp, 'note-over-ui');
      for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(root, d), { recursive: true });
      // The list holds accent-line on page at the ui ratio; this grey is 3.03 on white, so it passes until the note promises text.
      assert.ok(PAIRS.pairs.some((p) => p.role === 'color.accent-line' && p.surface === 'color.page' && p.kind === 'ui'));
      const fails = (note) => {
        fs.writeFileSync(path.join(root, 'base/roles.tokens.json'), JSON.stringify({ ...roles, color: { ...roles.color, 'accent-line': { ...roles.color['accent-line'], $description: note } } }));
        const c = checker(root), b = loadBrand('orrery');
        c.source(b);
        return c.contrast(b, { ...b.modes[0], tokens: { 'color.accent-line': { value: srgb('#949494') }, 'color.page': { value: srgb('#ffffff') } } }).length;
      };
      assert.deepEqual([fails('The brand color.'), fails('Reads on `page`.')], [0, 1]);
    },

    'opt-outs: one covers its own check in its own mode and no other, and either mode waives a limit that reads both'() {
      const c = checker(), b = loadBrand('ledger'), [light, dark] = ['light', 'dark'].map((id) => b.modes.find((m) => m.id === id));
      const own = (optOut) => { for (const m of b.modes) m.doc = { ...m.doc, $extensions: { ...m.doc.$extensions, 'com.orrery': { ...brandExt(m.doc), optOut } } }; assert.deepEqual(c.source(b), []); };
      const left = () => ['status-apart', 'status-meaning'].flatMap((check) => [light, dark].map((m) => c.waive(b, m, check, ['x']).length));
      own([{ check: 'status-apart', mode: 'dark', reason: 'Seeded.' }]);
      assert.deepEqual(left(), [1, 0, 1, 1]);
      own([{ check: 'status-apart', reason: 'Seeded.' }]);
      assert.deepEqual(left(), [0, 0, 1, 1]);
      for (const mode of ['light', 'dark']) {
        const { r } = seeded((edit, src) => {
          const { color } = readJson(path.join(src, 'brands/ledger/modes/light.tokens.json'));
          edit('brands/ledger/modes/dark.tokens.json', (d) => { d.color = color; });
          edit('brands/ledger/brand.tokens.json', (d) => { brandExt(d).optOut = [{ check: 'mode-ground', mode, reason: 'One look.' }]; });
        });
        assert.equal(r.status, 0, r.stderr);
      }
    },

    // Three good brands no rule here may turn away. Each once failed on a limit nobody had written down (or sits next to one that did).
    'good brands: a warm serif with tight display type, a saturated ground, and a monochrome square with no nav fill and zero tracking all build with no failure line and no opt-out'() {
      const px = (value) => ({ $value: { value, unit: 'px' } });
      const role = readJson(path.join(TOKENS, 'base/roles.tokens.json')).type.sans;
      const flat = (name) => ({ $value: { ...role[name].$value, letterSpacing: { value: 0, unit: 'em' } } });
      const good = {
        // Serif everywhere, display set tighter than any type role, one named color behind accent and selected, sizes in rem, its own notes.
        vineyard: {
          brand: {
            font: { $extensions: { 'com.orrery': { fonts: ['https://fonts.googleapis.com/css2?family=Fraunces&family=Source+Serif+4&display=swap'] } }, sans: { $value: ['Source Serif 4', 'Georgia', 'serif'] }, display: { $type: 'fontFamily', $value: ['Fraunces', 'Georgia'] } },
            tracking: { 'tracking-tight': { $value: { value: -0.035, unit: 'em' } } },
            spacing: { 'layout-measure': { $value: { value: 38, unit: 'rem' } } },
            border: { 'ring-width': { $value: { value: 0.1875, unit: 'rem' } } },
            radius: { 'radius-panel': px(20) },
            kit: { 'nav-active-fill': { $value: 1, $description: 'The label sits on a wine stain.' }, 'layout-gutter': { $value: '{spacing.layout-gutter}' } },
          },
          light: { oxblood: '#7a1f2b', page: '#fbf3e4', 'layer-1': '#f5ead6', 'layer-2': '#eee0c8', text: '#2b1a12', 'text-muted': '#644c3d', 'line-dashed': '#7d6656', accent: '{color.oxblood}', selected: '{color.oxblood}', positive: '#3f6212', negative: '#b42318', caution: '#7d4f00' },
          dark: { oxblood: '#e8919c', page: '#1c120d', 'layer-1': '#261a13', 'layer-2': '#30221a', text: '#f7ead8', 'text-muted': '#c9b29d', accent: '{color.oxblood}', selected: '{color.oxblood}', positive: '#a9cf6b', negative: '#ff8a75', caution: '#f0bd5b' },
        },
        // The brand color is the page, in light mode too: white type on blue.
        signal: {
          brand: { kit: { 'nav-active-fill': { $value: 0 }, 'nav-active-underline': { $value: { value: 0.125, unit: 'rem' } } } },
          light: { page: '#1f3bd6', 'layer-1': '#1933bf', 'layer-2': '#142ba6', text: '#ffffff', 'text-muted': '#d5dcff', 'line-dashed': '#aab6ff', accent: '#ffe14d', 'on-accent': '#0a1240', selected: '#ffffff', positive: '#7dffb0', negative: '#ffc2bb', caution: '#ffc27a', 'on-positive': '#0a1240', 'on-negative': '#0a1240', 'on-caution': '#0a1240', 'scale-1-ink': '#0a1240', 'scale-2-ink': '#0a1240', 'scale-3-ink': '#0a1240', 'scale-4-ink': '#ffffff', 'scale-5-ink': '#ffffff' },
          dark: { page: '#0a1240', 'layer-1': '#111b57', 'layer-2': '#18246b', text: '#ffffff', 'text-muted': '#c3ccff', accent: '#ffe14d', 'on-accent': '#0a1240', positive: '#7dffb0', negative: '#ff9c92', caution: '#ffb45e' },
        },
        // Black on white, no corners, no tracking, and the current page marked by its text color alone.
        plate: {
          brand: {
            type: { sans: Object.fromEntries(['title', 'lead', 'stat', 'heading', 'subhead'].map((n) => [n, flat(n)])) },
            radius: Object.fromEntries(['radius-panel', 'radius-control', 'radius-round', 'radius-tick'].map((n) => [n, px(0)])),
            border: { 'line-width': px(2), 'ring-width': px(2) },
            kit: { 'nav-active-fill': { $value: 0 }, 'radius-chip': px(0) },
          },
          light: { page: '#ffffff', 'layer-1': '#ffffff', 'layer-2': '#f0f0f0', text: '#000000', 'text-muted': '#595959', 'line-dashed': '#767676', positive: '#000000', negative: '#000000', caution: '#000000' },
          dark: { page: '#000000', 'layer-1': '#000000', 'layer-2': '#1a1a1a', text: '#ffffff', 'text-muted': '#b0b0b0', positive: '#ffffff', negative: '#ffffff', caution: '#ffffff' },
        },
      };
      const { out, r } = seeded((edit, src) => {
        for (const [name, g] of Object.entries(good)) {
          addBrand(edit, src, name, (e) => { delete e.optOut; });
          edit(`brands/${name}/brand.tokens.json`, (d) => Object.assign(d, merge(d, g.brand)));
          for (const m of ['light', 'dark']) edit(`brands/${name}/modes/${m}.tokens.json`, (d) => { for (const [k, v] of Object.entries(g[m])) d.color[k] = { $value: v.startsWith('{') ? v : srgb(v) }; });
        }
      });
      assert.equal(r.status, 0, r.stderr);
      const report = fs.readFileSync(path.join(out, 'checks.md'), 'utf8');
      for (const name of Object.keys(good)) {
        assert.match(report, new RegExp(`^### Brand ${name}$`, 'm'));
        assert.doesNotMatch(report, new RegExp(`^- brand ${name}: opt-out`, 'm'));
      }
      assert.match(fs.readFileSync(path.join(out, 'css/vineyard.css'), 'utf8'), /--accent: var\(--oxblood\);/);
    },

    'checks: the real source passes every check with no failure line'() {
      const checks = checker();
      assert.deepEqual(checks.locks(), []);
      // The checker lists every folder under brands/ and nothing else, sorted; derived here so a new brand needs no edit.
      const folders = fs.readdirSync(path.join(TOKENS, 'brands'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
      assert.deepEqual(checks.brands, folders);
      assert.ok(folders.includes('orrery'));
    },
  };
}
