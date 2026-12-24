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

/** A press with the mouse, all inside one task so that no real frame passes on the virtual clock. */
const tap = (page: Page, name: string) =>
  button(page, name).evaluate((el) => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });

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
    // Added with the keyboard: this row is marked, and has to stay readable.
    await button(page, "Add a ship").focus();
    await page.keyboard.press("Enter");
    await expect(row(page, "Plover")).toHaveAttribute("data-landed", "");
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
  await tap(page, "Remove Osprey");
  await tick(page, 45);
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
    const el = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Undo",
    )!;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    for (let i = 0; i < 120; i++) {
      await window.__vistaClock!.tick(5);
      frames.push(read());
    }
    return frames;
  });
  expect(seen[0].opacity).toBeGreaterThan(0.05);
  expect(seen[0].opacity).toBeLessThan(0.95);
  for (let i = 1; i < seen.length; i++) {
    expect(Math.abs(seen[i].opacity - seen[i - 1].opacity)).toBeLessThan(0.15);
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

test("the page dissolves for 200ms, and a second change waits its turn", async ({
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
    expect(picture.ms).toBe(200);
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
    await tap(page, name);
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
    const el = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Add a ship",
    )!;
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    for (let i = 0; i < 60; i++) {
      await window.__vistaClock!.tick(10);
      seen.push(berth());
    }
    return seen;
  });
  expect(new Set(heights).size).toBe(1);
});

/** Every row where it belongs and fully drawn, nothing under way, the totals final. */
const settled = (page: Page, total: string) =>
  page.evaluate((money) => {
    const bodies = [
      ...document.querySelectorAll<HTMLElement>(".queue > li > div"),
    ];
    return {
      still: bodies.every((el) => {
        const { transform, opacity } = getComputedStyle(el);
        return (
          /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(transform) &&
          opacity === "1"
        );
      }),
      // The kit's own color change on a button that turns on or off is not a move.
      running: document
        .getAnimations()
        .filter(
          (a) =>
            !(a instanceof CSSTransition && /color/.test(a.transitionProperty)),
        ).length,
      total: document.querySelector("main")!.textContent!.includes(money),
    };
  }, total);

test("by keyboard every change is in place on the next frame", async ({
  page,
}) => {
  await openClocked(page);
  const press = async (name: string, total: string) => {
    await button(page, name).focus();
    await page.keyboard.press("Enter");
    await tick(page, 10);
    expect(await settled(page, total), name).toEqual({
      still: true,
      running: 0,
      total: true,
    });
  };
  await press("Remove Osprey", "$8,578.10");
  expect(await names(page)).toEqual(["Tern", "Heron", "Petrel", "Curlew"]);
  await press("Undo", "$12,374.10");
  await expect(row(page, "Osprey")).toHaveAttribute("data-landed", "");
  await press("Add a ship", "$14,278.10");
  await expect(row(page, "Plover")).toHaveAttribute("data-landed", "");
  await expect(row(page, "Osprey")).not.toHaveAttribute("data-landed");
  await press("Board Heron", "$14,278.10");
  const badge = page.locator(".dock--large .orr-move-shared");
  expect(await badge.evaluate((el) => getComputedStyle(el).transform)).toMatch(
    /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/,
  );
  await press("Send back", "$14,278.10");
  await button(page, "Move Tern").focus();
  await page.keyboard.press("ArrowDown");
  await tick(page, 10);
  expect((await settled(page, "$14,278.10")).still).toBe(true);
  await expect(button(page, "Move Tern")).toBeFocused();
  const lifted = () =>
    row(page, "Tern").evaluate(
      (li) => getComputedStyle(li.firstElementChild!).boxShadow,
    );
  expect(await lifted()).not.toBe("none");
  await page.keyboard.press("Tab");
  expect(await lifted()).toBe("none");
});

/** Counts frames in which a page picture is being faded or moved. */
const watchPictures = (page: Page) =>
  page.addInitScript(() => {
    const seen = window as unknown as { pictures: number };
    seen.pictures = 0;
    const look = () => {
      for (const { effect } of document.getAnimations())
        if (
          (effect as KeyframeEffect).pseudoElement?.includes(
            "view-transition",
          ) &&
          Number(effect!.getTiming().duration) > 0
        ) {
          seen.pictures++;
          break;
        }
      requestAnimationFrame(look);
    };
    look();
  });
const pictures = (page: Page) =>
  page.evaluate(() => (window as unknown as { pictures: number }).pictures);

test("by keyboard the page changes at once, during a dissolve too", async ({
  page,
}) => {
  await watchPictures(page);
  await page.goto("/motion.html");
  // Slowed right down, so that anything that waited for a dissolve to end would be seen to wait.
  await page.addStyleTag({
    content: ":root { --orr-move-page-dur: 20s !important }",
  });
  const enter = async (name: string) => {
    await button(page, name).focus();
    await page.keyboard.press("Enter");
  };
  await enter("Tern");
  await expect(page.locator(".sailing")).toBeFocused({ timeout: 2000 });
  await enter("Back to the queue");
  await expect(page.locator("#open-Tern")).toBeFocused({ timeout: 2000 });
  expect(await pictures(page)).toBe(0);
  await page.locator("#open-Tern").click();
  await expect.poll(() => pictures(page)).toBeGreaterThan(3);
  await enter("Back to the queue");
  await expect(page.locator("#open-Tern")).toBeFocused({ timeout: 2000 });
  const before = await pictures(page);
  await page.waitForTimeout(200);
  expect(await pictures(page)).toBe(before);
});

for (const how of ["mouse", "keyboard"])
  test(`the queue stays, with focus, until a slow page has loaded (${how})`, async ({
    page,
  }) => {
    await watchPictures(page);
    let load = () => {};
    const loaded = new Promise<void>((done) => (load = done));
    await page.route(/motion\/Sailing/, async (route) => {
      await loaded;
      await route.continue();
    });
    await page.goto("/motion.html");
    const open = page.locator("#open-Tern");
    if (how === "mouse") await open.click();
    else {
      await open.focus();
      await page.keyboard.press("Enter");
    }
    await page.waitForTimeout(500);
    await expect(page.getByText("Loading", { exact: true })).toHaveCount(0);
    await expect(open).toBeVisible();
    await expect(open).toBeFocused();
    expect(await pictures(page)).toBe(0);
    load();
    await expect(page.getByRole("heading", { name: "Tern" })).toBeVisible();
    await expect(page.locator(".sailing")).toBeFocused();
    await page.waitForTimeout(300);
    // The mouse gets its dissolve once the page is ready. The key press never gets one.
    if (how === "mouse") expect(await pictures(page)).toBeGreaterThan(3);
    else expect(await pictures(page)).toBe(0);
  });

test("dragging across the menu of a row does not remove the row, and a shaky press still picks", async ({
  page,
}) => {
  await page.goto("/motion.html");
  const open = async () => {
    await button(page, "Move Heron").click();
    const item = page.getByRole("menuitem", { name: "Move to the top" });
    const box = (await item.boundingBox())!;
    await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2);
    await page.mouse.down();
    return box;
  };
  const box = await open();
  await page.mouse.move(box.x - 150, box.y + 10, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await expect(row(page, "Heron")).toHaveCount(1);
  expect((await names(page)).length).toBe(5);
  const again = await open();
  await page.mouse.move(
    again.x + again.width - 18,
    again.y + again.height / 2,
    { steps: 4 },
  );
  await page.mouse.up();
  await expect.poll(async () => (await names(page))[0]).toBe("Heron");
});

test("each brand's own space sets how far a row travels in", async ({
  page,
}) => {
  await openClocked(page);
  await page.addStyleTag({ content: ":root { --space-8: 20px !important }" });
  await tap(page, "Add a ship");
  const y = await row(page, "Plover").evaluate(
    (li) => new DOMMatrix(getComputedStyle(li.firstElementChild!).transform).f,
  );
  expect(y).toBe(20);
});
