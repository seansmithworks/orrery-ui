// Limits the token source already states about its own values, checked in one place. Each gate reads one resolved mode and
// returns failure lines (none when it passes); none writes. `where` names the brand and mode.
// Where each limit is written: DESIGN.md (Foundations), tokens/README.md, or the token's own note in tokens/base/.
// The build runs every gate through checker.waive (checks.mjs), so a brand that means it opts out by the rule's id, with a reason.
import { colorOklch, sameColor } from './checks.mjs';
import { dim } from './emit.mjs';
import { KIT_RANGE } from './system.mjs';

const aliasOf = (v) => (typeof v === 'string' && /^\{([^}]+)\}$/.exec(v)?.[1]) || null;
// rem and em are read at the browser's 16px default.
const px = (v) => (v.unit === 'px' ? v.value : v.value * 16);
const under = (tokens, prefix) => Object.keys(tokens).filter((id) => id.startsWith(prefix));

// ---- Every brand.

// The CSS generic families: the names a browser can always draw.
export const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|math|ui-(?:serif|sans-serif|monospace|rounded))$/i;
/** The families a brand's font addresses load, in lower case. */
export const familiesIn = (urls) => new Set(urls.flatMap((u) => [...u.matchAll(/[?&]family=([^:&]+)/g)].map((m) => decodeURIComponent(m[1].replace(/\+/g, ' ')).toLowerCase())));
/**
 * A font token whose stack is only fonts the brand loads from the web (the families in its `fonts` URLs), so there is nothing to draw until they
 * arrive. A stack that ends in an installed face (Georgia) or a generic family passes. `urls` is the brand's font.$extensions.com.orrery.fonts.
 */
export function fontFallbackGate(tokens, urls, where) {
  const loaded = familiesIn(urls);
  return under(tokens, 'font.').filter((id) => tokens[id].type === 'fontFamily' && [].concat(tokens[id].value).every((f) => !GENERIC.test(f) && loaded.has(f.toLowerCase())))
    .map((id) => `font fallback: ${id} (${where}) is ${[].concat(tokens[id].value).map((f) => `"${f}"`).join(', ')}, only fonts loaded from the web; name what to draw until they load, for example sans-serif`);
}

/**
 * A brand with a light and a dark mode: the light page is never the darker one (the modes are traded), and the two modes do not hold the same colors
 * throughout (one is a copy of the other). One ground kept in both modes, with other colors that differ, passes; how light either page is, is the brand's call.
 */
export function modeGroundGate(modes, where) {
  const [light, dark] = ['light', 'dark'].map((id) => modes.find((m) => m.id === id)?.tokens);
  const [l, d] = [light, dark].map((t) => t?.['color.page']?.value);
  if (!l || !d) return [];
  const same = (id) => JSON.stringify(light[id].value) === JSON.stringify(dark[id]?.value) || (dark[id] && sameColor(light[id].value, dark[id].value, l));
  if (under(light, 'color.').every(same)) return [`mode ground: every color of ${where} is the same in light and in dark, so one mode is a copy of the other; give each mode its own colors, or list only the mode the brand has`];
  const [a, b] = [l, d].map((c) => colorOklch(c)?.[0]);
  if (typeof a !== 'number' || typeof b !== 'number' || a >= b || sameColor(l, d)) return [];
  return [`mode ground: color.page (${where}) is ${l.hex ?? 'a color'} in light and ${d.hex ?? 'a color'} in dark, so the light page is darker than the dark one; trade them back (one page color in both modes is fine)`];
}

/** The focus ring is wider than a hairline, or it reads as one more border: the shared one (`hairline`, border.line-width in base/, in px) or the brand's own, whichever is thinner. */
export function ringGate(tokens, hairline, where) {
  const ring = tokens['border.ring-width'], own = tokens['border.line-width'], thin = Math.min(hairline, own ? px(own.value) : hairline);
  if (!ring || px(ring.value) > thin) return [];
  return [`focus ring too thin: border.ring-width (${where}) is ${dim(ring.value)}; it must be wider than the ${thin}px hairline (border.line-width), so focus does not read as one more border`];
}

/**
 * The current navigation item differs from the rest in something: a fill, a line, a label weight, or its color. The kit draws other rows in
 * text-muted and the current one in text (kit/sidebar/sidebar.css), so with no other mark it still shows, unless a brand makes the two one color.
 */
export function navMarkGate(tokens, where) {
  const v = (name) => tokens[`kit.${name}`]?.value;
  const fill = v('nav-active-fill'), line = v('nav-active-underline'), weight = v('nav-active-weight'), rest = v('weight-label');
  const text = tokens['color.text']?.value, muted = tokens['color.text-muted']?.value;
  if (fill === undefined || line === undefined || !text || !muted || fill > 0 || line.value > 0 || weight !== rest || !sameColor(text, muted, tokens['color.page']?.value)) return [];
  return [`current page not marked: ${where} draws the current navigation item with no fill, no underline, the weight of every other label (${rest}) and color.text ${text.hex ?? ''} beside color.text-muted ${muted.hex ?? ''}, the same color to the eye; change any one of the four`];
}

// The name segments that mean space: the list literal-spacing (rules/check-source.mjs) reads names by.
const SPACE_NAME = /(?:^|-)(?:pad|padding|gap|gutter|margin|space|spacing|inset|offset|indent)(?:-|$)/;
// A step of the space scale, a gutter of the base grid, or layout-gutter, the page's side padding; the other layout-* tokens are widths.
const SPACE_STEP = /^(?:spacing\.(?!layout-(?!gutter$))|grid\.grid-gutter-)/;
/**
 * A kit hook that is a space, by its name or by its note ("A step of the space scale"), points at a step; so does one whose note says "A step of
 * the radius scale" (0 draws none); and a number hook keeps the range its note states, unless KIT_RANGE (system.mjs) holds it. `base` is the
 * merged tokens/base document: a brand that writes its own note does not change what the hook is.
 */
export function kitScaleGate(tokens, base, where) {
  const bad = [];
  for (const id of under(tokens, 'kit.')) {
    const t = tokens[id], name = id.slice('kit.'.length), a = aliasOf(t.original), note = base.kit?.[name]?.$description ?? '';
    if (t.type === 'dimension' && t.value.value !== 0) {
      const [kind, step] = SPACE_NAME.test(name) || /\ba step of the space scale\b/i.test(note) ? ['space', SPACE_STEP] : /\ba step of the radius scale\b/i.test(note) ? ['radius', /^radius\./] : [];
      if (kind && !(a && step.test(a))) bad.push(`off the ${kind} scale: ${id} (${where}) is ${a ? `{${a}}` : dim(t.value)}; point it at a step, for example {${kind === 'space' ? 'spacing.space-12' : 'radius.radius-control'}}`);
    }
    if (t.type === 'number' && !Object.hasOwn(KIT_RANGE, name)) {
      const either = /\bset 0 or 1\b/i.test(note);
      if (either ? t.value !== 0 && t.value !== 1 : /\b0 to 1\b/.test(note) && !(t.value >= 0 && t.value <= 1)) bad.push(`out of range: ${id} (${where}) is ${t.value}; its note says ${either ? '0 or 1' : '0 to 1'}`);
    }
  }
  return bad;
}

// ---- Brand orrery, which carries the shared base scales; another brand makes its own calls here.

/** The prose measure is in em, which follows the text's own size (the token's own note). The token parser takes no ch. */
export function measureGate(tokens, where) {
  const t = tokens['spacing.layout-measure'];
  return !t || t.value.unit === 'em' ? [] : [`measure unit: spacing.layout-measure (${where}) is ${dim(t.value)}; write it in em, so the line length follows the size of the text it caps`];
}

/** No tracking step is tighter than the tightest type role: tight and normal are the tracking a type role already carries (the group's own note). */
export function trackingGate(tokens, where) {
  const roles = Object.entries(tokens).filter(([id, t]) => id.startsWith('type.') && t.type === 'typography' && t.value.letterSpacing?.unit === 'em').map(([id, t]) => [id, t.value.letterSpacing.value]);
  if (!roles.length) return [];
  const [role, tightest] = roles.reduce((a, b) => (b[1] < a[1] ? b : a));
  return under(tokens, 'tracking.').filter((id) => tokens[id].value.value !== 0 && (tokens[id].value.unit !== 'em' || tokens[id].value.value < tightest))
    .map((id) => `tracking too tight: ${id} (${where}) is ${dim(tokens[id].value)}; the tightest type role, ${role}, carries ${tightest}em, and a step is never tighter than a role (write it in em)`);
}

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

// A tenth is this check's own choice, not a design rule. A role may set its own line height; past that the same size reads as two different texts in the kit and on a page.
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
