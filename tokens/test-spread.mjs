// Tests for the spread between brands (lib/spread.mjs, checks/axes.json). Run by tokens/test.mjs.
import assert from 'node:assert/strict';
import { resolve } from './lib/resolve.mjs';
import { loadBrand } from './lib/source.mjs';
import { AXES, apart, formOf, readForms, spread, spreadGate } from './lib/spread.mjs';

/** A shipped brand's form in one mode, after a change to its resolved tokens. */
async function formWith(brand, id, change) {
  const mode = loadBrand(brand).modes.find((m) => m.id === id), tokens = { ...(await resolve(brand, mode)) };
  change(tokens);
  return formOf(tokens, mode.doc);
}

export function spreadTests() {
  return {
    'spread: every pair of the brands Orrery ships differs in form, color left out, on at least the axes checks/axes.json asks for, in every mode'() {
      return readForms().then((forms) => {
        for (const brand of AXES.brands) assert.ok(forms[brand], brand);
        assert.equal(new Set(AXES.brands).size, 9);
        assert.deepEqual(spreadGate(forms), []);
        const near = spread(forms).filter((p) => p.on.length < AXES.reach);
        assert.deepEqual(near.map(({ a, b, mode, on }) => `${a} and ${b}, ${mode}: ${on.length}`), [], `these brands are built to differ on ${AXES.reach}`);
      });
    },
    'spread: one brand made like another fails, naming both and what would part them'() {
      return readForms().then((forms) => {
        const launch = Object.fromEntries(Object.entries(forms.ledger).map(([m, f]) => [m, { ...f, face: forms.launch[m].face }]));
        const lines = spreadGate({ ledger: forms.ledger, launch });
        assert.equal(lines.length, 1, lines.join('\n'));
        assert.match(lines[0], /^brands too alike: launch and ledger differ on 1 of 9 in light \(face\); a pair needs 4\. Change one of: body \(/);
      });
    },
    'spread: two brands alike in dark alone fail, and the line names the mode'() {
      return readForms().then((forms) => {
        const lines = spreadGate({ ledger: forms.ledger, launch: { ...forms.launch, dark: forms.ledger.dark } });
        assert.match(lines.join('\n'), /^brands too alike: launch and ledger differ on 0 of 9 in dark \(none\)[^\n]*$/);
      });
    },
    "spread: someone's own brand need not differ from the ones Orrery ships"() {
      return readForms().then((forms) => assert.deepEqual(spreadGate({ ...forms, probe: forms.orrery, second: forms.orrery }), []));
    },
    'spread: a face counts when the brand loads it, and a shadow when it is drawn': async () => {
      const real = await formWith('riot', 'light', () => {});
      assert.equal(real.face.family, 'Archivo Black');
      assert.equal(real.edge.kind, 'hard shadow');
      const display = (names) => (t) => { t['kit.font-display'] = { ...t['kit.font-display'], value: names }; };
      // Nothing loads Brush Script, so what is drawn is what comes after it.
      assert.equal((await formWith('riot', 'light', display(['Brush Script', 'Archivo Black', 'sans-serif']))).face.family, 'Archivo Black');
      assert.equal((await formWith('orrery', 'light', display(['Brush Script', 'system-ui']))).face.family, (await formWith('orrery', 'light', () => {})).face.family);
      // Safari alone draws a ui- family, so one in front of a loaded face is no face of its own.
      assert.equal((await formWith('riot', 'light', display(['ui-rounded', 'Archivo Black', 'sans-serif']))).face.family, 'Archivo Black');
      assert.equal((await formWith('orrery', 'light', display(['ui-rounded']))).face.family, 'system sans');
      const shadow = (value) => (t) => { t['elevation.level-1.shadow'] = { ...t['elevation.level-1.shadow'], value }; };
      const px = (value) => ({ value, unit: 'px' }), clear = { color: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0 }, offsetX: px(6), offsetY: px(6), blur: px(0), spread: px(0) };
      const still = { ...clear, color: { ...clear.color, alpha: 1 }, offsetX: px(0), offsetY: px(0) };
      // Riot's cards have a 3px line as well; Launch's have nothing else.
      // Nobody sees one at 0.4%, or one drawn in under its box.
      const faint = { ...clear, color: { ...clear.color, alpha: 0.004 } }, under = { ...clear, color: still.color, spread: px(-8) };
      for (const none of [[], [clear], [still], [faint], [under], [faint, under]]) {
        assert.equal((await formWith('riot', 'light', shadow(none))).edge.kind, 'heavy line');
        assert.equal((await formWith('launch', 'light', shadow(none))).edge.kind, 'fill only');
      }
      assert.equal((await formWith('launch', 'light', shadow([{ ...faint, color: { ...clear.color, alpha: 0.06 }, blur: px(2) }]))).edge.kind, 'soft shadow');
    },
    'spread: each axis counts at its threshold and not under it, and only on its own parts'() {
      const base = { body: { size: 14 }, control: { height: 44 }, corner: { button: 6, panel: 8 }, edge: { kind: 'hairline' }, density: { card: 24, cell: 12 }, face: { family: 'A', weight: 600 }, icon: { size: 20, stroke: 1.75, fill: 0 }, sections: { tabs: 'bar', titles: 'above', lead: 0 }, page: { size: 44 } };
      for (const { id, by } of AXES.axes) for (const [part, least] of Object.entries(by)) {
        const to = (v) => ({ ...base, [id]: { ...base[id], [part]: v } });
        const now = base[id][part];
        assert.deepEqual(apart(base, to(least === 'other' ? 'another' : now + least)), [id], `${id}.${part}`);
        assert.deepEqual(apart(base, to(least === 'other' ? now : now + least * 0.9)), [], `${id}.${part} under`);
      }
    },
  };
}
