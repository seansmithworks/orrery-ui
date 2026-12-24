import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  PANELS,
  expectRing,
  focusRing,
  openSpecimen,
  panel,
  violations,
} from "./kit-test";

/**
 * searchfield.kit.spec.ts: SearchField on the specimen page, once per brand panel, then on fixtures/kit-forms.html: its
 * name, the clear button, Escape on its own and in a Dialog and a Popover, input methods, the results said once
 * typing pauses, controlled and not, reset, sizes and hit areas, right to left.
 */

const open = (page: Page, view: string, rest = "") =>
  page.goto(`/fixtures/kit-forms.html?view=${view}${rest}`);
const clearOf = (scope: Locator | Page) =>
  scope.getByRole("button", { name: "Clear search" });

test.describe("specimen", () => {
  test.beforeEach(({ page }) => openSpecimen(page));

  for (const id of PANELS)
    test(`${id}: named also with its label hidden, the clear button only when it can clear, the one ring, axe`, async ({
      page,
    }) => {
      const cell = (name: string) =>
        panel(page, id).locator(
          `[data-block="SearchField"] [data-cell="${name}"]`,
        );
      for (const name of ["empty", "label hidden"])
        await expect(cell(name).getByRole("searchbox")).toHaveAccessibleName(
          "Search",
        );
      for (const [name, count] of [
        ["empty", 0],
        ["filled", 1],
        ["disabled", 0],
        ["read-only", 0],
      ] as const)
        await expect(clearOf(cell(name)), name).toHaveCount(count);

      const sizes = await cell("size s").evaluate((el) => {
        const button = el.querySelector(".orr-search__clear")!;
        const r = button.getBoundingClientRect();
        const input = el.querySelector("input")!.getBoundingClientRect();
        const reach =
          -parseFloat(getComputedStyle(button, "::after").top) -
          button.clientTop;
        return {
          drawn: r.height,
          hit: r.height + 2 * reach,
          input: input.height,
          centered:
            Math.abs((r.top + r.bottom) / 2 - (input.top + input.bottom) / 2) < 0.6,
        };
      });
      expect(sizes).toEqual({ drawn: 24, hit: 44, input: 44, centered: true });

      await cell("filled").getByRole("searchbox").focus();
      expectRing(await focusRing(page, id));
      await page.keyboard.press("Tab");
      await expect(clearOf(cell("filled"))).toBeFocused();
      expectRing(await focusRing(page, id));
      expect(await violations(page, id)).toEqual([]);
    });

  test("the browser's own clear sign is hidden", async ({ page }) => {
    // A pseudo-element of the browser's own has no computed style to ask for, so the rule itself is read.
    const display = await page.evaluate(() => {
      const found: string[] = [];
      const walk = (rules: CSSRuleList) => {
        for (const r of rules) {
          if (
            r instanceof CSSStyleRule &&
            r.selectorText.includes("search-cancel-button")
          )
            found.push(r.style.display);
          if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules);
        }
      };
      for (const s of document.styleSheets)
        // Another origin's sheet, a brand's web font, may not be read.
        if (!s.href || s.href.startsWith(location.origin)) walk(s.cssRules);
      return found;
    });
    expect(display).toEqual(["none"]);
  });
});

test.describe("clearing", () => {
  test("the button clears, keeps focus on the field and reports once; so does Escape", async ({
    page,
  }) => {
    await open(page, "search");
    const c = page.getByTestId("controlled");
    const input = c.getByRole("searchbox");
    const out = c.locator("output");
    await input.fill("luna");
    await expect(out).toHaveText("luna|");
    await clearOf(c).click();
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(out).toHaveText("|clear");
    await input.fill("vesta");
    await input.press("Escape");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(out).toHaveText("|clear clear");
    // Empty: Escape clears nothing.
    await input.press("Escape");
    await expect(out).toHaveText("|clear clear");
    // From the keyboard, through the button.
    await input.fill("ceres");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await expect(out).toHaveText("|clear clear clear");
  });

  test("on its own it submits, clears and resets to what it started with; disabled and read-only keep their text", async ({
    page,
  }) => {
    await open(page, "search");
    const own = page.getByTestId("own");
    const input = own.getByRole("searchbox");
    await input.press("Enter");
    await clearOf(own).click();
    await expect(input).toHaveValue("");
    await expect(clearOf(own)).toHaveCount(0);
    await own.getByRole("button", { name: "Reset" }).click();
    await expect(input).toHaveValue("luna");
    await expect(clearOf(own)).toHaveCount(1);
    expect(
      await page.evaluate(
        () => (window as unknown as { submits: unknown }).submits,
      ),
    ).toEqual([[["q", "luna"]]]);
    const fixed = page.getByRole("searchbox", { name: "Fixed" });
    await fixed.press("Escape");
    await expect(fixed).toHaveValue("luna");
    await expect(page.getByRole("searchbox", { name: "Off" })).toBeDisabled();
  });

  test("the Escape that clears stops at the field; the next one reaches the page's own handler", async ({
    page,
  }) => {
    await open(page, "search");
    const c = page.getByTestId("controlled");
    const input = c.getByRole("searchbox");
    await input.fill("luna");
    await input.press("Escape");
    await expect(input).toHaveValue("");
    await expect(c).toHaveAttribute("data-escapes", "0");
    await input.press("Escape");
    await expect(c).toHaveAttribute("data-escapes", "1");
  });

  for (const what of ["dialog", "popover"])
    test(`in a ${what}: Escape clears and leaves it open, a second Escape closes it`, async ({
      page,
    }) => {
      await open(page, "places");
      const trigger = page.getByRole("button", { name: `Open ${what}` });
      await trigger.click();
      const popup = page.getByRole("dialog").filter({ visible: true });
      const input = popup.getByRole("searchbox");
      await input.focus();
      await page.keyboard.type("el x");
      for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
      await page.keyboard.type("a");
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("ael x");
      await page.keyboard.press("Escape");
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popup).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });

  test("while an input method composes, Escape and Enter are its own, in a dialog and a popover", async ({
    page,
  }) => {
    await open(page, "places");
    for (const what of ["dialog", "popover"]) {
      await page.getByRole("button", { name: `Open ${what}` }).click();
      const popup = page.getByRole("dialog").filter({ visible: true });
      const input = popup.getByRole("searchbox");
      await input.fill("lu");
      const after = await input.evaluate((el: HTMLInputElement) => {
        const press = (key: string, init: KeyboardEventInit) => {
          const event = new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
            ...init,
          });
          el.dispatchEvent(event);
          return event.defaultPrevented;
        };
        return ["Escape", "Enter"].flatMap((key) => [
          press(key, { isComposing: true }),
          // Safari ends the composition first and marks the key with 229.
          press(key, { keyCode: 229 } as KeyboardEventInit),
        ]);
      });
      expect(after).toEqual([false, false, false, false]);
      await expect(input).toHaveValue("lu");
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(popup).toHaveCount(0);
    }
  });

  test("a real composition reaches the value once, and Escape then clears it", async ({
    page,
  }) => {
    await open(page, "search");
    const c = page.getByTestId("controlled");
    const input = c.getByRole("searchbox");
    await input.focus();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", {
      text: "つき",
      selectionStart: 2,
      selectionEnd: 2,
    });
    await cdp.send("Input.insertText", { text: "月" });
    await expect(input).toHaveValue("月");
    await expect(c.locator("output")).toHaveText("月|");
    await input.press("Escape");
    await expect(c.locator("output")).toHaveText("|clear");
  });
});

test.describe("results", () => {
  test("said once typing pauses, not on each key; said again after a new search with the same count; silent on load", async ({
    page,
  }) => {
    await page.clock.install();
    await open(page, "search");
    const field = page.locator(".orr-search").first();
    const input = field.getByRole("searchbox");
    const status = field.getByRole("status");
    await page.clock.runFor(2000);
    await expect(status).toBeEmpty();
    await status.evaluate((el) => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      new MutationObserver(() => {
        if (el.textContent) heard.push(el.textContent);
      }).observe(el, { childList: true, subtree: true, characterData: true });
    });
    const heard = () =>
      page.evaluate(() => (window as unknown as { heard: string[] }).heard);
    for (const key of "ada") {
      await page.keyboard.press("Tab").then(() => input.focus());
      await input.press(key);
      await page.clock.runFor(300);
    }
    await expect(input).toHaveValue("ada");
    expect(await heard()).toEqual([]);
    await page.clock.runFor(1000);
    expect(await heard()).toEqual(["1 person"]);
    await input.fill("mina");
    await page.clock.runFor(1000);
    expect(await heard()).toEqual(["1 person", "1 person"]);
    await input.fill("zzz");
    await page.clock.runFor(1000);
    expect(await heard()).toEqual(["1 person", "1 person", "0 people"]);
    await page.clock.runFor(5000);
    expect(await heard()).toHaveLength(3);
  });
});

test("right to left: the icon sits at the right, the clear button at the left, and nothing scrolls sideways at 320", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await open(page, "search", "&dir=rtl");
  const g = await page.getByTestId("own").evaluate((el) => {
    const x = (s: string) => el.querySelector(s)!.getBoundingClientRect();
    const [box, icon, clear] = [
      x("input"),
      x(".orr-search__icon"),
      x(".orr-search__clear"),
    ];
    return { icon: box.right - icon.right, clear: clear.left - box.left };
  });
  expect(g).toEqual({ icon: 12, clear: 4 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
});
