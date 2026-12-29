#!/usr/bin/env node
// Are the brands different products, or one product in different colors? This reads each brand's form from its resolved tokens, on the
// axes of checks/axes.json, none of them a color, and counts the axes on which each pair differs at a glance, in each mode both have. A pair
// on fewer than `least` in any of them fails. It holds the brands Orrery ships, `brands` there; someone's own brand need not differ from
// ours. What counts is what is drawn: a font the brand loads, a shadow that can be seen. `node tokens/lib/spread.mjs` prints every pair; tokens/test-spread.mjs runs it with the token tests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKENS, loadBrand } from './source.mjs';
import { resolve } from './resolve.mjs';
import { GENERIC, familiesIn } from './limits.mjs';
import { drawnShadows } from './system.mjs';

export const AXES = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/axes.json'), 'utf8'));

const alias = (t) => /^\{([\w.-]+)\}$/.exec(t?.original ?? '')?.[1];
const px = (t) => t.value.value;

/** The face a stack draws: the first family the brand loads, or the system's own. A name nothing loads draws whatever comes after it, and so does a ui- family, which Safari alone draws. */
function faceOf(stack, loaded) {
  const names = [stack].flat(), drawn = names.find((f) => loaded.has(f.toLowerCase()) || (GENERIC.test(f) && !/^ui-/i.test(f))) ?? names.find((f) => GENERIC.test(f));
  if (!drawn || loaded.has(drawn.toLowerCase())) return drawn ?? 'system sans';
  return `system ${/mono/i.test(drawn) ? 'mono' : /^(?:ui-)?serif$/i.test(drawn) ? 'serif' : 'sans'}`;
}

/** Whether a drawn shadow can be seen: dark enough, and past the box it lies under by a pixel on some side. */
const seen = (s) => (s.color?.alpha ?? 1) >= 0.03 && (s.inset || Math.max(Math.abs(s.offsetX.value), Math.abs(s.offsetY.value)) + s.blur.value + s.spread.value >= 1);

/** What a card's edge is made of, read from how the brand draws level-1. */
function edgeOf(tokens, doc) {
  const level = doc.elevation['level-1'], draw = level.$extensions['com.orrery'].draw;
  const shadows = draw === 'shadow' ? drawnShadows(tokens['elevation.level-1.shadow'].value).filter(seen) : [];
  if (shadows.length) return shadows.some((s) => s.blur.value) ? 'soft shadow' : 'hard shadow';
  if (draw === 'fill' || !level.line) return 'fill only';
  if (alias(tokens['elevation.level-1.fill']) === 'color.page') return 'open frame';
  return px(tokens['border.line-width']) >= 2 ? 'heavy line' : alias(tokens['elevation.level-1.line']) === 'color.line-strong' ? 'firm line' : 'hairline';
}

/** One brand's form in one mode: { axis: { part: value } }. */
export function formOf(tokens, doc) {
  const n = (id) => tokens[`kit.${id}`].value, size = (id) => px(tokens[`kit.${id}`]);
  const { fonts = [] } = doc.font.$extensions?.['com.orrery'] ?? {};
  const loaded = familiesIn(fonts.filter((f) => typeof f === 'string'));
  for (const f of fonts) if (f.family) loaded.add(f.family.toLowerCase());
  // A corner is never drawn rounder than half the control's height.
  return {
    body: { size: size('step-body') },
    control: { height: size('control-height') },
    corner: { button: Math.min(size('radius-button'), size('control-height') / 2), panel: px(tokens['radius.radius-panel']) },
    edge: { kind: edgeOf(tokens, doc) },
    density: { card: size('card-padding'), cell: size('table-cell-pad') },
    face: { family: faceOf(n('font-display'), loaded), weight: n('weight-title') },
    icon: { size: size('icon-size'), stroke: size('icon-stroke'), fill: n('icon-fill') },
    sections: { tabs: n('tabs-fill') ? 'filled' : 'bar', titles: n('section-side') ? 'beside' : 'above', lead: n('layout-lead') },
    page: { size: size('step-page-l') },
  };
}

/** The axes on which two forms differ at a glance. */
export const apart = (a, b, axes = AXES.axes) => axes.filter(({ id, by }) => Object.entries(by).some(([part, least]) => (least === 'other' ? a[id][part] !== b[id][part] : Math.abs(a[id][part] - b[id][part]) >= least))).map((x) => x.id);

/** The two in the mode they are nearest in: light beside light, dark beside dark, or the one mode of a brand beside each of the other's if they share none. */
function nearest(a, b) {
  const shared = Object.keys(a).filter((m) => b[m]);
  const pairs = shared.length ? shared.map((m) => [m, m]) : Object.keys(a).flatMap((m) => Object.keys(b).map((n) => [m, n]));
  return pairs.map(([m, n]) => ({ mode: m === n ? m : `${m} and ${n}`, on: apart(a[m], b[n]) })).sort((x, y) => x.on.length - y.on.length)[0];
}

/** Every pair of `forms` ({ brand: { mode: form } }) among the brands Orrery ships, nearest first: [{ a, b, mode, on }]. */
export function spread(forms, { brands } = AXES) {
  const names = Object.keys(forms).filter((b) => brands.includes(b)).sort();
  return names.flatMap((a, i) => names.slice(i + 1).map((b) => ({ a, b, ...nearest(forms[a], forms[b]) }))).sort((x, y) => x.on.length - y.on.length);
}

/** Failure lines for the pairs that are too much alike. */
export function spreadGate(forms, { least, axes } = AXES) {
  return spread(forms).filter((p) => p.on.length < least).map(({ a, b, mode, on }) => `brands too alike: ${a} and ${b} differ on ${on.length} of ${axes.length} in ${mode} (${on.join(', ') || 'none'}); a pair needs ${least}. Change one of: ${axes.filter((x) => !on.includes(x.id)).map((x) => `${x.id} (${x.says})`).join('; ')}`);
}

/** The form of every brand folder under `root`, in each of its modes. */
export async function readForms(root = TOKENS) {
  const out = {};
  for (const e of fs.readdirSync(path.join(root, 'brands'), { withFileTypes: true }).filter((e) => e.isDirectory())) {
    out[e.name] = {};
    for (const mode of loadBrand(e.name, null, root).modes) out[e.name][mode.id] = formOf(await resolve(e.name, mode), mode.doc);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const forms = await readForms(), bad = spreadGate(forms);
  for (const { a, b, mode, on } of spread(forms)) console.log(`${on.length} of ${AXES.axes.length}  ${`${a} and ${b}`.padEnd(24)} ${mode.padEnd(6)} ${on.join(', ')}`);
  if (bad.length) console.error(bad.join('\n'));
  process.exit(bad.length ? 1 : 0);
}
