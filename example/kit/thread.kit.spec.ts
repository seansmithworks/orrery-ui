import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS, focusRing } from "./kit-test";
import { doubleText, setBrand } from "./page-brand";

/**
 * thread.kit.spec.ts: how a Thread scrolls, on example/fixtures/kit-thread.html, where the test streams the reply itself
 * (window.chat). chat.kit.spec.ts has the thread's name, its log and what it does on the chat fixture.
 *
 *  - As it always was, with no `follow`: at the end it stays at the end, also when its own box shrinks.
 *  - follow="question": the question moves near the top and the answer fills in below it; scrolling away lets go; the
 *    arrow goes back to the end, and shows only while the end is out of view.
 */

async function open(page: Page, query = "") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto(`/fixtures/kit-thread.html${query}`);
  await expect(page.locator(".orr-composer")).toBeVisible();
}
const QUESTION = "?follow=question";
const thread = (page: Page) => page.getByRole("log", { name: "Conversation" });
const arrow = (page: Page) => page.getByRole("button", { name: "Go to the end" });
const words = (n: number) =>
  Array.from({ length: n }, (_, i) => `Part ${i + 1}. The key is read by two services, and both have to be redeployed.`);
const say = (page: Page, n: number) => page.evaluate((w) => window.chat.say(w), words(n));

async function send(page: Page, text = "How do I rotate it?") {
  await page.getByRole("textbox").fill(text);
  await page.getByRole("textbox").press("Enter");
  await settled(page);
}
/** Waits until the log has stopped moving: two frames, then until its place holds for ten. */
const settled = (page: Page) =>
  thread(page).evaluate(
    (el) =>
      new Promise<void>((done) => {
        let last = -1;
        let still = 0;
        const look = () => {
          still = el.scrollTop === last ? still + 1 : 0;
          last = el.scrollTop;
          if (still > 10) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(() => requestAnimationFrame(look));
      }),
  );
/** Pixels, from the log's own edges. */
const where = (page: Page) =>
  thread(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const all = [...el.querySelectorAll<HTMLElement>(".orr-message")];
    const user = all.filter((m) => m.dataset.role === "user").at(-1)!;
    const reply = all.at(-1)!.getBoundingClientRect();
    return {
      scrollTop: el.scrollTop,
      question: user.getBoundingClientRect().top - box.top,
      answer: reply.top - box.top,
      /** How far the last words are under the log's bottom edge; negative when they are in view. */
      under: reply.bottom - box.bottom,
      height: box.height,
    };
  });

test.describe("as it always was", () => {
  test.beforeEach(({ page }) => open(page));

  test("at the end, it stays at the end when its own box shrinks", async ({ page }) => {
    for (const height of [500, 320, 620]) {
      await page.evaluate((h) => window.chat.height(h), height);
      await expect.poll(async () => (await where(page)).under, `${height}px`).toBeLessThanOrEqual(0);
    }
  });

  test("and when the composer grows under it", async ({ page }) => {
    await page.getByRole("textbox").fill("one\ntwo\nthree\nfour\nfive\nsix");
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
  });

  test("scrolled up, it stays where it is when its box shrinks", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await thread(page).evaluate((el) => (el.scrollTop = 40));
    await settled(page);
    await page.evaluate(() => window.chat.height(400));
    await settled(page);
    expect((await where(page)).scrollTop).toBe(40);
  });

  test("a sent message and its reply are followed to the end, and there is no arrow", async ({ page }) => {
    await send(page);
    await say(page, 40);
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
    await thread(page).evaluate((el) => (el.scrollTop = 0));
    await settled(page);
    await expect(arrow(page)).toHaveCount(0);
  });
});

test.describe('follow="question"', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await open(page, QUESTION);
  });

  test("opens at the latest message, with no arrow", async ({ page }) => {
    expect((await where(page)).under).toBeLessThanOrEqual(0);
    await expect(arrow(page)).toBeHidden();
  });

  test("the question moves near the top, and a long answer fills in below it without moving a word", async ({ page }) => {
    await send(page);
    const sent = await where(page);
    expect(sent.question).toBeGreaterThanOrEqual(0);
    expect(sent.question).toBeLessThanOrEqual(40);
    // While it fits, the end is in view.
    await say(page, 2);
    await settled(page);
    await expect(arrow(page)).toBeHidden();
    // One word at a time, the way it arrives: the question never moves.
    for (let i = 0; i < 12; i++) {
      await say(page, 2);
      const now = await where(page);
      expect(Math.abs(now.question - sent.question)).toBeLessThanOrEqual(1);
      expect(Math.abs(now.answer - sent.answer)).toBeLessThanOrEqual(1);
    }
    await settled(page);
    const long = await where(page);
    expect(Math.abs(long.question - sent.question)).toBeLessThanOrEqual(1);
    expect(long.under).toBeGreaterThan(100);
    await expect(arrow(page)).toBeVisible();
  });

  test("a first question, with nothing before it, sits at the top too", async ({ page }) => {
    await page.evaluate(() => window.chat.clear());
    await send(page);
    await say(page, 30);
    await settled(page);
    const m = await where(page);
    expect(m.question).toBeGreaterThanOrEqual(0);
    expect(m.question).toBeLessThanOrEqual(40);
  });

  test("a question taller than the log leaves room to see the answer start", async ({ page }) => {
    await send(page, Array.from({ length: 30 }, (_, i) => `Line ${i}`).join("\n"));
    await say(page, 20);
    await settled(page);
    const m = await where(page);
    expect(m.answer).toBeLessThan(m.height * 0.75);
    expect(m.answer).toBeGreaterThan(0);
  });

  test("a second question moves up in its turn, and the room under the first goes", async ({ page }) => {
    await send(page);
    await say(page, 1);
    await page.evaluate(() => window.chat.end("done"));
    await send(page, "And the other one?");
    const m = await where(page);
    expect(m.question).toBeLessThanOrEqual(40);
    const gap = await thread(page).evaluate((el) => {
      const at = [...el.querySelectorAll(".orr-message")].slice(-2).map((n) => n.getBoundingClientRect());
      return at[1].top - at[0].bottom;
    });
    expect(gap).toBeLessThanOrEqual(24);
  });

  test("scrolling away lets go: the words go on arriving and nothing moves", async ({ page }) => {
    await send(page);
    await say(page, 6);
    await thread(page).hover();
    await page.mouse.wheel(0, -200);
    await settled(page);
    const before = await where(page);
    await say(page, 30);
    await settled(page);
    expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
    await expect(arrow(page)).toBeVisible();
  });

  test("the arrow goes to the end, follows from there, and goes away", async ({ page }) => {
    await send(page);
    await say(page, 30);
    await arrow(page).click();
    await settled(page);
    expect((await where(page)).under).toBeLessThanOrEqual(0);
    await expect(arrow(page)).toBeHidden();
    await say(page, 10);
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
    await expect(arrow(page)).toBeHidden();
  });

  test("the arrow from the keyboard: a whole ring, 44px each way, and focus goes on to the log", async ({ page }) => {
    await send(page);
    await say(page, 30);
    await settled(page);
    await page.getByRole("textbox").focus();
    await page.keyboard.press("Shift+Tab");
    await expect(arrow(page)).toBeFocused();
    const ring = await focusRing(page, "");
    expect(ring.style).toBe("solid");
    expect(ring.width).toBe(ring.ringWidth);
    expect(ring.color).toBe(ring.accent);
    expect(ring.clippedBy).toEqual([]);
    const reach = await arrow(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      const span = (dx: number, dy: number) => {
        let n = 0;
        while (n < 60 && el.contains(document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5)))) n += 0.5;
        return n;
      };
      return { wide: span(-1, 0) + span(1, 0), tall: span(0, -1) + span(0, 1) };
    });
    expect(reach.wide).toBeGreaterThanOrEqual(43);
    expect(reach.tall).toBeGreaterThanOrEqual(43);
    await page.keyboard.press("Enter");
    await expect(thread(page)).toBeFocused();
    await settled(page);
    expect((await where(page)).under).toBeLessThanOrEqual(0);
  });

  test("hidden, the arrow is not a tab stop", async ({ page }) => {
    await page.getByRole("textbox").focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Retry" }).last()).toBeFocused();
  });

  test("a phone keyboard: the end stays in view for whoever is there, the start for whoever reads it", async ({ page }) => {
    await send(page);
    await say(page, 6);
    await settled(page);
    expect((await where(page)).under).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.chat.height(400));
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.chat.height(null));

    await send(page, "And then?");
    await say(page, 40);
    await settled(page);
    const before = await where(page);
    await page.evaluate(() => window.chat.height(400));
    await settled(page);
    expect(Math.abs((await where(page)).question - before.question)).toBeLessThanOrEqual(1);
  });

  test("Retry: the log takes the focus and the question stays at the top", async ({ page }) => {
    await send(page);
    await say(page, 30);
    await page.evaluate(() => window.chat.end("done"));
    await page.getByRole("button", { name: "Retry" }).last().press("Enter");
    await expect(thread(page)).toBeFocused();
    await settled(page);
    await say(page, 30);
    await settled(page);
    expect((await where(page)).question).toBeLessThanOrEqual(40);
    expect((await where(page)).question).toBeGreaterThanOrEqual(0);
  });

  test("adds nothing to scroll past the last message", async ({ page }) => {
    const spare = () =>
      thread(page).evaluate((el) => el.scrollHeight - el.querySelector<HTMLElement>(".orr-thread__list")!.offsetHeight);
    expect(Math.abs(await spare())).toBeLessThanOrEqual(1);
  });

  test("at 320 wide and 200% text nothing scrolls sideways and the arrow still shows", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await doubleText(page);
    await send(page);
    await say(page, 20);
    await settled(page);
    await expect(arrow(page)).toBeVisible();
    expect(await thread(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});

for (const motion of ["no-preference", "reduce"] as const)
  test(`the thread scrolls at once, and the arrow ${motion === "reduce" ? "only fades" : "fades and grows"} (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await page.setViewportSize({ width: 390, height: 700 });
    await open(page, QUESTION);
    const places = await thread(page).evaluate(async (el) => {
      const seen = new Set<number>([el.scrollTop]);
      document.querySelector("form")!.addEventListener("submit", () => {
        const look = () => {
          seen.add(el.scrollTop);
          requestAnimationFrame(look);
        };
        look();
      });
      (window as unknown as { seen: Set<number> }).seen = seen;
      return seen.size;
    });
    expect(places).toBe(1);
    await page.getByRole("textbox").fill("How do I rotate it?");
    await page.getByRole("button", { name: "Send" }).click();
    await settled(page);
    // Where it was, and where it went.
    expect(await page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size)).toBe(2);
    const moves = await page.locator(".orr-thread__end").evaluate((el) => {
      const cs = getComputedStyle(el);
      return { what: cs.transitionProperty, hidden: cs.scale };
    });
    expect(moves.what).toContain("opacity");
    expect(moves.what.includes("scale")).toBe(motion !== "reduce");
    expect(moves.hidden === "none").toBe(motion === "reduce");
  });

for (const [brand, theme, ground] of [
  ["orrery", "light", ""],
  ["orrery", "dark", ""],
  ["riot", "light", ""],
  ["launch", "dark", ""],
  ["cotterpin", "light", ""],
  ["orrery", "light", "&ground=accent"],
  ["riot", "dark", "&ground=accent"],
  ["cotterpin", "light", "&ground=accent"],
] as const)
  test(`${brand} ${theme}${ground && " on its accent"}: the arrow is solid over the words, reads, and passes axe`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await open(page, QUESTION + ground);
    await setBrand(page, brand, theme);
    await send(page);
    await say(page, 30);
    await settled(page);
    await page.waitForTimeout(200);
    const look = await arrow(page).evaluate((el) => {
      const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const rgba = (color: string) => {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
        return [...pen.getImageData(0, 0, 1, 1).data];
      };
      const light = (c: number[]) => {
        const [r, g, b] = c.map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const cs = getComputedStyle(el);
      const [fill, ink] = [rgba(cs.backgroundColor), rgba(cs.color)];
      const [a, b] = [light(fill), light(ink)].sort((m, n) => n - m);
      return { solid: fill[3] === 255, contrast: (a + 0.05) / (b + 0.05) };
    });
    expect(look.solid).toBe(true);
    expect(look.contrast).toBeGreaterThanOrEqual(3);
    const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });

test("forced colors: the arrow keeps an edge", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, QUESTION);
  await send(page);
  await say(page, 60);
  await expect(arrow(page)).toBeVisible();
  const edge = await arrow(page).evaluate((el) => {
    const cs = getComputedStyle(el);
    return { style: cs.borderTopStyle, differs: cs.borderTopColor !== cs.backgroundColor, width: parseFloat(cs.borderTopWidth) };
  });
  expect(edge).toEqual({ style: "solid", differs: true, width: 1 });
});
