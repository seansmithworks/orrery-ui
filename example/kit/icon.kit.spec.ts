import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * icon.kit.spec.ts: Icon and IconButton's icon prop on example/fixtures/kit-icons.html, once per brand panel.
 *
 *  - Every icon in the set draws, inside its 24 grid, hidden from screen readers when it has no label.
 *  - The drawing reads the brand's kit hooks: stroke width, line cap, line join, rectangle corner and duotone fill
 *    equal the panel's --kit-icon-* values, with no props set.
 *  - The brands that set their own hooks draw differently from one another.
 *  - label gives role img and the name; IconButton icon draws the icon and keeps the button's name and hit area.
 *  - axe on every panel.
 *  - A screenshot per sheet panel is attached as evidence (not a pixel baseline: CI is Linux, development macOS).
 */

const SHEET = [
  "orrery-light",
  "orrery-dark",
  "launch-light",
  "launch-dark",
  "riot-light",
  "riot-dark",
] as const;
const PANELS = [
  ...SHEET,
  "ledger-light",
  "console-dark",
  "solar-dark",
] as const;

test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto("/fixtures/kit-icons.html");
  await expect(
    page.locator('[data-panel="solar-dark"] .orr-icon').first(),
  ).toBeVisible();
});

const panel = (page: Page, id: string) => page.locator(`[data-panel="${id}"]`);

/** What the panel's tokens say, and what its icons draw. */
const drawing = (page: Page, id: string) =>
  page.evaluate((id) => {
    const root = document.querySelector(`[data-panel="${id}"]`)!;
    const token = (n: string) =>
      getComputedStyle(root).getPropertyValue(`--kit-icon-${n}`).trim();
    const px = (v: string) => (v === "0" ? "0px" : v);
    const icons = [...root.querySelectorAll(".ico-grid svg.orr-icon")];
    const lines = icons.flatMap((svg) => [
      ...svg.querySelectorAll(":scope > :not(g):not(.orr-icon__dot)"),
    ]);
    const rects = icons.flatMap((svg) => [...svg.querySelectorAll("rect")]);
    const fills = icons.flatMap((svg) => [
      ...svg.querySelectorAll(".orr-icon__fill"),
    ]);
    const uniq = (xs: string[]) => [...new Set(xs)];
    return {
      tokens: {
        stroke: token("stroke"),
        linecap: token("linecap"),
        linejoin: token("linejoin"),
        corner: px(token("corner")),
        fill: token("fill"),
      },
      drawn: {
        stroke: uniq(lines.map((el) => getComputedStyle(el).strokeWidth)),
        linecap: uniq(lines.map((el) => getComputedStyle(el).strokeLinecap)),
        linejoin: uniq(lines.map((el) => getComputedStyle(el).strokeLinejoin)),
        corner: uniq(rects.map((el) => getComputedStyle(el).rx)),
        fill: uniq(fills.map((el) => getComputedStyle(el).fillOpacity)),
      },
    };
  }, id);

for (const id of PANELS) {
  test.describe(id, () => {
    test("every icon draws inside its 24 grid and is hidden without a label", async ({
      page,
    }) => {
      const report = await panel(page, id).evaluate((root) =>
        [...root.querySelectorAll(".ico-grid [data-cell]")].map((cell) => {
          const svg = cell.querySelector("svg.orr-icon") as SVGSVGElement;
          const shapes = [
            ...svg.querySelectorAll("path, circle, rect"),
          ] as SVGGraphicsElement[];
          const box = svg.getBBox();
          const r = svg.getBoundingClientRect();
          return {
            name: cell.getAttribute("data-cell"),
            shapes: shapes.length,
            hidden: svg.getAttribute("aria-hidden"),
            size: [r.width, r.height],
            box: [box.x, box.y, box.x + box.width, box.y + box.height].map(
              (n) => Math.round(n * 10) / 10,
            ),
          };
        }),
      );
      const size = await panel(page, id).evaluate((root) =>
        parseFloat(getComputedStyle(root).getPropertyValue("--kit-icon-size")),
      );
      expect(report.length).toBeGreaterThanOrEqual(40);
      for (const icon of report) {
        expect(icon.shapes, icon.name!).toBeGreaterThan(0);
        expect(icon.hidden, icon.name!).toBe("true");
        expect(icon.size, icon.name!).toEqual([size, size]);
        // Geometry (no stroke) keeps at least 1.5 units of margin, so the widest brand stroke stays in the box.
        const [x0, y0, x1, y1] = icon.box;
        expect(Math.min(x0, y0), icon.name!).toBeGreaterThanOrEqual(1.5);
        expect(Math.max(x1, y1), icon.name!).toBeLessThanOrEqual(22.5);
      }
    });

    test("the drawing reads the brand's kit icon hooks, with no props", async ({
      page,
    }) => {
      const { tokens, drawn } = await drawing(page, id);
      expect(drawn.stroke).toEqual([tokens.stroke]);
      expect(drawn.linecap).toEqual([tokens.linecap]);
      expect(drawn.linejoin).toEqual([tokens.linejoin]);
      expect(drawn.corner).toEqual([tokens.corner]);
      expect(drawn.fill).toEqual([tokens.fill]);
    });

    test("label: role img and its name; IconButton icon: the icon inside a named button with its hit area", async ({
      page,
    }) => {
      const row = panel(page, id).locator('[data-row="in use"]');
      await expect(row.getByRole("img", { name: "Private" })).toHaveCount(1);
      for (const name of ["More", "Edit", "Close"]) {
        const button = row.getByRole("button", { name, exact: true });
        await expect(button.locator("svg.orr-icon")).toHaveCount(1);
        await expect(button.locator("svg.orr-icon")).toHaveAttribute(
          "aria-hidden",
          "true",
        );
      }
      // Its own reach is 44px each way, however tall the brand draws it: 21.5px out from its center still lands on it.
      // The next button is out of the way, since this row is no app's: how far apart they stand is Button's rule.
      const missed = await row
        .getByRole("button", { name: "More" })
        .evaluate((el) => {
          el.scrollIntoView({ block: "center" });
          for (const other of el.parentElement!.querySelectorAll("button"))
            if (other !== el) other.style.pointerEvents = "none";
          const b = el.getBoundingClientRect();
          const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
          return [
            [-21.5, 0],
            [21.5, 0],
            [0, -21.5],
            [0, 21.5],
          ].filter(
            ([dx, dy]) =>
              document.elementFromPoint(x + dx, y + dy)?.closest("button") !==
              el,
          );
        });
      expect(missed).toEqual([]);
    });

    test("axe", async ({ page }) => {
      const result = await new AxeBuilder({ page })
        .include(`[data-panel="${id}"]`)
        .withTags(TAGS)
        .analyze();
      expect(result.violations.map((v) => v.id)).toEqual([]);
    });
  });
}

test("brands that set their own hooks draw differently from one another", async ({
  page,
}) => {
  const looks = new Map<string, string>();
  for (const id of [
    "orrery-light",
    "launch-light",
    "ledger-light",
    "console-dark",
    "riot-light",
  ]) {
    const { tokens } = await drawing(page, id);
    looks.set(id, JSON.stringify(tokens));
  }
  expect(new Set(looks.values()).size).toBe(looks.size);
});

for (const id of SHEET) {
  test(`evidence: ${id} sheet`, async ({ page }, info) => {
    await info.attach(`${id}.png`, {
      body: await panel(page, id).screenshot(),
      contentType: "image/png",
    });
  });
}
