// The Orrery icon set: stroke drawings on a 24 grid, no icon library. Shapes only; how a stroke ends, turns and
// how round a rectangle is come from the brand's kit tokens (icon.css), so the same drawing reads differently
// per brand with no props.
//
// Drawing rules, so the tokens show:
//  - Corners of paths are sharp vertices, never baked-in arcs: --kit-icon-linejoin decides whether they read round
//    or cut.
//  - Rounded rectangles are rect shapes: --kit-icon-corner sets their corner, from square (0) to soft.
//  - Open strokes end in caps the brand picks (--kit-icon-linecap); dots are solid shapes so a butt cap never hides them.
//  - A closed shape marked fill is drawn a second time underneath, in the icon's color at --kit-icon-fill opacity (duotone).

/** One shape: a path, a circle or a rectangle. fill: the shape also carries the duotone fill. solid: a filled dot, no stroke. */
export type IconShape =
  | { d: string; fill?: true; transform?: string }
  | { circle: [cx: number, cy: number, r: number]; fill?: true; solid?: true }
  | {
      rect: [x: number, y: number, width: number, height: number];
      fill?: true;
    };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A closed polygon of points alternating between two radii: a star, or the teeth of a gear. */
function ring(
  cx: number,
  cy: number,
  radii: number[],
  count: number,
  start: number,
  offsets: number[],
) {
  const pts: string[] = [];
  for (let i = 0; i < count; i++)
    offsets.forEach((off, j) => {
      const a = start + ((i + off) * 2 * Math.PI) / count;
      pts.push(
        `${r2(cx + radii[j] * Math.cos(a))} ${r2(cy + radii[j] * Math.sin(a))}`,
      );
    });
  return `M${pts.join("L")}Z`;
}

// Five points, tips at the outer radius, valleys at the inner one.
const STAR = ring(12, 12.6, [9.5, 4.2], 5, -Math.PI / 2, [0, 0.5]);
// Eight square-shouldered teeth.
const GEAR = ring(
  12,
  12,
  [9, 9, 6.8, 6.8],
  8,
  -Math.PI / 2,
  [-0.16, 0.16, 0.27, 0.73],
);

export const ICONS = {
  home: [{ d: "M4 10.5L12 4l8 6.5V20h-5.5v-5.5h-5V20H4Z", fill: true }],
  search: [{ circle: [11, 11, 6.5], fill: true }, { d: "M16 16l4.5 4.5" }],
  settings: [{ d: GEAR, fill: true }, { circle: [12, 12, 3] }],
  bell: [
    { d: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z", fill: true },
    { d: "M10 21.25h4" },
  ],
  user: [
    { circle: [12, 8, 4], fill: true },
    { d: "M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" },
  ],
  users: [
    { circle: [9, 8.5, 3.5], fill: true },
    { d: "M3 19.5c.6-3.4 2.9-5 6-5s5.4 1.6 6 5" },
    { d: "M15.5 5.2a3.5 3.5 0 0 1 0 6.6" },
    { d: "M17.5 14.7c2 .5 3.2 2 3.5 4.8" },
  ],
  chat: [{ rect: [3, 4.5, 18, 12.5], fill: true }, { d: "M7.5 17v3.5L12 17" }],
  send: [
    { d: "M21 3L3 10.5l7 3L13.5 21Z", fill: true },
    { d: "M10 13.5L21 3" },
  ],
  attach: [
    {
      d: "M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8-8a3.4 3.4 0 0 1 4.8 4.8l-7.9 7.9a1.7 1.7 0 0 1-2.4-2.4L15 7.1",
    },
  ],
  plus: [{ d: "M12 5v14M5 12h14" }],
  minus: [{ d: "M5 12h14" }],
  close: [{ d: "M6 6l12 12M18 6L6 18" }],
  check: [{ d: "M4.5 12.5l5 5L19.5 7" }],
  "chevron-up": [{ d: "M6 15l6-6 6 6" }],
  "chevron-down": [{ d: "M6 9l6 6 6-6" }],
  "chevron-left": [{ d: "M15 6l-6 6 6 6" }],
  "chevron-right": [{ d: "M9 6l6 6-6 6" }],
  "arrow-up": [{ d: "M12 19.5V5M6 11l6-6 6 6" }],
  "arrow-down": [{ d: "M12 4.5V19M6 13l6 6 6-6" }],
  more: [
    { circle: [5.5, 12, 1.6], solid: true },
    { circle: [12, 12, 1.6], solid: true },
    { circle: [18.5, 12, 1.6], solid: true },
  ],
  edit: [
    { d: "M15 4.5L19.5 9 9 19.5H4.5V15Z", fill: true },
    { d: "M12.5 7l4.5 4.5" },
  ],
  copy: [
    { rect: [8.5, 8.5, 12, 12], fill: true },
    { d: "M15.5 8.5v-5h-12v12h5" },
  ],
  retry: [{ d: "M20 12a8 8 0 1 1-2.34-5.66L20 8.5" }, { d: "M20 4v4.5h-4.5" }],
  trash: [
    { d: "M6 6.5h12l-1 14H7Z", fill: true },
    { d: "M3.5 6.5h17M9 6.5V3.5h6v3M10 10.5v6M14 10.5v6" },
  ],
  filter: [{ d: "M3.5 5h17L14 13v6l-4 2v-8Z", fill: true }],
  sort: [{ d: "M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5" }],
  calendar: [
    { rect: [3.5, 5, 17, 15.5], fill: true },
    { d: "M3.5 10h17M8 3v4M16 3v4" },
  ],
  clock: [{ circle: [12, 12, 8.5], fill: true }, { d: "M12 7.5V12l3 2" }],
  chart: [{ d: "M4 4v16h16M9 16.5v-4M13.5 16.5V8M18 16.5v-6" }],
  wallet: [
    { rect: [3, 7, 18, 13], fill: true },
    { d: "M5.5 7L16 3.5 17 7" },
    { circle: [16.5, 13.5, 1.4], solid: true },
  ],
  heart: [
    {
      d: "M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20Z",
      fill: true,
    },
  ],
  activity: [{ d: "M3 12h4l3-7 4 14 3-7h4" }],
  sleep: [
    { d: "M17.5 16A7 7 0 1 1 8 6.5a6.6 6.6 0 0 0 9.5 9.5Z", fill: true },
    { d: "M14.5 3.5h5l-5 5h5" },
  ],
  pill: [
    {
      d: "M8.5 6.5a3.5 3.5 0 0 1 7 0v11a3.5 3.5 0 0 1-7 0Z",
      fill: true,
      transform: "rotate(45 12 12)",
    },
    { d: "M8.5 12h7", transform: "rotate(45 12 12)" },
  ],
  code: [{ d: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4.5l-4 15" }],
  branch: [
    { circle: [6, 5, 2] },
    { circle: [6, 19, 2] },
    { circle: [18, 6, 2] },
    { d: "M6 7v10M18 8v1a4 4 0 0 1-4 4h-4a4 4 0 0 0-4 4" },
  ],
  "pull-request": [
    { circle: [6, 5.5, 2] },
    { circle: [6, 18.5, 2] },
    { circle: [18, 18.5, 2] },
    { d: "M6 7.5v9M18 16.5V9a3 3 0 0 0-3-3h-4M13 3.5L10.5 6 13 8.5" },
  ],
  merge: [
    { circle: [6, 5.5, 2] },
    { circle: [6, 18.5, 2] },
    { circle: [18, 12, 2] },
    { d: "M6 7.5v9M6 7.5c0 3 2.5 4.5 6 4.5h4" },
  ],
  issue: [
    { circle: [12, 12, 8.5], fill: true },
    { circle: [12, 12, 1.6], solid: true },
  ],
  alert: [
    { circle: [12, 12, 8.5], fill: true },
    { d: "M12 7.5v5.5" },
    { circle: [12, 16.25, 1.1], solid: true },
  ],
  warning: [
    { d: "M12 3.5L21.5 20h-19Z", fill: true },
    { d: "M12 9.5v5" },
    { circle: [12, 17.1, 1.1], solid: true },
  ],
  info: [
    { circle: [12, 12, 8.5], fill: true },
    { d: "M12 11v5.5" },
    { circle: [12, 7.75, 1.1], solid: true },
  ],
  star: [{ d: STAR, fill: true }],
  eye: [
    {
      d: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z",
      fill: true,
    },
    { circle: [12, 12, 3] },
  ],
  lock: [
    { rect: [4.5, 10.5, 15, 10], fill: true },
    { d: "M8 10.5v-3a4 4 0 0 1 8 0v3" },
  ],
  "external-link": [{ d: "M10 4.5H4.5v15h15V14M14 4h6v6M20 4l-9 9" }],
  sun: [
    { circle: [12, 12, 4], fill: true },
    {
      d: "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
    },
  ],
  moon: [
    { d: "M20 14.5A8.5 8.5 0 1 1 9.5 4a7.5 7.5 0 0 0 10.5 10.5Z", fill: true },
  ],
} satisfies Record<string, IconShape[]>;

/** Every icon in the set, by name. */
export type IconName = keyof typeof ICONS;

/** The names, in set order: for pickers, sheets and tests. */
export const ICON_NAMES = Object.keys(ICONS) as IconName[];
