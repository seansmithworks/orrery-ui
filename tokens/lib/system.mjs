// Orrery system scales and motion: everything outside the Artifact contract.
// Source: base/scales.tokens.json, base/motion.tokens.json, base/kit.tokens.json, brands/<brand>/elevation.tokens.json.
// A top-level group flagged $extensions.com.orrery.system is skipped by the Artifact emitters (emit.mjs)
// and written here instead, into css/<brand>.system.css, js/orrery.motion.mjs and new Swift enums.
import { dim } from './emit.mjs';
import { gridCss } from './grid.mjs';
import { blockOnly, groundDeclarations, pageDeclarations } from './ground.mjs';

const ext = (node) => node?.$extensions?.['com.orrery'] ?? {};
const aliasOf = (v) => (typeof v === 'string' && /^\{([^}]+)\}$/.exec(v)?.[1]) || null;
/** The parts of a resolved shadow that are drawn: an empty list, a clear color, or no offset, blur and spread draws nothing. */
export const drawnShadows = (value) => [value].flat().filter((s) => s && (s.color?.alpha ?? 1) > 0 && [s.offsetX, s.offsetY, s.blur, s.spread].some((v) => v?.value));
const leaves = (g) => Object.entries(g ?? {}).filter(([k]) => !k.startsWith('$'));
const camel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const typeName = (s) => camel(s).replace(/^./, (c) => c.toUpperCase());

export const HIT_TARGET_FLOOR = 44;
const HIT_TARGET = 'target.hit-target-min';

// ---- Springs. Stored in the form they were dialed in. One conversion rule per platform:
//   web:   a Motion transition object, { type: "spring", ...the stored numbers } (what src/motion.ts mergeTransition builds).
//   Swift: OrrerySpring(mass, stiffness, damping) -> Animation.interpolatingSpring; a spring with no mass gets 1, Motion's default.
// Only the stiffness/damping(/mass) form has a rule. Any other form stops the build.
const SPRING_KEYS = ['stiffness', 'damping', 'mass'];
export const REDUCED_FORMS = ['opacity', 'none', 'instant'];
const springs = (doc) => Object.entries(ext(doc).motion?.spring ?? {}).map(([name, s]) => [name, Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('$')))]);
const springProblem = (s) => {
  const keys = Object.keys(s);
  const unknown = keys.filter((k) => !SPRING_KEYS.includes(k));
  if (unknown.length || !('stiffness' in s) || !('damping' in s)) return `has no conversion rule for { ${keys.join(', ')} }; only stiffness, damping and optional mass are converted`;
  const bad = keys.find((k) => typeof s[k] !== 'number' || !(s[k] > 0));
  return bad ? `${bad} must be a number above 0` : null;
};

// ---- Elevation. Level names are shared; each brand picks how a level is drawn.
// A shadow level may also carry an outline: give it a line and a line-width.
const DRAW = { fill: ['fill'], hairline: ['fill', 'line', 'line-width'], shadow: ['fill', 'shadow'] };
const PART = { fill: /^color\./, line: /^color\./, 'line-width': /^border\./, shadow: /^shadow\./ };
const LINE = ['line', 'line-width'];
const outlined = (l) => l.draw === 'hairline' || (l.draw === 'shadow' && LINE.every((p) => l.node[p]));
const partsOf = (l) => [...DRAW[l.draw], ...(l.draw === 'shadow' && LINE.some((p) => l.node[p]) ? LINE : [])];
const levels = (doc) => leaves(doc.elevation).map(([name, node]) => ({ name, n: name.replace(/^level-/, ''), node, draw: ext(node).draw })).filter((l) => l.draw !== undefined);

// ---- Kit hooks (base/kit.tokens.json). A value that aliases a token is written as that token's custom property,
// so it follows the brand; only font families, the contract dimension groups and the grid have one.
// A step hook (step-<name>) aliases a type step and writes the pair, so a size never parts from its line height.
const KIT_ALIAS = /^(font|spacing|radius|border|grid)\./;
const STEP_HOOK = /^step-/;
const TYPE_STEP = /^type\.size\.([\w-]+)$/;
const varOf = (p) => (p.startsWith('font.') ? `--font-${p.split('.').pop()}` : `--${p.split('.').pop()}`);
const kitValue = (t) => {
  const a = aliasOf(t.original);
  if (a) return `var(${varOf(a)})`;
  if (t.type === 'string') return t.value;
  return t.type === 'fontWeight' || t.type === 'number' ? String(t.value) : dim(t.value);
};

/** The lines one hook writes. Some say more than one thing: a step is a size and its line height, and CSS asks a 0 or 1 of the rest. */
function kitLines(name, tokens) {
  const t = tokens[`kit.${name}`];
  if (STEP_HOOK.test(name)) {
    const step = TYPE_STEP.exec(aliasOf(t.original))[1], role = name.slice('step-'.length);
    const pair = (as, k) => [`--kit-size-${as}: var(--type-size-${k});`, `--kit-line-${as}: var(--type-line-height-${k});`];
    // What is typed on a touch screen: the reading step, but never under 16px, where a phone zooms into the field.
    if (role === 'read') return [...pair(role, step), ...pair('typed', t.value.value < 16 ? '16' : step)];
    // A phone: an amount such as $48,312.07 is wider than the screen in a wide face past 44px.
    // less is the step under each, for a number that runs out of room (kit/figure).
    if (role === 'figure-l') {
      const px = t.value.value, less = (at) => (at > 44 ? '44' : at > 30 ? '30' : '22');
      return [...pair(role, step), ...pair('figure-l-narrow', px > 44 ? '44' : step), ...pair('figure-l-less', less(px)), ...pair('figure-l-narrow-less', less(Math.min(px, 44)))];
    }
    // Where the header is narrower than a desktop's, and on the narrowest phone, a common word of fourteen letters has to fit.
    if (role === 'page-l') return [...pair(role, step), ...pair('page-l-mid', t.value.value > 44 ? '44' : step)];
    if (role === 'page-narrow') return [...pair(role, step), ...pair('page-narrow-least', t.value.value > 30 ? '30' : step)];
    // A long amount in a row of size l, whole on a phone in a wide face.
    if (role === 'heading') return [...pair(role, step), ...pair('amount', t.value.value > 22 ? '22' : step)];
    // Past 30px a long amount is wider than a phone or a card, so it is drawn to fit (kit/figure).
    if (role === 'figure') return [...pair(role, step), `--kit-figure-fit: ${t.value.value > 30 ? 1 : 0};`];
    return pair(role, step);
  }
  const lines = [`--kit-${name}: ${kitValue(t)};`];
  // Drawn shorter than the hit target, a control has to reach past its own box (kit/field, kit/select, kit/composer).
  if (name === 'control-height') lines.push(`--kit-control-tight: ${t.value.value < tokens[HIT_TARGET].value.value ? 1 : 0};`);
  if (name === 'figure-mono') lines.push(`--kit-font-figure: var(--font-${t.value ? 'mono' : 'display'});`, `--kit-font-figure-cell: var(--font-${t.value ? 'mono' : 'sans'});`);
  return lines;
}

/** How far a level's shadow falls past the sides of its box, in px: the furthest of any of its parts, in any mode, so a layout that makes room for it is one layout. */
const reachOf = (modes, l) => Math.max(0, ...modes.flatMap(({ doc, tokens }) => {
  if (ext(doc.elevation?.[l.name]).draw !== 'shadow') return [];
  return drawnShadows(tokens[`elevation.${l.name}.shadow`].value).filter((s) => !s.inset).map((s) => Math.abs(s.offsetX.value) + s.blur.value + s.spread.value);
}));

// The lengths a kit hook may take, in px unless a third entry names the unit. A control is drawn from the size s Button's height up to one that still fits a phone's row. Text is held to what
// can be read, and a title to what a narrow screen can hold.
export const KIT_PX = {
  'control-height': [32, 56],
  'step-small': [12, 16],
  'step-body': [13, 20],
  'step-read': [14, 22],
  'step-ask': [14, 30],
  'step-title': [14, 30],
  'step-heading': [16, 44],
  'step-page': [17, 44],
  'step-page-l': [22, 96],
  'step-page-narrow': [17, 44],
  'step-figure': [22, 64],
  'step-figure-l': [25, 96],
  'control-pad': [8, 32],
  'icon-size': [12, 28],
  'thread-gap': [8, 64],
  'word-room': [-0.1, 0.5, 'em'],
};

// A corner: the px a card's may be, or more than any part is tall, which draws a pill.
const KIT_CORNER = { 'radius-button': [0, 28, 9999] };

// A Heading's four levels, the last one set at the reading step: each larger than the next, or two levels look the same.
const LADDER = ['step-page', 'step-heading', 'step-title', 'step-read'];

// The numbers a kit hook may take: from 0 up to `to`, or one of `only`. A share of the selected fill is a tint or the solid fill and nothing
// between: at 0.2 the status words of a current row fall under 4.5:1, and 0.12 is the largest tint that keeps them over it.
const SWITCH = { only: [0, 1] }, CHOSEN = { to: 0.12, only: [1] };
export const KIT_RANGE = {
  'chosen-fill': CHOSEN,
  'nav-active-fill': CHOSEN,
  'floating-edge': { to: 1 },
  'floating-lift': { to: 0.1 },
  'callout-tint': { to: 1 },
  'secondary-fill': SWITCH,
  'fill-edge': SWITCH,
  'tabbar-active-fill': SWITCH,
  'message-bubble-selected': SWITCH,
  'control-shadow': SWITCH,
  'figure-mono': SWITCH,
  'field-rule': SWITCH,
  'tabs-fill': SWITCH,
  'section-side': SWITCH,
  'message-band': SWITCH,
  'figure-rule': SWITCH,
  'row-frame': SWITCH,
  'table-grid': SWITCH,
  'table-head-fill': SWITCH,
  'weight-ask': { from: 300, to: 900 },
};
const inRange = ({ from = 0, to, only = [] }, v) => typeof v === 'number' && (only.includes(v) || (v >= from && v <= to));
const rangeText = ({ from = 0, to, only = [] }) => (to === undefined ? only.join(' or ') : [`${from} to ${to}`, ...only].join(', or '));

/** Failure lines for every spring that does not declare its reduced-motion form ($reduced) as one of REDUCED_FORMS. */
export function reducedMotionGate(doc, where) {
  const bad = [];
  for (const name of Object.keys(ext(doc).motion?.spring ?? {})) {
    const form = ext(doc).motion.spring[name].$reduced;
    if (!REDUCED_FORMS.includes(form)) bad.push(`reduced motion form missing: ${name} (${where}) has $reduced ${form === undefined ? 'unset' : JSON.stringify(form)}; use ${REDUCED_FORMS.join(', ')}`);
  }
  return bad;
}

// ---- Neutral. DESIGN.md, Foundations, Color: brand orrery is neutral, hue enters only through a brand file.
// The roles a page is made of. Measured as OKLCH chroma; the most chromatic of them today (text-muted) is about 0.008.
export const NEUTRAL_ROLES = ['page', 'layer-1', 'layer-2', 'text', 'text-muted'];
export const NEUTRAL_CHROMA = 0.01;
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** OKLCH chroma of an srgb color (Ottosson's OKLab matrices). */
export function oklchChroma([r8, g8, b8]) {
  const [r, g, b] = [r8, g8, b8].map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return Math.hypot(1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}

/** Failure lines for one mode of brand orrery: a page, layer or text role with an OKLCH chroma of NEUTRAL_CHROMA or more. */
export function neutralGate(tokens, where) {
  const bad = [];
  for (const role of NEUTRAL_ROLES) {
    const id = `color.${role}`, c = tokens[id]?.value;
    if (!c) bad.push(`not neutral: ${id} (${where}) is missing`);
    else if (c.colorSpace !== 'srgb') bad.push(`not neutral: ${id} (${where}) is in ${c.colorSpace}; the neutral gate reads srgb`);
    else {
      const chroma = oklchChroma(c.components);
      if (chroma >= NEUTRAL_CHROMA) bad.push(`not neutral: ${id} (${where}) is ${c.hex ?? JSON.stringify(c.components)}, OKLCH chroma ${chroma.toFixed(4)}; brand orrery's page, layer and text roles stay under ${NEUTRAL_CHROMA}. Hue enters only through a brand file.`);
    }
  }
  return bad;
}

/** Failure lines for one mode: hit target under the floor, a spring with no conversion rule, a kit hook not written or outside KIT_RANGE, an elevation level the emitters cannot draw. */
export function systemGate(tokens, doc, where) {
  const bad = [];
  const hit = tokens[HIT_TARGET];
  if (!hit) bad.push(`hit target missing: ${HIT_TARGET} (${where})`);
  else if (hit.value.unit !== 'px' || !(hit.value.value >= HIT_TARGET_FLOOR)) bad.push(`hit target too small: ${HIT_TARGET} (${where}) is ${dim(hit.value)}; the floor is ${HIT_TARGET_FLOOR}px`);
  for (const [name, s] of springs(doc)) {
    const why = springProblem(s);
    if (why) bad.push(`spring not converted: ${name} (${where}) ${why}`);
  }
  bad.push(...reducedMotionGate(doc, where));
  for (const [name] of leaves(doc.kit)) {
    const t = tokens[`kit.${name}`], a = aliasOf(t?.original);
    const step = STEP_HOOK.test(name);
    if (step && !tokens[`type.line-height.${TYPE_STEP.exec(a ?? '')?.[1]}`]) bad.push(`kit hook not written: kit.${name} (${where}) is ${JSON.stringify(t?.original)}; point it at a type step that has a line height, for example {type.size.16}`);
    else if (a && !step && !KIT_ALIAS.test(a)) bad.push(`kit hook not written: kit.${name} (${where}) points at {${a}}; a kit hook aliases only font, spacing, radius, border or grid`);
    else if (!a && t?.type === 'fontFamily') bad.push(`kit hook not written: kit.${name} (${where}) is a literal font stack; point it at a font token, for example {font.sans}`);
    const [from, to, unit = 'px'] = (Object.hasOwn(KIT_PX, name) && KIT_PX[name]) || [], v = t?.value;
    const said = () => (v?.unit ? dim(v) : JSON.stringify(v));
    // 0 is written without a unit in mind: 0px of room between words is 0em.
    if (from !== undefined && !((v?.unit === unit || v?.value === 0) && v.value >= from && v.value <= to)) bad.push(`kit hook out of range: kit.${name} (${where}) is ${said()}; use ${from}${unit} to ${to}${unit}`);
    const [square, round, pill] = (Object.hasOwn(KIT_CORNER, name) && KIT_CORNER[name]) || [];
    if (pill && !(v?.unit === 'px' && ((v.value >= square && v.value <= round) || v.value === pill))) bad.push(`kit hook out of range: kit.${name} (${where}) is ${said()}; use ${square}px to ${round}px, or ${pill}px for a pill`);
    const range = Object.hasOwn(KIT_RANGE, name) ? KIT_RANGE[name] : null;
    if (range && !inRange(range, t?.value)) bad.push(`kit hook out of range: kit.${name} (${where}) is ${typeof t?.value === 'number' ? t.value : JSON.stringify(t?.value)}; use ${rangeText(range)}`);
  }
  LADDER.slice(1).forEach((name, i) => {
    const over = tokens[`kit.${LADDER[i]}`]?.value, under = tokens[`kit.${name}`]?.value;
    if (over && under && !(over.value > under.value)) bad.push(`kit steps out of order: kit.${LADDER[i]} (${where}) is ${dim(over)} and kit.${name} is ${dim(under)}; a heading is larger than the level under it, and the last level than what is read`);
  });
  for (const l of levels(doc)) {
    const id = `elevation.${l.name}`;
    if (!DRAW[l.draw]) bad.push(`elevation not drawn: ${id} (${where}) has draw "${l.draw}"; use fill, hairline or shadow`);
    else for (const part of partsOf(l)) {
      if (!PART[part].test(aliasOf(tokens[`${id}.${part}`]?.original) ?? '')) bad.push(`elevation not drawn: ${id}.${part} (${where}) must point at a role, for example ${part === 'shadow' ? '{shadow.shadow-lift}' : '{color.layer-1}'}`);
    }
  }
  return bad;
}

// Numbered steps by size; a named step (display, the hero) after them.
const stepNum = (k) => (/^\d/.test(k) ? parseFloat(k.replace('-', '.')) : Infinity);
const stepOrder = (a, b) => stepNum(a) - stepNum(b) || (a < b ? -1 : a > b ? 1 : 0);
const typeSteps = (tokens) => Object.keys(tokens).filter((id) => id.startsWith('type.line-height.')).map((id) => id.split('.').pop()).filter((k) => tokens[`type.size.${k}`]).sort(stepOrder)
  .map((k) => ({ k, size: tokens[`type.size.${k}`].value, lineHeight: tokens[`type.line-height.${k}`].value }));
const cssValue = (t) => (t.type === 'number' ? String(t.value) : dim(t.value));
const leafOf = (t) => aliasOf(t.original).split('.').pop();

/** CSS custom properties for the system scales. Elevation points at the color and border tokens in css/<brand>.css. */
export function systemCss(modes, brandName) {
  const [{ doc, tokens }] = modes;
  const L = [
    `/* Orrery system scales, brand ${brandName}. Generated by npm run tokens:build from tokens/. Do not edit.`,
    `   Load after ${brandName}.css: elevation points at its color and border tokens.`,
    '   Breakpoints are here for scripts and docs; a media query cannot read a custom property. */',
    ':root {',
  ];
  for (const s of typeSteps(tokens)) L.push(`  --type-size-${s.k}: ${dim(s.size)};`, `  --type-line-height-${s.k}: ${s.lineHeight};`);
  for (const gname of ['grid', 'breakpoint', 'target', 'tracking']) for (const [name] of leaves(doc[gname])) L.push(`  --${name}: ${cssValue(tokens[`${gname}.${name}`])};`);
  for (const [name] of leaves(doc.kit)) L.push(...kitLines(name, tokens).map((l) => `  ${l}`));
  // --font-display: a brand that sets font.display writes it in <brand>.css; any other brand's display face is its title face.
  if (!tokens['font.display']) L.push('  --font-display: var(--kit-font-display);');
  const grid = gridCss(tokens);
  L.push(...grid.root);
  for (const l of levels(doc)) {
    const part = (p) => `var(--${leafOf(tokens[`elevation.${l.name}.${p}`])})`;
    L.push(`  --elevation-${l.n}-fill: ${part('fill')};`);
    L.push(`  --elevation-${l.n}-border: ${outlined(l) ? `${part('line-width')} solid ${part('line')}` : 'none'};`);
    L.push(`  --elevation-${l.n}-shadow: ${l.draw === 'shadow' ? part('shadow') : 'none'};`);
    if (l.name === 'level-1') L.push(`  --elevation-1-reach: ${reachOf(modes, l)}px;`); // the level a Card stands on
  }
  for (const [name, s] of springs(doc)) for (const k of SPRING_KEYS) if (k in s) L.push(`  --spring-${name}-${k}: ${s[k]};`);
  L.push('}', ...grid.steps, ...groundCss(modes));
  return L.join('\n') + '\n';
}

/** Which way hover and press shade a filled part whose words would not hold (lib/worked.mjs). Only a person's own brand has any. */
export const STATES = ['accent', 'negative', 'selected', 'toggle'];

/**
 * What follows the mode in the system file, in the selectors <brand>.css writes its colors in: the colored ground's custom
 * properties (lib/ground.mjs) and the state inks. One block for each mode, never a second: an app that runs its own dark
 * mode has that one block rewritten (scripts/add-kit/fit.mjs).
 */
function groundCss(modes) {
  const clear = ['/* Set on a colored ground alone: a brand scoped to an element inside one starts without them. */', ':root {', ...blockOnly.map((l) => `  ${l}`), '}'];
  const ground = modes.every((m) => m.ground); // false where the brand opted out of its accent
  const states = modes.some((m) => Object.keys(m.states ?? {}).length);
  if (!ground && !states) return clear;
  const [first, ...rest] = modes, { doc, tokens } = first;
  const shades = (m) => (states ? STATES.map((name) => `--${name}-state: ${m.states[name] ?? 'initial'};`) : []);
  const declared = (m) => [...(ground ? groundDeclarations(m.ground) : []), ...shades(m)];
  const indent = (lines, by) => lines.map((l) => ' '.repeat(by) + l);
  // Elevation points at roles, so it is turned with them: the same drawing, over the block's roles.
  const block = !ground ? [] : levels(doc).flatMap((l) => {
    const leaf = (p) => leafOf(tokens[`elevation.${l.name}.${p}`]);
    return [`--ground-accent-elevation-${l.n}-fill: var(--ground-accent-${leaf('fill')});`, `--ground-accent-elevation-${l.n}-border: ${outlined(l) ? `var(--${leaf('line-width')}) solid var(--ground-accent-${leaf('line')})` : 'none'};`];
  });
  const page = levels(doc).flatMap((l) => ['fill', 'border'].map((p) => `--ground-page-elevation-${l.n}-${p}: var(--elevation-${l.n}-${p});`));
  const L = [...clear,
    ...(ground ? ['/* A solid block of the accent, data-ground="accent" (kit/ground/ground.css). --ground-accent-* is each role on it, worked out from the brand by', '   tokens/lib/ground.mjs; --ground-page-* is each role as it is on the page, for what floats over the block. */'] : []),
    ...(states ? ['/* --*-state: where hover and press shade away from the words on a fill, so they still read. */'] : []),
    ':root {', ...indent([...(ground ? [...groundDeclarations(first.ground), ...block, ...pageDeclarations(doc, first.ground), ...page] : []), ...shades(first)], 2), '}'];
  for (const m of rest) {
    L.push(`@media (prefers-color-scheme: ${m.id}) {`, `  :root:not([data-theme="${first.id}"]) {`, ...indent(declared(m), 4), '  }', '}');
    L.push(`:root[data-theme="${m.id}"] {`, ...indent(declared(m), 2), '}');
  }
  return L;
}

/** Motion (motion.dev) transition objects, one export per spring. */
export function motionModule(doc) {
  const L = ['// Orrery motion. Generated by npm run tokens:build from tokens/. Do not edit.', '// One Motion transition object per dialed spring.'];
  for (const [name, s] of springs(doc)) {
    const node = ext(doc).motion.spring[name];
    L.push(`/** ${node.$description} */`, `export const ${camel(name)} = { type: "spring", ${SPRING_KEYS.filter((k) => k in s).map((k) => `${k}: ${s[k]}`).join(', ')} };`);
  }
  return L.join('\n') + '\n';
}

const SWIFT_SYSTEM_HEADER = `
// ---- Orrery system scales and motion (outside the Artifact contract).
public struct OrreryTypeStep: Sendable {
    public let size: CGFloat
    /// Line height as a multiple of size.
    public let lineHeight: CGFloat
}

public struct OrreryElevation: Sendable {
    public enum Draw: Sendable { case fill, hairline }
    public let draw: Draw
    public let fill: Color
    /// The hairline color; nil when the level is drawn as fill only.
    public let line: Color?
    public let lineWidth: CGFloat
}
`;

function swiftSystemBrand(modes, brandName) {
  const [{ doc, tokens }] = modes;
  const L = [`public extension OrreryTokens.${typeName(brandName)} {`];
  const open = (name) => L.push(`    enum ${name} {`);
  const line = (text) => L.push(`        ${text}`);
  const value = (id) => tokens[id].value;
  open('TypeSteps');
  for (const s of typeSteps(tokens)) line(`public static let step${/^\d/.test(s.k) ? s.k.replace('-', '_') : typeName(s.k)} = OrreryTypeStep(size: ${s.size.value}, lineHeight: ${s.lineHeight})`);
  L.push('    }');
  open('Grid');
  for (const [name] of leaves(doc.grid)) {
    const t = tokens[`grid.${name}`];
    line(`public static let ${camel(name.replace(/^grid-/, ''))}: ${t.type === 'number' ? 'Int' : 'CGFloat'} = ${t.type === 'number' ? t.value : t.value.value}`);
  }
  L.push('    }');
  open('Breakpoints');
  for (const [name] of leaves(doc.breakpoint)) line(`public static let ${camel(name.replace(/^breakpoint-/, 'min-'))}: CGFloat = ${value(`breakpoint.${name}`).value}`);
  L.push('    }');
  open('HitTarget');
  line(`public static let min: CGFloat = ${value(HIT_TARGET).value}`);
  L.push('    }');
  open('Elevation');
  for (const l of levels(doc)) {
    const role = (p, group) => `${group}.${camel(leafOf(tokens[`elevation.${l.name}.${p}`]))}`;
    const hairline = outlined(l); // Swift draws no shadow yet: such a level is its fill, or its fill and line
    line(`/// ${l.node.$description}`);
    line(`public static let ${camel(l.name)} = OrreryElevation(draw: .${hairline ? 'hairline' : 'fill'}, fill: ${role('fill', 'Colors')}, line: ${hairline ? role('line', 'Colors') : 'nil'}, lineWidth: ${hairline ? role('line-width', 'Border') : '0'})`);
  }
  L.push('    }');
  open('Springs');
  for (const [name, s] of springs(doc)) line(`public static let ${camel(name)} = OrrerySpring(mass: ${s.mass ?? 1}, stiffness: ${s.stiffness}, damping: ${s.damping})`);
  L.push('    }', '}');
  return L.join('\n') + '\n';
}

/** New Swift types and, per brand, new enums. Appended to the file swift() writes. */
export const systemSwift = (brands) => [SWIFT_SYSTEM_HEADER, ...brands.map((b) => swiftSystemBrand(b.modes, b.name))].join('\n');
