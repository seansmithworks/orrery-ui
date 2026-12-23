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

/**
 * The live grid, as lines for a brand's system CSS: --grid-gutter (the brand's) and --grid-margin (the brand's, never wider
 * than the step for this window). `root` goes inside :root; `steps` follows it, since only a media query can see the window.
 */
export function gridCss(tokens) {
  const margin = (name) => `--grid-margin: min(var(--kit-layout-gutter), var(--${name}));`;
  const px = (name) => `${tokens[`breakpoint.${name}`].value.value}${tokens[`breakpoint.${name}`].value.unit}`;
  return {
    root: ['  --grid-gutter: var(--kit-layout-gap);', `  ${margin(MARGINS[0][0])}`],
    steps: MARGINS.slice(1).flatMap(([name, from]) => [`@media (min-width: ${px(from)}) {`, `  :root { ${margin(name)} }`, '}']),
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
// The gutter and side margin by density: the values the hand-made brands of that density already use.
const DENSITY = {
  dense: { 'layout-gap': '{spacing.space-12}', 'layout-gutter': '{spacing.space-24}' },
  regular: { 'layout-gap': '{grid.grid-gutter-tight}', 'layout-gutter': '{spacing.space-40}' },
  airy: { 'layout-gap': '{grid.grid-gutter-standard}', 'layout-gutter': '{spacing.space-48}' },
};

/** The `kit` group brand:new writes for a composition: the base grid in that brand's character and density. */
export function gridTokens(composition) {
  const values = { ...CHARACTERS[composition.grid].kit, ...DENSITY[composition.density] };
  return Object.fromEntries(Object.entries(values).map(([k, $value]) => [k, { $value }]));
}

/**
 * Failure lines for one mode of a brand whose layout cannot sit on the base grid: a pane ratio the columns do not divide into, a
 * content column placed outside the page, no gutter, or a grid that is not the character its signature.json names.
 */
export function gridGate(tokens, where, character) {
  const num = (id) => (typeof tokens[id]?.value === 'number' ? tokens[id].value : tokens[id]?.value?.value);
  const g = {
    columns: num('grid.grid-columns'), cap: num('grid.grid-max-width'), gutter: num('kit.layout-gap'),
    width: num('kit.layout-max-width'), lead: num('kit.layout-lead'), split: num('kit.layout-split'),
  };
  const bad = [];
  const side = g.columns / (g.split + 1);
  if (!(g.split > 0) || !Number.isInteger(side) || !Number.isInteger(side * g.split)) {
    const fits = Array.from({ length: g.columns - 1 }, (_, i) => i + 1).filter((s) => g.columns % (s + 1) === 0);
    bad.push(`off the grid: kit.layout-split (${where}) is ${g.split}, which does not divide ${g.columns} columns; use ${fits.join(', ')}`);
  }
  if (!(g.lead >= 0 && g.lead <= 1)) bad.push(`off the grid: kit.layout-lead (${where}) is ${g.lead}; it is a share from 0 to 1`);
  if (!(g.gutter > 0)) bad.push(`off the grid: kit.layout-gap (${where}) is ${g.gutter}; it is the gutter between columns and must be more than 0`);
  const c = CHARACTERS[character];
  if (c && !c.holds(g)) bad.push(`off the grid: ${where}: signature.json says ${character}, which means ${c.says}; change composition.grid or the kit.layout-* tokens so they agree`);
  return bad;
}
