#!/usr/bin/env node
// Are the brands different products, or one product in different colors? This reads each brand's form from its resolved tokens, on the
// axes of checks/axes.json, none of them a color, and counts the axes on which each pair differs at a glance. A pair on fewer than
// `least` fails. `node tokens/lib/spread.mjs` prints every pair; tokens/test-spread.mjs runs it with the token tests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKENS, loadBrand } from './source.mjs';
import { resolve } from './resolve.mjs';

export const AXES = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/axes.json'), 'utf8'));

const alias = (t) => /^\{([\w.-]+)\}$/.exec(t?.original ?? '')?.[1];
const px = (t) => t.value.value;

/** What a card's edge is made of, read from how the brand draws level-1. */
function edgeOf(tokens, doc) {
  const level = doc.elevation['level-1'], draw = level.$extensions['com.orrery'].draw;
  if (draw === 'shadow') return tokens['elevation.level-1.shadow'].value.some((s) => s.blur.value) ? 'soft shadow' : 'hard shadow';
  if (draw === 'fill') return 'fill only';
  if (alias(tokens['elevation.level-1.fill']) === 'color.page') return 'open frame';
  return px(tokens['border.line-width']) >= 2 ? 'heavy line' : alias(tokens['elevation.level-1.line']) === 'color.line-strong' ? 'firm line' : 'hairline';
}

/** One brand's form: { axis: { part: value } }. */
export function formOf(tokens, doc) {
  const n = (id) => tokens[`kit.${id}`].value, size = (id) => px(tokens[`kit.${id}`]);
  // A corner is never drawn rounder than half the control's height.
  return {
    body: { size: size('step-body') },
    control: { height: size('control-height') },
    corner: { button: Math.min(size('radius-button'), size('control-height') / 2), panel: px(tokens['radius.radius-panel']) },
    edge: { kind: edgeOf(tokens, doc) },
    density: { card: size('card-padding'), cell: size('table-cell-pad') },
    face: { family: [n('font-display')].flat()[0], weight: n('weight-title') },
    icon: { size: size('icon-size'), stroke: size('icon-stroke'), fill: n('icon-fill') },
    sections: { tabs: n('tabs-fill') ? 'filled' : 'bar', titles: n('section-side') ? 'beside' : 'above', lead: n('layout-lead') },
    page: { size: size('step-page-l') },
  };
}

/** The axes on which two forms differ at a glance. */
export const apart = (a, b, axes = AXES.axes) => axes.filter(({ id, by }) => Object.entries(by).some(([part, least]) => (least === 'other' ? a[id][part] !== b[id][part] : Math.abs(a[id][part] - b[id][part]) >= least))).map((x) => x.id);

/** Every pair of `forms` ({ brand: form }), nearest first: [{ a, b, on }]. */
export function spread(forms) {
  const names = Object.keys(forms).sort();
  return names.flatMap((a, i) => names.slice(i + 1).map((b) => ({ a, b, on: apart(forms[a], forms[b]) }))).sort((x, y) => x.on.length - y.on.length);
}

/** Failure lines for the pairs that are too much alike. */
export function spreadGate(forms, { least, axes } = AXES) {
  return spread(forms).filter((p) => p.on.length < least).map(({ a, b, on }) => `brands too alike: ${a} and ${b} differ on ${on.length} of ${axes.length} (${on.join(', ') || 'none'}); a pair needs ${least}. Change one of: ${axes.filter((x) => !on.includes(x.id)).map((x) => `${x.id} (${x.says})`).join('; ')}`);
}

/** The form of every brand folder under `root`. */
export async function readForms(root = TOKENS) {
  const out = {};
  for (const e of fs.readdirSync(path.join(root, 'brands'), { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const [mode] = loadBrand(e.name, null, root).modes;
    out[e.name] = formOf(await resolve(e.name, mode), mode.doc);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const forms = await readForms(), bad = spreadGate(forms);
  for (const { a, b, on } of spread(forms)) console.log(`${on.length} of ${AXES.axes.length}  ${`${a} and ${b}`.padEnd(24)} ${on.join(', ')}`);
  if (bad.length) console.error(bad.join('\n'));
  process.exit(bad.length ? 1 : 0);
}
