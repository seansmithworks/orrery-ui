import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { StageHandle, StageStats } from "../packages/scene/src/types";

/**
 * scene.html: the 3D frame round the orrery. CI has no graphics card, which the stage refuses to run
 * without, so these tests lift that rule. Drawing in software is slow: the window is small, the waits
 * are long, and most tests run with reduced motion, which draws one frame and stops.
 */
type Hooks = {
  __scene?: StageHandle | null;
  __showScene(shown: boolean): void;
  __contexts: WebGL2RenderingContext[];
  __shift: number;
};
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.use({
  viewport: { width: 720, height: 700 },
  contextOptions: { reducedMotion: "reduce" },
});

const SLOW = { timeout: 60_000 };
test.describe.configure({ timeout: 150_000 });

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

async function open(page: Page, query = "") {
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
  await open(page);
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
    if (/\/three|\/stage\.ts|\/orrery\.ts/.test(request.url()))
      heavy.push(request.url());
  });
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "#root { padding-top: 4000px }";
      document.head.append(style);
    });
  });
  await page.goto("/scene.html");
  await expect(slider(page)).toHaveCount(0);
  await expect(poster(page)).toHaveCSS("opacity", "1");
  await page.waitForTimeout(500);
  expect(heavy).toEqual([]);
  await scene(page).scrollIntoViewIfNeeded();
  await expect(scene(page)).toHaveAttribute("data-ready", "true", SLOW);
  expect(heavy.length).toBeGreaterThan(0);
});

test.describe("with motion allowed", () => {
  // Many frames, and a machine without a graphics card takes seconds for each: a small canvas and a long wait.
  test.use({
    contextOptions: { reducedMotion: "no-preference" },
    viewport: { width: 390, height: 700 },
  });
  test.describe.configure({ timeout: 300_000 });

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
  await page.mouse.move(box.x + 300, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, y + 50, { steps: 4 });
  await page.mouse.up();
  // With reduced motion the subject stays where it is let go.
  await text("40 degrees left, 20 degrees higher");
  await page.mouse.move(box.x + 100, y);
  await text("40 degrees left, 20 degrees higher");
  await expect.poll(() => frames(page), SLOW).toBeGreaterThan(drawn);
});

test("a second finger never moves it", async ({ page }) => {
  await open(page);
  await page.locator(".orr-scene__view").evaluate((view) => {
    const send = (type: string, pointerId: number, clientX: number) =>
      view.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          clientX,
          clientY: 100,
          pointerType: "touch",
          bubbles: true,
        }),
      );
    // Made-up fingers cannot be captured.
    view.setPointerCapture = () => {};
    send("pointerdown", 11, 300);
    send("pointermove", 11, 350);
    send("pointerdown", 12, 100);
    send("pointermove", 12, 60);
    send("pointerup", 12, 60);
    send("pointermove", 11, 375);
  });
  await expect(slider(page)).toHaveAttribute(
    "aria-valuetext",
    "30 degrees right",
    SLOW,
  );
});

test("a new brand and mode relight the same scene", async ({ page }) => {
  await open(page);
  const view = page.locator(".orr-scene__stage canvas");
  const canvas = await view.elementHandle();
  const looks = [await view.screenshot()];
  for (const [field, choice] of [
    ["Brand", "Riot"],
    ["Mode", "Dark"],
  ]) {
    const before = await frames(page);
    await page.getByLabel(field).click();
    await page.getByRole("option", { name: choice }).click();
    await expect.poll(() => frames(page), SLOW).toBeGreaterThan(before);
    await expect(page.getByRole("listbox")).toHaveCount(0);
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
  await page.goto("/scene.html");
  await told;
  await expect(poster(page)).toHaveCSS("opacity", "1");
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(slider(page)).toHaveCount(0);
  expect(await shift(page)).toBe(0);
  expect(errors).toEqual([]);
});

test("the poster stays when the scene file fails to load", async ({ page }) => {
  await page.route(/\/scene\/orrery\.ts/, (route) => route.abort());
  const told = page.waitForEvent("console", (m) =>
    m.text().includes("Showing the poster only"),
  );
  await page.goto("/scene.html");
  await told;
  await expect(poster(page)).toHaveCSS("opacity", "1");
  expect(await shift(page)).toBe(0);
});

test("a lost graphics context brings the poster back, then the scene", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const { __contexts } = window as unknown as Hooks;
    const live = __contexts.find((gl) => !gl.isContextLost())!;
    const lose = live.getExtension("WEBGL_lose_context")!;
    (window as { __lose?: WEBGL_lose_context }).__lose = lose;
    lose.loseContext();
  });
  await expect(scene(page)).not.toHaveAttribute("data-ready");
  await expect(poster(page)).toHaveCSS("opacity", "1");
  await page.evaluate(() =>
    (window as { __lose?: WEBGL_lose_context }).__lose!.restoreContext(),
  );
  await expect(scene(page)).toHaveAttribute("data-ready", "true", SLOW);
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await shift(page)).toBe(0);
});

test("twenty mounts and unmounts leave nothing on the graphics card", async ({
  page,
}) => {
  test.setTimeout(400_000);
  await open(page);
  const left = await page.evaluate(async () => {
    const hooks = window as unknown as Hooks;
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise((ok) => setTimeout(ok, 10));
    };
    const held: { geometries: number; textures: number }[] = [];
    for (let i = 0; i < 20; i++) {
      await until(() => !!hooks.__scene && hooks.__scene.stats().frames > 0);
      const stage = hooks.__scene!;
      hooks.__showScene(false);
      await until(() => !hooks.__scene);
      const { geometries, textures } = stage.stats();
      held.push({ geometries, textures });
      if (i < 19) hooks.__showScene(true);
    }
    return {
      held,
      made: hooks.__contexts.length,
      live: hooks.__contexts.filter((gl) => !gl.isContextLost()).length,
    };
  });
  expect(left.held).toEqual(Array(20).fill({ geometries: 0, textures: 0 }));
  expect(left.made).toBeGreaterThanOrEqual(20);
  expect(left.live).toBe(0);
  expect(errors).toEqual([]);
});

test("the orrery is within budget", async ({ page }) => {
  await open(page);
  const { calls, triangles, ratio } = (await stats(page))!;
  expect(calls).toBeLessThanOrEqual(100);
  expect(triangles).toBeLessThanOrEqual(100_000);
  expect(ratio).toBeLessThanOrEqual(2);
});

for (const mode of ["light", "dark"])
  test(`axe finds nothing in ${mode} mode`, async ({ page }) => {
    await open(page, `?mode=${mode}`);
    const { violations } = await new AxeBuilder({ page })
      .withTags(TAGS)
      .analyze();
    expect(
      violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))]),
    ).toEqual([]);
  });
