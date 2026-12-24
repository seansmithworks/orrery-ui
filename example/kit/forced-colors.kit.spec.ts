import { test, expect } from "@playwright/test";
import { openSpecimen, panel } from "./kit-test";

/**
 * forced-colors.kit.spec.ts: in the browser's own forced colors (Windows high contrast), what the kit says by a fill
 * is still painted: a chosen row, a pressed toggle, a ticked box and a gauge's filled part each differ from their
 * unchosen twin. Every part, with a stand-in for the mode: kit/forced-colors.test.tsx.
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
