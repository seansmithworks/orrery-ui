// Tests for the spread between brands (lib/spread.mjs, checks/axes.json). Run by tokens/test.mjs.
import assert from 'node:assert/strict';
import { AXES, apart, readForms, spread, spreadGate } from './lib/spread.mjs';

export function spreadTests() {
  return {
    'spread: every pair of brands differs in form, color left out, on at least the axes checks/axes.json asks for'() {
      return readForms().then((forms) => {
        assert.ok(Object.keys(forms).length >= 9, Object.keys(forms).join(', '));
        assert.deepEqual(spreadGate(forms), []);
        const near = spread(forms).filter((p) => p.on.length < AXES.reach);
        assert.deepEqual(near.map(({ a, b, on }) => `${a} and ${b}: ${on.length}`), [], `these brands are built to differ on ${AXES.reach}`);
      });
    },
    'spread: one brand made like another fails, naming both and what would part them'() {
      return readForms().then((forms) => {
        const lines = spreadGate({ ...forms, launch: { ...forms.ledger, face: forms.launch.face } });
        assert.equal(lines.length, 1, lines.join('\n'));
        assert.match(lines[0], /^brands too alike: launch and ledger differ on 1 of 9 \(face\); a pair needs 4\. Change one of: body \(/);
      });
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
