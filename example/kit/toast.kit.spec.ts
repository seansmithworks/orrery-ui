import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { TAGS } from "./kit-test";

/**
 * toast.kit.spec.ts: Toast on example/fixtures/kit-feedback.html, a page with a TabBar and a Dialog, in Chromium: F6
 * and Escape, an open Dialog, what a phone leaves uncovered, the stack, both reading directions and reduced motion.
 * How long a toast stays and what is announced: kit/toast/toast.test.tsx, with a fake clock. The panel-wide axe test
 * in example/kit.spec.ts scans the specimen block.
 */

declare global {
  interface Window {
    toast: typeof import("../../kit").Toast.show;
  }
}

const open = async (page: Page, query = "") => {
  await page.goto(`/fixtures/kit-feedback.html?${query}`);
  await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
};
const toast = (page: Page) => page.locator(".orr-toast:not([data-ending-style])");
/** Waits until nothing is moving: no toast, nor the region, which fades in at its other place when a dialog opens. */
const settled = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll(".orr-toasts, .orr-toast")].every(
      (t) =>
        !t.hasAttribute("data-starting-style") &&
        !t.hasAttribute("data-arriving") &&
        t.getAnimations().length === 0,
    ),
  );
const box = async (page: Page, selector: string) =>
  (await page.locator(selector).first().boundingBox())!;

test("showing one leaves focus alone; F6 goes to the newest and back; Escape dismisses it and focus returns", async ({
  page,
}) => {
  await open(page);
  const archive = page.getByRole("button", { name: "Archive" });
  await archive.focus();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toHaveCount(1);
  await expect(archive).toBeFocused();
  await expect(
    page.getByRole("region", { name: "Notifications" }),
  ).toBeVisible();

  await page.keyboard.press("F6");
  await expect(toast(page)).toBeFocused();
  await expect(toast(page)).toHaveAccessibleName("Message archived");
  const ring = await toast(page).evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth];
  });
  expect(ring).toEqual(["solid", "2px"]);
  await page.keyboard.press("F6");
  await expect(archive).toBeFocused();

  // From a text field too, where a letter key would type.
  const reply = page.getByRole("textbox", { name: "Reply" });
  await reply.focus();
  await page.keyboard.press("F6");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Dismiss" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toast(page)).toHaveCount(0);
  await expect(reply).toBeFocused();
});

test("over an open Dialog it can be read, reached and pressed, and the dialog stays open", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename orbit" });
  await dialog.getByRole("button", { name: "Save" }).click();
  await settled(page);
  await expect(toast(page)).toHaveCount(1);
  expect(
    await toast(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2,
      );
      return { onTop: el.contains(top), inert: !!el.closest("[inert]") };
    }),
  ).toEqual({ onTop: true, inert: false });
  // What is read out must not sit in the part of the page the dialog switches off.
  expect(
    await page
      .locator('[data-ui-sdk-announcer="assertive"]')
      .evaluate((el) => !!el.closest("[inert], [aria-hidden=true]")),
  ).toBe(false);
  await page.keyboard.press("F6");
  await expect(toast(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toast(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await settled(page);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(toast(page)).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test("a toast that arrives moves none of the others, and one that leaves closes the gap", async ({
  page,
}) => {
  await open(page);
  const tops = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [
          ...document.querySelectorAll(".orr-toast:not([data-ending-style])"),
        ].map((t) => [
          t.querySelector(".orr-toast__title")!.textContent,
          Math.round(t.getBoundingClientRect().top),
        ]),
      ),
    );
  await page.evaluate(() => {
    window.toast.error("One");
    window.toast.error("Two", { description: "With a line under it." });
  });
  await settled(page);
  const before = await tops();
  await page.evaluate(() => void window.toast.error("Three"));
  await settled(page);
  const after = await tops();
  expect(after).toMatchObject(before);
  expect(after.Three).toBeLessThan(after.Two);
  expect(after.Two).toBeLessThan(after.One);
  const rects = await toast(page).evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
  );
  expect(rects[1].top - rects[0].bottom).toBeCloseTo(8, 0);
  expect(rects[2].top - rects[1].bottom).toBeCloseTo(8, 0);
  await toast(page).nth(2).getByRole("button", { name: "Dismiss" }).click();
  await expect(toast(page)).toHaveCount(2);
  await settled(page);
  expect((await box(page, ".orr-toast")).y).toBeGreaterThan(rects[0].top);
});

for (const dir of ["ltr", "rtl"])
  test(`${dir}: at the bottom end of a wide window`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, `dir=${dir}`);
    await page.evaluate(() => void window.toast("Changes saved"));
    await settled(page);
    const b = await box(page, ".orr-toast");
    expect(b.width).toBe(360);
    expect(800 - b.y - b.height).toBeCloseTo(24, 0);
    expect(dir === "ltr" ? 1280 - b.x - b.width : b.x).toBeCloseTo(24, 0);
  });

test.describe("a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("three toasts are whole, on screen and clear of the TabBar; long words wrap", async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => {
      window.toast.error("Donaudampfschifffahrtselektrizitätenhauptbetriebswerk", {
        description: "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz",
        action: { label: "Try again", onAction: () => {} },
      });
      window.toast("Message archived", {
        action: { label: "Undo", onAction: () => {} },
      });
      window.toast.success("Changes saved");
    });
    await expect(toast(page)).toHaveCount(3);
    await settled(page);
    const bar = await box(page, ".orr-tabbar");
    const rects = await toast(page).evaluateAll((els) =>
      els.map((el) => ({
        ...(el.getBoundingClientRect().toJSON() as DOMRect),
        fits:
          el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
      })),
    );
    for (const r of rects) {
      expect(r.left).toBeCloseTo(16, 0);
      expect(r.right).toBeCloseTo(374, 0);
      expect(r.top).toBeGreaterThan(0);
      expect(r.fits).toBe(true);
    }
    expect(bar.y - rects[2].bottom).toBeCloseTo(16, 0);
    for (let i = 1; i < 3; i++)
      expect(rects[i].top).toBeGreaterThan(rects[i - 1].bottom);
    await page.getByRole("link", { name: "Chat" }).click();
    expect(page.url()).toContain("#chat");
  });

  test("a dialog's own buttons stay uncovered", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Rename" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await settled(page);
    const t = await box(page, ".orr-toast");
    const d = await box(page, ".orr-dialog");
    expect(t.y).toBeCloseTo(16, 0);
    expect(t.y + t.height).toBeLessThan(d.y);
  });

  test("a dialog that opens under toasts: they fade in at the new place, and back", async ({
    page,
  }) => {
    await open(page);
    await page.addStyleTag({ content: ":root { --orr-dur: 400ms !important }" });
    await page.evaluate(() => void window.toast.error("Not saved"));
    await settled(page);
    const before = (await box(page, ".orr-toast")).y;
    await page.evaluate(() => {
      const region = document.querySelector(".orr-toasts")!;
      const seen: { y: number; opacity: number }[] = [];
      Object.assign(window, { seen });
      const tick = () => {
        seen.push({
          y: Math.round(region.getBoundingClientRect().y),
          opacity: Number(getComputedStyle(region).opacity),
        });
        requestAnimationFrame(tick);
      };
      tick();
    });
    await page.getByRole("button", { name: "Rename" }).click();
    await page.waitForTimeout(1500);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1500);
    const seen = await page.evaluate(
      () =>
        (window as unknown as { seen: { y: number; opacity: number }[] }).seen,
    );
    const places = seen.filter((f, i) => i === 0 || f.y !== seen[i - 1].y);
    expect(places).toHaveLength(3);
    // Drawn first at the new place nearly clear, never solid there at once.
    expect(places[1].opacity).toBeLessThan(0.5);
    expect(places[2].opacity).toBeLessThan(0.5);
    expect(places[2].y).toBe(Math.round(before));
    expect(seen.at(-1)!.opacity).toBe(1);
  });

  test("over a dialog a small change does not start the fade again", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Rename" }).click();
    await page.evaluate(() => void window.toast.error("One"));
    await settled(page);
    const least = await page.evaluate(async () => {
      const region = document.querySelector(".orr-toasts")!;
      let least = 1;
      window.toast.error("Two", { description: "A line under it." });
      for (let i = 0; i < 20; i++) {
        await new Promise((go) => requestAnimationFrame(go));
        least = Math.min(least, Number(getComputedStyle(region).opacity));
      }
      return least;
    });
    expect(least).toBe(1);
  });

  test("an open keyboard: the stack stands on it, whole", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.toast.error("One");
      window.toast.error("Two");
      Object.defineProperty(window.visualViewport!, "height", { value: 500 });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    await settled(page);
    await page.waitForTimeout(100);
    const rects = await toast(page).evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    );
    expect(rects[1].bottom).toBeCloseTo(500 - 16, 0);
    expect(rects[0].top).toBeGreaterThan(0);
  });
});

/** Opens the dialog by its trigger, which a long stack may be over, and waits until the stack has moved. */
async function openDialog(page: Page) {
  await page
    .getByRole("button", { name: "Rename" })
    .evaluate((el: HTMLElement) => el.click());
  await expect(page.locator(".orr-dialog")).toBeVisible();
  await expect(page.locator(".orr-toasts")).toHaveAttribute("data-side", "top");
  await page.waitForFunction(
    () => !document.querySelector(".orr-dialog")!.getAnimations().length,
  );
}
const long = (page: Page) =>
  page.evaluate(() => {
    for (const n of ["One", "Two", "Three"])
      window.toast.error(`${n}: the invoice for October could not be sent`, {
        description:
          "The card was declined by the bank, so nothing was charged. Check the number and the date, or use another card.",
        action: { label: "Try again", onAction: () => {} },
      });
  });
/** How far the dialog's top edge is under the stack, and whether all of it, stack and dialog, is on screen. */
const apart = (page: Page) =>
  page.evaluate(() => {
    const t = document.querySelector(".orr-toasts")!.getBoundingClientRect();
    const d = document.querySelector(".orr-dialog")!.getBoundingClientRect();
    const title = document
      .querySelector("[data-title]")!
      .getBoundingClientRect();
    return {
      gap: d.top - t.bottom,
      title: title.top - t.bottom,
      toastTop: t.top,
      stack: t.height,
      dialogBottom: d.bottom - innerHeight,
    };
  });

for (const [width, height] of [
  [375, 667],
  [390, 700],
  [1280, 500],
])
  for (const kind of ["tall", "tall&center", "tall&custom"])
    test(`over a dialog, ${width}x${height}, ${kind}: the dialog makes room, and the stack scrolls by wheel and by Tab`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await open(page, kind);
      await long(page);
      await settled(page);
      await openDialog(page);
      await settled(page);
      const check = async () => {
        const r = await apart(page);
        expect(r.gap).toBeGreaterThanOrEqual(3);
        expect(r.toastTop).toBeGreaterThanOrEqual(0);
        expect(r.stack).toBeLessThanOrEqual(height / 3 + 9);
        expect(r.dialogBottom).toBeLessThanOrEqual(0.5);
      };
      await check();
      // The dialog's own end can be reached.
      const end = page.locator(
        kind.includes("custom") ? "[data-footer]" : ".orr-dialog__actions",
      );
      await end.scrollIntoViewIfNeeded();
      await expect(end).toBeInViewport();
      await check();

      const region = page.locator(".orr-toasts");
      const at = () => region.evaluate((el) => el.scrollTop);
      const b = (await region.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.wheel(0, 120);
      await expect.poll(at).toBeGreaterThan(100);
      // It stays where it was put.
      await page.waitForTimeout(200);
      expect(await at()).toBeGreaterThan(100);
      await region.evaluate((el) => el.scrollTo(0, 0));
      await page.keyboard.press("F6");
      await expect(toast(page).first()).toBeFocused();
      for (let i = 0; i < 8; i++) await page.keyboard.press("Tab");
      const last = toast(page).nth(2).getByRole("button", { name: "Dismiss" });
      await expect(last).toBeFocused();
      expect(await at()).toBeGreaterThan(100);
      await expect(last).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(toast(page)).toHaveCount(2);
      await expect(page.locator(".orr-dialog")).toBeVisible();
    });

for (const kind of ["grow", "grow&center"])
  test(`a dialog that grows under a stack, ${kind}: its title stays clear, however it grew`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await open(page, kind);
    await openDialog(page);
    await page.evaluate(() => {
      window.toast.error("One", { description: "A line under it." });
      window.toast.error("Two", { description: "A line under it." });
    });
    await settled(page);
    const ways: [string, () => Promise<unknown>, () => Promise<unknown>][] = [
      [
        "details",
        () => page.getByText("More").click(),
        () => page.getByText("More").click(),
      ],
      ["a picture that loads", () => size("img", "600px"), () => size("img", "")],
      ["a textarea", () => size("textarea", "250px"), () => size("textarea", "")],
      [
        "rows",
        () => page.getByRole("button", { name: "Add rows" }).click(),
        async () => {},
      ],
    ];
    const size = (tag: string, height: string) =>
      page
        .locator(`.orr-dialog ${tag}`)
        .evaluate((el, h) => void ((el as HTMLElement).style.height = h), height);
    for (const [way, grow, back] of ways) {
      const before = await box(page, ".orr-dialog");
      await grow();
      await page.waitForTimeout(50);
      const r = await apart(page);
      expect(r.gap, way).toBeGreaterThanOrEqual(3);
      expect(r.title, way).toBeGreaterThan(0);
      expect((await box(page, ".orr-dialog")).height, way).toBeGreaterThan(
        before.height + 50,
      );
      await back();
    }
  });

test("a dialog the stack would not touch stays in the middle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "center");
  await openDialog(page);
  await page.waitForTimeout(300);
  const before = await box(page, ".orr-dialog");
  await page.evaluate(() => void window.toast.error("One"));
  await settled(page);
  expect(await box(page, ".orr-dialog")).toEqual(before);
});

test("an open keyboard over a dialog: the stack takes a third of what is left, and the title stays clear", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await open(page, "tall");
  await openDialog(page);
  await long(page);
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", { value: 420 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await settled(page);
  await expect
    .poll(async () => (await apart(page)).stack)
    .toBeLessThanOrEqual(149);
  const r = await apart(page);
  expect(r.gap).toBeGreaterThanOrEqual(3);
  expect(r.title).toBeGreaterThan(0);
});

test("over a dialog a flick goes up, and one that leaves goes up", async ({
  page,
}) => {
  await open(page);
  await openDialog(page);
  await page.evaluate(() => void window.toast.error("Not saved"));
  await settled(page);
  const { y } = await box(page, ".orr-toast");
  await page.addStyleTag({ content: ":root { --orr-dur: 600ms !important }" });
  await watch(page);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.locator(".orr-toast")).toHaveCount(0);
  const ys = (await watched(page)).map((f) => f.y);
  expect(Math.max(...ys)).toBeLessThanOrEqual(y + 0.5);
  expect(Math.min(...ys)).toBeLessThan(y - 20);
  await page.evaluate(() => void window.toast.error("Not saved"));
  await settled(page);
  await drag(page, 0, -60, 100);
  await page.mouse.up();
  await expect(page.locator(".orr-toast")).toHaveCount(0);
});

/** Whether the stack is inside its window and the newest toast's first line is in sight. */
const fit = (page: Page) =>
  page.locator(".orr-toasts").evaluate((el) => {
    const r = el.getBoundingClientRect();
    const title = el
      .querySelector(".orr-toast:not([data-ending-style]) .orr-toast__title")!
      .getBoundingClientRect();
    const bar = document.querySelector(".orr-tabbar")?.getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      limit: bar?.height ? bar.top : innerHeight,
      newest: title.top >= r.top && title.top + 20 <= r.bottom,
      scrolls: el.scrollHeight > el.clientHeight + 1,
      overflow: getComputedStyle(el).overflowY,
      touch: getComputedStyle(el.querySelector(".orr-toast")!).touchAction,
    };
  });

for (const [width, height] of [
  [320, 568],
  [1280, 500],
  [740, 260],
])
  for (const bar of ["", "nobar"])
    test(`${width}x${height}${bar ? ", no TabBar" : ""}: three long toasts stay on screen, and scroll to the last`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await open(page, bar);
      await page.evaluate(() => {
        for (const n of ["One", "Two", "Three"])
          window.toast.error(`${n}: the invoice for October could not be sent`, {
            description:
              "The card was declined by the bank, so nothing was charged. Check the number and the date, or use another card, then send it again.",
            action: { label: "Try again", onAction: () => {} },
          });
      });
      await expect(toast(page)).toHaveCount(3);
      await settled(page);
      const r = await fit(page);
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.bottom).toBeLessThan(r.limit);
      expect(r).toMatchObject({
        newest: true,
        scrolls: true,
        overflow: "auto",
        touch: "pan-y",
      });
      await page.mouse.move(width - 60, r.bottom - 40);
      await page.mouse.wheel(0, 2000);
      const last = toast(page).nth(2);
      await expect
        .poll(async () => {
          const b = (await last.boundingBox())!;
          return b.y + b.height <= r.bottom + 1;
        })
        .toBe(true);
      await last.getByRole("button", { name: "Dismiss" }).click();
      await expect(toast(page)).toHaveCount(2);
    });

test("swiped away, then shown again by the same id while it leaves: it is back in its place", async ({
  page,
}) => {
  await open(page);
  await page.addStyleTag({ content: ":root { --orr-dur: 600ms !important }" });
  await page.evaluate(() => void window.toast.error("Not saved", { id: "a" }));
  await settled(page);
  const before = await box(page, ".orr-toast");
  await drag(page, 120, 0, 100);
  await page.mouse.up();
  await page.evaluate(() => void window.toast.error("Still not saved", { id: "a" }));
  await expect(toast(page)).toHaveCount(1);
  await settled(page);
  const after = await box(page, ".orr-toast");
  expect(after.x).toBeCloseTo(before.x, 0);
  expect(after.y).toBeCloseTo(before.y, 0);
  expect(
    await page
      .locator(".orr-toast")
      .evaluate((el) => [
        el.hasAttribute("data-swipe-direction"),
        getComputedStyle(el).opacity,
      ]),
  ).toEqual([false, "1"]);
});

test("focus after the last one closes: not to the field F6 left before", async ({
  page,
}) => {
  await open(page);
  const reply = page.getByRole("textbox", { name: "Reply" });
  await reply.focus();
  await page.evaluate(() => void window.toast.error("One"));
  await page.keyboard.press("F6");
  await page.keyboard.press("F6");
  await expect(reply).toBeFocused();
  await reply.blur();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(toast(page)).toHaveCount(0);
  await settled(page);
  await expect(reply).not.toBeFocused();

  // Entered with nothing focused, Tab still leaves it.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.toast.error("Two");
  });
  await page.keyboard.press("F6");
  await expect(toast(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() =>
      document.activeElement?.closest(".orr-toasts") === null,
    ),
  ).toBe(true);
});

test("every button answers a press over 44px", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    for (const n of ["One", "Two"])
      window.toast.error(n, {
        action: { label: "Undo", onAction: () => {} },
      });
  });
  await settled(page);
  const misses = await page.locator(".orr-toast button").evaluateAll((els) =>
    els.flatMap((el) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return [
        [x - 21.5, y],
        [x + 21.5, y],
        [x, y - 21.5],
        [x, y + 21.5],
      ]
        .filter(([px, py]) => !el.contains(document.elementFromPoint(px, py)))
        .map((at) => `${el.textContent || el.getAttribute("aria-label")} ${at}`);
    }),
  );
  expect(misses).toEqual([]);
});

/** Every place the first toast is drawn from here until it is gone, one per frame: its box and how solid it is. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector(".orr-toast")!;
    const frames: { x: number; y: number; opacity: number }[] = [];
    Object.assign(window, { frames });
    const tick = () => {
      if (!el.isConnected) return;
      const { x, y } = el.getBoundingClientRect();
      frames.push({ x, y, opacity: Number(getComputedStyle(el).opacity) });
      requestAnimationFrame(tick);
    };
    tick();
  });
const watched = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { frames: { x: number; y: number; opacity: number }[] })
        .frames,
  );
/** Presses the toast's end edge, clear of its words, and drags it by [x, y] over `ms`. */
async function drag(page: Page, x: number, y: number, ms: number) {
  const b = await box(page, ".orr-toast");
  const [x0, y0] = [b.x + b.width / 2, b.y + 5];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  const steps = 6;
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    await page.mouse.move(x0 + (x * i) / steps, y0 + (y * i) / steps);
  }
}

test("it comes and goes by the bottom edge, only by transform and opacity", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => void window.toast.error("Not saved"));
  await expect(toast(page)).toHaveCount(1);
  await settled(page);
  const { y } = await box(page, ".orr-toast");
  await page.addStyleTag({ content: ":root { --orr-dur: 600ms !important }" });
  await watch(page);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.locator(".orr-toast")).toHaveCount(0);
  const out = (await watched(page)).map((f) => f.y);
  // Down, and never up on the way.
  expect(Math.min(...out)).toBeGreaterThanOrEqual(y - 0.5);
  expect(Math.max(...out)).toBeGreaterThan(y + 20);
  for (let i = 1; i < out.length; i++)
    expect(out[i]).toBeGreaterThanOrEqual(out[i - 1] - 0.5);
  await page.evaluate(() => void window.toast.error("Not saved"));
  await page.locator(".orr-toast").waitFor({ state: "attached" });
  const now = await page.evaluate(() => {
    const el = document.querySelector(".orr-toast")!;
    return {
      y: el.getBoundingClientRect().y,
      moving: el
        .getAnimations()
        .map((a) => (a as CSSTransition).transitionProperty)
        .sort(),
    };
  });
  expect(now.y).toBeGreaterThan(y);
  expect(now.moving).toEqual(["opacity", "translate"]);
});

test("a flick dismisses it, a slow short drag does not, and the wrong way resists", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => void window.toast.error("Not saved"));
  await settled(page);
  const { x } = await box(page, ".orr-toast");
  await drag(page, 24, 0, 1200);
  await page.mouse.up();
  await settled(page);
  await expect(toast(page)).toHaveCount(1);
  expect((await box(page, ".orr-toast")).x).toBeCloseTo(x, 0);

  await drag(page, -120, 0, 200);
  await page.waitForTimeout(50);
  const held = (await box(page, ".orr-toast")).x;
  expect(held).toBeLessThan(x);
  expect(held).toBeGreaterThan(x - 30);
  await page.mouse.up();
  await settled(page);
  await expect(toast(page)).toHaveCount(1);

  // Under UI SDK's 40px and its speed at the end, over 0.11px/ms in all. Timed in the page, so a slow machine cannot
  // turn it into a slow drag.
  await watch(page);
  await page.evaluate(async () => {
    const el = document.querySelector(".orr-toast")!;
    const b = el.getBoundingClientRect();
    const send = (type: string, dx: number) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 7,
          isPrimary: true,
          pointerType: "touch",
          buttons: 1,
          clientX: b.x + b.width / 2 + dx,
          clientY: b.y + 5,
        }),
      );
    send("pointerdown", 0);
    for (const dx of [12, 34, 35]) {
      await new Promise((go) => setTimeout(go, 25));
      send("pointermove", dx);
    }
    send("pointerup", 35);
  });
  await expect(page.locator(".orr-toast")).toHaveCount(0);
  const xs = (await watched(page)).map((f) => f.x);
  expect(Math.max(...xs)).toBeGreaterThan(x + 60);
});

test("dismissed by a key it is gone at once and the rest do not slide", async ({
  page,
}) => {
  await open(page);
  await page.addStyleTag({ content: ":root { --orr-dur: 600ms !important }" });
  await page.evaluate(() => {
    window.toast.error("One");
    window.toast.error("Two");
  });
  await settled(page);
  await page.keyboard.press("F6");
  const moving = await page.evaluate(
    () =>
      new Promise((done) => {
        const last = [...document.querySelectorAll(".orr-toast")].at(-1)!;
        last.querySelector<HTMLElement>("button")!.focus();
        last.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
        let moving = 0;
        let left = 8;
        const tick = () => {
          moving += [...document.querySelectorAll(".orr-toast")].flatMap((t) =>
            t.getAnimations(),
          ).length;
          if (left--) requestAnimationFrame(tick);
          else done(moving);
        };
        tick();
      }),
  );
  expect(moving).toBe(0);
  await expect(page.locator(".orr-toast")).toHaveCount(1);
});

test("the gap between two toasts keeps the hover", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.toast.error("One");
    window.toast.error("Two");
  });
  await settled(page);
  const b = await box(page, ".orr-toast");
  expect(
    await page.evaluate(
      ([x, y]) =>
        !!document.elementFromPoint(x, y)?.closest(".orr-toasts"),
      [b.x + b.width / 2, b.y + b.height + 4],
    ),
  ).toBe(true);
});

test("reduced motion: it fades where it stands", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.addStyleTag({ content: ":root { --orr-dur: 600ms !important }" });
  await page.evaluate(() => {
    void window.toast.promise(() => new Promise(() => {}), {
      loading: "Saving",
      success: "",
      error: "",
    });
  });
  await settled(page);
  expect(
    await page
      .locator(".orr-toast__spinner")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  const { y } = await box(page, ".orr-toast");
  await watch(page);
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.locator(".orr-toast")).toHaveCount(0);
  const frames = await watched(page);
  for (const f of frames) expect(f.y).toBeCloseTo(y, 0);
  expect(frames.some((f) => f.opacity > 0.05 && f.opacity < 0.95)).toBe(true);
});

const BRANDS = [
  "orrery",
  "launch",
  "solar",
  "ledger",
  "console",
  "riot",
  "skerrow",
  "germane",
  "cotterpin",
];
for (const brand of BRANDS)
  for (const theme of ["light", "dark"])
    test(`${brand} ${theme}: the words meet AA and the signs 3:1`, async ({
      page,
    }) => {
      await open(page, `brand=${brand}&theme=${theme}`);
      for (const tones of [
        ["neutral", "positive"],
        ["caution", "negative"],
      ] as const) {
        await page.evaluate((tones) => {
          for (const tone of tones)
            window.toast("Message archived", {
              tone,
              description: "From Mae Jemison.",
              action: { label: "Undo", onAction: () => {} },
            });
        }, tones);
        await settled(page);
        const signs = await page.locator(".orr-toast").evaluateAll((els) => {
          const ctx = document
            .createElement("canvas")
            .getContext("2d", { willReadFrequently: true })!;
          const lum = (color: string) => {
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map(
              (v) => {
                const c = v / 255;
                return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
              },
            );
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          return els.map((el) => {
            const [a, b] = [
              lum(getComputedStyle(el).backgroundColor),
              lum(
                getComputedStyle(el.querySelector(".orr-toast__sign")!).color,
              ),
            ].sort((x, y) => y - x);
            return (a + 0.05) / (b + 0.05);
          });
        });
        for (const ratio of signs) expect(ratio).toBeGreaterThanOrEqual(3);
        const { violations } = await new AxeBuilder({ page })
          .include(".orr-toasts")
          .withTags(TAGS)
          .analyze();
        expect(violations.map((v) => v.id)).toEqual([]);
        await page.evaluate(() => window.toast.dismiss());
        await expect(page.locator(".orr-toast")).toHaveCount(0);
      }
    });
