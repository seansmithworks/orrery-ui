import { test, expect, type Page } from "@playwright/test";
import { PANELS, openSpecimen, panel, violations } from "./kit-test";

/**
 * Panel behaviour: element, passthrough, brand roles, density, once per panel.
 * The cells are in example/kit/specimens/panel.specimen.tsx.
 */

test.beforeEach(({ page }) => openSpecimen(page));

const cell = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="Panel"] [data-cell="${name}"]`);

for (const id of PANELS) {
  test.describe(`Panel, panel ${id}`, () => {
    test("fill, border and radius follow the brand roles", async ({ page }) => {
      const got = await page.evaluate((id) => {
        const scope = document.querySelector(`[data-panel="${id}"]`)!;
        // A probe resolves each role the way the brand defines it.
        const probe = (css: string) => {
          const el = document.createElement("div");
          el.style.cssText = css;
          scope.appendChild(el);
          const cs = getComputedStyle(el);
          const out = {
            bg: cs.backgroundColor,
            border: cs.borderTopColor,
            width: cs.borderTopWidth,
            radius: cs.borderTopLeftRadius,
          };
          el.remove();
          return out;
        };
        const read = (name: string) => {
          const el = scope.querySelector(
            `[data-block="Panel"] [data-cell="${name}"] .orr-panel`,
          ) as HTMLElement;
          const cs = getComputedStyle(el);
          return {
            bg: cs.backgroundColor,
            border: cs.borderTopColor,
            width: cs.borderTopWidth,
            radius: cs.borderTopLeftRadius,
            shadow: cs.boxShadow,
          };
        };
        return {
          page: read("page"),
          floating: read("floating"),
          wantPage: probe(
            "background-color:var(--page);border:var(--line-width) solid var(--line);border-radius:var(--radius-panel)",
          ),
          wantFloating: probe("background-color:var(--floating)"),
        };
      }, id);
      expect(got.page.bg).toBe(got.wantPage.bg);
      expect(got.floating.bg).toBe(got.wantFloating.bg);
      expect(got.page.border).toBe(got.wantPage.border);
      expect(got.page.width).toBe(got.wantPage.width);
      expect(parseFloat(got.page.width)).toBeGreaterThan(0);
      expect(got.page.radius).toBe(got.wantPage.radius);
      expect(got.floating.radius).toBe(got.wantPage.radius);
      expect(got.page.shadow).toBe("none");
      expect(got.floating.shadow).toBe("none");
    });

    test("compact padding is smaller than regular, and than a Card's", async ({
      page,
    }) => {
      const pad = (sel: string) =>
        page.evaluate(
          ({ id, sel }) => {
            const el = document.querySelector(
              `[data-panel="${id}"] ${sel}`,
            ) as HTMLElement;
            const cs = getComputedStyle(el);
            return [cs.paddingTop, cs.paddingLeft].map(parseFloat);
          },
          { id, sel },
        );
      const regular = await pad(
        '[data-block="Panel"] [data-cell="page"] .orr-panel',
      );
      const compact = await pad(
        '[data-block="Panel"] [data-cell="compact"] .orr-panel',
      );
      const card = await pad('[data-block="Card"] .orr-card');
      expect(compact[0]).toBeLessThan(regular[0]);
      expect(compact[1]).toBeLessThan(regular[1]);
      expect(regular[0]).toBeLessThan(card[0]);
      expect(regular[1]).toBeLessThan(card[1]);
    });

    test("renders as div by default and as the element asked for", async ({
      page,
    }) => {
      expect(
        await cell(page, id, "page")
          .locator(".orr-panel")
          .evaluate((e) => e.tagName),
      ).toBe("DIV");
      expect(
        await cell(page, id, "controls")
          .locator(".orr-panel")
          .evaluate((e) => e.tagName),
      ).toBe("ASIDE");
    });

    test("passes className, aria-* and ref through; adds no role or tab stop", async ({
      page,
    }) => {
      const p = cell(page, id, "controls").locator(".orr-panel");
      await expect(p).toHaveClass(/\borr-panel\b.*\bpanel-extra\b/);
      await expect(p).toHaveAttribute("aria-label", "Orbit 7 controls");
      await expect(p).toHaveAttribute("data-ref", "ASIDE");
      await expect(p).not.toHaveAttribute("role", /.*/);
      await expect(p).not.toHaveAttribute("tabindex", /.*/);
    });

    test("axe: no violations", async ({ page }) => {
      expect(await violations(page, id)).toEqual([]);
    });
  });
}
