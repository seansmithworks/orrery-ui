import { readFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { openSpecimen } from "./kit-test";

/**
 * behavior.kit.spec.ts: what every kit component does for a person with no mouse, and for one who asked for less
 * motion, on every golden example (fixtures/kit-examples.html) and every specimen block (kit.html). behavior.test.tsx
 * holds the same two rules on jsdom, state by state; this is the browser's own word on them, with the real media
 * queries, the real touch emulation and the popups open.
 *
 * Run: npx playwright test -c example/playwright.config.ts behavior.kit --project=chromium
 */

const SCREEN_JS = readFileSync(
  path.join(import.meta.dirname, "../../artifact/check/screen.js"),
  "utf8",
);

const PAGES: [string, (page: Page) => Promise<void>][] = [
  [
    "golden examples",
    async (page) => {
      await page.goto("/fixtures/kit-examples.html");
      await expect(page.locator("[data-example]").first()).toBeVisible();
    },
  ],
  ["specimen", openSpecimen],
];

/**
 * In-page, self-contained. Kit controls that take part in the page and that nobody can see, unless something is over them.
 * A thread's arrow to the end has nowhere to go while the end is in view, and only then may it be out of sight.
 */
function unseenControls() {
  const seen = (el: Element) => {
    let opacity = 1;
    for (let e: Element | null = el; e; e = e.parentElement)
      opacity *= Number(getComputedStyle(e).opacity);
    const s = getComputedStyle(el);
    return (
      opacity >= 0.2 &&
      s.visibility === "visible" &&
      !/inset\(\s*(50|100)%/.test(s.clipPath)
    );
  };
  const atTheEnd = (el: Element) => {
    const log = el.closest(".orr-thread__end")?.closest(".orr-thread");
    return !!log && log.scrollHeight - log.scrollTop - log.clientHeight <= 32;
  };
  return [...document.querySelectorAll<HTMLElement>("button, a[href]")]
    .filter(
      (el) =>
        // Laid out, so not in a closed popup or another width's layout.
        el.getClientRects().length > 0 &&
        !el.closest("[hidden], [inert], [aria-hidden='true']") &&
        !atTheEnd(el) &&
        !seen(el),
    )
    .map((el) => `${el.className} "${el.ariaLabel ?? el.textContent}"`);
}

/** In-page, self-contained. How the open popups enter, leave and answer a press, where any of it scales or moves. */
function movingPopups() {
  const MOVES = /^(all|transform|translate|scale|rotate)$/;
  const popups = [
    ...document.querySelectorAll<HTMLElement>(".orr-floating"),
  ].filter((el) => el.getClientRects().length > 0);
  const found: string[] = [];
  const at = (el: Element) => {
    const s = getComputedStyle(el);
    return [s.transform, s.translate, s.scale, s.rotate].join(" ");
  };
  for (const el of popups) {
    const name = el.className;
    const s = getComputedStyle(el);
    const long = s.transitionDuration.split(",").map(parseFloat);
    s.transitionProperty.split(",").forEach((p, i) => {
      if (MOVES.test(p.trim()) && long[i % long.length] > 0)
        found.push(`${name} transitions ${p.trim()}`);
    });
    const rest = at(el);
    for (const state of ["data-starting-style", "data-ending-style"]) {
      el.setAttribute(state, "");
      if (at(el) !== rest) found.push(`${name} is moved by ${state}: ${at(el)}`);
      el.removeAttribute(state);
    }
  }
  return { popups: popups.map((el) => el.className), found };
}

for (const [name, open] of PAGES) {
  test.describe(`${name}, on touch`, () => {
    // isMobile makes Chromium answer (hover: none) and (pointer: coarse), as a phone does.
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 1280, height: 900 },
    });
    test("every control is there without a hover", async ({ page }) => {
      await open(page);
      expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
      expect(await page.evaluate(unseenControls)).toEqual([]);
    });
  });

  test(`${name}: nothing is shown on hover that focus does not show`, async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(SCREEN_JS);
    const found = await page.evaluate(() =>
      (
        globalThis as unknown as {
          orreryScreen: (d: Document) => { check: string; detail: string }[];
        }
      )
        .orreryScreen(document)
        .filter((f) => f.check === "hover-only"),
    );
    expect(found).toEqual([]);
  });
}

test.describe("a thread's arrow to the end, on touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 900 } });
  test("scrolled up, it is there without a hover, and a tap goes to the end", async ({ page }) => {
    await PAGES[0][1](page);
    const log = page.locator('[data-example="kit/thread/Thread.example.tsx"] .orr-thread');
    const under = () => log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
    // Short of room, so there is something to scroll.
    await log.evaluate((el) => (el.style.maxHeight = "160px"));
    await expect.poll(under).toBeLessThanOrEqual(1);
    await log.evaluate((el) => (el.scrollTop = 0));
    const arrow = log.getByRole("button", { name: "Go to the end" });
    await expect(arrow).toBeVisible();
    await expect.poll(() => page.evaluate(unseenControls)).toEqual([]);
    await arrow.tap();
    await expect.poll(under).toBeLessThanOrEqual(1);
    await expect(log.locator(".orr-thread__end button")).toBeHidden();
  });
});

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("no popup scales or moves as it opens, stays or closes", async ({
    page,
  }) => {
    await PAGES[0][1](page);
    const opened = new Set<string>();
    const found: string[] = [];
    const look = async () => {
      const r = await page.evaluate(movingPopups);
      for (const p of r.popups) for (const c of p.split(" ")) opened.add(c);
      found.push(...r.found);
    };
    const triggers = page.locator(
      '[data-example] [aria-haspopup]:not([aria-haspopup="false"]):visible',
    );
    for (let i = 0; i < (await triggers.count()); i++) {
      await triggers.nth(i).click();
      await expect(page.locator(".orr-floating:visible").first()).toBeVisible();
      await look();
      await page.keyboard.press("Escape");
      await expect(page.locator(".orr-floating:visible")).toHaveCount(0);
    }
    // A tooltip opens on keyboard focus.
    await page
      .locator('[data-example="kit/tooltip/Tooltip.example.tsx"] button')
      .first()
      .focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(page.locator(".orr-tooltip:visible")).toHaveCount(1);
    await look();
    expect(found).toEqual([]);
    for (const popup of [
      "orr-dialog",
      "orr-menu__popup",
      "orr-popover",
      "orr-select__popup",
      "orr-tooltip",
    ])
      expect([...opened], `${popup} was opened`).toContain(popup);
  });
});
