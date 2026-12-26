// The notes on the tokens themselves. Every group and token in base/ and in a brand folder may carry a $description, and some of those say a plain
// thing about the value: "never in dark", "Equals `page` in brand orrery", "light to dark ink weight". A brand that overrides the value keeps the note,
// so the note is held against it; a brand that means something else gives the token the failure names, or its group, a $description of its own, and that ends it.
// Each promise below is one exact form of words with one reading, and a note in other words says nothing here. Contrast ("Reads at 3:1 against"),
// steps of a scale and number ranges are the build's (checks.mjs, limits.mjs). A brand's own line (described.mjs) that speaks of the same thing wins.
import fs from 'node:fs';
import path from 'node:path';
import { colorOklch, sameColor } from './checks.mjs';
import { TOKENS, merge } from './source.mjs';

const px = (v) => (v.unit === 'px' ? v.value : v.value * 16);
const leaves = (group) => Object.entries(group ?? {}).filter(([k, v]) => !k.startsWith('$') && v && typeof v === 'object');
const base = fs.readdirSync(path.join(TOKENS, 'base')).filter((f) => f.endsWith('.tokens.json')).map((f) => JSON.parse(fs.readFileSync(path.join(TOKENS, 'base', f), 'utf8'))).reduce(merge, {});
const at = (doc, ...keys) => keys.reduce((n, k) => n?.[k], doc);
/** The note a token goes by: its own; the group's where the token still carries the one of base/ and the brand has written the group a new one. */
const noteOf = (group, key, was) => (group.$description && group.$description !== was?.$description && group[key].$description === was?.[key]?.$description ? group.$description : group[key].$description ?? group.$description);
/** A note as its sentences: "Fill of a control. Equals `page` in brand orrery." is two. A full stop inside a path or a number ends none. */
const sentences = (note) => String(note ?? '').split(/[.;](?:\s+|$)/).map((s) => s.trim()).filter(Boolean);
const sizeOf = (s) => px(s.blur) + Math.abs(px(s.offsetX)) + Math.abs(px(s.offsetY));
const alphaOf = (s) => s.color?.alpha ?? 1;
/** A shadow a person can see: not a hairline drawn as one, not the faint lift of base/. */
const casts = (s) => alphaOf(s) > 0.01 && sizeOf(s) > 2 && !(alphaOf(s) < 0.08 && sizeOf(s) <= 6);
const name = (c) => c?.hex ?? 'a color';
const drawn = (list) => list.map((s) => `${px(s.offsetX)}px ${px(s.offsetY)}px ${px(s.blur)}px ${name(s.color)} at ${Math.round(alphaOf(s) * 100)}%`).join(' and ');

const NOT_IN_DARK = /^(?:.*, )?never in (?:the )?dark(?: mode| theme)?$|^(?:in )?dark(?: mode| theme)?: (?:none|no shadows?)(?: \(no glows?\))?$|^no (?:shadows?|glows?) in (?:the )?dark(?: mode| theme)?$/i;
const FLAT = /\bdraws elevation (?:as|the way brand [\w-]+ does:) fill plus hairline(?<never>, never shadow)?(?: \((?![^()]*\blevel-\d)[^()]*\))?(?:[.;]|$)/;
const EQUALS = /^Equals `([\w-]+)`(?: in (?:brand ([\w-]+)|the default preset))?$/;
const CHOICE = /^[^:]+: ((?:[a-z]+, )*[a-z]+ or [a-z]+)$/;
const TAKES = /\(([^()]*)\) take brand ([\w-]+)'s (\w+) values?\b/;

const CAPS_LABELS = /(?<!\b(?:no|never|not|without) )\b(?:upper-?case|capitals?|caps)\b[^;.,]*\blabels?\b|\blabels?\b(?![^;.,]*\b(?:no|never|not|without)\b)[^;.,]*\b(?:upper-?case|capitals?|caps)\b/i;
const DATA = String.raw`(?:labels?|data|figures?|numerals|numbers?|codes?|ids?|dates?|times?|prices|fares|amounts|totals|cells|columns?|tables?)`;
const quoted = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '\\$&');
/** Does the brand's line set figures in its mono, called mono or by the name of its font: "Plex Mono for data", "Manrope with Courier Prime figures"? */
function namesMono(line, mono, sans) {
  const family = String(mono ?? '').replace(/ variable$/i, ''), called = `(?:mono(?:space)?d?${family && family !== sans ? `|${quoted(family)}` : ''})`;
  return new RegExp(String.raw`(?<!\b(?:no|never|not|without) )\b${called}\b[^;.]*\b${DATA}\b|\b${DATA}\b[^;.,]*\b${called}\b`, 'i').test(line);
}

/**
 * What the notes promise and the values do not hold. `modes` are a brand's resolved modes, { id, tokens, doc }, `elevation` the note of its
 * elevation file, `other(name)` the resolved modes of another brand a note points at. `told` is what the brand's own line has already found.
 */
export async function notesGate({ description = '', elevation = '', modes, signature }, brand, other = async () => [], told = []) {
  const bad = [];
  const fail = (token, says, is, where = '') => { if (!told.some((l) => l.includes(token)) && !bad.some((l) => l.includes(`${token} `) && l.includes(says))) bad.push(`not as noted: brand ${brand}${where && `, mode ${where}`}: the note on ${token} says ${JSON.stringify(says)}, and ${is}; put the value back, or give ${token === 'elevation' ? 'elevation.tokens.json' : token} a $description of its own that says what it is now`); };
  /** The brand has written this token a note of its own, in its brand file or in any mode: the note of base/ promises nothing there. */
  const noted = (...keys) => modes.some((m) => m.doc && (at(m.doc, ...keys)?.$description ?? '') !== (at(base, ...keys)?.$description ?? ''));
  const speaks = (re) => re.test(description), flat = FLAT.exec(elevation)?.groups;
  // A brand that names its own shadow or glow has chosen one ("hard offset shadows", "a neon halo"); one with no lines has no hairline.
  const shaded = speaks(/(?<!\b(?:no|never|not|without) (?:\w+ )?)\b(?:shadows?|shadowed|glow\w*|halos?|neon)\b(?!-lift)/i), lineless = speaks(/\bborderless\b|\b(?:no|without|never) (?:\w+ )?(?:lines|rules|borders|hairlines|dividers)\b/i);
  for (const m of modes) {
    const { doc, tokens, id } = m;
    if (!doc) continue;
    const value = (name) => tokens[name]?.value, color = (name) => value(`color.${name}`);
    const light = (c) => (c && colorOklch(c)?.[0]) ?? null;

    // "Dark theme: none", on the shadow, or "never in dark" on the group when the shadow has no note.
    for (const [key] of shaded ? [] : leaves(doc.shadow)) {
      const list = [value(`shadow.${key}`) ?? []].flat().filter(casts), own = noted('shadow', key), note = noteOf(doc.shadow, key, base.shadow);
      const says = own && note === base.shadow[key]?.$description ? null : sentences(note).find((s) => NOT_IN_DARK.test(s));
      if (id === 'dark' && says && list.length) fail(`shadow.${key}`, says, `it is ${drawn(list)} in dark`, id);
      else if (flat?.never && !own && list.some((s) => alphaOf(s) > 0.12 && px(s.blur) >= 8)) fail('elevation', 'fill plus hairline, never shadow', `its shadow.${key} is ${drawn(list)}`, id);
    }
    // "Draws elevation as fill plus hairline": every level above the ground has a line, and the line is there to see.
    for (const [key, level] of flat && !lineless ? leaves(doc.elevation) : []) {
      const draw = level.$extensions?.['com.orrery']?.draw, part = (p) => value(`elevation.${key}.${p}`);
      if (key === 'level-0' || !draw || elevation.includes(key) || noted('elevation', key)) continue;
      if (draw === 'fill') fail('elevation', 'fill plus hairline', `its ${key} is drawn as a fill alone`);
      else if (draw === 'hairline' && part('line-width') && (px(part('line-width')) === 0 || part('line')?.alpha === 0)) fail('elevation', 'fill plus hairline', `the line of its ${key} is ${px(part('line-width')) === 0 ? '0px wide' : 'transparent'}`, id);
    }
    // "Equals `page` in brand orrery."
    for (const [key, node] of leaves(doc.color)) for (const s of sentences(node.$description)) {
      const [, twin, whose = s.endsWith('default preset') ? 'orrery' : brand] = EQUALS.exec(s) ?? [];
      const [a, b] = [color(key), twin && color(twin)];
      if (a && b && whose === brand && !sameColor(a, b, color('page'))) fail(`color.${key}`, s, `it is ${name(a)} and color.${twin} is ${name(b)}`, id);
    }
    // "Value ramp step 2 of 5, light to dark ink weight": from the page's side to the ink's, with no step back.
    const ramp = leaves(doc.color).map(([key, node]) => ({ key, step: Number(/^Value ramp step (\d+) of \d+, light to dark ink weight(?:\.|$)/.exec(node.$description ?? '')?.[1]) })).filter((x) => x.step).sort((a, b) => a.step - b.step);
    const ls = ramp.map((x) => light(color(x.key))), page = light(color('page'));
    if (ls.length > 2 && ls.every((l) => l !== null) && page !== null && ![1, 2, 3, 4, 5].some((n) => noted('color', `scale-${n}`))) {
      const way = Math.abs(ls[0] - page) <= Math.abs(ls.at(-1) - page) ? Math.sign(ls.at(-1) - ls[0]) : 0;
      const back = way ? ls.findIndex((l, i) => i && (l - ls[i - 1]) * way < -0.02) : 0;
      if (back >= 0) fail(`color.${ramp[back].key}`, 'light to dark ink weight', way ? `it is ${name(color(ramp[back].key))}, a step back from ${name(color(ramp[back - 1].key))} before it` : `the ramp runs from ${name(color(ramp[0].key))} to ${name(color(ramp.at(-1).key))} on a page of ${name(color('page'))}, from the ink to the page`, id);
    }
    if (m !== modes[0]) continue;

    // Type, choices, the grid and the surface are one for every mode.
    const [sans, mono] = ['font.sans', 'font.mono'].map((f) => [value(f) ?? []].flat()[0]);
    const ownMono = namesMono(description, mono, sans), ownCaps = speaks(/\b(?:tracked|tracking|letter-?spaced|spaced (?:caps|labels))\b|(?<!\b(?:no|never|not|without) )\b(?:spaced|loose(?:ly)?|airy|wide)\b[^;.,]*\blabels?\b|\blabels?\b[^;.,]*\b(?<!(?:no|never|not) )(?:spaced|loose(?:ly)?|airy|wide)\b/i) || speaks(CAPS_LABELS);
    for (const [key] of leaves(doc.type?.sans)) {
      const t = value(`type.sans.${key}`), track = t?.letterSpacing, says = sentences(noteOf(doc.type.sans, key, base.type.sans));
      const never = says.find((s) => /\bnever uppercase or tracked$/.test(s)), face = says.find((s) => /^The brand's sans\b.*, not mono\b/.test(s));
      if (never && track && (track.unit === 'em' ? track.value : px(track) / px(t.fontSize)) > 0.03 && !ownCaps) fail(`type.sans.${key}`, never, `its letter spacing is ${track.value}${track.unit}`);
      if (face && mono && mono !== sans && [t?.fontFamily].flat()[0] === mono && !ownMono) fail(`type.sans.${key}`, face, `it is set in ${mono}`);
    }
    for (const [key, node] of leaves(doc.kit)) {
      const v = value(`kit.${key}`), one = noted('kit', key) ? null : sentences(node.$description).map((s) => CHOICE.exec(s)).find(Boolean);
      if (one && typeof v === 'string' && !one[1].split(/, | or /).includes(v)) fail(`kit.${key}`, one[0], `it is ${JSON.stringify(v)}`);
    }
    // The hero step is one of the sizes whose own note calls it a hero, or a larger one of the brand's.
    const heroes = leaves(doc.type?.size).filter(([, n]) => /\bhero\.?$/.test(n.$description ?? '')).map(([k]) => px(value(`type.size.${k}`))), hero = value('type.size.display');
    if (hero && heroes.length && !noted('type', 'size', 'display') && /^The hero step\b/.test(doc.type.size.display.$description ?? '') && px(hero) < Math.min(...heroes)) fail('type.size.display', 'The hero step', `it is ${px(hero)}px, and the smallest hero step is ${Math.min(...heroes)}px`);
    for (const [says, steps] of [['three gutters by density', ['gutter-tight', 'gutter-standard', 'gutter-roomy']], ['side margins that step up with the window', ['margin-mobile', 'margin-tablet', 'margin-laptop', 'margin-desktop', 'margin-wide']]]) {
      const sizes = steps.map((s) => value(`grid.grid-${s}`)).map((v) => (v ? px(v) : NaN)), back = sizes.findIndex((s, i) => i && s < sizes[i - 1] && !noted('grid', `grid-${steps[i]}`));
      if (String(doc.grid?.$description).includes(says) && back > 0) fail(`grid.grid-${steps[back]}`, says, `it is ${sizes[back]}px, less than the ${sizes[back - 1]}px of grid-${steps[back - 1]}`);
    }
    // signature.json picks the surface, and the notes on layout-rule and layout-step say how each is drawn.
    const surface = signature?.composition?.surface, rule = value('kit.layout-rule'), step = value('kit.layout-step');
    if (surface && rule && !noted('kit', 'layout-rule') && /\b0px for flat and layered surfaces; the line width for ruled ones\b/.test(doc.kit['layout-rule'].$description ?? '')) {
      if (surface === 'ruled' && px(rule) === 0) fail('kit.layout-rule', 'the line width for ruled ones', 'it is 0px, while signature.json calls the surface ruled');
      if (surface === 'flat' && px(rule) > 0) fail('kit.layout-rule', '0px for flat and layered surfaces', `it is ${px(rule)}px, while signature.json calls the surface flat`);
      if (surface === 'layered' && px(rule) === 0 && step === 0 && !noted('kit', 'layout-step')) fail('kit.layout-step', 'to 1 (layered: panes on the first layer)', 'it is 0, while signature.json calls the surface layered');
    }
  }
  // "Roles the site has no value for (layer-2, the scale ramp) take brand orrery's dark value": far from it is another brand's color, near it a retune.
  const takes = TAKES.exec(description);
  if (takes) {
    const [, list, from, id] = takes, mine = modes.find((m) => m.id === id)?.tokens, theirs = (await other(from)).find((m) => m.id === id)?.tokens;
    const roles = list.split(/,\s*|\s+and\s+/).flatMap((w) => (/^the scale ramp$/.test(w) ? [1, 2, 3, 4, 5].map((n) => `scale-${n}`) : [w]));
    for (const role of mine && theirs ? roles : []) {
      const [a, b] = [mine, theirs].map((t) => t[`color.${role}`]?.value), [x, y] = [a, b].map((c) => c && colorOklch(c));
      if (x && y && (Math.abs(x[0] - y[0]) > 0.1 || Math.abs(x[1] - y[1]) > 0.04)) bad.push(`not as described: brand ${brand} says its ${role} takes brand ${from}'s ${id} value, and color.${role} is ${name(a)} in ${id} where brand ${from}'s is ${name(b)}; put the value back, or rewrite $description in its brand.tokens.json`);
    }
  }
  return bad;
}
