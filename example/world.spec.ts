import { test, expect, type Page } from "@playwright/test";

/**
 * world.spec.ts: smoke test for Orbit 7 (world.html), the three.js game whose interface is the
 * Orrery kit. It loads without console errors, the start dialog opens and closes by keyboard,
 * Escape reaches the pause menu, settings honour reduced motion, and a scripted run reaches the
 * win state. The scripted run uses the page's ?debug hook (window.__orbit7.goTo), which stands
 * the player on each glimmer so the game's own pickup check runs; no game state is set directly.
 */

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** The scene chunk has loaded once the hint stops saying so. */
async function open(page: Page, query = "") {
  await page.goto(`/world.html${query}`);
  await expect(page.getByRole("status")).not.toHaveText(/Loading/, {
    timeout: 20_000,
  });
}

const intro = (page: Page) => page.getByRole("dialog", { name: "Orbit 7" });
const canvas = (page: Page) => page.getByRole("application");

test.describe("Orbit 7", () => {
  test("loads with no console errors", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(intro(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(intro(page)).toBeHidden();
    // Let it run a moment so render-loop errors would surface.
    await page.waitForTimeout(1000);
    expect(errors).toEqual([]);
  });

  test("start dialog opens and closes by keyboard", async ({ page }) => {
    await open(page);
    await expect(intro(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Begin" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(intro(page)).toBeHidden();
    await expect(canvas(page)).toBeFocused();

    // Reopen it from the pause menu, by keyboard, then close it with Escape.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem", { name: "Resume" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(
      page.getByRole("menuitem", { name: "How to play" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(intro(page)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Back to it" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(intro(page)).toBeHidden();
    await expect(canvas(page)).toBeFocused();
  });

  test("Escape reaches the pause menu and Resume returns to the world", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Enter");
    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("Escape");
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Resume" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(canvas(page)).toBeFocused();
    // Escape again pauses again, and Escape in the menu closes it without reopening.
    await page.keyboard.press("Escape");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(canvas(page)).toBeFocused();
  });

  test("the P hotkey opens the pause menu with the first item focused", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Enter");
    await expect(canvas(page)).toBeFocused();
    await page.keyboard.press("p");
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Resume" })).toBeFocused();
  });

  test("the Settings icon button opens settings, and focus returns to it on close", async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press("Enter");
    const settings = page.getByRole("button", { name: "Settings" });
    await settings.click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(settings).toBeFocused();
  });

  test("Escape closes the journal before it pauses", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Enter");
    await page.keyboard.press("j");
    const journal = page.getByRole("complementary", { name: "Journal" });
    await expect(journal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(journal).toBeHidden();
    await expect(page.getByRole("menu")).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeVisible();
  });

  test("settings start with motion off under reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("switch", { name: "Day and night" }),
    ).not.toBeChecked();
    await expect(
      dialog.getByRole("switch", { name: "Ambient motion" }),
    ).not.toBeChecked();
    await expect(dialog.getByRole("radio", { name: "On" })).toBeChecked();
  });

  test("a scripted run reaches the win state", async ({ page }) => {
    const errors = watchErrors(page);
    await open(page, "?debug");
    await page.keyboard.press("Enter");
    await expect(intro(page)).toBeHidden();
    const counter = page.getByRole("button", { name: /of 6 glimmers/ });
    await expect(counter).toHaveText(/0 of 6/);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(
        (n) =>
          (
            window as unknown as { __orbit7: { goTo(n: number): void } }
          ).__orbit7.goTo(n),
        i,
      );
      await expect(counter).toHaveText(new RegExp(`${i + 1} of 6`));
    }
    const win = page.getByRole("dialog", { name: "Orbit 7 is lit" });
    await expect(win).toBeVisible();
    await expect(win).toContainText("All six glimmers found");
    // The journal logged all six.
    await win.getByRole("button", { name: "Keep exploring" }).click();
    await page.keyboard.press("j");
    await page.getByRole("tab", { name: "Log" }).click();
    await expect(
      page.getByRole("complementary", { name: "Journal" }).locator("li"),
    ).toHaveCount(6);
    expect(errors).toEqual([]);
  });
});
