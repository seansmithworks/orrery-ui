import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import type {} from "./play/virtual-clock";

/** Smoke test for motion.html: the page renders its heading with no console errors. */
test("motion page loads with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/motion.html");
  await expect(
    page.getByRole("heading", { level: 1, name: "Motion" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const CLOCKED = "/motion.html?stage=1&clock=1";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const names = (page: Page) =>
  page.locator(".queue > li:not([inert]) .ship__name").allTextContents();
const row = (page: Page, name: string) =>
  page.locator(".queue > li", { has: page.locator(`#open-${name}`) });
const tick = (page: Page, ms: number) =>
  page.evaluate(async (total) => {
    for (let t = 0; t < total; t += 5) await window.__vistaClock!.tick(5);
  }, ms);

/** Opens the page on the virtual clock and lets the first load finish. */
const openClocked = async (page: Page) => {
  await page.goto(CLOCKED);
  await page.locator("h1").waitFor();
  await tick(page, 300);
};

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

for (const theme of ["light", "dark"])
  test(`both pages pass axe, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/motion.html?theme=${theme}`);
    await button(page, "Remove Osprey").click();
    await button(page, "Board Tern").click();
    await expect(page.locator(".queue > li")).toHaveCount(4);
    await page.waitForTimeout(400);
    const queue = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(queue.violations).toEqual([]);
    await page.locator("#open-Tern").click();
    await expect(page.getByRole("heading", { name: "Tern" })).toBeVisible();
    await page.waitForTimeout(400);
    const sailing = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(sailing.violations).toEqual([]);
  });

test("a ship put back mid-exit carries on from where it was, frame by frame", async ({
  page,
}) => {
  await openClocked(page);
  await button(page, "Remove Osprey").evaluate((el: HTMLElement) => el.click());
  await tick(page, 60);
  const seen = await page.evaluate(async () => {
    const read = () => {
      const at = (id: string) => document.getElementById(id)!.closest("li")!;
      return {
        opacity: Number(
          getComputedStyle(at("open-Osprey").firstElementChild!).opacity,
        ),
        next: at("open-Heron").firstElementChild!.getBoundingClientRect().top,
      };
    };
    const frames = [read()];
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Undo")!
      .click();
    for (let i = 0; i < 120; i++) {
      await window.__vistaClock!.tick(5);
      frames.push(read());
    }
    return frames;
  });
  expect(seen[0].opacity).toBeGreaterThan(0.05);
  expect(seen[0].opacity).toBeLessThan(0.95);
  for (let i = 1; i < seen.length; i++) {
    expect(Math.abs(seen[i].opacity - seen[i - 1].opacity)).toBeLessThan(0.12);
    expect(Math.abs(seen[i].next - seen[i - 1].next)).toBeLessThan(8);
  }
  expect(seen.at(-1)!.opacity).toBe(1);
  expect(await names(page)).toEqual([
    "Tern",
    "Osprey",
    "Heron",
    "Petrel",
    "Curlew",
  ]);
});

test("a ship is reordered by mouse, by keyboard and from the menu, and each is announced", async ({
  page,
}) => {
  await page.goto("/motion.html");
  const handle = (await button(page, "Move Tern").boundingBox())!;
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 150, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText("Tern moved to 3 of 5.")).toBeAttached();
  expect(await names(page)).toEqual([
    "Osprey",
    "Heron",
    "Tern",
    "Petrel",
    "Curlew",
  ]);

  await button(page, "Move Curlew").focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Curlew moved to 4 of 5.")).toBeAttached();
  await expect(button(page, "Move Curlew")).toBeFocused();

  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Move to the top" }).click();
  await expect(page.getByText("Curlew moved to 1 of 5.")).toBeAttached();
  expect((await names(page))[0]).toBe("Curlew");
});

test("a finger swipes a ship away, and a downward swipe still scrolls", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 700 },
  });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL + "/motion.html");
  const cdp = await context.newCDPSession(page);
  const swipe = async (from: [number, number], by: [number, number]) => {
    const at = (i: number) => [
      { x: from[0] + (by[0] * i) / 10, y: from[1] + (by[1] * i) / 10 },
    ];
    const send = (type: "touchStart" | "touchMove" | "touchEnd", i: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : at(i),
      });
    await send("touchStart", 0);
    for (let i = 1; i <= 10; i++) await send("touchMove", i);
    await send("touchEnd", 10);
  };
  await row(page, "Osprey").scrollIntoViewIfNeeded();
  const box = (await row(page, "Osprey").boundingBox())!;
  const start: [number, number] = [box.x + 160, box.y + box.height / 2];
  await swipe(start, [0, -200]);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
  expect(await names(page)).toContain("Osprey");
  await row(page, "Osprey").scrollIntoViewIfNeeded();
  const now = (await row(page, "Osprey").boundingBox())!;
  await swipe([now.x + 200, now.y + now.height / 2], [-180, 0]);
  await expect(row(page, "Osprey")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await context.close();
});

test("the page dissolves for 400ms, and a second change waits its turn", async ({
  page,
}) => {
  await page.goto("/motion.html");
  await page.locator("#open-Tern").click();
  const pictures = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) =>
          (a.effect as KeyframeEffect).pseudoElement?.includes(
            "view-transition",
          ),
        )
        .map((a) => ({
          pseudo: (a.effect as KeyframeEffect).pseudoElement!,
          ms: a.effect!.getTiming().duration,
          moves: (a.effect as KeyframeEffect)
            .getKeyframes()
            .some((k) => "transform" in k && k.transform !== "none"),
        })),
    );
  await expect.poll(async () => (await pictures()).length).toBeGreaterThan(0);
  const running = (await pictures()).filter((p) => /old|new/.test(p.pseudo));
  expect(running.length).toBeGreaterThan(0);
  for (const picture of running) {
    expect(picture.ms).toBe(400);
    expect(picture.moves).toBe(false);
  }
  await button(page, "Back to the queue").click();
  await expect(page.locator("#open-Tern")).toBeFocused();
  await expect(
    page.getByRole("heading", { level: 1, name: "Motion" }),
  ).toBeVisible();
});

test("reduced motion: nothing moves, the page fades for 200ms", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openClocked(page);
  for (const name of ["Add a ship", "Remove Osprey", "Board Heron", "Undo"]) {
    await button(page, name).evaluate((el: HTMLElement) => el.click());
    const moved = await page.evaluate(async () => {
      const found: string[] = [];
      for (let i = 0; i < 30; i++) {
        await window.__vistaClock!.tick(10);
        for (const el of document.querySelectorAll("main *, .notice")) {
          const { transform, translate } = getComputedStyle(el);
          if (
            (transform !== "none" &&
              transform !== "matrix(1, 0, 0, 1, 0, 0)") ||
            (el.matches(".notice") && translate !== "none")
          )
            found.push(`${el.className} ${transform} ${translate}`);
        }
      }
      return found;
    });
    expect(moved, name).toEqual([]);
  }
  await page.goto("/motion.html");
  await page.locator("h1").waitFor();
  expect(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--orr-move-page-dur")
        .trim(),
    ),
  ).toBe("200ms");
});

test("without view transitions the page changes at once", async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error -- a browser that has none
    Document.prototype.startViewTransition = undefined;
  });
  await page.goto("/motion.html");
  await page.locator("#open-Tern").click();
  await expect(page.getByRole("heading", { name: "Tern" })).toBeVisible();
  await button(page, "Back to the queue").click();
  await expect(page.locator("#open-Tern")).toBeFocused();
});

test("changing totals do not shift the layout", async ({ page }) => {
  await openClocked(page);
  const heights = await page.evaluate(async () => {
    const berth = () =>
      document.getElementById("berth")!.getBoundingClientRect().top;
    const seen = [berth()];
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Add a ship")!
      .click();
    for (let i = 0; i < 60; i++) {
      await window.__vistaClock!.tick(10);
      seen.push(berth());
    }
    return seen;
  });
  expect(new Set(heights).size).toBe(1);
});
