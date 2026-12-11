import { test, expect, type Page } from "@playwright/test";
import {
  PANELS,
  openSpecimen,
  panel,
  violations,
  focusRing,
  expectRing,
} from "./kit-test";

/**
 * chip.kit.spec.ts: the Chip block on the specimen page, once per brand panel.
 * Roles and names, the selectable chip's keyboard, disabled, the remove button's name and keys,
 * focus after a removal (next chip, else previous, else the tab stop before the row), a held key,
 * the focus ring, the selected colours against Switch's on, axe.
 *
 * UI SDK's checkPattern has no button pattern, so the toggle button's role, aria-pressed and keys
 * are checked here directly.
 */

test.beforeEach(({ page }) => openSpecimen(page));

const block = (page: Page, id: string) =>
  panel(page, id).locator('[data-block="Chip"]');
const cell = (page: Page, id: string, name: string) =>
  block(page, id).locator(`[data-cell="${name}"]`);
const live = (page: Page, id: string) =>
  block(page, id).locator("[data-live-row]");
const removeButton = (page: Page, id: string, term: string) =>
  live(page, id).getByRole("button", { name: `Remove ${term}` });
const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    return el.getAttribute("aria-label") && el.getAttribute("aria-labelledby")
      ? el
          .getAttribute("aria-labelledby")!
          .split(" ")
          .map((i) =>
            i === el.id
              ? el.getAttribute("aria-label")
              : document.getElementById(i)!.textContent,
          )
          .join(" ")
      : el.textContent;
  });

for (const id of PANELS) {
  test.describe(id, () => {
    test("roles: a static chip is not a control, a selectable one is a toggle button", async ({
      page,
    }) => {
      const stat = cell(page, id, "static").locator(".orr-chip");
      await expect(stat).toHaveText("Beta");
      expect(await stat.evaluate((el) => el.tagName)).toBe("SPAN");
      await expect(cell(page, id, "static").getByRole("button")).toHaveCount(0);

      const off = cell(page, id, "selectable off").getByRole("button", {
        name: "Ringed",
      });
      await expect(off).toHaveAttribute("aria-pressed", "false");
      const on = cell(page, id, "selected").getByRole("button", {
        name: "Has moons",
      });
      await expect(on).toHaveAttribute("aria-pressed", "true");
      // The name stays the text whether it is pressed or not.
      await expect(on).toHaveAccessibleName("Has moons");
    });

    test("static: plain text, no role, not focusable, not in the tab order", async ({
      page,
    }) => {
      for (const name of ["static", "static counter"]) {
        const chip = cell(page, id, name).locator(".orr-chip");
        await expect(chip).not.toHaveAttribute("role", /.+/);
        await expect(chip).not.toHaveAttribute("tabindex", /.*/);
        await expect(cell(page, id, name).getByRole("button")).toHaveCount(0);
        expect(
          await chip.evaluate((el) => {
            el.focus();
            return (
              document.activeElement === el ||
              el.matches("a[href], button, [tabindex]")
            );
          }),
        ).toBe(false);
      }
      await expect(
        cell(page, id, "static counter").locator(".orr-chip"),
      ).toHaveText("3 of 6 glimmers");
    });

    test("selectable: Space and Enter toggle it, a press toggles it", async ({
      page,
    }) => {
      const chip = cell(page, id, "selectable off").getByRole("button");
      await chip.focus();
      await page.keyboard.press("Space");
      await expect(chip).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Enter");
      await expect(chip).toHaveAttribute("aria-pressed", "false");
      await chip.click();
      await expect(chip).toHaveAttribute("aria-pressed", "true");
    });

    test("selectable disabled: out of the tab order and not pressable", async ({
      page,
    }) => {
      for (const [name, pressed] of [
        ["disabled off", "false"],
        ["disabled selected", "true"],
      ] as const) {
        const chip = cell(page, id, name).getByRole("button");
        await expect(chip).toBeDisabled();
        await chip.click({ force: true });
        await expect(chip).toHaveAttribute("aria-pressed", pressed);
      }
    });

    test("removable: the remove button is named Remove plus the chip's text", async ({
      page,
    }) => {
      await expect(
        cell(page, id, "removable").getByRole("button"),
      ).toHaveAccessibleName("Remove Jupiter");
      await expect(
        cell(page, id, "disabled removable").getByRole("button"),
      ).toBeDisabled();
      // The chip's text is not a second control.
      await expect(cell(page, id, "removable").getByRole("button")).toHaveCount(
        1,
      );
    });

    test("removal: Backspace and Delete remove the focused chip, and focus moves to the next one", async ({
      page,
    }) => {
      await removeButton(page, id, "Mercury").focus();
      await page.keyboard.press("Backspace");
      await expect(removeButton(page, id, "Mercury")).toHaveCount(0);
      await expect(removeButton(page, id, "Venus")).toBeFocused();
      await page.keyboard.press("Delete");
      await expect(removeButton(page, id, "Venus")).toHaveCount(0);
      await expect(removeButton(page, id, "Earth")).toBeFocused();
      expect(await focusedName(page)).toBe("Remove Earth");
    });

    test("removal: the last chip in the row hands focus to the previous one", async ({
      page,
    }) => {
      await removeButton(page, id, "Earth").focus();
      await page.keyboard.press("Enter");
      await expect(removeButton(page, id, "Earth")).toHaveCount(0);
      await expect(removeButton(page, id, "Venus")).toBeFocused();
    });

    test("removal: the only chip left hands focus to the tab stop before the row", async ({
      page,
    }) => {
      for (const term of ["Mercury", "Venus", "Earth"]) {
        await removeButton(page, id, term).focus();
        await page.keyboard.press("Space");
      }
      await expect(live(page, id).locator(".orr-chip")).toHaveCount(0);
      await expect(
        block(page, id).getByRole("button", { name: "Before the row" }),
      ).toBeFocused();
    });

    test("removal: a pointer press removes the chip", async ({ page }) => {
      await removeButton(page, id, "Venus").click();
      await expect(live(page, id).locator(".orr-chip")).toHaveText([
        "Mercury",
        "Earth",
      ]);
    });

    test("removal: a held key removes one chip, not every chip focus lands on", async ({
      page,
    }) => {
      await removeButton(page, id, "Mercury").focus();
      await page.keyboard.down("Backspace");
      await expect(removeButton(page, id, "Venus")).toBeFocused();
      // A second keydown while held is a repeat.
      await page.keyboard.down("Backspace");
      await page.keyboard.down("Backspace");
      await page.keyboard.up("Backspace");
      await expect(live(page, id).locator(".orr-chip")).toHaveText([
        "Venus",
        "Earth",
      ]);
    });

    test("focus: the selectable chip and the remove button draw the one ring", async ({
      page,
    }) => {
      await cell(page, id, "selectable off").getByRole("button").focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      expectRing(await focusRing(page, id));
      await cell(page, id, "removable").getByRole("button").focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      expectRing(await focusRing(page, id));
    });

    test("selected: the same on fill and mark as Switch", async ({ page }) => {
      const chip = await cell(page, id, "selected")
        .locator(".orr-chip")
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          return { fill: cs.backgroundColor, mark: cs.color };
        });
      const sw = await panel(page, id)
        .locator('[data-block="Switch"] [data-cell="on"] .orr-switch')
        .evaluate((el) => ({
          fill: getComputedStyle(el).backgroundColor,
          mark: getComputedStyle(el.querySelector(".orr-switch__thumb")!)
            .backgroundColor,
        }));
      // The chip's fill goes through color-mix, which Chromium writes as color(srgb ...): compare as 0-255 channels.
      const rgb = (v: string) => {
        const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)\)/.exec(v);
        if (srgb) return srgb.slice(1).map((c) => Math.round(+c * 255));
        return /rgb\((\d+), (\d+), (\d+)\)/.exec(v)!.slice(1).map(Number);
      };
      expect(rgb(chip.fill)).toEqual(rgb(sw.fill));
      expect(rgb(chip.mark)).toEqual(rgb(sw.mark));
    });

    test("axe: the panel, Chip block included, has no violations, before and after a removal", async ({
      page,
    }) => {
      // Two scans of a whole panel, each well over 10s with every block on the page.
      test.setTimeout(120_000);
      expect(await violations(page, id)).toEqual([]);
      await removeButton(page, id, "Venus").focus();
      await page.keyboard.press("Delete");
      expect(await violations(page, id)).toEqual([]);
    });
  });
}
