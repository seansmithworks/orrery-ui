// Tests for the rules layer: the new token gates, the source checks and the registry self-check. Run by tokens/test.mjs.
// Seeds are temp copies or in-memory fixtures; nothing in the repo is changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Color } from 'three';
import { REPO, TOKENS } from '../lib/source.mjs';
import { driftGate } from '../lib/gates.mjs';
import { brandOf, checkPaths, checkText, CHECKS, HOUSE } from './check-source.mjs';
import { artifactRules, registryProblems, ruleProblems, RULES_FILE, taggedRules, unclaimedProblems } from './registry.mjs';
import { designMdFacts, designMdGate, designRulesGate } from '../lib/designmd.mjs';

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const CLI = path.join(TOKENS, 'rules/check-source.mjs');
const TOO_PALE = { colorSpace: 'srgb', components: [0.7804, 0.7804, 0.8], hex: '#c7c7cc' };
const hits = (file, text, rule) => checkText(file, text, [rule]).map((v) => `${v.line} ${v.rule} ${v.message}`);

export function ruleTests({ tmp, run }) {
  let n = 0;
  // Build a temp copy of the token source with one JSON edit.
  const seeded = (file, edit) => {
    const src = path.join(tmp, `rules-src-${++n}`);
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    const f = path.join(src, file), doc = readJson(f);
    edit(doc);
    fs.writeFileSync(f, JSON.stringify(doc, null, 2));
    const out = path.join(tmp, `rules-out-${n}`);
    return { out, r: run('build.mjs', '--source', src, '--out', out) };
  };
  const springs = (d) => d.$extensions['com.orrery'].motion.spring;
  const rules = () => readJson(RULES_FILE);
  // A registry of this file's own, one rule for each kind of check and one with none. Every registry fault is seeded here, so a rule of
  // rules.json can be added, renamed, moved, reworded or dropped without a line below changing.
  const PAGE = artifactRules()[0];
  const SAMPLE = [
    { id: 'a-gate', layer: 'floor', check: { kind: 'token-gate', ref: 'tokens/lib/system.mjs#systemGate', test: '[a-gate] systemGate: seeded' } },
    { id: 'a-method', layer: 'floor', check: { kind: 'token-gate', ref: 'tokens/lib/checks.mjs#checker.contrast', test: '[a-method] contrast: seeded' } },
    { id: 'a-source-check', layer: 'floor', check: { kind: 'source-check', ref: 'em-dash', test: '[a-source-check] em-dash: seeded' } },
    { id: 'an-opt-in', layer: 'floor', scope: 'opt-in', check: { kind: 'source-check', ref: 'control-min-size', test: '[an-opt-in] control-min-size: seeded' } },
    { id: 'a-page-rule', layer: 'house', check: { kind: 'artifact-checker', ref: PAGE } },
    { id: 'a-test', layer: 'floor', check: { kind: 'test', ref: 'tokens/motion.test.mjs' } },
    { id: 'a-script', layer: 'floor', check: { kind: 'test', ref: 'scripts/audit-css-vars.mjs', test: '[a-script] audit: seeded' } },
    { id: 'a-judgment', layer: 'house', check: null, reason: { kind: 'judgment', text: 'Taste.' } },
  ].map((r) => ({ statement: 'An opt-in sample.', applies: ['source'], ...r }));
  const SAMPLE_TESTS = new Set(SAMPLE.map((r) => r.check?.test).filter(Boolean));
  /** What the self-check says of SAMPLE once `change` has been made to its rule `id`, or to the whole list when `id` is null. */
  const sampled = (id, change, context = {}) => {
    const list = structuredClone(SAMPLE);
    change(id ? list.find((r) => r.id === id) : list);
    return registryProblems(list, { names: SAMPLE_TESTS, artifact: [PAGE], ...context });
  };
  /** A folder that stands in for the repo: the two entry points, and the module SAMPLE's a-gate is in. */
  const gateRoot = (name, build = '', check = '') => {
    const root = path.join(tmp, name);
    fs.mkdirSync(path.join(root, 'tokens/lib'), { recursive: true });
    fs.copyFileSync(path.join(TOKENS, 'lib/system.mjs'), path.join(root, 'tokens/lib/system.mjs'));
    fs.writeFileSync(path.join(root, 'tokens/build.mjs'), build);
    fs.writeFileSync(path.join(root, 'tokens/check.mjs'), check);
    return root;
  };
  const NOT_WIRED = 'rules registry: a-gate check ref does not resolve: systemGate is not called by tokens/build.mjs, tokens/check.mjs or a module they import';
  /** What the self-check says of a-gate alone in such a folder. */
  const inRoot = (root) => registryProblems(SAMPLE.filter((r) => r.id === 'a-gate'), { root, names: SAMPLE_TESTS, artifact: [] });

  const ORRERY_SRC = path.join(REPO, 'kit/seeded.css'); // Orrery's own code: brand orrery, so house checks run
  const LINEUP_SRC = path.join(tmp, 'lineup/ledger/page.css'); // outside the repo: no brand unless it says one

  return {
    '[accent-primary-and-ring-only] source rules: accent-use fails --accent outside a focus outline or the primary button rule and a selected or highlight hook not on --selected or --on-selected, and passes the ring, the primary fill and the kit'() {
      const bad = [
        '.a:focus-visible { outline: var(--ring-width) solid var(--accent); }',
        '.b[data-variant="primary"] { --orr-fill: var(--accent); }',
        '.c[data-checked] { background-color: var(--accent); }',
        '.d { --orr-selected-fill: var(--text); --orr-highlight-text: var(--page); }',
        '.os-button { background: var(--accent); }',
        '.os-button-ish { border-color: var(--accent); }',
      ].join('\n');
      assert.deepEqual(hits(ORRERY_SRC, bad, 'accent-use'), [
        '3 accent-use background-color: var(--accent) in .c[data-checked]: the accent marks only the focus outline and the primary button fill; read --selected for a selected or highlighted state',
        '4 accent-use --orr-selected-fill: var(--text) in .d: use var(--selected)',
        '4 accent-use --orr-highlight-text: var(--page) in .d: use var(--on-selected)',
        '6 accent-use border-color: var(--accent) in .os-button-ish: the accent marks only the focus outline and the primary button fill; read --selected for a selected or highlighted state',
      ]);
      const r = spawnSync(process.execPath, [CLI, '--only', 'accent-use', path.join(REPO, 'kit'), path.join(REPO, 'artifact/snapshot/bundle.css')], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    },

    '[accent-primary-and-ring-only] scope: accent-use is house style, so it fires on an orrery source and not on a lineup page for another brand, marked or flagged'() {
      const css = '.chip[data-on] { background: var(--accent); }';
      assert.equal(hits(ORRERY_SRC, css, 'accent-use').length, 1);
      assert.deepEqual(hits(LINEUP_SRC, css, 'accent-use'), []);
      assert.deepEqual(hits(ORRERY_SRC, `/* orrery-brand: ledger */\n${css}`, 'accent-use'), []);
      assert.equal(hits(LINEUP_SRC, `/* orrery-brand: orrery */\n${css}`, 'accent-use').length, 1);
      assert.deepEqual(checkText(ORRERY_SRC, css, ['accent-use'], [], { brand: 'ledger' }), []);
      assert.deepEqual(hits(path.join(REPO, 'tokens/brands/ledger/page.css'), css, 'accent-use'), []);
      assert.deepEqual(hits(path.join(tmp, 'page.html'), '<html data-brand="ledger"><style>.x { color: var(--text); }</style></html>', 'accent-use'), []);
      assert.ok(HOUSE.has('accent-use'));
      assert.equal(brandOf(path.join(tmp, 'page.html'), '<body class="body" data-brand="riot">'), 'riot');
      assert.equal(brandOf(path.join(REPO, 'artifact/x.html'), ''), 'orrery');
      assert.equal(brandOf(LINEUP_SRC, ''), null);
    },

    'scope: a floor rule fires on an orrery source and on a lineup page for another brand alike'() {
      const css = '.a { color: #fff; font-family: var(--font-mono); }';
      for (const rule of ['literal-color', 'mono-outside-code']) {
        assert.equal(hits(ORRERY_SRC, css, rule).length, 1, rule);
        assert.equal(hits(LINEUP_SRC, `/* orrery-brand: ledger */\n${css}`, rule).length, 1, rule);
        assert.equal(checkText(LINEUP_SRC, css, [rule], [], { brand: 'riot' }).length, 1, rule);
      }
      const html = '<body data-brand="ledger"><p class="eyebrow">New</p><h1>Ledger</h1></body>';
      assert.equal(hits(path.join(tmp, 'p.html'), html, 'eyebrow-label').length, 1);
    },

    'scope: every floor source check fires on a page of another brand, so none can be filed as house without a test failing'() {
      // One line each check must flag. A floor rule on a new source check adds its own (tokens/README.md, Add a rule).
      const BAD = {
        'literal-color': ['p.css', '.a { color: #fff; }'],
        'literal-spacing': ['p.css', '.a { padding: 8px; }'],
        'control-min-size': ['p.css', '/* orrery-control */\n.a { height: 20px; }'],
        'inline-style-literal': ['p.tsx', 'export const A = () => <p style={{ color: "#fff" }} />;'],
        'em-dash': ['p.tsx', 'export const a = "x\u2014y";'],
        'font-family-token': ['p.css', '.a { font-family: Georgia; }'],
        'type-role-size': ['p.css', '.a { font-size: 15px; }'],
        'type-line-height-pair': ['p.css', '.a { line-height: 1.2; }'],
        'mono-outside-code': ['p.css', '.a { font-family: var(--font-mono); }'],
        'eyebrow-label': ['p.html', '<p class="eyebrow">New</p><h1>Ledger</h1>'],
      };
      const floors = rules().filter((r) => r.layer === 'floor' && r.check?.kind === 'source-check');
      for (const ref of Object.keys(BAD)) assert.ok(floors.some((r) => r.check.ref === ref), `no floor rule names the source check ${ref} any more, so other brands are free of it; if that is meant, drop its line in this test's BAD table`);
      for (const { id, check } of floors) {
        assert.ok(BAD[check.ref], `${id} is a floor on the source check ${check.ref}, which has no line in this test's BAD table; add one that it must flag`);
        const [file, text] = BAD[check.ref];
        assert.ok(checkText(path.join(tmp, file), text, [check.ref], [], { brand: 'ledger' }).length > 0, `${check.ref} says nothing about another brand's ${file}`);
      }
    },

    'scope: the CLI takes --brand, and a house rule skips a lineup file given another brand while a floor rule still fails it'() {
      const dir = path.join(tmp, 'cli-brand');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'page.css'), '.chip[data-on] { background: var(--accent); }\n.n { font-family: var(--font-mono); }\n');
      const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', cwd: dir });
      const ledger = cli('--brand', 'ledger', 'page.css');
      assert.equal(ledger.status, 1);
      assert.doesNotMatch(ledger.stderr, /accent-use/);
      assert.match(ledger.stderr, /^page\.css:2 mono-outside-code mono on \.n: /m);
      const orrery = cli('--brand', 'orrery', 'page.css');
      assert.match(orrery.stderr, /^page\.css:1 accent-use background: var\(--accent\) in \.chip\[data-on\]: /m);
      assert.equal(cli('--brand').status, 2);
    },

    '[mono-code-only] source rules: mono-outside-code fails mono on a label, a number, a heading and an HTML style attribute, naming the line, and passes code, pre, kbd, samp, data-code and an orrery-code rule'() {
      const bad = ['.label { font-family: var(--font-mono); }', '.stat-figure { font: 500 var(--type-size-25) var(--kit-font-mono); }', 'h2 { font-family: ui-monospace, monospace; }', '.table td::before { font-family: var(--font-mono); }', 'code, .meta { font-family: var(--font-mono); }'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'mono-outside-code').map((h) => h.split(':')[0]), ['1 mono-outside-code mono on .label', '2 mono-outside-code mono on .stat-figure', '3 mono-outside-code mono on h2', '4 mono-outside-code mono on .table td', '5 mono-outside-code mono on code, .meta']);
      assert.match(hits('k.css', bad, 'mono-outside-code')[0], /mono is for literal code, hashes, paths and commands only; set numbers, dates, labels, metadata and headings in the sans \(the data role, with tabular numerals\)/);
      const html = ['<html><head><style>', '.data { font-family: var(--font-mono); }', '</style></head>', '<body><span style="font-family: var(--font-mono)">09-25</span>', '<code style="font-family: var(--font-mono)">a1b2c3</code></body></html>'].join('\n');
      assert.deepEqual(hits('p.html', html, 'mono-outside-code').map((h) => h.split(':')[0]), ['2 mono-outside-code mono on .data', '4 mono-outside-code mono on a <span> style attribute']);
      const ok = ['code { font-family: var(--font-mono); }', 'pre code, kbd { font-family: var(--font-mono); }', '.label samp { font: inherit; font-family: var(--font-mono); }', '.sha[data-code] { font-family: var(--font-mono); }', '/* orrery-code */', '.cmd-line { font-family: var(--font-mono); }', '.data { font-family: var(--font-sans); font-variant-numeric: tabular-nums; }', ':is(code, pre)::before { font-family: var(--font-mono); }'].join('\n');
      assert.deepEqual(hits('k.css', ok, 'mono-outside-code'), []);
      assert.deepEqual(hits('p.html', '<p><kbd style="font-family: monospace">K</kbd><span data-code style="font-family: var(--font-mono)">ab12</span></p>', 'mono-outside-code'), []);
    },

    '[no-eyebrow-kickers] source rules: eyebrow-label fails a label, caption, uppercase small or uppercase tracked line directly above a heading or stat in HTML and TSX, naming the line, and passes a label below a heading, text between them and a table header'() {
      const html = [
        '<html><head><style>.tag { text-transform: uppercase; font-size: var(--type-size-11); } .over { text-transform: uppercase; letter-spacing: var(--tracking-wide); }</style></head><body>',
        '<header><p class="label">Report</p>',
        '<h1 class="title">Ship it</h1></header>',
        '<section><span class="hero__kicker">Q3</span><h2>Revenue</h2></section>',
        '<div><span class="tag">New</span><b class="stat">20</b></div>',
        '<div><small style="text-transform: uppercase; letter-spacing: 0.1em">Draft</small><h3>Notes</h3></div>',
        '<div><p class="caption">Fig 1</p><div role="heading" aria-level="2">Map</div></div>',
        '<div><span class="over">Roadmap</span><h2>Next quarter</h2></div>',
        '</body></html>',
      ].join('\n');
      assert.deepEqual(hits('p.html', html, 'eyebrow-label'), [
        '2 eyebrow-label eyebrow: an element (class label) sits directly above <h1>; drop it and let the heading or the lead say it',
        '4 eyebrow-label eyebrow: an element (class hero__kicker) sits directly above <h2>; drop it and let the heading or the lead say it',
        '5 eyebrow-label eyebrow: an element (class tag, uppercase small or tracked type) sits directly above the stat element; drop it and let the heading or the lead say it',
        '6 eyebrow-label eyebrow: an element (uppercase small or tracked type) sits directly above <h3>; drop it and let the heading or the lead say it',
        '7 eyebrow-label eyebrow: an element (class caption) sits directly above the heading element; drop it and let the heading or the lead say it',
        '8 eyebrow-label eyebrow: an element (class over, uppercase small or tracked type) sits directly above <h2>; drop it and let the heading or the lead say it',
      ]);
      const okHtml = [
        '<header><h2 class="spec-panel__title">orrery</h2><span class="label">Light</span></header>',
        '<div class="os-tally"><div><b class="stat">20</b><span class="label">Findings</span></div></div>',
        '<section><p class="label">Read</p> the notes first. <h2>Notes</h2></section>',
        '<table><thead class="label"><tr><th>Date</th></tr></thead></table>',
        '<div><span class="tag">New</span><h2>Plain tag, no caps rule</h2></div>',
        '<!-- <p class="eyebrow">x</p><h1>y</h1> -->',
      ].join('\n');
      assert.deepEqual(hits('p.html', okHtml, 'eyebrow-label'), []);
      const tsx = [
        'export default function A() {',
        '  return (<Card.Root>',
        '    <span className={cx("card__eyebrow", x)}>Pinned</span>',
        '    <Card.Title>Orbit</Card.Title>',
        '    <h2>Plain</h2><p className="label">after a heading</p>',
        '    <section><Eyebrow>New</Eyebrow>{/* note */}<h3>Third</h3></section>',
        '    <section><p className="caption">Fig</p>{label}<h3>Fourth</h3></section>',
        '  </Card.Root>);',
        '}',
      ].join('\n');
      assert.deepEqual(hits('A.tsx', tsx, 'eyebrow-label'), [
        '3 eyebrow-label eyebrow: an element (class card__eyebrow) sits directly above <Card.Title>; drop it and let the heading or the lead say it',
        '6 eyebrow-label eyebrow: an element (<Eyebrow>) sits directly above <h3>; drop it and let the heading or the lead say it',
      ]);
      // A class uppercased and set small in a CSS file the TSX imports by relative path.
      const dir = path.join(tmp, 'eyebrow-import');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'x.css'), '.over { text-transform: uppercase; font-size: var(--type-size-12); }\n');
      const imported = 'import "./x.css";\nexport const B = () => (<div><span className="over">Beta</span><h2>Plan</h2></div>);\n';
      assert.deepEqual(hits(path.join(dir, 'B.tsx'), imported, 'eyebrow-label'), ['2 eyebrow-label eyebrow: an element (class over, uppercase small or tracked type) sits directly above <h2>; drop it and let the heading or the lead say it']);
    },

    'source rules: a folder is read whole: every kit folder and every file type a rule reads, and only build output is skipped'() {
      const dir = path.join(tmp, 'walk');
      const folders = fs.readdirSync(path.join(REPO, 'kit'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); return rel; };
      const css = '.a { content: "\u2014"; }\n', js = 'export const a = "\u2014";\n', html = '<p>\u2014</p>\n';
      const bad = [...folders.flatMap((f) => [put(`${f}/a.css`, css), put(`${f}/deep/er/a.tsx`, js)]), ...['js', 'jsx', 'ts', 'mjs', 'cjs'].map((x) => put(`one.${x}`, js)), put('one.html', html), put('one.htm', html)];
      for (const f of ['node_modules', 'dist', '.git', 'generated']) put(`${f}/a.css`, css);
      assert.deepEqual([...new Set(checkPaths([dir], ['em-dash']).map((v) => path.relative(dir, v.file)))].sort(), bad.sort());
    },

    '[no-eyebrow-kickers] eyebrow-label reads every eyebrow name, every heading and stat, and every way to set small or tracked caps'() {
      const n = (file, text) => hits(file, text, 'eyebrow-label').length;
      const head = '<h2>Revenue</h2>';
      for (const w of ['eyebrow', 'kicker', 'overline', 'label', 'caption', 'pretitle']) {
        for (const cls of [w, `card-${w}`, `card__${w}`, w.toUpperCase()]) {
          assert.equal(n('p.html', `<div><p class="${cls}">Q3</p>${head}</div>`), 1, cls);
          assert.equal(n('p.tsx', `export const A = () => <div><p className="${cls}">Q3</p>${head}</div>;`), 1, cls);
        }
        const Name = w[0].toUpperCase() + w.slice(1);
        assert.equal(n('p.tsx', `export const A = () => <div><${Name}>Q3</${Name}>${head}</div>;`), 1, Name);
      }
      for (const h of ['<h1>A</h1>', '<h2>A</h2>', '<h3>A</h3>', '<p role="heading">A</p>', '<b class="title">A</b>', '<b class="heading">A</b>', '<b class="stat">20</b>', '<b class="display">20</b>']) assert.equal(n('p.html', `<div><p class="label">Q3</p>${h}</div>`), 1, h);
      const caps = (d) => n('p.html', `<div><p style="text-transform: uppercase; ${d}">Q3</p>${head}</div>`);
      for (const d of ['font-size: 11px', 'font-size: 13px', 'font-size: 0.8em', 'font-size: 0.75rem', 'font-size: var(--type-size-12-5)', 'font-size: var(--type-size-13)', 'letter-spacing: 0.08em', 'letter-spacing: 1px', 'letter-spacing: var(--tracking-wide)']) assert.equal(caps(d), 1, d);
      for (const d of ['font-size: 22px', 'font-size: var(--type-size-22)', 'letter-spacing: -0.02em', '']) assert.equal(caps(d), 0, d);
    },

    '[accent-primary-and-ring-only] accent-use reads the accent inside any value of any property, and each selected and highlight hook'() {
      const n = (css) => hits(ORRERY_SRC, css, 'accent-use').length;
      for (const d of ['color: var(--accent)', 'border-color: var(--accent)', 'border: 1px solid var(--accent)', 'background: color-mix(in srgb, var(--accent) 8%, transparent)', 'box-shadow: 0 0 0 1px var( --accent )', 'fill: var(--accent, var(--text))', '--orr-tint: var(--accent)']) assert.equal(n(`.a { ${d}; }`), 1, d);
      for (const h of ['selected-fill', 'highlight-fill']) { assert.equal(n(`.a { --orr-${h}: var(--text); }`), 1, h); assert.equal(n(`.a { --orr-${h}: var(--selected); }`), 0, h); }
      for (const h of ['selected-mark', 'highlight-text']) { assert.equal(n(`.a { --orr-${h}: var(--page); }`), 1, h); assert.equal(n(`.a { --orr-${h}: var(--on-selected); }`), 0, h); }
      for (const d of ['outline: 2px solid var(--accent)', 'outline-color: var(--accent)', 'color: var(--accent-ink)']) assert.equal(n(`.a { ${d}; }`), 0, d);
    },

    '[hit-target-source] control-min-size holds height and width, plain and minimum, to 44px'() {
      for (const p of ['height', 'min-height', 'width', 'min-width']) {
        const n = (px) => hits('k.css', `/* orrery-control */\n.a { ${p}: ${px}px; }`, 'control-min-size').length;
        assert.deepEqual([n(20), n(43), n(43.9), n(44), n(48)], [1, 1, 1, 0, 0], p);
      }
    },

    '[no-literal-color] literal-color reads every form of color, on every property that paints one'() {
      const n = (d) => hits('k.css', `.a { ${d}; }`, 'literal-color').length;
      for (const c of ['#fff', '#ffff', '#ffffff', '#ffffff80', 'rgb(0 0 0)', 'rgba(0, 0, 0, .1)', 'hsl(0 0% 0%)', 'hsla(0, 0%, 0%, 1)', 'hwb(0 0% 0%)', 'lab(50% 0 0)', 'lch(50% 0 0)', 'oklab(.5 0 0)', 'oklch(.5 0 0)', 'color(display-p3 1 0 0)', 'RED', 'rebeccapurple', 'Canvas', 'GrayText']) assert.equal(n(`color: ${c}`), 1, c);
      for (const p of ['background', 'background-color', 'background-image', 'border', 'border-color', 'border-top', 'border-inline-start-color', 'outline', 'outline-color', 'fill', 'stroke', 'box-shadow', 'text-shadow', 'filter', 'backdrop-filter', 'caret-color', 'accent-color', 'column-rule-color', 'text-decoration-color', 'scrollbar-color', '--orr-x']) assert.equal(n(`${p}: red`), 1, p);
    },

    '[no-literal-spacing] literal-spacing reads every spacing and radius property, and each value of several'() {
      const n = (d) => hits('k.css', `.a { ${d}; }`, 'literal-spacing').length;
      for (const p of ['padding', 'padding-top', 'padding-inline', 'padding-block-start', 'margin', 'margin-left', 'margin-inline-end', 'gap', 'row-gap', 'column-gap', 'inset', 'inset-block', 'top', 'right', 'bottom', 'left', 'outline-offset', 'scroll-padding', 'scroll-margin-top']) assert.equal(n(`${p}: 8px`), 1, p);
      for (const p of ['border-radius', 'border-top-left-radius', 'border-end-end-radius', '--orr-radius', '--card-radii']) assert.equal(n(`${p}: 10px`), 1, p);
      for (const s of ['pad', 'padding', 'gap', 'gutter', 'margin', 'space', 'spacing', 'inset', 'offset', 'indent']) assert.equal(n(`--orr-${s}: 8px`), 1, s);
      assert.equal(n('padding: 8px 16px 8px 24px'), 3);
      assert.equal(n('margin: calc(100% - 8px)'), 1);
    },

    'source rules: the CSS reader keeps its place through comments, strings, brackets and line breaks, so a finding is neither lost nor put on the wrong line'() {
      const at = (css, rule = 'literal-color') => hits('k.css', css, rule).map((h) => Number(h.split(' ')[0]));
      const bad = '.z { color: #fff; }';
      for (const [css, lines] of [
        [`/* one\ntwo\nthree */\n${bad}`, [4]],
        [`.a { color: var(--text) /* one\ntwo */; }\n${bad}`, [3]],
        [`.a {\n  background: linear-gradient(\n      #000,\n      var(--page));\n}\n${bad}`, [3, 6]],
        [`.a::after { content: "}"; color: #000; }\n${bad}`, [1, 2]],
        [`.a::after { content: "{;"; color: #000; }\n${bad}`, [1, 2]],
        [`.a::after { content: '/*'; color: #000; }\n${bad}`, [1, 2]],
        [`.a::after { content: "\\"}"; color: #000; }\n${bad}`, [1, 2]],
        [`.a::after { content: '\\'}'; color: #000; }\n${bad}`, [1, 2]],
        [`.a { background: url(data:image/svg+xml;utf8,<svg>{}</svg>) #000; }\n${bad}`, [1, 2]],
        [`@media (min-width: 1px) {\n  .a { color: #000 }\n  .b { color: #000 }\n}\n${bad}`, [2, 3, 5]],
        [`.a { &:hover { color: #000; } color: #000; }`, [1, 1]],
        [`.a { COLOR : #000 ; }`, [1]],
      ]) assert.deepEqual(at(css), lines, css);
      assert.equal(at(`.a::after { content: "never closed\n; color: #000; }\n${bad}`).length, 2);
      assert.deepEqual(at('.a { color: red; } /* never closed .b { color: red; }'), [1]);
    },

    'source rules: a value is read after a var() fallback, a string or a url() ends, and nothing inside one is'() {
      const n = (v, prop = 'background') => hits('k.css', `.a { ${prop}: ${v}; }`, 'literal-color').length;
      for (const v of ['var(--a, #fff) #000', 'linear-gradient(var(--a, red), red)', 'url(a.png) #000', 'url("a.png") #000', 'url(#fff) red', '"#fff" red', "'a\\' #fff' red", 'calc(1px, red)', 'color-mix(in srgb, red, var(--a))']) assert.equal(n(v), 1, v);
      for (const v of ['url(#fff)', 'url(red.png)', '"#fff"', "'red'", '"a\\" #fff"', 'var(--a, var(--b, rgb(0 0 0)))', 'var(--red)', 'var(--a, color-mix(in srgb, red, #000))', 'dark-red', 'red-ish']) assert.equal(n(v), 0, v);
      // Two literals are two findings, and a name is a color only where a color can go.
      assert.equal(n('1px solid red', 'border') + n('0 0 1px red, 0 0 2px #000', 'box-shadow'), 3);
      for (const prop of ['animation-name', 'grid-area', 'font-family', 'transition']) assert.equal(n('red', prop), 0, prop);
      const px = (v) => hits('k.css', `.a { margin: ${v}; }`, 'literal-spacing').map((h) => /literal (\S+) in/.exec(h)[1]);
      for (const [v, found] of [['var(--a, 8px) 16px', ['16px']], ['"8px" 16px', ['16px']], ['-8px', ['-8px']], ['0 -8px', ['-8px']], ['calc(1em - 8px)', ['8px']], ['8px 8px', ['8px']], ['8em 8% 8', []], ['x8px', []]]) assert.deepEqual(px(v), found, v);
    },

    '[no-literal-color] literal-color knows every named color CSS has, and every system color'() {
      // three keeps its own table of the CSS names, so this list is not the checker's.
      const names = Object.keys(Color.NAMES);
      assert.ok(names.length >= 147);
      const system = ['AccentColor', 'AccentColorText', 'ActiveText', 'ButtonBorder', 'ButtonFace', 'ButtonText', 'Canvas', 'CanvasText', 'Field', 'FieldText', 'GrayText', 'Highlight', 'HighlightText', 'LinkText', 'Mark', 'MarkText', 'SelectedItem', 'SelectedItemText', 'VisitedText'];
      const quiet = [...names, 'rebeccapurple', ...system].filter((c) => !hits('k.css', `.a { color: ${c}; }`, 'literal-color').length);
      assert.deepEqual(quiet, []);
      for (const c of ['transparent', 'currentColor', 'inherit', 'none', 'auto']) assert.deepEqual(hits('k.css', `.a { color: ${c}; }`, 'literal-color'), [], c);
    },

    '[no-literal-color] [no-literal-spacing] every side and corner a property can name is read'() {
      const ends = ['', '-start', '-end'], physical = ['top', 'right', 'bottom', 'left'], logical = ['block', 'inline'].flatMap((a) => ends.map((e) => a + e));
      const n = (d, rule) => hits('k.css', `.a { ${d}; }`, rule).length;
      for (const s of [...physical, ...logical]) {
        for (const tail of ['', '-color']) assert.equal(n(`border-${s}${tail}: red`, 'literal-color'), 1, s + tail);
        for (const p of ['padding', 'margin', 'scroll-padding', 'scroll-margin']) assert.equal(n(`${p}-${s}: 8px`, 'literal-spacing'), 1, `${p}-${s}`);
      }
      for (const s of logical) assert.equal(n(`inset-${s}: 8px`, 'literal-spacing'), 1, `inset-${s}`);
      const corners = [['top', 'bottom'].flatMap((a) => ['left', 'right'].map((b) => `${a}-${b}`)), ['start', 'end'].flatMap((a) => ['start', 'end'].map((b) => `${a}-${b}`))].flat();
      for (const c of corners) assert.equal(n(`border-${c}-radius: 10px`, 'literal-spacing'), 1, c);
      for (const p of ['column-rule', 'text-decoration', 'text-emphasis-color', 'mask', 'mask-border-source']) assert.equal(n(`${p}: red`, 'literal-color'), 1, p);
      // A px that no scale holds, and a property that is no spacing, are not findings.
      for (const d of ['padding: 7px', 'width: 8px', 'border-width: 8px', 'line-gap: 8px', 'border-radius: 9px']) assert.equal(n(d, 'literal-spacing'), 0, d);
    },

    '[inline-style-literal] every way to write the value is read: a template head and tail, a negative, a string key, a parenthesis, a cast object'() {
      const t = (style) => hits('k.tsx', `export const A = () => <div style={${style}} />;`, 'inline-style-literal').length;
      for (const s of ['{ border: `1px solid #fff ${x}` }', '{ border: `${w}px solid #fff` }', '{ border: `${w}px solid #fff ${x}` }', '{ margin: -8 }', '{ margin: "-8px" }', '{ margin: (-8) }', '{ "color": "#fff" }', "{ 'padding': 8 }", '({ color: "red" })', '({ color: "red" }) satisfies X', '{ color: a || "red" }', '{ color: a && "red" }', '{ padding: `8px` }']) assert.equal(t(s), 1, s);
      for (const s of ['{ padding: 0 }', '{ padding: -0 }', '{ margin: +8 }', '{ margin: a + 8 }', '{ padding: 0x8 }', '{ padding: true }', '{ padding: "8" }', '{ [k]: 8 }', '{ color }', '"color: #fff"']) assert.equal(t(s), 0, s);
      for (const jsx of ['<div style />', '<div style="color: #fff" />', '<div xlink:style={{ color: "#fff" }} />', '<div>{x}</div>']) assert.equal(hits('k.tsx', `export const A = () => ${jsx};`, 'inline-style-literal').length, 0, jsx);
      assert.equal(hits('k.jsx', 'export const A = () => <div style={{ color: "#fff" }} />;', 'inline-style-literal').length, 1);
    },

    '[type-role-size] [type-line-height-pair] [font-family-token] a CSS-wide keyword passes each type rule, a variable of another kind does not'() {
      for (const w of ['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'INHERIT']) {
        for (const [prop, rule] of [['font-family', 'font-family-token'], ['font', 'font-family-token'], ['font-size', 'type-role-size'], ['line-height', 'type-line-height-pair']]) assert.deepEqual(hits('k.css', `.a { ${prop}: ${w}; }`, rule), [], `${prop}: ${w}`);
        assert.deepEqual(hits('k.css', `.a { font-size: ${w}; }`, 'type-line-height-pair'), [], w);
      }
      for (const v of ['14px', '0.875rem', '87.5%', 'small', 'smaller', 'clamp(1rem, 2vw, 2rem)', 'var(--space-16)', 'var(--type-line-height-14)', 'var(--type-size-14, 14px)']) assert.equal(hits('k.css', `.a { font-size: ${v}; }`, 'type-role-size').length, 1, v);
      for (const v of ['1.5', '20px', '150%', 'normal', 'var(--type-size-14)', 'var(--type-line-height-14, 20px)']) assert.equal(hits('k.css', `.a { line-height: ${v}; font-size: var(--type-size-14); }`, 'type-line-height-pair').filter((h) => h.includes('is set by hand')).length, 1, v);
      // The hero step is one use in a file, wherever it is, and one rule may use it at two widths.
      const hero = (...sel) => hits('k.css', sel.map((s) => `${s} { font-size: var(--type-size-display); }`).join('\n'), 'type-role-size').length;
      assert.deepEqual([hero('.a'), hero('.a', '.a'), hero('.a', '.b'), hero('.a', '.b', '.c')], [0, 0, 1, 2]);
    },

    '[no-em-dashes] em-dash reads every spelling in every file type, and a comment in none'() {
      const dash = '\u2014', n = (file, text) => hits(file, text, 'em-dash').map((h) => Number(h.split(' ')[0]));
      for (const s of [dash, '&mdash;', '&MDASH;', '&#8212;', '&#08212;', '&#x2014;', '&#X2014;', '&#x02014;']) assert.deepEqual(n('p.html', `<p>\n${s}</p>`), [2], s);
      for (const s of [dash, '\\2014', '\\02014 ', '\\002014']) for (const q of ['"', "'"]) assert.deepEqual(n('k.css', `.a::after {\n content: ${q}a${s} b${q}; }`), [2], q + s);
      assert.deepEqual(n('k.css', '.a::after { content: "\\20145"; }'), []);
      for (const s of ['"a\\u2014"', "'a\\u{2014}'", '`a\\u2014`', '`\u2014${x}`', '`${x}\u2014${y}`', '`${x}\u2014`', '/\u2014/', '/a\\u2014b/']) assert.deepEqual(n('k.ts', `const a =\n${s};`), [2], s);
      for (const s of ['<p>\u2014</p>', '<p>&mdash;</p>', '<p title="\u2014" />', '<p title="&#8212;" />', '<p>{"\u2014"}</p>']) for (const ext of ['tsx', 'jsx']) assert.deepEqual(n(`k.${ext}`, `const a = x &&\n${s};`), [2], ext + s);
      // Comments, one and many lines long, and the line numbers after them.
      assert.deepEqual(n('k.css', `/* ${dash}\n${dash} */\n.a::after { content: "/* ${dash} */"; }\n/* ${dash} */ .b {}\n.c::after { content: "x\\" /* ${dash}"; }`), [3, 5]);
      assert.deepEqual(n('p.html', `<!-- ${dash}\n${dash} -->\n<p>${dash}</p>\n<style>/* ${dash} */</style><p>it's "${dash}</p> <!-- ${dash} -->`), [3, 4]);
      assert.deepEqual(n('k.css', `.a { color: red; } /* never closed ${dash}`), []);
      assert.deepEqual(n('p.html', `<p>a</p> <!-- never closed ${dash}`), []);
      assert.deepEqual(n('k.ts', `/** ${dash} */\nexport function a() {} // ${dash}\n/* ${dash} */ export const b = "${dash}"; /* ${dash} */`), [3]);
    },

    '[mono-code-only] mono-outside-code reads every way to ask for mono, and only code, pre, kbd and samp, or a rule marked for code, may'() {
      const css = (sel, d = 'font-family: var(--font-mono)') => hits('k.css', `${sel} { ${d}; }`, 'mono-outside-code').length;
      for (const v of ['var(--font-mono)', 'var( --font-mono )', 'var(--font-mono, monospace)', 'var(--kit-font-mono)', 'monospace', 'ui-monospace', 'MONOSPACE', 'Menlo, monospace', '"Berkeley Mono",monospace', 'ui-monospace, Menlo']) { assert.equal(css('.a', `font-family: ${v}`), 1, v); assert.equal(css('.a', `font: 500 14px ${v}`), 1, v); }
      for (const v of ['var(--font-sans)', '"Monospaced Sans"', 'var(--font-monolith)']) assert.equal(css('.a', `font-family: ${v}`), 0, v);
      assert.equal(css('.a', '--x: monospace'), 0);
      for (const el of ['code', 'pre', 'kbd', 'samp']) {
        for (const sel of [el, `.a ${el}`, `.a>${el}`, `${el}.b`, `${el}::before`, `${el}, .a ${el}`, `:is(${el}, [data-code])`, `.a:not(.b) ${el}`, `[title="x, y"] ${el}`]) assert.equal(css(sel), 0, sel);
        for (const sel of [`${el} .a`, `${el}, .a`, `.a, ${el}`, `.${el}`, `${el}-list`, `${el} > span`, `.a:hover`]) assert.equal(css(sel), 1, sel);
        const html = (tag, attr) => hits('p.html', `<p>x</p>\n<${tag} ${attr}>x</${tag}>`, 'mono-outside-code').map((h) => Number(h.split(' ')[0]));
        for (const attr of ['style="font-family: monospace"', "style='font-family: monospace'", 'STYLE="FONT-FAMILY: monospace"', 'class="a" style="color: red; font: 14px var(--font-mono); margin: 0"']) { assert.deepEqual(html(el, attr), [], el + attr); assert.deepEqual(html(el.toUpperCase(), attr), [], el + attr); assert.deepEqual(html('span', attr), [2], attr); }
        assert.deepEqual(html('span', `style="color: red"`), []);
      }
      assert.deepEqual(hits('p.html', '<script>\nconst a = "<b style=\'font-family: monospace\'>";\n</script>\n<!-- <b style="font-family: monospace"> -->\n<STYLE>\n.a { font-family: monospace; }</STYLE>', 'mono-outside-code').map((h) => Number(h.split(' ')[0])), [6]);
      assert.deepEqual(hits('k.css', '@font-face { font-family: monospace; }', 'mono-outside-code'), []);
      // The marker is for the next rule alone.
      assert.equal(hits('k.css', '/* orrery-code */\n.a { font-family: monospace; }\n.b { font-family: monospace; }', 'mono-outside-code').length, 1);
    },

    '[no-eyebrow-kickers] eyebrow-label: where an element ends, how its class is written and how large is small are each read'() {
      const n = (file, text) => hits(file, text, 'eyebrow-label').length, html = (s) => n('p.html', `<div>${s}</div>`), jsx = (s, ext = 'tsx') => n(`p.${ext}`, `export const A = () => <div>${s}</div>;`);
      // Only the element right before counts: a void or self-closed element between them is an element between them.
      for (const v of ['br', 'hr', 'img', 'input', 'wbr']) { assert.equal(html(`<p class="label">a</p><${v}><h2>b</h2>`), 0, v); assert.equal(html(`<p class="label">a<${v}></p><h2>b</h2>`), 1, v); }
      assert.equal(html('<p class="label">a</p><svg/><h2>b</h2>'), 0);
      for (const s of ["<p class='label'>a</p><h2>b</h2>", '<p CLASS="big label">a</p><H2>b</H2>', "<p class='label'>a</p><b role='heading'>b</b>", '<p class="label"><b>a</b> c</p>\n<!-- x -->\n<h2>b</h2>', "<p style='text-transform: UPPERCASE; font-size: 11px'>a</p><h2>b</h2>"]) assert.equal(html(s), 1, s);
      for (const s of ['<h2>b</h2><p class="label">a</p>', '<p class="label">a</p><h4>b</h4>', '<p class="label">a</p><p>b</p>', '<p class="labels">a</p><h2>b</h2>', '<p class="label-row">a</p><h2>b</h2>', '<div><p class="label">a</p></div><h2>b</h2>', '<p>a</p><h2>b</h2>', '<script>"<p class=\'label\'>a</p><h2>b</h2>"</script>']) assert.equal(html(s), 0, s);
      const caps = (d) => html(`<p style="${d}">a</p><h2>b</h2>`);
      for (const d of ['font-size: 13px', 'font-size: 0.89em', 'font-size: 0.89rem', 'font-size: var(--type-size-13)', 'letter-spacing: 0.01em', 'letter-spacing: .1em', 'letter-spacing: 1.5px']) { assert.equal(caps(`text-transform: uppercase; ${d}`), 1, d); assert.equal(caps(d), 0, d); assert.equal(caps(`text-transform: lowercase; ${d}`), 0, d); }
      for (const d of ['font-size: 13.5px', 'font-size: 14px', 'font-size: 0.9em', 'font-size: 1rem', 'font-size: large', 'font-size: var(--type-size-14)', 'letter-spacing: 0', 'letter-spacing: normal', 'letter-spacing: -1px', 'content: uppercase']) assert.equal(caps(`text-transform: uppercase; ${d}`), 0, d);
      for (const c of ['className="label"', "className={'label'}", 'className={`label`}', 'className={`a ${b} label`}', 'className={`label ${b}`}', 'className={on ? "label" : "b"}', 'className={on ? "b" : "label"}', 'className={on && "label"}', 'className={"a " + "label"}', 'className={("label")}', 'className={cx("a", "label")}', 'class="label"', 'style={{ textTransform: "uppercase", fontSize: 11 }}', 'style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}', 'style={{ "textTransform": "uppercase", "fontSize": "11px" }}']) for (const ext of ['tsx', 'jsx']) { assert.equal(jsx(`<p ${c}>a</p><h2>b</h2>`, ext), 1, c); assert.equal(jsx(`<p>a</p><h2 ${c}>b</h2>`, ext), 0, c); }
      for (const c of ['data-class="label"', 'className={label}', 'className={}', 'className', 'title="label"', 'style={s}', 'style="x"', 'style={{ textTransform: "uppercase" }}', 'style={{ textTransform: "uppercase", fontSize: 22 }}', 'style={{ ...s, fontSize: 11 }}', '{...p}']) assert.equal(jsx(`<p ${c}>a</p><h2>b</h2>`), 0, c);
      for (const h of ['<b role="heading">b</b>', '<b className="title">b</b>', '<Title>b</Title>', '<Heading />', '<Card.Title>b</Card.Title>', '<Card.Heading>b</Card.Heading>', '<PageHeading>b</PageHeading>']) assert.equal(jsx(`<p className="label">a</p>${h}`), 1, h);
      for (const h of ['<b role={r}>b</b>', '<b role>b</b>', '<Titles>b</Titles>', '<Label>b</Label>']) assert.equal(jsx(`<p className="label">a</p>${h}`), 0, h);
      for (const s of ['<Label>a</Label><h2>b</h2>', '<Card.Label>a</Card.Label><h2>b</h2>', '<Label /><h2>b</h2>', '<><Label>a</Label><h2>b</h2></>', '<p className="label">a</p>\n{/* x */}\n<h2>b</h2>']) assert.equal(jsx(s), 1, s);
      for (const s of ['<label>a</label><h2>b</h2>', '<Label>a</Label>text<h2>b</h2>', '<Label>a</Label>{x}<h2>b</h2>', '<Label>a</Label><><b>x</b></><h2>b</h2>', '<Label>a</Label><p>x</p><h2>b</h2>']) assert.equal(jsx(s), 0, s);
      // Only a stylesheet the file itself imports by path says how its classes look.
      const dir = path.join(tmp, 'eyebrow-sheets');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'x.css'), '.up { text-transform: uppercase; font-size: 11px; }\n.plain { font-size: 11px; }\n');
      const sheet = (imp, cls = 'up') => n(path.join(dir, 'A.tsx'), `${imp}\nexport const A = () => <div><p className="${cls}">a</p><h2>b</h2></div>;`);
      assert.deepEqual([sheet('import "./x.css";'), sheet('import s from "./x.css";'), sheet('import "./x.css";', 'plain'), sheet('import "./gone.css";'), sheet('import "x.css";'), sheet('import "./x";'), sheet('')], [1, 1, 0, 0, 0, 0, 0]);
    },

    'scope: a file is brand orrery by where it is, unless it says another brand'() {
      const of = (rel, text = '') => brandOf(path.join(REPO, rel), text);
      for (const d of ['kit', 'src', 'artifact', 'example']) { assert.equal(of(`${d}/deep/a.css`), 'orrery', d); assert.equal(of(`${d}/a.html`, '<HTML lang="en" DATA-BRAND=\'riot\'>'), 'riot', d); }
      for (const d of ['tokens/a.css', 'eval/a.tsx', 'docs/kit/a.css', 'tokens/brands/a.css', 'gen/brands/riot/a.css', 'a.css']) assert.equal(of(d), null, d);
      assert.equal(of('tokens/brands/riot/a.css'), 'riot');
      assert.equal(of('tokens/brands/riot/deep/a.css'), 'riot');
      assert.equal(of('tokens/brands/riot/a.css', '/* orrery-brand: solar */'), 'solar');
      assert.equal(of('kit/a.html', '<div data-brand="riot">'), 'orrery');
    },

    '[hit-target-source] control-min-size: a marker holds for the rule right after it and no other, and only a size is read'() {
      const n = (css) => hits('k.css', css, 'control-min-size').length;
      for (const css of ['/* orrery-control */\n.a { height: 20px; }', '/* note */ /* orrery-control */ .a { height: 20px; }', '/* orrery-control */\n@media (x) { .a { height: 44px; } }\n/* orrery-control */ .b { height: 20px; }']) assert.equal(n(css), 1, css);
      for (const css of ['/* a control */ .a { height: 20px; }', '.a { /* orrery-control */ height: 20px; }', '.a /* orrery-control */ { height: 20px; }', '/* orrery-control */ .a { height: 44px; } .b { height: 20px; }', '.a { color: red; /* orrery-control */ } .b { height: 20px; }', '/* orrery-control */ .a { line-height: 20px; padding: 4px; max-height: 20px; }', '/* orrery-control */ .a { height: 2em; width: 20%; }']) assert.equal(n(css), 0, css);
    },

    '[no-literal-spacing] orrery-allow stands alone, on one line, right before its declaration'() {
      const n = (css) => hits('k.css', css, 'literal-spacing').map((h) => h.split(' ')[1]).sort();
      assert.deepEqual(n('.a { margin: 8px /* orrery-allow: literal-spacing optical nudge */; }'), ['literal-spacing']);
      assert.deepEqual(n('.a {\n/* orrery-allow: literal-spacing\n optical nudge */\nmargin: 8px; }'), ['literal-spacing']);
      assert.deepEqual(n('/* orrery-allow: literal-spacing optical nudge */\n.a { margin: 8px; }'), ['literal-spacing', 'orrery-allow']);
      assert.deepEqual(n('.a { margin: 8px; }\n/* orrery-allow: literal-spacing optical nudge */'), ['literal-spacing', 'orrery-allow']);
      assert.deepEqual(n('.a { /* orrery-allow: literal-spacing optical nudge */; margin: 8px; }'), ['literal-spacing', 'orrery-allow']);
    },

    'source rules: kit, the Artifact snapshot and template and the kit specimen pass mono-outside-code and eyebrow-label'() {
      const r = spawnSync(process.execPath, [CLI, '--only', 'mono-outside-code,eyebrow-label', ...['kit', 'artifact/snapshot', 'artifact/template.html', 'example/kit'].map((p) => path.join(REPO, p))], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    },

    '[accent-primary-and-ring-only] a brand may spend its accent on the selected role: selected aliased to accent and on-selected to on-accent builds clean'() {
      const { r } = seeded('brands/riot/modes/light.tokens.json', (d) => {
        d.color.selected = { $value: '{color.accent}' };
        d.color['on-selected'] = { $value: '{color.on-accent}' };
      });
      assert.equal(r.status, 0, r.stderr);
    },

    '[reduced-motion-form] reducedMotionGate: reduced motion: a spring with no $reduced fails the build, naming the spring, and writes nothing'() {
      const { out, r } = seeded('base/motion.tokens.json', (d) => { delete springs(d)['iris-snap'].$reduced; });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^reduced motion form missing: iris-snap \(brand orrery, mode light\) has \$reduced unset; use opacity, none, instant$/m);
      assert.doesNotMatch(r.stderr, /iris-open/);
      assert.equal(fs.existsSync(out), false);
    },

    'reduced motion: a $reduced that is not opacity, none or instant fails the build, naming the spring'() {
      const { r } = seeded('base/motion.tokens.json', (d) => { springs(d)['iris-open'].$reduced = 'fade'; });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^reduced motion form missing: iris-open \(brand orrery, mode dark\) has \$reduced "fade"; use opacity, none, instant$/m);
    },

    '[focus-ring-contrast] focus ring: an accent too close to the page fails, naming the ring role, the surface and both ratios, and writes nothing'() {
      const { out, r } = seeded('brands/orrery/modes/light.tokens.json', (d) => { d.color.accent.$value = TOO_PALE; });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.accent on color\.page is 1\.68:1, needs 3:1 \(ui\)$/m);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.accent on color\.layer-1 is \d\.\d\d:1, needs 3:1 \(ui\)$/m);
      assert.match(r.stderr, /^contrast: brand orrery, mode light: color\.accent on color\.layer-2 is \d\.\d\d:1, needs 3:1 \(ui\)$/m);
      assert.doesNotMatch(r.stderr, /mode dark/);
      assert.equal(fs.existsSync(out), false);
    },

    '[brand-orrery-neutral] neutralGate: a cream light page or a warm dark layer in brand orrery fails the build, naming the role, brand, mode and chroma, and writes nothing'() {
      const cream = seeded('brands/orrery/modes/light.tokens.json', (d) => { d.color.page.$value = { colorSpace: 'srgb', components: [0.9608, 0.9412, 0.9098], hex: '#f5f0e8' }; });
      assert.equal(cream.r.status, 1, cream.r.stderr);
      assert.match(cream.r.stderr, /^not neutral: color\.page \(brand orrery, mode light\) is #f5f0e8, OKLCH chroma 0\.0119; brand orrery's page, layer and text roles stay under 0\.01\. Hue enters only through a brand file\.$/m);
      assert.doesNotMatch(cream.r.stderr, /not neutral: .*mode dark/);
      assert.equal(fs.existsSync(cream.out), false);
      const warm = seeded('brands/orrery/modes/dark.tokens.json', (d) => { d.color['layer-1'].$value = { colorSpace: 'srgb', components: [0.1647, 0.1255, 0.0863], hex: '#2a2016' }; });
      assert.equal(warm.r.status, 1, warm.r.stderr);
      assert.match(warm.r.stderr, /^not neutral: color\.layer-1 \(brand orrery, mode dark\) is #2a2016, OKLCH chroma 0\.0235;/m);
      assert.doesNotMatch(warm.r.stderr, /not neutral: .*mode light/);
    },

    '[generated-matches-source] driftGate: drift: a generated file that differs, is missing or is stale fails, naming the file'() {
      const committed = path.join(tmp, 'drift-committed'), fresh = path.join(tmp, 'drift-fresh');
      for (const dir of [committed, fresh]) fs.mkdirSync(path.join(dir, 'css'), { recursive: true });
      for (const dir of [committed, fresh]) for (const f of ['css/a.css', 'css/b.css']) fs.writeFileSync(path.join(dir, f), 'same');
      assert.deepEqual(driftGate(committed, fresh), []);
      fs.writeFileSync(path.join(fresh, 'css/b.css'), 'changed');
      fs.writeFileSync(path.join(fresh, 'css/new.css'), 'new');
      fs.writeFileSync(path.join(committed, 'css/old.css'), 'old');
      assert.deepEqual(driftGate(committed, fresh), ['differs from source: tokens/generated/css/b.css', 'no longer generated: tokens/generated/css/old.css', 'not committed: tokens/generated/css/new.css']);
    },

    '[no-literal-color] source rules: literal-color fails a bare hex, color function, named color and system color, naming file, line and property, and passes a var() fallback'() {
      const bad = ['.a {', '  color: #1d1d1f;', '  background: rgba(0, 0, 0, .06);', '  border: 1px solid red;', '  outline-color: ButtonText;', '  filter: drop-shadow(0 1px 2px black);', '  mask-image: linear-gradient(#000, transparent);', '}'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'literal-color'), [
        '2 literal-color literal color #1d1d1f in color: use a color role, with a hex only as a var() fallback',
        '3 literal-color literal color rgba() in background: use a color role, with a literal only as a var() fallback',
        '4 literal-color literal color red in border: use a color role, with a literal only as a var() fallback',
        '5 literal-color literal color ButtonText in outline-color: use a color role, with a literal only as a var() fallback',
        '6 literal-color literal color black in filter: use a color role, with a literal only as a var() fallback',
        '7 literal-color literal color #000 in mask-image: use a color role, with a hex only as a var() fallback',
      ]);
      const ok = ['.a {', '  color: var(--orrery-iris-text, #1d1d1f);', '  background: color-mix(in srgb, var(--x, rgba(0,0,0,.06)) 7%, transparent);', '  border: 1px solid var(--line, var(--line-2, red));', '  animation-name: red;', '  outline: 2px solid currentColor;', '  font-family: "Red Hat";', '  width: calc(10px * tan(45deg));', '  filter: drop-shadow(0 1px 2px var(--shadow, black));', '}', '/* color: #fff; */', '#abc { margin: 0; }'].join('\n');
      assert.deepEqual(hits('k.css', ok, 'literal-color'), []);
      assert.match(hits('k.css', '.a { --x: #fff; }', 'literal-color')[0], /^1 literal-color literal color #fff in --x/);
    },

    '[no-literal-spacing] source rules: literal-spacing fails a pixel value a space or radius token holds, naming the token to use, and passes a var() and an off-scale value'() {
      const bad = ['.a {', '  padding: 8px 0;', '  border-radius: 10px;', '  gap: var(--space-8, 8px);', '  margin: 7px;', '  width: 8px;', '}'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'literal-spacing'), [
        '2 literal-spacing literal 8px in padding: use var(--space-8)',
        '3 literal-spacing literal 10px in border-radius: use var(--radius-panel)',
      ]);
      assert.deepEqual(hits('k.css', ['.a {', '  --icon-size: 16px;', '  --avatar: 40px;', '  --card-padding: 16px;', '}'].join('\n'), 'literal-spacing'), ['4 literal-spacing literal 16px in --card-padding: use var(--space-16)']);
      const more = ['.a {', '  margin: 0 -8px;', '  --pad: 16px;', '  inset: 4px;', '  top: -12px;', '  scroll-padding-top: 24px;', '  scroll-margin: 8px;', '  outline-offset: 4px;', '  --sheet-radius: 10px;', '  --size: 7px;', '}'].join('\n');
      assert.deepEqual(hits('k.css', more, 'literal-spacing'), [
        '2 literal-spacing literal -8px in margin: use var(--space-8)',
        '3 literal-spacing literal 16px in --pad: use var(--space-16)',
        '4 literal-spacing literal 4px in inset: use var(--space-4)',
        '5 literal-spacing literal -12px in top: use var(--space-12)',
        '6 literal-spacing literal 24px in scroll-padding-top: use var(--space-24)',
        '7 literal-spacing literal 8px in scroll-margin: use var(--space-8)',
        '8 literal-spacing literal 4px in outline-offset: use var(--space-4)',
        '9 literal-spacing literal 10px in --sheet-radius: use var(--radius-panel)',
      ]);
    },

    '[hit-target-source] source rules: control-min-size fails a marked control under 44px, naming the property and selector, and passes an unmarked rule, a 44px control and a pseudo hit area'() {
      const bad = ['/* orrery-control */', '.btn {', '  min-height: 36px;', '  width: 44px;', '}', '.icon { height: 16px; }', '/* orrery-control */', '.ok { height: 44px; min-width: var(--hit-target-min); }'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'control-min-size'), ['3 control-min-size min-height: 36px on control .btn; the hit target floor is 44px']);
      const pseudo = ['/* orrery-control */', '/* orrery-hit-area: pseudo */', '.btn { height: 24px; }', '.btn::after { content: ""; position: absolute; inset: -10px; }'].join('\n');
      assert.deepEqual(hits('k.css', pseudo, 'control-min-size'), []);
    },

    '[inline-style-literal] source rules: inline-style-literal fails a literal color and a token-sized spacing number in style={{ }}, and passes var() values and off-scale numbers'() {
      const bad = ['export const A = () => (', '  <div', '    style={{', '      color: "#1d1d1f",', '      padding: 8,', '      marginTop: "-16px",', '      background: "var(--surface, #fff)",', '      borderRadius: 10,', '    }}', '  />', ');'].join('\n');
      assert.deepEqual(hits('k.tsx', bad, 'inline-style-literal'), [
        '4 inline-style-literal inline style: literal color #1d1d1f in color: use a color role, with a hex only as a var() fallback; move it into CSS or pass it as a custom property',
        '5 inline-style-literal inline style: literal 8px in padding: use var(--space-8); move it into CSS or pass it as a custom property',
        '6 inline-style-literal inline style: literal -16px in margin-top: use var(--space-16); move it into CSS or pass it as a custom property',
        '8 inline-style-literal inline style: literal 10px in border-radius: use var(--radius-panel); move it into CSS or pass it as a custom property',
      ]);
      const ok = ['export const A = () => <div style={{ color: "var(--text)", padding: "var(--space-8)", marginTop: 7, width: 8, opacity: 0, transform: `translate(${x}px, 0)` }} />;', '// style={{ color: "#fff" }}'].join('\n');
      assert.deepEqual(hits('k.tsx', ok, 'inline-style-literal'), []);
    },

    '[no-em-dashes] source rules: em-dash fails an em dash, its entity and its escapes, naming file, line and rule, and passes a comment and clean text'() {
      const dash = '—';
      const bad = [`export const a = "Saved ${dash} done";`, 'const b = "x&mdash;y";', 'const c = "x\\u2014y";', `<p>Wait${dash}what</p>`].join('\n');
      assert.deepEqual(hits('k.tsx', bad, 'em-dash').map((s) => s.slice(0, 12)), ['1 em-dash em', '2 em-dash em', '3 em-dash em', '4 em-dash em']);
      const ok = [`// a note ${dash} fine`, `/* ${dash} */`, 'const a = "plain, text";'].join('\n');
      assert.deepEqual(hits('k.tsx', ok, 'em-dash'), []);
      assert.equal(hits('k.css', `.a::after { content: "${dash}"; }`, 'em-dash').length, 1);
    },

    '[font-family-token] source rules: font-family-token fails a named face, a generic family, a literal stack, a fallback, an unknown token and the font shorthand, naming the line, and passes the font tokens, the display font, the kit font hook and a CSS-wide keyword'() {
      const bad = ['.a {', '  font-family: Georgia;', '  font-family: serif;', '  font-family: "Inter", system-ui, sans-serif;', '  font-family: var(--font-sans, Inter);', '  font-family: var(--font-serif);', '  font: 14px/1.5 Inter;', '}'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'font-family-token').map((s) => s.split(':')[0] + ':' + s.split(':')[1]), [
        '2 font-family-token font-family: Georgia',
        '3 font-family-token font-family: serif',
        '4 font-family-token font-family: "Inter", system-ui, sans-serif',
        '5 font-family-token font-family: var(--font-sans, Inter)',
        '6 font-family-token font-family: var(--font-serif)',
        '7 font-family-token font: 14px/1.5 Inter',
      ]);
      assert.match(hits('k.css', bad, 'font-family-token')[4], /--font-serif is not a font token; use var\(--font-sans\) or var\(--font-mono\) or var\(--font-display\) or var\(--kit-font-display\)$/);
      // The shorthand sets a family and a size at once, so it fails whatever it is made of, tokens included.
      for (const v of ['var(--type-body)', '400 var(--type-size-14)/var(--type-line-height-14) var(--font-sans)', 'var(--type-size-14) var(--font-mono)', 'italic 14px var(--font-sans)', '500 1rem/1 Inter', 'menu']) assert.equal(hits('k.css', `.a { font: ${v}; }`, 'font-family-token').length, 1, v);
      const ok = ['.a { font-family: var(--font-sans); }', '.b { font-family: var(--font-mono); }', '.c { font-family: inherit; font: inherit; }', '.d { font-family: var(--kit-font-display); }', '.e { font-family: var(--font-display); }'].join('\n');
      assert.deepEqual(hits('k.css', ok, 'font-family-token'), []);
    },

    '[type-role-size] source rules: type-role-size fails a literal size, a calc(), a step no type role uses and a second rule on the hero step, and passes every step a role uses, one hero rule and a CSS-wide keyword'() {
      const bad = ['.a {', '  font-size: 15px;', '  font-size: calc(var(--type-size-14) + 1px);', '  font-size: var(--type-size-20);', '  font-size: var(--type-size-96);', '}'].join('\n');
      const found = hits('k.css', bad, 'type-role-size');
      assert.deepEqual(found.map((s) => s.split(':')[0]), ['2 type-role-size font-size', '3 type-role-size font-size', '4 type-role-size font-size', '5 type-role-size font-size']);
      assert.match(found[2], /no type role uses step 20; components use only the role steps \(11, 12-5, 13, 14, 16, 17, 22, 25, 30, 44, display \(one hero per page\)\)$/);
      const ok = ['11', '12-5', '13', '14', '16', '17', '22', '25', '30', '44'].map((s, i) => `.r${i} { font-size: var(--type-size-${s}); }`).concat('.k { font-size: inherit; }').join('\n');
      assert.deepEqual(hits('k.css', ok, 'type-role-size'), []);
      // The hero step: one rule per file, the same selector again in a media query included; a second selector fails.
      const hero = ['.score { font-size: var(--type-size-display); }', '@media (max-width: 600px) { .score { font-size: var(--type-size-display); } }'].join('\n');
      assert.deepEqual(hits('k.css', hero, 'type-role-size'), []);
      const twice = hero + '\n.balance { font-size: var(--type-size-display); }';
      assert.deepEqual(hits('k.css', twice, 'type-role-size'), ['3 type-role-size font-size: var(--type-size-display) in .balance: the hero step is one use per page, and .score already takes it']);
    },

    '[type-line-height-pair] source rules: type-line-height-pair fails a size with no line height, a mismatched step and a line height set by hand, and passes the matching pair in one rule'() {
      const bad = ['.a { font-size: var(--type-size-14); }', '.b { font-size: var(--type-size-14); line-height: var(--type-line-height-16); }', '.c { line-height: 1.2; }', '.d { line-height: var(--type-line-height-13); }', '@media (any-pointer: coarse) {', '  .e { font-size: var(--type-size-16); }', '}'].join('\n');
      assert.deepEqual(hits('k.css', bad, 'type-line-height-pair'), [
        '1 type-line-height-pair font-size: var(--type-size-14) in .a has no line-height: var(--type-line-height-14) beside it in the same rule',
        '2 type-line-height-pair font-size: var(--type-size-14) in .b has no line-height: var(--type-line-height-14) beside it in the same rule',
        '2 type-line-height-pair line-height: var(--type-line-height-16) in .b has no font-size: var(--type-size-16) beside it in the same rule',
        '3 type-line-height-pair line-height: 1.2 in .c is set by hand; use var(--type-line-height-<step>) beside the matching var(--type-size-<step>)',
        '4 type-line-height-pair line-height: var(--type-line-height-13) in .d has no font-size: var(--type-size-13) beside it in the same rule',
        '6 type-line-height-pair font-size: var(--type-size-16) in .e has no line-height: var(--type-line-height-16) beside it in the same rule',
      ]);
      const ok = ['.a { font-size: var(--type-size-14); line-height: var(--type-line-height-14); }', '@media (any-pointer: coarse) { .a { font-size: var(--type-size-16); line-height: var(--type-line-height-16); } }', '.b { line-height: inherit; }'].join('\n');
      assert.deepEqual(hits('k.css', ok, 'type-line-height-pair'), []);
    },

    'source rules: the CLI prints file:line rule-id message and exits 1, exits 0 when clean, and exits 2 on a missing path'() {
      const dir = path.join(tmp, 'cli');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'bad.css'), '.a {\n  color: #fff;\n}\n');
      fs.writeFileSync(path.join(dir, 'good.css'), '.a { color: var(--x, #fff); }\n');
      const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', cwd: dir });
      const bad = cli('bad.css');
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /^bad\.css:2 literal-color literal color #fff in color: /m);
      assert.equal(cli('good.css').status, 0);
      assert.equal(cli('--only', 'em-dash', 'bad.css').status, 0);
      assert.equal(cli('nope.css').status, 2);
      fs.writeFileSync(path.join(dir, 'notes.md'), 'a \u2014 b');
      const md = cli('notes.md');
      assert.equal(md.status, 2);
      assert.match(md.stderr, /^rules:check: notes\.md is not a file type any rule reads \(/m);
    },

    'source rules: the package CSS has no literal color outside a var() fallback'() {
      const r = spawnSync(process.execPath, [CLI, '--only', 'literal-color', path.join(REPO, 'src/styles.module.css')], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    },

    'registry: the real rules.json passes the self-check'() {
      assert.deepEqual(ruleProblems(), []);
    },

    'registry: a small list with one rule of each kind passes, and a rule with neither a check nor a reason fails, naming the rule'() {
      assert.deepEqual(sampled(null, () => {}), []);
      const none = { id: 'floating', layer: 'floor', statement: 'A rule with nothing behind it.', applies: ['page'], check: null };
      assert.deepEqual(sampled(null, (l) => { l.push(none); }), ['rules registry: floating has no check and no reason; give it a check, or say why none is possible']);
    },

    'registry: a check ref that does not resolve fails for every kind, naming the rule and the reason'() {
      for (const [id, ref, why] of [
        ['a-gate', 'tokens/lib/system.mjs#noSuchGate', 'tokens/lib/system.mjs exports no function noSuchGate'],
        ['a-gate', 'tokens/lib/nowhere.mjs#a', 'file tokens/lib/nowhere.mjs does not exist'],
        ['a-source-check', 'no-such-check', 'no source check no-such-check in tokens/rules/check-source.mjs'],
        ['a-page-rule', 'no-such-rule', `artifact/check/check.mjs has no rule no-such-rule (it has: ${PAGE})`],
        ['a-test', 'tokens/missing.test.mjs', 'file tokens/missing.test.mjs does not exist'],
      ]) assert.deepEqual(sampled(id, (r) => { r.check.ref = ref; }), [`rules registry: ${id} check ref does not resolve: ${why}`]);
    },

    'registry: a ref that names no export, no known module or no method, a scripted check with no seeded test, and an empty reason or name each fail'() {
      for (const [ref, says] of [
        ['tokens/lib/system.mjs', 'ref "tokens/lib/system.mjs" must be <file>#<export>'],
        ['tokens/build.mjs#main', 'tokens/build.mjs is not a module the registry can load'],
        ['tokens/lib/checks.mjs#checker.noSuch', 'checker() in tokens/lib/checks.mjs has no method noSuch'],
      ]) {
        const bad = sampled('a-gate', (r) => { r.check.ref = ref; });
        assert.ok(bad.length === 1 && bad[0].startsWith(`rules registry: a-gate check ref does not resolve: ${says}`), `${ref}: ${bad.join('\n')}`);
      }
      const script = (key, value) => sampled('a-script', (r) => { r.check[key] = value; });
      for (const ref of ['', 7]) assert.deepEqual(script('ref', ref), ['rules registry: a-script check has no ref'], String(ref));
      for (const name of [undefined, '', 7]) assert.deepEqual(script('test', name), ['rules registry: a-script check has no seeded-failure test; name one in check.test'], String(name));
      for (const text of ['', '  ', undefined, 7]) {
        const bad = sampled('a-judgment', (r) => { r.reason.text = text; });
        assert.deepEqual(bad, ['rules registry: a-judgment has no check and no reason; give it a check, or say why none is possible'], String(text));
      }
      assert.deepEqual(sampled('a-judgment', (r) => { delete r.check; }), []);
    },

    'registry: a gate counts as run only where code calls it: not in a comment, a string, another function or its own declaration'() {
      const gate = 'systemGate(tokens);\n', root = gateRoot('wired-root');
      const wired = (text) => { fs.writeFileSync(path.join(root, 'tokens/build.mjs'), text); return !inRoot(root).length; };
      for (const text of [
        gate,
        `/* a */ ${gate}`,
        `// a\n${gate}`,
        `const s = 'it\\'s'; ${gate}`,
        `const s = "a"; ${gate}`,
        `const s = \`a\n\`; ${gate}`,
      ]) assert.ok(wired(text), text);
      for (const text of [
        '',
        'function systemGate(tokens) {}',
        'mySystemGate(tokens);',
        `/* ${gate}`,
        `const s = '\\'${gate.trim()}';`,
        `// ${gate}`,
        `const s = \`${gate}\`;`,
      ]) assert.ok(!wired(text), text);
      // A module only reached through another import counts too.
      fs.writeFileSync(path.join(root, 'tokens/lib/all.mjs'), `import './none.mjs';\nimport { a } from '../build.mjs';\n${gate}`);
      assert.ok(wired("import { all } from './lib/all.mjs';\n"));
    },

    'registry: every test file that titles a test with a rule id is one whose titles are read'() {
      const ids = new Set(rules().map((r) => r.id)), root = path.join(tmp, 'tag-root');
      const files = ['tokens', 'kit', 'artifact', 'gen', 'eval', 'src', 'example', 'scripts'].flatMap((d) => fs.readdirSync(path.join(REPO, d), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /test[^/]*\.(?:mjs|tsx?)$/.test(f) && !/node_modules|results|faults/.test(f));
      let read = 0;
      for (const f of files) {
        const tag = [...fs.readFileSync(path.join(REPO, f), 'utf8').matchAll(/^\s*(?:it\()?["'`]\[([a-z-]+)\] /gm)].map((m) => m[1]).find((id) => ids.has(id));
        if (!tag) continue;
        read++;
        fs.rmSync(root, { recursive: true, force: true });
        fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
        fs.copyFileSync(path.join(REPO, f), path.join(root, f));
        assert.ok(taggedRules(root).has(tag), `${f} titles a test [${tag}], but its titles are not read`);
      }
      assert.ok(read > 0, 'no test file titles a test with a rule id');
    },

    'registry: a rule whose layer is neither floor nor house fails, naming the rule'() {
      assert.deepEqual(sampled('a-gate', (r) => { r.layer = 'rule'; }), ['rules registry: a-gate has layer "rule"; use floor or house']);
    },

    'registry: a rule missing any part of its shape fails, naming the rule and the part'() {
      const says = (change, line) => assert.deepEqual(sampled('a-source-check', change), [`rules registry: ${line}`], line);
      says((r) => { r.statement = ' '; }, 'a-source-check has no statement');
      for (const applies of [undefined, [], 'source', ['source', 'css']]) says((r) => { r.applies = applies; }, 'a-source-check applies must list some of tokens, source, page');
      says((r) => { r.reason = { kind: 'judgment', text: 'Both.' }; }, 'a-source-check has a check, so it should not carry a reason');
      says((r) => { r.check.kind = 'eyeball'; }, 'a-source-check check.kind "eyeball" is not one of token-gate, source-check, artifact-checker, test');
      says((r) => { delete r.check.ref; }, 'a-source-check check has no ref');
      says((r) => { r.scope = 'sometimes'; }, 'a-source-check scope "sometimes" is not one of enforcing, opt-in');
      const at = SAMPLE.findIndex((r) => r.id === 'a-source-check') + 1;
      for (const id of [undefined, '', 7]) says((r) => { r.id = id; }, `rule ${at} has no id`);
      for (const list of [{}, null, 'rules']) assert.deepEqual(registryProblems(list), ['rules registry: tokens/rules/rules.json must be a list of rules']);
    },

    'registry: a rule deleted, renamed or stripped of its check while its seeded test or source check stays behind fails, naming it'() {
      const context = { tagged: new Set(['a-gate', 'a-source-check']), sourceChecks: ['em-dash', 'control-min-size'] };
      const says = (list) => unclaimedProblems(list, context), without = (id) => SAMPLE.filter((r) => r.id !== id);
      const gone = (id) => `rules registry: a seeded test is titled [${id}], but no rule has that id; restore the rule, or drop its check and its tests with it`;
      const unnamed = (ref) => `rules registry: no rule names the source check ${ref} in tokens/rules/check-source.mjs`;
      assert.deepEqual(says(SAMPLE), []);
      assert.deepEqual(says(without('a-judgment')), []);
      assert.deepEqual(says(without('a-gate')), [gone('a-gate')]);
      assert.deepEqual(says(without('an-opt-in')), [unnamed('control-min-size')]);
      assert.deepEqual(says(without('a-source-check')), [gone('a-source-check'), unnamed('em-dash')]);
      assert.deepEqual(says(SAMPLE.map((r) => (r.id === 'a-gate' ? { ...r, id: 'renamed' } : r))), [gone('a-gate')]);
      const stripped = SAMPLE.map((r) => (r.id === 'a-source-check' ? { ...r, check: null, reason: { kind: 'not-built', text: 'Seeded.' } } : r));
      assert.deepEqual(says(stripped), ['rules registry: a-source-check has a seeded test titled [a-source-check] but names no check', unnamed('em-dash')]);
      // On the real tree both lists are read from the code: the source checks, and the title of every seeded test.
      assert.deepEqual(unclaimedProblems(rules()), []);
      const tagged = taggedRules(), left = unclaimedProblems([]);
      const opens = rules().filter((r) => r.check?.test?.startsWith(`[${r.id}] `));
      assert.ok(opens.length > 0);
      for (const { id } of opens) assert.ok(tagged.has(id) && left.includes(gone(id)), id);
      for (const ref of Object.keys(CHECKS)) assert.ok(left.includes(unnamed(ref)), ref);
    },

    '[design-md-rules] designRulesGate: a rule DESIGN.md names that the registry lacks, a registry rule DESIGN.md does not name, a rule filed under the other layer and a Foundations line with no rule each fail, naming the rule'() {
      const list = [{ id: 'one', layer: 'floor' }, { id: 'two', layer: 'floor' }, { id: 'three', layer: 'floor' }, { id: 'taste', layer: 'house' }, { id: 'copy', layer: 'floor', unnamed: 'Keeps two files equal.' }];
      const doc = (...l) => ['### Floors (every brand)', '', '**Space**', '- One. Rule: `one`.', '- Two, three. Rules: `two`, `three`.', '### House style (brand orrery)', '- Taste. (prose) Rule: `taste`.', ...l].join('\n');
      const gate = (text, rs = list) => designRulesGate(text, rs, { file: 'D.md' });
      assert.deepEqual(gate(doc('## 1. Theme', '- A plain line outside both parts.')), []);
      assert.deepEqual(gate(doc(), list.filter((r) => r.id !== 'three')), ['D.md:5: rule `three` is not in tokens/rules/rules.json; add it there, or fix the name.']);
      assert.deepEqual(gate(doc('## 1. Theme', '- Springs. Rule: `gone`.')), ['D.md:9: rule `gone` is not in tokens/rules/rules.json; add it there, or fix the name.']);
      assert.deepEqual(gate(doc().replace(', `three`', '')), ['rules registry: three is not named in D.md; name it on the line it enforces, or say why not in its "unnamed".']);
      for (const unnamed of ['', '  ', true]) assert.equal(gate(doc(), [...list, { id: 'extra', layer: 'floor', unnamed }]).length, 1, JSON.stringify(unnamed));
      assert.deepEqual(gate(doc(), list.map((r) => (r.id === 'one' ? { ...r, layer: 'house' } : r))), ['D.md:4: rule `one` is listed as floor, but tokens/rules/rules.json has it as house.']);
      assert.deepEqual(gate(doc(), list.map((r) => (r.id === 'taste' ? { ...r, layer: 'floor' } : r))), ['D.md:7: rule `taste` is listed as house, but tokens/rules/rules.json has it as floor.']);
      assert.deepEqual(gate(doc('- Another line of taste.')), ['D.md:8: this house line names no rule; end it with Rule: `<id>` from tokens/rules/rules.json.']);
      assert.deepEqual(gate(doc(), list.map((r) => (r.id === 'two' ? { ...r, unnamed: 'Stale.' } : r))), ['rules registry: two says why D.md does not name it, but D.md does; drop its "unnamed".']);
    },

    '[design-md-names] designMdGate: every color function, every kind of name and both kinds of code are read, and a file name, a prefix and a fence that closes are not misread'() {
      const facts = { vars: new Set(['--a']), paths: new Set(['color.text']), exports: new Set(['OPEN_SPRING']) };
      const n = (...l) => designMdGate(l.join('\n'), { facts, file: 'D.md' }).map((x) => Number(/^D\.md:(\d+)/.exec(x)[1]));
      for (const c of ['#fff', '#1d1d1f', '#1d1d1f80', 'rgb(0 0 0)', 'rgba(0, 0, 0, 1)', 'hsl(0 0% 0%)', 'hsla(0, 0%, 0%, 1)', 'hwb(0 0% 0%)', 'lab(50% 0 0)', 'lch(50% 0 0)', 'oklab(.5 0 0)', 'oklch(.5 0 0)', '8px', '-8 px', '1.5px', '200ms', '`8px`']) assert.deepEqual(n(`A value, ${c}.`), [1], c);
      for (const c of ['8', '50%', '1.5rem', '2s', 'H2px', 'v8px', '#5']) assert.deepEqual(n(`A value, ${c}.`), [], c);
      assert.deepEqual(n('`--a`, `--gone`, `color.text`, `color.gone`, `{color.text}`, `{color.gone}`, `OPEN_SPRING`, `GONE_SPRING`.'), [1, 1, 1, 1]);
      for (const f of fs.readdirSync(REPO, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !/node_modules|\.git|results|dist/.test(e.parentPath) && /^[a-z][a-z0-9-]*\.[a-z]+$/.test(e.name) && /\.(?:tsx?|jsx?|mjs|json|css|md|html|png|svg|py|swift|yml)$/.test(e.name)).map((e) => e.name)) assert.deepEqual(n(`See \`${f}\`.`), [], f);
      assert.deepEqual(n('`--a-*` and `--gone-` and `--gone-*` are prefixes.'), []);
      // In a fence only variables and values are read; after it, everything is again.
      assert.deepEqual(n('```css', '.a { color: var(--gone); }', 'color.gone GONE_SPRING', '# Values not yet in code', 'width: 8px;', '```', '`color.gone` 8px'), [2, 5, 7, 7]);
      // The one section that may hold values ends at the next heading.
      assert.deepEqual(n('## **Values not yet in code**', '- 8px `--gone` #fff', '## Next', '8px'), [2, 4]);
      const root = path.join(tmp, 'design-kinds');
      fs.mkdirSync(path.join(root, 'src'), { recursive: true });
      const kinds = ['const', 'let', 'function', 'class', 'enum', 'type', 'interface', 'declare const'];
      fs.writeFileSync(path.join(root, 'src/a.ts'), `${kinds.map((k, i) => `export ${k} KIND_${i} `).join('\n')}\nconst set = { "--from-src": 1 };\n// const HIDDEN_NAME\n`);
      fs.writeFileSync(path.join(root, 'src/a.test.ts'), 'export const TEST_ONLY = "--test-only";\n');
      const named = (s) => designMdGate(`\`${s}\``, { root }).length;
      kinds.forEach((k, i) => assert.equal(named(`KIND_${i}`), 0, k));
      assert.deepEqual([named('--from-src'), named('HIDDEN_NAME'), named('TEST_ONLY'), named('--test-only')], [0, 1, 1, 1]);
    },

    '[design-md-rules] designRulesGate: a bullet counts whole: wrapped lines and deeper headings stay in their part, a comment and a code block name nothing'() {
      const list = [{ id: 'one', layer: 'floor' }, { id: 'two', layer: 'floor' }];
      const gate = (...l) => designRulesGate(['### Floors (every brand)', ...l, '### House style (brand orrery)'].join('\n'), list, { file: 'D.md' });
      assert.deepEqual(gate('- One, a long line', '  that wraps. Rule: `one`.', '- Two wraps in the list. Rules: `one`,', '  `two`.'), []);
      const none = (n) => `D.md:${n}: this floor line names no rule; end it with Rule: \`<id>\` from tokens/rules/rules.json.`;
      assert.deepEqual(gate('- Both. Rules: `one`, `two`.', '- A long line', '  that wraps and names nothing.', '- Another. Rule: `one`.'), [none(3)]);
      for (const h of ['#### Space', '##### Space', '###### Space']) {
        assert.deepEqual(gate('- Both. Rules: `one`, `two`.', h, '- A line under it.'), [none(4)], h);
        assert.deepEqual(gate(h, '- Both. Rules: `one`, `two`.', '### Notes', '- A line outside.'), [], h);
        assert.deepEqual(gate(h, '- Both. Rules: `one`, `two`.', '## 1. Theme', '- A line outside.', h, '- Another.'), [], h);
      }
      for (const mark of ['*', '+', '  -']) assert.deepEqual(gate('- Both. Rules: `one`, `two`.', `${mark} A line.`), [none(3)], mark);
      for (const l of ['Rules: `one`, `two`.', 'Rules: `one` and `two`.', 'Rules: `one`, and `two`.', 'Rule: `one`. Rule: `two`.']) assert.deepEqual(gate(`- Both. ${l}`), [], l);
      const two = ['rules registry: two is not named in D.md; name it on the line it enforces, or say why not in its "unnamed".'];
      assert.deepEqual(gate('- One. Rule: `one`.', '', '<!-- Rule: `two`. -->'), two);
      assert.deepEqual(gate('- One. Rule: `one`.', '', '```', '- Two. Rule: `two`.', '```'), two);
      assert.deepEqual(gate('- One. Rule: `one`.', '', 'The `two` rule, mentioned.'), two);
      assert.deepEqual(gate('- One wraps', '  here. Rules: `one`, `two`,', '  `gone`.'), ['D.md:4: rule `gone` is not in tokens/rules/rules.json; add it there, or fix the name.']);
    },

    '[design-md-rules] designRulesGate: the real files agree'() {
      assert.deepEqual(designRulesGate(fs.readFileSync(path.join(REPO, 'DESIGN.md'), 'utf8'), rules()), []);
    },

    '[design-md-rules] designRulesGate: every rule of either part is held to its layer and to the registry, whatever text, part or section sits around it'() {
      const layers = { one: 'floor', two: 'floor', three: 'floor', taste: 'house', calm: 'house' };
      const list = Object.entries(layers).map(([id, layer]) => ({ id, layer }));
      const gate = (text, rs = list) => designRulesGate(text, rs, { file: 'D.md' });
      // The same rules, written four ways an edit to DESIGN.md may leave them.
      const floors = ['### Floors (every brand)', '- One. Rule: `one`.', '- Two and three. Rules: `two`, `three`.'], house = ['### House style (brand orrery)', '- Taste. Rules: `taste`, `calm`.'];
      const texts = {
        plain: [...floors, ...house],
        'house first': [...house, ...floors],
        'a rule named in the intro': ['## Foundations', 'Each line ends with its rule. Rule: `taste`.', ...floors, ...house],
        'a part of notes between them': [...floors, '### Notes', '- Why `calm` is here. Rule: `calm`.', '- A note with no rule.', ...house, '## 4. Motion', '- Outside. Rule: `one`.'],
      };
      for (const [name, lines] of Object.entries(texts)) {
        const text = lines.join('\n');
        assert.deepEqual(gate(text), [], name);
        for (const [id, layer] of Object.entries(layers)) {
          assert.ok(gate(text, list.filter((r) => r.id !== id)).some((l) => l.endsWith(`rule \`${id}\` is not in tokens/rules/rules.json; add it there, or fix the name.`)), `${name}: ${id} dropped`);
          const other = layer === 'floor' ? 'house' : 'floor';
          const moved = gate(text, list.map((r) => (r.id === id ? { ...r, layer: other } : r)));
          assert.ok(moved.length === 1 && moved[0].endsWith(`rule \`${id}\` is listed as ${layer}, but tokens/rules/rules.json has it as ${other}.`), `${name}: ${id} moved`);
        }
      }
      // With no such heading there is nothing to hold a layer to, and that is not a pass.
      for (const [part, lines] of [['Floors', house], ['House style', floors]]) {
        const bad = gate(['## Foundations', '- All. Rules: `one`, `two`, `three`, `taste`, `calm`.', ...lines].join('\n'));
        assert.ok(bad.includes(`D.md: no heading starts with "${part}", so no line is held to that layer; restore the heading, or change PARTS in tokens/lib/designmd.mjs with it.`), part);
      }
    },

    'registry: a duplicate id fails, naming the id'() {
      assert.deepEqual(sampled(null, (l) => { l.push({ ...l[0] }); }), ['rules registry: a-gate is declared twice (duplicate id)']);
    },

    'registry: a check that no seeded-failure test exercises fails, whether the test is unnamed, missing or the artifact rule has no mutation'() {
      assert.deepEqual(sampled('a-source-check', (r) => { delete r.check.test; }), ['rules registry: a-source-check check has no seeded-failure test; name one in check.test']);
      assert.deepEqual(sampled('a-source-check', (r) => { r.check.test = 'a test nobody wrote'; }), ['rules registry: a-source-check check.test names a test that does not exist: a test nobody wrote']);
      // An artifact rule counts as exercised only when artifact/check/test.mjs names it: seed an artifact list holding a rule that file never mentions.
      const bad = sampled('a-page-rule', (r) => { r.check.ref = 'never-mutated'; }, { artifact: [PAGE, 'never-mutated'] });
      assert.deepEqual(bad, ['rules registry: a-page-rule artifact rule never-mutated is not exercised by artifact/check/test.mjs']);
    },

    '[css-var-audit] audit: a variable the CSS reads that nothing writes or documents fails the audit'() {
      const root = path.join(tmp, 'audit-root');
      fs.cpSync(path.join(REPO, 'src'), path.join(root, 'src'), { recursive: true });
      fs.copyFileSync(path.join(REPO, 'README.md'), path.join(root, 'README.md'));
      const audit = () => spawnSync(process.execPath, [path.join(REPO, 'scripts/audit-css-vars.mjs'), root], { encoding: 'utf8' });
      assert.equal(audit().status, 0);
      fs.appendFileSync(path.join(root, 'src/styles.module.css'), '\n.seeded { width: var(--orrery-iris-seeded-orphan); }\n');
      const r = audit();
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^FAIL .* CSS reads a variable that is neither written nor documented:\n {2}--orrery-iris-seeded-orphan$/m);
    },

    'registry: a ref re-pointed at an unrelated function, an unused function, or an unrelated test each fails'() {
      // The reviewer's probe: re-point a gate at an unrelated function. The function is wired in, so only the test title can catch it.
      const [own, other] = ['a-gate', 'a-method'].map((id) => SAMPLE.find((r) => r.id === id).check.test);
      assert.deepEqual(sampled('a-gate', (r) => { r.check.ref = 'tokens/lib/gates.mjs#headOutput'; }), [`rules registry: a-gate check.test must name the checked function headOutput in its title: ${own}`]);
      assert.deepEqual(sampled('a-gate', (r) => { r.check.test = other; }), [`rules registry: a-gate check.test must carry the rule id in its title as [a-gate]: ${other}`]);
      // An export that is no function.
      assert.deepEqual(sampled('a-gate', (r) => { r.check.ref = 'tokens/lib/system.mjs#REDUCED_FORMS'; }), ['rules registry: a-gate check ref does not resolve: tokens/lib/system.mjs exports no function REDUCED_FORMS']);
      // A gate that exists but is not wired in: a repo root whose build and check only mention it.
      const bare = gateRoot('unwired-root', '// systemGate(tokens) runs here\nconst note = "systemGate(x)";\n', '// no gates\n');
      assert.deepEqual(inRoot(bare), [NOT_WIRED]);
    },

    'registry: a reason with an unknown kind, an opt-in scope that does not say opt-in, and a scope on a rule with no check each fail'() {
      assert.deepEqual(sampled('a-judgment', (r) => { r.reason.kind = 'impossible'; }), ['rules registry: a-judgment reason.kind "impossible" is not one of needs-render, judgment, held-decision, not-built']);
      assert.deepEqual(sampled('a-judgment', (r) => { r.reason = 'a bare string'; }), ['rules registry: a-judgment has no check and no reason; give it a check, or say why none is possible']);
      assert.deepEqual(sampled('an-opt-in', (r) => { r.statement = 'A control is at least 44px.'; }), ['rules registry: an-opt-in has scope opt-in, so its statement must say "opt-in"']);
      assert.deepEqual(sampled('a-judgment', (r) => { r.scope = 'opt-in'; }), ['rules registry: a-judgment has no check, so it has no scope']);
    },

    '[no-literal-spacing] orrery-allow: a marker with a reason excuses its declaration only; no reason, an unknown id, a stale marker and a marker with no declaration are each a finding; markers stack'() {
      const both = (text) => checkText('k.css', text, ['literal-color', 'literal-spacing']).map((v) => `${v.line} ${v.rule} ${v.message}`).sort();
      const MSG = (n) => `${n} literal-spacing literal 8px in margin: use var(--space-8)`;
      assert.deepEqual(hits('k.css', ['.a {', '  margin: 8px;', '}'].join('\n'), 'literal-spacing'), [MSG(2)]);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spacing optical nudge to match the icon */', '  margin: 8px;', '}'].join('\n'), 'literal-spacing'), []);
      const noReason = '2 orrery-allow orrery-allow: literal-spacing needs a reason, a word of 3 or more letters';
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spacing */', '  margin: 8px;', '}'].join('\n'), 'literal-spacing').sort(), [noReason, MSG(3)]);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spacing ... */', '  margin: 8px;', '}'].join('\n'), 'literal-spacing').sort(), [noReason, MSG(3)]);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spacing optical nudge */', '  margin: 8px;', '  padding: 8px;', '}'].join('\n'), 'literal-spacing'), ['4 literal-spacing literal 8px in padding: use var(--space-8)']);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spaceing optical nudge */', '  margin: 8px;', '}'].join('\n'), 'literal-spacing').sort(), ['2 orrery-allow unknown rule id literal-spaceing; valid ids: literal-color, literal-spacing', MSG(3)]);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-spacing was needed once */', '  margin: var(--space-8);', '}'].join('\n'), 'literal-spacing'), ['2 orrery-allow unused orrery-allow: literal-spacing excuses nothing on the next declaration (stale, wrong rule, or already compliant)']);
      assert.deepEqual(hits('k.css', ['.a {', '  margin: 0;', '  /* orrery-allow: literal-spacing nothing follows */', '}'].join('\n'), 'literal-spacing'), ['3 orrery-allow unused orrery-allow: literal-spacing has no declaration after it']);
      // wrong rule for the declaration: a color marker on a spacing finding excuses nothing, and is stale
      assert.deepEqual(both(['.a {', '  /* orrery-allow: literal-color brand swatch */', '  margin: 8px;', '}'].join('\n')), ['2 orrery-allow unused orrery-allow: literal-color excuses nothing on the next declaration (stale, wrong rule, or already compliant)', MSG(3)]);
      // stacked markers, one per rule, excuse one declaration that breaks both rules; one marker covers only its own rule
      const decl = '  --card-padding: 8px solid #fff;';
      assert.deepEqual(both(['.a {', '  /* orrery-allow: literal-color brand swatch */', '  /* orrery-allow: literal-spacing optical nudge */', decl, '}'].join('\n')), []);
      assert.deepEqual(both(['.a {', '  /* orrery-allow: literal-color brand swatch */', decl, '}'].join('\n')), ['3 literal-spacing literal 8px in --card-padding: use var(--space-8)']);
      // one marker covers every finding of its rule within its one declaration
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-color shadow tuned by eye */', '  box-shadow: 0 1px 2px #000, 0 4px 8px #111;', '}'].join('\n'), 'literal-color'), []);
    },

    '[no-literal-spacing] custom properties are read by name segment (pad, padding, gap, gutter, margin, space, spacing, inset, offset, indent, radius, radii), not by substring'() {
      const src = ['.a {', '  --card-padding: 16px;', '  --page-gutter: 24px;', '  --x-offset: 4px;', '  --orr-gap-count: 8px;', '  --sheet-radii: 10px;', '  --marginalia: 8px;', '  --paddington: 8px;', '  --icon-size: 16px;', '  --avatar: 40px;', '}'].join('\n');
      assert.deepEqual(hits('k.css', src, 'literal-spacing'), [
        '2 literal-spacing literal 16px in --card-padding: use var(--space-16)',
        '3 literal-spacing literal 24px in --page-gutter: use var(--space-24)',
        '4 literal-spacing literal 4px in --x-offset: use var(--space-4)',
        '5 literal-spacing literal 8px in --orr-gap-count: use var(--space-8)',
        '6 literal-spacing literal 10px in --sheet-radii: use var(--radius-panel)',
      ]);
    },

    '[no-literal-color] orrery-allow: a marker with a reason excuses the next declaration only, and with no reason it is a finding'() {
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-color brand swatch shown as data */', '  background: #123456;', '  color: #fff;', '}'].join('\n'), 'literal-color'), ['4 literal-color literal color #fff in color: use a color role, with a hex only as a var() fallback']);
      assert.deepEqual(hits('k.css', ['.a {', '  /* orrery-allow: literal-color */', '  background: #123456;', '}'].join('\n'), 'literal-color').sort(), ['2 orrery-allow orrery-allow: literal-color needs a reason, a word of 3 or more letters', '3 literal-color literal color #123456 in background: use a color role, with a hex only as a var() fallback']);
    },

    '[inline-style-literal] orrery-allow is CSS-only: a marker in a TSX comment is a finding and excuses nothing, a marker inside a string is ignored, and keys starting -- are never flagged'() {
      const src = ['export const A = () => (', '  <div', '    style={{', '      // orrery-allow: inline-style-literal because reasons', '      color: "#fff",', '      "--orr-x": "#000",', '      "--orr-pad": 8,', '      content: "orrery-allow: inline-style-literal",', '    }}', '  />', ');'].join('\n');
      assert.deepEqual(hits('k.tsx', src, 'inline-style-literal').sort(), [
        '4 inline-style-literal orrery-allow is CSS-only; move the value into CSS',
        '5 inline-style-literal inline style: literal color #fff in color: use a color role, with a hex only as a var() fallback; move it into CSS or pass it as a custom property',
      ]);
    },

    '[inline-style-literal] attributes: only real JSX attributes style, animate, initial, exit, whileHover and whileTap are read, with arrays, nested ternaries, ??, ||, &&, call arguments and template strings; what is not read is pinned here'() {
      const t = (jsx) => hits('k.tsx', `export const A = () => (${jsx});`, 'inline-style-literal').length;
      // read
      assert.equal(t('<motion.div animate={{ backgroundColor: "#fff" }} />'), 1);
      assert.equal(t('<motion.div initial={{ opacity: 0, padding: 8 }} exit={{ color: "red" }} whileHover={{ margin: 16 }} whileTap={{ borderColor: "#000" }} />'), 4);
      assert.equal(t('<div style={on ? { color: "#fff" } : { padding: 8 }} />'), 2);
      assert.equal(t('<div style={on && { color: "#fff" }} />'), 1);
      assert.equal(t('<div style={{ color: on ? "#fff" : "var(--text)", padding: big ? 24 : 7 }} />'), 2);
      assert.equal(t('<div style={{ border: `1px solid #fff`, width: `${w}px` }} />'), 1);
      assert.equal(t('<motion.div animate={{ backgroundColor: ["#fff", "#000"] }} />'), 2);
      assert.equal(t('<div style={{ color: (on ? "#fff" : (big ? "red" : "var(--t)")) }} />'), 2);
      assert.equal(t('<div style={{ color: theme ?? "#fff", padding: gap || 8 }} />'), 2);
      assert.equal(t('<div style={merge({ color: "#fff" }, other)} />'), 1);
      // not an attribute of a tag
      assert.equal(t('<div data-style={{ color: "#fff" }} />'), 0);
      assert.equal(hits('k.tsx', 'let style = { color: "#fff" };\nconst initial = { padding: 8 };\nstyle = { color: "red" };', 'inline-style-literal').length, 0);
      // known not read
      assert.equal(t('<div style={styles} />'), 0);
      assert.equal(t('<div style={{ color: pick("#fff"), padding: space(8) }} />'), 0);
      assert.equal(t('<div style={{ [key]: "#fff" }} />'), 0);
      assert.equal(t('<div style={{ color: "#fff" as string }} />'), 0);
      assert.equal(t('<div style={{ ...base }} />'), 0);
      assert.equal(t('<motion.div transition={{ duration: 8, color: "#fff" }} />'), 0);
      assert.equal(t('<motion.div animate={{ transition: { padding: 8 }, transform: "translateX(8px)" }} />'), 0);
    },

    '[no-em-dashes] an apostrophe in JSX text is text, so a comment after it is still a comment, and a real string is still read'() {
      const dash = '—';
      assert.deepEqual(hits('k.tsx', `export const A = () => <p>Don't</p>; // note ${dash} fine`, 'em-dash'), []);
      assert.deepEqual(hits('k.tsx', `export const A = () => <p>Can't won't</p>; /* ${dash} */\nconst b = 'x ${dash} y';`, 'em-dash').map((x) => x.slice(0, 12)), ['2 em-dash em']);
    },

    'source rules: the CLI counts allowed exceptions, and lists each one sorted by marker line with the marker line and the finding line'() {
      const dir = path.join(tmp, 'cli-allow');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'a.css'), '.a {\n  /* orrery-allow: literal-spacing optical nudge */\n  margin: 8px;\n  /* orrery-allow: literal-color brand swatch */\n  color: #fff;\n}\n');
      const r = spawnSync(process.execPath, [CLI, 'a.css'], { encoding: 'utf8', cwd: dir });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /^a\.css:2 literal-spacing allowed \(finding at line 3\): optical nudge\na\.css:4 literal-color allowed \(finding at line 5\): brand swatch$/m);
      assert.match(r.stdout, /^rules:check: 1 path\(s\), no violations, 2 allowed exception\(s\)$/m);
    },

    'registry: a gate named only in a comment or a string, never called, fails'() {
      const mention = "import { systemGate } from './lib/system.mjs';\n// systemGate(tokens) is called here, honest\n/* systemGate( */\nconst s = 'systemGate(x)';\n";
      const bare = gateRoot('mention-root', mention, '// nothing\n');
      assert.deepEqual(inRoot(bare), [NOT_WIRED]);
      fs.appendFileSync(path.join(bare, 'tokens/build.mjs'), 'systemGate(tokens, doc, where);\n');
      assert.deepEqual(inRoot(bare), []);
    },

    '[inline-style-literal] a tag start inside a string, a template literal, a string in an attribute or a regex literal is not a tag, while a real tag, a tag in a template interpolation and a string value in a real attribute are read'() {
      const t = (code) => hits('k.tsx', code, 'inline-style-literal').length;
      // five false-positive forms: clean
      assert.equal(t('const s = "<div style={{ color: \'#fff\' }}>";'), 0);
      assert.equal(t('const s = \'<div style={{ color: "#fff" }}>\';'), 0);
      assert.equal(t('const s = render(`<div style={{ color: "#fff" }} />`);'), 0);
      assert.equal(t('export const A = () => <input title=\'<b style={{ color: "#fff" }}>\' />;'), 0);
      assert.equal(t('const re = /<div style={{ color: "#fff" }}>/;\nconst ok = x.replace(/<i style={{ padding: 8 }}>/g, "");'), 0);
      // true-positive forms: still flagged
      assert.equal(t('export const A = () => <div style={{ color: "#fff" }} />;'), 1);
      assert.equal(t('const s = `text ${<X style={{ color: "#fff" }} />} more`;'), 1);
      assert.equal(t('export const A = () => <div title="a" style={{ color: "#fff" }} />;\nconst b = "<p style={{ color: \'#000\' }}>";'), 1);
    },

    '[inline-style-literal] every element of a style array is read, a whole-object cast is read, a value cast is not, and a prose mention of orrery-allow is not a marker'() {
      const t = (jsx) => hits('k.tsx', `export const A = () => (${jsx});`, 'inline-style-literal').length;
      assert.equal(t('<div style={[{ color: "#fff" }, { padding: 8 }]} />'), 2);
      assert.equal(t('<div style={[base, { color: "#fff" }]} />'), 1);
      assert.equal(t('<div style={{ color: "#fff" } as CSSProperties} />'), 1);
      assert.equal(t('<div style={{ color: "#fff" as string }} />'), 0);
      assert.deepEqual(hits('k.tsx', '// The orrery-allow: marker belongs in CSS only, so a prose mention is fine.\nexport const A = 1;', 'inline-style-literal'), []);
      assert.equal(hits('k.tsx', '// orrery-allow: literal-color brand swatch\nexport const A = 1;', 'inline-style-literal').length, 1);
    },

    '[inline-style-literal] a later tag on the same line as a self-closing tag with a {} attribute, or after a regex literal holding a quote, is still read'() {
      const t = (code) => hits('k.tsx', code, 'inline-style-literal').map((s) => s.split(' in ')[0]);
      const fff = '1 inline-style-literal inline style: literal color #fff', black = '1 inline-style-literal inline style: literal color #000';
      assert.deepEqual(t('export const A = () => <div><Icon name={x} /><b style={{color:"#fff"}} /></div>;'), [fff]);
      assert.deepEqual(t('export const A = () => <p>{a && <Icon n={x} />}<b style={{color:"#fff"}}>/</b></p>;'), [fff]);
      assert.deepEqual(t('export const A = () => <><b style={{color:"#fff"}} />; const re = /"/; <i style={{color:"#000"}} /></>;'), [fff, black]);
    },

    '[inline-style-literal] JSX text holding a backtick, an unbalanced quote, an apostrophe, a slash or an entity does not hide later tags, on the same line or later ones'() {
      for (const text of ['a ` b', 'say "hi', "Don't", 'and/or', 'R&amp;D', '` " \' / &amp;']) {
        const src = [`export const A = () => <p>${text} <b style={{color:"#fff"}} /> ${text}`, `  <i style={{padding: 8}} />`, `</p>;`, `export const B = () => <u style={{margin: 16}} />;`].join('\n');
        assert.deepEqual(hits('k.tsx', src, 'inline-style-literal').map((s) => s.split(':')[0]), ['1 inline-style-literal inline style', '2 inline-style-literal inline style', '4 inline-style-literal inline style'], text);
      }
    },

    '[inline-style-literal] tag-looking strings, template text, regex literals and string props are not tags, a tag in a ${} interpolation is, and a tag with an explicit generic is read'() {
      const t = (code) => hits('k.tsx', code, 'inline-style-literal').length;
      assert.equal(t('const s = "<b style={{color:\'#fff\'}} />"; const u = `<b style={{color:"#fff"}} />`; const r = /<b style={{color:"#fff"}}>/;'), 0);
      assert.equal(t('export const A = () => <a title="<b style={{color:\'#fff\'}} />" data-x={`<i style={{padding: 8}} />`} />;'), 0);
      assert.equal(t('const s = `a ${<b style={{color:"#fff"}} />} b ${`<i style={{padding: 8}} />`}`;'), 1);
      assert.equal(t('export const A = () => <Foo<Bar> style={{color:"#fff"}} />;'), 1);
    },

    '[inline-style-literal] a marker in a JSX comment {/* */} is a finding; the same words in JSX text are text'() {
      const src = ['export const A = () => (', '  <p>', '    {/* orrery-allow: literal-color brand swatch */}', '    // orrery-allow: literal-color not a comment here', '  </p>', ');'].join('\n');
      assert.deepEqual(hits('k.tsx', src, 'inline-style-literal'), ['3 inline-style-literal orrery-allow is CSS-only; move the value into CSS']);
    },

    'source rules: a JS or TS file with a syntax error is one parse-error finding naming the line, the CLI exits 1, and no rule passes it silently'() {
      const src = ['export const A = () => (', '  <div style={{ color: "#fff" }}', ');'].join('\n');
      assert.deepEqual(hits('k.tsx', src, 'inline-style-literal'), ['3 parse-error could not be parsed; source rules were not applied to this file']);
      assert.deepEqual(hits('k.ts', 'const a = "x—y";\nconst b = ;', 'em-dash'), ['2 parse-error could not be parsed; source rules were not applied to this file']);
      const dir = path.join(tmp, 'cli-parse');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'broken.tsx'), src);
      const r = spawnSync(process.execPath, [CLI, 'broken.tsx'], { encoding: 'utf8', cwd: dir });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /^broken\.tsx:3 parse-error could not be parsed; source rules were not applied to this file$/m);
    },

    'source rules: deep nesting does not crash the checker: a 20,000-deep template and 5,000 nested parentheses each return findings or a parse-error'() {
      const tpl = `const t = ${'`${'.repeat(20000)}<b title="—" style={{ color: "#fff" }} />${'}`'.repeat(20000)};`;
      const parens = `export const A = () => <div style={${'('.repeat(5000)}{ color: "#fff" }${')'.repeat(5000)}} />;`;
      for (const [name, code, rule] of [['template', tpl, 'inline-style-literal'], ['template', tpl, 'em-dash'], ['parentheses', parens, 'inline-style-literal']]) {
        const found = checkText('k.tsx', code, [rule]);
        assert.ok(found.length > 0, `${name} ${rule}`);
        for (const v of found) assert.ok(v.rule === rule || v.rule === 'parse-error', `${name}: ${v.rule}`);
      }
    },

    '[no-em-dashes] em-dash reads the syntax tree: a string, template text, JSX text and a JSX attribute string are flagged; line, block and JSX comments are not; entities and escapes are'() {
      const dash = '—';
      const t = (code) => hits('k.tsx', code, 'em-dash').map((s) => s.split(':')[0]);
      assert.deepEqual(t(`const a = "x${dash}y";`), ['1 em-dash em dash (—)']);
      assert.deepEqual(t(`const a = \`x${dash}y\`;\nconst b = \`a \${x} b${dash}\${y} c\`;`), ['1 em-dash em dash (—)', '2 em-dash em dash (—)']);
      assert.deepEqual(t(`export const A = () => <p title="t${dash}">j${dash}k</p>;`), ['1 em-dash em dash (—)', '1 em-dash em dash (—)']);
      assert.deepEqual(t(`// ${dash}\n/* ${dash}\n${dash} */\nexport const A = () => <p>{/* ${dash} */}ok</p>;`), []);
      assert.deepEqual(t('export const A = () => <p>&mdash;&#8212;&#x2014;</p>;\nconst e = "\\u2014 \\u{2014}";'), ['1 em-dash em dash (&mdash;)', '1 em-dash em dash (&#8212;)', '1 em-dash em dash (&#x2014;)', '2 em-dash em dash (\\u2014)', '2 em-dash em dash (\\u{2014})']);
    },

    '[design-md-names] designMdGate: the real DESIGN.md passes'() {
      assert.deepEqual(designMdGate(fs.readFileSync(path.join(REPO, 'DESIGN.md'), 'utf8')), []);
    },

    '[design-md-names] designMdGate: a variable, token path or export DESIGN.md names that the code does not define fails, naming the line and the name'() {
// The names that pass are the first of each kind the code has today.
      const facts = designMdFacts(), first = (set, re) => [...set].find((name) => re.test(name));
      const ok = [first(facts.vars, /[a-z]$/), first(facts.paths, /\./), first(facts.exports, /^[A-Z]+_[A-Z_]+$/)];
      const text = [
        `ok ${ok.map((name) => `\`${name}\``).join(' and ')}`,
        'bad `--orrery-iris-no-such` here',
        'bad `color.no-such-role` here',
        'bad `NO_SUCH_CONSTANT` here',
        'prefix `--orrery-iris-*` and `motion.ts` and `<Iris.Shadow>` are not names',
      ].join('\n');
      const bad = designMdGate(text, { facts, file: 'D.md' });
      assert.deepEqual(bad, [
        'D.md:2: `--orrery-iris-no-such` is not defined in tokens/generated/css, src/styles.module.css or src/*.ts(x); rename it in DESIGN.md or add the token.',
        'D.md:3: token path `color.no-such-role` is not in the token source under tokens/base or tokens/brands; rename it in DESIGN.md or add the token.',
        'D.md:4: `NO_SUCH_CONSTANT` is not exported from src/; rename it in DESIGN.md or export it from the code that owns the value.',
      ]);
    },

    '[design-md-names] designMdGate: a literal color, px or ms number fails; the Values-not-yet-in-code list and an allow-literal line pass; a stale or reasonless marker fails'() {
      const lit = (t) => designMdGate(t, { file: 'D.md' });
      assert.match(lit('the page is #fafafa\n')[0], /^D\.md:1: literal color #fafafa; DESIGN\.md names tokens and holds no values\. Name the variable that owns it, or list it under "Values not yet in code"\.$/);
      assert.match(lit('a ring of rgba(0, 0, 0, .1)\n')[0], /^D\.md:1: literal color rgba\(\.\.\.\)/);
      assert.match(lit('a shadow of oklch(0.5 0.1 200)\n')[0], /literal color oklch\(\.\.\.\)/);
      assert.match(lit('it is 48px wide\n')[0], /^D\.md:1: literal 48px; .*add <!-- allow-literal: reason --> to the line\.$/);
      assert.match(lit('it lasts 150 ms\n')[0], /literal 150ms/);
      assert.match(lit('offset -4px here\n')[0], /^D\.md:1: literal -4px;/);
      assert.match(lit('delay (-35ms)\n')[0], /literal -35ms/);
      assert.deepEqual(lit('use `space-12`, `--space-4` and icon-16px names\n').filter((l) => /literal/.test(l)), []);
      assert.deepEqual(lit('# T\n\n## Values not yet in code\n\n- sun `#ffb37b` and 48px\n\n## Next\n\nplain\n'), []);
      assert.match(lit('# T\n\n## Values not yet in code\n\n- x\n\n## Next\n\nback to #fff\n')[0], /^D\.md:9: literal color #fff/);
      assert.deepEqual(lit('settles in about 640ms <!-- allow-literal: a described settle time, not a source value -->\n'), []);
      assert.match(lit('a color #fff <!-- allow-literal: a color is never excused here -->\n').join('\n'), /D\.md:1: allow-literal excuses nothing[\s\S]*literal color #fff/);
      assert.match(lit('no number here <!-- allow-literal: a stale marker -->\n')[0], /^D\.md:1: allow-literal excuses nothing: this line has no px or ms number \(stale marker\); remove it\.$/);
      assert.match(lit('about 5px <!-- allow-literal: -->\n')[0], /^D\.md:1: allow-literal needs a reason/);
    },

    '[design-md-names] designMdGate: a name that exists in a seeded repo passes and one removed from it fails, so the check reads the code and not a fixed list'() {
      const root = path.join(tmp, 'design-root');
      fs.mkdirSync(path.join(root, 'src'), { recursive: true });
      fs.mkdirSync(path.join(root, 'tokens/generated/css'), { recursive: true });
      fs.cpSync(path.join(TOKENS, 'base'), path.join(root, 'tokens/base'), { recursive: true });
      fs.cpSync(path.join(TOKENS, 'brands'), path.join(root, 'tokens/brands'), { recursive: true });
      fs.writeFileSync(path.join(root, 'src/styles.module.css'), '.a { color: var(--orrery-iris-only-here, red); }\n');
      fs.writeFileSync(path.join(root, 'src/motion.ts'), 'export const ONLY_HERE_SPRING = 1;\n');
      const text = '`--orrery-iris-only-here` `ONLY_HERE_SPRING`\n';
      assert.deepEqual(designMdGate(text, { root }), []);
      fs.writeFileSync(path.join(root, 'src/styles.module.css'), '.a { color: red; }\n');
      fs.writeFileSync(path.join(root, 'src/motion.ts'), 'export const RENAMED_SPRING = 1;\n');
      assert.equal(designMdGate(text, { root }).length, 2);
    },
  };
}
