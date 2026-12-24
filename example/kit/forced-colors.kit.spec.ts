import { test, expect } from "@playwright/test";
import { openSpecimen, panel } from "./kit-test";

/**
 * forced-colors.kit.spec.ts: in the browser's own forced colors (Windows high contrast), what the kit says by a fill
 * is still painted: a chosen row, a pressed toggle, a ticked box and a gauge's filled part each differ from their
 * unchosen twin, and whatever has an edge or a fill keeps one. Every part, with a stand-in for the mode: kit/forced-colors.test.tsx.
 */

// [what, its block, the chosen one, its twin].
const PAIRS = [
  [
    "a current row",
    "DataList",
    ".orr-row__main[data-current]",
    '[data-cell="link rows"] .orr-row__main:not([data-current])',
  ],
  [
    "a pressed toggle",
    "Danger and chosen",
    '[data-cell="toggles"] .orr-button[aria-pressed="true"]',
    '[data-cell="toggles"] .orr-button[aria-pressed="false"]',
  ],
  [
    "a ticked checkbox",
    "Checkbox",
    '[data-cell="checked"] .orr-checkbox',
    '[data-cell="unchecked"] .orr-checkbox',
  ],
  [
    "a gauge's fill",
    "Gauge",
    '[data-cell="rest"] .orr-gauge__fill',
    '[data-cell="rest"] .orr-gauge__track',
  ],
] as const;

test("forced colors: the chosen one is painted unlike its twin", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openSpecimen(page);
  for (const id of ["orrery-light", "orrery-dark"])
    for (const [what, block, chosen, twin] of PAIRS) {
      const at = panel(page, id).locator(`[data-block="${block}"]`);
      const fill = (selector: string) =>
        at
          .locator(selector)
          .first()
          .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await fill(chosen), `${id}: ${what}`).not.toBe(await fill(twin));
    }
});

type Part = {
  name: string;
  /** Where it is in the panel's picture. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Top, right, bottom, left: false where the side stands on the edge of the box it is in, which would be read for it. */
  sides: boolean[];
  words: boolean;
  /** Its class and states: parts that share them share a focus ring. */
  kind: string;
  cls: string;
  /** Can be given focus here: in the panel itself, not a held-open popup, and not posed as focused by the specimen. */
  live: boolean;
  /** Held-open popups are documents of their own. */
  held: boolean;
};

/** Every kit element a person can act on in a panel, held-open popups' too. */
function parts(panel: Element): Part[] {
  const PARTS = `:is(button, a[href], input, select, textarea, summary, [tabindex="0"],
    [role="button"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="slider"],
    [role="spinbutton"], [role="combobox"], [role="option"], [role^="menuitem"])[class*="orr-"]`;
  const from = panel.getBoundingClientRect();
  const read = (root: Element, frame?: Element) => {
    const at = frame?.getBoundingClientRect();
    return [...root.querySelectorAll<HTMLElement>(PARTS)].flatMap((el) => {
      const r = el.getBoundingClientRect();
      const shown = el.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      });
      if (!shown || r.width < 2 || r.height < 2) return [];
      // Scrolled out of its frame.
      if (at && (r.top < 0 || r.bottom > at.height || r.left < 0 || r.right > at.width))
        return [];
      const field = el as HTMLInputElement;
      const near = (key: string) =>
        (frame ?? el).closest(`[data-${key}]`)?.getAttribute(`data-${key}`);
      const states = el
        .getAttributeNames()
        .filter((a) => /^(data|aria)-(checked|pressed|selected|indeterminate|current|variant|disabled|invalid|size)$/.test(a))
        .map((a) => `${a}=${el.getAttribute(a)}`);
      let box = el.parentElement;
      const paints = (e: Element) => {
        const s = getComputedStyle(e);
        return parseFloat(s.borderTopWidth) > 0 || !/^transparent$|[,/] ?0\)$/.test(s.backgroundColor);
      };
      while (box && !paints(box)) box = box.parentElement;
      const o = box?.getBoundingClientRect();
      const kind = [el.className, ...states].join(" ");
      return {
        name: `${near("block")}, ${near("cell")}: ${kind}`,
        cls: el.className,
        sides: o
          ? [r.top - o.top, o.right - r.right, o.bottom - r.bottom, r.left - o.left].map((d) => d > 2)
          : [true, true, true, true],
        x: r.left + (at?.left ?? 0) - from.left,
        y: r.top + (at?.top ?? 0) - from.top,
        width: r.width,
        height: r.height,
        words: !!(el.innerText?.trim() || field.value || field.placeholder),
        kind,
        held: !!frame,
        live: !frame && !el.closest("[data-preview]"),
      };
    });
  };
  return [
    ...read(panel),
    ...[...panel.querySelectorAll("iframe")].flatMap((f) =>
      f.contentDocument ? read(f.contentDocument.body, f) : [],
    ),
  ];
}

/**
 * What each part looks like in the panel's picture. `shape`: along one of its sides, the 4px inside it are not the color
 * outside it. `seen`: any of it is not that color.
 */
async function painted({ png, at }: { png: string; at: Part[] }) {
  const image = await createImageBitmap(
    await (await fetch(`data:image/png;base64,${png}`)).blob(),
  );
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  return at.map(({ x, y, width, height, sides }) => {
    const [l, t] = [Math.floor(x), Math.floor(y)];
    const [r, b] = [Math.ceil(x + width), Math.ceil(y + height)];
    const OUT = 2;
    const w = r - l + 2 * OUT;
    const h = b - t + 2 * OUT;
    const { data } = ctx.getImageData(l - OUT, t - OUT, w, h);
    const px = (i: number, j: number) => data.subarray(4 * (j * w + i), 4 * (j * w + i) + 3);
    const differ = (p: Uint8ClampedArray, q: Uint8ClampedArray) =>
      p.some((v, k) => Math.abs(v - q[k]) > 10);
    const cx = w >> 1;
    const inward = [0, 1, 2, 3].map((k) => k + OUT);
    // An edge or a fill runs along the side, so it is there at all three points. A letter that ends beside a part is not.
    const along = (length: number) =>
      [1, 2, 3].map((n) => OUT + Math.round(((length - 2 * OUT) * n) / 4));
    const shape =
      (sides[0] &&
        along(w).every((i) => inward.some((k) => differ(px(i, k), px(i, 0))))) ||
      (sides[1] &&
        along(h).every((j) =>
          inward.some((k) => differ(px(w - 1 - k, j), px(w - 1, j))),
        )) ||
      (sides[2] &&
        along(w).every((i) =>
          inward.some((k) => differ(px(i, h - 1 - k), px(i, h - 1))),
        )) ||
      (sides[3] &&
        along(h).every((j) => inward.some((k) => differ(px(k, j), px(0, j)))));
    let seen = false;
    for (let j = OUT; j < h - OUT && !seen; j++)
      for (let i = OUT; i < w - OUT && !seen; i++)
        seen = differ(px(i, j), px(cx, 0));
    return { shape, seen };
  });
}

for (const colorScheme of ["light", "dark"] as const)
  for (const id of ["orrery-light", "orrery-dark"])
    test(`forced colors, ${colorScheme} system, ${id}: every part a person can act on is still painted, and its focus`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await openSpecimen(page);
      const at = panel(page, id);
      const look = async (forcedColors: "none" | "active") => {
        await page.emulateMedia({ colorScheme, forcedColors });
        const list = await at.evaluate(parts);
        const png = await at.screenshot({ animations: "disabled" });
        const paint = await page.evaluate(painted, {
          png: png.toString("base64"),
          at: list,
        });
        return list.map((p, i) => ({ ...p, ...paint[i] }));
      };
      const usual = await look("none");
      const forced = await look("active");
      expect(forced.map((p) => p.name)).toEqual(usual.map((p) => p.name));
      expect(forced.length).toBeGreaterThan(100);
      const lost = new Set<string>();
      forced.forEach((now, i) => {
        if (usual[i].shape && !now.shape) lost.add(`${now.name}: no edge or fill`);
        if (!now.words && !now.seen) lost.add(`${now.name}: nothing is seen`);
      });

      // One of each kind takes focus from the keyboard, and has to look different for it.
      await page.keyboard.press("Shift");
      const kinds = [
        ...new Map(forced.filter((p) => p.live).map((p) => [p.kind, p])).values(),
      ];
      let rings = 0;
      for (const part of kinds) {
        const target = at
          .locator(`[class="${part.cls}"]`)
          .filter({ visible: true })
          .nth(forced.filter((p) => !p.held && p.cls === part.cls).indexOf(part));
        await target.evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" }));
        const box = await target.boundingBox();
        if (!box) continue;
        const shoot = () =>
          page.screenshot({
            animations: "disabled",
            clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 },
          });
        const before = await shoot();
        const ringed = await target.evaluate((e: HTMLElement) => {
          e.focus({ preventScroll: true });
          return e.matches(":focus-visible");
        });
        if (ringed) rings++;
        if (ringed && before.equals(await shoot()))
          lost.add(`${part.name}: no focus ring`);
        await target.evaluate((e: HTMLElement) => e.blur());
      }
      expect(rings).toBeGreaterThan(20);
      expect([...lost]).toEqual([]);
    });
