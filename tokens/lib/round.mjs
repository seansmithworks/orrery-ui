// The round check: brands named together (one generation round) may not collapse onto each other.
// Two brands fail when they match on all three axes of tokens/checks/classes.json: display type class,
// ground band (lightness band plus temperature) and accent hue sector. The axes are declared there once.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS } from './source.mjs';
import { oklch, inBand } from './checks.mjs';

export const readClasses = () => JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/classes.json'), 'utf8'));

/** The type class of a family, by name; an unlisted family is its own class (`unclassified: <family>`). */
export function typeClass(classes, family) {
  const f = String(family).toLowerCase();
  const hit = Object.entries(classes.type).find(([, c]) => c.families.some((x) => x.toLowerCase() === f));
  return hit ? hit[0] : `unclassified: ${family}`;
}

const first = (list, c) => list.find((e) => inBand(c, e)).id;
/** The ground band of an OKLCH page color, as `<lightness>-<temperature>`. */
export const groundBand = (classes, c) => `${first(classes.ground.lightness, c)}-${first(classes.ground.temperature, c)}`;
/** The accent hue sector of an OKLCH color, or `achromatic`. */
export const hueSector = (classes, c) => (inBand(c, classes.hue.achromatic) ? 'achromatic' : classes.hue.sectors.find((s) => c[2] >= s.h.min && c[2] < s.h.max).id);

/** The three axes of one built brand (its modes resolved), read from its first mode: the face it leads with. */
export function brandAxes(b, classes) {
  const m = b.modes[0];
  const display = [].concat(m.tokens['kit.font-display']?.value ?? m.tokens['font.sans'].value)[0];
  const page = oklch(m.tokens['color.page'].value.components), accent = oklch(m.tokens['color.accent'].value.components);
  return { brand: b.name, mode: m.id, display, type: typeClass(classes, display), ground: groundBand(classes, page), hue: hueSector(classes, accent) };
}

/** Failure lines: one per pair of brands that match on type class, ground band and accent hue sector. */
export function roundGate(axes) {
  const bad = [];
  for (let i = 0; i < axes.length; i++) {
    for (let j = i + 1; j < axes.length; j++) {
      const [a, b] = [axes[i], axes[j]];
      if (a.type === b.type && a.ground === b.ground && a.hue === b.hue) {
        bad.push(`round: brands ${a.brand} and ${b.brand} match on all three axes: display type ${a.type} (${a.display}, ${b.display}), ground ${a.ground}, accent sector ${a.hue}. Change at least one axis on one of them (npm run brand:seed draws a different direction).`);
      }
    }
  }
  return bad;
}
