// Build-time token checks: the brand lock list, overrides, opt-outs, required roles, WCAG contrast, the status roles and the anti-default tells.
// Data lives in tokens/checks/ (brand.schema.json, contrast.pairs.json, defaults.json); the required roles are
// the leaves of base/roles.tokens.json. Every check returns failure lines; none of them writes.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS, merge } from './source.mjs';

const CHECKS = path.join(TOKENS, 'checks');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const ext = (doc) => doc?.$extensions?.['com.orrery'] ?? {};
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const at = (doc, id) => id.split('.').reduce((n, k) => n?.[k], doc);
// What `npm run brand:new` writes where the builder must choose a value. The build fails on any that is left (see source() below).
export const PLACEHOLDER_COLOR = { colorSpace: 'srgb', components: [1, 0, 1], hex: '#ff00ff' };
export const PLACEHOLDER_FONT = 'REPLACE-';
const tokenFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.tokens.json')).sort().map((f) => path.join(dir, f)) : []);

/** Dotted paths of every leaf node (a node with no child groups) in a DTCG document. */
export function leafPaths(node, prefix = '', out = []) {
  const kids = Object.entries(node).filter(([k, v]) => !k.startsWith('$') && isObj(v));
  if (!kids.length && prefix) out.push(prefix);
  for (const [k, v] of kids) leafPaths(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

/** The paths a document sets: its leaves that carry a $value. */
export const setPaths = (doc) => leafPaths(doc).filter((p) => at(doc, p).$value !== undefined);

/** A lock list entry is `*`, a whole group (`color.*`) or one path. */
export const unlocks = (unlocked, p) => unlocked.some((u) => u === '*' || u === p || (u.endsWith('.*') && p.startsWith(u.slice(0, -1))));

/** What a message says about opting out: the entry to write, as `entry` with a reason. A client-document brand cannot declare one, so it is told nothing. */
export const optOutHint = (b, entry) => (b.client ? '' : `, or opt out in $extensions.com.orrery.optOut with { ${Object.entries({ ...entry, reason: '<why>' }).map(([k, v]) => `"${k}": "${v}"`).join(', ')} }`);

/**
 * Failure lines for one brand file: an entry with no `$value` (it sets nothing, silently), a bare value where a token belongs, and a
 * color role or kit hook the base does not have that no token reads (it overrides nothing). A group with nothing in it names no token. `base` is
 * the merged base document, `read` the paths some token points at (readPaths), and `filled` the paths another file of the brand gives a value.
 */
export function overrideGate(doc, base, where, { read = new Set(), filled = new Set() } = {}) {
  const bad = [];
  const walk = (node, prefix) => {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      const p = prefix ? `${prefix}.${k}` : k, own = at(base, p), group = prefix.split('.')[0];
      if (!isObj(v)) { bad.push(`no value: ${where} writes ${p} as ${JSON.stringify(v)}, which is not a token; write it under $value`); continue; }
      const token = v.$value !== undefined && v.$value !== null;
      if (!token && Object.keys(v).some((c) => !c.startsWith('$'))) { walk(v, p); continue; }
      // A group of the base that is empty, or carries only a note or $extensions (a font group's web fonts), sets no token and claims none.
      const claims = own ? own.$value !== undefined || !leafPaths(own).length : !v.$extensions;
      if (!token && claims && !filled.has(p)) bad.push(`no value: ${where} names ${p} with no $value, so it sets nothing, silently; give it a $value or remove the entry`);
      else if (token && ['color', 'kit'].includes(group) && !own && !read.has(p)) bad.push(`unknown ${group === 'color' ? 'role' : 'kit hook'}: ${where} sets ${p}, which tokens/base does not have and no token points at, so nothing reads it; remove it, or point a ${group === 'color' ? 'role' : 'hook'} at it (brands change values, never ${group === 'color' ? 'roles' : 'hooks'})`);
    }
  };
  walk(doc, '');
  return bad;
}

/**
 * The paths a token points at, across the files of one brand and the base, starting from the tokens the base has (and any brand token outside
 * color and kit): color.bank-green is read when color.accent is {color.bank-green}, and not when only another unread token names it.
 */
export function readPaths(docs, base) {
  // Any name between braces is an alias; \x22 is a double quote, which only a composite value's own braces hold (the registry's reader takes a bare one for a string).
  const edges = docs.flatMap((d) => setPaths(d).flatMap((p) => [...JSON.stringify(at(d, p).$value).matchAll(/\{([^{}\x22]+)\}/g)].map((m) => [p, m[1]])));
  const read = new Set(), live = (p) => read.has(p) || !/^(?:color|kit)\./.test(p) || at(base, p) !== undefined;
  for (let size = -1; size !== read.size;) {
    size = read.size;
    for (const [from, to] of edges) if (live(from)) read.add(to);
  }
  return read;
}

/**
 * The contrast pairs a color role's own usage note allows, as [{ role, surface, kind, from }]. Read clause by clause (a clause ends at a
 * period or a semicolon, and stops at never, not, except or but): "reads on `x`", "text on it is `x`", "text on an `x` fill", "set text on
 * it in `x`", "as a fill its text is `x`" (text), and "reads at 3:1 against `x`" (ui). A clause about another role ("that reads at") is skipped.
 */
export function notePairs(roles) {
  const out = [];
  // \x60 is a backtick: the registry's reader (rules/registry.mjs) takes a bare one in a regex for the start of a string.
  const named = (text) => [...text.matchAll(/\x60([a-z][a-z0-9-]*)\x60/g)].map((m) => m[1]).filter((r) => isObj(roles.color[r]));
  for (const [role, node] of Object.entries(roles.color ?? {})) {
    if (role.startsWith('$') || !isObj(node)) continue;
    for (const raw of (node.$description ?? '').split(/[.;](?=\s|$)/)) {
      const from = `${role}: ${raw.trim()}`, clause = raw.split(/\b(?:never|not|except|but)\b/i)[0];
      const add = (r, s, kind) => { if (r !== s) out.push({ role: `color.${r}`, surface: `color.${s}`, kind, from }); };
      const after = (re) => { const m = re.exec(clause); return m ? named(clause.slice(m.index + m[0].length)) : []; };
      for (const s of after(/\breads on\b/i)) add(role, s, 'text');
      for (const r of [...after(/\b(?:text|marks)\b[^\x60]*\bon it (?:is|are)\b/i), ...after(/\bset text on it in\b/i), ...after(/\bas a fill\b.*\bits text is\b/i)]) add(r, role, 'text');
      const fill = /^\s*text\b.*\bon an? \x60([a-z0-9-]+)\x60 fill/i.exec(clause);
      if (fill && isObj(roles.color[fill[1]])) add(role, fill[1], 'text');
      if (!/\bthat reads at\b/i.test(clause)) for (const s of after(/\breads at 3:1 against\b/i)) add(role, s, 'ui');
    }
  }
  return out;
}

const optOutLabel = (o, i) => {
  const what = !isObj(o) ? 'not an object'
    : o.check === 'anti-default' ? `anti-default ${o.tell}`
    : o.check !== undefined ? (o.role || o.surface ? `${o.check} ${o.role} on ${o.surface}${o.mode ? `, mode ${o.mode}` : ''}` : `check ${o.check}${o.mode ? `, mode ${o.mode}` : ''}`)
    : o.role !== undefined ? `role ${o.role}` : 'empty';
  return `opt-out ${i + 1} (${what})`;
};

/** Reads a merged document's opt-outs. Returns the valid ones and a failure line for each bad one. */
export function readOptOuts(doc, brand, { schema, pairs, required, defaults }) {
  const raw = ext(doc).optOut ?? [];
  if (!Array.isArray(raw)) return { list: [], bad: [`opt-out: brand ${brand}: $extensions.com.orrery.optOut must be a list`] };
  const list = [], bad = [];
  raw.forEach((o, i) => {
    const label = optOutLabel(o, i);
    const fail = (why) => bad.push(`opt-out: brand ${brand}: ${label} ${why}`);
    if (!isObj(o)) return fail('must be an object');
    if (typeof o.reason !== 'string' || !o.reason.trim()) return fail('has no reason');
    if (o.check === 'anti-default') {
      // A waiver names one tell and nothing else; it covers that tell in every mode.
      const ids = defaults.tells.map((t) => t.id);
      if (!ids.includes(o.tell)) return fail(`names an unknown tell (known: ${ids.join(', ')})`);
      if (o.role !== undefined || o.surface !== undefined || o.mode !== undefined) return fail('names a role, surface or mode; an anti-default opt-out names only its tell');
    } else if (o.check !== undefined) {
      if (!schema.optOut.checks.includes(o.check)) return fail(`names an unknown check (known: ${schema.optOut.checks.join(', ')})`);
      const onePair = o.role !== undefined || o.surface !== undefined;
      if (onePair && o.check !== 'contrast') return fail('names a role or a surface; only a contrast opt-out names a pair');
      if (onePair && !pairs.pairs.some((p) => p.role === o.role && p.surface === o.surface)) return fail('names a pair that is not in tokens/checks/contrast.pairs.json');
      if (o.mode !== undefined && !ext(doc).modes.includes(o.mode)) return fail('names a mode the brand does not have');
    } else if (o.role !== undefined) {
      if (!required.includes(o.role)) return fail('names a role that base/roles.tokens.json does not require');
    } else return fail('names no role and no check');
    list.push({ ...o, label });
  });
  return { list, bad };
}

// WCAG 2.2 relative luminance and contrast ratio, on 8-bit sRGB (what a browser paints).
const channel = (v) => { const c = Math.round(v * 255) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
/** Contrast of a color on a surface. A see-through color is first laid over the surface. */
export function contrastRatio(fg, bg) {
  const a = fg.alpha ?? 1;
  const [hi, lo] = [luminance(fg.components.map((v, i) => v * a + bg.components[i] * (1 - a))), luminance(bg.components)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const two = (r) => (Math.floor(r * 100) / 100).toFixed(2);

const srgbDecode = (v) => Math.sign(v) * (Math.abs(v) <= 0.04045 ? Math.abs(v) / 12.92 : ((Math.abs(v) + 0.055) / 1.055) ** 2.4);
const mul = (M, v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
// CSS Color 4 matrices: XYZ D65 to linear sRGB, linear Display P3 to XYZ D65, Bradford D50 to D65.
const XYZ_TO_SRGB = [[3.2409699419, -1.5373831776, -0.4986107603], [-0.9692436363, 1.8759675015, 0.0415550574], [0.0556300797, -0.2039769589, 1.0569715142]];
const P3_TO_XYZ = [[0.4865709486, 0.2656676932, 0.1982172852], [0.2289745641, 0.6917385218, 0.0792869141], [0, 0.0451133819, 1.0439443689]];
const D50_TO_D65 = [[0.9554734527, -0.0230985368, 0.0632593086], [-0.0283697069, 1.009995458, 0.0210413989], [0.0123140016, -0.0205076964, 1.3303659366]];
const hslToSrgb = (h, s, l) => {
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
};
const labToXyzD50 = ([L, a, b]) => {
  const k = 24389 / 27, e = 216 / 24389, fy = (L + 16) / 116, fx = a / 500 + fy, fz = fy - b / 200;
  const inv = (f) => (f ** 3 > e ? f ** 3 : (116 * f - 16) / k);
  return [inv(fx) * 0.3457 / 0.3585, L > k * e ? fy ** 3 : L / k, inv(fz) * (1 - 0.3457 - 0.3585) / 0.3585];
};
const polar = ([L, C, h]) => [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
const lch = ([L, A, B]) => [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];

/** Linear sRGB (out of gamut allowed) of a DTCG color in any space the check reads; null for a space it cannot read. */
function linearSrgb({ colorSpace: cs, components: c }) {
  switch (cs) {
    case 'srgb': return c.map(srgbDecode);
    case 'srgb-linear': return c;
    case 'hsl': return hslToSrgb(c[0], c[1] / 100, c[2] / 100).map(srgbDecode);
    case 'hwb': { const [w, b] = [c[1] / 100, c[2] / 100]; return w + b >= 1 ? Array(3).fill(srgbDecode(w / (w + b))) : hslToSrgb(c[0], 1, 0.5).map((v) => srgbDecode(v * (1 - w - b) + w)); }
    case 'display-p3': return mul(XYZ_TO_SRGB, mul(P3_TO_XYZ, c.map(srgbDecode)));
    case 'xyz-d65': return mul(XYZ_TO_SRGB, c);
    case 'xyz-d50': return mul(XYZ_TO_SRGB, mul(D50_TO_D65, c));
    case 'lab': return mul(XYZ_TO_SRGB, mul(D50_TO_D65, labToXyzD50(c)));
    case 'lch': return mul(XYZ_TO_SRGB, mul(D50_TO_D65, labToXyzD50(polar(c))));
    default: return null;
  }
}

/** OKLCH of a DTCG color in any space the check reads (srgb, srgb-linear, hsl, hwb, display-p3, xyz-d65, xyz-d50, lab, lch, oklab, oklch); null otherwise. */
export function colorOklch(color) {
  if (color.colorSpace === 'oklch') return [color.components[0], color.components[1], ((color.components[2] % 360) + 360) % 360];
  if (color.colorSpace === 'oklab') return lch(color.components);
  const lin = linearSrgb(color);
  return lin && oklabOklch(lin);
}

/** OKLCH of sRGB components (0 to 1): [lightness 0 to 1, chroma, hue in degrees 0 to 360]. Björn Ottosson's OKLab matrices. */
export const oklch = (components) => oklabOklch(components.map(srgbDecode));
function oklabOklch([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return lch([L, A, B]);
}
const within = (v, { min = -Infinity, max = Infinity } = {}) => v >= min && v <= max;
const range = ({ min, max } = {}) => (min !== undefined && max !== undefined ? `${min} to ${max}` : min !== undefined ? `>= ${min}` : `<= ${max}`);
/** True when an OKLCH color sits inside a band of { l, c, h } ranges (a missing range is open). */
export const inBand = ([L, C, h], band) => within(L, band.l) && within(C, band.c) && within(h, band.h);

/** The tells one built brand trips: { tell, where, measured } per hit. Reads the resolved tokens of each mode. */
export function defaultTells(b, defaults) {
  const hits = [];
  const fonts = new Map(); // font slot -> primary family, from the first mode that sets it
  for (const m of b.modes) {
    for (const [id, t] of Object.entries(m.tokens)) {
      if (t.type !== 'fontFamily' || !id.startsWith('font.') || fonts.has(id)) continue;
      fonts.set(id, [].concat(t.value)[0]);
    }
  }
  for (const tell of defaults.tells) {
    if (tell.kind === 'font') {
      for (const [id, family] of fonts) {
        if (tell.slots !== '*' && !tell.slots.includes(id.slice('font.'.length))) continue;
        if (tell.families.some((f) => f.toLowerCase() === String(family).toLowerCase())) hits.push({ tell, where: id, measured: `"${family}"` });
      }
    } else if (tell.kind === 'ground') {
      const v = b.modes.find((x) => x.id === tell.mode)?.tokens[tell.role]?.value;
      if (!v) continue;
      const c = colorOklch(v);
      if (!c) { hits.push({ tell, where: `${tell.role}, mode ${tell.mode}`, unread: v.colorSpace }); continue; }
      if (inBand(c, tell.oklch)) hits.push({ tell, where: `${tell.role}, mode ${tell.mode}`, measured: `oklch(${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(1)})` });
    } else if (tell.kind === 'type-family') {
      // A type role set in this family, by alias or by a stack whose generic is monospace, in the first mode (type does not vary by mode).
      for (const [id, t] of Object.entries(b.modes[0]?.tokens ?? {})) {
        if (t.type !== 'typography' || !id.startsWith('type.')) continue;
        const alias = t.original?.fontFamily, stack = [].concat(t.value?.fontFamily ?? []);
        if (alias === `{${tell.family}}` || stack.some((f) => /^(ui-)?monospace$/i.test(f))) hits.push({ tell, where: id, measured: typeof alias === 'string' && alias.startsWith('{') ? alias : `"${stack[0]}"` });
      }
    }
  }
  return hits;
}

/** What puts a font or a color inside a tell, in words. */
export const tellRule = (tell) => tell.kind === 'ground'
  ? `L ${range(tell.oklch.l)}, C ${range(tell.oklch.c)}, h ${range(tell.oklch.h)}`
  : tell.kind === 'type-family' ? `a type role in ${tell.family}; mono is for code only`
  : tell.families.join(', ');

// ---- Status roles (DESIGN.md, Foundations, Color): the same meaning in every brand, and never spent on brand.
const STATUS = ['positive', 'negative', 'caution'];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
// The rule is DESIGN.md's (a status role means the same in every brand); the two numbers are this check's own choice, not design rules.
// A hue within 45 degrees of a status role of brand orrery reads as that role; a color under 0.04 chroma is a gray and reads as none.
export const STATUS_HUE = 45, STATUS_CHROMA = 0.04;
/** The status role of `ref` (one mode's tokens of brand orrery) a color reads as by hue, or null. */
export function readsAs(color, ref) {
  const c = colorOklch(color);
  if (!c || c[1] < STATUS_CHROMA) return null;
  const near = STATUS.filter((r) => ref[`color.${r}`]).map((r) => [r, hueGap(c[2], colorOklch(ref[`color.${r}`].value)[2])]).sort((a, b) => a[1] - b[1])[0];
  return near && near[1] <= STATUS_HUE ? near[0] : null;
}
/**
 * Failure lines when a brand's status roles mean something else than in brand orrery (`ref`): positive in the hue of orrery's negative,
 * negative in the hue of its positive, or any two roles traded.
 */
export function statusMeaning(tokens, ref, where) {
  const as = Object.fromEntries(STATUS.map((r) => [r, tokens[`color.${r}`] ? readsAs(tokens[`color.${r}`].value, ref) : null]));
  const opposite = { positive: 'negative', negative: 'positive' };
  return STATUS.filter((r) => as[r] && as[r] !== r && (as[r] === opposite[r] || as[as[r]] === r))
    .map((r) => `status meaning: color.${r} (${where}) is ${tokens[`color.${r}`].value.hex ?? 'a color'}, the hue brand orrery gives color.${as[r]}; a status role means the same in every brand (are two values swapped, here or in brand orrery?)`);
}

// Two colors closer than this in OKLab are one color to the eye. It is the just noticeable difference CSS Color 4 uses, not a design rule: colors may sit as close as a brand likes above it.
export const SAME_COLOR = 0.02;
const oklab = (color) => { const c = colorOklch(color); return c && polar(c); };
// A see-through color as it looks laid over `ground` (mixed the way contrastRatio mixes); null when the two are in different spaces.
const over = (color, ground) => {
  const a = color.alpha ?? 1;
  if (a === 1) return color;
  return ground?.colorSpace === color.colorSpace ? { colorSpace: color.colorSpace, components: color.components.map((v, i) => v * a + ground.components[i] * (1 - a)) } : null;
};
/** True when two colors are the same to the eye on `ground`; false when either is in a space the check cannot read. */
export function sameColor(x, y, ground) {
  const [a, b] = [x, y].map((c) => over(c, ground)).map((c) => c && oklab(c));
  return Boolean(a && b) && Math.hypot(...a.map((v, k) => v - b[k])) < SAME_COLOR;
}
/** Failure lines when a status role is the same color as the accent or the selected fill, or as another status role. Two grays are skipped: neither spends a status color. */
export function statusApart(tokens, where) {
  const bad = [];
  const gray = (c) => (colorOklch(c)?.[1] ?? 0) < STATUS_CHROMA;
  STATUS.forEach((r, i) => {
    for (const other of ['accent', 'selected', ...STATUS.slice(i + 1)]) {
      const [a, b] = [r, other].map((x) => tokens[`color.${x}`]?.value);
      if (!a || !b || !sameColor(a, b, tokens['color.page']?.value) || (gray(a) && gray(b))) continue;
      bad.push(`status not told apart: color.${r} and color.${other} (${where}) are the same color to the eye (${[r, other].map((x) => tokens[`color.${x}`].value.hex ?? 'no hex').join(' and ')}); ${STATUS.includes(other) ? 'each status role is its own color' : 'a status role is never the brand color'}`);
    }
  });
  return bad;
}

/** One checker per build. `root` holds base/ and brands/. */
export function checker(root = TOKENS) {
  const schema = readJson(path.join(CHECKS, 'brand.schema.json'));
  const pairs = readJson(path.join(CHECKS, 'contrast.pairs.json'));
  const roles = readJson(path.join(root, 'base/roles.tokens.json'));
  // A pair a role's note allows and the list does not hold (or holds only at the ui ratio) is measured all the same, so a note cannot promise what fails.
  for (const p of notePairs(roles)) {
    if (!pairs.pairs.some((x) => x.role === p.role && x.surface === p.surface && pairs.required[x.kind] >= pairs.required[p.kind])) pairs.pairs.push(p);
  }
  const defaults = readJson(path.join(CHECKS, 'defaults.json'));
  // The required roles, declared in one place: every leaf of base/roles.tokens.json.
  const required = leafPaths(roles);
  const base = tokenFiles(path.join(root, 'base')).map(readJson).reduce(merge, {});
  const brandsDir = path.join(root, 'brands');
  const brands = fs.readdirSync(brandsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const optOuts = new Map(); // "brand/mode" -> valid opt-outs
  const results = []; // { brand, mode, rows } in build order
  const grounds = []; // { brand, mode, rows }, the pairs of the colored ground (lib/ground.mjs)
  const reference = new Map(); // mode -> brand orrery's resolved tokens, what the status roles of every other brand are read against

  return {
    brands,

    /** Every pair contrast() measures, with the ratio it needs. */
    pairs: pairs.pairs.map((p) => ({ ...p, need: pairs.required[p.kind] })),

    /** Lock list: a brand folder may only set the paths its lock list unlocks. */
    locks() {
      const bad = [];
      for (const name of brands) {
        const dir = path.join(brandsDir, name);
        const own = tokenFiles(dir), files = [...own, ...tokenFiles(path.join(dir, 'modes'))];
        const declared = own.map((f) => ext(readJson(f))).reduce((a, b) => ({ ...a, ...b }), {});
        if (!Array.isArray(declared.modes) || !declared.modes.length) bad.push(`brand: brand ${name}: brand.tokens.json must list its modes in $extensions.com.orrery.modes`);
        const unlocked = declared.unlocked ?? schema.defaultUnlocked;
        if (!Array.isArray(unlocked) || unlocked.some((u) => typeof u !== 'string')) { bad.push(`lock: brand ${name}: $extensions.com.orrery.unlocked must be a list of paths`); continue; }
        for (const f of files) {
          for (const p of setPaths(readJson(f))) {
            if (!unlocks(unlocked, p)) bad.push(`lock: brand ${name} sets locked path ${p} in ${path.relative(dir, f)} (it may set: ${unlocked.join(', ') || 'nothing'})`);
          }
        }
      }
      return bad;
    },

    /** Every file of one brand folder sets what it names (overrideGate), and base/roles.tokens.json holds names and notes, no colors (tokens/README.md). */
    overrides(name) {
      const dir = path.join(brandsDir, name);
      const top = tokenFiles(dir), modes = tokenFiles(path.join(dir, 'modes')), docs = [...top, ...modes].map(readJson);
      const read = readPaths([base, ...docs], base), sets = modes.map((f) => new Set(setPaths(readJson(f))));
      const filled = new Set([...(sets[0] ?? [])].filter((p) => sets.every((s) => s.has(p))));
      // A mode file may note a token the brand's own file sets. An entry there with no note lost the mode's value.
      const brandSets = docs.slice(0, top.length).flatMap(setPaths), noted = (doc) => new Set(brandSets.filter((p) => at(doc, p)?.$description));
      return [
        ...setPaths({ color: roles.color }).map((p) => `role with a value: ${p} in base/roles.tokens.json has a $value; that file names roles, and each brand and mode sets their colors`),
        ...[...top, ...modes].flatMap((f, i) => overrideGate(docs[i], base, `brand ${name}, ${path.relative(dir, f)},`, { read, filled: i < top.length ? filled : noted(docs[i]) })),
      ];
    },

    /** The merged tokens/base document: what a kit hook's own note says, whatever a brand writes over it. */
    base,

    /** The hairline every brand's focus ring is measured against, in px: border.line-width in base/. */
    hairline: base.border['line-width'].$value.value,

    /** `lines`, each naming the opt-out (`entry`), unless the brand opted out of `check` (all of it, or in this mode) with a reason. */
    waive(b, m, check, lines, entry = { check }) {
      return optOuts.get(`${b.name}/${m.id}`).some((o) => o.check === check && (o.mode === undefined || o.mode === m.id)) ? [] : lines.map((l) => l + optOutHint(b, entry));
    },

    /** Status roles of one resolved mode of a brand folder. Brand orrery is built first and is what the others are read against. */
    status(b, m) {
      const where = `brand ${b.name}, mode ${m.id}`;
      if (!reference.has(m.id) && b.name === 'orrery') reference.set(m.id, m.tokens);
      return [
        ...(reference.has(m.id) ? this.waive(b, m, 'status-meaning', statusMeaning(m.tokens, reference.get(m.id), where), { check: 'status-meaning', mode: m.id }) : []),
        ...this.waive(b, m, 'status-apart', statusApart(m.tokens, where), { check: 'status-apart', mode: m.id }),
      ];
    },

    /** Opt-outs and required roles, on each mode's merged document, before it is resolved. A role the brand opted out of is dropped from that brand. */
    source(b) {
      const bad = new Set();
      for (const m of b.modes) {
        const o = readOptOuts(m.doc, b.name, { schema, pairs, required, defaults });
        o.bad.forEach((line) => bad.add(line));
        optOuts.set(`${b.name}/${m.id}`, o.list);
        for (const p of leafPaths(m.doc)) {
          const v = at(m.doc, p)?.$value;
          if (v?.hex?.toLowerCase() === PLACEHOLDER_COLOR.hex) bad.add(`placeholder: brand ${b.name}, mode ${m.id}: ${p} is still the scaffold placeholder ${PLACEHOLDER_COLOR.hex}; replace it with the value from the seed card (tokens/brands/${b.name}/seed.md)`);
          else if (Array.isArray(v) && typeof v[0] === 'string' && v[0].startsWith(PLACEHOLDER_FONT)) bad.add(`placeholder: brand ${b.name}: ${p} is still the scaffold placeholder "${v[0]}"; replace it with the family from the seed card (tokens/brands/${b.name}/seed.md)`);
        }
        const dropped = o.list.filter((x) => x.check === undefined).map((x) => x.role);
        for (const role of required) {
          if (dropped.includes(role)) {
            const keys = role.split('.'), leaf = keys.pop();
            delete at(m.doc, keys.join('.'))?.[leaf];
          } else if (at(m.doc, role)?.$value === undefined) bad.add(`required role: brand ${b.name}, mode ${m.id}: ${role} is missing${optOutHint(b, { role })}`);
        }
      }
      return [...bad];
    },

    /** Contrast of every declared pair in one resolved mode. `failed` takes the rows that fail, for a caller that words them itself. */
    contrast(b, m, failed) {
      const bad = [], rows = [];
      const outs = optOuts.get(`${b.name}/${m.id}`).filter((o) => o.check === 'contrast' && (o.mode === undefined || o.mode === m.id));
      for (const p of pairs.pairs) {
        const fg = m.tokens[p.role]?.value, bg = m.tokens[p.surface]?.value;
        if (!fg || !bg) continue; // a role this brand opted out of
        const where = `brand ${b.name}, mode ${m.id}: ${p.role} on ${p.surface}`;
        if (fg.colorSpace !== 'srgb' || bg.colorSpace !== 'srgb') { bad.push(`contrast: ${where} cannot be measured: only srgb colors are supported`); continue; }
        const ratio = contrastRatio(fg, bg), needs = pairs.required[p.kind];
        const optOut = outs.find((o) => o.role === undefined || (o.role === p.role && o.surface === p.surface));
        const pass = ratio >= needs;
        rows.push({ ...p, ratio, needs, pass, optOut });
        if (!pass && !optOut) bad.push(`contrast: ${where} is ${two(ratio)}:1, needs ${needs}:1 (${p.kind})${optOutHint(b, { check: 'contrast', role: p.role, surface: p.surface, mode: m.id })}`);
      }
      results.push({ brand: b.name, mode: m.id, rows });
      failed?.push(...rows.filter((r) => !r.pass && !r.optOut));
      return bad;
    },

    /** Keeps one mode's measured colored ground for the report. */
    ground(b, m, rows) { grounds.push({ brand: b.name, mode: m.id, rows }); },

    /**
     * Anti-default: a generated brand folder may not land on a Claude-default tell (tokens/checks/defaults.json).
     * An "always" tell fails on its own; a "co-occur" tell fails when the brand trips coOccur or more tells in all.
     * An anti-default opt-out with a reason waives one tell.
     */
    defaults(b) {
      // Only generated brands: a brand marks itself with $extensions.com.orrery.generated: true. Hand-made brands skip the check.
      const marker = ext(b.modes[0].doc).generated;
      if (marker !== undefined && typeof marker !== 'boolean') return [`anti-default: brand ${b.name}: $extensions.com.orrery.generated must be true or false`];
      if (marker !== true) return [];
      const hits = defaultTells(b, defaults);
      const ids = [...new Set(hits.map((h) => h.tell.id))];
      const waived = new Set(b.modes.flatMap((m) => optOuts.get(`${b.name}/${m.id}`) ?? []).filter((o) => o.check === 'anti-default').map((o) => o.tell));
      const bad = [];
      for (const h of hits) {
        if (h.unread) { bad.push(`anti-default: brand ${b.name}: ${h.tell.id}: ${h.where} is in color space ${h.unread}, which the check cannot read; write it in srgb, display-p3, oklch or another space tokens/lib/checks.mjs converts`); continue; }
        if (waived.has(h.tell.id) || (h.tell.fails === 'co-occur' && ids.length < defaults.coOccur)) continue;
        const why = `${h.tell.kind === 'ground' ? 'inside ' : ''}${h.tell.label} (${tellRule(h.tell)})`;
        const also = h.tell.fails === 'co-occur' ? `, and the brand trips ${ids.length} default tells (${ids.join(', ')})` : '';
        bad.push(`anti-default: brand ${b.name}: ${h.tell.id}: ${h.where} is ${h.measured}, ${why}${also}. Pick outside tokens/checks/defaults.json (npm run brand:seed draws a direction)${optOutHint(b, { check: 'anti-default', tell: h.tell.id })}`);
      }
      return bad;
    },

    /** The generated report: every opt-out in force and every pair's measured ratio, per brand and mode. */
    report() {
      const L = ['# Token checks', '', 'Generated by npm run tokens:build from tokens/. Do not edit.', '', '## Opt-outs', ''];
      const names = [...new Set(results.map((r) => r.brand))];
      const outs = names.flatMap((brand) => {
        const seen = new Map();
        for (const [k, list] of optOuts) if (k.startsWith(`${brand}/`)) for (const o of list) seen.set(o.label, o.reason);
        return [...seen].map(([label, reason]) => `- brand ${brand}: ${label}: ${reason}`);
      });
      L.push(...(outs.length ? outs : ['None.']), '', `## Contrast (WCAG 2.2 AA: ${Object.entries(pairs.required).map(([k, v]) => `${k} ${v}:1`).join(', ')})`);
      for (const brand of names) {
        const modes = results.filter((r) => r.brand === brand);
        L.push('', `### Brand ${brand}`, '', `| Role | On | Kind | Needs | ${modes.map((r) => r.mode).join(' | ')} |`, `| --- | --- | --- | --- | ${modes.map(() => '---').join(' | ')} |`);
        for (const p of pairs.pairs) {
          const cells = modes.map((r) => {
            const row = r.rows.find((x) => x.role === p.role && x.surface === p.surface);
            if (!row) return 'opted out';
            return `${two(row.ratio)}${row.pass ? '' : ' FAILS, opted out'}`;
          });
          L.push(`| ${p.role} | ${p.surface} | ${p.kind} | ${pairs.required[p.kind]} | ${cells.join(' | ')} |`);
        }
      }
      if (grounds.length) {
        L.push('', '## Colored ground (data-ground="accent")', '', 'The roles tokens/lib/ground.mjs works out for a solid block of the accent. Each ratio is the least of the states named: at rest, then with the kit\'s hover and press amounts over the surface.');
        for (const brand of [...new Set(grounds.map((g) => g.brand))]) {
          const modes = grounds.filter((g) => g.brand === brand);
          L.push('', `### Brand ${brand}`, '', `| Role | On | Kind | Needs | States | ${modes.map((g) => g.mode).join(' | ')} |`, `| --- | --- | --- | --- | --- | ${modes.map(() => '---').join(' | ')} |`);
          modes[0].rows.forEach((p, i) => L.push(`| ${p.role} | ${p.surface} | ${p.kind} | ${p.needs} | ${p.states.join(', ')} | ${modes.map((g) => `${two(g.rows[i].ratio)}${g.rows[i].ratio >= p.needs ? '' : ' FAILS, opted out'}`).join(' | ')} |`));
        }
      }
      return L.join('\n') + '\n';
    },
  };
}
