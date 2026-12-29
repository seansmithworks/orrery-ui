#!/usr/bin/env node
// node tokens/rules/check-source.mjs [--brand <name>] [--only <rule-id>[,<rule-id>...]] <file-or-dir>...   (npm run rules:check -- <paths>)
// Source-level rules for the kit and the package CSS. Prints `file:line rule-id message` per violation, exits 1 if any.
// JS, TS, JSX and TSX are parsed with the repo's TypeScript (a devDependency; parse only, no program, no type checking), and the rules
// walk the syntax tree. A file TypeScript cannot parse is a `parse-error` finding, never a silent pass. CSS and HTML are still text
// scanned: the CSS reader splits on { } ; and tracks parentheses and strings. Every rule takes the paths it is given and nothing else.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

let ts;
try {
  ts = (await import('@typescript/typescript6')).default;
} catch (e) {
  console.error(`rules:check: cannot load the typescript package (${e.code ?? e.message}); the JS, TS and TSX rules need it. Install dev dependencies (npm ci) and run again.`);
  process.exit(2);
}

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CSS_EXT = ['.css'];
const JS_EXT = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];
const HTML_EXT = ['.html', '.htm'];
const JSX_EXT = ['.tsx', '.jsx'];
const STYLE_EXT = [...CSS_EXT, ...HTML_EXT, ...JSX_EXT];
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'generated']);

// The escape, CSS only (a CSS file or a <style> block): `/* orrery-allow: <rule-id> <reason> */` on one line, directly before the
// declaration it excuses. It covers every finding of that rule within that one declaration. Markers stack, one per rule. A marker with an
// unknown rule id, with no reason (a word of 3+ letters), or that excuses nothing is itself a finding. JSX has no escape: move the value
// into CSS or pass it as a custom property.
export const ALLOWABLE = ['literal-color', 'literal-spacing', 'space-scale', 'edge-band'];
const ALLOW = /orrery-allow:\s*([\w-]+)[ \t]*(.*?)\s*(?:\*\/)?\s*$/;

// ---- CSS reader. Rules with their declarations; comments blanked (newlines kept) so line numbers hold.
// A comment `/* orrery-control */` directly before a selector marks that rule as an interactive control;
// `/* orrery-hit-area: pseudo */` beside it says a pseudo-element supplies the real hit area, so the rule's own box may be small.
// `/* orrery-code */` directly before a selector marks that rule's elements as code-like (literal code, hashes, paths, commands).
// `start` is the line the text begins on (an HTML <style> block passes its own). `within` is the prelude of every block around the rule.
// Nested CSS is resolved: `&` and a nested selector are written out from the parent's, and an at-rule nested in a rule is that rule again,
// its markers included, inside the at-rule (`.a { @media (x) { color: y } }` reads as `@media (x) { .a { color: y } }`).
const isAt = (selector) => selector.startsWith('@');
/** A nested selector list written out in full: one member for every parent and child pair, or the parent as :is() when that is many. */
function nested(parent, selector) {
  const kids = splitTop(selector, ','), all = splitTop(parent, ',');
  const parents = all.length * kids.length > 64 ? [`:is(${parent})`] : all;
  return kids.flatMap((kid) => parents.map((p) => (kid.includes('&') ? kid.replaceAll('&', () => p) : `${p} ${kid}`))).join(', ');
}
export function parseCss(text, start = 1) {
  const rules = [], stack = [];
  const fresh = () => ({ control: false, pseudo: false, code: false });
  let line = start, buf = '', bufLine = start, paren = 0, marker = fresh(), allows = [];
  const orphans = [];
  const top = () => stack[stack.length - 1];
  const flush = () => {
    const m = /^\s*([^:\s][^:]*?)\s*:\s*([\s\S]*?)\s*$/.exec(buf);
    if (m && top()) top().decls.push({ prop: m[1].toLowerCase(), value: m[2].replace(/\s*!\s*important$/i, ''), line: bufLine, allows });
    if (buf.trim()) allows = [];
    buf = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2) === -1 ? text.length : text.indexOf('*/', i + 2) + 2;
      const body = text.slice(i, end);
      if (!buf.trim() && /orrery-control/.test(body)) marker.control = true;
      if (!buf.trim() && /orrery-hit-area:\s*pseudo/.test(body)) marker.pseudo = true;
      if (!buf.trim() && /orrery-code\b/.test(body)) marker.code = true;
      const al = !buf.trim() && !body.includes('\n') ? ALLOW.exec(body) : null;
      if (al) allows.push({ rule: al[1], reason: al[2].trim(), line });
      for (const c of body) { if (c === '\n') { line++; if (buf.trim()) buf += '\n'; } }
      if (buf.trim()) buf += ' ';
      i = end - 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== ch && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      if (!buf.trim()) bufLine = line;
      buf += text.slice(i, j + 1);
      i = j;
      continue;
    }
    if (ch === '\n') line++;
    if (!buf.trim() && !/\s/.test(ch)) bufLine = line;
    if (ch === '(') paren++;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    if (paren === 0 && ch === '{') {
      const prelude = buf.trim(), around = top() && !isAt(top().selector) ? top() : null, same = around && isAt(prelude) ? around : null;
      const selector = same ? same.selector : around ? nested(around.selector, prelude) : prelude;
      const rule = { selector, prelude, line: bufLine, control: marker.control || !!same?.control, hitAreaPseudo: marker.pseudo || !!same?.hitAreaPseudo, code: marker.code || !!same?.code, decls: [], within: [...stack.map((r) => r.prelude), ...(same ? [prelude] : [])] };
      rules.push(rule);
      stack.push(rule);
      buf = '';
      marker = fresh();
      orphans.push(...allows);
      allows = [];
    } else if (paren === 0 && ch === '}') {
      flush();
      stack.pop();
      marker = fresh();
      orphans.push(...allows);
      allows = [];
    } else if (paren === 0 && ch === ';') {
      flush();
      marker = fresh();
      orphans.push(...allows);
      allows = [];
    } else buf += ch;
  }
  orphans.push(...allows);
  rules.orphans = orphans;
  return rules;
}

/** The index of the `)` that closes the `(` at `open`, or the end of the text. */
function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return text.length;
}
/**
 * A relative color that takes its color from the role it names: `oklch(from var(--caution) 0.96 c h)`. At least one channel, before the
 * alpha's slash, is a keyword read from the role; `rgb(from var(--page) 255 0 0)` names a role and draws a literal. `args` starts at the `(`.
 */
function takesFromRole(args) {
  const role = /^\(\s*from\s+var(?=\(\s*--)/.exec(args);
  if (!role) return false;
  const rest = args.slice(closing(args, role[0].length) + 1, closing(args, 0));
  let depth = 0, slash = rest.length;
  for (let i = 0; i < slash; i++) {
    if (rest[i] === '(') depth++;
    else if (rest[i] === ')') depth--;
    else if (rest[i] === '/' && depth === 0) slash = i; // a slash inside calc() divides
  }
  return /(?<![\w-])[abcghlrswxyz](?![\w-])/i.test(rest.slice(0, slash));
}

// ---- Values: literals found outside any var() fallback.
// A fallback is everything after the first top-level comma inside var(...), at any depth below it.
function scanValue(value, onToken) {
  const stack = [];
  const inFallback = () => stack.some((f) => f.fn === 'var' && f.fallback);
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '"' || ch === "'") { // a string is never a color or a length
      let j = i + 1;
      while (j < value.length && value[j] !== ch) j += value[j] === '\\' ? 2 : 1;
      i = j;
    } else if (ch === '(') {
      const fn = /([a-zA-Z-]+)$/.exec(value.slice(0, i))?.[1].toLowerCase() ?? '';
      if (fn === 'url') { i = value.indexOf(')', i) === -1 ? value.length : value.indexOf(')', i); continue; }
      stack.push({ fn, fallback: false });
      if (!inFallback() && !takesFromRole(value.slice(i))) onToken({ kind: 'function', text: fn, index: i - fn.length });
    } else if (ch === ')') stack.pop();
    else if (ch === ',') { const t = stack[stack.length - 1]; if (t?.fn === 'var') t.fallback = true; }
    else if (!inFallback()) {
      const rest = value.slice(i);
      const hex = /^#[0-9a-fA-F]{3,8}\b/.exec(rest);
      const word = /^-{0,2}[a-zA-Z][a-zA-Z0-9-]*/.exec(rest);
      const px = /^(\d*\.?\d+)px\b/.exec(rest);
      const em = /^(\d*\.?\d+)r?em\b/.exec(rest);
      const prev = value[i - 1] ?? ' ';
      const negative = prev === '-' && !/[\w.)-]/.test(value[i - 2] ?? ' ');
      const isFunction = word && value[i + word[0].length] === '(';
      if (hex) { onToken({ kind: 'hex', text: hex[0], index: i }); i += hex[0].length - 1; }
      else if (word && !isFunction && !/[\w.-]/.test(prev)) { onToken({ kind: 'word', text: word[0], index: i }); i += word[0].length - 1; }
      else if (px && (negative || !/[\w.-]/.test(prev))) { onToken({ kind: 'px', text: px[0], px: parseFloat(px[1]), index: i }); i += px[0].length - 1; }
      else if (em && (negative || !/[\w.-]/.test(prev))) { onToken({ kind: 'em', text: em[0], index: i }); i += em[0].length - 1; }
      else if (word) i += word[0].length - 1;
    }
  }
}

const COLOR_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color']);
const NAMED = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan ' +
  'darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet ' +
  'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush ' +
  'lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen ' +
  'linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace ' +
  'olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen ' +
  'seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen').split(' '));
// CSS system colors (Canvas, ButtonText, ...). They count as literals, but inside @media (forced-colors: active), where they are the
// person's own palette and the only colors a browser keeps.
const SYSTEM = new Set('canvas canvastext linktext visitedtext activetext buttonface buttontext buttonborder field fieldtext highlight highlighttext selecteditem selecteditemtext mark marktext graytext accentcolor accentcolortext'.split(' '));
// Properties whose value can be a color. A named color is only looked for there, so `animation-name: red` is not a finding.
const COLOR_PROPS = /^(--[\w-]+|color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|box-shadow|text-shadow|filter|backdrop-filter|caret-color|accent-color|column-rule(-color)?|text-decoration(-color)?|text-emphasis-color|scrollbar-color|mask(-[a-z-]+)?)$/;

const RADIUS_PROP = /^(border-radius|border-(top|bottom)-(left|right)-radius|border-(start|end)-(start|end)-radius)$/;
const SPACE_PROP = /^(padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left|outline-offset|(padding|margin|inset|scroll-padding|scroll-margin)-(top|right|bottom|left|block|inline)(-(start|end))?|scroll-padding|scroll-margin)$/;
// px values of the space and radius scales, read from the committed token output so this rule never keeps its own copy.
function scaleValues() {
  const css = fs.readFileSync(path.join(REPO, 'tokens/generated/css/orrery.css'), 'utf8');
  const scales = { space: new Map(), radius: new Map() };
  for (const m of css.matchAll(/^\s*--((space|radius)-[\w-]+):\s*(\d*\.?\d+)px;/gm)) if (!scales[m[2]].has(Number(m[3]))) scales[m[2]].set(Number(m[3]), m[1]);
  return scales;
}
const RADIUS_SEGMENTS = ['radius', 'radii'];
const SPACE_SEGMENTS = ['pad', 'padding', 'gap', 'gutter', 'margin', 'space', 'spacing', 'inset', 'offset', 'indent'];
const NOT_SPACE = /(?:^|-)(?:letter|word|line)-spac(?:e|ing)(?:-|$)/; // type's own spacing, never a step of the space scale
const customScale = (prop, scales) => {
  if (NOT_SPACE.test(prop)) return null;
  const seg = prop.slice(2).split('-');
  return seg.some((x) => RADIUS_SEGMENTS.includes(x)) ? scales.radius : seg.some((x) => SPACE_SEGMENTS.includes(x)) ? scales.space : null;
};
// Which scale a property reads from, or null. A custom property is only read when its NAME says spacing or radius: it reads the radius
// scale when a hyphen-separated segment of the name is radius or radii, the space scale for pad, padding, gap, gutter, margin, space, spacing, inset, offset or indent, and is skipped otherwise;
// letter-spacing, word-spacing and line-spacing are type's.
const scaleFor = (prop, scales) => (SPACE_PROP.test(prop) ? scales.space : RADIUS_PROP.test(prop) ? scales.radius : prop.startsWith('--') ? customScale(prop, scales) : null);

const declKey = (d) => `${d.line}:${d.prop}`;
const lineAt = (d, t) => d.line + (d.value.slice(0, t.index).match(/\n/g)?.length ?? 0);
const FORCED = /^@media\s*\(\s*forced-colors\s*:\s*active\s*\)$/i;
/** Color findings for one declaration: [{ line, message }]. `d` is { prop, value, line }; forced: it sits in a forced-colors block. */
function colorFindings(d, forced = false) {
  const out = [];
  scanValue(d.value, (t) => {
    const named = t.kind === 'word' && COLOR_PROPS.test(d.prop) && (NAMED.has(t.text.toLowerCase()) || (!forced && SYSTEM.has(t.text.toLowerCase())));
    const what = t.kind === 'hex' ? t.text : t.kind === 'function' && COLOR_FUNCTIONS.has(t.text) ? `${t.text}()` : named ? t.text : null;
    if (what) out.push({ declKey: declKey(d), line: lineAt(d, t), message: `literal color ${what} in ${d.prop}: use a color role, with a ${t.kind === 'hex' ? 'hex' : 'literal'} only as a var() fallback` });
  });
  return out;
}
/** Spacing and radius findings for one declaration: a px value that a space or radius token already holds. */
function spacingFindings(d, scales) {
  const scale = scaleFor(d.prop, scales), out = [], seen = new Set();
  if (!scale) return out;
  scanValue(d.value, (t) => {
    if (t.kind !== 'px' || !scale.has(t.px)) return;
    const sign = d.value[t.index - 1] === '-' ? '-' : '';
    const v = { declKey: declKey(d), line: lineAt(d, t), message: `literal ${sign}${t.text} in ${d.prop}: use var(--${scale.get(t.px)})` };
    if (!seen.has(`${v.line} ${v.message}`)) { seen.add(`${v.line} ${v.message}`); out.push(v); }
  });
  return out;
}

// ---- Rules. Each takes (file, text, sf) and returns [{ line, message }]; sf is the parsed tree for a JS or TS file, else undefined.
// stylesOf (below) gives every rule the same view of a file: a CSS file, the <style> blocks and style attributes of an HTML page, and the
// <style> tags and inline styles of a JSX or TSX file. Literal colors and spacing in JSX inline styles have their own rule and message.
const written = (file, text, sf) => stylesOf(file, text, sf).filter((r) => !(sf && r.inline));
const literalColor = (file, text, sf) => written(file, text, sf).filter((r) => !r.exempt).flatMap((r) => r.decls.flatMap((d) => colorFindings(d, r.within?.some((w) => FORCED.test(w)))));
const literalSpacing = (file, text, sf) => { const scales = scaleValues(); return written(file, text, sf).flatMap((r) => r.decls).flatMap((d) => spacingFindings(d, scales)); };

// ---- JS, TS, JSX and TSX: the syntax tree. Walks are loops, not recursion, so deep nesting cannot overflow the stack.
const SCRIPT_KIND = { '.ts': 'TS', '.tsx': 'TSX', '.js': 'JS', '.jsx': 'JSX', '.mjs': 'JS', '.cjs': 'JS' };
const PARSE_ERROR = 'could not be parsed; source rules were not applied to this file';
/** { sf } for a file TypeScript parses cleanly; { error: line } for a syntax error, or for a parser that gave up (a stack overflow). */
function parseScript(file, text) {
  let sf;
  try {
    sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind[SCRIPT_KIND[path.extname(file)]]);
  } catch (e) {
    if (e instanceof RangeError) return { error: 1 };
    throw e;
  }
  const first = sf.parseDiagnostics[0];
  return first ? { error: lineOf(sf, first.start) } : { sf };
}
const lineOf = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
/** Every node of the tree, in source order. */
function* nodes(sf) {
  const stack = [sf];
  while (stack.length) {
    const node = stack.pop();
    yield node;
    const kids = [];
    ts.forEachChild(node, (c) => { kids.push(c); });
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
}
/** Every comment in the file, as TypeScript's comment ranges: the trivia before each token. JSX text is text, not trivia. */
function comments(sf) {
  const found = new Map(), stack = [sf];
  while (stack.length) {
    const node = stack.pop();
    if (ts.isJSDoc(node)) continue; // its comment is also the trivia of the token after it
    if (node.kind >= ts.SyntaxKind.FirstNode) {
      const kids = node.getChildren(sf);
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    } else if (node.kind !== ts.SyntaxKind.JsxText) {
      for (const r of [...(ts.getTrailingCommentRanges(sf.text, node.pos) ?? []), ...(ts.getLeadingCommentRanges(sf.text, node.pos) ?? [])]) found.set(r.pos, r);
    }
  }
  return [...found.values()].sort((a, b) => a.pos - b.pos);
}

// Inline styles: object literals in the JSX attributes style, animate, initial, exit, whileHover and whileTap (not transition).
// There is no escape in JSX: move the value into CSS (where orrery-allow exists) or pass it as a custom property (keys starting -- are never read).
// What is read: a JSX attribute with exactly one of those names (not `data-style`, not a plain assignment), whose value is an object literal,
// or an object literal inside parentheses, an `as` or `satisfies` cast, a ternary branch, a && / || / ?? side, an array element or a call
// argument. Each key: value pair (an identifier or string key) is checked like a CSS declaration (camelCase becomes kebab-case).
// A value is read when it is a string, a number (or a negated one), a template string (its ${} parts dropped), an array of those,
// a ternary or a parenthesised expression of those, or a side of && / || / ??.
// An identifier, a member of one (styles.card), a spread and a call are followed when the file itself holds the object: a const set to an
// object literal, a property of one, or a function whose result is one.
// Not read: a name the file imports or declares twice; values computed by a call; computed keys; a cast of a single value; nested objects
// (transition inside animate, which literal-timing reads); transform and translate offsets; color literals in TS outside these attributes.
const INLINE_ATTRS = new Set(['style', 'animate', 'initial', 'exit', 'whileHover', 'whileTap']);
const LOGICAL = new Set([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);
const isLogical = (e) => ts.isBinaryExpression(e) && LOGICAL.has(e.operatorToken.kind);
const unwrap = (e) => { while (e && (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e))) e = e.expression; return e; };
/** name -> the expression a const holds, or the result of a function, for every name the file declares once. Cached per tree. */
const DECLARED = new WeakMap();
function declared(sf) {
  if (DECLARED.has(sf)) return DECLARED.get(sf);
  const seen = new Map();
  const result = (fn) => {
    if (!fn.body) return undefined;
    if (!ts.isBlock(fn.body)) return fn.body;
    const last = fn.body.statements[fn.body.statements.length - 1];
    return last && ts.isReturnStatement(last) ? last.expression : undefined;
  };
  const add = (name, value) => seen.set(name, seen.has(name) ? null : value);
  for (const node of nodes(sf)) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const v = unwrap(node.initializer), isConst = !!(node.parent.flags & ts.NodeFlags.Const);
      add(node.name.text, !v || !isConst ? null : ts.isArrowFunction(v) || ts.isFunctionExpression(v) ? { result: result(v) } : { value: v });
    } else if (ts.isFunctionDeclaration(node) && node.name) add(node.name.text, { result: result(node) });
    else if ((ts.isParameter(node) || ts.isBindingElement(node)) && ts.isIdentifier(node.name)) add(node.name.text, null);
  }
  DECLARED.set(sf, seen);
  return seen;
}
const propertyNamed = (obj, name) => obj.properties.find((p) => ts.isPropertyAssignment(p) && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === name);
/** The object expression a name, a member or a call stands for in this file, or undefined. */
function follow(e, sf) {
  const names = declared(sf);
  if (ts.isIdentifier(e)) return names.get(e.text)?.value;
  if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) return names.get(e.expression.text)?.result;
  const key = ts.isPropertyAccessExpression(e) ? e.name.text : ts.isElementAccessExpression(e) && ts.isStringLiteral(e.argumentExpression) ? e.argumentExpression.text : null;
  const obj = key !== null && ts.isIdentifier(e.expression) ? unwrap(names.get(e.expression.text)?.value) : undefined;
  return obj && ts.isObjectLiteralExpression(obj) ? propertyNamed(obj, key)?.initializer : undefined;
}
/** The object literals an attribute value holds, in source order, the ones it spreads included. */
function objectsIn(expr, sf) {
  const found = new Set(), todo = [expr], followed = new Set();
  const chase = (e) => { const to = follow(e, sf); if (to && !followed.has(to)) { followed.add(to); todo.push(to); } };
  while (todo.length) {
    const e = todo.pop();
    if (ts.isObjectLiteralExpression(e)) {
      found.add(e);
      for (const p of [...e.properties].reverse()) if (ts.isSpreadAssignment(p)) todo.push(p.expression);
    } else if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) todo.push(e.expression);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenFalse, e.whenTrue);
    else if (isLogical(e)) todo.push(e.right, e.left);
    else if (ts.isArrayLiteralExpression(e)) todo.push(...[...e.elements].reverse());
    else if (ts.isCallExpression(e)) { chase(e); todo.push(...[...e.arguments].reverse()); }
    else chase(e);
  }
  return [...found];
}
/** What a ternary, &&, || or ?? comes to when `answer(condition)` says whether its condition holds; any other expression is itself. */
function chosen(expr, sf, answer) {
  let e = unwrap(expr);
  while (ts.isConditionalExpression(e) || isLogical(e)) {
    let asked = unwrap(ts.isConditionalExpression(e) ? e.condition : e.left), not = false;
    while (ts.isPrefixUnaryExpression(asked) && asked.operator === ts.SyntaxKind.ExclamationToken) { asked = unwrap(asked.operand); not = !not; }
    const holds = answer(flat(asked.getText(sf))) !== not;
    if (ts.isConditionalExpression(e)) e = holds ? e.whenTrue : e.whenFalse;
    else e = holds === (e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) ? e.right : e.left;
    e = unwrap(e);
  }
  return e;
}
/** Every CSS string this rule can read out of a value expression, in source order. With `answer`, only the ones one branch gives, 0 included. */
function literals(expr, sf, answer) {
  const out = [], todo = [expr];
  while (todo.length) {
    const e = answer ? chosen(todo.pop(), sf, answer) : todo.pop();
    if (ts.isParenthesizedExpression(e)) todo.push(e.expression);
    else if (ts.isArrayLiteralExpression(e)) todo.push(...[...e.elements].reverse());
    else if (isLogical(e)) todo.push(e.right, e.left);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenFalse, e.whenTrue);
    else if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) out.push(e.text);
    else if (ts.isTemplateExpression(e)) out.push([e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(' '));
    else {
      const negated = ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand);
      const num = negated ? `-${e.operand.getText(sf)}` : ts.isNumericLiteral(e) ? e.getText(sf) : null;
      if (num && /^-?\d*\.?\d+$/.test(num) && (answer || Number(num) !== 0)) out.push(`${num}px`);
    }
  }
  return out;
}
// Properties whose bare number is not a length in React.
const UNITLESS = new Set(['line-height', 'opacity', 'font-weight', 'z-index', 'flex', 'flex-grow', 'flex-shrink', 'order', 'scale', 'zoom', 'grid-column', 'grid-row', '-webkit-line-clamp', 'line-clamp']);
/** The style attributes of a file: [{ tag, attrs, objects }], one per attribute that holds an object literal the file can show. */
function inlineObjects(sf) {
  const out = [];
  for (const node of nodes(sf)) {
    if (!ts.isJsxAttribute(node) || !ts.isIdentifier(node.name) || !INLINE_ATTRS.has(node.name.text)) continue;
    const expr = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
    if (!expr) continue;
    const open = node.parent.parent;
    out.push({ tag: open.tagName.getText(sf), attrs: node.parent.properties, name: node.name.text, line: lineOf(sf, node.getStart(sf)), objects: objectsIn(expr, sf), expr });
  }
  return out;
}
/** An object literal's CSS declarations: [{ prop, value, line }], a key with two possible values giving two. */
const declsOf = (obj, sf) => propertyDecls(obj.properties, sf);
function propertyDecls(properties, sf, answer) {
  const out = [];
  for (const p of properties) {
    if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) continue;
    const key = p.name.text;
    if (key.startsWith('--')) continue; // a custom property is how a value gets from component code into CSS
    const prop = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^(webkit|moz)-/, '-$1-');
    const line = lineOf(sf, p.name.getStart(sf));
    for (const value of literals(p.initializer, sf, answer)) out.push({ prop, value: UNITLESS.has(prop) ? value.replace(/^(-?[\d.]+)px$/, '$1') : value, line, allows: [], node: p });
  }
  return out;
}
/** The declarations a style attribute sets on one branch, in the order they apply, a spread where it stands. */
function declsUnder(expr, sf, answer) {
  const out = [], todo = [expr], followed = new Set();
  while (todo.length) {
    const next = todo.pop();
    if (ts.isPropertyAssignment(next)) { out.push(...propertyDecls([next], sf, answer)); continue; }
    const e = chosen(ts.isSpreadAssignment(next) ? next.expression : next, sf, answer);
    if (ts.isObjectLiteralExpression(e)) todo.push(...e.properties.filter((p) => ts.isPropertyAssignment(p) || ts.isSpreadAssignment(p)).reverse());
    else if (ts.isArrayLiteralExpression(e)) todo.push(...[...e.elements].reverse());
    else {
      if (ts.isCallExpression(e)) todo.push(...[...e.arguments].reverse());
      const to = follow(e, sf);
      if (to && !followed.has(to)) { followed.add(to); todo.push(to); }
    }
  }
  return out;
}
const MAX_BRANCHES = 256;
/** An inline rule written once per answer to its conditions, so what one branch sets never hides the other; any other rule is itself. A
 * condition written twice is one condition, and `!on` is `on` the other way round. After 256 branches the rest are not judged. */
function branchesOf(rule, sf) {
  if (!rule.expr) return [rule];
  const out = [], trail = []; // the answers so far, in the order the conditions are met; the last yes turns to no for the next branch
  do {
    const asked = new Map();
    const answer = (condition) => {
      if (!asked.has(condition)) asked.set(condition, (trail[asked.size] ??= { holds: true }).holds);
      return asked.get(condition);
    };
    out.push({ ...rule, decls: declsUnder(rule.expr, sf, answer) });
    while (trail.length && !trail[trail.length - 1].holds) trail.pop();
    if (trail.length) trail[trail.length - 1].holds = false;
  } while (trail.length && out.length < MAX_BRANCHES);
  return out;
}
function inlineStyle(file, text, sf) {
  const scales = scaleValues(), objects = new Set(inlineObjects(sf).flatMap((a) => a.objects)), out = [];
  for (const d of [...objects].flatMap((o) => declsOf(o, sf))) for (const v of [...colorFindings(d), ...spacingFindings(d, scales)]) out.push({ line: v.line, message: `inline style: ${v.message}; move it into CSS or pass it as a custom property` });
  // JSX has no escape marker: one found in a comment (a JSX comment {/* */} included) is a finding
  for (const c of comments(sf)) {
    for (const m of text.slice(c.pos, c.end).matchAll(/orrery-allow:\s*[a-z]+(?:-[a-z]+)+\b/g)) out.push({ line: lineOf(sf, c.pos + m.index), message: 'orrery-allow is CSS-only; move the value into CSS' });
  }
  return out;
}

const HIT_FLOOR = 44;
const SIZE_PROP = /^(min-height|height|min-width|width)$/;
function controlMinSize(file, text) {
  const out = [];
  for (const rule of parseCss(text)) {
    if (!rule.control || rule.hitAreaPseudo) continue;
    for (const d of rule.decls) {
      if (!SIZE_PROP.test(d.prop)) continue;
      const m = /^(\d*\.?\d+)px$/.exec(d.value.trim());
      if (m && parseFloat(m[1]) < HIT_FLOOR) out.push({ line: d.line, message: `${d.prop}: ${d.value.trim()} on control ${rule.selector}; the hit target floor is ${HIT_FLOOR}px` });
    }
  }
  return out;
}

// ---- Type. DESIGN.md, Foundations, Type: two font tokens, sizes a type role uses, each with its own line height.
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);
const isCssWide = (v) => CSS_WIDE.has(v.trim().toLowerCase());
// Font token names (font-sans, font-mono), read from the committed token output so this rule never keeps its own copy.
// The font tokens (--font-* in orrery.css, and --font-display in orrery.system.css) and the kit's font hooks (--kit-font-* in
// orrery.system.css, which alias a font token).
const fontTokens = () => new Set([
  ...[...fs.readFileSync(path.join(REPO, 'tokens/generated/css/orrery.css'), 'utf8').matchAll(/^\s*--(font-[\w-]+):/gm)].map((m) => m[1]),
  ...[...fs.readFileSync(path.join(REPO, 'tokens/generated/css/orrery.system.css'), 'utf8').matchAll(/^\s*--(font-[\w-]+):/gm)].map((m) => m[1]),
  ...[...fs.readFileSync(path.join(REPO, 'tokens/generated/css/orrery.system.css'), 'utf8').matchAll(/^\s*--(kit-font-[\w-]+):/gm)].map((m) => m[1]),
]);
// The type steps the roles use (title 44, lead 25, ... data 12-5), read from each role's fontSize in the token source.
function roleSteps() {
  const doc = JSON.parse(fs.readFileSync(path.join(REPO, 'tokens/base/roles.tokens.json'), 'utf8'));
  const steps = new Set();
  for (const [g, group] of Object.entries(doc.type ?? {})) {
    if (g.startsWith('$')) continue;
    for (const [k, role] of Object.entries(group)) {
      const m = !k.startsWith('$') && /^\{type\.size\.([\w-]+)\}$/.exec(role?.$value?.fontSize ?? '');
      if (m) steps.add(m[1]);
    }
  }
  return steps;
}
// The hero steps: a type.size token in the system scales marked $extensions.com.orrery.hero (display). One per page; the source
// check reads one file at a time, so it allows one rule per file.
function heroSteps() {
  const doc = JSON.parse(fs.readFileSync(path.join(REPO, 'tokens/base/scales.tokens.json'), 'utf8'));
  return new Set(Object.entries(doc.type?.size ?? {}).filter(([k, t]) => !k.startsWith('$') && t?.$extensions?.['com.orrery']?.hero).map(([k]) => k));
}
const SIZE_VAR = /^var\(\s*--type-size-([\w-]+)\s*\)$/;
const LINE_VAR = /^var\(\s*--type-line-height-([\w-]+)\s*\)$/;
// A kit step hook, kit.step-<name>, is a size and its line height too, --kit-size-<name> and --kit-line-<name>; systemGate holds
// each one to a step in every brand, so here only the name is asked. The build works out seven more: typed (read, or 16px where read is less), and four that hold a step to what a phone fits: figure-l-narrow and page-l-mid (44px), page-narrow-least (30px) and amount (heading, or 22px); and the two under figure-l and figure-l-narrow, for a number that runs out of room: figure-l-less and figure-l-narrow-less.
const KIT_SIZE_VAR = /^var\(\s*--kit-size-([\w-]+)\s*\)$/;
const KIT_LINE_VAR = /^var\(\s*--kit-line-([\w-]+)\s*\)$/;
const kitSteps = () => new Set(['typed', 'figure-l-narrow', 'page-l-mid', 'page-narrow-least', 'amount', 'figure-l-less', 'figure-l-narrow-less', ...Object.keys(JSON.parse(fs.readFileSync(path.join(REPO, 'tokens/base/kit.tokens.json'), 'utf8')).kit).filter((k) => k.startsWith('step-')).map((k) => k.slice('step-'.length))]);
// The step a value names, as the two custom property names of its pair: { size, line }.
const sizePair = (v) => { const t = SIZE_VAR.exec(v)?.[1], k = KIT_SIZE_VAR.exec(v)?.[1]; return t ? { size: `--type-size-${t}`, line: `--type-line-height-${t}` } : k ? { size: `--kit-size-${k}`, line: `--kit-line-${k}` } : null; };
const linePair = (v) => { const t = LINE_VAR.exec(v)?.[1], k = KIT_LINE_VAR.exec(v)?.[1]; return t ? { size: `--type-size-${t}`, line: `--type-line-height-${t}` } : k ? { size: `--kit-size-${k}`, line: `--kit-line-${k}` } : null; };

function fontFamilyToken(file, text, sf) {
  const fonts = fontTokens(), out = [];
  const tokens = [...fonts].map((f) => `var(--${f})`).join(' or ');
  for (const d of stylesOf(file, text, sf).flatMap((r) => r.decls)) {
    const v = d.value.trim();
    if (d.prop === 'font' && !isCssWide(v)) out.push({ line: d.line, message: `font: ${v}: the font shorthand sets a family and a size by hand; use font-family: ${tokens} and a type size with its line height` });
    if (d.prop !== 'font-family' || isCssWide(v)) continue;
    const m = /^var\(\s*--([\w-]+)\s*\)$/.exec(v);
    if (m && fonts.has(m[1])) continue;
    out.push({ line: d.line, message: m ? `font-family: ${v}: --${m[1]} is not a font token; use ${tokens}` : `font-family: ${v}: use ${tokens}, never a named face, a generic family, a literal stack or a fallback` });
  }
  return out;
}

function typeRoleSize(file, text, sf) {
  const steps = roleSteps(), heroes = heroSteps(), out = [];
  const list = [...steps].sort((a, b) => parseFloat(a.replace('-', '.')) - parseFloat(b.replace('-', '.'))).concat([...heroes].map((h) => `${h} (one hero per page)`)).join(', ');
  // The hero step is one use per page: the first rule's selector that sets it; the same selector again (a media query) is the same use.
  let hero = null;
  for (const rule of stylesOf(file, text, sf)) for (const d of rule.decls) {
    const v = d.value.trim();
    if (d.prop !== 'font-size' || isCssWide(v)) continue;
    const hook = KIT_SIZE_VAR.exec(v)?.[1];
    if (hook) {
      const known = kitSteps();
      if (!known.has(hook)) out.push({ line: d.line, message: `font-size: ${v}: there is no kit.step-${hook}; use var(--kit-size-<name>) with ${[...known].join(', ')}` });
      continue;
    }
    const m = SIZE_VAR.exec(v);
    if (!m) out.push({ line: d.line, message: `font-size: ${v}: pick a type role's size, var(--type-size-<step>) for a step a role uses (${list})` });
    else if (heroes.has(m[1])) {
      hero ??= rule.selector;
      if (rule.selector !== hero) out.push({ line: d.line, message: `font-size: ${v} in ${rule.selector}: the hero step is one use per page, and ${hero} already takes it` });
    } else if (!steps.has(m[1])) out.push({ line: d.line, message: `font-size: ${v}: no type role uses step ${m[1]}; components use only the role steps (${list})` });
  }
  return out;
}

function typeLineHeightPair(file, text, sf) {
  const out = [];
  for (const rule of stylesOf(file, text, sf)) {
    const sizes = rule.decls.filter((d) => d.prop === 'font-size' && !isCssWide(d.value));
    const lines = rule.decls.filter((d) => d.prop === 'line-height' && !isCssWide(d.value));
    for (const d of sizes) {
      const pair = sizePair(d.value.trim());
      if (pair && !lines.some((l) => linePair(l.value.trim())?.line === pair.line)) out.push({ line: d.line, message: `font-size: var(${pair.size}) in ${rule.selector} has no line-height: var(${pair.line}) beside it in the same rule` });
    }
    for (const d of lines) {
      const pair = linePair(d.value.trim());
      if (!pair) out.push({ line: d.line, message: `line-height: ${d.value.trim()} in ${rule.selector} is set by hand; use var(--type-line-height-<step>) beside the matching var(--type-size-<step>)` });
      else if (!sizes.some((z) => sizePair(z.value.trim())?.size === pair.size)) out.push({ line: d.line, message: `line-height: var(${pair.line}) in ${rule.selector} has no font-size: var(${pair.size}) beside it in the same rule` });
    }
  }
  return out;
}

// Em dash, U+2014. The Artifact checker has no em dash rule in code (artifact/SKILL.md lists none either), so this is the only definition:
// the character, its HTML entities and its escapes, anywhere outside a comment.
const EM_DASH = /—|&mdash;|&#0*8212;|&#x0*2014;|\\u\{?0*2014\}?|\\0*2014(?![0-9a-fA-F])/gi;
const emDashMessage = (what) => `em dash (${what}): write it with a comma, colon, period or parentheses`;
// CSS and HTML: comments blanked (newlines kept) so line numbers hold. CSS strings are tracked so a /* inside one is not a comment;
// a ' or " glued to the end of a word (Don't) is text, one after whitespace, an operator or a bracket opens a string.
function blankComments(text, ext) {
  let out = '', i = 0, quote = null;
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  const html = HTML_EXT.includes(ext);
  while (i < text.length) {
    const two = text.slice(i, i + 2), ch = text[i];
    if (quote) {
      if (ch === '\\') { out += text.slice(i, i + 2); i += 2; continue; }
      if (ch === quote || ch === '\n') quote = null;
      out += ch; i++;
    } else if (two === '/*') {
      const end = text.indexOf('*/', i + 2) === -1 ? text.length : text.indexOf('*/', i + 2) + 2;
      out += blank(text.slice(i, end)); i = end;
    } else if (html && text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i) === -1 ? text.length : text.indexOf('-->', i) + 3;
      out += blank(text.slice(i, end)); i = end;
    } else {
      if (!html && (ch === '"' || ch === "'") && !/[A-Za-z0-9]/.test(text[i - 1] ?? ' ')) quote = ch;
      out += ch; i++;
    }
  }
  return out;
}
// JS and TS: the text of every string, template piece, JSX text (attribute strings are strings) and regex literal. Comments are trivia,
// never nodes, so they are never read. The source text is matched, so entities and escapes count; the cooked value is checked too.
const TEXT_KINDS = new Set(['StringLiteral', 'NoSubstitutionTemplateLiteral', 'TemplateHead', 'TemplateMiddle', 'TemplateTail', 'JsxText', 'RegularExpressionLiteral'].map((k) => ts.SyntaxKind[k]));
function emDash(file, text, sf) {
  const out = [];
  if (!sf) {
    blankComments(text, path.extname(file)).split('\n').forEach((l, i) => {
      for (const m of l.matchAll(EM_DASH)) out.push({ line: i + 1, message: emDashMessage(m[0]) });
    });
    return out;
  }
  for (const node of nodes(sf)) {
    if (!TEXT_KINDS.has(node.kind)) continue;
    const start = node.getStart(sf), found = [...text.slice(start, node.end).matchAll(EM_DASH)];
    for (const m of found) out.push({ line: lineOf(sf, start + m.index), message: emDashMessage(m[0]) });
    if (!found.length && node.text.includes('—')) out.push({ line: lineOf(sf, start), message: emDashMessage('—') });
  }
  return out;
}

// ---- Accent (house). DESIGN.md, House style: the accent marks the focus ring and the primary button fill, nothing else.
// var(--accent) and var(--accent-line) appear only in outline or outline-color, or in a primary button rule: a selector holding [data-variant="primary"] (the
// kit) or .os-button (the Artifact page's one button); the kit's selected
// and highlight hooks read --selected and --on-selected, which a brand may set to its accent. A highlight may read the chosen fill and
// text of kit/control.css instead: a share of --selected, which this rule holds it to.
const ACCENT_READ = /var\(\s*--accent(-line)?\s*[,)]/;
// In the kit, what draws a line reads --accent-line: the fill may be too pale to be seen. The kit has no exception.
const ACCENT_FILL = /var\(\s*--accent\s*[,)]/, DRAWS_A_LINE = /^(outline|border|box-shadow)/;
function accentUse(file, text, sf) {
  const out = [];
  const kit = path.relative(REPO, path.resolve(file)).startsWith(`kit${path.sep}`);
  for (const rule of stylesOf(file, text, sf)) {
    const primary = /\[data-variant="primary"\]|\.os-button(?![\w-])/.test(rule.selector);
    for (const d of rule.decls) {
      const v = d.value.trim();
      if (ACCENT_READ.test(v) && d.prop !== 'outline' && d.prop !== 'outline-color' && !primary) out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: the accent marks only the focus outline and the primary button fill; read --selected for a selected or highlighted state` });
      else if (kit && DRAWS_A_LINE.test(d.prop) && ACCENT_FILL.test(v)) out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: a ring, outline or border is drawn in var(--accent-line)` });
      if (/^--orr-chosen-fill$/.test(d.prop) && !/^color-mix\(\s*in srgb,\s*var\(--selected\)/.test(v)) out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: mix it from var(--selected)` });
      if (d.prop === '--orr-highlight-fill' && v === 'var(--orr-chosen-fill)') continue;
      if (d.prop === '--orr-highlight-text' && v === 'var(--orr-chosen-text)') continue;
      if (/^--orr-(selected|highlight)-fill$/.test(d.prop) && v !== 'var(--selected)') out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: use var(--selected)` });
      if (/^--orr-(selected-mark|highlight-text)$/.test(d.prop) && v !== 'var(--on-selected)') out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: use var(--on-selected)` });
    }
  }
  return out;
}

// ---- One view of the styles in a file. Each entry is a CSS rule: { selector, line, decls, within, inline?, tag?, codeLike?, exempt? }.
// CSS: every rule. HTML: the rules of each <style> block, then each element's style attribute as a rule of its own. JSX and TSX: the rules
// of each <style> tag whose text is a string or template this file holds, then each inline style object. Markup a script builds is not read.
// The parts of a page whose text is not markup, whichever opens first: a <style> in a comment or a script's string is not a style.
const NOT_MARKUP = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|title)\b[^>]*>([\s\S]*?)(?:<\/\1\s*>|$)/gi;
const styleBlocks = (text) => [...text.matchAll(NOT_MARKUP)].filter((m) => m[1]?.toLowerCase() === 'style').map((m) => {
  const at = m.index + m[0].indexOf('>') + 1;
  return { css: m[2], line: text.slice(0, at).split('\n').length };
});
/** A page's elements and text: comments, scripts and styles blanked, newlines kept so line numbers hold. */
const markup = (text) => text.replace(NOT_MARKUP, (m) => m.replace(/[^\n]/g, ' '));
// An Artifact page carries the head that artifact/head.py writes: the token definitions and type role classes, then bundle.css, the one
// place those values are literal. In a block with head.py's opening comment, everything up to the bundle.css comment is that head, and
// after it a rule that bundle.css holds word for word. Everything else in the block is the page's own.
const HEAD_MARK = /\/\*\s*Orrery Artifact: generated by head\.py/, BUNDLE_MARK = /\/\*\s*bundle\.css\s*\*\//;
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const ruleKey = (r) => [...r.within, r.selector, ...r.decls.map((d) => `${d.prop}:${d.value}`)].map(flat).join('|');
let bundleRules;
function pageRules(text) {
  return styleBlocks(text).flatMap((b) => {
    const rules = parseCss(b.css, b.line);
    if (!HEAD_MARK.test(b.css)) return rules;
    bundleRules ??= new Set(parseCss(fs.readFileSync(path.join(REPO, 'artifact/snapshot/bundle.css'), 'utf8')).map(ruleKey));
    const cut = b.css.search(BUNDLE_MARK);
    const from = cut === -1 ? b.line : b.line + b.css.slice(0, cut).split('\n').length - 1;
    return rules.filter((r) => r.line > from && !bundleRules.has(ruleKey(r)));
  });
}
const attrOf = (attrs, name) => { const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(attrs); return m ? m[2] ?? m[3] : null; };
const styleDecls = (style, line) => parseCss(`a{${style.replace(/&quot;/g, '"')}}`, line).flatMap((r) => r.decls);
/** Each element of an HTML page that has a style attribute, as a rule. `exempt` follows data-orrery-exempt down to its descendants. */
function styleAttributes(text) {
  const out = [], stack = [];
  const body = markup(text);
  let line = 1, at = 0;
  for (const m of body.matchAll(/<(\/?)([a-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    for (; at < m.index; at++) if (body[at] === '\n') line++;
    const tag = m[2].toLowerCase();
    if (m[1]) { const i = stack.map((f) => f.tag).lastIndexOf(tag); if (i !== -1) stack.length = i; continue; }
    const exempt = !!stack[stack.length - 1]?.exempt || /\b(literal-values|token-colors)\b/.test(attrOf(m[3], 'data-orrery-exempt') ?? '');
    const style = attrOf(m[3], 'style');
    if (style) out.push({ selector: `a <${tag}> style attribute`, line, within: [], inline: true, tag, codeLike: /\bdata-code\b/.test(m[3]), exempt, decls: styleDecls(style, line) });
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push({ tag, exempt });
  }
  return out;
}
/** A string or template as CSS text: its ${} parts blanked where they stand, newlines kept so line numbers hold. */
function cssText(e, sf) {
  const from = e.getStart(sf) + 1;
  let css = '', at = from;
  for (const span of e.templateSpans ?? []) {
    css += sf.text.slice(at, span.expression.pos - 2);
    at = span.literal.getStart(sf) + 1;
    css += sf.text.slice(span.expression.pos - 2, at).replace(/[^\n]/g, ' ');
  }
  return css + sf.text.slice(at, e.end - 1);
}
/** The strings and templates an expression can stand for in this file: itself, a ternary or logical side, or what a name is set to. */
function textsIn(expr, sf) {
  const found = new Set(), todo = [expr], seen = new Set();
  while (todo.length) {
    const e = unwrap(todo.pop());
    if (!e || seen.has(e)) continue;
    seen.add(e);
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)) found.add(e);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenFalse, e.whenTrue);
    else if (isLogical(e)) todo.push(e.right, e.left);
    else todo.push(follow(e, sf));
  }
  return [...found];
}
/** The rules of each JSX <style> tag: its child, or the __html of its dangerouslySetInnerHTML, where this file holds the text. */
function styleTags(sf) {
  const texts = new Set();
  for (const node of nodes(sf)) {
    if (!(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) || node.tagName.getText(sf) !== 'style') continue;
    const kids = ts.isJsxElement(node.parent) ? node.parent.children.filter(ts.isJsxExpression).map((k) => k.expression) : [];
    const html = node.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'dangerouslySetInnerHTML')?.initializer;
    const inner = html && ts.isJsxExpression(html) && html.expression ? objectsIn(html.expression, sf).map((o) => propertyNamed(o, '__html')?.initializer) : [];
    for (const e of [...kids, ...inner]) if (e) for (const t of textsIn(e, sf)) texts.add(t);
  }
  return [...texts].flatMap((e) => parseCss(cssText(e, sf), lineOf(sf, e.getStart(sf))));
}
/** One rule per style attribute. An object that several tags share is read once per kind of tag, so it is one finding, not one per tag. */
function jsxStyles(sf) {
  const read = new Set();
  return inlineObjects(sf).flatMap((a) => {
    const codeLike = a.attrs.some((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'data-code');
    const key = [a.tag, codeLike, ...a.objects.map((o) => o.pos)].join(' ');
    if (!a.objects.length || read.has(key)) return [];
    read.add(key);
    return [{ selector: `<${a.tag}> inline style`, line: a.line, within: [], inline: true, tag: a.tag, codeLike, expr: a.expr, decls: a.objects.flatMap((o) => declsOf(o, sf)) }];
  });
}
function stylesOf(file, text, sf) {
  if (sf) return [...styleTags(sf), ...jsxStyles(sf)];
  return HTML_EXT.includes(path.extname(file)) ? [...pageRules(text), ...styleAttributes(text)] : parseCss(text);
}

// ---- Values behind a var(). A custom property the same file sets to one value is read through; a token is worth its px in orrery.css.
/** name -> value, or null when the file gives the name two different values. */
function varsOf(rules) {
  const vars = new Map();
  for (const d of rules.flatMap((r) => r.decls)) if (d.prop.startsWith('--')) vars.set(d.prop, vars.has(d.prop) && vars.get(d.prop) !== d.value ? null : d.value);
  return vars;
}
function resolve(value, vars) {
  let v = value;
  for (let i = 0; i < 5; i++) {
    const next = v.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (m, name) => vars.get(name) ?? m);
    if (next === v) break;
    v = next;
  }
  return v;
}
let tokenPx;
/** The px a length comes to: a px, rem or zero length, a px token, or a calc() that only multiplies one of those; else null. */
function pxOf(text) {
  tokenPx ??= new Map([...fs.readFileSync(path.join(REPO, 'tokens/generated/css/orrery.css'), 'utf8').matchAll(/^\s*(--[\w-]+):\s*(\d*\.?\d+)px;/gm)].map((m) => [m[1], Number(m[2])]));
  let v = flat(text).replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (m, name) => (tokenPx.has(name) ? `${tokenPx.get(name)}px` : m));
  const calc = /^calc\((.*)\)$/.exec(v);
  if (calc) v = calc[1].trim();
  const parts = v.split(/\s*\*\s*/);
  let px = 1, lengths = 0;
  for (const part of parts) {
    const m = /^(-?\d*\.?\d+)(px|rem)?$/.exec(part);
    if (!m) return null;
    if (m[2]) lengths++;
    px *= Number(m[1]) * (m[2] === 'rem' ? 16 : 1);
  }
  return lengths === 1 || (parts.length === 1 && px === 0) ? px : null;
}
/** Splits a value or a selector list at a separator outside brackets: commas between shadows, spaces between the parts of a border. */
function splitTop(value, sep) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of value) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && (sep === ',' ? ch === ',' : /\s/.test(ch))) { out.push(cur); cur = ''; } else cur += ch;
  }
  return [...out, cur].map((x) => x.trim()).filter(Boolean);
}

// ---- Mono only for code (floor). The mono face is for literal code, hashes, file paths and commands. A font-family or font that reads
// --font-mono or --kit-font-mono, names monospace or ui-monospace, or reads a custom property the same file sets to one of those, fails
// unless every selector of its rule targets code, pre, kbd or samp, a class named code, or [data-code], or the rule is marked
// /* orrery-code */. Dates, counts, labels, metadata and headings use the data role: the brand's sans with tabular numerals. Inline styles
// count as a rule on their own tag; a component whose name ends in Code, Kbd, Pre or Samp is code.
const MONO = /var\(\s*--(?:kit-)?font-mono\s*[,)]|(?:^|[\s,"'])(?:ui-)?monospace(?:$|[\s,;"'])/i;
const CODE_ELEMENT = /(?:^|[\s>+~(,])(?:code|pre|kbd|samp)(?![\w-])|\[data-code\b|\.(?:[\w-]+(?:__|--))?code(?![\w-])/;
const CODE_TAG = /^(?:code|pre|kbd|samp)$|(?:Code|Kbd|Pre|Samp)$|^CodeBlock$/;
/** A value or selector with every call of a function `open` matches written as `to`, whatever is nested inside it. */
function dropCalls(text, open, to) {
  let out = '', i = 0;
  for (const m of text.matchAll(open)) {
    if (m.index < i) continue;
    out += text.slice(i, m.index) + to;
    let depth = 1;
    for (i = m.index + m[0].length; i < text.length && depth > 0; i++) depth += text[i] === '(' ? 1 : text[i] === ')' ? -1 : 0;
  }
  return out + text.slice(i);
}
/** What follows the last combinator of one selector. */
function subjectWithPseudo(selector) {
  let depth = 0, last = 0;
  const t = selector.trim();
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '(' || t[i] === '[') depth++;
    else if (t[i] === ')' || t[i] === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(t[i])) last = i + 1;
  }
  return t.slice(last);
}
/** The subject compound of each selector in a list: the part after the last combinator, pseudo-elements dropped, and :not() and :has(),
 * which name what the element is not or holds. */
const subjects = (selector) => splitTop(dropCalls(selector, /:(?:not|has)\(/gi, ''), ',').map((sel) => ` ${subjectWithPseudo(sel).replace(/::[\w-]+(\([^)]*\))?$/, '').trim()}`);
const monoMessage = (where) => `mono on ${where}: mono is for literal code, hashes, paths and commands only; set numbers, dates, labels, metadata and headings in the sans (the data role, with tabular numerals), or mark a code-like rule /* orrery-code */`;
function monoOutsideCode(file, text, sf) {
  const out = [], rules = stylesOf(file, text, sf), vars = varsOf(rules);
  for (const rule of rules) {
    if (rule.code || /^@/.test(rule.selector)) continue;
    if (rule.inline ? CODE_TAG.test(rule.tag) || rule.codeLike : subjects(rule.selector).every((s) => CODE_ELEMENT.test(s))) continue;
    for (const d of rule.decls) if ((d.prop === 'font-family' || d.prop === 'font') && MONO.test(resolve(d.value, vars))) out.push({ line: d.line, message: monoMessage(rule.selector) });
  }
  return out;
}

// ---- Space off the scale (floor). DESIGN.md, Foundations, Space: space comes only from --space-*. literal-spacing names the token for a px
// value the scale holds; this is the rest: a px, rem or em length in padding, margin or gap (or a custom property named for one) that is on
// no step, a rem that is on one (the message names the token), and a --space-* name that is no step. 0, percentages and viewport units pass,
// and so does 1px, the hairline overlap and the visually hidden -1px.
const GAP_PROP = /^(--(?:[\w-]+-)?(?:pad|padding|gap|gutter|margin|space|spacing)(?:-[\w-]+)?|(padding|margin)(-(top|right|bottom|left|block|inline)(-(start|end))?)?|gap|row-gap|column-gap)$/;
// A custom property of the file that is the whole of one part of the value is read through, unless its own name says space (it is checked
// where it is set) or offset (an inset is not on the scale), or it sets something else too: padding that follows an icon's width is no step.
function spaceScale(file, text, sf) {
  const scales = scaleValues(), { space } = scales, steps = new Set(space.values()), rules = stylesOf(file, text, sf), vars = varsOf(rules), out = [];
  const isGap = (prop) => GAP_PROP.test(prop) && !NOT_SPACE.test(prop), names = (v) => [...v.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
  const sizes = new Set(rules.flatMap((r) => r.decls).filter((d) => !d.prop.startsWith('--') && !isGap(d.prop)).flatMap((d) => names(d.value)));
  const held = new Map([...vars].filter(([name]) => !isGap(name) && !sizes.has(name) && !customScale(name, scales)));
  const list = [...space.values()].map((s) => s.slice(6)).join(', ');
  for (const d of rules.flatMap((r) => r.decls)) {
    for (const m of d.value.matchAll(/var\(\s*--(space-[\w-]+)\s*[,)]/g)) if (!steps.has(m[1]) && !vars.has(`--${m[1]}`)) out.push({ declKey: declKey(d), line: d.line, message: `var(--${m[1]}) in ${d.prop}: the space scale has no such step (${list})` });
    if (!isGap(d.prop)) continue;
    const read = (value, line) => scanValue(value, (t) => {
      if (t.kind !== 'px' && t.kind !== 'em') return;
      const rem = t.text.endsWith('rem') ? parseFloat(t.text) * 16 : null, px = t.px ?? rem;
      if (px !== null ? px <= 1 || (rem === null && space.has(px)) : parseFloat(t.text) === 0) return;
      const what = space.has(px) ? `is ${px}px, a step of the space scale; write it var(--${space.get(px)})` : `is not a step of the space scale; use var(--space-<step>) (${list})`;
      out.push({ declKey: declKey(d), line: line(t), message: `${d.prop}: ${flat(d.value)}: ${t.text} ${what}` });
    });
    read(d.value, (t) => lineAt(d, t));
    for (const part of splitTop(d.value, ' ')) if (/^var\([^()]*\)$/.test(part) && held.get(names(part)[0])) read(resolve(part, held), () => d.line);
  }
  return out;
}

// ---- Letter-spacing (floor). DESIGN.md, Foundations, Type: it comes from the tracking tokens, never set by hand.
function trackingToken(file, text, sf) {
  const doc = JSON.parse(fs.readFileSync(path.join(REPO, 'tokens/base/scales.tokens.json'), 'utf8'));
  const names = Object.keys(doc.tracking).filter((k) => !k.startsWith('$')), out = [];
  for (const rule of stylesOf(file, text, sf)) for (const d of rule.decls) {
    const v = d.value.trim();
    if (d.prop !== 'letter-spacing' || isCssWide(v) || names.includes(/^var\(\s*--([\w-]+)\s*\)$/.exec(v)?.[1])) continue;
    out.push({ line: d.line, message: `letter-spacing: ${v} in ${rule.selector} is set by hand; use ${names.map((n) => `var(--${n})`).join(', ')}, or on an Artifact page the type role's class` });
  }
  return out;
}

// ---- Labels stay whole (floor). DESIGN.md, Foundations, Type: labels, buttons and tabs are one line; they never wrap or truncate.
// Read by name: the selector's last class ends in tab, button, btn or label (submit-button, submitButton, and button--quiet, which is still
// the button), or its element is button or label; inline, the tag does. What :not() and :has() name is not the element.
const LABEL_SUBJECT = /(?:^|[\s>+~(,])(?:button|label)(?![\w-])|\.(?:(?:[\w-]*[-_])?(?:tab|button|btn|label)|[\w-]*(?:Tab|Button|Btn|Label))(?:--[\w-]+)?(?![\w-])|\[role=["']?(?:tab|button)["']?\]/;
const LABEL_TAG = /(?:^|\.)(?:button|label|\w*(?:Button|Tab|Label))$/;
function labelOneLine(file, text, sf) {
  const out = [];
  for (const rule of stylesOf(file, text, sf)) {
    if (rule.inline ? !LABEL_TAG.test(rule.tag) : !subjects(rule.selector).some((s) => LABEL_SUBJECT.test(s))) continue;
    for (const d of rule.decls) {
      const cut = (d.prop === 'text-overflow' && /ellipsis|["']/.test(d.value)) || (/^(-webkit-)?line-clamp$/.test(d.prop) && /^\s*\d/.test(d.value));
      if (cut) out.push({ line: d.line, message: `${d.prop}: ${d.value.trim()} on ${rule.selector}: a label, button or tab is one whole line, never cut; shorten the words or let the row scroll` });
    }
  }
  return out;
}

// ---- Text reads an ink (floor). The usage notes in tokens/base/roles.tokens.json give each color role its job: line, line-dashed and
// field-border are strokes, layer-1, layer-2 and the scale steps are fills, and contrast.pairs.json measures none of them as text. A
// separator glyph drawn by a pseudo-element and an svg are not text.
const NOT_INK = /^var\(\s*--(line|line-dashed|field-border|layer-1|layer-2|scale-[1-5])\s*(,[\s\S]*)?\)$/;
const DRAWN = /::?(before|after|marker)|(?:^|[\s>+~(,])(svg|path|hr|circle|rect|g)(?![\w-])/;
function textInkRole(file, text, sf) {
  const out = [], rules = stylesOf(file, text, sf), vars = varsOf(rules);
  for (const rule of rules) {
    if (rule.inline ? /^(svg|path|hr|circle|rect|g|Icon)$/.test(rule.tag) : splitTop(rule.selector, ',').every((s) => DRAWN.test(s))) continue;
    for (const d of rule.decls) {
      const m = d.prop === 'color' || d.prop === '-webkit-text-fill-color' ? NOT_INK.exec(resolve(d.value, vars).trim()) : null;
      if (m) out.push({ line: d.line, message: `${d.prop}: ${d.value.trim()} in ${rule.selector}: --${m[1]} is a ${/^(line|field)/.test(m[1]) ? 'stroke' : 'fill'}, not an ink, and its contrast as text is not measured; use --text or --text-muted` });
    }
  }
  return out;
}

// ---- Edge bands (floor). DESIGN.md, Foundations, Color: never mark a quote, callout, note or row with a side stripe. Four shapes:
// a left, right or inline border 2px or wider whose top and bottom are at most half as wide, or a hairline one in a status role or the
// accent; an inset shadow pushed sideways with no blur; a ::before or ::after 2 to 8px wide, absolutely placed against a side and running
// the height; a horizontal gradient, or a no-repeat background, that paints a strip that narrow. Widths are read through px tokens and the
// file's own custom properties; a width the file does not show (a brand's hook) is not judged, and a transparent stripe is none. Two equal
// sides are a frame, not a stripe, and a background drawn shorter than its box or repeated across it is a line or a pattern.
const BAND_MIN = 2, BAND_MAX = 8;
const TONE = /var\(\s*--(accent|positive|negative|caution)\s*[,)]/;
const COLOR_ROLE = /^var\(\s*--(page|layer-\d|line|line-strong|line-dashed|text|text-muted|accent|selected|field|field-border|floating|positive|negative|caution|scale-\d|on-[\w-]+)\s*[,)]/;
const isClear = (v) => /\btransparent\b/i.test(v) && !/color-mix|gradient/i.test(v);
const WIDTH_WORD = { thin: 1, medium: 3, thick: 5 };
const isStyle = (p) => /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/i.test(p);
const widthOf = (p) => (Object.hasOwn(WIDTH_WORD, p) ? WIDTH_WORD[p] : pxOf(p));
/** { width, color } of a border shorthand. No width is medium; `width` is null when it cannot be read. */
function borderOf(value) {
  const parts = splitTop(value, ' ');
  if (parts.some((p) => /^(none|hidden)$/i.test(p))) return { width: 0, color: '' };
  const width = parts.map(widthOf).find((w) => w !== null);
  const rest = parts.filter((p) => widthOf(p) === null && !isStyle(p));
  // Two unread parts are a width and a color; one var() is either, so nothing is claimed about it.
  const unread = rest.length > 1 || (rest.length === 1 && /^(calc|var)\(/.test(rest[0]) && !COLOR_ROLE.test(rest[0]));
  return { width: width ?? (unread ? null : parts.some(isStyle) ? WIDTH_WORD.medium : 0), color: rest.join(' ') };
}
/** The two sides a border property can set: physical and inline names both land on start or end; block names on top and bottom. */
const SIDES = { left: ['start'], right: ['end'], 'inline-start': ['start'], 'inline-end': ['end'], inline: ['start', 'end'], top: ['top'], bottom: ['bottom'], 'block-start': ['top'], 'block-end': ['bottom'], block: ['top', 'bottom'] };
function sideBands(rule, vars) {
  const side = { start: {}, end: {}, top: {}, bottom: {} }, out = [];
  const set = (names, v, line) => { for (const n of names) Object.assign(side[n], v, line ? { line } : {}); };
  for (const d of rule.decls) {
    const v = resolve(d.value, vars);
    const m = /^border(?:-(left|right|top|bottom|inline-start|inline-end|block-start|block-end|inline|block))?(?:-(width|color))?$/.exec(d.prop);
    if (!m) continue;
    const names = m[1] ? SIDES[m[1]] : ['start', 'end', 'top', 'bottom'], line = m[1] ? d : null;
    if (!m[2]) set(names, borderOf(v), line);
    else {
      const parts = splitTop(v, ' ');
      const four = m[1] ? names.map((_, i) => parts[i] ?? parts[0]) : [parts[3] ?? parts[1] ?? parts[0], parts[1] ?? parts[0], parts[0], parts[2] ?? parts[0]];
      names.forEach((n, i) => set([n], m[2] === 'width' ? { width: widthOf(four[i]) } : { color: four[i] }, line ?? (m[2] === 'width' && parts.length > 1 ? d : null)));
    }
  }
  const round = rule.decls.some((d) => d.prop === 'border-radius' && /50%|--radius-round|9999?px/.test(d.value));
  const { start, end } = side, even = start.width === end.width && flat(start.color ?? '') === flat(end.color ?? '');
  const empty = rule.decls.some((d) => /^(width|height|(inline|block)-size)$/.test(d.prop) && pxOf(d.value) === 0);
  const pointed = ['top', 'bottom'].some((n) => side[n].width >= (empty ? 1 : 4) && isClear(side[n].color ?? '')); // a triangle's clear sides
  if (even || pointed) return out;
  for (const n of ['start', 'end']) {
    const { width, color = '', line } = side[n];
    if (!line || isClear(color) || round) continue;
    const across = Math.max(side.top.width ?? 0, side.bottom.width ?? 0);
    const thick = width >= BAND_MIN && across <= width / 2;
    const toned = TONE.test(color) && width !== 0 && !TONE.test(side.top.color ?? '') && !TONE.test(side.bottom.color ?? '');
    if ((thick || toned) && !out.some(([d]) => d === line)) out.push([line, `${line.prop}: ${flat(line.value)}`]);
  }
  return out;
}
/** Whether a box-shadow has a bar down one side: an inset part moved sideways only, no blur, and no equal part on the other side. */
function insetBar(shadow) {
  const bars = splitTop(shadow, ',').flatMap((part) => {
    if (!/(^|\s)inset(\s|$)/.test(part) || isClear(part)) return [];
    const [x, y, blur = 0] = splitTop(part, ' ').map(pxOf).filter((n) => n !== null);
    return y === 0 && blur === 0 && (Math.abs(x) >= BAND_MIN || (x !== 0 && TONE.test(part))) ? [x] : [];
  });
  return bars.some((x) => !bars.includes(-x));
}
const inBand = (px) => px !== null && px >= BAND_MIN && px <= BAND_MAX;
function pseudoBar(rule, vars) {
  if (!/::?(before|after)\b/.test(rule.selector)) return null;
  const get = (p) => { const d = rule.decls.filter((x) => x.prop === p).pop(); return d && flat(resolve(d.value, vars)); };
  if (get('position') !== 'absolute') return null;
  const box = splitTop(get('inset') ?? '', ' ');
  const [t, r = t, b = t, l = r] = box;
  const block = splitTop(get('inset-block') ?? '', ' '), inline = splitTop(get('inset-inline') ?? '', ' ');
  const set = (v) => v !== undefined && v !== 'auto';
  const top = get('top') ?? get('inset-block-start') ?? block[0] ?? t, bottom = get('bottom') ?? get('inset-block-end') ?? block[1] ?? block[0] ?? b;
  const start = get('left') ?? get('inset-inline-start') ?? inline[0] ?? l, end = get('right') ?? get('inset-inline-end') ?? inline[1] ?? inline[0] ?? r;
  const tall = (set(top) && set(bottom)) || /^100%$/.test(get('height') ?? get('block-size') ?? '');
  const width = rule.decls.filter((d) => d.prop === 'width' || d.prop === 'inline-size').pop();
  const atSide = [start, end].some((x) => set(x) && Math.abs(pxOf(x) ?? 99) <= 1);
  const paint = get('background') ?? get('background-color');
  return tall && atSide && width && inBand(pxOf(resolve(width.value, vars))) && paint && !/^(none|transparent)$/.test(paint) && !fades(paint) ? width : null;
}
/** The px widths of the solid bands a horizontal gradient draws from either side: `X 4px, transparent 0`, `transparent calc(100% - 4px), X 0`. */
function hardBands(args) {
  const found = [], stops = splitTop(args, ',').map((s) => splitTop(s, ' ')), isClearStop = (i) => /^transparent$/i.test(stops[i]?.[0] ?? '');
  const at = (t) => (t === undefined ? null : /^0%$/.test(t) ? 0 : pxOf(t)), far = (t) => at(/^calc\(\s*100% - (.+)\)$/.exec(t ?? '')?.[1]);
  let last, from = 0; // the furthest stop so far, and where the band it ends began
  stops.forEach(([, ...places], i) => places.forEach((t, j) => {
    const px = at(t), before = at(last), back = px !== null && (px === 0 || (before !== null && px <= before)); // a stop never starts before the last one
    if (j === 0 && last !== undefined && (t === last || back)) {
      if (far(last) !== null && !isClearStop(i)) found.push(far(last));
      if (before !== null && !isClearStop(i - 1)) found.push(before - from);
      from = before ?? NaN;
    }
    if (last === undefined || !back) last = t;
  }));
  return found;
}
/** A gradient that fades out rather than painting a color: a scroll shadow, not a stripe. */
const fades = (image) => /gradient\(/.test(image) && /\btransparent\b/i.test(image);
/** A background that paints a strip: `linear-gradient(to right, X 4px, transparent 4px)`, or a gradient sized `4px 100%` and not repeated. */
function paintedStrip(rule, vars) {
  const last = (re) => rule.decls.filter((d) => re.test(d.prop)).pop(), read = (d) => (d ? splitTop(flat(resolve(d.value, vars)), ',') : []);
  const image = last(/^background(-image)?$/), size = last(/^background-size$/), repeat = last(/^background-repeat$/);
  const sizes = read(size), repeats = read(repeat), strips = [];
  read(image).forEach((layer, i) => {
    if (!/gradient\(/.test(layer)) return;
    const m = /(?<!repeating-)linear-gradient\(\s*(?:to (?:left|right)|-?(?:90|270)deg|0?\.[27]5turn)\s*,((?:[^()]|\([^()]*\))*)\)/.exec(layer);
    const rest = dropCalls(layer, /[\w-]*gradient\(/gi, '');
    const [w = 'auto', h = 'auto'] = splitTop(sizes.length ? sizes[i % sizes.length] : /\/(.*)$/.exec(rest)?.[1] ?? '', ' ').filter((p) => pxOf(p) !== null || /%|auto|calc|var/.test(p));
    const still = /no-repeat|repeat-y/.test(repeats.length ? repeats[i % repeats.length] : rest), wide = /^(auto|100%)$/.test(w);
    if (!/^(auto|100%)$/.test(h) || (!wide && !still)) return;
    if (m && hardBands(m[1]).some(inBand)) strips.push(image);
    else if (inBand(pxOf(w)) && !fades(layer)) strips.push(size ?? image);
  });
  return strips.length === 1 ? strips[0] : null;
}
// A rail or a divider is a line between things, not a mark on one of them. It is told by name, as labels are: an hr, a role="separator", or
// a last class (inline, a component) that ends in divider, separator, rail or timeline; or by drawing only between neighbors: `.col + .col`,
// or a :not() that leaves out the first or last child. In the accent or a status role it is a mark again. Any other rail or divider looks
// the same as a stripe in the source, so it takes an orrery-allow marker.
const LINE_SUBJECT = /^\s*hr(?![\w-])|\[role=["']?separator["']?\]|\.(?:(?:[\w-]*[-_])?(?:divider|separator|rail|timeline)|[\w-]*(?:Divider|Separator|Rail|Timeline))(?:--[\w-]+)?(?![\w-])/;
const LINE_TAG = /^hr$|(?:^|\.)\w*(?:Divider|Separator|Rail|Timeline)$/;
function isBetween(selector) {
  const all = plainSelector(selector), own = subjectWithPseudo(all), before = all.slice(0, all.length - own.length);
  return /:not\(:(?:first|last)-(?:child|of-type)\)/.test(own) || (/[+~]$/.test(before) && subjectWithPseudo(before.slice(0, -1)) === own.replace(/::?(?:before|after)$/, ''));
}
function isLine(rule, vars) {
  if (rule.decls.some((d) => /^(border|background|box-shadow)/.test(d.prop) && TONE.test(resolve(d.value, vars)))) return false;
  const members = membersOf(rule);
  return rule.inline ? LINE_TAG.test(rule.tag) : members.length > 0 && members.every((m) => isBetween(m) || subjects(m).some((s) => LINE_SUBJECT.test(s)));
}
function edgeBand(file, text, sf) {
  const found = new Map(), rules = stylesOf(file, text, sf), vars = varsOf(rules);
  const say = (rule, d, what) => {
    const message = `edge band: ${what} on ${rule.selector} is a stripe down one side; separate with a layer, the selected role or a caption`;
    found.set(`${rule.line} ${d.line} ${message}`, { declKey: declKey(d), line: d.line, message }); // two branches may draw the same stripe
  };
  for (const rule of rules.flatMap((r) => branchesOf(r, sf))) {
    if (isLine(rule, vars)) continue;
    for (const [d, what] of sideBands(rule, vars)) say(rule, d, what);
    for (const d of rule.decls) if (d.prop === 'box-shadow' && insetBar(resolve(d.value, vars))) say(rule, d, `box-shadow: ${flat(d.value)}`);
    const bar = pseudoBar(rule, vars), strip = paintedStrip(rule, vars);
    if (bar) say(rule, bar, `a bar with ${bar.prop}: ${flat(bar.value)}`);
    if (strip) say(rule, strip, `${strip.prop}: ${flat(strip.value)}`);
  }
  return [...found.values()];
}

// ---- Timing (floor). DESIGN.md, Foundations, Motion: agents never add a duration or easing. A transition or animation takes its time and
// curve from a var(); a custom property that holds a time or a curve is a new timing wherever it is written, except in the two files that
// own one: kit/kit.css and artifact/snapshot/bundle.css. `linear` and steps() (a spinner, a blink) and a time of 1ms or less (a reduced
// motion reset) pass. In JSX and TSX the transition attribute and a transition key are read as well: Motion's times, curves and spring
// numbers.
const TIMING_PROP = /^(transition|animation)(-duration|-delay|-timing-function)?$/;
const TIMING_HOMES = ['kit/kit.css', 'artifact/snapshot/bundle.css'].map((f) => path.join(REPO, f));
const TIME = /(?<![\w.-])(\d*\.?\d+)(m?s)\b/g, CURVE = /\b(cubic-bezier|linear)\(|(?<![\w-])ease(-in|-out|-in-out)?(?![\w-])/;
const ms = (m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1);
const MOTION_KEYS = new Set(['duration', 'visualDuration', 'delay', 'delayChildren', 'staggerChildren', 'repeatDelay', 'stiffness', 'damping', 'mass', 'bounce', 'ease']);
const timingMessage = (what) => `${what}: a new duration or easing; read the kit's --orr-dur and --orr-ease (--bundle-dur and --bundle-ease on an Artifact page), or leave the change instant`;
function literalTiming(file, text, sf) {
  const out = [], home = TIMING_HOMES.includes(path.resolve(file));
  for (const rule of stylesOf(file, text, sf)) for (const d of rule.decls) {
    const own = d.prop.startsWith('--') && !home && (/^\s*(\d*\.?\d+)m?s\s*$/.test(d.value) || /^\s*(cubic-bezier|linear)\(/.test(d.value));
    if (!own && !TIMING_PROP.test(d.prop)) continue;
    // a var() fallback only runs when the token is missing; a string is a name
    const v = dropCalls(d.value, /(?<![\w-])var\(/gi, 'var()').replace(/(["']).*?\1/g, '');
    if ([...v.matchAll(TIME)].some((m) => ms(m) > 1) || CURVE.test(v)) out.push({ line: d.line, message: timingMessage(`${d.prop}: ${flat(d.value)}`) });
  }
  if (!sf) return out;
  const timed = [];
  for (const node of nodes(sf)) if (ts.isJsxAttribute(node) && node.name.getText(sf) === 'transition' && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) timed.push(...objectsIn(node.initializer.expression, sf));
  for (const o of inlineObjects(sf).flatMap((a) => a.objects)) { const t = propertyNamed(o, 'transition'); if (t) timed.push(...objectsIn(t.initializer, sf)); }
  for (const o of new Set(timed)) for (const p of o.properties) {
    if (!ts.isPropertyAssignment(p) || !MOTION_KEYS.has(p.name.getText(sf).replace(/['"]/g, ''))) continue;
    const e = unwrap(p.initializer), number = ts.isNumericLiteral(e) && Number(e.text) !== 0;
    const curve = p.name.getText(sf) === 'ease' && ((ts.isStringLiteral(e) && e.text !== 'linear') || (ts.isArrayLiteralExpression(e) && e.elements.some((x) => ts.isNumericLiteral(x))));
    if (number || curve) out.push({ line: lineOf(sf, p.getStart(sf)), message: timingMessage(`transition ${flat(p.getText(sf))}`) });
  }
  return out;
}

// ---- Which element a rule draws. A selector member is reached by another when the two are the same but for spacing and quotes, their
// subjects share a class, or the other's subject (a tag, an id, an attribute) is part of it: `button` reaches `button:hover` and `.a button`.
const plainSelector = (s) => flat(s).replace(/["']/g, '').replace(/\s*([>+~,])\s*/g, '$1');
const simplesOf = (subject) => plainSelector(subject).replace(/:(?!is\(|where\()[\w-]+(\([^()]*\))?/g, '').match(/\[[^\]]*\]|:\w+\([^()]*\)|[.#]?[\w-]+/g) ?? [];
const ownSimples = (selector) => simplesOf(subjects(selector)[0] ?? '');
const membersOf = (rule) => (rule.inline ? [] : splitTop(rule.selector, ','));
/** Whether every member of a rule's selector is reached by one of `others`, looked up rather than compared pair by pair. */
function reachedBy(others) {
  const same = new Set(others.map(plainSelector)), classes = new Set(), bare = new Map(); // bare: a subject with no class, by its last part
  for (const parts of others.map(ownSimples)) {
    const own = parts.filter((x) => x.startsWith('.')), last = parts[parts.length - 1];
    for (const c of own) classes.add(c);
    if (!own.length && parts.length) bare.set(last, (bare.get(last) ?? new Map()).set(parts.join(' '), parts));
  }
  const reached = (member) => {
    if (same.has(plainSelector(member))) return true;
    const parts = ownSimples(member);
    return parts.some((x) => classes.has(x) || [...(bare.get(x)?.values() ?? [])].some((a) => a.every((y) => parts.includes(y))));
  };
  return (rule) => { const members = membersOf(rule); return members.length > 0 && members.every(reached); };
}

// ---- Reduced motion (floor). DESIGN.md, Foundations, Accessibility: under reduced motion nothing moves by transform. A transition that
// names transform, translate, scale or rotate, or an animation whose @keyframes in the same file set one, sits inside @media
// (prefers-reduced-motion: no-preference), or the same file answers it in a reduce block or under a reduced-motion attribute: a rule that
// reaches the same element, or *, and sets transition, animation or the moving property; or a custom property the motion reads (its
// duration, its scale). A selector that leaves out a reduced-motion attribute the page sets is guarded too. An inline style has no media
// query, so a moving transition there fails, unless a condition that names reduced motion chooses it.
const MOVES = /(?<![\w-])(transform|translate|scale|rotate)(?![\w-])/;
const REDUCE_QUERY = /prefers-reduced-motion\s*(?::\s*reduce|\))|\bnot\b[^,]*prefers-reduced-motion\s*:\s*no-preference/;
const MOTION_QUERY = /prefers-reduced-motion|^@media[^{]*--[\w-]*motion/, REDUCED_STATE = /^(?!.*:not\(\s*[[.][^\])]*motion).*[[.][^\]\s]*(?:reduced?-?motion|motion[\w-]*=["']?(?:reduced?|none|off))/i;
/** Whether an inline style's property is chosen by a condition that names reduced motion, where it is written or where its const is used. */
function motionAsked(node, sf) {
  const names = (e) => /motion|reduced?\b/i.test(e.getText(sf));
  const asks = (n) => (ts.isConditionalExpression(n) && names(n.condition)) || (isLogical(n) && names(n.left));
  const around = (n) => { for (let up = n; up && !ts.isFunctionLike(up); up = up.parent) { if (asks(up)) return true; if (ts.isVariableDeclaration(up)) return up; } return false; };
  const found = around(node);
  if (found === true || [...nodes(node)].some(asks)) return true;
  return !!found && [...nodes(sf)].some((n) => ts.isIdentifier(n) && n !== found.name && n.text === found.name.getText(sf) && around(n) === true);
}
function motionGuard(file, text, sf) {
  const out = [], rules = stylesOf(file, text, sf), vars = varsOf(rules);
  const reduce = rules.filter((r) => r.within.some((w) => REDUCE_QUERY.test(w)) || REDUCED_STATE.test(r.selector));
  // what a reduce block sets for the motion to read; a time that still runs is no answer
  const stilled = new Set(reduce.flatMap((r) => r.decls).filter((d) => d.prop.startsWith('--') && ![...d.value.matchAll(TIME)].some((m) => ms(m) > 1)).map((d) => d.prop));
  const still = (value) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].some((m) => stilled.has(m[1]));
  const frames = new Set(rules.filter((r) => r.decls.some((d) => MOVES.test(d.prop) && !still(d.value))).flatMap((r) => r.within.map((w) => /^@(?:-webkit-)?keyframes\s+([\w-]+)/.exec(w)?.[1])).filter(Boolean));
  const answers = [...reduce.filter((r) => r.decls.some((d) => /^(transition|animation)/.test(d.prop) || MOVES.test(d.prop))), ...rules.filter((r) => r.decls.some((d) => MOVES.test(d.prop) && still(d.value)))].flatMap(membersOf);
  if (answers.some((s) => /^\s*\*/.test(subjects(s)[0]))) return out;
  const answered = reachedBy(answers);
  for (const rule of rules) {
    if (rule.within.some((w) => MOTION_QUERY.test(w)) || /:not\(\s*[[.][^\])]*motion/.test(rule.selector) || REDUCED_STATE.test(rule.selector) || answered(rule)) continue;
    for (const d of rule.decls) {
      const v = resolve(d.value, vars);
      const moves = /^transition(-property)?$/.test(d.prop) ? MOVES.test(v) : /^animation(-name)?$/.test(d.prop) && (v.match(/[\w-]+/g) ?? []).some((name) => frames.has(name));
      if (moves && !still(d.value) && !still(v) && !(d.node && motionAsked(d.node, sf))) out.push({ line: d.line, message: `${d.prop}: ${flat(d.value)} in ${rule.selector} still moves under reduced motion; put it inside @media (prefers-reduced-motion: no-preference), or give its reduced form in a reduce block; either has to be in this same file` });
    }
  }
  return out;
}

// ---- Hit target of a drawn control (floor). DESIGN.md, Foundations, Space: every interactive element's hit area is at least
// --hit-target-min each way. A rule that sets cursor: pointer and a height or min-height that comes to less, with no ::before or ::after
// rule that reaches the same element in the file, fails. Block padding or a clear border outside the height is not measured; inside it
// (border-box, here or in a * reset) a fixed height holds and a min-height grows with a line of text. A height of 0 is a flex reset. A
// checkbox, radio or range input and a pseudo-element are drawn small inside a larger target.
const DRAWN_SMALL = /^\s*input\[type=["']?(?:checkbox|radio|range)["']?\]|::[\w-]+(?:\([^)]*\))?\s*$/, LINE_OF_TEXT = 24;
/** The px of block padding a rule sets, top and bottom together, or null when one cannot be read. */
function blockPadding(rule, vars) {
  let top = 0, bottom = 0;
  for (const d of rule.decls) {
    const m = /^padding(?:-(block|top|bottom|block-start|block-end))?$/.exec(d.prop);
    if (!m) continue;
    const parts = splitTop(resolve(d.value, vars), ' ').map(pxOf);
    if (!/^(bottom|block-end)$/.test(m[1])) top = parts[0];
    if (!/^(top|block-start)$/.test(m[1])) bottom = (m[1] === undefined ? parts[2] : m[1] === 'block' ? parts[1] : parts[0]) ?? parts[0];
    if (parts.includes(null)) return null;
  }
  return top + bottom;
}
function pointerMinSize(file, text, sf) {
  const out = [], rules = stylesOf(file, text, sf), vars = varsOf(rules);
  const helped = reachedBy(rules.filter((r) => /::?(before|after)\b/.test(r.selector)).flatMap(membersOf));
  const isBorderBox = (r) => r.decls.some((d) => d.prop === 'box-sizing' && /border-box/.test(d.value));
  const reset = rules.some((r) => isBorderBox(r) && subjects(r.selector).some((s) => /^\s*\*/.test(s)));
  const sizesOf = (r) => r.decls.filter((d) => /^(min-)?(height|block-size)$/.test(d.prop)).map((d) => ({ d, px: pxOf(resolve(d.value, vars)) })).filter((s) => s.px !== 0);
  const grown = new Set(rules.filter((r) => sizesOf(r).some((s) => s.px >= HIT_FLOOR)).flatMap(membersOf).map(plainSelector));
  for (const rule of rules) {
    if (!rule.decls.some((d) => d.prop === 'cursor' && d.value.trim() === 'pointer') || helped(rule)) continue;
    const members = membersOf(rule), pad = blockPadding(rule, vars);
    if (rule.tag === 'input' || (members.length && (members.every((m) => DRAWN_SMALL.test(subjectWithPseudo(m))) || members.every((m) => grown.has(plainSelector(m)))))) continue;
    const inside = isBorderBox(rule) || reset;
    if (inside ? pad === null : pad !== 0 || rule.decls.some((d) => /^border(-(block|top|bottom))?(-(start|end))?$/.test(d.prop) && isClear(d.value))) continue;
    const sizes = sizesOf(rule).map((s) => ({ ...s, real: s.px === null || !pad ? s.px : Math.max(s.px, s.d.prop.startsWith('min-') ? pad + LINE_OF_TEXT : pad) }));
    if (sizes.some((s) => s.px === null || s.real >= HIT_FLOOR)) continue;
    for (const { d, px } of sizes.slice(0, 1)) out.push({ line: d.line, message: `${d.prop}: ${d.value.trim()} on ${rule.selector}, which takes a pointer, is ${px}px; the hit target floor is ${HIT_FLOOR}px: use var(--hit-target-min), or grow the hit area with a pseudo-element` });
  }
  return out;
}

// ---- Eyebrows (floor). A small label set directly above a heading or a hero number is slop: the heading or the lead says it.
// Flagged: an element immediately followed, as the next element in the same parent with no text between, by a head: an h1, h2 or h3, an
// element with role="heading", a class title, heading, stat or display, a component whose name ends in Title or Heading, a PageHeader, or a
// Figure or Stat with a value. The first element is an eyebrow when it
// (a) carries a class whose last hyphen- or underscore-separated segment is eyebrow, kicker, overline, label, caption or pretitle (a CSS
//     module's styles.kicker too), or is a component whose name ends in one of those;
// (b) is uppercased by its inline style or by a class rule that also sets a small size (a type step of 13 or under, 13px or under, under
//     0.9em or 0.9rem) or tracks the letters (a positive em or px letter-spacing, or var(--tracking-wide));
// (c) is a line of plain text typed in capitals, four letters or more; or
// (d) is the first thing in its parent, a line of plain text of 60 characters or under, set small (as in b) or in var(--text-muted).
// For (c) and (d) the head may also lead a div, header or hgroup of its own, and nothing is said when the parent lays its children out in a
// row, or when the line holds a link or a control, is a live region, is hidden or placed absolutely, has no letters (a step number) or counts a place
// (Step 2 of 3).
// Class rules come from a page's <style> blocks, and for JSX and TSX from its <style> tags, the CSS files it imports by relative path and
// the stylesheet beside it with the same name, which a build loads without an import.
const EYEBROW_WORDS = new Set(['eyebrow', 'kicker', 'overline', 'label', 'caption', 'pretitle']);
const HEAD_CLASSES = new Set(['title', 'heading', 'stat', 'display']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const lastSeg = (c) => c.split(/[-_]+/).filter(Boolean).pop()?.toLowerCase() ?? '';
const SMALL_SIZE = /var\(\s*--type-size-(\d+(?:-\d+)?)\s*\)|(\d*\.?\d+)px|(\d*\.?\d+)r?em/;
const isSmall = (v) => {
  const m = SMALL_SIZE.exec(v);
  if (!m) return false;
  if (m[1]) return parseFloat(m[1].replace('-', '.')) <= 13;
  if (m[2]) return parseFloat(m[2]) <= 13;
  return parseFloat(m[3]) < 0.9;
};
const capsOf = (decls) => {
  const upper = decls.some((d) => d.prop === 'text-transform' && /uppercase/i.test(d.value));
  const small = decls.some((d) => d.prop === 'font-size' && isSmall(d.value));
  const tracked = decls.some((d) => d.prop === 'letter-spacing' && (/var\(\s*--tracking-wide\s*\)/.test(d.value) || (/^\s*0?\.\d+em|^\s*[1-9]\d*(\.\d+)?px/.test(d.value) && !/^\s*-/.test(d.value))));
  return upper && (small || tracked);
};
/** Classes uppercased and set small or tracked by a rule whose subject is that one class. */
function capsClasses(rules) {
  const found = new Set();
  for (const rule of rules) {
    if (!capsOf(rule.decls)) continue;
    for (const s of subjects(rule.selector)) for (const m of s.matchAll(/\.([\w-]+)/g)) found.add(m[1]);
  }
  return found;
}
const isHead = (el) => /^h[1-3]$/.test(el.tag) || /(?:^|\.)PageHeader$/.test(el.tag) || (/(?:^|\.)(?:Figure|Stat)$/.test(el.tag) && el.attrs.has('value')) || el.role === 'heading' || el.classes.some((c) => HEAD_CLASSES.has(c)) || /(?:^|\.)\w*(Title|Heading)$/.test(el.tag);
const eyebrowWhy = (el, caps) => {
  const cls = el.classes.find((c) => EYEBROW_WORDS.has(lastSeg(c)));
  if (cls) return `class ${cls}`;
  const comp = /(Eyebrow|Kicker|Overline|Label|Caption|Pretitle)$/.exec(el.tag);
  if (comp && /^[A-Z]/.test(el.tag)) return `<${el.tag}>`;
  if (capsOf(el.decls)) return 'uppercase small or tracked type';
  const c = el.classes.find((x) => caps.has(x));
  return c ? `class ${c}, uppercase small or tracked type` : null;
};
const headName = (el) => (/^h[1-3]$/.test(el.tag) || /^[A-Z]/.test(el.tag) ? `<${el.tag}>` : `the ${el.classes.find((c) => HEAD_CLASSES.has(c)) ?? 'heading'} element`);
const eyebrowMessage = (why, head) => `eyebrow: an element (${why}) sits directly above ${head}; drop it and let the heading or the lead say it`;
// One element of a page or a JSX tree: { tag, attrs (name -> text), classes, role, decls (its inline style), line, kids, parent }. A kid is
// an element, a string of text, or null for something the source does not show (an expression).
function htmlTree(text) {
  const body = markup(text);
  const root = { tag: '#root', attrs: new Map(), classes: [], role: '', decls: [], line: 1, kids: [], parent: null };
  const stack = [root];
  for (const m of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>|([^<]+)/g)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { if (m[5].trim()) top.kids.push(m[5].trim()); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { const at = stack.map((f) => f.tag).lastIndexOf(tag); if (at > 0) stack.length = at; continue; }
    const attrs = new Map([...m[3].matchAll(/([\w:-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|[^\s"'>]+))?/g)].map((a) => [a[1].toLowerCase(), a[3] ?? a[4] ?? a[2] ?? '']));
    const line = body.slice(0, m.index).split('\n').length;
    const el = { tag, attrs, classes: (attrs.get('class') ?? '').split(/\s+/).filter(Boolean), role: attrs.get('role') ?? '', decls: attrs.has('style') ? styleDecls(attrs.get('style'), line) : [], line, kids: [], parent: top };
    top.kids.push(el);
    if (!VOID.has(tag) && !m[4]) stack.push(el);
  }
  return root;
}

/** The string text of a className value: a string, a template's literal parts, the string arguments of a call, a CSS module's class names. */
function classText(expr, modules) {
  const out = [], todo = expr ? [expr] : [];
  const fromModule = (e) => ts.isIdentifier(e) && modules.has(e.text);
  while (todo.length) {
    const e = todo.pop();
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) out.push(e.text);
    else if (ts.isJsxExpression(e) && e.expression) todo.push(e.expression);
    else if (ts.isTemplateExpression(e)) { out.push(e.head.text, ...e.templateSpans.map((s) => s.literal.text)); todo.push(...e.templateSpans.map((s) => s.expression).filter((x) => ts.isPropertyAccessExpression(x))); }
    else if (ts.isPropertyAccessExpression(e)) { if (fromModule(e.expression)) out.push(e.name.text); }
    else if (ts.isElementAccessExpression(e)) { if (fromModule(e.expression)) todo.push(e.argumentExpression); }
    else if (ts.isCallExpression(e)) todo.push(...e.arguments);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenTrue, e.whenFalse);
    else if (ts.isBinaryExpression(e)) todo.push(e.left, e.right);
    else if (ts.isParenthesizedExpression(e)) todo.push(e.expression);
  }
  return out.join(' ');
}
/** The one JSX element or fragment an expression can show (`date && <p>`), or null. */
function shownBy(expr) {
  let e = unwrap(expr);
  if (e && ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) e = unwrap(e.right);
  return e && (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e)) ? e : null;
}
/** The outermost JSX elements of a file as trees; one inside an expression or a prop is a root of its own as well as its parent's kid. */
function jsxTrees(sf, modules) {
  const roots = [], placed = new Set();
  const make = (node, parent) => {
    placed.add(node);
    const open = ts.isJsxElement(node) ? node.openingElement : ts.isJsxFragment(node) ? null : node;
    const attrs = new Map(), props = open?.attributes.properties.filter(ts.isJsxAttribute) ?? [];
    for (const p of props) attrs.set(p.name.getText(sf), p.initializer && ts.isStringLiteral(p.initializer) ? p.initializer.text : '');
    const prop = (name) => props.find((p) => p.name.getText(sf) === name)?.initializer;
    const style = prop('style'), styled = style && ts.isJsxExpression(style) ? style.expression : undefined;
    return {
      tag: open?.tagName.getText(sf) ?? '', attrs, role: attrs.get('role') ?? '', classes: classText(prop('className') ?? prop('class'), modules).split(/\s+/).filter(Boolean),
      decls: styled ? objectsIn(styled, sf).flatMap((o) => declsOf(o, sf)) : [], line: lineOf(sf, node.getStart(sf)), kids: [], parent, node,
    };
  };
  for (const node of nodes(sf)) {
    if (placed.has(node) || !(ts.isJsxElement(node) || ts.isJsxFragment(node))) continue;
    const root = make(node, null), todo = [root];
    roots.push(root);
    while (todo.length) {
      const el = todo.pop();
      for (const kid of el.node.children ?? []) {
        if (ts.isJsxText(kid)) { if (kid.text.trim()) el.kids.push(kid.text.trim()); continue; }
        if (ts.isJsxExpression(kid) && !kid.expression) continue; // a comment
        const shown = ts.isJsxExpression(kid) ? shownBy(kid.expression) : kid;
        const words = ts.isJsxExpression(kid) && (ts.isStringLiteral(kid.expression) || ts.isNoSubstitutionTemplateLiteral(kid.expression)) ? kid.expression.text.trim() : null;
        if (shown) { const child = make(shown, el); el.kids.push(child); todo.push(child); } else if (words !== '') el.kids.push(words);
      }
    }
  }
  return roots;
}

/** Whether a selector's plain compound (a tag, classes) is this element, inside elements that carry the classes it names before that. */
function selects(selector, el) {
  return splitTop(selector, ',').some((sel) => {
    const parts = flat(sel).split(/\s*[>+~]\s*|\s+/), last = parts.pop();
    if (!/^(?:[a-z][\w-]*)?(?:\.[\w-]+)*$/i.test(last) || !last) return false;
    const tag = /^[a-z][\w-]*/i.exec(last)?.[0], names = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    if ((tag && tag !== el.tag) || !names.every((n) => el.classes.includes(n))) return false;
    const around = new Set();
    for (let up = el.parent; up; up = up.parent) { up.classes.forEach((c) => around.add(`.${c}`)); around.add(up.tag); }
    return parts.every((p) => (p.match(/\.[\w-]+|^[a-z][\w-]*/gi) ?? ['?']).every((x) => around.has(x)));
  });
}
const lookOf = (el, rules) => [...rules.filter((r) => r.tagged && selects(r.selector, el)).flatMap((r) => r.decls), ...el.decls];
const PLAIN = new Set(['p', 'span', 'div', 'small', 'time', 'b', 'strong', 'em', 'i', 'abbr', 'Text']);
/** The words of an element that holds plain text and nothing else, with a space for a part the source does not show; null for any other. */
function plainText(el) {
  if (!PLAIN.has(el.tag) || /^(status|alert|log|timer)$/.test(el.role) || el.attrs.has('aria-live') || el.attrs.has('hidden') || el.classes.some((c) => /hidden|sr-only/i.test(c))) return null;
  const parts = el.kids.map((k) => (k === null ? ' ' : typeof k === 'string' ? k : plainText(k)));
  return parts.includes(null) ? null : parts.join(' ').trim();
}
const isQuiet = (el, rules) => {
  const look = lookOf(el, rules);
  if (look.some((d) => (d.prop === 'position' && /absolute|fixed/.test(d.value)) || (d.prop === 'float' && !/none/.test(d.value)))) return false;
  if (el.tag === 'Text' && (el.attrs.get('tone') === 'muted' || el.attrs.get('size') === 's')) return true;
  if (look.some((d) => (d.prop === 'font-size' && isSmall(d.value)) || (d.prop === 'color' && /^var\(\s*--text-muted\s*[,)]/.test(d.value.trim())))) return true;
  const inner = el.kids.filter((k) => k && typeof k === 'object');
  return inner.length === 1 && el.kids.length === 1 && isQuiet(inner[0], rules);
};
const COUNTS = /\bof\s*\d*$/i; // Step 2 of 3: where the reader is, not what the heading is about
const ROW_PARENT = /(?:^|\.)(?:Toolbar|Row|Inline|HStack|Flex|Cluster|Grid|\w*Actions)$|^Dialog\.Header$/;
function inRow(el, rules) {
  if (ROW_PARENT.test(el.tag) || /^row/.test(el.attrs.get('direction') ?? '')) return true;
  const look = lookOf(el, rules), has = (prop, re) => look.some((d) => d.prop === prop && re.test(d.value));
  if (has('display', /flex/)) return !has('flex-direction', /column/) && !has('flex-flow', /column/);
  return has('display', /grid/) && (has('grid-template-columns', /./) || has('grid-template', /\//) || has('grid-auto-flow', /column/));
}
/** The head an element is, or the one that leads it when it is a plain wrapper; null for neither. */
function headLed(el) {
  let e = el;
  while (e && typeof e === 'object' && !isHead(e)) e = ['div', 'header', 'hgroup'].includes(e.tag) ? e.kids[0] : null;
  return e && typeof e === 'object' ? e : null;
}
function eyebrowsIn(root, rules) {
  const out = [], caps = capsClasses(rules), todo = [root];
  while (todo.length) {
    const parent = todo.pop();
    let prev = null;
    parent.kids.forEach((el, i) => {
      if (!el || typeof el === 'string') { prev = null; return; }
      todo.push(el);
      const over = prev;
      prev = el;
      if (!over) return;
      const named = isHead(el) ? eyebrowWhy(over, caps) : null, head = headLed(el);
      let why = named;
      if (!why && head && !isHead(over)) {
        const words = plainText(over);
        const letters = words?.replace(/[^\p{L}]/gu, '') ?? '', unseen = over.kids.some((k) => k === null);
        if (letters.length >= 4 && words === words.toUpperCase() && words !== words.toLowerCase()) why = 'typed in capitals';
        else if (i === 1 && words !== null && (letters || unseen) && words.length <= 60 && !COUNTS.test(words) && isQuiet(over, rules)) why = 'a small or muted line';
        if (why && inRow(parent, rules)) why = null;
      }
      if (why) out.push({ line: over.line, message: eyebrowMessage(why, headName(head ?? el)) });
    });
  }
  return out.sort((a, b) => a.line - b.line);
}
const tagged = (rules) => rules.map((r) => ({ ...r, tagged: r.selector !== '' && !r.selector.startsWith('@') }));
function eyebrowLabel(file, text, sf) {
  if (!sf) return eyebrowsIn(htmlTree(text), tagged(styleBlocks(text).flatMap((b) => parseCss(b.css, b.line))));
  const base = path.resolve(file).slice(0, -path.extname(file).length);
  const sheets = new Set([`${base}.css`, `${base}.module.css`]), modules = new Set();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.moduleSpecifier.text.endsWith('.css')) continue;
    if (st.moduleSpecifier.text.startsWith('.')) sheets.add(path.resolve(path.dirname(file), st.moduleSpecifier.text));
    if (st.importClause?.name) modules.add(st.importClause.name.text);
    if (st.importClause?.namedBindings && ts.isNamespaceImport(st.importClause.namedBindings)) modules.add(st.importClause.namedBindings.name.text);
  }
  const rules = tagged([...[...sheets].filter((f) => fs.existsSync(f)).flatMap((f) => parseCss(fs.readFileSync(f, 'utf8'))), ...styleTags(sf)]);
  return jsxTrees(sf, modules).flatMap((root) => eyebrowsIn(root, rules));
}

// ---- Scope. Every rule in tokens/rules/rules.json is a floor (every brand) or house style (brand orrery). A house source check runs only
// on brand orrery's sources; a floor check runs on every file. A file's brand is, in order: the --brand flag; an `orrery-brand: <name>`
// marker anywhere in the file (a comment); a data-brand attribute on its <html> or <body> tag; the folder under tokens/brands/; Orrery's
// own code (kit/, src/, artifact/, example/), which is brand orrery. Any other file has no brand, so house checks skip it.
export const HOUSE_BRAND = 'orrery';
const ORRERY_DIRS = new Set(['kit', 'src', 'artifact', 'example']);
/** The source-check ids of the house rules, read from the registry so scope has one home. */
export const HOUSE = new Set(JSON.parse(fs.readFileSync(path.join(REPO, 'tokens/rules/rules.json'), 'utf8')).filter((r) => r.layer === 'house' && r.check?.kind === 'source-check').map((r) => r.check.ref));
/** The brand a source file belongs to, or null. */
export function brandOf(file, text, override) {
  if (override) return override;
  const marked = /orrery-brand:\s*([\w-]+)/.exec(text) ?? /<(?:html|body)\b[^>]*\bdata-brand\s*=\s*["']([\w-]+)["']/i.exec(text);
  if (marked) return marked[1];
  const rel = path.relative(REPO, path.resolve(file)).split(path.sep);
  if (rel[0] === 'tokens' && rel[1] === 'brands' && rel.length > 3) return rel[2];
  return ORRERY_DIRS.has(rel[0]) ? HOUSE_BRAND : null;
}

/** Rule id -> { exts, run }. The registry's `source-check` refs are these keys. A JS/TS rule's run gets the parsed tree as its third argument. */
export const CHECKS = {
  'literal-color': { exts: STYLE_EXT, run: literalColor },
  'literal-spacing': { exts: STYLE_EXT, run: literalSpacing },
  'space-scale': { exts: STYLE_EXT, run: spaceScale },
  'control-min-size': { exts: CSS_EXT, run: controlMinSize },
  'pointer-min-size': { exts: STYLE_EXT, run: pointerMinSize },
  'inline-style-literal': { exts: JSX_EXT, run: inlineStyle },
  'em-dash': { exts: [...CSS_EXT, ...JS_EXT, ...HTML_EXT], run: emDash },
  'font-family-token': { exts: STYLE_EXT, run: fontFamilyToken },
  'type-role-size': { exts: STYLE_EXT, run: typeRoleSize },
  'type-line-height-pair': { exts: STYLE_EXT, run: typeLineHeightPair },
  'tracking-token': { exts: STYLE_EXT, run: trackingToken },
  'label-one-line': { exts: STYLE_EXT, run: labelOneLine },
  'text-ink-role': { exts: STYLE_EXT, run: textInkRole },
  'accent-use': { exts: STYLE_EXT, run: accentUse },
  'edge-band': { exts: STYLE_EXT, run: edgeBand },
  'literal-timing': { exts: STYLE_EXT, run: literalTiming },
  'motion-guard': { exts: STYLE_EXT, run: motionGuard },
  'mono-outside-code': { exts: STYLE_EXT, run: monoOutsideCode },
  'eyebrow-label': { exts: [...JSX_EXT, ...HTML_EXT], run: eyebrowLabel },
};

/**
 * Violations for one file's text: [{ file, line, rule, message }]. Findings excused by an orrery-allow marker go to `allowedOut` instead.
 * A JS or TS file that does not parse gives one `parse-error` finding instead of any rule's findings.
 * A house check runs only when the file's brand (brandOf, with `brand` as the override) is brand orrery.
 */
export function checkText(file, text, only = Object.keys(CHECKS), allowedOut = [], { brand } = {}) {
  const ext = path.extname(file);
  const house = brandOf(file, text, brand) === HOUSE_BRAND;
  const ids = only.filter((id) => CHECKS[id].exts.includes(ext) && (house || !HOUSE.has(id)));
  let sf;
  if (JS_EXT.includes(ext) && ids.length) {
    const parsed = parseScript(file, text);
    if (parsed.error) return [{ file, rule: 'parse-error', line: parsed.error, message: PARSE_ERROR }];
    sf = parsed.sf;
  }
  const all = ids.flatMap((id) => CHECKS[id].run(file, text, sf).map((v) => ({ file, rule: id, ...v })));
  const marker = (line, message) => ({ file, rule: 'orrery-allow', line, message });
  if ([...CSS_EXT, ...HTML_EXT].includes(ext) && only.some((id) => ALLOWABLE.includes(id))) {
    const sheets = CSS_EXT.includes(ext) ? [parseCss(text)] : styleBlocks(text).map((b) => parseCss(b.css, b.line));
    for (const d of sheets.flat().flatMap((r) => r.decls)) {
      for (const a of d.allows) {
        if (!ALLOWABLE.includes(a.rule)) { all.push(marker(a.line, `unknown rule id ${a.rule}; valid ids: ${ALLOWABLE.join(', ')}`)); continue; }
        if (!only.includes(a.rule)) continue;
        if (!/[A-Za-z]{3,}/.test(a.reason)) { all.push(marker(a.line, `orrery-allow: ${a.rule} needs a reason, a word of 3 or more letters`)); continue; }
        const mine = all.filter((f) => f.rule === a.rule && f.declKey === declKey(d));
        if (!mine.length) { all.push(marker(a.line, `unused orrery-allow: ${a.rule} excuses nothing on the next declaration (stale, wrong rule, or already compliant)`)); continue; }
        for (const f of mine) { f.allowed = a.reason; f.markerLine = a.line; }
      }
    }
    for (const a of sheets.flatMap((r) => r.orphans)) all.push(marker(a.line, `unused orrery-allow: ${a.rule} has no declaration after it`));
  }
  allowedOut.push(...all.filter((v) => v.allowed));
  return all.filter((v) => !v.allowed);
}

function expand(target) {
  const st = fs.statSync(target);
  if (!st.isDirectory()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (SKIP_DIRS.has(e.name) ? [] : expand(path.join(target, e.name))) : [path.join(target, e.name)]));
}

export function checkPaths(targets, only, allowedOut = [], opts = {}) {
  const found = [];
  for (const f of targets.flatMap(expand).sort()) {
    if (![...CSS_EXT, ...JS_EXT, ...HTML_EXT].includes(path.extname(f))) continue;
    for (const v of checkText(f, fs.readFileSync(f, 'utf8'), only, allowedOut, opts)) found.push(v);
  }
  return found.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const usage = (why) => { console.error(`rules:check: ${why}\nusage: node tokens/rules/check-source.mjs [--brand <name>] [--only <rule-id>[,<rule-id>...]] <file-or-dir>...\nrules: ${Object.keys(CHECKS).join(', ')}\nhouse rules (brand ${HOUSE_BRAND} only): ${[...HOUSE].join(', ')}`); process.exit(2); };
  let only, brand;
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--only') {
      const v = args[++i];
      if (!v || v.startsWith('--')) usage('--only needs rule ids');
      only = v.split(',');
      const unknown = only.filter((id) => !CHECKS[id]);
      if (unknown.length) usage(`unknown rule ${unknown.join(', ')}`);
    } else if (args[i] === '--brand') {
      brand = args[++i];
      if (!brand || brand.startsWith('--')) usage('--brand needs a brand name');
    } else if (args[i].startsWith('--')) usage(`unknown flag ${args[i]}`);
    else targets.push(args[i]);
  }
  if (!targets.length) usage('no paths given');
  const supported = [...CSS_EXT, ...JS_EXT, ...HTML_EXT];
  for (const t of targets) {
    if (!fs.existsSync(t)) usage(`no such path: ${t}`);
    if (fs.statSync(t).isFile() && !supported.includes(path.extname(t))) usage(`${t} is not a file type any rule reads (${supported.join(' ')})`);
  }
  const allowed = [];
  const found = checkPaths(targets, only, allowed, { brand });
  const excused = `${allowed.length} allowed exception(s)`;
  for (const v of found) console.error(`${path.relative(process.cwd(), v.file)}:${v.line} ${v.rule} ${v.message}`);
  allowed.sort((a, b) => (a.file === b.file ? a.markerLine - b.markerLine : a.file < b.file ? -1 : 1));
  for (const v of allowed) console.log(`${path.relative(process.cwd(), v.file)}:${v.markerLine} ${v.rule} allowed (finding at line ${v.line}): ${v.allowed}`);
  if (found.length) { console.error(`rules:check: ${found.length} violation(s), ${excused}`); process.exit(1); }
  console.log(`rules:check: ${targets.length} path(s), no violations, ${excused}`);
}
