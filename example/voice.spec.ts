import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { FOCUS_SENTINEL, TAGS } from "./kit/kit-test";

/**
 * voice.spec.ts: the voice page (voice.html), a scripted conversation. The session's rules are unit tests
 * (kit/voice/*.test.ts, *.test.tsx); this file proves what only a browser can: a microphone really refused or left
 * waiting, real keys, pointers and focus, the level's frames, hit areas, reduced motion and axe.
 */

// The browser refuses the microphone for real, with no prompt to click. One test below opens its own that allows it.
test.use({
  launchOptions: {
    args: [
      // As in playwright.config.ts, which these replace.
      "--disable-smooth-scrolling",
      "--use-fake-ui-for-media-stream=deny",
      "--use-fake-device-for-media-stream",
    ],
  },
});

async function open(page: Page, query = "") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/voice.html${query}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Voice" }),
  ).toBeVisible();
  return errors;
}

const bar = (page: Page) => page.getByRole("group", { name: "Voice" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const inState = (page: Page, status: string) =>
  expect(bar(page)).toHaveAttribute("data-status", status, { timeout: 10_000 });

test("voice page loads with no console errors", async ({ page }) => {
  expect(await open(page)).toEqual([]);
});

test("a refused microphone says so, and typing is one press away", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("textbox", { name: "Message" }).fill("Two seats");
  await page.getByRole("checkbox", { name: "Use my microphone" }).check();
  await button(page, "Talk").click();
  await inState(page, "error");
  await expect(bar(page)).toContainText("The microphone is blocked.");
  await expect(bar(page)).toContainText("browser's site settings");
  await expect(button(page, "Try again")).toBeFocused();
  await button(page, "Try again").click();
  await inState(page, "error");
  await button(page, "Type instead").click();
  const box = page.getByRole("textbox", { name: "Message" });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("Two seats");
});

test("an allowed microphone moves the level, is silent between presses and is let go on End", async ({
  playwright,
  baseURL,
}) => {
  const browser = await playwright.chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });
  try {
    const page = await browser.newPage({ baseURL });
    await page.addInitScript(() => {
      const real = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (options) => {
        const stream = await real(options);
        Object.assign(window, { track: stream.getTracks()[0] });
        return stream;
      };
    });
    const track = () =>
      page.evaluate(() => {
        const t = (window as unknown as { track?: MediaStreamTrack }).track;
        return t ? [t.readyState, t.enabled] : null;
      });
    await open(page);
    await page.getByRole("checkbox", { name: "Use my microphone" }).check();
    expect(await track()).toBeNull();
    await button(page, "Talk").click();
    await inState(page, "idle");
    expect(await track()).toEqual(["live", false]);
    await button(page, "Talk").focus();
    await page.keyboard.down("Space");
    await inState(page, "listening");
    expect(await track()).toEqual(["live", true]);
    // The fake device beeps once a second.
    expect((await watchBars(page, 2500)).shapes.length).toBeGreaterThan(5);
    await page.keyboard.up("Space");
    expect(await track()).toEqual(["live", false]);
    await button(page, "End").click();
    expect((await track())?.[0]).toBe("ended");
  } finally {
    await browser.close();
  }
});

test("an ignored prompt can be canceled, and a late yes is let go", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      new Promise((resolve) => {
        Object.assign(window, {
          allow: () =>
            resolve({
              getTracks: () => [
                { stop: () => Object.assign(window, { stopped: true }) },
              ],
            } as unknown as MediaStream),
        });
      });
  });
  await open(page);
  await page.getByRole("checkbox", { name: "Use my microphone" }).check();
  await button(page, "Talk").click();
  await inState(page, "asking");
  await expect(bar(page)).toContainText("Allow the microphone in your browser");
  await button(page, "Cancel").click();
  await expect(bar(page)).toHaveCount(0);
  await expect(button(page, "Talk")).toBeFocused();
  await page.evaluate(() => (window as unknown as { allow(): void }).allow());
  await page.waitForFunction(
    () => (window as unknown as { stopped?: boolean }).stopped,
  );
  await expect(bar(page)).toHaveCount(0);
});

test("keyboard only: start, hold, tap, discard, Stop, Mute, End", async ({
  page,
}) => {
  await open(page, "?speak=on");
  await button(page, "Talk").focus();
  await page.keyboard.press("Enter");
  await inState(page, "idle");
  await expect(button(page, "Talk")).toBeFocused();

  // Hold, then drop it.
  await page.keyboard.down("Space");
  await inState(page, "listening");
  await expect(bar(page)).toContainText("Hearing you");
  await page.keyboard.press("Escape");
  await inState(page, "idle");
  await page.keyboard.up("Space");
  await expect(page.locator('[data-role="user"]')).toHaveCount(0);

  // Hold and send.
  await page.keyboard.down("Space");
  await page.waitForTimeout(700);
  await page.keyboard.up("Space");
  await inState(page, "speaking");
  await expect(page.locator('[data-role="assistant"]').last()).toHaveAttribute(
    "aria-live",
    "off",
  );
  await page.keyboard.press("Tab");
  await expect(button(page, "Stop")).toBeFocused();
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await inState(page, "interrupted");
  await expect(button(page, "Talk")).toBeFocused();
  await expect(page.locator(".orr-voice-text__unheard")).not.toBeEmpty();
  await expect(page.locator(".orr-voice-text__note")).toHaveText("Interrupted");

  // Tap, then tap again to send.
  await page.keyboard.press("Enter");
  await inState(page, "listening");
  await page.waitForTimeout(700);
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-role="user"]')).toHaveCount(2);

  // Hands-free from the keyboard, then Mute and End.
  await page.getByRole("switch", { name: "Hands-free" }).focus();
  await page.keyboard.press("Space");
  await button(page, "Mute").focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "Mute")).toHaveAttribute("aria-pressed", "true");
  await button(page, "End").focus();
  await page.keyboard.press("Enter");
  await expect(bar(page)).toHaveCount(0);
  await expect(button(page, "Talk")).toBeFocused();
});

test("pointer: a hold sends when let go, a tap stays open", async ({ page }) => {
  await open(page);
  await button(page, "Talk").click();
  await inState(page, "idle");
  await button(page, "Talk").hover();
  await page.mouse.down();
  await page.waitForTimeout(700);
  await inState(page, "listening");
  await page.mouse.up();
  await inState(page, "thinking");
  await expect(bar(page)).toContainText("Replying");
  await inState(page, "idle");
  await button(page, "Talk").click();
  await page.waitForTimeout(400);
  await inState(page, "listening");
  await page.keyboard.press("Escape");
  await inState(page, "idle");
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
});

test("Stop leaves speaking within one frame", async ({ page }) => {
  await open(page, "?mode=hands-free&speak=on");
  await button(page, "Talk").click();
  await inState(page, "speaking");
  const after = await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          [...document.querySelectorAll("button")]
            .find((b) => b.textContent === "Stop")!
            .click();
          requestAnimationFrame(() =>
            resolve(
              document.querySelector<HTMLElement>(".orr-voice-bar")!.dataset
                .status,
            ),
          );
        });
      }),
  );
  expect(after).toBe("interrupted");
});

test("losing the connection says so, and its return opens nothing", async ({
  page,
  context,
}) => {
  await open(page, "?mode=hands-free");
  await button(page, "Talk").click();
  await inState(page, "listening");
  await context.setOffline(true);
  await inState(page, "offline");
  await expect(bar(page)).toContainText("You're offline");
  await expect(button(page, "Type instead")).toBeFocused();
  await context.setOffline(false);
  await inState(page, "idle");
  await expect(bar(page)).toContainText("Press the microphone to start.");
});

/** Reads the bars once a frame. */
const watchBars = (page: Page, ms: number) =>
  page.evaluate(
    (duration) =>
      new Promise<{ steps: string[]; opacities: string[]; shapes: string[] }>(
        (resolve) => {
          const el = document.querySelectorAll(".orr-voice-level__bar")[2];
          const shapes = new Set<string>();
          const steps: string[] = [];
          const opacities = new Set<string>();
          const until = performance.now() + duration;
          const read = (now: number) => {
            const cs = getComputedStyle(el);
            shapes.add(cs.transform);
            opacities.add(cs.opacity);
            const step = el.parentElement!.dataset.step ?? "";
            if (steps.at(-1) !== step) steps.push(step);
            if (now < until) requestAnimationFrame(read);
            else
              resolve({
                shapes: [...shapes],
                opacities: [...opacities],
                steps,
              });
          };
          requestAnimationFrame(read);
        },
      ),
    ms,
  );

test("the level moves while the reply is spoken", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "?mode=hands-free&speak=on");
  await button(page, "Talk").click();
  await inState(page, "speaking");
  expect((await watchBars(page, 1000)).shapes.length).toBeGreaterThan(5);
});

test("reduced motion: the bars hold still for ten seconds and step at most twice a second", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "?mode=hands-free&speak=on");
  await button(page, "Talk").click();
  await inState(page, "listening");
  const live = page.locator(".orr-voice-level[data-live]");
  await expect(live).toBeVisible();
  const seen = await watchBars(page, 10_000);
  expect(seen.shapes).toHaveLength(1);
  // Two a second, and one for each change of state on the way.
  expect(seen.steps.length).toBeLessThanOrEqual(26);
  // It fades between the steps rather than jumping.
  expect(seen.opacities.length).toBeGreaterThan(3);
});

test("a pointer's press scales Talk at once and is heard at once; a key's does not animate", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  await button(page, "Talk").click();
  await inState(page, "idle");
  const talk = button(page, "Talk");
  const look = () =>
    talk.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        scale: new DOMMatrix(cs.transform).a,
        moves: cs.transitionDuration !== "0s",
        pressed: el.getAttribute("aria-pressed"),
      };
    });
  await talk.hover();
  // What the press did by the first frame after it.
  await talk.evaluate((el) =>
    el.addEventListener("pointerdown", () =>
      requestAnimationFrame(() =>
        Object.assign(window, { heardBy: el.getAttribute("aria-pressed") }),
      ),
    ),
  );
  await page.mouse.down();
  await expect.poll(async () => (await look()).scale).toBeCloseTo(0.97, 3);
  expect(await look()).toMatchObject({ moves: true, pressed: "true" });
  expect(
    await page.evaluate(() => (window as unknown as { heardBy: string }).heardBy),
  ).toBe("true");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await inState(page, "idle");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(talk).toBeFocused();
  await page.keyboard.down("Space");
  expect(await look()).toEqual({ scale: 1, moves: false, pressed: "true" });
  await page.keyboard.press("Escape");
  await page.keyboard.up("Space");
});

test("every control in every state is a 44px target, at phone width with nothing cut", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "?view=states");
  const found = await page.evaluate(() => {
    const small: string[] = [];
    for (const el of document.querySelectorAll(".orr-voice-bar button")) {
      const r = el.getBoundingClientRect();
      const after = getComputedStyle(el, "::after");
      const reach = (side: string) =>
        Math.max(0, -parseFloat(after.getPropertyValue(side)) || 0);
      const width = r.width + reach("left") + reach("right");
      const height = r.height + reach("top") + reach("bottom");
      if (width < 43.5 || height < 43.5)
        small.push(`${el.textContent || el.getAttribute("aria-label")} ${width}x${height}`);
    }
    return {
      small,
      wider: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(found).toEqual({ small: [], wider: 0 });
});

for (const [brand, theme] of [
  ["orrery", "light"],
  ["orrery", "dark"],
  ["riot", "light"],
  ["ledger", "light"],
  ["launch", "dark"],
])
  test(`${brand} ${theme}: axe, the chat and all nine states`, async ({
    page,
  }) => {
    for (const view of ["", "&view=states", "&show=interrupted"]) {
      const errors = await open(page, `?brand=${brand}&theme=${theme}${view}`);
      // A button's fill fades as the brand arrives: a color caught halfway is no one's contrast.
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document
                .getAnimations()
                .filter((a) => a.effect?.getTiming().iterations !== Infinity)
                .length,
          ),
        )
        .toBe(0);
      const { violations } = await new AxeBuilder({ page })
        .exclude(FOCUS_SENTINEL)
        .withTags(TAGS)
        .analyze();
      expect(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))]),
      ).toEqual([]);
      expect(errors).toEqual([]);
    }
  });
