import { test, expect, type Page } from "@playwright/test";
import { openSpecimen } from "./kit-test";

/**
 * A brand color keeps its exact fill (accent, selected); rings, thin marks and edges read the line colors
 * (accent-line, selected-line). Read on the specimen with the two set apart, as a pale brand has them.
 */

const FILL = "rgb(255, 212, 0)";
const LINE = "rgb(122, 102, 0)";

async function pale(page: Page, edge = 1) {
  await openSpecimen(page);
  await page.addStyleTag({
    content: `[data-brand] { --accent: ${FILL}; --selected: ${FILL}; --accent-line: ${LINE}; --selected-line: ${LINE}; --on-accent: rgb(0, 0, 0); --on-selected: rgb(0, 0, 0); --kit-accent-edge: ${edge}; }
      *, *::before, *::after { transition: none !important; }`,
  });
}

/** A computed color of the first element that matches, as rgb() whatever syntax the browser answers in. */
const color = (page: Page, selector: string, prop: string, pseudo = "") =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (el, [prop, pseudo]) => {
        const got = getComputedStyle(el, pseudo || null).getPropertyValue(prop);
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.fillStyle = got;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return a === 0 ? "none" : `rgb(${r}, ${g}, ${b})`;
      },
      [prop, pseudo],
    );

test.describe("a pale brand color", () => {
  const panel = '[data-panel="orrery-light"]';

  test("fills with the exact color and edges it with the line color", async ({
    page,
  }) => {
    await pale(page);
    for (const s of [
      `.orr-checkbox[data-checked]`,
      `.orr-radio[data-checked]`,
      `.orr-switch[data-checked]`,
      `.orr-chip[data-pressed]`,
      `.orr-button[data-variant="primary"]`,
    ].map(
      (part) =>
        // On the page, not on a colored block or a Bleed, which turn every color to their own.
        `${panel} ${part}:not([data-disabled], [data-tone], [data-ground] *, .orr-bleed *)`,
    )) {
      expect.soft(await color(page, s, "background-color"), s).toBe(FILL);
      expect.soft(await color(page, s, "border-top-color"), s).toBe(LINE);
    }
  });

  test("draws rings and thin marks in the line color", async ({ page }) => {
    await pale(page);
    for (const [s, prop] of [
      [`${panel} .orr-tabs__indicator`, "background-color"],
      [`${panel} .orr-chart__line`, "stroke"],
      [`${panel} .orr-chart__point`, "background-color"],
    ])
      expect.soft(await color(page, s, prop), s).toBe(LINE);
    const input = page.locator(`${panel} .orr-input`).first();
    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await color(page, `${panel} .orr-input:focus`, "outline-color")).toBe(
      LINE,
    );
  });

  test("the button's edge is one variable", async ({ page }) => {
    await pale(page, 0);
    const primary = `${panel} .orr-button[data-variant="primary"]:not([data-disabled], [data-tone])`;
    expect(await color(page, primary, "border-top-color")).toBe("none");
    expect(await color(page, primary, "background-color")).toBe(FILL);
  });
});
