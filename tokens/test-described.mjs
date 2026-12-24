// Tests for the gates that read a brand's own words against its values (lib/described.mjs). Run by tokens/test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS, loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { notesGate } from './lib/notes.mjs';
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
    'originGate: stock controls, app fashions and things of another trade fail, whatever the moves are called and whatever the product'() {
      const moves = (...m) => m.map(([name, what, see = 'On both screens.']) => ({ name, what, see }));
      const gate = (reference, signature, list, description) => originGate({ origin: { reference, signature }, moves: moves(...list) }, 'x', description);
      for (const [reference, signature, list] of [
        ['nautical-chart', 'a sounding grid: small numbers placed where they were measured', [['Soft gradient', 'The header fades from the accent into the page color.'], ['Glass panels', 'Side panels are translucent with a blurred background.']]],
        ['blueprint', 'a revision cloud around what changed', [['Knitted ground', 'The background is a knitted pattern in two colors.'], ['Yarn progress', 'A ball of yarn unrolls as the job moves on.']]],
        // Written for another reference of the list.
        ['tide-table', 'a moon phase glyph column', [['Notes', 'Notes appear in speech balloons with a tail.'], ['Pages', 'The page is cut into comic panels with a gutter between.']]],
      ]) {
        const [line, ...rest] = gate(reference, signature, list);
        assert.equal(rest.length, 0);
        assert.match(line ?? 'silent', /^signature without its origin: brand x: .* draw none of it and (?:come from|are what any product has)/, reference);
      }
      assert.match(gate('seed-packet', 'a planting-calendar strip of months', [['Reels', 'Progress is two tape reels, one shrinking as the other fills.'], ['Sides', 'Ingredients are on side A and the method on side B.'], ['Inlay', 'Titles sit on five ruled lines like the inlay of a cassette case.']])[0], /come from a cassette or a record/, 'two moves of one other thing');
    },
    'originGate: moves drawn from the origin pass in words of their own, beside stock controls and on them'() {
      const gate = (reference, ...list) => originGate({ origin: { reference, signature: 'its own' }, moves: list.map(([what, see = 'On both screens.']) => ({ name: 'Layout', what, see })) }, 'x');
      for (const list of [
        ['ticket-stub', ['Buttons have a small bite out of their left and right sides.'], ['Cards have one notch in the middle of each side.']],
        ['ticket-stub', ['Each card is in two parts with a broken line between them.'], ['After use only the smaller part of the card is left.']],
        ['card-catalogue', ['The title of each list is the first and last name in it.'], ['Each card has a small round hole in the middle of its lower edge.']],
        ['contact-sheet', ['A round glass shows part of a photo larger.'], ['At night the whole page turns red on black.']],
        ['departure-board', ['The state is one plain word at the end of the line and has no box around it.'], ['The list is white on black and only what is next is yellow.']],
        ['race-bib', ['Cards have four small holes and hang a little crooked.'], ['The rider\u2019s digits fill the header.']],
        ['banknote', ['The header is a net of fine curves that cross.'], ['The balance is in each corner of the card, large in one and small in three.']],
        ['shop-receipt', ['The panel with the price ends in a jagged edge.'], ['A search box sits above the trips.']],
        ['tide-table', ['A disc shows how bright the night will be.'], ['Headings are large and bold.']],
        ['message-pad', ['Six little boxes say why they called.'], ['A toast says it is saved.']],
        ['pharmacy-label', ['A round sticker sits at an angle over the corner of the box.'], ['The main button is filled.']],
        ['auction-catalogue', ['A number sits to the left of each item, larger than its name.'], ['Cards have rounded corners.']],
        ['seed-packet', ['A row of twelve letters shows when it is gathered.', 'J J A in full color.'], ['Photos sit in a grid of equal squares.']],
      ]) assert.deepEqual(gate(...list), [], list.join(' | '));
    },
    'originGate: honest signatures for every reference pass, in plain words and for a product that is itself of a trade; ones that draw nothing of it fail'() {
      const { pass, fail } = JSON.parse(fs.readFileSync(path.join(TOKENS, 'test-signatures.json'), 'utf8')), { references } = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/references.json'), 'utf8'));
      const gate = (line, [reference, i, , ...moves]) => originGate({ origin: { reference, signature: references.find((r) => r.id === reference).signature[i] }, moves: moves.map(([name, what, see]) => ({ name, what, see })) }, 'x', line);
      for (const c of pass) for (const line of [`Brand x (${c[2]}): white page`, `Brand x: ${c[2]}, white page`]) assert.deepEqual(gate(line, c), [], `${c[0]}, ${line}`);
      for (const c of fail) assert.equal(gate(`Brand x (${c[2]}): white page`, c).length, 1, `${c[0]}, ${c[2]}`);
      // The same things on a product they are foreign to; and a switch is no switchboard.
      const [name, see] = ['Layout', 'On both screens.'], on = (reference, product, ...whats) => gate(`Brand x (${product}): white page`, [reference, 0, product, ...whats.map((what) => [name, what, see])]);
      assert.match(on('contact-sheet', 'invoices', 'Totals are embroidered.', 'Every card is a patch of a quilt.')[0], /come from needlework/);
      assert.match(on('switchboard', 'invoices', 'A rocket stands by each total.', 'Planets mark the months.')[0], /come from space travel/);
      assert.equal(on('switchboard', 'invoices', 'A switch in the header sets the theme.', 'Authors have round avatars.').length, 1);
      assert.deepEqual(on('contact-sheet', 'invoices', 'Photos of equal size are in rows.', 'The picked photo has a red circle on it.'), [], 'ordinary words alone are no evidence');
    },
    'originGate: the way out it prints works for every signature of the list; an Origin line that names another thing, or only cards and buttons, is none'() {
      const { references } = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/references.json'), 'utf8'));
      const gate = (r, signature, whats, line = '') => originGate({ origin: { reference: r.id, signature }, moves: whats.map((what) => ({ name: 'Layout', what, see: 'On both screens.' })) }, 'x', `Brand x (invoices): white page. ${line}`);
      const stock = ['Content sits in cards.', 'The main button is filled.'], tapes = ['Progress is two tape reels.', 'Titles sit on the inlay card of a cassette.'];
      for (const r of references) for (const signature of r.signature) for (const whats of [stock, tapes]) {
        const [line] = gate(r, signature, whats);
        if (!line && whats === tapes) continue; // "tape" is the notebook's and the herbarium's own word
        const as = /\("\.\.\., (as on [^"]+)"\)$/.exec(line)?.[1];
        assert.ok(as, `${r.id}: ${line}`);
        assert.deepEqual(gate(r, signature, [`${whats[0].slice(0, -1)}, ${as}.`, whats[1]]), [], as);
        assert.equal(gate(r, signature, whats, 'Origin: a cassette with its inlay card, rounded cards and a filled button.').length, 1, r.id);
      }
      const packet = references.find((r) => r.id === 'seed-packet'), rack = ['Content sits in cards on a wire rack.', 'The main button is filled.'];
      assert.equal(gate(packet, packet.signature[0], stock, 'Origin: the seed packets on a wire rack.').length, 1);
      assert.deepEqual(gate(packet, packet.signature[0], rack, 'Origin: the seed packets on a wire rack.'), []);
    },
    async 'notesGate: a value that breaks the note its token carries fails, also in a brand that overrides it'() {
      const shadow = (hex, alpha, y, blur) => [{ color: srgb(hex, alpha), offsetX: { value: 0, unit: 'px' }, offsetY: { value: y, unit: 'px' }, blur: { value: blur, unit: 'px' }, spread: { value: 0, unit: 'px' } }];
      const notes = async (brand, edit, own = {}) => {
        const load = async (name, change) => { const { modes } = loadBrand(name); for (const m of modes) { change?.(m.doc, m.id); m.tokens = await resolve(name, m); } return modes; };
        const read = (f) => JSON.parse(fs.readFileSync(path.join(TOKENS, 'brands', brand, f), 'utf8')).$description;
        return notesGate({ description: read('brand.tokens.json'), elevation: read('elevation.tokens.json'), modes: await load(brand, edit), signature: null, ...own }, brand, load);
      };
      for (const brand of ['orrery', 'solar', 'console', 'launch', 'ledger', 'riot']) assert.deepEqual(await notes(brand), [], brand);
      const at = (mode, group, values) => (doc, id) => { if (!mode || id === mode) for (const [k, v] of Object.entries(values)) doc[group][k].$value = v; };
      const told = (note, group, values) => (doc) => { for (const [k, v] of Object.entries(values)) Object.assign(doc[group][k], { $value: v, $description: note }); };
      const lift = (mode, value) => at(mode, 'shadow', { 'shadow-lift': value }), color = (mode, values) => at(mode, 'color', Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? srgb(v) : v])));
      const label = (key, over) => (doc) => { Object.assign(doc.type.sans[key].$value = { ...doc.type.sans[key].$value }, over); };
      for (const [brand, edit, why, own] of [
        ['launch', lift('dark', shadow('#9d8bff', 0.3, 0, 40)), /mode dark: the note on shadow\.shadow-lift says "One faint shadow per page, never in dark"|"Dark theme: none \(no glows\)"/],
        ['solar', lift('dark', shadow('#ffffff', 0.12, 0, 24)), /shadow\.shadow-lift/],
        ['console', lift('dark', shadow('#000000', 0.6, 12, 24)), /shadow\.shadow-lift/],
        ['orrery', lift('light', shadow('#000000', 0.25, 16, 48)), /fill plus hairline, never shadow/],
        ['ledger', (doc) => { doc.elevation['level-1'].$extensions['com.orrery'].draw = 'fill'; }, /its level-1 is drawn as a fill alone/],
        ['ledger', at(null, 'border', { 'line-width': { value: 0, unit: 'px' } }), /the line of its level-1 is 0px wide/],
        ['orrery', color('light', { selected: '#0b5fff' }), /the note on color\.selected says "Equals `text` in brand orrery"/],
        ['orrery', color('light', { floating: '#f1f1f4' }), /color\.floating/],
        ['console', color('dark', { 'scale-2': '#a9b1bf', 'scale-4': '#2f3540' }), /light to dark ink weight.*a step back/],
        ['ledger', color('dark', { 'scale-1': '#e6ebe9', 'scale-2': '#b9e8d3', 'scale-3': '#3ddc97', 'scale-4': '#0a6b4d', 'scale-5': '#0e1a16' }), /from the ink to the page/],
        ['console', label('label', { letterSpacing: { value: 0.1, unit: 'em' } }), /never uppercase or tracked/],
        ['launch', label('data', { fontFamily: '{font.mono}' }), /The brand's sans.*it is set in JetBrains Mono/],
        ['ledger', at(null, 'kit', { 'icon-linecap': 'bevel' }), /round, square or butt.*"bevel"/],
        ['ledger', (doc) => { doc.type.size.display.$value = '{type.size.28}'; }, /The hero step.*28px/],
        ['ledger', at(null, 'grid', { 'grid-margin-desktop': { value: 40, unit: 'px' } }), /grid-margin-desktop.*less than the 56px/],
        ['solar', color('dark', { 'layer-2': '#0f3a4a' }), /not as described: brand solar says its layer-2 takes brand orrery's dark value/],
        ['launch', (doc) => { label('data', { fontFamily: '{font.mono}' })(doc); doc.font.mono.$value = ['Courier Prime']; }, /it is set in Courier Prime/, { description: 'Brand launch (marketing site): Plus Jakarta Sans with Courier Prime titles' }],
        ['launch', label('label', { letterSpacing: { value: 0.06, unit: 'em' } }), /never uppercase or tracked/, { description: 'Brand launch (marketing site): no uppercase labels; violet accent' }],
        ['launch', null, /while signature\.json calls the surface ruled/, { signature: { composition: { surface: 'ruled' } } }],
      ]) {
        const bad = await notes(brand, edit, own);
        assert.equal(bad.length, 1, `${why}: ${bad}`);
        assert.match(bad[0], why);
      }
      const noted = (doc, id) => { doc.shadow['shadow-lift'].$description = 'Under dialogs, deeper in dark.'; lift('dark', shadow('#000000', 0.6, 12, 24))(doc, id); };
      for (const [name, brand, edit, own] of [
        ['a brand that names its glow', 'launch', lift('dark', shadow('#9d8bff', 0.4, 0, 40)), { description: 'Brand launch (club nights): near-black page, violet accent with a neon glow' }],
        ['a note of its own', 'console', noted],
        ['a lift nobody sees', 'ledger', lift('dark', shadow('#000000', 0.05, 1, 2))],
        ['a line drawn as a shadow', 'console', lift('dark', shadow('#ffffff', 0.1, 1, 0))],
        ['a stronger light shadow, where the note bans none', 'ledger', lift('light', shadow('#000000', 0.18, 6, 20))],
        ['another drawing, said', 'ledger', (doc) => { doc.elevation['level-2'].$extensions['com.orrery'].draw = 'fill'; }, { elevation: 'Brand ledger draws elevation as fill plus hairline on panels; insets are a fill alone.' }],
        ['no lines, said', 'launch', at(null, 'border', { 'line-width': { value: 0, unit: 'px' } }), { description: 'Brand launch (portfolio site): lilac-white page; no lines anywhere' }],
        ['a selected fill of its own', 'console', color('light', { selected: '#0c0e12' })],
        ['a twin that moved along', 'orrery', color('light', { page: '#fdfdfd', field: '#fdfdfd', floating: '#fdfdfd', 'on-selected': '#fdfdfd' })],
        ['a ramp in another hue', 'launch', color('light', { 'scale-1': '#ffe9f1', 'scale-2': '#ffbfd6', 'scale-3': '#f0659a' })],
        ['a label a hair wider', 'console', label('label', { letterSpacing: { value: 0.02, unit: 'em' } })],
        ['mono data, said', 'console', label('data', { fontFamily: '{font.mono}' }), { description: 'Brand console (dev tool): cool graphite; Plex Mono for data and labels' }],
        ...['Courier Prime figures', 'Anonymous Pro figures and labels', 'Cousine for every number', 'Azeret Mono prices', 'Spline Sans Mono for times and fares'].map((said) => [`${said}, said`, 'ledger', (doc) => { label('data', { fontFamily: '{font.mono}' })(doc); doc.font.mono.$value = [/^(?:[A-Z]\w+ ?)+/.exec(said)[0].trim()]; }, { description: `Brand ledger (harbor fees): Manrope with ${said}` }]),
        ...['uppercase labels', 'labels in capitals with wide tracking', 'wide-tracked labels', 'labels spaced wide', 'loosely set labels'].map((said) => [`${said}, said`, 'ledger', label('label', { letterSpacing: { value: 0.06, unit: 'em' } }), { description: `Brand ledger (harbor fees): green accent; ${said}` }]),
        ['a dark shadow, said on the group', 'launch', (doc, id) => { doc.shadow.$description = 'Shadows show in dark too: the panels float over an indigo page.'; lift('dark', shadow('#000000', 0.5, 8, 24))(doc, id); }],
        ['mono data, said on the group', 'launch', (doc) => { doc.type.sans.$description = 'Data is set in the mono.'; label('data', { fontFamily: '{font.mono}' })(doc); }],
        ['a level drawn as a fill, said in brackets', 'ledger', (doc) => { doc.elevation['level-2'].$extensions['com.orrery'].draw = 'fill'; }, { elevation: 'Brand ledger draws elevation as fill plus hairline (level-2 is fill only).' }],
        ['a larger hero', 'launch', (doc) => { doc.type.size.display.$value = { value: 112, unit: 'px' }; }],
        ['margins that stop growing', 'riot', at(null, 'grid', { 'grid-margin-wide': { value: 80, unit: 'px' } })],
        ['a retune of a borrowed color', 'solar', color('dark', { 'layer-2': '#20242c', 'line-dashed': '#7d8290' })],
        // The way out it prints: a note on the token it names, whatever the note says and in whichever file it stands.
        ['a wide margin, noted', 'console', told('Tighter again: at this width a third pane opens.', 'grid', { 'grid-margin-wide': { value: 48, unit: 'px' } })],
        ['a roomy gutter, noted', 'ledger', told('Same as tight: ledger has one density.', 'grid', { 'grid-gutter-roomy': { value: 16, unit: 'px' } })],
        ['a linecap, noted in words of its own', 'console', told('How strokes end here: flat or cut.', 'kit', { 'icon-linecap': 'butt' })],
        ['layers without a step, noted', 'launch', told('Layers show by the cards, so the panes keep the page color.', 'kit', { 'layout-step': 0 }), { signature: { composition: { surface: 'layered' } } }],
        ['a ruled look without the rule, noted', 'console', told('Rules are drawn inside panes only.', 'kit', { 'layout-rule': { value: 0, unit: 'px' } }), { signature: { composition: { surface: 'ruled' } } }],
        ['a small hero, noted', 'ledger', (doc) => { doc.type.size.display.$value = '{type.size.28}'; doc.type.size.display.$description = 'The hero step, kept small: ledger has no hero.'; }],
        ['a ramp from the ink, noted on one step', 'ledger', (doc, id) => { color('dark', { 'scale-1': '#e6ebe9', 'scale-2': '#b9e8d3', 'scale-3': '#3ddc97', 'scale-4': '#0a6b4d', 'scale-5': '#0e1a16' })(doc, id); if (id === 'dark') doc.color['scale-1'].$description = 'In dark the ramp starts at the brightest, as on paper.'; }],
        ['a dark shadow, noted in light', 'launch', (doc, id) => { if (id === 'light') doc.shadow['shadow-lift'].$description = 'Deep in both modes.'; lift('dark', shadow('#000000', 0.5, 12, 32))(doc, id); }],
        ['a level drawn as a fill, noted on the level', 'ledger', (doc) => { doc.elevation['level-2'].$extensions['com.orrery'].draw = 'fill'; doc.elevation['level-2'].$description = 'Insets are a plain fill.'; }],
        ['a flat surface', 'launch', null, { signature: { composition: { surface: 'flat' } } }],
        ['a ruled one', 'ledger', null, { signature: { composition: { surface: 'ruled' } } }],
      ]) assert.deepEqual(await notes(brand, edit, own), [], name);
    },
    async 'brandsGate: the notes are read on every brand, its elevation file and its signature with them'() {
      const { modes } = loadBrand('solar');
      for (const m of modes) m.tokens = await resolve('solar', m);
      const run = (elevation) => brandsGate(['solar'], async () => ({ description: 'the site', elevation, modes, signature: null }));
      assert.deepEqual(await run('Brand solar draws elevation as fill plus hairline.'), []);
      modes[0].doc.elevation['level-1'].$extensions['com.orrery'].draw = 'fill';
      assert.match((await run('Brand solar draws elevation as fill plus hairline.'))[0], /^not as noted: brand solar: the note on elevation/);
      assert.match(fs.readFileSync(path.join(TOKENS, 'check.mjs'), 'utf8'), /elevation: read\('elevation\.tokens\.json'\)/);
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
