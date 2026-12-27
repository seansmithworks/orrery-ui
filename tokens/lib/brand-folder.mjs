// Builds a brand from a folder outside this repo, with nothing installed: scripts/add-kit.mjs --brand <folder>.
// The folder has the shape of tokens/brands/<name>/ (brand.tokens.json, elevation.tokens.json, modes/<mode>.tokens.json).
// It is checked as tokens:build checks a brand folder and written by the same emitters. tokens:build reads this repo's
// tokens through Terrazzo, a development dependency; here `resolve` follows the aliases itself. A color may also be
// written as "#rrggbb", and a font may be a file in the folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TOKENS, loadBrand } from './source.mjs';
import { css, quoted } from './emit.mjs';
import { systemCss, systemGate } from './system.mjs';
import { deriveGround, groundGate } from './ground.mjs';
import { checker, statusApart, statusMeaning } from './checks.mjs';
import { landing, within } from '../../scripts/add-kit/place.mjs';
import { colorGate } from './gates.mjs';
import { fontFallbackGate, modeGroundGate, ringGate, navMarkGate, kitScaleGate } from './limits.mjs';
import { gridGate } from './grid.mjs';
import { explain, readHex, srgb } from './readable.mjs';
import { inks, lineOf, shadesOf, statesOf, wordsOn } from './worked.mjs';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const ext = (node) => node?.$extensions?.['com.orrery'] ?? {};
const aliasOf = (v) => (typeof v === 'string' && /^\{([^}]+)\}$/.exec(v)?.[1]) || null;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const UNITS = ['px', 'rem', 'em'];
const HEX = /^#[0-9a-f]{6}$/i;
/** A typeface name has no control characters and nothing that ends a CSS declaration or rule; quotes are escaped where it is written. */
export const familyName = (n) => typeof n === 'string' && n.trim() !== '' && !/[\x00-\x1f\x7f;{}<>]/.test(n);
const finite = Number.isFinite;
const share = (n) => finite(n) && n >= 0 && n <= 1;
// What each type's value must be. Nothing else reaches the CSS.
const IS = {
  color: (v) => isObj(v) && v.colorSpace === 'srgb' && Array.isArray(v.components) && v.components.length === 3 && v.components.every(share)
    && (v.alpha === undefined || share(v.alpha)) && (v.hex === undefined || (typeof v.hex === 'string' && HEX.test(v.hex))),
  dimension: (v) => isObj(v) && finite(v.value) && UNITS.includes(v.unit),
  number: finite,
  fontWeight: (v) => finite(v) && v >= 1 && v <= 1000,
  fontFamily: (v) => Array.isArray(v) && v.length > 0 && v.every(familyName),
  string: (v) => typeof v === 'string' && /^[a-z][a-z-]*$/i.test(v),
  shadow: (v) => Array.isArray(v) && v.every((s) => isObj(s) && IS.color(s.color) && ['offsetX', 'offsetY', 'blur', 'spread'].every((k) => IS.dimension(s[k])) && ['undefined', 'boolean'].includes(typeof s.inset)),
  typography: (v) => isObj(v) && IS.fontFamily([].concat(v.fontFamily)) && IS.dimension(v.fontSize) && IS.fontWeight(v.fontWeight) && finite(v.lineHeight)
    && (v.letterSpacing === undefined || IS.dimension(v.letterSpacing)),
};
const MUST = {
  color: 'an srgb color', dimension: `a number and one of ${UNITS.join(', ')}`, number: 'a number', fontWeight: 'a number from 1 to 1000',
  fontFamily: 'a list of typeface names, none with ; { } < or >', string: 'one word', shadow: 'a list of shadows, each a color and four lengths', typography: 'a text style',
};

/** A line for every name or value in one mode that could not be written as CSS safely. Names become variable names. */
function valueGate(doc, tokens, say, typeOf) {
  const bad = [];
  const plain = (name) => /^[a-z0-9]+(-[a-z0-9]+)*$/i.test(name);
  (function walk(node, id) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$') || !isObj(v)) continue;
      if (!plain(k)) bad.push(`${say}: ${JSON.stringify(k)}${id ? ` in ${id}` : ''} is not a token name; use letters, digits and hyphens`);
      else if (v.$value === undefined) walk(v, id ? `${id}.${k}` : k);
    }
  })(doc, '');
  for (const [name, spring] of Object.entries(ext(doc).motion?.spring ?? {})) {
    if (!plain(name)) bad.push(`${say}: ${JSON.stringify(name)} is not a spring name; use letters, digits and hyphens`);
    for (const k of ['mass', 'stiffness', 'damping', 'bounce', 'visualDuration', 'duration']) if (spring?.[k] !== undefined && !finite(spring[k])) bad.push(`${say}: the spring ${name} has ${k} ${JSON.stringify(spring[k])}; it must be a number`);
  }
  for (const [id, t] of Object.entries(tokens)) {
    const want = typeOf(id);
    // base/ writes some roles without a type of their own; a color stays a color.
    const must = want ?? (id.startsWith('color.') ? 'color' : undefined);
    if (must && t.type !== must && Object.hasOwn(IS, must)) bad.push(`${say}: ${id} is ${JSON.stringify(t.value)}; it must be ${MUST[must]}`);
    else if (!Object.hasOwn(IS, t.type)) bad.push(`${say}: ${id} has the type ${JSON.stringify(t.type)}, which a brand can't use`);
    else if (!IS[t.type](t.value)) bad.push(`${say}: ${id} is ${JSON.stringify(t.value)}; it must be ${MUST[t.type]}`);
  }
  return bad;
}

/**
 * The type base/ gives a token, by its own entry or its group's: what the emitters expect there. A brand's file can't
 * say otherwise, or a number's place would take any text. A name base/ doesn't know keeps the brand's own type.
 */
function baseTypes(root) {
  const doc = fs.readdirSync(path.join(root, 'base')).filter((f) => f.endsWith('.tokens.json')).map((f) => readJson(path.join(root, 'base', f)));
  const types = new Map();
  (function walk(node, id, type) {
    type = node.$type ?? type;
    if (type) types.set(id, type);
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$') && isObj(v)) walk(v, id ? `${id}.${k}` : k, type);
  })(doc.reduce(deep, {}), '');
  return (id) => {
    for (let at = id; at; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) if (types.has(at)) return types.get(at);
  };
}
const deep = (a, b) => Object.fromEntries([...Object.entries(a), ...Object.entries(b).map(([k, v]) => [k, isObj(v) && isObj(a[k]) ? deep(a[k], v) : v])]);

const FONT_FILES = { '.woff2': 'woff2', '.woff': 'woff', '.ttf': 'truetype', '.otf': 'opentype' };

/** token id -> { type, value (aliases followed), original }, the shape the emitters and gates read. */
function resolve(doc) {
  const found = new Map();
  (function walk(node, id, type) {
    type = node.$type ?? type;
    if (node.$value !== undefined) return void found.set(id, { type, raw: node.$value });
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$') && isObj(v)) walk(v, id ? `${id}.${k}` : k, type);
  })(doc, '');
  const value = (v, seen) => {
    const to = aliasOf(v);
    if (to) {
      if (!found.has(to)) throw new Error(`{${to}} points at nothing`);
      if (seen.has(to)) throw new Error(`{${to}} points back at itself`);
      return value(found.get(to).raw, new Set([...seen, to]));
    }
    if (Array.isArray(v)) return v.map((x) => value(x, seen));
    return isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x, seen)])) : v;
  };
  const typeOf = (id, seen = new Set()) => found.get(id)?.type ?? (seen.has(id) ? undefined : typeOf(aliasOf(found.get(id)?.raw), seen.add(id)));
  return Object.fromEntries([...found].map(([id, t]) => {
    let v = value(t.raw, new Set([id]));
    const type = typeOf(id);
    if (type === 'fontFamily') v = [].concat(v);
    return [id, { type, value: v, original: t.raw }];
  }));
}

/** Writes every color out in full, so the person may write "#rrggbb". Says which entry is not a color. */
function readColors(node, where, id = '', type) {
  type = node.$type ?? type ?? (id === 'color' ? 'color' : undefined);
  if (type === 'color' && node.$value !== undefined && !aliasOf(node.$value)) {
    const v = node.$value;
    if (typeof v === 'string' || (isObj(v) && !v.components)) {
      const hex = readHex(typeof v === 'string' ? v : v.hex);
      if (!hex) throw new Error(`${where}: ${id} is ${JSON.stringify(v)}, which is not a color; write "#rrggbb"`);
      node.$value = { ...(isObj(v) ? v : {}), ...srgb(hex) };
    }
  }
  for (const [k, v] of Object.entries(node)) if (!k.startsWith('$') && isObj(v)) readColors(v, where, id ? `${id}.${k}` : k, type);
}

/** The folder's files, parsed: { name, modes, top: [[file, doc]], modeDocs: [[file, doc]] }. */
function readFolder(folder, say) {
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new Error(`there is no folder ${say}. Make one with: node <orrery-ui>/tokens/new-brand.mjs --mine ${say}`);
  if (!fs.existsSync(path.join(folder, 'brand.tokens.json'))) throw new Error(`${say} has no brand.tokens.json, so it is not a brand. Make one with: node <orrery-ui>/tokens/new-brand.mjs --mine <folder>`);
  const open = (f) => {
    const file = path.join(folder, f), where = `${say}/${f}`;
    const parent = path.dirname(f);
    if (parent !== '.' && fs.existsSync(path.join(folder, parent)) && !fs.statSync(path.join(folder, parent)).isDirectory()) throw new Error(`${say}/${parent} is a file, not a folder`);
    if (!fs.existsSync(file)) throw new Error(`${where} is missing`);
    let doc;
    try {
      doc = readJson(file);
    } catch (e) {
      throw new Error(`${where} is not valid JSON: ${e.message}`);
    }
    if (!isObj(doc)) throw new Error(`${where} is not a JSON object`);
    readColors(doc, where);
    return [f, doc];
  };
  const top = fs.readdirSync(folder).filter((f) => f.endsWith('.tokens.json')).sort().map(open);
  const about = ext(top.find(([f]) => f === 'brand.tokens.json')[1]);
  const { name, modes } = about;
  if (!/^[a-z][a-z0-9-]*$/.test(name ?? '')) throw new Error(`${say}/brand.tokens.json: $extensions.com.orrery.name must be lowercase letters, digits and hyphens`);
  if (name === 'orrery') throw new Error(`${say}/brand.tokens.json: the name "orrery" is taken by Orrery's own brand; pick another`);
  if (!Array.isArray(modes) || !modes.length || modes.some((m) => !['light', 'dark'].includes(m))) throw new Error(`${say}/brand.tokens.json: $extensions.com.orrery.modes lists light, dark or both`);
  const modeDocs = modes.map((id) => open(`modes/${id}.tokens.json`));
  for (const [i, [, doc]] of modeDocs.entries()) {
    const own = (((doc.$extensions ??= {})['com.orrery'] ??= {}).mode ??= {});
    own.id = modes[i];
    own.name ??= modes[i] === 'dark' ? 'Dark' : 'Light';
  }
  return { name, modes, top, modeDocs };
}

/** The brand's `fonts`: web addresses, and files in the folder as { family, file, weight, style }. */
function readFonts(folder, list, say) {
  const urls = [], files = [];
  for (const f of list) {
    if (typeof f === 'string') {
      if (!/^https?:\/\/[^\s"')\\]+$/.test(f)) throw new Error(`${say}/brand.tokens.json: the font ${JSON.stringify(f)} is not a web address; a file is written as { "family": "...", "file": "fonts/..." }`);
      urls.push(f);
      continue;
    }
    const { family, file, weight = 400, style = 'normal' } = f ?? {};
    if (!familyName(family) || typeof file !== 'string' || !/^(normal|italic)$/.test(style) || !/^\d{1,4}( \d{1,4})?$/.test(String(weight)))
      throw new Error(`${say}/brand.tokens.json: the font ${JSON.stringify(f)} needs a "family", a "file", and if given a "weight" such as 400 or "100 900" and a "style", normal or italic`);
    const at = path.resolve(folder, file), format = FONT_FILES[path.extname(at).toLowerCase()];
    if (!format) throw new Error(`${say}: the font file ${file} is not a .woff2, .woff, .ttf or .otf`);
    if (!fs.existsSync(at) || !fs.statSync(at).isFile()) throw new Error(`${say}: the font file ${file} is missing`);
    if (!within(landing(path.resolve(folder)), landing(at))) throw new Error(`${say}: the font file ${file} is outside the folder; copy it in`);
    files.push({ family, weight, style, format, from: at, name: path.basename(at).replace(/[^\w.-]/g, '-') });
  }
  const twice = files.find((a) => files.some((b) => a.name === b.name && a.from !== b.from));
  if (twice) throw new Error(`${say}: two font files are both called ${twice.name}; rename one`);
  return { urls, files };
}

/** The contrast failures of one resolved mode: the repo's own check decides, readable.mjs words it. */
function readability(checks, b, m, say) {
  const failed = [];
  const lines = checks.contrast(b, m, failed);
  const bare = (role) => role.replace('color.', '');
  const pairs = checks.pairs.map((p) => ({ role: bare(p.role), surface: bare(p.surface), need: p.need }));
  const points = (role) => {
    let at = role;
    for (let i = 0; i < 20; i++) {
      const to = aliasOf(m.tokens[`color.${at}`]?.original);
      if (!to?.startsWith('color.')) break;
      at = bare(to);
    }
    return at;
  };
  const colors = {}, solid = [];
  for (const [id, t] of Object.entries(m.tokens)) {
    if (!id.startsWith('color.')) continue;
    const c = t.value;
    colors[bare(id)] = c.hex?.toLowerCase() ?? srgbHex(c.components);
    // The check lays see-through ink over its surface, but it has nothing to lay a see-through surface over.
    if (c.alpha !== undefined && c.alpha < 1 && pairs.some((p) => p.surface === bare(id))) solid.push(`${say}/modes/${m.id}.tokens.json: ${id} is see-through, and words or rings are read against it; give it a solid color`);
  }
  if (lines.length && !failed.length) return [...solid, ...lines];
  const words = explain({
    failed: failed.map((f) => ({ role: bare(f.role), surface: bare(f.surface), need: f.needs })),
    pairs, colors, points,
    mode: `${m.id === 'dark' ? 'Dark' : 'Light'} mode`,
    fix: (role) => `  (color.${role} in ${say}/modes/${m.id}.tokens.json)`,
  });
  // A fill that is too faint on the page can stay: it is the line beside it that has to read.
  const faint = [...new Set(failed.map((f) => bare(f.role)).filter((role) => role.endsWith('-line') && points(role) !== role))];
  const keeps = faint.map((role) => `${m.id === 'dark' ? 'Dark' : 'Light'} mode: to keep ${colors[points(role)]} as the fill, give color.${role} a color of its own in ${say}/modes/${m.id}.tokens.json, a deeper or paler shade that reads at 3:1.`);
  return [...solid, ...words, ...keeps];
}
const srgbHex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

/**
 * What a brand made from answers leaves without a value (mine.mjs, WORKED), or that the person has deleted: the words on
 * the accent and on Delete, the line color, the chart shades, and whether the filled button is edged. Worked out from the
 * colors as they are now, into the documents read here; the person's files are never written. A "$value" there is theirs.
 */
function workOut(top, modeDocs) {
  let paled = false;
  for (const [, doc] of modeDocs) {
    const color = (doc.color ??= {});
    const at = (role, seen = new Set()) => {
      const v = color[role]?.$value, to = aliasOf(v);
      if (to) return to.startsWith('color.') && !seen.has(to) ? at(to.slice(6), seen.add(to)) : null;
      return v?.components ? srgbHex(v.components) : null;
    };
    const c = Object.fromEntries(['page', 'text', 'accent', 'negative', 'layer-1', 'layer-2', 'field', 'floating'].map((role) => [role, at(role)]));
    const fill = (role, value) => {
      if (color[role]?.$value === undefined) color[role] = { ...color[role], $value: value.startsWith('{') ? value : srgb(value) };
    };
    // A color that can't be read is said properly by the checks that follow: stand-ins let them get there.
    if (Object.values(c).includes(null)) {
      for (const role of ['on-accent', 'on-negative', 'accent-line', ...Object.keys(shadesOf({ page: '#000000', text: '#000000' }, '#000000'))]) fill(role, '#000000');
      continue;
    }
    fill('on-accent', wordsOn(c.accent, inks(c)));
    fill('on-negative', wordsOn(c.negative, inks(c)));
    const worked = lineOf(c);
    fill('accent-line', worked === c.accent ? '{color.accent}' : worked);
    const line = at('accent-line');
    if (!line) {
      for (const role of Object.keys(shadesOf(c, c.accent))) fill(role, '#000000');
      continue;
    }
    for (const [role, hex] of Object.entries(shadesOf(c, line))) fill(role, hex);
    paled ||= line !== c.accent;
  }
  const brand = top.find(([f]) => f === 'brand.tokens.json')[1];
  const edge = ((brand.kit ??= {})['accent-edge'] ??= {});
  edge.$value ??= paled ? 1 : 0;
}

const NO_GROUND = 'A solid block of your color (data-ground="accent", the Ground part) is off for this brand: some words on it could not be read. Everything else is built.';

/**
 * The brand in `folder` as CSS: { name, css, systemCss, fonts: [{ name, from }], darkOnly }. `say` is how the person named
 * the folder. Throws with every reason it can't be built, and writes nothing into the folder.
 */
export function buildBrand(folder, say = folder) {
  const { name, modes, top, modeDocs } = readFolder(folder, say);
  const made = ext(top.find(([f]) => f === 'brand.tokens.json')[1]).answers === true;
  if (made) workOut(top, modeDocs);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-brand-'));
  try {
    // The checks and the loader read a folder holding base/ and brands/. Orrery goes along: status colors are read against it.
    fs.cpSync(path.join(TOKENS, 'base'), path.join(root, 'base'), { recursive: true });
    fs.cpSync(path.join(TOKENS, 'brands/orrery'), path.join(root, 'brands/orrery'), { recursive: true });
    for (const [f, doc] of [...top, ...modeDocs]) {
      fs.mkdirSync(path.dirname(path.join(root, 'brands', name, f)), { recursive: true });
      fs.writeFileSync(path.join(root, 'brands', name, f), JSON.stringify(doc));
    }
    const checks = checker(root);
    const stop = (lines) => {
      if (lines.length) throw new Error(`${say} can't be built:\n\n${[...new Set(lines)].join('\n\n')}`);
    };
    stop(checks.locks().filter((l) => l.includes(`brand ${name}`)));
    const b = loadBrand(name, null, root);
    // Every value is checked by its type first: the other checks read them, and the emitters write them as they are.
    const resolved = (m) => {
      try {
        return resolve(m.doc);
      } catch (e) {
        throw new Error(`${say}, ${m.id} mode: ${e.message}`);
      }
    };
    const typeOf = baseTypes(root);
    stop(b.modes.flatMap((m) => valueGate(m.doc, resolved(m), say, typeOf)));
    stop([...checks.overrides(name), ...checks.source(b)]);
    const reference = loadBrand('orrery', null, root);
    const fonts = readFonts(folder, ext(b.modes[0].doc.font).fonts ?? [], say);
    // A file is loaded from the web as far as the page is concerned, so its family still needs something to show until then.
    const loaded = [...fonts.urls, ...fonts.files.map((f) => `?family=${encodeURIComponent(f.family)}`)];
    const bad = [], noGround = [];
    for (const m of b.modes) {
      const where = `brand ${name}, mode ${m.id}`;
      m.tokens = resolved(m);
      const colors = colorGate(m.tokens, where);
      stop(colors);
      bad.push(...readability(checks, b, m, say), ...systemGate(m.tokens, m.doc, where), ...gridGate(m.tokens, where));
      const limits = {
        'font-fallback': fontFallbackGate(m.tokens, loaded, where),
        'focus-ring-width': ringGate(m.tokens, checks.hairline, where),
        'current-page-marked': navMarkGate(m.tokens, where),
        'kit-hook-scale': kitScaleGate(m.tokens, checks.base, where),
        'status-meaning': statusMeaning(m.tokens, resolve((reference.modes.find((x) => x.id === m.id) ?? reference.modes[0]).doc), where),
        'status-apart': statusApart(m.tokens, where),
      };
      for (const [check, lines] of Object.entries(limits)) bad.push(...checks.waive(b, m, check, lines));
      // Their own brand has a colored ground too (data-ground="accent"), worked out as a brand of this repo's is.
      // Words on their own color read while hovered and pressed too (worked.mjs).
      if (made) {
        const c = Object.fromEntries(Object.entries(m.tokens).filter(([id, t]) => id.startsWith('color.') && t.value?.components).map(([id, t]) => [id.slice(6), srgbHex(t.value.components)]));
        m.states = statesOf(c, m.tokens['kit.chosen-fill']?.value ?? 0);
      }
      m.ground = deriveGround(m.tokens);
      noGround.push(...checks.waive(b, m, 'colored-ground', groundGate(m.tokens, m.ground, where)));
    }
    const ground = modeGroundGate(b.modes, `brand ${name}`);
    const left = b.modes.map((m) => checks.waive(b, m, 'mode-ground', ground));
    if (left.every((l) => l.length)) bad.push(...left[0]);
    stop(bad);
    // The block is one part of the kit, and nothing else is wrong with the brand: one that can't be read on it is built without it.
    if (noGround.length) for (const m of b.modes) delete m.ground;
    // Only web addresses become @import lines; a file is written as @font-face after them.
    for (const m of b.modes) ((m.doc.font.$extensions ??= {})['com.orrery'] ??= {}).fonts = fonts.urls;
    const faces = fonts.files.map((f) => `@font-face {\n  font-family: ${quoted(f.family)};\n  src: url("./fonts/${f.name}") format("${f.format}");\n  font-weight: ${f.weight};\n  font-style: ${f.style};\n  font-display: swap;\n}\n`);
    return { name, css: css(b.modes, name) + faces.join(''), systemCss: systemCss(b.modes, name), fonts: fonts.files.map(({ name, from }) => ({ name, from })), darkOnly: modes.length === 1 && modes[0] === 'dark', notes: noGround.length ? [NO_GROUND] : [] };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
