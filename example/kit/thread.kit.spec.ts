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
 *  - What counts as sent, in both modes: a new user message at the end. Ids swapped, older messages over what is there and
 *    a conversation loaded at once move nobody.
 *  - A thread with no height of its own is as tall as its messages. follow can change while the thread is there.
 */

async function open(page: Page, query = "") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto(`/fixtures/kit-thread.html${query}`);
  await expect(page.locator(".orr-composer")).toBeVisible();
}
/** Safari's Tab key passes buttons and links by; with Option it stops at them. */
const tab = (browserName: string, shift = "") => `${browserName === "webkit" ? "Alt+" : ""}${shift}Tab`;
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

  test("the arrow from the keyboard: a whole ring, 44px each way, and focus goes on to the log", async ({ page, browserName }) => {
    await send(page);
    await say(page, 30);
    await settled(page);
    await page.getByRole("textbox").focus();
    await page.keyboard.press(tab(browserName, "Shift+"));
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

  test("hidden, the arrow takes no focus", async ({ page, browserName }) => {
    await page.getByRole("textbox").focus();
    await page.locator(".orr-thread__end button").evaluate((el: HTMLElement) => el.focus());
    await expect(page.getByRole("textbox")).toBeFocused();
    await page.keyboard.press(tab(browserName, "Shift+"));
    await expect(page.getByRole("button", { name: "Retry" }).last()).toBeFocused();
  });

  test("a phone keyboard: the end stays in view for whoever is there, the start for whoever reads it", async ({ page }) => {
    await send(page);
    // An answer that fits under its question, in any font, and no longer does with the keyboard up. One that didn't fit
    // would go past the end, as the question is what stays.
    for (let part = 0; (await where(page)).under + part <= 0; ) {
      const { under } = await where(page);
      await say(page, 1);
      await settled(page);
      part = (await where(page)).under - under;
    }
    const full = await where(page);
    expect(full.question).toBeLessThanOrEqual(40);
    expect(full.under).toBeLessThanOrEqual(0);
    expect(full.under).toBeGreaterThan(-150);
    await page.evaluate(() => window.chat.height(400));
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.chat.height(null));

    // The composer sends nothing while a reply is written.
    await page.evaluate(() => window.chat.end("done"));
    await send(page, "And then?");
    await say(page, 40);
    await settled(page);
    const before = await where(page);
    expect(before.question).toBeGreaterThanOrEqual(0);
    expect(before.question).toBeLessThanOrEqual(40);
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

  test("a long answer with a Copy button scrolls the log, never the page", async ({ page }) => {
    await send(page);
    await say(page, 40);
    await page.evaluate(() => window.chat.end("done"));
    await expect(page.getByRole("button", { name: "Copy" }).last()).toBeAttached();
    for (const top of [0, 100000]) {
      await thread(page).evaluate((el, top) => (el.scrollTop = top), top);
      await settled(page);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `at ${top}`).toBe(0);
    }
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

/** Scrolls the log by hand. */
const wheel = async (page: Page, by: number) => {
  await thread(page).hover();
  await page.mouse.wheel(0, by);
  await settled(page);
};
/** Where the first message with these words stands, from the log's top edge. */
const at = (page: Page, text: string) =>
  thread(page).evaluate((el, text) => {
    const m = [...el.querySelectorAll(".orr-message")].find((n) => n.textContent!.includes(text))!;
    return m.getBoundingClientRect().top - el.getBoundingClientRect().top;
  }, text);

for (const [mode, query] of [
  ["end", ""],
  ["question", QUESTION],
] as const)
  test.describe(`what counts as sent (follow="${mode}")`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 700 });
      await open(page, query);
    });

    for (const which of ["question", "all"] as const)
      test(`a reader stays put when ${which === "all" ? "every id is" : "the question's id is"} swapped`, async ({ page }) => {
        await send(page);
        await say(page, 30);
        await settled(page);
        await wheel(page, mode === "end" ? -400 : 300);
        const before = await where(page);
        await page.evaluate((w) => window.chat.rekey(w), which);
        await settled(page);
        expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
        // And words that follow the swap still move nothing.
        await say(page, 5);
        await settled(page);
        expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
      });

    test("a reader stays put when the question's and the reply's ids are swapped together", async ({ page }) => {
      await send(page);
      await say(page, 30);
      await settled(page);
      await wheel(page, mode === "end" ? -400 : 300);
      const before = await where(page);
      await page.evaluate(() =>
        window.chat.set((all) => all.map((t, i) => (i < all.length - 2 ? t : { ...t, id: `server-${i}` }))),
      );
      await settled(page);
      expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
    });

    test("the answer gets shorter under someone who scrolled up, and they are still not followed", async ({ page }) => {
      await send(page);
      await say(page, 30);
      await settled(page);
      await thread(page).evaluate((el) => (el.scrollTop = el.scrollHeight - el.clientHeight - 150));
      await settled(page);
      await page.evaluate((w) => window.chat.write(w), words(20).join("\n"));
      await settled(page);
      // The end came up to meet them.
      const before = await where(page);
      expect(Math.abs(before.under)).toBeLessThanOrEqual(40);
      await say(page, 10);
      await settled(page);
      expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
    });

    /** The question just sent is in view: at the end with its answer, or near the top. */
    const atTheSend = async (page: Page) => {
      await settled(page);
      const m = await where(page);
      if (mode === "end") expect(m.under).toBeLessThanOrEqual(0);
      expect(m.question).toBeGreaterThanOrEqual(0);
      expect(m.question).toBeLessThanOrEqual(mode === "end" ? m.height : 40);
    };

    test("another conversation with as many questions opens at its latest message", async ({ page }) => {
      await thread(page).evaluate((el) => (el.scrollTop = 100));
      await settled(page);
      await page.evaluate(() =>
        window.chat.set((all) =>
          all.map((t, i) => ({ ...t, id: `other-${i}`, text: t.role === "user" ? `Another matter, part ${i}?` : t.text })),
        ),
      );
      await settled(page);
      const m = await where(page);
      expect(m.under).toBeLessThanOrEqual(0);
      expect(m.under).toBeGreaterThan(-40);
    });

    test("a failed message is dropped as a new one is sent: the thread goes to the send", async ({ page }) => {
      await page.evaluate(() => window.chat.set((all) => [...all, { id: "failed", role: "user", text: "This never went" }]));
      await settled(page);
      await thread(page).evaluate((el) => (el.scrollTop = 0));
      await settled(page);
      await page.evaluate(() =>
        window.chat.set((all) => [
          ...all.slice(0, -1),
          { id: "new", role: "user", text: "How do I rotate it?" },
          { id: "reply", role: "assistant", text: "", status: "streaming" },
        ]),
      );
      await atTheSend(page);
    });

    for (const reply of ["a new reply", "its reply written over"])
      test(`the last question is edited and sent again, with ${reply}: the thread goes to the send`, async ({ page }) => {
        await thread(page).evaluate((el) => (el.scrollTop = 0));
        await settled(page);
        await page.evaluate((fresh) => {
          window.chat.set((all) => [
            ...all.slice(0, -2),
            { id: "edited", role: "user", text: "Question 4, asked in other words?" },
            { id: fresh ? "reply" : all.at(-1)!.id, role: "assistant", text: "", status: "streaming" },
          ]);
        }, reply === "a new reply");
        await atTheSend(page);
      });

    test("older messages arrive over a greeting, the only one there, and nobody moves", async ({ page }) => {
      const greeting = Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the greeting, long enough to scroll.`).join("\n");
      await page.evaluate((text) => window.chat.set(() => [{ id: "greeting", role: "assistant", text }]), greeting);
      await settled(page);
      await wheel(page, -300);
      const before = await at(page, "Line 1 of");
      await page.evaluate(() => window.chat.older(6));
      await settled(page);
      expect(Math.abs((await at(page, "Line 1 of")) - before)).toBeLessThanOrEqual(1);
    });

    for (const from of ["the top", "the middle"])
      test(`older messages arrive above, and what is read at ${from} stays where it is`, async ({ page }) => {
        const words = from === "the top" ? "Question 1" : "Question 3";
        await thread(page).evaluate((el, top) => (el.scrollTop = top), from === "the top" ? 0 : 260);
        await settled(page);
        const log = () =>
          thread(page).evaluate((el, words) => {
            const own = [...el.querySelectorAll(".orr-message")].filter((n) => n.textContent!.includes(words)).at(-1)!;
            return own.getBoundingClientRect().top - el.getBoundingClientRect().top;
          }, words);
        const before = await log();
        await page.evaluate(() => window.chat.older(6));
        await settled(page);
        expect(Math.abs((await log()) - before)).toBeLessThanOrEqual(1);
      });

    test("a conversation loaded into an empty thread opens at its latest message", async ({ page }) => {
      await thread(page).evaluate((el) => (el.scrollTop = 0));
      await settled(page);
      await page.evaluate(() => window.chat.clear());
      await settled(page);
      await page.evaluate(() => window.chat.older(30));
      await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
      await settled(page);
      expect((await where(page)).under).toBeGreaterThan(-40);
    });

    test("an image over the reader loads late, and what they read stays where it is", async ({ page }) => {
      let load = () => {};
      const asked = new Promise<void>((done) => (load = done));
      await page.route("**/late.svg", async (route) => {
        await asked;
        await route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300"/></svg>',
        });
      });
      await thread(page).evaluate((el) => {
        const image = new Image();
        image.src = "/late.svg";
        el.querySelector(".orr-message__body")!.append(image);
        el.scrollTop = 200;
      });
      await settled(page);
      const [before, tall] = [await at(page, "Question 3"), await thread(page).evaluate((el) => el.scrollHeight)];
      load();
      await expect.poll(() => thread(page).evaluate((el) => el.scrollHeight)).toBeGreaterThan(tall + 200);
      await settled(page);
      expect(Math.abs((await at(page, "Question 3")) - before)).toBeLessThanOrEqual(1);
    });
  });

test.describe('follow="question", past the usual', () => {
  test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 700 }));

  test("the question's id is swapped while it is at the top, and it stays there while words arrive", async ({ page }) => {
    await open(page, QUESTION);
    await send(page);
    await say(page, 2);
    await settled(page);
    const before = await where(page);
    for (const which of ["question", "all"] as const) {
      await page.evaluate((w) => window.chat.rekey(w), which);
      await say(page, 20);
      await settled(page);
      expect(Math.abs((await where(page)).question - before.question), which).toBeLessThanOrEqual(1);
    }
  });

  test("a short answer gets shorter and its question stays at the top, though the browser scrolls to meet the end", async ({
    page,
  }) => {
    await open(page, QUESTION);
    await send(page);
    await say(page, 4);
    await settled(page);
    const before = await where(page);
    // Read at once, the log is laid out before the thread has measured it, and the browser moves it.
    const moved = await page.evaluate(() => {
      const log = document.querySelector(".orr-thread")!;
      const from = log.scrollTop;
      window.chat.write("Part 1.");
      return from - log.scrollTop;
    });
    expect(moved).toBeGreaterThan(50);
    await settled(page);
    expect(Math.abs((await where(page)).question - before.question)).toBeLessThanOrEqual(1);
    await say(page, 3);
    await settled(page);
    expect(Math.abs((await where(page)).question - before.question)).toBeLessThanOrEqual(1);
  });

  test("scrolled up from a short answer, a shrinking box pulls nobody back", async ({ page }) => {
    await open(page, QUESTION);
    await send(page);
    await say(page, 1);
    await settled(page);
    await wheel(page, -150);
    const before = await where(page);
    await page.evaluate(() => window.chat.height(520));
    await settled(page);
    expect(Math.abs((await where(page)).scrollTop - before.scrollTop)).toBeLessThanOrEqual(1);
  });

  test("with no height of its own the log is as tall as its messages, and stays so", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await open(page, `${QUESTION}&room=free`);
    const spare = () =>
      thread(page).evaluate((el) => (el as HTMLElement).offsetHeight - el.querySelector<HTMLElement>(".orr-thread__list")!.offsetHeight);
    await send(page);
    for (const n of [0, 3, 20]) {
      await say(page, n);
      await page.waitForTimeout(300);
      expect(Math.abs(await spare()), `${n} parts`).toBeLessThanOrEqual(1);
      expect(await thread(page).evaluate((el) => el.scrollTop)).toBe(0);
    }
    expect(errors).toEqual([]);
  });

  test("with only a height it may not pass, the question rides up to the top as the answer grows", async ({ page }) => {
    await open(page, `${QUESTION}&room=500`);
    await page.evaluate(() => window.chat.clear());
    await send(page, "First of all");
    await say(page, 1);
    await page.evaluate(() => window.chat.end("done"));
    await send(page);
    let last = (await where(page)).question;
    for (let i = 0; i < 20; i++) {
      await say(page, 1);
      await settled(page);
      const now = await where(page);
      // Up a line or a paragraph at a time, never down and never in one leap.
      expect(now.question).toBeLessThanOrEqual(last + 1);
      expect(last - now.question).toBeLessThanOrEqual(100);
      expect(now.height).toBeLessThanOrEqual(500);
      last = now.question;
    }
    expect(last).toBeGreaterThanOrEqual(0);
    expect(last).toBeLessThanOrEqual(40);
  });

  test("follow changes to end at the question: the newest words are followed from then on", async ({ page }) => {
    await open(page, QUESTION);
    await send(page);
    await say(page, 30);
    await settled(page);
    await page.evaluate(() => window.chat.follow("end"));
    await expect.poll(async () => (await where(page)).under).toBeLessThanOrEqual(0);
    await say(page, 10);
    await settled(page);
    expect((await where(page)).under).toBeLessThanOrEqual(0);
  });

  test("follow changes to question while an answer is written: its question goes to the top", async ({ page }) => {
    await open(page);
    await send(page);
    await say(page, 30);
    await settled(page);
    await page.evaluate(() => window.chat.follow("question"));
    await say(page, 5);
    await settled(page);
    const m = await where(page);
    expect(m.question).toBeGreaterThanOrEqual(0);
    expect(m.question).toBeLessThanOrEqual(40);
  });

  test("follow changes while the arrow has the focus: the log takes it", async ({ page }) => {
    await open(page, QUESTION);
    await send(page);
    await say(page, 30);
    await settled(page);
    await arrow(page).focus();
    await page.evaluate(() => window.chat.follow("end"));
    await expect(thread(page)).toBeFocused();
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
