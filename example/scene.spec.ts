import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { StageHandle, StageStats } from "../packages/scene/src/types";

/**
 * scene.html: the 3D frame round the orrery. CI has no graphics card, which the stage refuses to run
 * without, so these tests lift that rule. Drawing in software is slow, so checks of the frame itself put
 * a few plain shapes in it (?subject=plain) in a small window, and most run with reduced motion, which
 * draws one frame and stops. Only what is about the orrery loads the orrery.
 *
 * ORRERY_SCENE_MOUNTS=20 runs the mount check at the length of the acceptance list. CI does three.
 */
const MOUNTS = Number(process.env.ORRERY_SCENE_MOUNTS ?? 3);

type Hooks = {
  __scene?: StageHandle | null;
  __showScene(shown: boolean): void;
  __contexts: WebGL2RenderingContext[];
  /** What the page is still listening to and watching. */
  __held(): Record<string, number>;
  __shift: number;
};
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.use({
  viewport: { width: 360, height: 640 },
  contextOptions: { reducedMotion: "reduce" },
});

const SLOW = { timeout: 60_000 };
test.describe.configure({ timeout: 90_000 });

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  // The other brands' web fonts. No test here depends on a face.
  await page.route(/fonts\.googleapis\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.addInitScript(() => {
    const hooks = window as unknown as Hooks;
    hooks.__shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
      })[])
        hooks.__shift += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
    hooks.__contexts = [];
    const ask = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      if (args[0] === "webgl2")
        args[1] = {
          ...(args[1] as object),
          failIfMajorPerformanceCaveat: false,
        };
      const context = (ask as (...a: unknown[]) => unknown).apply(this, args);
      if (args[0] === "webgl2" && context)
        hooks.__contexts.push(context as WebGL2RenderingContext);
      return context;
    } as typeof ask;
  });
});

/** Counts every listener and observer from the start, so what a scene leaves behind shows. */
const count = (page: Page) =>
  page.addInitScript(() => {
    const held = new Map<string, unknown>();
    const ids = new WeakMap<object, number>();
    let last = 0;
    const id = (of: object) => {
      if (!ids.has(of)) ids.set(of, ++last);
      return ids.get(of);
    };
    const { addEventListener: add, removeEventListener: remove } =
      EventTarget.prototype;
    const key = (target: object, type: string, does: object, how: unknown) =>
      [
        type,
        id(target),
        id(does),
        typeof how === "object"
          ? !!(how as { capture?: boolean })?.capture
          : !!how,
      ].join();
    EventTarget.prototype.addEventListener = function (type, does, how) {
      if (does && !(how as { once?: boolean })?.once)
        held.set(key(this ?? window, type, does, how), this ?? window);
      return add.call(this ?? window, type, does, how);
    };
    EventTarget.prototype.removeEventListener = function (type, does, how) {
      if (does) held.delete(key(this ?? window, type, does, how));
      return remove.call(this ?? window, type, does, how);
    };
    for (const name of [
      "ResizeObserver",
      "IntersectionObserver",
      "MutationObserver",
    ] as const) {
      const { observe, disconnect } = window[name].prototype;
      window[name].prototype.observe = function (
        this: object,
        ...args: unknown[]
      ) {
        held.set(`${name},${id(this)}`, null);
        return (observe as (...a: unknown[]) => void).apply(this, args);
      };
      window[name].prototype.disconnect = function (this: object) {
        held.delete(`${name},${id(this)}`);
        return disconnect.call(this as never);
      };
    }
    (window as unknown as Hooks).__held = () => {
      const totals: Record<string, number> = {};
      for (const [entry, target] of held) {
        // A listener on an element that is gone goes with it.
        if (target instanceof Element && !target.isConnected) continue;
        const kind = entry.split(",")[0];
        totals[kind] = (totals[kind] ?? 0) + 1;
      }
      return totals;
    };
  });

const scene = (page: Page) => page.locator(".orr-scene");
const slider = (page: Page) => page.getByRole("slider", { name: "Turn" });
const poster = (page: Page) => page.locator(".orr-scene__poster");
const stats = (page: Page) =>
  page.evaluate(
    () => (window as unknown as Hooks).__scene?.stats() ?? null,
  ) as Promise<StageStats | null>;
const frames = async (page: Page) => (await stats(page))!.frames;
const shift = (page: Page) =>
  page.evaluate(() => (window as unknown as Hooks).__shift);

async function open(page: Page, query = "?subject=plain") {
  await page.goto(`/scene.html${query}`);
  await expect(scene(page)).toHaveAttribute("data-ready", "true", SLOW);
}
/** The clock stops, and then no frame is drawn. */
async function expectStill(page: Page) {
  await expect.poll(async () => (await stats(page))!.running, SLOW).toBe(false);
  const before = await frames(page);
  await page.waitForTimeout(500);
  expect(await frames(page)).toBe(before);
}

test("scene page loads with no console errors, no layout shift and a named picture", async ({
  page,
}) => {
  await open(page, "");
  await expect(
    page.getByRole("heading", { level: 1, name: "Orrery" }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: /^An orrery:/ })).toBeVisible();
  await expect(poster(page)).toHaveCSS("opacity", "0");
  expect(await shift(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("three.js is asked for only when the scene comes near the screen", async ({
  page,
}) => {
  const heavy: string[] = [];
  page.on("request", (request) => {
    if (/\/three|\/stage\.ts|\/plain\.ts/.test(request.url()))
      heavy.push(request.url());
  });
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "#root { padding-top: 4000px }";
      document.head.append(style);
    });
  });
  await page.goto("/scene.html?subject=plain");
  await expect(slider(page)).toHaveCount(0);
  await expect(poster(page)).toHaveCSS("opacity", "1");
  await page.waitForTimeout(500);
  expect(heavy).toEqual([]);
  await scene(page).scrollIntoViewIfNeeded();
  await expect(scene(page)).toHaveAttribute("data-ready", "true", SLOW);
  expect(heavy.length).toBeGreaterThan(0);
});

test.describe("with motion allowed", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("it draws only while it plays, on screen, in a visible tab", async ({
    page,
  }) => {
    await open(page);
    const running = async () => {
      const from = await frames(page);
      await expect.poll(() => frames(page), SLOW).toBeGreaterThan(from + 1);
    };
    await running();

    await page.getByRole("button", { name: "Pause" }).click();
    await expectStill(page);
    await page.getByRole("button", { name: "Play" }).click();
    await running();

    const hide = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await hide(true);
    await expectStill(page);
    await hide(false);
    await running();

    await page.addStyleTag({ content: "#root { padding-bottom: 4000px }" });
    await page.evaluate(() => scrollTo(0, 3000));
    await expectStill(page);
    await page.evaluate(() => scrollTo(0, 0));
    await running();

    // Taken down as it plays, it stops there.
    const left = await page.evaluate(async () => {
      const { __scene, __showScene } = window as unknown as Hooks;
      __showScene(false);
      const { frames, running } = __scene!.stats();
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      return { running, drew: __scene!.stats().frames - frames };
    });
    expect(left).toEqual({ running: false, drew: 0 });
  });

  test("the camera travels for a pointer and is simply there for a key", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Pause" }).click();
    await expectStill(page);
    const drawnFor = async (act: () => Promise<void>) => {
      const before = await frames(page);
      await act();
      await expect.poll(() => frames(page), SLOW).toBeGreaterThan(before);
      await expectStill(page);
      return (await frames(page)) - before;
    };
    await slider(page).focus();
    expect(await drawnFor(() => page.keyboard.press("ArrowRight"))).toBe(1);
    const gears = page.getByRole("button", { name: "The gear train" });
    await gears.focus();
    expect(await drawnFor(() => page.keyboard.press("Enter"))).toBe(1);
    const whole = page.getByRole("button", { name: "The whole instrument" });
    expect(await drawnFor(() => whole.click())).toBeGreaterThan(3);
  });

  test("a mouse throws it; a scroll, a canceled touch and a second finger leave it alone", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Pause" }).click();
    await expectStill(page);
    /** Sends made-up pointers, 16 ms apart by their own clock however slow the machine is. Returns the turn it caused. */
    const point = async (
      moves: [
        type: string,
        pointer: string,
        id: number,
        x: number,
        y: number,
      ][],
    ) => {
      const turn = () =>
        slider(page).evaluate((input: HTMLInputElement) => input.valueAsNumber);
      const from = await turn();
      await page.locator(".orr-scene__view").evaluate((view, moves) => {
        view.setPointerCapture = () => {}; // made-up fingers cannot be captured
        const start = performance.now();
        moves.forEach(([type, pointerType, pointerId, x, y], i) => {
          const event = new PointerEvent(type, {
            pointerId,
            pointerType,
            clientX: 100 + x,
            clientY: 100 + y,
            bubbles: true,
          });
          Object.defineProperty(event, "timeStamp", { value: start + i * 16 });
          view.dispatchEvent(event);
        });
      }, moves);
      // The slider hears of it with the next frame.
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(ok)));
      await expectStill(page);
      return (await turn()) - from;
    };
    const swipe = (pointer: string, x: number, y: number, end: string) =>
      point([
        ["pointerdown", pointer, 9, 0, 0],
        ...Array.from(
          { length: 8 },
          (_, i) =>
            ["pointermove", pointer, 9, x * (i + 1), y * (i + 1)] as [
              string,
              string,
              number,
              number,
              number,
            ],
        ),
        [end, pointer, 9, x * 8, y * 8],
      ]);
    // 8 steps of 10 px at 0.4 degrees each is 32, and the throw carries it on.
    expect(await swipe("mouse", 10, 0, "pointerup")).toBeGreaterThan(40);
    // The same by touch gives up its first step to decide, and a cancel ends it there.
    expect(await swipe("touch", 10, 0, "pointercancel")).toBe(28);
    // Mostly up or down is the page's, and less than the slop is a tap.
    expect(await swipe("touch", 4, 10, "pointercancel")).toBe(0);
    expect(await swipe("touch", 4, 10, "pointerup")).toBe(0);
    expect(await swipe("touch", 0.5, 0, "pointerup")).toBe(0);
    // The second finger's moves count for nothing: 65 px of the first is 26 degrees.
    expect(
      await point([
        ["pointerdown", "touch", 11, 0, 0],
        ["pointermove", "touch", 11, 10, 0],
        ["pointermove", "touch", 11, 60, 0],
        ["pointerdown", "touch", 12, -90, 0],
        ["pointermove", "touch", 12, -150, 0],
        ["pointerup", "touch", 12, -150, 0],
        ["pointermove", "touch", 11, 75, 0],
        ["pointercancel", "touch", 11, 75, 0],
      ]),
    ).toBe(26);
  });

  test("turning reduced motion on ends a move and the movement at once", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "The gear train" }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
    const before = await frames(page);
    await expectStill(page);
    expect((await frames(page)) - before).toBeLessThanOrEqual(2);
  });
});

test("reduced motion shows a still, offers Play, and changes pose at once", async ({
  page,
}) => {
  await open(page);
  await expectStill(page);
  const before = await frames(page);
  await page.getByRole("button", { name: "The gear train" }).click();
  await expect.poll(() => frames(page), SLOW).toBeGreaterThan(before);
  await expectStill(page);
  // One frame. A spring would take dozens.
  expect((await frames(page)) - before).toBe(1);

  const from = await frames(page);
  await page.getByRole("button", { name: "Play" }).click();
  await expect.poll(() => frames(page), SLOW).toBeGreaterThan(from + 2);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("the keyboard turns and tilts it, and a drag does both", async ({
  page,
}) => {
  await open(page);
  const text = (value: string) =>
    expect(slider(page)).toHaveAttribute("aria-valuetext", value);
  await text("Front");
  await expect(slider(page)).toHaveAccessibleDescription(
    "The up and down arrow keys tilt it.",
  );
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await text("30 degrees right");
  await page.keyboard.press("ArrowUp");
  await text("30 degrees right, 15 degrees higher");
  await page.keyboard.press("Home");
  await text("Front");

  const drawn = await frames(page);
  const box = (await page.locator(".orr-scene__view").boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 250, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, y + 50, { steps: 4 });
  await page.mouse.up();
  // With reduced motion the subject stays where it is let go.
  await text("40 degrees left, 20 degrees higher");
  await page.mouse.move(box.x + 100, y);
  await text("40 degrees left, 20 degrees higher");
  await expect.poll(() => frames(page), SLOW).toBeGreaterThan(drawn);
});

test("a new brand and mode relight the same scene", async ({ page }) => {
  await open(page);
  const view = page.locator(".orr-scene__stage canvas");
  const canvas = await view.elementHandle();
  const looks = [await view.screenshot()];
  for (const [field, choice] of [
    ["Brand", "Riot"],
    ["Mode", "Dark"],
  ] as const) {
    await choose(page, field, choice);
    looks.push(await view.screenshot());
  }
  expect(looks[0].equals(looks[1])).toBe(false);
  expect(looks[1].equals(looks[2])).toBe(false);
  // The same canvas throughout: nothing was reloaded.
  expect(await view.evaluate((now, then) => now === then, canvas)).toBe(true);
});

test("the poster stays when WebGL is refused", async ({ page }) => {
  await page.addInitScript(() => {
    const ask = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: unknown[]
    ) {
      return args[0] === "webgl2"
        ? null
        : (ask as (...a: unknown[]) => unknown).apply(this, args);
    } as typeof ask;
  });
  const told = page.waitForEvent("console", (m) =>
    m.text().includes("Showing the poster only"),
  );
  await page.goto("/scene.html?subject=plain");
  await told;
  await expect(poster(page)).toHaveCSS("opacity", "1");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(slider(page)).toHaveCount(0);
  expect(await shift(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("the poster stays when the scene file fails to load", async ({ page }) => {
  await page.route(/\/scene\/plain\.ts/, (route) => route.abort());
  const told = page.waitForEvent("console", (m) =>
    m.text().includes("Showing the poster only"),
  );
  await page.goto("/scene.html?subject=plain");
  await told;
  await expect(poster(page)).toHaveCSS("opacity", "1");
  expect(await shift(page)).toBe(0);
});

test("a lost graphics context brings the poster back, then the scene", async ({
  page,
}) => {
  const complaints: string[] = [];
  page.on("console", (m) => {
    if (/INVALID_/.test(m.text())) complaints.push(m.text());
  });
  const chip = page.getByRole("button", { name: "The gear train" });
  await open(page);
  await page.evaluate(() => {
    const { __contexts } = window as unknown as Hooks;
    const live = __contexts.find((gl) => !gl.isContextLost())!;
    const lose = live.getExtension("WEBGL_lose_context")!;
    (window as { __lose?: WEBGL_lose_context }).__lose = lose;
    lose.loseContext();
  });
  await expect(scene(page)).not.toHaveAttribute("data-ready");
  // The page hears of it: with no camera to move, the view names stop being buttons.
  await expect(chip).toHaveCount(0);
  // At once: there is no frame left to fade from.
  expect(
    await poster(page).evaluate((still) => [
      getComputedStyle(still).opacity,
      still.getAnimations().length,
    ]),
  ).toEqual(["1", 0]);
  // Away and back, and a hidden tab and back, do not start a clock with nothing to draw on.
  const drawn = await frames(page);
  await page.addStyleTag({ content: "#root { padding-bottom: 4000px }" });
  await page.evaluate(() => scrollTo(0, 3000));
  await page.waitForTimeout(200);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await page.waitForTimeout(200);
  expect(await stats(page)).toMatchObject({ frames: drawn, running: false });
  await page.evaluate(() =>
    (window as { __lose?: WEBGL_lose_context }).__lose!.restoreContext(),
  );
  await expect(scene(page)).toHaveAttribute("data-ready", "true", SLOW);
  await expect(chip).toBeVisible();
  // Nothing of the dead context's was handed to the new one.
  expect(complaints).toEqual([]);
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await shift(page)).toBe(0);
});

test(`${MOUNTS} mounts and unmounts leave nothing behind`, async ({ page }) => {
  test.setTimeout(60_000 + MOUNTS * 20_000);
  await count(page);
  await open(page);
  const left = await page.evaluate(async (mounts) => {
    const hooks = window as unknown as Hooks;
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise((ok) => setTimeout(ok, 10));
    };
    const stages: StageHandle[] = [];
    const holds = (stage: StageHandle) => {
      const { geometries, textures, running } = stage.stats();
      return { geometries, textures, running };
    };
    // The view names below the scene are buttons only while it runs, and drop what they watch some time after it goes.
    // The first count is taken once they are plain again and ten drawn frames in a row agree. Every later one has ten
    // seconds to come back to it, and is what it is if it does not.
    const named = () =>
      [...document.querySelectorAll("button")].some(
        (button) => button.textContent === "The gear train",
      );
    const list = () => JSON.stringify(Object.entries(hooks.__held()).sort());
    let first = "";
    const settle = async () => {
      const from = performance.now();
      let last = "";
      let same = 0;
      while (performance.now() - from < 10_000) {
        const now = list();
        same = !named() && now === last ? same + 1 : 0;
        last = now;
        if (first ? now === first : same === 10) break;
        await new Promise(requestAnimationFrame);
      }
      first ||= last;
      return hooks.__held();
    };
    const held: unknown[] = [];
    const listening: Record<string, number>[] = [];
    for (let i = 0; i < mounts; i++) {
      await until(() => !!hooks.__scene && hooks.__scene.stats().frames > 0);
      const stage = hooks.__scene!;
      stages.push(stage);
      hooks.__showScene(false);
      held.push(holds(stage));
      listening.push(await settle());
      if (i < mounts - 1) hooks.__showScene(true);
    }
    // Two frames on, for anything that was still on its way when a scene went.
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    return {
      held,
      later: stages.map(holds),
      still: hooks.__held(),
      listening,
      made: hooks.__contexts.length,
      live: hooks.__contexts.filter((gl) => !gl.isContextLost()).length,
    };
  }, MOUNTS);
  const nothing = Array(MOUNTS).fill({
    geometries: 0,
    textures: 0,
    running: false,
  });
  expect(left.held).toEqual(nothing);
  expect(left.later).toEqual(nothing);
  expect(left.made).toBeGreaterThanOrEqual(MOUNTS);
  expect(left.live).toBe(0);
  // No listener or observer more after any of them than after the first.
  expect([...left.listening, left.still]).toEqual(
    Array(MOUNTS + 1).fill(left.listening[0]),
  );
  expect(errors).toEqual([]);
});

test("a scene file that throws is heard, and leaves nothing behind", async ({
  page,
}) => {
  await count(page);
  const said: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("[orrery scene]")) said.push(m.text());
  });
  await page.goto("/scene.html?subject=broken");
  const listening: Record<string, number>[] = [];
  for (let i = 1; i <= 3; i++) {
    await expect.poll(() => said.length, SLOW).toBe(i);
    expect(said[i - 1]).toContain("A planet is missing.");
    await expect(poster(page)).toHaveCSS("opacity", "1");
    await expect(page.locator("canvas")).toHaveCount(0);
    listening.push(
      await page.evaluate(() => {
        const hooks = window as unknown as Hooks;
        hooks.__showScene(false);
        return hooks.__held();
      }),
    );
    if (i < 3)
      await page.evaluate(() => (window as unknown as Hooks).__showScene(true));
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { __contexts } = window as unknown as Hooks;
        return [
          __contexts.length >= 3,
          __contexts.filter((gl) => !gl.isContextLost()).length,
        ];
      }),
    )
    .toEqual([true, 0]);
  expect(listening[2]).toEqual(listening[0]);
});

test("unmounting while it loads starts nothing", async ({ page }) => {
  await count(page);
  const said: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("[orrery scene]")) said.push(m.text());
  });
  let release = () => {};
  const held = new Promise<void>((ok) => (release = ok));
  let asked = () => {};
  const loading = new Promise<void>((ok) => (asked = ok));
  await page.route(/\/scene\/plain\.ts/, async (route) => {
    asked();
    await held;
    await route.continue();
  });
  await page.goto("/scene.html?subject=plain");
  await loading;
  const arrived = page.waitForResponse(/\/scene\/plain\.ts/);
  await page.evaluate(() => {
    (window as unknown as Hooks).__showScene(false);
  });
  await expect(scene(page)).toHaveCount(0);
  const before = await page.evaluate(() =>
    (window as unknown as Hooks).__held(),
  );
  release();
  await arrived;
  await page.waitForTimeout(500);
  expect(
    await page.evaluate(() => {
      const hooks = window as unknown as Hooks;
      return [hooks.__contexts.length, hooks.__scene ?? null, hooks.__held()];
    }),
  ).toEqual([0, null, before]);
  expect(said).toEqual([]);
  expect(errors).toEqual([]);
});

test("a scene that only answers to the camera has no Pause button", async ({
  page,
}) => {
  await open(page, "?subject=still");
  await expect(slider(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^(Play|Pause)$/ }),
  ).toHaveCount(0);
});

test("a new look that costs too much is called out", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Over budget")) warnings.push(m.text());
  });
  await open(page, "?subject=heavy");
  expect(warnings).toEqual([]);
  await choose(page, "Brand", "Riot");
  // Riot's line draws each part again.
  await expect.poll(() => warnings.length).toBe(1);
  expect(warnings[0]).toMatch(/triangles \(limit 100000 triangles\)/);
});

test("the slider shows in forced colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page);
  const track = page.locator(".orr-scene__track");
  // The mark at the front would show where a blank thumb covers it.
  await page.addStyleTag({
    content: ".orr-scene__track::before { display: none }",
  });
  const looks: Buffer[] = [];
  const line = ".orr-scene__track input::-webkit-slider-runnable-track";
  const thumb = ".orr-scene__track input::-webkit-slider-thumb";
  for (const css of [
    `${thumb} { opacity: 0 } ${line} { border-width: 0 }`,
    `${line} { border-width: 0 }`,
    `${thumb} { opacity: 0 }`,
  ]) {
    const style = await page.addStyleTag({ content: css });
    looks.push(await track.screenshot());
    await style.evaluate((tag) => (tag as HTMLElement).remove());
  }
  const [nothing, onlyThumb, onlyTrack] = looks;
  expect(onlyThumb.equals(nothing)).toBe(false);
  expect(onlyTrack.equals(nothing)).toBe(false);
});

/** The page's own switches. Resolves when the scene has drawn the new look. */
async function choose(page: Page, field: "Brand" | "Mode", choice: string) {
  const before = await frames(page);
  await page.getByLabel(field).click();
  await page.getByRole("option", { name: choice }).click();
  await expect.poll(() => frames(page), SLOW).toBeGreaterThan(before);
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

test("the orrery is within budget in every look", async ({ page }) => {
  await open(page, "");
  const within = async () => {
    const { calls, triangles, ratio } = (await stats(page))!;
    expect(calls).toBeLessThanOrEqual(100);
    expect(triangles).toBeLessThanOrEqual(100_000);
    expect(ratio).toBeLessThanOrEqual(2);
    return triangles;
  };
  const plain = await within();
  await choose(page, "Brand", "Riot");
  // The outline is in the count.
  expect(await within()).toBeGreaterThan(plain);
  await choose(page, "Mode", "Dark");
  await within();
  await choose(page, "Brand", "Ledger");
  await within();
});

test("axe finds nothing in light or dark", async ({ page }) => {
  await open(page);
  const found = async () =>
    (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map(
      (v) => [v.id, v.nodes.map((n) => n.target.join(" "))],
    );
  expect(await found()).toEqual([]);
  await choose(page, "Mode", "Dark");
  expect(await found()).toEqual([]);
});
