// Tests for the gates that read a brand's own words against its values (lib/described.mjs). Run by tokens/test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS } from './lib/source.mjs';
import { colorWords, brandsGate, describedGate, navStrengthGate, originGate } from './lib/described.mjs';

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
      assert.deepEqual(says('violet accent', mode({ accent: '#5b3df5' }), { ...mode({ accent: '#9d8bff' }), id: 'dark' }), []);
      assert.equal(says('violet accent', mode({ accent: '#b91c1c' }), { ...mode({ accent: '#9d8bff' }), id: 'dark' }).length, 1, 'a refresh of one mode');
      assert.deepEqual(says('signal yellow ground', mode({ page: '#ffe600' }), { ...mode({ page: '#101010' }), id: 'dark' }), [], 'one mode is enough for the page');
    },
    'describedGate: a deeper or lighter shade, a color after not, a name in capitals and a mood are left alone'() {
      for (const accent of ['#074f39', '#0a6b4d', '#3ddc97', '#1f8a5f']) assert.deepEqual(says('bank green', mode({ accent, selected: accent })), [], accent);
      for (const text of ['no blue anywhere', 'never a red accent', 'green, not violet', 'Red Hat Display and Green Sans titles', 'soft, loud, calm and warm', '', 'the look of the harbour at night']) assert.deepEqual(says(text), [], text);
      assert.deepEqual(colorWords('petrol accent over a pale rose sheet'), [{ word: 'petrol', role: 'accent', faint: false }, { word: 'rose', role: 'page', faint: true }]);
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
    'describedGate: true descriptions in ordinary words pass'() {
      for (const [text, over, shape] of [
        ['no sharp corners anywhere', {}, { panel: 16, control: 16 }],
        ['no heavy borders', {}, { line: 1 }],
        ['avoid blue; neither red nor orange', {}],
        ['a pale blue ground', { page: '#f0f6ff' }],
        ['a sage green ground', { page: '#e8ede4' }],
        ['a dark navy ground with coral buttons', { page: '#0a0f1f', accent: '#ff7a59' }],
        ['blue ink on paper', { page: '#fbfaf7', accent: '#0b5fff' }],
        ['blue on paper white', { page: '#fbfaf7', accent: '#0b5fff' }],
        ['green means paid, red means late', { accent: '#5b3df5', selected: '#5b3df5' }],
        ['square corners on cards, pill buttons', {}, { panel: 0, control: 999 }],
        ['square cards, round avatars', {}, { panel: 0, control: 6 }],
        ['2px accent lines under headings, 1px rules', {}, { line: 1 }],
        ['soft corners, thin rules', {}, { panel: 12, control: 8, line: 1 }],
        ['no gradients, shadows or rounded corners', {}, { panel: 0, control: 0 }],
        ['never red, orange or pink', {}],
        ['green, amber and red for status only; black accent', { accent: '#111111', selected: '#111111' }],
        ['charts run from teal to orange; black accent', { accent: '#111111', selected: '#111111' }],
        ['cool blue-gray neutrals, black accent', { 'text-muted': '#6b7280', accent: '#111111', selected: '#111111' }],
        ['a deep green accent rather than the usual blue', {}],
        ['blue links, black buttons', {}],
        ['Overdue is red, paid is green. Bank green accent', {}],
        ['the logo is orange; everything else is grayscale', {}],
        ['a 2px border on the selected card', {}],
        ['icons use 2px lines', {}],
        ['thick rules above section titles', {}],
        ['square corners on images; 12px corners', {}],
        ['white page, black buttons, orange on hover', {}],
        ['hairline borders, 2px focus border', {}],
        ['monochrome; status colors: green, amber, violet', { accent: '#111111', selected: '#111111' }],
        ['monochrome, white page; the only hue is in status roles (red, amber, violet)', { accent: '#111111', selected: '#111111' }],
        ['1px rules; charts (teal to orange) carry the color', {}],
        ['monochrome; semantic colors: green, amber, violet', { accent: '#111111', selected: '#111111' }],
        ['yellow accent, near-square corners', { accent: '#ffb81c', selected: '#ffb81c' }, { panel: 4 }],
        ['sage accent, sharp corners', { accent: '#b2ac88', selected: '#b2ac88' }, { panel: 2 }],
        ['large corners', {}, { panel: 10 }],
        ['neutral gray with blue accent; positive violet, negative red, caution amber', { accent: '#2563eb' }],
        ['cool gray page, green accent. Alerts: red, amber, violet', {}],
        ['green accent, red and amber alerts', {}],
        ['purple accent', { accent: '#6161ff' }],
        ['amber accent', { accent: '#b45309' }],
        ['green accent; data in teal and orange', {}],
        ['green accent, severity colors in amber and blue', {}],
        ['blue accent in light mode, amber accent in dark mode', {}],
        ['green accent; data: teal and orange', {}],
        ['yellow accent', { accent: '#a16207' }],
        ['podcast studio; green accent, waveforms in pink', {}],
        ['invoice tool, paid in green, late in red, violet accent', { accent: '#7c3aed', selected: '#7c3aed' }],
        ['positive and warm, green accent, answer bars in violet', {}],
        ['status chips: rounded corners, amber accent', {}, { panel: 0, control: 0 }],
        ['graphite with a green accent; clip colors rotate through teal, violet and yellow; tight radius', {}, { panel: 4, control: 4 }],
        ['green accent; priorities go red, orange, yellow; dense', {}],
        ['navy and white', { text: '#0f172a' }],
        ['midnight blue and white, serif headlines', { text: '#0b1220' }],
        ['brown and cream, serif titles', { text: '#3e2723', page: '#fffaf0' }],
        ['ice blue and charcoal', { page: '#f0f9ff' }],
        ['pastel yellow, black type', { page: '#fffbeb' }],
        ['powder blue, warm gray', { accent: '#b0e0e6', selected: '#b0e0e6' }],
        ['2px button borders, hairline dividers', {}],
        ['soft peach page', { page: '#ffe5b4' }],
        ['olive accent', { accent: '#6b705c', selected: '#6b705c' }],
        ['a rose gold accent', { accent: '#b76e79', selected: '#b76e79' }],
        ['indigo accent', { accent: '#4b0082', selected: '#4b0082' }],
        ['thick rules under headings, hairline borders elsewhere', {}],
      ]) assert.deepEqual(says(text, mode(over, shape)), [], text);
      for (const [text, over, shape] of [['square cards', {}, { panel: 12 }], ['rounded corners', {}, { panel: 0, control: 0 }], ['rounded cards', {}, { panel: 0, control: 8 }], ['12px corners', {}, { panel: 0, control: 0 }], ['Violet accent on a white page', {}], ['a coral accent', { accent: '#0b5fff' }], ['Brand atlas (B2B analytics): dense data tables, violet accent', {}], ['friendly and positive, violet accent', {}], ['violet accents', {}], ['Brand atlas: maps and charts (B2B), violet accent', {}], ['Beacon (status pages): violet accent', {}], ['dark-mode dev tool with a lime accent, tight radius', { accent: '#7c3aed', selected: '#7c3aed' }], ['violet accent in light and dark mode', {}], ['black 3px rules, link blue', {}, { line: 1 }], ['link green, square corners', {}], ['signal yellow ground, black 3px rules, link blue', {}, { line: 3 }], ['violet accent, friendly and positive', {}], ['Brand pulse (for clinics): violet accent', {}], ['Brand atlas is a map tool: violet accent', {}], ['Brand atlas (charts and maps): violet accent', {}], ['Brand atlas (dev tool, dark only): square corners', {}], ['a 2px border', {}, { line: 1 }], ['a dark navy ground', { page: '#1a0f0a' }]]) assert.equal(says(text, mode(over, shape)).length, 1, text);
    },
    'navStrengthGate: text color alone marks the current page only at 3:1 from the others; a fill, a line or a heavier label is enough'() {
      const nav = ({ fill = 0, line = 0, weight = 500, muted = '#5b5f66', alpha }) => navStrengthGate({ 'kit.nav-active-fill': { value: fill }, 'kit.nav-active-underline': px(line), 'kit.nav-active-weight': { value: weight }, 'kit.weight-label': { value: 500 }, 'color.text': { value: srgb('#111111') }, 'color.text-muted': { value: srgb(muted, alpha) }, 'color.page': { value: srgb('#ffffff') } }, 'brand x, mode light');
      assert.match(nav({})[0], /^current page barely marked: brand x, mode light .*only 2\.\d:1 from theirs/);
      for (const mark of [{ fill: 1 }, { line: 1 }, { weight: 600 }, { muted: '#8a8f98' }, { muted: '#111111', alpha: 0.4 }]) assert.deepEqual(nav(mark), [], JSON.stringify(mark));
    },
    'originGate: moves that carry nothing of the reference they name fail; one that does is enough, in other words too'() {
      const doc = (signature, ...whats) => ({ origin: { reference: 'railway-timetable', signature }, moves: whats.map((what) => ({ name: 'Layout', what, see: 'On both screens.' })) });
      const time = 'a time column: bold hours, light minutes';
      assert.match(originGate(doc(time, 'Content sits in cards with the same corner radius.', 'The main button is filled with the accent color.', 'Headings are larger than the text.'), 'x')[0], /^signature without its origin: brand x: .*bold hours, light minutes/);
      assert.deepEqual(originGate(doc(time, 'Content sits in cards.', 'Every hour is set heavier than its minutes.'), 'x'), []);
      assert.deepEqual(originGate(doc('a gate column set apart in the accent', 'The gate stands in a column of its own.'), 'x'), []);
      assert.deepEqual(originGate(doc('a gate column set apart in the accent', 'A narrow column holds the code, in the accent.'), 'x'), []);
      assert.deepEqual(originGate(doc(time, 'The 14 is heavy and the 05 is thin.', 'Section headings are large.'), 'x'), [], 'in words of its own');
      assert.deepEqual(originGate(doc('a spine you read sideways', 'Headings turn ninety degrees along the left.'), 'x'), [], 'in words of its own');
      const example = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/signature.example.json'), 'utf8'));
      assert.deepEqual(originGate(example, 'x'), []);
    },
    async 'brandsGate: every brand goes through all three gates; no brands, no description or a file that does not load fails'() {
      const nav = (fill) => { const m = mode(); Object.assign(m.tokens, { 'kit.nav-active-fill': { value: fill }, 'kit.nav-active-underline': px(0), 'kit.nav-active-weight': { value: 500 }, 'kit.weight-label': { value: 500 } }); return m; };
      const brands = {
        good: { description: 'bank green; medium radii', modes: [nav(1)], signature: null },
        repainted: { description: 'violet accent', modes: [nav(1)], signature: null },
        unmarked: { description: 'bank green', modes: [nav(0)], signature: null },
        hollow: { description: 'bank green', modes: [nav(1)], signature: { origin: { reference: 'railway-timetable', signature: 'bold hours' }, moves: [{ name: 'Cards', what: 'Content sits in cards.', see: 'Cards.' }] } },
        silent: { modes: [nav(1)], signature: null },
        modeless: { description: 'bank green', modes: [], signature: null },
        renamed: { description: '9px rules, square corners', modes: [(({ id, tokens: { 'border.line-width': _, 'radius.radius-panel': __, ...tokens } }) => ({ id, tokens }))(nav(1))], signature: null },
      };
      const run = (...names) => brandsGate(names, async (n) => brands[n]);
      assert.deepEqual(await run('good'), []);
      for (const [name, why] of [['repainted', /not as described/], ['unmarked', /current page barely marked/], ['hollow', /signature without its origin/], ['silent', /no description: brand silent/], ['renamed', /description not checked: brand renamed has no border.line-width, radius.radius-panel/], ['absent', /^check failed: brand absent/]]) {
        const bad = await run('good', name);
        assert.equal(bad.length, 1, `${name}: ${bad}`);
        assert.match(bad[0], why);
      }
      assert.match((await run('modeless'))[0], /has no modes/);
      assert.match((await run())[0], /no brand folder/);
    },
    'tokens:check runs the gates on every brand folder and fails on what they find'() {
      const script = fs.readFileSync(path.join(TOKENS, 'check.mjs'), 'utf8');
      assert.match(script, /const described = await brandsGate\(brands,/);
      assert.match(script, /const bad = \[[^\]]*\.\.\.described/);
      const r = spawnSync(process.execPath, [path.join(TOKENS, 'check.mjs')], { cwd: REPO, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /every brand is as its files describe it/);
    },
  };
}
