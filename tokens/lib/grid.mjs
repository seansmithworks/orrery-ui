// The base grid: columns, the gutter between them, side margins that step with the window, and how wide the grid grows.
// Every brand gets it from tokens:build, and brand:new writes a new brand's values, so no screen starts without one.
// The structure (the columns, the phone margin) is shared; where the grid sits and how tight it is are the brand's.
// kit/layout and kit/grid read what gridCss writes; kit/layout/on-grid.ts checks a drawn screen against it.

// Each side margin and the window width it starts at (base/scales.tokens.json). Smallest first.
const MARGINS = [
  ['grid-margin-mobile', null],
  ['grid-margin-tablet', 'breakpoint-480'],
  ['grid-margin-laptop', 'breakpoint-1024'],
  ['grid-margin-desktop', 'breakpoint-1280'],
  ['grid-margin-wide', 'breakpoint-1600'],
];

const num = (tokens, id) => (typeof tokens[id]?.value === 'number' ? tokens[id].value : tokens[id]?.value?.value);

/**
 * The live grid, as lines for a brand's system CSS: --grid-gutter (the brand's) and --grid-margin (the brand's, never wider
 * than the step for this window). `root` goes inside :root; `steps` follows it, since only a media query can see the window.
 * Steps past the first one as wide as the brand's margin would change nothing, so they are left out.
 */
export function gridCss(tokens) {
  const margin = (name) => `--grid-margin: min(var(--kit-layout-gutter), var(--${name}));`;
  const last = MARGINS.findIndex(([name]) => num(tokens, `grid.${name}`) >= num(tokens, 'kit.layout-gutter'));
  const px = (name) => `${tokens[`breakpoint.${name}`].value.value}${tokens[`breakpoint.${name}`].value.unit}`;
  return {
    root: ['  --grid-gutter: var(--kit-layout-gap);', `  ${margin(MARGINS[0][0])}`],
    steps: MARGINS.slice(1, last < 0 ? undefined : last + 1).flatMap(([name, from]) => [`@media (min-width: ${px(from)}) {`, `  :root { ${margin(name)} }`, '}']),
  };
}

// What each grid character in signature.json means in tokens. brand:new writes `kit`; gridGate holds a brand to `holds`.
const WIDE = '{spacing.layout-wide}';
export const CHARACTERS = {
  'full-bleed': {
    kit: { 'layout-max-width': WIDE, 'layout-lead': 0.5, 'layout-split': 3 },
    holds: (g) => g.width >= g.cap, says: 'a content column at least as wide as grid.grid-max-width',
  },
  'inset-column': {
    kit: { 'layout-max-width': { value: 1024, unit: 'px' }, 'layout-lead': 0.5, 'layout-split': 2 },
    holds: (g) => g.width < g.cap && g.lead === 0.5, says: 'a content column narrower than grid.grid-max-width, centered (layout-lead 0.5)',
  },
  asymmetric: {
    kit: { 'layout-max-width': { value: 880, unit: 'px' }, 'layout-lead': 0, 'layout-split': 2 },
    holds: (g) => g.lead !== 0.5, says: 'a content column off center (layout-lead other than 0.5)',
  },
  'even-grid': {
    kit: { 'layout-max-width': '{spacing.layout-report}', 'layout-lead': 0.5, 'layout-split': 1 },
    holds: (g) => g.split === 1, says: 'two equal panes (layout-split 1)',
  },
};
// By density: the gutter and side margin the hand-made brands of that density use, how tall a control is drawn, and the room in a
// card, a row and a cell.
const px = (value) => ({ value, unit: 'px' });
const DENSITY = {
  dense: { 'layout-gap': '{spacing.space-12}', 'layout-gutter': '{spacing.space-24}', 'control-height': px(32), 'card-padding': '{spacing.space-12}', 'row-pad': '{spacing.space-4}', 'table-cell-pad': '{spacing.space-4}' },
  regular: { 'layout-gap': '{grid.grid-gutter-tight}', 'layout-gutter': '{spacing.space-40}', 'control-height': px(44), 'card-padding': '{spacing.space-24}', 'row-pad': '{spacing.space-12}', 'table-cell-pad': '{spacing.space-12}' },
  airy: { 'layout-gap': '{grid.grid-gutter-standard}', 'layout-gutter': '{spacing.space-48}', 'control-height': px(48), 'card-padding': '{spacing.space-32}', 'row-pad': '{spacing.space-16}', 'table-cell-pad': '{spacing.space-16}' },
};

/** The `kit` group brand:new writes for a composition: the base grid in that brand's character and density. */
export function gridTokens(composition) {
  const values = { ...CHARACTERS[composition.grid].kit, ...DENSITY[composition.density] };
  return Object.fromEntries(Object.entries(values).map(([k, $value]) => [k, { $value }]));
}

/**
 * Failure lines for one mode of a brand whose layout cannot sit on the base grid: columns that Grid's counts do not divide, a
 * pane ratio the columns do not divide into or the content column has no room for, a content column placed outside the page, no
 * gutter, or a grid that is not the character its signature.json names; and for one whose rhythm is flat: a header gap not between
 * the layout gap and the section gap, or a section gap or a seam between Split's panes under twice the layout gap.
 */
export function gridGate(tokens, where, character) {
  const v = (id) => num(tokens, id);
  const g = {
    columns: v('grid.grid-columns'), cap: v('grid.grid-max-width'), gutter: v('kit.layout-gap'),
    width: v('kit.layout-max-width'), lead: v('kit.layout-lead'), split: v('kit.layout-split'),
    header: v('kit.layout-header-gap'), section: v('kit.layout-section-gap'), seam: v('kit.layout-seam'),
  };
  const bad = [];
  const rem = ['gap', 'gutter', 'max-width', 'header-gap', 'section-gap', 'seam'].map((name) => `kit.layout-${name}`).filter((id) => tokens[id]?.value?.unit && tokens[id].value.unit !== 'px');
  if (rem.length) return rem.map((id) => `off the grid: ${id} (${where}) is in ${tokens[id].value.unit}; the grid is worked out in px`);
  // Grid lays out 1, 2, 3, 4 or 6 across, and they all land only on a multiple of twelve.
  if (!(g.columns > 0) || g.columns % 12) return [`off the grid: grid.grid-columns (${where}) is ${g.columns}; every brand shares 12, which Grid's 2, 3, 4 and 6 all divide`];
  // The width a Split needs before its panes stand side by side: kit/layout/layout.css, --orr-split-room.
  const pad = Math.max(0, g.seam - g.gutter);
  const room = (s) => (s + 1) * Math.max(v('spacing.layout-label'), (v('spacing.layout-rail') + pad - (s - 1) * g.gutter) / s) + s * g.gutter;
  const fits = Array.from({ length: g.columns - 1 }, (_, i) => i + 1).filter((s) => g.columns % (s + 1) === 0 && room(s) <= g.width);
  const use = fits.length ? `use ${fits.join(', ')}` : `no ratio fits; widen kit.layout-max-width to ${Math.ceil(Math.min(room(1), room(2), room(3)))}px or more`;
  if (!(g.split > 0) || g.columns % (g.split + 1)) bad.push(`off the grid: kit.layout-split (${where}) is ${g.split}, which does not divide ${g.columns} columns; ${use}`);
  else if (room(g.split) > g.width) bad.push(`off the grid: kit.layout-split (${where}) is ${g.split}, so the panes need ${Math.ceil(room(g.split))}px to stand side by side and kit.layout-max-width is ${g.width}px; ${use}`);
  if (!(g.lead >= 0 && g.lead <= 1)) bad.push(`off the grid: kit.layout-lead (${where}) is ${g.lead}; it is a share from 0 to 1`);
  if (!(g.gutter > 0)) bad.push(`off the grid: kit.layout-gap (${where}) is ${g.gutter}; it is the gutter between columns and must be more than 0`);
  const flat = (name, is, must) => bad.push(`off the rhythm: kit.layout-${name} (${where}) is ${is}px; it must be ${must}`);
  if (!(g.header > g.gutter && g.header < g.section)) flat('header-gap', g.header, `more than kit.layout-gap (${g.gutter}px) and less than kit.layout-section-gap (${g.section}px), so a title sits closer to its content than one section does to the next`);
  if (!(g.section >= 2 * g.gutter)) flat('section-gap', g.section, `at least twice kit.layout-gap (${g.gutter}px)`);
  if (!(g.seam >= 2 * g.gutter)) flat('seam', g.seam, `at least twice kit.layout-gap (${g.gutter}px), or Split's panes read as one block`);
  const c = CHARACTERS[character];
  if (c && !c.holds(g)) bad.push(`off the grid: ${where}: signature.json says ${character}, which means ${c.says}; change composition.grid or the kit.layout-* tokens so they agree`);
  return bad;
}
