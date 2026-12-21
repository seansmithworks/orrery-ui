// checkTree(tree, catalog) validates a screen-as-data tree against kit/catalog.json.
// The catalog rules mirror eval/lib/scorers.mjs `catalog` (which reads TSX); this reads JSON.
// CLI: node gen/check.mjs <file.json>   exits 0 when valid, 1 otherwise, one JSON error per line.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

export const RULES = {
  R1: 'type is a catalog component or part',
  R2: 'every prop is in the catalog and its value is valid',
  R3: 'required props and required parts are present',
  R4: 'a part sits inside the parent its catalog entry names',
  R5: 'no function, element or code-like prop; chart accessors are data field names',
  R6: 'action uses an allowed verb',
  R7: 'at most one primary Button per tree',
  R8: 'no value that is a literal colour or size, no className or style; text may mention one',
  R9: 'nesting is at most 32 levels deep',
  R10: 'a tree holds at most 2000 nodes',
  R11: 'a Figure change in percent mode is a fraction, at most 500% either way',
  R12: 'a URL prop is a relative reference; a link may also be an https:// address',
};
export const MAX_DEPTH = 32;
export const MAX_NODES = 2000;
// 500%: real growth figures fit, and an absolute change (-81) or a whole percent (-12) written as a fraction does not.
export const MAX_FRACTION_CHANGE = 5;
export const ACTION_VERBS = ['send', 'copy', 'retry'];
export const MAX_URL_LENGTH = 2048;

const COLOUR_LITERAL = /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([^)]*\))$/i;
const SIZE_LITERAL = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|vh|vw|pt)$/i;
const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\(/i;
// One way to read a digit run, so a long run with no unit fails in linear time.
const SIZE = /(?:^|[^\w.-])-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|em|vh|vw|pt)\b/i;
// kit/catalog.json says Table.Row sits inside Body only, but its description and golden example also put it in Head.
const ALSO_INSIDE = { 'Table.Row': ['Head'] };
const ACCESSORS = ['x', 'y'];
const CHARTS = ['LineChart', 'BarChart'];
// A prop with an enum (or an enum branch) is constrained, so a colour or size anywhere in it is a styling attempt.
// A prop without one holds free text for a person to read; text may mention a colour or size, so only a value that IS one is refused.
const constrained = (def) => Boolean(def.enum || def.anyOf?.some(constrained));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Every value an error message quotes goes through here, so no input can make a message long.
const SHOWN = 80;
const MAX_PATH = 400;
const MAX_MESSAGE = 1200;
const show = (v) => {
  if (typeof v === 'string') return JSON.stringify(v.length > SHOWN ? `${v.slice(0, SHOWN)}…` : v);
  const t = JSON.stringify(v) ?? String(v);
  return t.length > SHOWN ? `${t.slice(0, SHOWN)}…` : t;
};
const list = (a) => a.map(show).join(', ');

// R12. A prop the catalog marks "format": "uri-reference" holds an address; "x-loads": true means the browser fetches it on render (an image).
// Decided the way the URL parser reads it: drop leading and trailing C0 control and space, drop tab and newline anywhere,
// then anything that starts like a scheme IS one. No scheme names are listed. Every step is a linear scan or an anchored match.
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const HTTPS = /^https:\/\/([^/?#]*)/i;
const ENTITY = /&(?:colon|tab|newline|sol|bsol|#\d+|#x[0-9a-f]+);/i;
const trimC0 = (s) => {
  let a = 0;
  let b = s.length;
  while (a < b && s.charCodeAt(a) <= 0x20) a++;
  while (b > a && s.charCodeAt(b - 1) <= 0x20) b--;
  return s.slice(a, b);
};
const normalise = (s) => trimC0(s).replace(/[\t\n\r]/g, '');
// Relative: not empty, no scheme, and no two leading slashes of either kind (a browser reads those as a host).
const isRelative = (s) => s !== '' && !SCHEME.test(s) && !/^[/\\]{2}/.test(s);
// Returns null when the value is allowed, else a short reason.
export function urlProblem(value, { link }) {
  if (value.length > MAX_URL_LENGTH) return 'too long';
  const v = normalise(value);
  if (v === '') return 'empty';
  if (isRelative(v)) {
    // A browser never decodes %3A or an entity into a scheme, but a value that would become one if something downstream did is refused too.
    if (ENTITY.test(v)) return 'entity';
    let d = v;
    try { d = decodeURIComponent(v); } catch { /* malformed escape: a browser leaves it as written */ }
    return d === v || isRelative(normalise(d)) ? null : 'encoded';
  }
  if (!link) return 'remote';
  const m = HTTPS.exec(v);
  if (!m) return 'scheme';
  if (m[1] === '' || /[@\\\s]/.test(m[1]) || v.includes('\\')) return 'authority';
  return null;
}

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function allTypes(comps) {
  const out = [];
  for (const [name, e] of comps) {
    if (e.parts) for (const p of Object.keys(e.parts)) out.push(`${name}.${p}`);
    else out.push(name);
  }
  return out;
}

function closeMatches(type, types) {
  // No catalog name is near a very long string, and edit distance is quadratic in its length.
  if (type.length > 64) return [];
  const t = type.toLowerCase();
  return types
    .map((n) => ({ n, s: n.toLowerCase().includes(t) || t.includes(n.toLowerCase().split('.')[0]) ? 0 : distance(t, n.toLowerCase()) }))
    .filter((x) => x.s <= Math.max(2, Math.floor(t.length / 3)))
    .sort((a, b) => a.s - b.s)
    .slice(0, 4)
    .map((x) => x.n);
}

const matches = (schema, v) => {
  if (schema.anyOf) return schema.anyOf.some((b) => matches(b, v));
  if (schema.enum) return schema.enum.includes(v);
  if (schema.type === 'string') return typeof v === 'string';
  if (schema.type === 'number') return Number.isFinite(v);
  if (schema.type === 'boolean') return typeof v === 'boolean';
  if (schema.type === 'object') return isObj(v);
  return true;
};
const describe = (schema) => schema.anyOf ? schema.anyOf.map(describe).join(' or ') : schema.enum ? `one of ${list(schema.enum)}` : (schema.type ?? schema['x-type'] ?? 'a value');

export function checkTree(tree, catalog) {
  const components = catalog.components ?? catalog;
  // Own-property lookups only: Maps built from the catalog once, so inherited Object.prototype members never resolve.
  const comps = new Map(Object.entries(components));
  const errors = [];
  // The last line of defence on size: a key or path can be long too, so every error is clipped here.
  const clip = (t, n) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const err = (p, rule, message) => errors.push({ path: clip(p, MAX_PATH), rule, message: clip(message, MAX_MESSAGE) });
  const types = allTypes(comps);
  let primaries = 0;

  if (!isObj(tree) || typeof tree.brand !== 'string' || !tree.brand || !isObj(tree.root)) {
    err('$', 'R1', 'The tree must be an object { "brand": string, "root": node } with a non-empty brand and one root node.');
    return { ok: false, errors };
  }

  const walk = (node, p, ancestors, depth, push) => {
    if (typeof node === 'string') {
      if (COLOUR_LITERAL.test(node.trim())) err(p, 'R8', `String ${show(node)} at ${p} is a literal colour; use an enum value or leave it out so brand tokens apply.`);
      return;
    }
    if (depth > MAX_DEPTH && isObj(node)) return err(p, 'R9', `Node at ${p} is nested ${depth} levels deep; a tree may nest at most ${MAX_DEPTH} levels, so flatten it.`);
    if (!isObj(node)) return err(p, 'R1', `Node at ${p} must be an object { type, props?, children?, text?, action? } or a string; got ${Array.isArray(node) ? 'an array' : typeof node}.`);
    for (const k of Object.keys(node)) if (!['type', 'props', 'children', 'text', 'action'].includes(k)) err(`${p}.${k}`, 'R2', `Node key "${k}" at ${p}.${k} is not allowed; use only type, props, children, text, action.`);

    const type = node.type;
    const [name, part] = typeof type === 'string' ? type.split('.') : [];
    const entry = comps.get(name);
    let spec;
    let ok = false;
    if (typeof type !== 'string' || !entry) {
      const near = typeof type === 'string' ? closeMatches(type, types) : [];
      err(`${p}.type`, 'R1', `Unknown type ${show(type)} at ${p}.type; ${near.length ? `close matches: ${near.join(', ')}` : 'no close match in the catalog'}; top-level types are ${Object.keys(components).join(', ')}.`);
    } else if (part) {
      spec = entry.parts && Object.hasOwn(entry.parts, part) ? entry.parts[part] : undefined;
      if (!spec) err(`${p}.type`, 'R1', `"${type}" at ${p}.type is not a part; ${entry.parts ? `${name} has parts ${Object.keys(entry.parts).map((x) => `${name}.${x}`).join(', ')}` : `${name} has no parts, use "${name}"`}.`);
      else ok = true;
    } else if (entry.parts) {
      err(`${p}.type`, 'R1', `"${name}" at ${p}.type is a compound component; use one of its parts: ${Object.keys(entry.parts).map((x) => `${name}.${x}`).join(', ')}.`);
    } else {
      spec = entry;
      ok = true;
    }

    const kids = node.children === undefined ? [] : node.children;
    if (node.children !== undefined && !Array.isArray(node.children)) err(`${p}.children`, 'R2', `children at ${p}.children must be an array of nodes or strings.`);
    if (node.text !== undefined && typeof node.text !== 'string') err(`${p}.text`, 'R2', `text at ${p}.text must be a string.`);
    else if (typeof node.text === 'string' && COLOUR_LITERAL.test(node.text.trim())) err(`${p}.text`, 'R8', `text at ${p}.text is a literal colour (${show(node.text)}); use an enum value or leave it out so brand tokens apply.`);

    if (node.action !== undefined) {
      const m = typeof node.action === 'string' ? /^([a-z]+):(.+)$/.exec(node.action) : null;
      if (!m || !ACTION_VERBS.includes(m[1])) err(`${p}.action`, 'R6', `action at ${p}.action must be "verb:payload" with verb one of ${list(ACTION_VERBS)}; got ${show(node.action)}.`);
    }

    if (ok) {
      const props = isObj(node.props) ? node.props : {};
      if (node.props !== undefined && !isObj(node.props)) err(`${p}.props`, 'R2', `props at ${p}.props must be an object.`);
      const defs = new Map(Object.entries(spec.props?.properties ?? {}));
      const has = (o, k) => Object.hasOwn(o, k);
      const hasContent = (Array.isArray(kids) && kids.length > 0) || typeof node.text === 'string';

      if (part && spec.inside) {
        const parents = [...String(spec.inside).split(',').map((s) => s.trim()), ...(has(ALSO_INSIDE, type) ? ALSO_INSIDE[type] : [])];
        if (!ancestors.some((a) => parents.some((q) => a === `${name}.${q}`))) err(`${p}.type`, 'R4', `"${type}" at ${p}.type must sit inside ${parents.map((q) => `${name}.${q}`).join(' or ')}.`);
      }

      for (const [key, val] of Object.entries(props)) {
        const pp = `${p}.props.${key}`;
        if (key === 'className' || key === 'style') { err(pp, 'R8', `Prop "${key}" at ${pp} is not allowed; styling comes from brand tokens, so remove it.`); continue; }
        if (/^aria-/.test(key)) continue;
        const def = defs.get(key);
        if (!def) { err(pp, 'R2', `Unknown prop "${key}" at ${pp} on ${type}; allowed props: ${[...defs.keys()].join(', ') || '(none)'}.`); continue; }
        const xt = def['x-type'];
        if (typeof val === 'function' || xt === 'element') { err(pp, 'R5', `Prop "${key}" at ${pp} takes ${xt === 'element' ? 'a React element' : 'a function'}, which a tree cannot hold; remove it.`); continue; }
        if (xt === 'function') {
          if (CHARTS.includes(name) && ACCESSORS.includes(key)) {
            if (typeof val !== 'string') err(pp, 'R5', `Chart accessor "${key}" at ${pp} must be a field-name string that exists in every row of data.`);
            else if (Array.isArray(props.data) && props.data.length && !props.data.every(isObj)) err(pp, 'R5', `Chart accessor "${key}" at ${pp} needs data to be an array of objects; some rows of data at ${p}.props.data are not objects.`);
            else if (Array.isArray(props.data) && props.data.length && !props.data.every((r) => has(r, val))) {
              const fields = [...new Set(props.data.flatMap((r) => Object.keys(r)))];
              err(pp, 'R5', `Chart accessor "${key}" at ${pp} is ${show(val)}, which is missing from some data rows; use one of the fields ${list(fields)}.`);
            }
          } else err(pp, 'R5', `Prop "${key}" at ${pp} takes a function, which a tree cannot hold; remove it.`);
          continue;
        }
        if (xt === 'node') {
          if (typeof val !== 'string' && typeof val !== 'number') err(pp, 'R2', `Prop "${key}" at ${pp} must be a string or number; put richer content in children.`);
        } else if (xt === 'object') {
          if (key === 'data' ? !(Array.isArray(val) && (name === 'Sparkline' ? val.every((n) => typeof n === 'number') : val.every(isObj))) : !(isObj(val) || Array.isArray(val))) err(pp, 'R2', `Prop "${key}" at ${pp} must be ${key === 'data' ? (name === 'Sparkline' ? 'an array of numbers' : 'an array of row objects') : 'plain JSON data'}.`);
        } else if (!matches(def, val)) {
          err(pp, 'R2', `Prop "${key}" at ${pp} is ${show(val)}; it must be ${describe(def)}.`);
        }
        if (def.format === 'uri-reference' && typeof val === 'string') {
          const bad = urlProblem(val, { link: !def['x-loads'] });
          if (bad) {
            const shown = show(val);
            err(pp, 'R12', `Prop "${key}" at ${pp} is ${shown}; ${def['x-loads'] ? 'images take a relative path such as img/chart.png' : 'links take a relative path such as /orders/12 or an https:// address with a host and no user name'}.`);
          }
        }
        // Not a catalog constraint: the schema cannot say "unless changeAs is number", and the message is advice for Figure.
        if (name === 'Figure' && key === 'change' && typeof val === 'number' && (isObj(props.changeFormat) ? props.changeFormat.style === 'percent' : props.changeAs !== 'number') && Math.abs(val) > MAX_FRACTION_CHANGE) {
          const drawn = `${val < 0 ? '-' : '+'}${Math.abs(val * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
          err(pp, 'R11', `Figure change is a fraction (0.042 draws +4.2%); ${val} would draw ${drawn}. Divide by 100 for a percent, or set changeAs: "number" for an absolute change.`);
        }
        if (typeof val === 'string' && (constrained(def) ? COLOUR.test(val) || SIZE.test(val) : COLOUR_LITERAL.test(val.trim()) || SIZE_LITERAL.test(val.trim()))) err(pp, 'R8', `Prop "${key}" at ${pp} holds a literal colour or size (${show(val)}); use an enum value or leave it out so brand tokens apply.`);
      }

      for (const req of spec.props?.required ?? []) {
        if (has(props, req) || (req === 'children' && hasContent)) continue;
        if (!(spec.passthrough && !defs.has(req))) err(`${p}.props`, 'R3', `${type} at ${p} is missing required ${req === 'children' ? 'content (children or text)' : `prop "${req}"`}.`);
      }
      const alts = spec.props?.anyOf;
      if (alts && !alts.some((x) => (x.required ?? []).every((r) => has(props, r)))) err(`${p}.props`, 'R3', `${type} at ${p} needs one of these prop sets: ${alts.map((x) => (x.required ?? []).join(' + ')).join(' | ')}.`);

      if (name === 'Button' && !part && props.variant === 'primary') {
        primaries++;
        if (primaries === 2) err(`${p}.props.variant`, 'R7', `A second primary Button at ${p}.props.variant; a tree may hold one, so set this one to "secondary" or "quiet".`);
      }

      if (part && entry.requiredParts?.[0] === part) {
        const used = new Set();
        const todo = Array.isArray(kids) ? [...kids] : [];
        while (todo.length) {
          const n = todo.pop();
          if (!isObj(n)) continue;
          if (typeof n.type === 'string' && n.type.startsWith(`${name}.`)) used.add(n.type.split('.')[1]);
          if (Array.isArray(n.children)) for (const c of n.children) todo.push(c);
        }
        for (const req of entry.requiredParts) if (req !== part && !used.has(req)) err(p, 'R3', `${type} at ${p} needs a ${name}.${req} part inside it; required parts are ${entry.requiredParts.map((x) => `${name}.${x}`).join(', ')}.`);
      }
    }

    if (Array.isArray(kids)) {
      const next = typeof type === 'string' ? [...ancestors, type] : ancestors;
      for (let i = kids.length - 1; i >= 0; i--) push(kids[i], `${p}.children[${i}]`, next, depth + 1);
    }
  };

  // Explicit stack, so nesting depth never overflows the call stack; children are pushed reversed to keep document order.
  // Size first: nothing below may meet a tree larger than MAX_NODES.
  let count = 0;
  const sized = [tree.root];
  while (sized.length && count <= MAX_NODES) {
    const n = sized.pop();
    count++;
    if (isObj(n) && Array.isArray(n.children)) for (const c of n.children) { if (sized.length > MAX_NODES) break; sized.push(c); }
  }
  if (count > MAX_NODES) {
    err('$.root', 'R10', `The tree holds more than ${MAX_NODES} nodes; a screen may hold at most ${MAX_NODES}, so show fewer items or summarise.`);
    return { ok: false, errors };
  }

  const stack = [[tree.root, '$.root', [], 1]];
  const push = (n, p, a, d) => stack.push([n, p, a, d]);
  while (stack.length) walk(...stack.pop(), push);
  return { ok: errors.length === 0, errors };
}

// Node-only code stays inside functions and the CLI guard, and node:url is a default import (Vite turns a named import
// of an externalized module into a top-level property read that throws), so a browser bundle can import checkTree.
export const loadCatalog = () => JSON.parse(fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)), '../kit/catalog.json'), 'utf8'));

if (import.meta.url.startsWith('file:') && process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node gen/check.mjs <file.json>'); process.exit(2); }
  let tree;
  try { tree = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(JSON.stringify({ path: '$', rule: 'R1', message: `File is not valid JSON: ${e.message}.` })); process.exit(1); }
  const { ok, errors } = checkTree(tree, loadCatalog());
  for (const e of errors) console.log(JSON.stringify(e));
  process.exit(ok ? 0 : 1);
}
