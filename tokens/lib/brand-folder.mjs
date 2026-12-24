// Builds a brand from a folder outside this repo, with nothing installed: scripts/add-kit.mjs --brand <folder>.
// The folder has the shape of tokens/brands/<name>/ (brand.tokens.json, elevation.tokens.json, modes/<mode>.tokens.json).
// It is checked as tokens:build checks a brand folder and written by the same emitters. tokens:build reads this repo's
// tokens through Terrazzo, a development dependency; here `resolve` follows the aliases itself. A color may also be
// written as "#rrggbb", and a font may be a file in the folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TOKENS, loadBrand } from './source.mjs';
import { css } from './emit.mjs';
import { systemCss, systemGate } from './system.mjs';
import { checker, notePairs, statusApart, statusMeaning } from './checks.mjs';
import { colorGate } from './gates.mjs';
import { fontFallbackGate, modeGroundGate, ringGate, navMarkGate, kitScaleGate } from './limits.mjs';
import { gridGate } from './grid.mjs';
import { explain, readHex, srgb } from './readable.mjs';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const ext = (node) => node?.$extensions?.['com.orrery'] ?? {};
const aliasOf = (v) => (typeof v === 'string' && /^\{([^}]+)\}$/.exec(v)?.[1]) || null;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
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
    if (typeof family !== 'string' || typeof file !== 'string' || !family || /["\\\n;{}]/.test(family) || !/^(normal|italic)$/.test(style) || !/^\d{1,4}( \d{1,4})?$/.test(String(weight)))
      throw new Error(`${say}/brand.tokens.json: the font ${JSON.stringify(f)} needs a "family", a "file", and if given a "weight" such as 400 or "100 900" and a "style", normal or italic`);
    const at = path.resolve(folder, file), format = FONT_FILES[path.extname(at).toLowerCase()];
    if (!format) throw new Error(`${say}: the font file ${file} is not a .woff2, .woff, .ttf or .otf`);
    if (!fs.existsSync(at) || !fs.statSync(at).isFile()) throw new Error(`${say}: the font file ${file} is missing`);
    if (path.relative(fs.realpathSync(folder), fs.realpathSync(at)).startsWith('..')) throw new Error(`${say}: the font file ${file} is outside the folder; copy it in`);
    files.push({ family, weight, style, format, from: at, name: path.basename(at).replace(/[^\w.-]/g, '-') });
  }
  const twice = files.find((a) => files.some((b) => a.name === b.name && a.from !== b.from));
  if (twice) throw new Error(`${say}: two font files are both called ${twice.name}; rename one`);
  return { urls, files };
}

/** Every pair the build measures, in role names: the list, and what a role's own note allows. */
export function contrastPairs() {
  const { pairs, required } = readJson(path.join(TOKENS, 'checks/contrast.pairs.json'));
  const roles = readJson(path.join(TOKENS, 'base/roles.tokens.json'));
  const found = new Map();
  for (const p of [...pairs, ...notePairs(roles)]) {
    const [role, surface] = [p.role, p.surface].map((r) => r.replace('color.', ''));
    found.set(`${role} ${surface}`, { role, surface, need: Math.max(required[p.kind], found.get(`${role} ${surface}`)?.need ?? 0) });
  }
  return [...found.values()];
}

/** The contrast failures of one resolved mode, in plain words, past the brand's own opt-outs. */
function readability(b, m, say) {
  const bad = [];
  const color = (role) => m.tokens[`color.${role}`]?.value;
  const root = (role) => {
    for (let at = role, i = 0; i < 20; i++) {
      const to = aliasOf(m.tokens[`color.${at}`]?.original);
      if (!to?.startsWith('color.')) return at;
      at = to.slice('color.'.length);
    }
    return role;
  };
  const outs = (ext(m.doc).optOut ?? []).filter((o) => o.check === 'contrast' && (o.mode === undefined || o.mode === m.id));
  const pairs = contrastPairs().filter((p) => !outs.some((o) => o.role === undefined || (o.role === `color.${p.role}` && o.surface === `color.${p.surface}`)));
  const colors = {};
  for (const id of Object.keys(m.tokens)) {
    if (!id.startsWith('color.')) continue;
    const role = id.slice('color.'.length), c = color(role);
    if (c.colorSpace !== 'srgb') bad.push(`${say}/modes/${m.id}.tokens.json: ${id} is in ${c.colorSpace}; only srgb colors can be checked`);
    else if (c.alpha === undefined || c.alpha === 1) colors[role] = readHex(c.hex) ?? srgbHex(c.components);
    else if (pairs.some((p) => p.role === role || p.surface === role)) bad.push(`${say}/modes/${m.id}.tokens.json: ${id} is see-through, and words or rings are read against it; give it a solid color`);
  }
  return [...bad, ...explain({ pairs, colors, root, mode: `${m.id === 'dark' ? 'Dark' : 'Light'} mode`, fix: (role) => `  (color.${role} in ${say}/modes/${m.id}.tokens.json)` })];
}
const srgbHex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

/**
 * The brand in `folder` as CSS: { name, css, systemCss, fonts: [{ name, from }], darkOnly }. `say` is how the person named
 * the folder. Throws with every reason it can't be built, and writes nothing into the folder.
 */
export function buildBrand(folder, say = folder) {
  const { name, modes, top, modeDocs } = readFolder(folder, say);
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
    stop([...checks.overrides(name), ...checks.source(b)]);
    const reference = loadBrand('orrery', null, root);
    const fonts = readFonts(folder, ext(b.modes[0].doc.font).fonts ?? [], say);
    // A file is loaded from the web as far as the page is concerned, so its family still needs something to show until then.
    const loaded = [...fonts.urls, ...fonts.files.map((f) => `?family=${encodeURIComponent(f.family)}`)];
    const bad = [];
    for (const m of b.modes) {
      const where = `brand ${name}, mode ${m.id}`;
      try {
        m.tokens = resolve(m.doc);
      } catch (e) {
        throw new Error(`${say}, ${m.id} mode: ${e.message}`);
      }
      const colors = colorGate(m.tokens, where);
      stop(colors);
      bad.push(...readability(b, m, say), ...systemGate(m.tokens, m.doc, where), ...gridGate(m.tokens, where));
      const limits = {
        'font-fallback': fontFallbackGate(m.tokens, loaded, where),
        'focus-ring-width': ringGate(m.tokens, checks.hairline, where),
        'current-page-marked': navMarkGate(m.tokens, where),
        'kit-hook-scale': kitScaleGate(m.tokens, checks.base, where),
        'status-meaning': statusMeaning(m.tokens, resolve((reference.modes.find((x) => x.id === m.id) ?? reference.modes[0]).doc), where),
        'status-apart': statusApart(m.tokens, where),
      };
      for (const [check, lines] of Object.entries(limits)) bad.push(...checks.waive(b, m, check, lines));
    }
    const ground = modeGroundGate(b.modes, `brand ${name}`);
    const left = b.modes.map((m) => checks.waive(b, m, 'mode-ground', ground));
    if (left.every((l) => l.length)) bad.push(...left[0]);
    stop(bad);
    // Only web addresses become @import lines; a file is written as @font-face after them.
    for (const m of b.modes) ((m.doc.font.$extensions ??= {})['com.orrery'] ??= {}).fonts = fonts.urls;
    const faces = fonts.files.map((f) => `@font-face {\n  font-family: "${f.family}";\n  src: url("./fonts/${f.name}") format("${f.format}");\n  font-weight: ${f.weight};\n  font-style: ${f.style};\n  font-display: swap;\n}\n`);
    return { name, css: css(b.modes, name) + faces.join(''), systemCss: systemCss(b.modes, name), fonts: fonts.files.map(({ name, from }) => ({ name, from })), darkOnly: modes.length === 1 && modes[0] === 'dark' };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
