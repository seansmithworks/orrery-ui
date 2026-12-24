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
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'generated']);

// The escape, CSS only: `/* orrery-allow: <rule-id> <reason> */` on one line, directly before the declaration it excuses. It covers every
// finding of that rule within that one declaration. Markers stack, one per rule. A marker with an unknown rule id, with no reason (a word of
// 3+ letters), or that excuses nothing is itself a finding. JSX has no escape: move the value into CSS or pass it as a custom property.
export const ALLOWABLE = ['literal-color', 'literal-spacing'];
const ALLOW = /orrery-allow:\s*([\w-]+)[ \t]*(.*?)\s*(?:\*\/)?\s*$/;

// ---- CSS reader. Rules with their declarations; comments blanked (newlines kept) so line numbers hold.
// A comment `/* orrery-control */` directly before a selector marks that rule as an interactive control;
// `/* orrery-hit-area: pseudo */` beside it says a pseudo-element supplies the real hit area, so the rule's own box may be small.
// `/* orrery-code */` directly before a selector marks that rule's elements as code-like (literal code, hashes, paths, commands).
// `start` is the line the text begins on (an HTML <style> block passes its own).
export function parseCss(text, start = 1) {
  const rules = [], stack = [];
  const fresh = () => ({ control: false, pseudo: false, code: false });
  let line = start, buf = '', bufLine = start, paren = 0, marker = fresh(), allows = [];
  const orphans = [];
  const top = () => stack[stack.length - 1];
  const flush = () => {
    const m = /^\s*([^:\s][^:]*?)\s*:\s*([\s\S]*?)\s*$/.exec(buf);
    if (m && top()) top().decls.push({ prop: m[1].toLowerCase(), value: m[2], line: bufLine, allows });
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
      const rule = { selector: buf.trim(), line: bufLine, control: marker.control, hitAreaPseudo: marker.pseudo, code: marker.code, decls: [] };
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
      // A relative color, `oklch(from var(--caution) ...)`, takes its color from the role it names: it is not a literal.
      if (!inFallback() && !/^\(\s*from\s+var\(\s*--/.test(value.slice(i))) onToken({ kind: 'function', text: fn, index: i - fn.length });
    } else if (ch === ')') stack.pop();
    else if (ch === ',') { const t = stack[stack.length - 1]; if (t?.fn === 'var') t.fallback = true; }
    else if (!inFallback()) {
      const rest = value.slice(i);
      const hex = /^#[0-9a-fA-F]{3,8}\b/.exec(rest);
      const word = /^-{0,2}[a-zA-Z][a-zA-Z0-9-]*/.exec(rest);
      const px = /^(\d*\.?\d+)px\b/.exec(rest);
      const prev = value[i - 1] ?? ' ';
      const negative = prev === '-' && !/[\w.)-]/.test(value[i - 2] ?? ' ');
      const isFunction = word && value[i + word[0].length] === '(';
      if (hex) { onToken({ kind: 'hex', text: hex[0], index: i }); i += hex[0].length - 1; }
      else if (word && !isFunction && !/[\w.-]/.test(prev)) { onToken({ kind: 'word', text: word[0], index: i }); i += word[0].length - 1; }
      else if (px && (negative || !/[\w.-]/.test(prev))) { onToken({ kind: 'px', text: px[0], px: parseFloat(px[1]), index: i }); i += px[0].length - 1; }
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
// CSS system colors (Canvas, ButtonText, ...). artifact/snapshot/bundle.css uses none, so they count as literals here.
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
const customScale = (prop, scales) => { const seg = prop.slice(2).split('-'); return seg.some((x) => RADIUS_SEGMENTS.includes(x)) ? scales.radius : seg.some((x) => SPACE_SEGMENTS.includes(x)) ? scales.space : null; };
// Which scale a property reads from, or null. A custom property is only read when its NAME says spacing or radius: it reads the radius
// scale when a hyphen-separated segment of the name is radius or radii, the space scale for pad, padding, gap, gutter, margin, space, spacing, inset, offset or indent, and is skipped otherwise.
const scaleFor = (prop, scales) => (SPACE_PROP.test(prop) ? scales.space : RADIUS_PROP.test(prop) ? scales.radius : prop.startsWith('--') ? customScale(prop, scales) : null);

const declKey = (d) => `${d.line}:${d.prop}`;
const lineAt = (d, t) => d.line + (d.value.slice(0, t.index).match(/\n/g)?.length ?? 0);
/** Color findings for one declaration: [{ line, message }]. `d` is { prop, value, line }. */
function colorFindings(d) {
  const out = [];
  scanValue(d.value, (t) => {
    const named = t.kind === 'word' && COLOR_PROPS.test(d.prop) && (NAMED.has(t.text.toLowerCase()) || SYSTEM.has(t.text.toLowerCase()));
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
const cssDecls = (text) => parseCss(text).flatMap((rule) => rule.decls);
const literalColor = (file, text) => cssDecls(text).flatMap(colorFindings);
const literalSpacing = (file, text) => { const scales = scaleValues(); return cssDecls(text).flatMap((d) => spacingFindings(d, scales)); };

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
// Not read: style={identifier}; member access; values computed by a call; computed keys; spreads; a cast of a single value; nested objects
// (transition inside animate); transform and translate offsets; color literals in TS outside these attributes.
const INLINE_ATTRS = new Set(['style', 'animate', 'initial', 'exit', 'whileHover', 'whileTap']);
const LOGICAL = new Set([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);
const isLogical = (e) => ts.isBinaryExpression(e) && LOGICAL.has(e.operatorToken.kind);
/** The object literals an attribute value holds, in source order. */
function objectsIn(expr) {
  const found = [], todo = [expr];
  while (todo.length) {
    const e = todo.pop();
    if (ts.isObjectLiteralExpression(e)) found.push(e);
    else if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) todo.push(e.expression);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenFalse, e.whenTrue);
    else if (isLogical(e)) todo.push(e.right, e.left);
    else if (ts.isArrayLiteralExpression(e)) todo.push(...[...e.elements].reverse());
    else if (ts.isCallExpression(e)) todo.push(...[...e.arguments].reverse());
  }
  return found;
}
/** Every CSS string this rule can read out of a value expression, in source order. */
function literals(expr, sf) {
  const out = [], todo = [expr];
  while (todo.length) {
    const e = todo.pop();
    if (ts.isParenthesizedExpression(e)) todo.push(e.expression);
    else if (ts.isArrayLiteralExpression(e)) todo.push(...[...e.elements].reverse());
    else if (isLogical(e)) todo.push(e.right, e.left);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenFalse, e.whenTrue);
    else if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) out.push(e.text);
    else if (ts.isTemplateExpression(e)) out.push([e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(' '));
    else {
      const negated = ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(e.operand);
      const num = negated ? `-${e.operand.getText(sf)}` : ts.isNumericLiteral(e) ? e.getText(sf) : null;
      if (num && /^-?\d*\.?\d+$/.test(num) && Number(num) !== 0) out.push(`${num}px`);
    }
  }
  return out;
}
function inlineStyle(file, text, sf) {
  const scales = scaleValues(), out = [];
  for (const node of nodes(sf)) {
    if (!ts.isJsxAttribute(node) || !ts.isIdentifier(node.name) || !INLINE_ATTRS.has(node.name.text)) continue;
    const expr = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
    if (!expr) continue;
    for (const obj of objectsIn(expr)) {
      for (const p of obj.properties) {
        if (!ts.isPropertyAssignment(p) || !(ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))) continue;
        const key = p.name.text;
        if (key.startsWith('--')) continue; // a custom property is how a value gets from component code into CSS
        const prop = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        const line = lineOf(sf, p.name.getStart(sf));
        for (const value of literals(p.initializer, sf)) for (const v of [...colorFindings({ prop, value, line }), ...spacingFindings({ prop, value, line }, scales)]) out.push({ line: v.line, message: `inline style: ${v.message}; move it into CSS or pass it as a custom property` });
      }
    }
  }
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

function fontFamilyToken(file, text) {
  const fonts = fontTokens(), out = [];
  const tokens = [...fonts].map((f) => `var(--${f})`).join(' or ');
  for (const d of cssDecls(text)) {
    const v = d.value.trim();
    if (d.prop === 'font' && !isCssWide(v)) out.push({ line: d.line, message: `font: ${v}: the font shorthand sets a family and a size by hand; use font-family: ${tokens} and a type size with its line height` });
    if (d.prop !== 'font-family' || isCssWide(v)) continue;
    const m = /^var\(\s*--([\w-]+)\s*\)$/.exec(v);
    if (m && fonts.has(m[1])) continue;
    out.push({ line: d.line, message: m ? `font-family: ${v}: --${m[1]} is not a font token; use ${tokens}` : `font-family: ${v}: use ${tokens}, never a named face, a generic family, a literal stack or a fallback` });
  }
  return out;
}

function typeRoleSize(file, text) {
  const steps = roleSteps(), heroes = heroSteps(), out = [];
  const list = [...steps].sort((a, b) => parseFloat(a.replace('-', '.')) - parseFloat(b.replace('-', '.'))).concat([...heroes].map((h) => `${h} (one hero per page)`)).join(', ');
  // The hero step is one use per page: the first rule's selector that sets it; the same selector again (a media query) is the same use.
  let hero = null;
  for (const rule of parseCss(text)) for (const d of rule.decls) {
    const v = d.value.trim();
    if (d.prop !== 'font-size' || isCssWide(v)) continue;
    const m = SIZE_VAR.exec(v);
    if (!m) out.push({ line: d.line, message: `font-size: ${v}: pick a type role's size, var(--type-size-<step>) for a step a role uses (${list})` });
    else if (heroes.has(m[1])) {
      hero ??= rule.selector;
      if (rule.selector !== hero) out.push({ line: d.line, message: `font-size: ${v} in ${rule.selector}: the hero step is one use per page, and ${hero} already takes it` });
    } else if (!steps.has(m[1])) out.push({ line: d.line, message: `font-size: ${v}: no type role uses step ${m[1]}; components use only the role steps (${list})` });
  }
  return out;
}

function typeLineHeightPair(file, text) {
  const out = [];
  for (const rule of parseCss(text)) {
    const sizes = rule.decls.filter((d) => d.prop === 'font-size' && !isCssWide(d.value));
    const lines = rule.decls.filter((d) => d.prop === 'line-height' && !isCssWide(d.value));
    const sizeSteps = sizes.map((d) => SIZE_VAR.exec(d.value.trim())?.[1]).filter(Boolean);
    for (const d of sizes) {
      const step = SIZE_VAR.exec(d.value.trim())?.[1];
      if (step && !lines.some((l) => LINE_VAR.exec(l.value.trim())?.[1] === step)) out.push({ line: d.line, message: `font-size: var(--type-size-${step}) in ${rule.selector} has no line-height: var(--type-line-height-${step}) beside it in the same rule` });
    }
    for (const d of lines) {
      const step = LINE_VAR.exec(d.value.trim())?.[1];
      if (!step) out.push({ line: d.line, message: `line-height: ${d.value.trim()} in ${rule.selector} is set by hand; use var(--type-line-height-<step>) beside the matching var(--type-size-<step>)` });
      else if (!sizeSteps.includes(step)) out.push({ line: d.line, message: `line-height: var(--type-line-height-${step}) in ${rule.selector} has no font-size: var(--type-size-${step}) beside it in the same rule` });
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
// var(--accent) appears only in outline or outline-color, or in a primary button rule: a selector holding [data-variant="primary"] (the
// kit) or .os-button (the Artifact page's one button); the kit's selected
// and highlight hooks read --selected and --on-selected, which a brand may set to its accent. A highlight may read the chosen fill and
// text of kit/control.css instead: a share of --selected, which this rule holds it to.
const ACCENT_READ = /var\(\s*--accent\s*[,)]/;
function accentUse(file, text) {
  const out = [];
  for (const rule of parseCss(text)) {
    const primary = /\[data-variant="primary"\]|\.os-button(?![\w-])/.test(rule.selector);
    for (const d of rule.decls) {
      const v = d.value.trim();
      if (ACCENT_READ.test(v) && d.prop !== 'outline' && d.prop !== 'outline-color' && !primary) out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: the accent marks only the focus outline and the primary button fill; read --selected for a selected or highlighted state` });
      if (/^--orr-chosen-fill$/.test(d.prop) && !/^color-mix\(\s*in srgb,\s*var\(--selected\)/.test(v)) out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: mix it from var(--selected)` });
      if (d.prop === '--orr-highlight-fill' && v === 'var(--orr-chosen-fill)') continue;
      if (d.prop === '--orr-highlight-text' && v === 'var(--orr-chosen-text)') continue;
      if (/^--orr-(selected|highlight)-fill$/.test(d.prop) && v !== 'var(--selected)') out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: use var(--selected)` });
      if (/^--orr-(selected-mark|highlight-text)$/.test(d.prop) && v !== 'var(--on-selected)') out.push({ line: d.line, message: `${d.prop}: ${v} in ${rule.selector}: use var(--on-selected)` });
    }
  }
  return out;
}

// ---- CSS in HTML: each <style> block, parsed with its own starting line, and each element's style attribute.
const styleBlocks = (text) => [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => {
  const at = m.index + m[0].indexOf('>') + 1;
  return { css: m[1], line: text.slice(0, at).split('\n').length };
});
const cssRulesOf = (file, text) => (HTML_EXT.includes(path.extname(file)) ? styleBlocks(text).flatMap((b) => parseCss(b.css, b.line)) : parseCss(text));

// ---- Mono only for code (floor). The mono face is for literal code, hashes, file paths and commands. A font-family or font that reads
// --font-mono or --kit-font-mono, or names monospace or ui-monospace, fails unless every selector of its rule targets code, pre, kbd or
// samp, carries [data-code], or the rule is marked /* orrery-code */. Dates, counts, labels, metadata and headings use the data role:
// the brand's sans with tabular numerals. HTML is read in its <style> blocks and style attributes.
const MONO = /var\(\s*--(?:kit-)?font-mono\s*[,)]|(?:^|[\s,"'])(?:ui-)?monospace(?:$|[\s,;"'])/i;
const CODE_ELEMENT = /(?:^|[\s>+~(,])(?:code|pre|kbd|samp)(?![\w-])|\[data-code\b/;
/** The subject compound of each selector in a list: the part after the last combinator, pseudo-elements dropped. */
function subjects(selector) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of selector) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map((sel) => {
    let d = 0, last = 0;
    const t = sel.trim();
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (ch === '(' || ch === '[') d++;
      else if (ch === ')' || ch === ']') d--;
      else if (d === 0 && /[\s>+~]/.test(ch)) last = i + 1;
    }
    return ` ${t.slice(last).replace(/::[\w-]+(\([^)]*\))?$/, '').trim()}`;
  });
}
const monoMessage = (where) => `mono on ${where}: mono is for literal code, hashes, paths and commands only; set numbers, dates, labels, metadata and headings in the sans (the data role, with tabular numerals), or mark a code-like rule /* orrery-code */`;
function monoOutsideCode(file, text) {
  const out = [];
  for (const rule of cssRulesOf(file, text)) {
    if (rule.code || /^@/.test(rule.selector)) continue;
    const codeOnly = subjects(rule.selector).every((s) => CODE_ELEMENT.test(s));
    if (codeOnly) continue;
    for (const d of rule.decls) if ((d.prop === 'font-family' || d.prop === 'font') && MONO.test(d.value)) out.push({ line: d.line, message: monoMessage(rule.selector) });
  }
  if (HTML_EXT.includes(path.extname(file))) {
    const body = blankComments(text, '.html').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
    for (const m of body.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
      const style = /\bstyle\s*=\s*("([^"]*)"|'([^']*)')/i.exec(m[2]);
      const css = style ? style[2] ?? style[3] : '';
      if (!/font(-family)?\s*:[^;]*/i.test(css) || !MONO.test(/font(?:-family)?\s*:([^;]*)/i.exec(css)[1])) continue;
      if (/^(code|pre|kbd|samp)$/i.test(m[1]) || /\bdata-code\b/.test(m[2])) continue;
      out.push({ line: body.slice(0, m.index).split('\n').length, message: monoMessage(`a <${m[1].toLowerCase()}> style attribute`) });
    }
  }
  return out;
}

// ---- Eyebrows (floor). A small label set directly above a heading or a hero number is slop: the heading or the lead says it.
// Flagged: an element immediately followed, as the next element in the same parent with no text between, by an h1, h2 or h3, an element
// with role="heading", a class title, heading, stat or display, or a component whose name ends in Title or Heading, when the first element
// (a) carries a class whose last hyphen- or underscore-separated segment is eyebrow, kicker, overline, label, caption or pretitle, or is a
// component whose name ends in one of those, or (b) is uppercased by its style attribute or by a class rule (in the file's <style> blocks,
// or in a CSS file a JSX or TSX file imports by relative path) that also sets a small size (a type step of 13 or under, 13px or under,
// under 0.9em or 0.9rem) or tracks the letters (a positive em or px letter-spacing, or var(--tracking-wide)). Read in HTML and in JSX and TSX (string className values, and the string parts of
// templates and calls).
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
const isHead = (el) => /^h[1-3]$/.test(el.tag) || el.role === 'heading' || el.classes.some((c) => HEAD_CLASSES.has(c)) || /(?:^|\.)\w*(Title|Heading)$/.test(el.tag);
const eyebrowWhy = (el, caps) => {
  const cls = el.classes.find((c) => EYEBROW_WORDS.has(lastSeg(c)));
  if (cls) return `class ${cls}`;
  const comp = /(Eyebrow|Kicker|Overline|Label|Caption|Pretitle)$/.exec(el.tag);
  if (comp && /^[A-Z]/.test(el.tag)) return `<${el.tag}>`;
  if (el.caps) return 'uppercase small or tracked type';
  const c = el.classes.find((x) => caps.has(x));
  return c ? `class ${c}, uppercase small or tracked type` : null;
};
const headName = (el) => (/^h[1-3]$/.test(el.tag) || /^[A-Z]/.test(el.tag) ? `<${el.tag}>` : `the ${el.classes.find((c) => HEAD_CLASSES.has(c)) ?? 'heading'} element`);
const eyebrowMessage = (why, head) => `eyebrow: an element (${why}) sits directly above ${head}; drop it and let the heading or the lead say it`;
const inlineCaps = (style) => capsOf(style.split(';').map((x) => { const i = x.indexOf(':'); return { prop: x.slice(0, i).trim().toLowerCase(), value: x.slice(i + 1) }; }).filter((d) => d.prop));

function eyebrowHtml(text) {
  const out = [], caps = capsClasses(styleBlocks(text).flatMap((b) => parseCss(b.css, b.line)));
  const body = blankComments(text, '.html').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
  const stack = [{ tag: '#root', last: null }];
  const re = /<(\/?)([a-zA-Z][\w-]*)\b([^>]*?)(\/?)>|([^<]+)/g;
  for (const m of body.matchAll(re)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { if (m[5].trim()) top.last = null; continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const at = stack.map((f) => f.tag).lastIndexOf(tag);
      if (at > 0) { const el = stack[at]; stack.length = at; stack[at - 1].last = el; }
      continue;
    }
    const attr = (name) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(m[3]);
    const a = attr('class'), r = attr('role'), st = attr('style');
    const el = { tag, classes: (a ? a[2] ?? a[3] : '').split(/\s+/).filter(Boolean), role: r ? r[2] ?? r[3] : '', caps: st ? inlineCaps(st[2] ?? st[3]) : false, line: body.slice(0, m.index).split('\n').length, last: null };
    const prev = top.last;
    if (prev && isHead(el)) { const why = eyebrowWhy(prev, caps); if (why) out.push({ line: prev.line, message: eyebrowMessage(why, headName(el)) }); }
    if (VOID.has(tag) || m[4]) top.last = el;
    else stack.push(el);
  }
  return out;
}

/** The string text of a className value: a string, a template's literal parts, or the string arguments of a call. */
function classText(expr) {
  const out = [], todo = expr ? [expr] : [];
  while (todo.length) {
    const e = todo.pop();
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) out.push(e.text);
    else if (ts.isJsxExpression(e) && e.expression) todo.push(e.expression);
    else if (ts.isTemplateExpression(e)) out.push(e.head.text, ...e.templateSpans.map((s) => s.literal.text));
    else if (ts.isCallExpression(e)) todo.push(...e.arguments);
    else if (ts.isConditionalExpression(e)) todo.push(e.whenTrue, e.whenFalse);
    else if (ts.isBinaryExpression(e)) todo.push(e.left, e.right);
    else if (ts.isParenthesizedExpression(e)) todo.push(e.expression);
  }
  return out.join(' ');
}
function jsxEl(node, sf) {
  const open = ts.isJsxElement(node) ? node.openingElement : node;
  const attr = (name) => open.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === name);
  const cls = attr('className') ?? attr('class'), role = attr('role'), style = attr('style');
  let caps = false;
  const obj = style?.initializer && ts.isJsxExpression(style.initializer) && style.initializer.expression && ts.isObjectLiteralExpression(style.initializer.expression) ? style.initializer.expression : null;
  if (obj) caps = capsOf(obj.properties.filter((p) => ts.isPropertyAssignment(p) && (ts.isStringLiteral(p.initializer) || ts.isNumericLiteral(p.initializer))).map((p) => ({ prop: p.name.getText(sf).replace(/['"]/g, '').replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), value: ts.isNumericLiteral(p.initializer) ? `${p.initializer.text}px` : p.initializer.text })));
  return {
    tag: open.tagName.getText(sf),
    classes: classText(cls?.initializer).split(/\s+/).filter(Boolean),
    role: role?.initializer && ts.isStringLiteral(role.initializer) ? role.initializer.text : '',
    caps,
    line: lineOf(sf, node.getStart(sf)),
  };
}
function eyebrowJsx(file, sf) {
  const out = [];
  const rules = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const spec = st.moduleSpecifier.text;
    const f = path.resolve(path.dirname(file), spec);
    if (spec.startsWith('.') && spec.endsWith('.css') && fs.existsSync(f)) rules.push(...parseCss(fs.readFileSync(f, 'utf8')));
  }
  const caps = capsClasses(rules);
  for (const node of nodes(sf)) {
    if (!ts.isJsxElement(node) && !ts.isJsxFragment(node)) continue;
    let prev = null;
    for (const kid of node.children) {
      if (ts.isJsxText(kid)) { if (kid.text.trim()) prev = null; continue; }
      if (ts.isJsxExpression(kid)) { if (kid.expression) prev = null; continue; }
      if (!ts.isJsxElement(kid) && !ts.isJsxSelfClosingElement(kid)) { prev = null; continue; }
      const el = jsxEl(kid, sf);
      if (prev && isHead(el)) { const why = eyebrowWhy(prev, caps); if (why) out.push({ line: prev.line, message: eyebrowMessage(why, headName(el)) }); }
      prev = el;
    }
  }
  return out;
}
const eyebrowLabel = (file, text, sf) => (sf ? eyebrowJsx(file, sf) : eyebrowHtml(text));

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
  'literal-color': { exts: CSS_EXT, run: literalColor },
  'literal-spacing': { exts: CSS_EXT, run: literalSpacing },
  'control-min-size': { exts: CSS_EXT, run: controlMinSize },
  'inline-style-literal': { exts: ['.tsx', '.jsx'], run: inlineStyle },
  'em-dash': { exts: [...CSS_EXT, ...JS_EXT, ...HTML_EXT], run: emDash },
  'font-family-token': { exts: CSS_EXT, run: fontFamilyToken },
  'type-role-size': { exts: CSS_EXT, run: typeRoleSize },
  'type-line-height-pair': { exts: CSS_EXT, run: typeLineHeightPair },
  'accent-use': { exts: CSS_EXT, run: accentUse },
  'mono-outside-code': { exts: [...CSS_EXT, ...HTML_EXT], run: monoOutsideCode },
  'eyebrow-label': { exts: ['.tsx', '.jsx', ...HTML_EXT], run: eyebrowLabel },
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
  if (CSS_EXT.includes(ext) && only.some((id) => ALLOWABLE.includes(id))) {
    const parsed = parseCss(text);
    for (const d of parsed.flatMap((r) => r.decls)) {
      for (const a of d.allows) {
        if (!ALLOWABLE.includes(a.rule)) { all.push(marker(a.line, `unknown rule id ${a.rule}; valid ids: ${ALLOWABLE.join(', ')}`)); continue; }
        if (!only.includes(a.rule)) continue;
        if (!/[A-Za-z]{3,}/.test(a.reason)) { all.push(marker(a.line, `orrery-allow: ${a.rule} needs a reason, a word of 3 or more letters`)); continue; }
        const mine = all.filter((f) => f.rule === a.rule && f.declKey === declKey(d));
        if (!mine.length) { all.push(marker(a.line, `unused orrery-allow: ${a.rule} excuses nothing on the next declaration (stale, wrong rule, or already compliant)`)); continue; }
        for (const f of mine) { f.allowed = a.reason; f.markerLine = a.line; }
      }
    }
    for (const a of parsed.orphans) all.push(marker(a.line, `unused orrery-allow: ${a.rule} has no declaration after it`));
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
