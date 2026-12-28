import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * chat-screen.kit.spec.ts: the finished chat screen (jobs/chat/Chat.tsx) in an app's page, on
 * example/fixtures/chat-screen.html, where the test says what each reply does (window.reply).
 *
 *  - Every state, on a phone and a desktop, light and dark, in brand orrery and brand riot: what it shows, axe, and that
 *    the page itself never scrolls either way.
 *  - The box: under a header, in a parent with no height, in a 360px panel. The empty screen's words sit just above it.
 *  - A phone keyboard: a shorter window, and Safari's, which only shrinks and pushes up the visible area.
 *  - The arrow to the end is never over the words, and nothing moves when it comes or goes.
 *  - New chat: in the header once there is a conversation, with and without a title.
 *  - Focus after send, stop and retry; keyboard only; reduced motion.
 * What it says to a screen reader is in jobs/chat/Chat.test.tsx. How a Thread scrolls is in thread.kit.spec.ts.
 */

const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1200, height: 800 } };

const LONG = [
  "October is a good month for anything that likes to **root before winter**.",
  "## In the ground\n\n- Garlic, 5 cm deep\n- Broad beans, in a sheltered bed\n- Tulips, once it is cold",
  ...Array.from(
    { length: 9 },
    (_, i) =>
      `Week ${i + 1}. Water in the morning, check the leaves for spots, and move the pots a little closer to the wall as the nights get colder.`,
  ),
].join("\n\n");
const WIDE = [
  "Here is the plan:",
  "| Bed | Plant | Sow | Water | Harvest | Sun needed | Good neighbor |\n| --- | --- | --- | --- | --- | --- | --- |\n| North | Garlic | October | Once a week | July | Six hours or more | Strawberries |\n| South | Broad beans | November | When dry | June | Half a day | Potatoes |",
  "```ts\nconst schedule = beds.filter((bed) => bed.dry).map((bed) => ({ bed: bed.name, liters: bed.area * 5, at: \"07:00\" }));\n```",
].join("\n\n");

async function open(page: Page, query = "") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: "text/css", body: "" }));
  await page.goto(`/fixtures/chat-screen.html?reply=script${query}`);
  await expect(box(page)).toBeVisible();
}
const box = (page: Page) => page.getByRole("textbox", { name: "Message" });
const log = (page: Page) => page.getByRole("log", { name: "Conversation" });
const arrow = (page: Page) => page.getByRole("button", { name: "Go to the end" });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const say = (page: Page, text: string) => page.evaluate((t) => window.reply.say(t), text);
const end = (page: Page) => page.evaluate(() => window.reply.end());
const fail = (page: Page) => page.evaluate(() => window.reply.fail());
const status = (page: Page) => page.locator(".orr-chat__status");
/** Two frames, then until the log's place and height hold for ten. */
const settled = (page: Page) =>
  log(page).evaluate(
    (el) =>
      new Promise<void>((done) => {
        let last = "";
        let still = 0;
        const look = () => {
          const now = `${el.scrollTop} ${el.clientHeight} ${el.scrollHeight}`;
          still = now === last ? still + 1 : 0;
          last = now;
          if (still > 10) done();
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(() => requestAnimationFrame(look));
      }),
  );
async function ask(page: Page, text = "What can I plant in October?") {
  await box(page).fill(text);
  await box(page).press("Enter");
  await expect(status(page)).toHaveText("Writing a reply");
}
const answer = async (page: Page, text: string) => {
  await say(page, text);
  await end(page);
  await expect(status(page)).toHaveText("");
  await settled(page);
};
/** Pixels down the window. */
const where = (page: Page) =>
  page.evaluate(() => {
    const at = (selector: string) => [...document.querySelectorAll(selector)].at(-1)?.getBoundingClientRect();
    const log = document.querySelector(".orr-thread")!.getBoundingClientRect();
    return {
      question: at('.orr-message[data-role="user"]')!.top - log.top,
      /** How far the last words are under the log's bottom edge. */
      under: at(".orr-message")!.bottom - log.bottom,
      log: log.height,
      box: at(".orr-composer")!,
    };
  });
/** How far the page, not the chat, can scroll. */
const pageScroll = (page: Page) =>
  page.evaluate(() => {
    const el = document.documentElement;
    return [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight];
  });
async function sound(page: Page) {
  await settled(page);
  expect(await pageScroll(page)).toEqual([0, 0]);
  expect(await log(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target.join(" "))])).toEqual([]);
}

for (const [size, viewport] of Object.entries(SIZES))
  for (const brand of ["orrery", "riot"])
    for (const theme of ["light", "dark"])
      test.describe(`${size}, ${brand} ${theme}`, () => {
        test.use({ viewport });
        test.beforeEach(({ page }) => open(page, `&brand=${brand}&theme=${theme}`));

        test("empty, waiting, streaming, stopped, retried", async ({ page }) => {
          await expect(page.getByRole("heading", { name: "Ask about your garden" })).toBeVisible();
          await sound(page);
          await press(page, "What can I plant in October?");
          // The title has moved to the header; the empty screen's words are gone.
          await expect(page.locator(".orr-chat__words")).toHaveCount(0);
          await expect(page.locator('[data-status="streaming"]')).toContainText("Writing a reply");
          await sound(page);

          await say(page, "Garlic, broad beans and");
          await expect(page.locator('[data-status="streaming"]')).toContainText("Garlic, broad beans and");
          await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
          await box(page).fill("And in November?");
          await sound(page);

          await press(page, "Stop");
          await expect(page.locator('[data-status="stopped"]')).toContainText("Garlic, broad beans and");
          await expect(page.locator(".orr-message__note")).toHaveText("Stopped.");
          await expect(status(page)).toHaveText("Stopped.");
          await expect(box(page)).toHaveValue("And in November?");
          await sound(page);

          await press(page, "Retry");
          await expect(status(page)).toHaveText("Writing a reply");
          await answer(page, "Garlic.");
          await expect(page.locator(".orr-message")).toHaveCount(2);
          await expect(page.getByRole("button", { name: "Copy" })).toHaveCount(1);
          await sound(page);
        });

        test("failed, with no words and with some", async ({ page }) => {
          await ask(page);
          await fail(page);
          await expect(page.locator('[data-status="failed"]')).toContainText("The reply didn't arrive.");
          await expect(status(page)).toHaveText("The reply didn't arrive.");
          await sound(page);
          await press(page, "Try again");
          await say(page, "Garlic, broad");
          await expect(page.locator('[data-status="streaming"]')).toContainText("Garlic, broad");
          await fail(page);
          await expect(page.locator('[data-status="failed"]')).toContainText("Garlic, broad");
          await expect(status(page)).toHaveText("The reply was cut off.");
          await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
          await sound(page);
          // It keeps its words once the conversation has gone on.
          await ask(page, "And in November?");
          await answer(page, "Tulips.");
          await expect(page.locator('[data-status="failed"]')).toContainText("The reply was cut off.");
        });

        test("a long answer from its start, scrolled up with the arrow, a second question", async ({ page }) => {
          await ask(page);
          await say(page, LONG);
          await expect(arrow(page)).toBeVisible();
          await settled(page);
          const long = await where(page);
          expect(long.question).toBeGreaterThanOrEqual(0);
          expect(long.question).toBeLessThanOrEqual(40);
          expect(long.under).toBeGreaterThan(50);
          await sound(page);
          await end(page);
          await arrow(page).click();
          await settled(page);
          expect((await where(page)).under).toBeLessThanOrEqual(0);
          await expect(arrow(page)).toBeHidden();

          await ask(page, "And in November?");
          await say(page, "Tulips and bare-root roses.");
          await settled(page);
          const next = await where(page);
          expect(next.question).toBeGreaterThanOrEqual(0);
          expect(next.question).toBeLessThanOrEqual(40);
          await log(page).hover();
          // Past the short answer and the whole window under it.
          await page.mouse.wheel(0, -900);
          await expect(arrow(page)).toBeVisible();
          await sound(page);
        });

        test("a wide table and wide code scroll by themselves", async ({ page }) => {
          await ask(page);
          await answer(page, WIDE);
          if (size === "phone")
            for (const block of ["table", "pre"])
              expect(await page.locator(block).evaluate((el) => el.scrollWidth > el.clientWidth), block).toBe(true);
          await sound(page);
        });
      });

/** What of the end is covered: points along the last line of the words, and of the Copy and Retry buttons, that hit anything else. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const reply = [...document.querySelectorAll(".orr-message")].at(-1)!;
    const line = document.createRange();
    line.selectNodeContents(reply.querySelector(".orr-message__body")!.lastElementChild!);
    const lines = [...line.getClientRects()];
    const places: [string, DOMRect, Element][] = [["last line", lines.at(-1)!, reply]];
    for (const button of reply.querySelectorAll(".orr-message__actions button"))
      places.push([button.getAttribute("aria-label")!, button.getBoundingClientRect(), button]);
    const log = document.querySelector(".orr-thread")!.getBoundingClientRect();
    return {
      looked: places.map(([name]) => name),
      hit: places
        .filter(([, r, el]) =>
          [0.02, 0.25, 0.5, 0.75, 0.98].some(
            (at) => r.bottom > log.bottom + 1 || !el.contains(document.elementFromPoint(r.left + r.width * at, r.top + r.height / 2)),
          ),
        )
        .map(([name]) => name),
    };
  });
for (const [size, viewport] of Object.entries(SIZES))
  for (const brand of ["orrery", "riot"])
    test(`${size}, ${brand}: at the end the arrow covers neither the last line nor Copy and Retry`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, `&brand=${brand}`);
      const clear = async (how: string) => {
        await expect(arrow(page), how).toBeHidden();
        await settled(page);
        expect(await covered(page), how).toEqual({ looked: ["last line", "Copy", "Retry"], hit: [] });
      };
      await ask(page);
      await say(page, LONG);
      await arrow(page).click();
      await expect(arrow(page)).toBeHidden();
      // The buttons arrive under someone who is at the end.
      await end(page);
      await clear("the reply ends");
      await log(page).hover();
      await page.mouse.wheel(0, -400);
      await expect(arrow(page)).toBeVisible();
      await page.mouse.wheel(0, 4000);
      await clear("scrolled back to the end");
      await page.mouse.wheel(0, -400);
      await arrow(page).click();
      await clear("the arrow pressed");
    });

/** Lines of words in view that share any ground with the arrow or what it takes a press on. */
const under = (page: Page) =>
  page.evaluate(() => {
    const log = document.querySelector(".orr-thread")!;
    const view = log.getBoundingClientRect();
    const button = document.querySelector<HTMLElement>('[aria-label="Go to the end"]')!.getBoundingClientRect();
    const over = (a: { left: number; right: number; top: number; bottom: number }, b: typeof a) =>
      a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    const hits: string[] = [];
    let inView = 0;
    const texts = document.createTreeWalker(document.querySelector(".orr-chat")!, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        // What the log has scrolled out of its box is not seen.
        const seen = log.contains(node)
          ? { left: r.left, right: r.right, top: Math.max(r.top, view.top), bottom: Math.min(r.bottom, view.bottom) }
          : r;
        if (seen.bottom - seen.top < 1 || r.width < 2) continue;
        inView++;
        if (over(seen, button)) hits.push(node.textContent!.slice(0, 40));
      }
    }
    return { hits, inView };
  });
/** Where the log and the box are: the arrow coming and going must not move them. */
const frame = (page: Page) =>
  page.evaluate(() =>
    [".orr-thread", ".orr-composer"].map((s) => {
      const { top, bottom } = document.querySelector(s)!.getBoundingClientRect();
      return [top, bottom];
    }),
  );
for (const [name, viewport, query] of [
  ["1200", SIZES.desktop, ""],
  ["390", SIZES.phone, ""],
  ["a 360px panel", SIZES.desktop, "&layout=panel"],
] as const)
  for (const brand of ["orrery", "riot"])
    test(`${name}, ${brand}: the arrow is over no words, and nothing moves when it comes or goes`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, `&brand=${brand}${query}`);
      await ask(page);
      await answer(page, LONG);
      await log(page).hover();
      await page.mouse.wheel(0, -4000);
      await expect(arrow(page)).toBeVisible();
      await settled(page);
      // A dozen places down the answer, every one with lines running to the log's bottom edge.
      for (let at = 0; at < 12; at++) {
        const now = await under(page);
        expect(now.inView).toBeGreaterThan(5);
        expect(now.hits, `scrolled ${at}`).toEqual([]);
        await log(page).evaluate((el) => (el.scrollTop += 17));
        await settled(page);
      }
      const shown = await frame(page);
      const target = await arrow(page).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const reach = (44 - height) / 2;
        return [-reach + 1, height + reach - 1].map((dy) => el.contains(document.elementFromPoint(x + width / 2, y + dy)));
      });
      expect(target, "a 44px touch area").toEqual([true, true]);
      await arrow(page).click();
      await expect(arrow(page)).toBeHidden();
      await settled(page);
      expect(await frame(page)).toEqual(shown);
      await sound(page);
    });

test.describe("scrolling from the arrow's row", () => {
  const top = (page: Page) => log(page).evaluate((el) => el.scrollTop);
  const open2 = async (page: Page) => {
    await open(page);
    await ask(page);
    await answer(page, LONG);
    await log(page).evaluate((el) => (el.scrollTop = 300));
    await expect(arrow(page)).toBeVisible();
    await settled(page);
  };
  test("page and arrow keys on the arrow button scroll the conversation", async ({ page }) => {
    await open2(page);
    await arrow(page).focus();
    for (const [key, way] of [
      ["ArrowDown", 1],
      ["ArrowUp", -1],
      ["PageDown", 1],
      ["PageUp", -1],
    ] as const) {
      const was = await top(page);
      await page.keyboard.press(key);
      await expect.poll(async () => Math.sign((await top(page)) - was), key).toBe(way);
      await settled(page);
    }
    await page.keyboard.press("Home");
    await expect.poll(() => top(page)).toBe(0);
  });
  test("the wheel over the row scrolls the conversation, with the arrow shown or not", async ({ page }) => {
    await open2(page);
    const row = (await page.locator(".orr-chat__end").boundingBox())!;
    await page.mouse.move(row.x + 40, row.y + row.height / 2);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => top(page)).toBe(200);
    await page.mouse.wheel(0, 4000);
    await expect(arrow(page)).toBeHidden();
    await settled(page);
    const end = await top(page);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => top(page)).toBe(end - 100);
  });
});

test.describe("New chat", () => {
  const fresh = (page: Page) => page.getByRole("button", { name: "New chat" });

  for (const [name, viewport, query] of [
    ["1200", SIZES.desktop, ""],
    ["390", SIZES.phone, ""],
    ["a 360px panel", SIZES.desktop, "&layout=panel"],
  ] as const)
    test(`${name}: in the header once there is a conversation, over nothing`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, query);
      await expect(fresh(page)).toHaveCount(0);
      await ask(page);
      await answer(page, LONG);
      const boxes = await page.evaluate(() => {
        const of = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "New chat")!.getBoundingClientRect();
        const [chat, title, log] = [of(".orr-chat"), of(".orr-chat__head h2"), of(".orr-thread")];
        return {
          inside: button.left >= chat.left && button.right <= chat.right && button.top - 6 >= chat.top,
          overLog: button.bottom + 6 > log.top + 0.5,
          overTitle: title.right > button.left,
        };
      });
      expect(boxes).toEqual({ inside: true, overLog: false, overTitle: false });
      await sound(page);
      await fresh(page).click();
      await expect(page.locator(".orr-message")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Ask about your garden" })).toBeVisible();
      await expect(box(page)).toBeFocused();
      await expect(fresh(page)).toHaveCount(0);
      await expect(arrow(page)).toBeHidden();
      // The next one starts like the first.
      await ask(page, "And in November?");
      await answer(page, "Tulips.");
      await expect(page.locator(".orr-message")).toHaveCount(2);
    });

  test("stops a running reply, from the keyboard", async ({ page }) => {
    await open(page);
    await ask(page);
    await say(page, "Garlic and");
    await expect(page.locator('[data-status="streaming"]')).toContainText("Garlic and");
    await fresh(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".orr-message")).toHaveCount(0);
    await expect(status(page)).toHaveText("");
    await expect(box(page)).toBeFocused();
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
  });
});

/** Left and right edges, rounded to half a pixel, of what should share the column's two lines. */
const columns = (page: Page) =>
  page.evaluate(() => {
    const edge = (selector: string, side: "left" | "right") => {
      const el = document.querySelector(selector);
      return el ? Math.round(el.getBoundingClientRect()[side] * 2) / 2 : undefined;
    };
    const room = (selector: string) => {
      const el = document.querySelector<HTMLElement>(selector);
      return el ? el.offsetWidth - el.clientWidth : 0;
    };
    return {
      title: edge(".orr-chat h2", "left"),
      message: edge('.orr-message[data-role="assistant"]', "left"),
      box: edge(".orr-composer__box", "left"),
      button: edge(".orr-chat__bar > button", "right"),
      question: edge('.orr-message[data-role="user"]', "right"),
      boxEnd: edge(".orr-composer__box", "right")!,
      scrollbar: Math.max(room(".orr-thread"), room(".orr-chat__start")),
    };
  });
/** A scroll bar that takes room, as a mouse brings on Windows and on a Mac. */
const thickBars = (page: Page) =>
  page.addStyleTag({ content: ".orr-thread::-webkit-scrollbar, .orr-chat__start::-webkit-scrollbar { width: 15px }" });
for (const [name, viewport, query] of [
  ["1200", SIZES.desktop, ""],
  ["390", SIZES.phone, ""],
  ["a 360px panel", SIZES.desktop, "&layout=panel"],
] as const)
  for (const bars of ["no scroll bar room", "a scroll bar that takes room"])
    for (const brand of ["orrery", "riot"]) {
      const room = bars.startsWith("a ") ? 15 : 0;
      /** Headless Chromium hides every scroll bar, so a test of one needs a browser that doesn't. */
      const inBrowser = async (
        { playwright, baseURL, page: hidden }: { playwright: typeof import("@playwright/test"); baseURL?: string; page: Page },
        height: number,
        run: (page: Page) => Promise<void>,
      ) => {
        if (!room) {
          await hidden.setViewportSize({ width: viewport.width, height });
          return run(hidden);
        }
        const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
        await run(await browser.newPage({ baseURL, viewport: { width: viewport.width, height } }));
        await browser.close();
      };
      const lined = async (page: Page, parts: ("title" | "message" | "box")[], ends: ("button" | "question")[]) => {
        await expect.poll(async () => {
          const at = await columns(page);
          return {
            left: parts.map((part) => at[part]! - at.box!),
            right: ends.map((part) => at[part]! - at.boxEnd),
          };
        }).toEqual({ left: parts.map(() => 0), right: ends.map(() => 0) });
        expect((await columns(page)).scrollbar).toBe(room);
      };
      test(`${name}, ${brand}, ${bars}: the title, the messages and the box share their two edges`, async ({ playwright, baseURL, page: own, browserName }) => {
        test.skip(room > 0 && browserName !== "chromium", "the scroll bar is made with Chromium's switches");
        await inBrowser({ playwright, baseURL, page: own }, viewport.height, async (page) => {
          await open(page, `&brand=${brand}${query}`);
          if (room) await thickBars(page);
          await ask(page);
          await answer(page, LONG);
          await lined(page, ["title", "message", "box"], ["button", "question"]);
        });
      });
      test(`${name}, ${brand}, ${bars}: the empty screen's title is on the box's edge`, async ({ playwright, baseURL, page: own, browserName }) => {
        test.skip(room > 0 && browserName !== "chromium", "the scroll bar is made with Chromium's switches");
        // Short enough that its words scroll, where there is a scroll bar to make room for.
        await inBrowser({ playwright, baseURL, page: own }, room ? 360 : viewport.height, async (page) => {
          await open(page, `&brand=${brand}${query}`);
          if (room) await thickBars(page);
          await lined(page, ["title", "box"], []);
        });
      });
    }

test.describe("the box", () => {
  for (const layout of ["page", "loose", "shell", "panel"])
    for (const [size, viewport] of Object.entries(SIZES)) {
      test(`${layout}, ${size}: the chat scrolls, never the page, and the box is at the bottom of the window`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await open(page, `&layout=${layout}`);
        const start = await where0(page);
        expect(await pageScroll(page)).toEqual([0, 0]);
        // The words of the empty screen are just above the box.
        expect(start.box.top - start.last).toBeLessThanOrEqual(48);
        expect(viewport.height - start.box.bottom).toBeLessThanOrEqual(48);
        await ask(page);
        await answer(page, LONG);
        expect((await where(page)).box.bottom).toBe(start.box.bottom);
        expect(await log(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
        await sound(page);
      });
    }

  /** The chat's height, its parent's, and how far the message box ends above the chat's end. */
  const fill = (page: Page) =>
    page.evaluate(() => {
      const chat = document.querySelector(".orr-chat")!;
      const own = chat.getBoundingClientRect();
      return {
        chat: own.height,
        parent: chat.parentElement!.getBoundingClientRect().height,
        under: own.bottom - document.querySelector(".orr-composer")!.getBoundingClientRect().bottom,
      };
    });
  for (const [size, viewport] of Object.entries(SIZES))
    for (const [layout, tall] of [
      ["sheet", viewport.height],
      ["drawer", viewport.height],
      ["card", 600],
      ["grow", 600],
      ["dialog", 500],
      ["grid", undefined],
    ] as const)
      test(`${layout}, ${size}: the chat is as tall as its box, wherever the box was when the page opened`, async ({ page }) => {
        await page.setViewportSize(viewport);
        if (layout === "dialog") {
          await page.route(/fonts\./, (route) => route.fulfill({ contentType: "text/css", body: "" }));
          await page.goto("/fixtures/chat-screen.html?reply=script&layout=dialog");
          await page.locator("dialog").evaluate((el: HTMLDialogElement) => el.showModal());
        } else await open(page, `&layout=${layout}`);
        const head = await page.locator(".app-head").evaluate((el) => el.getBoundingClientRect().height);
        const full = async () => {
          await expect.poll(async () => (await fill(page)).parent).toBeCloseTo(tall ?? viewport.height - head, 1);
          const now = await fill(page);
          expect(now.chat).toBeCloseTo(now.parent, 1);
          expect(now.under).toBeLessThanOrEqual(48);
        };
        await full();
        if (layout === "card") {
          await page.evaluate(() => scrollTo(0, 1000));
          await full();
        }
        await ask(page);
        await answer(page, LONG);
        await full();
        expect(await log(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      });

  test("a page with the browser's own margins, and more in the app: the page doesn't scroll", async ({ page }) => {
    await page.setViewportSize(SIZES.phone);
    await open(page, "&layout=loose&margin=8");
    const fits = async () => {
      await expect.poll(() => pageScroll(page)).toEqual([0, 0]);
      // And it leaves no more empty than the margins do.
      const bottom = await page.locator(".orr-chat").evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom).toBeCloseTo(SIZES.phone.height - under, 0);
    };
    let under = 8 + 24;
    await fits();
    // Margins with nothing between them, the body's too, are one: the largest.
    await page.addStyleTag({ content: ".app > .app-chat { padding: 0 !important; margin-block-end: 20px } .orr-chat { margin-block-end: 12px }" });
    under = 20;
    await page.evaluate(() => dispatchEvent(new Event("resize")));
    await fits();
  });

  test("the panel is 360px wide, and its suggestions wrap inside it", async ({ page }) => {
    await page.setViewportSize(SIZES.desktop);
    await open(page, "&layout=panel");
    const wide = await page.getByRole("button", { name: /^Make a watering plan/ }).evaluate((el) => {
      const chat = el.closest(".orr-chat")!.getBoundingClientRect();
      const own = el.getBoundingClientRect();
      return { chat: chat.width, in: own.left >= chat.left && own.right <= chat.right, tall: own.height, over: el.scrollWidth - el.clientWidth };
    });
    expect(wide.chat).toBeLessThanOrEqual(360);
    expect(wide).toMatchObject({ in: true, over: 0 });
    expect(wide.tall).toBeGreaterThan(44);
    await ask(page);
    await answer(page, WIDE);
    await sound(page);
  });

  test("a header that grows after the page has opened takes from the chat, not from the page", async ({ page }) => {
    await page.setViewportSize(SIZES.phone);
    await open(page, "&layout=loose");
    await page.locator(".app-head").evaluate((el) => (el.style.paddingBottom = "120px"));
    await expect.poll(() => pageScroll(page)).toEqual([0, 0]);
  });

  test("a short window: the empty screen scrolls in itself, and the box stays", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 360 });
    await open(page);
    expect(await pageScroll(page)).toEqual([0, 0]);
    expect((await where0(page)).box.bottom).toBeLessThanOrEqual(360);
    await page.getByRole("heading", { name: "Ask about your garden" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("heading", { name: "Ask about your garden" })).toBeInViewport();
  });
});
/** The empty screen: the last suggestion's bottom, and the box. */
const where0 = (page: Page) =>
  page.evaluate(() => ({
    last: document.querySelector(".orr-chat__suggestions")!.lastElementChild!.getBoundingClientRect().bottom,
    box: document.querySelector(".orr-composer")!.getBoundingClientRect(),
  }));

test.describe("a phone keyboard", () => {
  test.use({ viewport: SIZES.phone, hasTouch: true });

  for (const layout of ["page", "loose"])
    test(`${layout}: the window shrinks, and the box and the last words stay in view`, async ({ page }) => {
      await open(page, `&layout=${layout}`);
      await ask1(page);
      await answer(page, "Garlic, broad beans, tulips.\n\n".repeat(6));
      expect((await where(page)).under).toBeLessThanOrEqual(0);
      await page.setViewportSize({ width: 390, height: 500 });
      await expect.poll(async () => (await where(page)).box.bottom).toBeLessThanOrEqual(500);
      await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
      expect(await pageScroll(page)).toEqual([0, 0]);
    });

  /** Safari leaves the window as it is: only the visible area gets shorter, and it may be pushed down the page. */
  for (const layout of ["page", "loose"])
    test(`${layout}: Safari's keyboard, which only covers the page`, async ({ page }) => {
      await page.addInitScript(() => {
        const view = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 });
        Object.defineProperty(window, "visualViewport", { value: view });
      });
      const see = (height: number, offsetTop: number, scale = 1) =>
        page.evaluate((to) => {
          Object.assign(window.visualViewport!, to);
          window.visualViewport!.dispatchEvent(new Event("resize"));
        }, { height, offsetTop, scale });
      const edges = () =>
        page.evaluate(() => {
          const of = (s: string) => document.querySelector(s)!.getBoundingClientRect();
          return { chat: of(".orr-thread").top, head: of(".app-head").bottom, box: of(".orr-composer").bottom };
        });
      await open(page, `&layout=${layout}`);
      await ask1(page);
      await answer(page, LONG);
      const title = page.locator(".orr-chat__head");
      const before = await edges();

      await box(page).focus();
      // Focus alone is no keyboard.
      await expect(title).toBeVisible();
      await see(508, 0);
      await settled(page);
      let now = await edges();
      expect(now.box).toBeLessThanOrEqual(508);
      expect(now.box).toBeGreaterThan(440);
      expect(now.chat).toBe(now.head);
      // The keyboard leaves little room: the title row gives its own to the conversation.
      await expect(title).toBeHidden();

      // Pushed up by 200: the whole chat stands in what is left to see.
      await see(508, 200);
      await settled(page);
      now = await edges();
      expect(now.box).toBeLessThanOrEqual(708);
      expect(now.box).toBeGreaterThan(640);
      expect(now.chat).toBe(200);
      expect((await where(page)).question).toBeLessThanOrEqual(40);

      await see(844, 0);
      await settled(page);
      expect(await edges()).toEqual(before);
      await expect(title).toBeVisible();

      // Zoomed in with two fingers is not a keyboard.
      await see(422, 100, 2);
      await settled(page);
      expect(await edges()).toEqual(before);
    });

  test("the title row stays while the keyboard is up, without flickering, and returns when it goes", async ({ page }) => {
    await page.addInitScript(() => {
      const view = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, "visualViewport", { value: view });
    });
    await open(page);
    await ask1(page);
    await answer(page, LONG);
    await box(page).focus();
    const see = (height: number) =>
      page.evaluate((h) => {
        Object.assign(window.visualViewport!, { height: h });
        window.visualViewport!.dispatchEvent(new Event("resize"));
      }, height);
    const sendAt = () => page.getByRole("button", { name: "Send" }).evaluate((el) => el.getBoundingClientRect().top);
    await see(508);
    await settled(page);
    const up = await sendAt();
    // A tap on the words keeps focus in the chat and moves nothing until the keyboard itself goes.
    await log(page).focus();
    await settled(page);
    expect(await sendAt()).toBe(up);
    await expect(page.locator(".orr-chat__head")).toBeHidden();
    await see(844);
    await expect(page.locator(".orr-chat__head")).toBeVisible();
  });

  test("a sheet: Safari's keyboard comes while it still slides up, and the box ends above it", async ({ page }) => {
    await page.addInitScript(() => {
      const view = Object.assign(new EventTarget(), { width: 390, height: 844, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, "visualViewport", { value: view });
    });
    await open(page, "&layout=sheet");
    await box(page).focus();
    await page.locator(".app-chat").evaluate((el) => {
      const slide = el.animate([{ transform: "translateY(100%)" }, { transform: "none" }], 400);
      Object.assign(window.visualViewport!, { height: 508 });
      window.visualViewport!.dispatchEvent(new Event("resize"));
      return slide.finished.then(() => {});
    });
    const bottom = () => page.locator(".orr-composer").evaluate((el) => el.getBoundingClientRect().bottom);
    await expect.poll(bottom).toBeLessThanOrEqual(508);
    expect(await bottom()).toBeGreaterThan(440);
    await page.evaluate(() => {
      Object.assign(window.visualViewport!, { height: 844 });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    await expect.poll(bottom).toBeGreaterThan(780);
  });

  test("Enter is a new line and the button sends", async ({ browser, baseURL, browserName }) => {
    test.skip(browserName === "firefox", "no mobile emulation");
    const context = await browser.newContext({ baseURL, viewport: SIZES.phone, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await open(page);
    // Desktop engines keep a fine pointer; a phone says so itself.
    test.skip(!(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)), "this engine emulates no touch screen");
    await page.getByRole("button", { name: "What can I plant in October?" }).tap();
    await expect(log(page)).toBeFocused();
    await answer(page, "Garlic.");
    await box(page).tap();
    await page.keyboard.type("And");
    await page.keyboard.press("Enter");
    await page.keyboard.type("in November?");
    await expect(box(page)).toHaveValue("And\nin November?");
    await page.getByRole("button", { name: "Send" }).tap();
    await expect(page.locator('.orr-message[data-role="user"]').last()).toContainText("in November?");
    await expect(box(page)).toHaveValue("");
    await context.close();
  });
});
/** Asks with the button, as a phone does. */
async function ask1(page: Page) {
  await box(page).fill("What can I plant in October?");
  await press(page, "Send");
  await expect(status(page)).toHaveText("Writing a reply");
}

test.describe("focus and the keyboard", () => {
  test("from the keyboard alone: a suggestion, stop, retry, a question", async ({ page, browserName }) => {
    // Safari's Tab key passes buttons by; with Option it stops at them.
    const tab = `${browserName === "webkit" ? "Alt+" : ""}Tab`;
    await open(page);
    const first = page.getByRole("button", { name: "What can I plant in October?" });
    // The first stop is the first suggestion: an empty log is none.
    await page.keyboard.press(tab);
    await expect(first).toBeFocused();
    const ring = await first.evaluate((el) => {
      const own = getComputedStyle(el);
      const reach = parseFloat(own.outlineWidth) + parseFloat(own.outlineOffset);
      const clip = el.closest(".orr-chat__start")!.getBoundingClientRect();
      return { style: own.outlineStyle, whole: el.getBoundingClientRect().left - reach >= clip.left };
    });
    expect(ring).toEqual({ style: "solid", whole: true });
    await page.keyboard.press("Enter");
    await expect(box(page)).toBeFocused();

    await say(page, "Garlic and");
    await expect(page.locator('[data-status="streaming"]')).toContainText("Garlic and");
    await page.keyboard.press(tab);
    await expect(page.getByRole("button", { name: "Stop" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(box(page)).toBeFocused();

    await page.keyboard.press(`${tab.replace("Tab", "Shift+Tab")}`);
    await expect(page.getByRole("button", { name: "Retry" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(log(page)).toBeFocused();
    await answer(page, "Garlic.");

    await box(page).focus();
    await page.keyboard.type("And in November?");
    await page.keyboard.press("Enter");
    await expect(box(page)).toBeFocused();
    await expect(box(page)).toHaveValue("");
    await expect(page.locator(".orr-message")).toHaveCount(4);
  });

  test("a click on Stop leaves the focus in the message box", async ({ page }) => {
    await open(page);
    await ask(page);
    await say(page, "Garlic and");
    await expect(page.locator('[data-status="streaming"]')).toContainText("Garlic and");
    await press(page, "Stop");
    await expect(status(page)).toHaveText("Stopped.");
    await expect(box(page)).toBeFocused();
  });

  test("a tap on Stop opens no keyboard", async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes("pointer: coarse") ? Object.assign(new EventTarget(), { matches: true, media: q }) as MediaQueryList : real(q));
    });
    await open(page);
    await ask1(page);
    await press(page, "Stop");
    await expect(status(page)).toHaveText("Stopped.");
    await expect(log(page)).toBeFocused();
  });

  test("no Retry and no Try again from a source that can't", async ({ page }) => {
    await open(page, "&retry=no");
    await ask(page);
    await say(page, "Garlic");
    await fail(page);
    await expect(page.locator('[data-status="failed"]')).toContainText("The reply stopped early. Send a message to continue.");
    await expect(page.getByRole("button", { name: /try again|retry/i })).toHaveCount(0);
  });

  test("reduced motion: nothing runs, the caret included", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await ask(page);
    await say(page, LONG);
    await expect(arrow(page)).toBeVisible();
    const moving = await page.evaluate(() =>
      document.getAnimations().filter((a) => a instanceof CSSAnimation || (a as CSSTransition).transitionProperty !== "opacity").length,
    );
    expect(moving).toBe(0);
  });
});

test("the stand-in answers with nothing set up, under its own line", async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: "text/css", body: "" }));
  await page.goto("/fixtures/chat-screen.html");
  await expect(page.getByText("No model is connected yet.")).toBeVisible();
  await press(page, "What can I plant in October?");
  await expect(status(page)).toHaveText("Writing a reply");
  await expect(status(page)).toHaveText("", { timeout: 15_000 });
  await expect(page.locator(".orr-message li")).toHaveCount(3);
});
