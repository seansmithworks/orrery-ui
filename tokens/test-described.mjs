// Tests for the gates that read a brand's own words against its values (lib/described.mjs). Run by tokens/test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS } from './lib/source.mjs';
import { colorWords, describedGate, navStrengthGate, originGate } from './lib/described.mjs';

const srgb = (hex, alpha) => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hex, ...(alpha === undefined ? {} : { alpha }) });
const px = (value) => ({ value: { value, unit: 'px' } });
const mode = (over = {}, shape = {}) => ({
  id: 'light',
  tokens: {
    ...Object.fromEntries(Object.entries({ page: '#f3f5f4', 'layer-1': '#ffffff', text: '#0c1512', 'text-muted': '#51605a', accent: '#0a6b4d', selected: '#0a6b4d', positive: '#1c7a3a', 'scale-4': '#0a6b4d', ...over }).map(([k, v]) => [`color.${k}`, { value: srgb(v) }])),
    'border.line-width': px(shape.line ?? 1), 'radius.radius-panel': px(shape.panel ?? 12), 'radius.radius-control': px(shape.control ?? 8),
  },
});
const says = (text, ...modes) => describedGate(text, modes.length ? modes : [mode()], 'x');

export function describedTests() {
  return {
    'describedGate: a color the description names and the brand no longer has fails, also where a status role or the chart ramp still holds it'() {
      assert.deepEqual(says('cool mint-gray and bank green; medium radii'), []);
      const [line, ...rest] = says('cool mint-gray and bank green', mode({ accent: '#5b3df5', selected: '#5b3df5' }));
      assert.equal(rest.length, 0);
      assert.match(line, /^not as described: brand x says "green", and none of its own colors is \(color\.accent is #5b3df5 in light\); put the value back, or rewrite \$description/);
      assert.match(says('lilac-white and ink, violet accent')[0], /"lilac"/);
      assert.match(says('a white page with a violet accent')[0], /says "violet \.\.\. accent", and its color\.accent is #0a6b4d in light/);
      assert.match(says('signal yellow ground')[0], /says "yellow \.\.\. page"/);
      assert.deepEqual(says('signal yellow ground', mode({ page: '#ffe600' })), []);
      assert.deepEqual(says('violet accent', mode(), { ...mode({ accent: '#9d8bff' }), id: 'dark' }), [], 'one mode is enough');
    },
    'describedGate: a deeper or lighter shade, a color after not, a name in capitals and a mood are left alone'() {
      for (const accent of ['#074f39', '#0a6b4d', '#3ddc97', '#1f8a5f']) assert.deepEqual(says('bank green', mode({ accent, selected: accent })), [], accent);
      for (const text of ['no blue anywhere', 'never a red accent', 'green, not violet', 'Red Hat Display and Green Sans titles', 'soft, loud, calm and warm', '', 'the look of the harbour at night']) assert.deepEqual(says(text), [], text);
      assert.deepEqual(colorWords('petrol accent over a pale rose sheet'), [{ word: 'petrol', role: 'accent' }, { word: 'rose', role: 'page' }]);
    },
    'describedGate: corners and line weights the description promises'() {
      const riot = 'black 3px rules; nothing round, square radios and switches';
      assert.deepEqual(says(riot, mode({}, { line: 3, panel: 0, control: 0 })), []);
      assert.deepEqual(says(riot, mode({}, { line: 1, panel: 10, control: 6 })).map((l) => /says "([^"]+)"/.exec(l)[1]), ['3px rules', 'nothing round']);
      const near = (panel) => says('thin rules, near-square corners', mode({}, { panel, control: 2 })).length;
      assert.deepEqual([near(3), near(12)], [0, 1]);
      assert.equal(says('hairline borders', mode({}, { line: 3 })).length, 1);
      assert.equal(says('heavy black rules', mode({}, { line: 1 })).length, 1);
      assert.equal(says('large radii', mode({}, { panel: 20, control: 10 })).length, 0);
      assert.equal(says('large radii', mode({}, { panel: 4, control: 4 })).length, 1);
      assert.equal(says('tight radius', mode({}, { panel: 4, control: 3 })).length, 0);
    },
    'navStrengthGate: text color alone marks the current page only at 3:1 from the others; a fill, a line or a heavier label is enough'() {
      const nav = ({ fill = 0, line = 0, weight = 500, muted = '#5b5f66', alpha }) => navStrengthGate({ 'kit.nav-active-fill': { value: fill }, 'kit.nav-active-underline': px(line), 'kit.nav-active-weight': { value: weight }, 'kit.weight-label': { value: 500 }, 'color.text': { value: srgb('#111111') }, 'color.text-muted': { value: srgb(muted, alpha) }, 'color.page': { value: srgb('#ffffff') } }, 'brand x, mode light');
      assert.match(nav({})[0], /^current page barely marked: brand x, mode light .*only 2\.\d:1 from theirs/);
      for (const mark of [{ fill: 1 }, { line: 1 }, { weight: 600 }, { muted: '#8a8f98' }, { muted: '#111111', alpha: 0.4 }]) assert.deepEqual(nav(mark), [], JSON.stringify(mark));
    },
    'originGate: moves that carry nothing of the reference they name fail; one that does is enough, in other words too'() {
      const doc = (signature, ...whats) => ({ origin: { reference: 'railway-timetable', signature }, moves: whats.map((what, i) => ({ name: `Move ${i}`, what, see: 'On both screens.' })) });
      const time = 'a time column: bold hours, light minutes';
      assert.match(originGate(doc(time, 'Content sits in cards with the same corner radius.', 'The main button is filled with the accent color.', 'Headings are larger than the text.'), 'x')[0], /^signature without its origin: brand x: .*bold hours, light minutes/);
      assert.deepEqual(originGate(doc(time, 'Content sits in cards.', 'Every hour is set heavier than its minutes.'), 'x'), []);
      assert.deepEqual(originGate(doc('a gate column set apart in the accent', 'The gate stands in a column of its own.'), 'x'), []);
      assert.deepEqual(originGate(doc('a gate column set apart in the accent', 'A narrow column holds the code, in the accent.'), 'x'), []);
      const example = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/signature.example.json'), 'utf8'));
      assert.deepEqual(originGate(example, 'x'), []);
    },
    'tokens:check runs the gates on every brand folder: a brand whose accent no longer fits its description fails it'() {
      const script = fs.readFileSync(path.join(TOKENS, 'check.mjs'), 'utf8');
      for (const gate of ['describedGate(', 'navStrengthGate(', 'originGate(']) assert.ok(script.includes(`described.push(...${gate}`), gate);
      assert.match(script, /const bad = \[[^\]]*\.\.\.described/);
      const r = spawnSync(process.execPath, [path.join(TOKENS, 'check.mjs')], { cwd: REPO, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /every brand is as its files describe it/);
    },
  };
}
