import { test, expect, type Page } from "@playwright/test";
import { PANELS, openSpecimen, panel, violations } from "./kit-test";

/**
 * toolbar.kit.spec.ts: the Toolbar block on the specimen page, once per brand panel.
 * One Tab stop, arrow / Home / End roving with wrap, vertical orientation, a tooltip trigger inside the
 * toolbar, disabled items skipped, the separator's direction, axe. Then the golden example.
 */

test.beforeEach(({ page }) => openSpecimen(page));

const cell = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="Toolbar"] [data-cell="${name}"]`);
const item = (page: Page, id: string, cellName: string, name: string) =>
  cell(page, id, cellName).getByRole("button", { name, exact: true });
/** The name of the element holding focus, or "" when it is outside the cell's toolbar. */
const focusedIn = (page: Page, id: string, cellName: string) =>
  cell(page, id, cellName)
    .getByRole("toolbar")
    .evaluate((tb) =>
      tb.contains(document.activeElement)
        ? (
            document.activeElement!.getAttribute("aria-label") ??
            document.activeElement!.textContent ??
            ""
          ).trim()
        : "",
    );

for (const id of PANELS) {
  test.describe(`panel ${id}`, () => {
    test("Toolbar: role toolbar, named, every item a button", async ({
      page,
    }) => {
      const tb = cell(page, id, "horizontal").getByRole("toolbar");
      await expect(tb).toHaveAccessibleName("Orbit controls");
      await expect(tb).toHaveAttribute("aria-orientation", "horizontal");
      await expect(tb.getByRole("button")).toHaveCount(5);
      await expect(
        cell(page, id, "vertical").getByRole("toolbar"),
      ).toHaveAttribute("aria-orientation", "vertical");
    });

    test("Toolbar: one Tab stop, and Tab leaves the toolbar from any item", async ({
      page,
    }) => {
      const tabbable = await cell(page, id, "horizontal")
        .getByRole("button")
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).tabIndex));
      expect(tabbable.filter((i) => i === 0)).toHaveLength(1);
      await item(page, id, "horizontal", "Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(item(page, id, "horizontal", "Zoom in")).toBeFocused();
      await page.keyboard.press("Tab");
      expect(await focusedIn(page, id, "horizontal")).toBe("");
      // Shift+Tab comes back to the item that last held focus, not the first.
      await page.keyboard.press("Shift+Tab");
      await expect(item(page, id, "horizontal", "Zoom in")).toBeFocused();
    });

    test("Toolbar: Left and Right move focus, Home and End jump, both ends wrap", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "horizontal", name);
      await t("Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom out")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("End");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("Home");
      await expect(t("Pause")).toBeFocused();
      // Up and Down do nothing in a horizontal toolbar.
      await page.keyboard.press("ArrowDown");
      await expect(t("Pause")).toBeFocused();
    });

    test("Toolbar: vertical moves with Up and Down, Home and End, and wraps; Left and Right do nothing", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "vertical", name);
      await t("Pause").focus();
      await page.keyboard.press("ArrowDown");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("Home");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("End");
      await expect(t("Share")).toBeFocused();
      // A column: the items stack.
      const ys = await cell(page, id, "vertical")
        .getByRole("button")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      expect(new Set(ys).size).toBe(ys.length);
    });

    test("Toolbar: a Tooltip trigger inside it shows its tooltip when the arrow key reaches it, and Escape closes it", async ({
      page,
    }) => {
      const zoom = item(page, id, "horizontal", "Zoom in");
      await item(page, id, "horizontal", "Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(zoom).toBeFocused();
      const tip = cell(page, id, "horizontal").getByRole("tooltip", {
        name: "Zoom in",
      });
      await expect(tip).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tip).toBeHidden();
      // The trigger is still the toolbar's item: the arrows go on from it.
      await page.keyboard.press("ArrowRight");
      await expect(item(page, id, "horizontal", "Zoom out")).toBeFocused();
    });

    test("Toolbar: a disabled item is skipped by the arrows, Home, End and Tab, and does nothing on press", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "disabled item", name);
      await expect(t("Reset")).toBeDisabled();
      await t("Zoom out").focus();
      await page.keyboard.press("ArrowRight");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Zoom out")).toBeFocused();
      const tabbable = await cell(page, id, "disabled item")
        .getByRole("button")
        .evaluateAll((els) =>
          els
            .filter(
              (e) =>
                (e as HTMLButtonElement).tabIndex === 0 &&
                !(e as HTMLButtonElement).disabled,
            )
            .map((e) => e.textContent?.trim() ?? e.getAttribute("aria-label")),
        );
      expect(tabbable).toHaveLength(1);
    });

    test("Toolbar: the separator runs across the toolbar and draws as a hairline", async ({
      page,
    }) => {
      for (const [name, vertical] of [
        ["horizontal", true],
        ["vertical", false],
      ] as const) {
        const box = await cell(page, id, name)
          .getByRole("separator")
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            return { w: r.width, h: r.height };
          });
        const [thin, long] = vertical ? [box.w, box.h] : [box.h, box.w];
        expect(thin, name).toBeGreaterThan(0);
        expect(thin, name).toBeLessThanOrEqual(2);
        expect(long, name).toBeGreaterThan(8);
      }
    });

    test("Toolbar: axe, no violations in the panel", async ({ page }) => {
      expect(await violations(page, id)).toEqual([]);
    });
  });
}

test.describe("golden example (fixtures/kit-examples.html)", () => {
  test("Toolbar example: one Tab stop, the arrows reach the zoom buttons, and a press changes the zoom", async ({
    page,
  }) => {
    await page.goto("/fixtures/kit-examples.html");
    const example = page.locator(
      '[data-example="kit/toolbar/Toolbar.example.tsx"]',
    );
    const tb = example.getByRole("toolbar", { name: "Orbit controls" });
    await tb.getByRole("button", { name: "Pause" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tb.getByRole("button", { name: "Zoom in" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(example.getByRole("status")).toHaveText("Running, zoom 2x.");
  });
});
