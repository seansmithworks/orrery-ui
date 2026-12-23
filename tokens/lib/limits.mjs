// Limits the token source already states about its own values, checked in one place. Each gate reads one resolved mode and
// returns failure lines (none when it passes); none writes. `where` names the brand and mode.
// Where each limit is written: DESIGN.md (Foundations), tokens/README.md, or the token's own note in tokens/base/.
// The build runs every gate through checker.waive (checks.mjs), so a brand that means it opts out by the rule's id, with a reason.
import { colorOklch } from './checks.mjs';
import { dim } from './emit.mjs';

const aliasOf = (v) => (typeof v === 'string' && /^\{([^}]+)\}$/.exec(v)?.[1]) || null;
const under = (tokens, prefix) => Object.keys(tokens).filter((id) => id.startsWith(prefix));

// ---- Every brand.

// The CSS generic families: the names a browser can always draw.
const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|math|ui-(?:serif|sans-serif|monospace|rounded))$/i;
/** A font token whose stack names no generic family, so a font that does not load falls to the browser's default serif. */
export function fontFallbackGate(tokens, where) {
  return under(tokens, 'font.').filter((id) => tokens[id].type === 'fontFamily' && ![].concat(tokens[id].value).some((f) => GENERIC.test(f)))
    .map((id) => `font fallback: ${id} (${where}) is ${[].concat(tokens[id].value).map((f) => `"${f}"`).join(', ')}, with no generic family; end it in sans-serif, serif or monospace so text keeps its shape while the font loads`);
}

/** The mode a page switches to is the one its name says: in light the page is lighter than the text on it, in dark it is darker. */
export function modeGroundGate(tokens, mode, where) {
  const page = tokens['color.page']?.value, text = tokens['color.text']?.value;
  const [p, t] = [page, text].map((c) => c && colorOklch(c)?.[0]);
  if (typeof p !== 'number' || typeof t !== 'number' || !['light', 'dark'].includes(mode) || (mode === 'dark' ? p < t : p > t)) return [];
  return [`mode ground: color.page (${where}) is ${page.hex ?? 'a color'}, ${mode === 'dark' ? 'lighter' : 'darker'} than its text ${text.hex ?? ''}, so ${mode} mode shows a ${mode === 'dark' ? 'light' : 'dark'} page; give the ${mode} file its own colors, or list only the mode the brand has`];
}

/** The focus ring is wider than the shared hairline (border.line-width in base/), or it reads as one more border. `hairline` is that width in px. */
export function ringGate(tokens, hairline, where) {
  const ring = tokens['border.ring-width'];
  if (!ring || (ring.value.unit === 'px' && ring.value.value > hairline)) return [];
  return [`focus ring too thin: border.ring-width (${where}) is ${dim(ring.value)}; it must be wider than the ${hairline}px hairline (border.line-width in tokens/base), so focus does not read as one more border`];
}

/** The prose measure is in a unit that follows the text's own size. */
export function measureGate(tokens, where) {
  const t = tokens['spacing.layout-measure'];
  return !t || ['em', 'ch'].includes(t.value.unit) ? [] : [`measure unit: spacing.layout-measure (${where}) is ${dim(t.value)}; write it in em, so the line length follows the size of the text it caps`];
}

/** No tracking step is tighter than the tightest type role: each step is a tracking a type role already carries. */
export function trackingGate(tokens, where) {
  const roles = Object.entries(tokens).filter(([id, t]) => id.startsWith('type.') && t.type === 'typography' && t.value.letterSpacing?.unit === 'em').map(([id, t]) => [id, t.value.letterSpacing.value]);
  if (!roles.length) return [];
  const [role, tightest] = roles.reduce((a, b) => (b[1] < a[1] ? b : a));
  return under(tokens, 'tracking.').filter((id) => tokens[id].value.value !== 0 && (tokens[id].value.unit !== 'em' || tokens[id].value.value < tightest))
    .map((id) => `tracking too tight: ${id} (${where}) is ${dim(tokens[id].value)}; the tightest type role, ${role}, carries ${tightest}em, and a step is never tighter than a role (write it in em)`);
}

/** The current navigation item shows: a fill, a line under its label, or a label at least one weight heavier than the rest. */
export function navMarkGate(tokens, where) {
  const v = (name) => tokens[`kit.${name}`]?.value;
  const fill = v('nav-active-fill'), line = v('nav-active-underline'), weight = v('nav-active-weight'), rest = v('weight-label');
  if (fill === undefined || line === undefined || fill >= 1 || line.value >= 1 || weight - rest >= 100) return [];
  return [`current page not marked: ${where} draws the current navigation item with kit.nav-active-fill ${fill}, kit.nav-active-underline ${dim(line)} and kit.nav-active-weight ${weight} beside labels at ${rest}, so it looks like every other item; set the fill to 1, give it an underline, or make its label heavier`];
}

// The name segments that mean space, and the ones that mean a corner: the same two lists literal-spacing (rules/check-source.mjs) reads names by.
const SPACE_NAME = /(?:^|-)(?:pad|padding|gap|gutter|margin|space|spacing|inset|offset|indent)(?:-|$)/;
const RADIUS_NAME = /(?:^|-)(?:radius|radii)(?:-|$)/;
/** A kit hook that is a space or a corner points at a step of that scale (0 draws none), and a number hook keeps the range its own note states. */
export function kitScaleGate(tokens, doc, where) {
  const bad = [];
  for (const id of under(tokens, 'kit.')) {
    const t = tokens[id], name = id.slice('kit.'.length), a = aliasOf(t.original);
    if (t.type === 'dimension' && t.value.value !== 0) {
      const [kind, step] = SPACE_NAME.test(name) ? ['space', /^spacing\.space-/] : RADIUS_NAME.test(name) ? ['radius', /^radius\./] : [];
      if (kind && !(a && step.test(a))) bad.push(`off the ${kind} scale: ${id} (${where}) is ${a ? `{${a}}` : dim(t.value)}; point it at a step, for example {${kind === 'space' ? 'spacing.space-12' : 'radius.radius-control'}}`);
    }
    if (t.type === 'number') {
      const note = doc.kit[name]?.$description ?? '';
      if (/\bset 0 or 1\b/i.test(note) ? t.value !== 0 && t.value !== 1 : /\b0 to 1\b/.test(note) && !(t.value >= 0 && t.value <= 1)) bad.push(`out of range: ${id} (${where}) is ${t.value}; its note says ${/\bset 0 or 1\b/i.test(note) ? '0 or 1' : '0 to 1'}`);
    }
  }
  return bad;
}

// ---- Brand orrery, which carries the shared base scales; another brand makes its own calls here.

export const RADIUS_CAP = 12;
/** Nothing is rounder than 12px (the radius group's own note) except radius-round, the true circles. */
export function radiusCapGate(tokens, where) {
  return under(tokens, 'radius.').filter((id) => id !== 'radius.radius-round' && !(tokens[id].value.unit === 'px' && tokens[id].value.value <= RADIUS_CAP))
    .map((id) => `radius over the cap: ${id} (${where}) is ${dim(tokens[id].value)}; nothing but radius-round is larger than ${RADIUS_CAP}px`);
}

/** A step named by its size holds that size: space-12 is 12px, type.size.12-5 is 12.5px, breakpoint-768 is 768px. */
export function stepNameGate(tokens, where) {
  const bad = [];
  for (const [id, t] of Object.entries(tokens)) {
    const n = /^(?:spacing\.space|breakpoint\.breakpoint)-(\d+)$|^type\.size\.(\d+(?:-\d+)?)$/.exec(id);
    const says = n && parseFloat((n[1] ?? n[2]).replace('-', '.'));
    if (n && !(t.value.unit === 'px' && t.value.value === says)) bad.push(`step misnamed: ${id} (${where}) is ${dim(t.value)}; its name says ${says}px`);
  }
  return bad;
}

// A role may set its own line height; past a tenth either way the same size reads as two different texts in the kit and on a page.
export const LINE_HEIGHT_DRIFT = 0.1;
/** The line height of a type step stays with the type role set at that size: kit text reads the step, page text reads the role. */
export function stepLineHeightGate(tokens, where) {
  const bad = [];
  for (const [id, t] of Object.entries(tokens)) {
    if (t.type !== 'typography' || !id.startsWith('type.')) continue;
    const step = /^type\.size\.(.+)$/.exec(aliasOf(t.original?.fontSize) ?? '')?.[1], own = tokens[`type.line-height.${step}`]?.value;
    if (own === undefined || Math.abs(own / t.value.lineHeight - 1) <= LINE_HEIGHT_DRIFT + 1e-9) continue;
    bad.push(`line height drift: type.line-height.${step} (${where}) is ${own}, and ${id}, set at the same size, is ${t.value.lineHeight}; keep a step within ${LINE_HEIGHT_DRIFT * 100}% of its role`);
  }
  return bad;
}
