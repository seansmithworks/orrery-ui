import { test, expect, type Page } from "@playwright/test";
import { PANELS, openSpecimen, panel } from "./kit-test";

/**
 * blocks.kit.spec.ts: the layout and text blocks, Grid, Text, Heading, Prose, Separator, Image and Callout.
 *
 * On the specimen page, once per panel: each block's semantics (h-tag per level, p, hr, img alt), its roles (muted
 * text, the line role, the status tints), Prose's measure, Image's frame, and that a Callout draws every edge
 * alike, never a bar on one side. The panel-wide axe test in example/kit.spec.ts scans these blocks.
 *
 * On example/fixtures/kit-blocks.html, once per brand and mode: a three-column Grid holds three columns on a wide
 * screen and one on a phone, and the Callout's edges stay even under every brand's tokens.
 */

const block = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="${name}"]`);
const cell = (page: Page, id: string, name: string, c: string) =>
  block(page, id, name).locator(`[data-cell="${c}"]`);

/** In-page: an element's own color and the color the role it should read resolves to, via a probe. */
function colorAndRole(el: Element, role: string) {
  const probe = document.createElement("span");
  probe.style.color = `var(${role})`;
  el.append(probe);
  const expected = getComputedStyle(probe).color;
  probe.remove();
  return [getComputedStyle(el).color, expected];
}

/** In-page: what a Callout draws on each edge and in its pseudo-elements. */
function edges(el: Element) {
  const cs = getComputedStyle(el);
  const sides = ["top", "right", "bottom", "left"].map((s) => [
    cs.getPropertyValue(`border-${s}-width`),
    cs.getPropertyValue(`border-${s}-color`),
    cs.getPropertyValue(`border-${s}-style`),
  ]);
  const pseudo = ["::before", "::after"].map(
    (p) => getComputedStyle(el, p).content,
  );
  return { sides, shadow: cs.boxShadow, pseudo, fill: cs.backgroundColor };
}

test.describe("specimen", () => {
  test.beforeEach(({ page }) => openSpecimen(page));

  for (const id of PANELS) {
    test.describe(id, () => {
      test("Heading: each level renders its own h-tag, larger to smaller", async ({
        page,
      }) => {
        const sizes: number[] = [];
        for (const [c, tag] of [
          ["level 1", "H1"],
          ["level 2, rest", "H2"],
          ["level 3", "H3"],
          ["level 4", "H4"],
        ] as const) {
          const h = cell(page, id, "Heading", c).locator(".orr-heading");
          expect(await h.evaluate((el) => el.tagName)).toBe(tag);
          sizes.push(
            await h.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
          );
        }
        for (let i = 1; i < sizes.length; i++)
          expect(sizes[i]).toBeLessThan(sizes[i - 1]);
      });

      test("Text: a paragraph; muted reads the text-muted role; sizes step s < m < l", async ({
        page,
      }) => {
        const rest = cell(page, id, "Text", "rest").locator(".orr-text");
        expect(await rest.evaluate((el) => el.tagName)).toBe("P");
        const [muted, expected] = await cell(page, id, "Text", "muted")
          .locator(".orr-text")
          .evaluate(colorAndRole, "--text-muted");
        expect(muted).toBe(expected);
        const size = (c: string) =>
          cell(page, id, "Text", c)
            .locator(".orr-text")
            .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        const [s, m, l] = [
          await size("size s"),
          await size("rest"),
          await size("size l"),
        ];
        expect(s).toBeLessThan(m);
        expect(m).toBeLessThan(l);
      });

      test("Prose: bare strings become paragraphs; the column caps at the brand's measure", async ({
        page,
      }) => {
        const strings = cell(page, id, "Prose", "strings").locator(
          ".orr-prose",
        );
        await expect(strings.locator("> p")).toHaveCount(1);
        const [max, measure] = await strings.evaluate((el) => {
          const probe = document.createElement("div");
          probe.style.width = "var(--layout-measure)";
          el.append(probe);
          const w = getComputedStyle(probe).width;
          probe.remove();
          return [getComputedStyle(el).maxWidth, w];
        });
        expect(max).toBe(measure);
        const mixed = cell(page, id, "Prose", "mixed").locator(".orr-prose");
        await expect(mixed.locator("> ul > li")).toHaveCount(2);
        // Blocks are spaced by Prose, not by their own margins.
        expect(
          await mixed
            .locator("> ul")
            .evaluate((el) => parseFloat(getComputedStyle(el).marginTop)),
        ).toBeGreaterThan(0);
      });

      test("Separator: an hr in the brand's line width and line role, with no margin", async ({
        page,
      }) => {
        const hr = cell(page, id, "Separator", "rest").locator(
          ".orr-separator",
        );
        expect(await hr.evaluate((el) => el.tagName)).toBe("HR");
        const r = await hr.evaluate((el) => {
          const cs = getComputedStyle(el);
          const probe = document.createElement("div");
          probe.style.borderTop = "var(--line-width) solid var(--line)";
          el.parentElement!.append(probe);
          const p = getComputedStyle(probe);
          const expected = [p.borderTopWidth, p.borderTopColor];
          probe.remove();
          return {
            width: cs.borderTopWidth,
            expectedWidth: expected[0],
            color: cs.borderTopColor,
            expectedColor: expected[1],
            margin: cs.margin,
            bottom: cs.borderBottomWidth,
          };
        });
        expect(r.width).toBe(r.expectedWidth);
        expect(r.color).toBe(r.expectedColor);
        expect(r.margin).toBe("0px");
        expect(r.bottom).toBe("0px");
      });

      test("Image: keeps its alt, fills the width and holds the frame's ratio", async ({
        page,
      }) => {
        for (const [c, ratio] of [
          ["rest, 16:9", 16 / 9],
          ["1:1", 1],
          ["3:4", 3 / 4],
        ] as const) {
          const img = cell(page, id, "Image", c).locator("img.orr-image");
          await expect(img).toHaveAttribute("alt", /bars/);
          const box = (await img.boundingBox())!;
          expect(Math.abs(box.width / box.height - ratio)).toBeLessThan(0.02);
        }
        await expect(
          cell(page, id, "Image", "decorative").locator("img"),
        ).toHaveAttribute("alt", "");
      });

      test("Callout: every edge alike, no edge bar or pseudo-element; a tone tints the fill", async ({
        page,
      }) => {
        const fills: string[] = [];
        for (const c of ["rest", "positive", "caution", "negative"]) {
          const e = await cell(page, id, "Callout", c)
            .locator(".orr-callout")
            .evaluate(edges);
          for (const side of e.sides) expect(side).toEqual(e.sides[0]);
          expect(e.shadow).not.toContain("inset");
          expect(e.pseudo).toEqual(["none", "none"]);
          fills.push(e.fill);
        }
        expect(new Set(fills).size).toBe(4);
        await expect(
          cell(page, id, "Callout", "caution").locator(".orr-callout__title"),
        ).toHaveText("Sync paused");
      });
    });
  }
});

const BRANDS = ["orrery", "launch", "ledger", "console", "riot", "solar"];

test.describe("fixture", () => {
  for (const brand of BRANDS)
    for (const theme of ["light", "dark"] as const)
      test(`${brand} ${theme}: Grid holds three columns wide and one on a phone; Callout edges stay even`, async ({
        page,
      }) => {
        await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
          route.fulfill({ contentType: "text/css", body: "" }),
        );
        const columns = () =>
          page
            .locator('[data-component="Grid"] .orr-grid[data-columns="3"]')
            .evaluate(
              (el) =>
                new Set(
                  [...el.children].map(
                    (c) => (c as HTMLElement).getBoundingClientRect().left,
                  ),
                ).size,
            );
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(
          `/fixtures/kit-blocks.html?brand=${brand}&theme=${theme}`,
        );
        await page.locator('[data-component="Callout"]').waitFor();
        expect(await columns()).toBe(3);
        for (const c of await page.locator(".orr-callout").all()) {
          const e = await c.evaluate(edges);
          for (const side of e.sides) expect(side).toEqual(e.sides[0]);
          expect(e.pseudo).toEqual(["none", "none"]);
        }
        await page.setViewportSize({ width: 375, height: 800 });
        await expect.poll(columns).toBe(1);
        await page.setViewportSize({ width: 1440, height: 900 });
        await test.info().attach(`${brand}-${theme}`, {
          body: await page.screenshot({ fullPage: true }),
          contentType: "image/png",
        });
      });
});
