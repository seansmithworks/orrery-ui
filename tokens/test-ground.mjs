// Tests for the colored ground (lib/ground.mjs, data-ground="accent"): the roles the build works out, what it says about a brand it cannot, and
// that kit/ground/ground.css turns exactly the roles the build writes. Run by tokens/test.mjs. Seeds are temp copies; the repo is not changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, TOKENS, loadBrand } from './lib/source.mjs';
import { deriveGround, groundGate, groundPairs, hexOf, kitMixes, measureGround, ratio } from './lib/ground.mjs';

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const srgb = (hex) => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hex });
const FOLDERS = fs.readdirSync(path.join(TOKENS, 'brands')).filter((b) => fs.existsSync(path.join(TOKENS, 'brands', b, 'brand.tokens.json')));
/** What a brand with this accent and on-accent gets, with brand launch's other roles. */
const ground = (accent, on) => {
  const tokens = { 'color.accent': { value: srgb(accent) }, 'color.on-accent': { value: srgb(on) } };
  for (const role of ['text-muted', 'field', 'field-border', 'line-strong', 'layer-1', 'layer-2', 'text', 'page', 'selected', 'on-selected']) tokens[`color.${role}`] = { value: srgb('#777777') };
  for (const [role, hex] of [['positive', '#0a6b2e'], ['negative', '#c4171f'], ['caution', '#935800']]) { tokens[`color.${role}`] = { value: srgb(hex) }; tokens[`color.on-${role}`] = { value: srgb('#ffffff') }; }
  return { tokens, made: deriveGround(tokens) };
};

export function groundTests({ tmp, run }) {
  let n = 0;
  const seeded = (change) => {
    const src = path.join(tmp, `ground-src-${++n}`), out = path.join(tmp, `ground-out-${n}`);
    for (const d of ['base', 'brands']) fs.cpSync(path.join(TOKENS, d), path.join(src, d), { recursive: true });
    change((rel, fn) => { const f = path.join(src, rel), doc = readJson(f); fn(doc); fs.writeFileSync(f, JSON.stringify(doc, null, 2)); });
    return { out, r: run('build.mjs', '--source', src, '--out', out) };
  };

  return {
    '[colored-ground] every brand folder has a ground in every mode, and each of its pairs passes at rest, under the pointer and pressed'() {
      const mixes = kitMixes();
      assert.ok(mixes.hover > 0 && mixes.press > mixes.hover);
      const { out, r } = seeded(() => {});
      assert.equal(r.status, 0, r.stderr);
      for (const name of FOLDERS) {
        const css = fs.readFileSync(path.join(out, `css/${name}.system.css`), 'utf8');
        // One set per mode: at :root, and for each further mode in its media query and under data-theme.
        const sets = css.match(/--ground-accent-page: #[0-9a-f]{6};/g) ?? [];
        assert.equal(sets.length, 1 + 2 * (loadBrand(name).modes.length - 1), name);
      }
      const report = fs.readFileSync(path.join(out, 'checks.md'), 'utf8').split('## Colored ground')[1];
      for (const p of groundPairs()) assert.ok(report.includes(`| ${p.role} | ${p.surface} | ${p.kind} | ${p.needs} | ${p.states.join(', ')} |`), `${p.role} on ${p.surface}`);
      assert.doesNotMatch(report, /FAILS/);
    },

    '[colored-ground] any readable accent works out: dark, bright, mid, gray, near white and near black all pass every pair'() {
      for (const [accent, on] of [['#5b3df5', '#ffffff'], ['#ffd400', '#111111'], ['#d92020', '#ffffff'], ['#767676', '#ffffff'], ['#737373', '#ffffff'], ['#f5f5f7', '#0b0b0c'], ['#1d1d1f', '#ffffff'], ['#0000ee', '#ffffff'], ['#33fff0', '#06070c'], ['#ffffff', '#000000'], ['#000000', '#ffffff']]) {
        const { tokens, made } = ground(accent, on);
        assert.deepEqual(groundGate(tokens, made, 'seed'), [], accent);
        const { page, field, accent: fill } = made.colors;
        assert.equal(hexOf(page), accent);
        assert.equal(hexOf(fill), on);
        assert.notEqual(hexOf(field), accent, `${accent}: a field shows on the block`);
      }
    },

    '[colored-ground] groundGate: an accent its label does not read on stops the build, naming the pair and the nearest accent and on-accent that pass'() {
      const { out, r } = seeded((edit) => edit('brands/launch/modes/light.tokens.json', (d) => {
        d.color.accent.$value = srgb('#8f7bff');
        d.$extensions['com.orrery'] = { ...d.$extensions['com.orrery'], optOut: [...(d.$extensions['com.orrery'].optOut ?? []), { check: 'contrast', reason: 'Seeded.' }] };
      }));
      assert.equal(r.status, 1);
      const line = r.stderr.split('\n').find((l) => l.startsWith('colored ground:'));
      const said = /^colored ground: brand launch, mode light: color\.on-accent \(#ffffff\) on color\.accent \(#8f7bff\) is (\d\.\d\d):1, needs 4\.5:1; the nearest that passes: color\.accent (#[0-9a-f]{6})/.exec(line);
      assert.ok(said, r.stderr);
      const at = (hex) => srgb(hex).components;
      assert.ok(Number(said[1]) < 4.5 && ratio(at('#ffffff'), at('#8f7bff')) < 4.5);
      assert.ok(ratio(at('#ffffff'), at(said[2])) >= 4.5);
      assert.equal(fs.existsSync(out), false);
    },

    '[colored-ground] a role that does not read once pressed fails, naming the role, the surface, the state and the nearest value that passes'() {
      const { tokens, made } = ground('#5b3df5', '#ffffff');
      made.colors['text-muted'] = srgb('#a99cf6').components;
      const lines = groundGate(tokens, made, 'brand seed, mode light');
      assert.ok(lines.some((l) => /^colored ground: brand seed, mode light: text-muted \(#a99cf6\) on page \(#5b3df5\), \w+, is \d\.\d\d:1, needs 4\.5:1; the nearest text-muted that passes is #[0-9a-f]{6}$/.test(l)), lines.join('\n'));
      // The state counts: a value that passes at rest and not under a finger is caught as pressed.
      const pressed = measureGround({ ...made, state: null, colors: { page: srgb('#5b3df5').components, text: srgb('#ffffff').components } }).find((x) => x.role === 'text' && x.surface === 'page');
      assert.equal(pressed.state, 'press');
    },

    '[colored-ground] groundGate: a status or a quiet word that reads on the block and not on a chosen row, or on one under the pointer, stops, naming the state'() {
      const { tokens, made } = ground('#0a6b4d', '#ffffff');
      assert.deepEqual(groundGate(tokens, made, 'seed'), []);
      for (const [states, state] of [[['chosen'], 'chosen'], [['table-hover'], 'table-hover'], [['row-hover', 'row-press'], 'row-press']]) {
        // Tinted with the ink, a row takes contrast from its words. The least gray that reads on the block alone does not on the row.
        const seeded = { ...made, state: null, colors: { ...made.colors } };
        const pairs = groundPairs().filter((p) => p.role === 'negative' && p.surface === 'page' && p.states.includes('chosen')).map((p) => ({ ...p, states }));
        assert.equal(pairs.length, 1);
        let v = 255;
        while (ratio([v - 1, v - 1, v - 1].map((x) => x / 255), made.colors.page) >= 4.5) v--;
        seeded.colors.negative = [v, v, v].map((x) => x / 255);
        const lines = groundGate(tokens, seeded, 'seed', { pairs });
        assert.equal(lines.length, 1, state);
        assert.match(lines[0], new RegExp(`^colored ground: seed: negative \\(#[0-9a-f]{6}\\) on page \\(#0a6b4d\\), ${state}, is [34]\\.\\d\\d:1, needs 4\\.5:1; the nearest negative that passes is #[0-9a-f]{6}$`));
      }
      for (const role of ['positive', 'negative', 'caution', 'text-muted']) for (const surface of ['page', 'layer-1']) assert.ok(['row-hover', 'row-press', 'table-hover', 'chosen'].every((s) => groundPairs().some((p) => p.role === role && p.surface === surface && p.states.includes(s))), `${role} on ${surface}`);
    },

    '[colored-ground] a brand whose lines are strong on its page keeps them strong on the block, and one whose lines are faint keeps them faint'() {
      const { tokens } = ground('#0000ee', '#ffffff');
      Object.assign(tokens, { 'color.page': { value: srgb('#ffffff') }, 'color.text': { value: srgb('#000000') } });
      const EDGES = ['line', 'line-strong', 'line-dashed', 'field-border'];
      const edges = (hexes) => {
        const { colors } = deriveGround({ ...tokens, ...Object.fromEntries(EDGES.map((role, i) => [`color.${role}`, { value: srgb(hexes[i] ?? hexes[0]) }])) });
        return Object.fromEntries(EDGES.map((role) => [role, ratio(colors[role], colors.page)]));
      };
      const ink = ratio([1, 1, 1], srgb('#0000ee').components);
      for (const [role, is] of Object.entries(edges(['#000000']))) assert.equal(is, ink, `${role} in the text color is the ink here`);
      for (const is of Object.values(edges(['#767676']))) assert.ok(is >= 3 && is < ink);
      assert.ok(edges(['#dddddd']).line < 1.6);
      // Each edge from its own value: a strong line leaves the others as they are, and as the edge of a control that is off it is no heavier.
      const mixed = edges(['#000000', '#767676', '#767676', '#767676']);
      assert.ok(mixed['line-strong'] < ink && mixed['field-border'] < ink);
      assert.equal(mixed.line, Math.min(mixed['line-strong'], mixed['field-border']));
    },

    '[colored-ground] an accent that is see-through or not srgb is refused, a brand with no accent has no ground, and a brand can opt out with a reason'() {
      const { tokens } = ground('#5b3df5', '#ffffff');
      const clear = { ...tokens, 'color.accent': { value: { ...srgb('#5b3df5'), alpha: 0.5 } } };
      assert.equal(deriveGround(clear), null);
      assert.match(groundGate(clear, null, 'seed')[0], /must be opaque srgb colors/);
      const none = { ...tokens };
      delete none['color.accent'];
      assert.deepEqual(groundGate(none, deriveGround(none), 'seed'), []);
      const { r } = seeded((edit) => edit('brands/launch/modes/light.tokens.json', (d) => {
        d.color.accent.$value = srgb('#8f7bff');
        d.$extensions['com.orrery'] = { ...d.$extensions['com.orrery'], optOut: [{ check: 'contrast', reason: 'Seeded.' }, { check: 'colored-ground', reason: 'Seeded.' }] };
      }));
      assert.doesNotMatch(r.stderr, /colored ground/);
    },

    '[colored-ground] kit/ground/ground.css turns exactly the roles the build writes, and gives each one back to what floats'() {
      const css = fs.readFileSync(path.join(REPO, 'kit/ground/ground.css'), 'utf8');
      const reads = (kind) => [...new Set([...css.matchAll(new RegExp(`var\\(--ground-${kind}-([\\w-]+)[,)]`, 'g'))].map((m) => m[1]))].sort();
      const built = fs.readFileSync(path.join(TOKENS, 'generated/css/launch.system.css'), 'utf8');
      const writes = (kind) => [...new Set([...built.matchAll(new RegExp(`--ground-${kind}-([\\w-]+):`, 'g'))].map((m) => m[1]))].sort();
      assert.deepEqual(reads('accent'), writes('accent'));
      assert.deepEqual(reads('page'), writes('page'));
      assert.deepEqual(reads('accent').filter((r) => !['state', 'tint', 'edge', 'link', 'ring'].includes(r)), reads('page'));
      const roles = Object.keys(readJson(path.join(TOKENS, 'base/roles.tokens.json')).color).filter((k) => !k.startsWith('$'));
      for (const role of roles) assert.ok(reads('accent').includes(role), `color.${role} is not turned on a colored ground`);
    },
  };
}
