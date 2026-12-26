import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS, focusRing, openSpecimen, panel } from "./kit-test";
import { LINEUP_BRANDS, doubleText, setBrand } from "./page-brand";

/**
 * chat.kit.spec.ts: Message, Thread, Composer and CodeBlock on example/fixtures/kit-chat.html, one chat screen
 * whose markup is the same in every brand (?brand=<brand>&theme=<mode>).
 *
 *  - Brand style: how the person's messages differ from the model's comes from the kit.message-* tokens, so each
 *    brand draws its own (orrery and console a labeled column, launch and riot a bubble, ledger plain text at the
 *    end of the line), light and dark. A screenshot of each is attached to the report; no pixel baseline, as CI
 *    is Linux and development macOS (example/kit-baseline.spec.ts locks computed styles instead).
 *  - Composer: Send disabled while empty, Enter sends, Shift+Enter adds a line, it grows and then scrolls, Stop
 *    while streaming, Enter sends nothing while streaming.
 *  - Thread: a polite log, opens at the latest message, stays put once scrolled up, follows a sent message.
 *  - Message: aria-busy while streaming, the caret blinks and holds still under reduced motion, Copy, Retry,
 *    feedback (aria-pressed, one at a time), the error line's Try again.
 *  - CodeBlock: the label in the sans, the code in mono, a long line scrolls and takes focus, Copy.
 *  - Line-up: the first action's drawing starts at the text's edge, or the last one ends at the bubble's or the words'
 *    under a message set at the end; the log never cuts an action's focus ring or hit area, on any line they wrap to; Cotterpin's thread keeps to its composer's lines.
 *  - axe on every brand and mode.
 *  - On example/fixtures/kit-thread.html?view=rich: rich text a markdown renderer writes, a stopped and a failed reply,
 *    and the writing caret after every kind of last block.
 *  - Composer on a touch screen: Enter starts a new line, the button sends, and no hint mentions Shift.
 */

type Style = "column" | "bubble" | "aligned";
const BRANDS: Record<string, Style> = {
  orrery: "column",
  launch: "bubble",
  ledger: "aligned",
  console: "column",
  riot: "bubble",
};
const THEMES = ["light", "dark"] as const;

async function open(page: Page, brand = "orrery", theme = "light") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto(`/fixtures/kit-chat.html?brand=${brand}&theme=${theme}`);
  await expect(page.locator(".orr-composer")).toBeVisible();
}

const composer = (page: Page) => page.getByRole("textbox", { name: "Message" });
const sendButton = (page: Page) => page.getByRole("button", { name: "Send" });
const thread = (page: Page) => page.getByRole("log", { name: "Conversation" });

/** Where a message's body sits and how it is drawn. */
const bodyOf = (page: Page, role: "user" | "assistant", text: string) =>
  page
    .locator(`.orr-message[data-role="${role}"]`)
    .filter({ hasText: text })
    .locator(".orr-message__body")
    .evaluate((el) => {
      const main = el.closest(".orr-message__main")!.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const author = el
        .closest(".orr-message")!
        .querySelector(".orr-message__author")!;
      return {
        // Pushed to the end of the line: it ends with the line and starts past its start.
        atEnd: Math.abs(main.right - r.right) < 1 && r.left - main.left > 1,
        filled:
          !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) &&
          !/color\(srgb [\d.]+ [\d.]+ [\d.]+ \/ 0\)/.test(cs.backgroundColor),
        authorShown: author.getBoundingClientRect().width > 1,
      };
    });

for (const [brand, style] of Object.entries(BRANDS)) {
  for (const theme of THEMES) {
    test(`${brand} ${theme}: the brand's message style comes from its tokens (${style})`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: 900, height: 900 });
      await open(page, brand, theme);
      const user = await bodyOf(page, "user", "How do I rotate it");
      const model = await bodyOf(page, "assistant", "Create the new key");
      expect(user).toEqual({
        atEnd: style !== "column",
        filled: style === "bubble",
        authorShown: style === "column",
      });
      // The model's reply is never a bubble, and starts the line.
      expect(model.filled).toBe(false);
      expect(model.authorShown).toBe(style === "column");
      await testInfo.attach(`${brand}-${theme}`, {
        body: await page.screenshot({ animations: "disabled" }),
        contentType: "image/png",
      });
    });

    test(`${brand} ${theme}: axe, no violations`, async ({ page }) => {
      await open(page, brand, theme);
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(result.violations.map((v) => v.id)).toEqual([]);
    });
  }
}

test.describe("behavior (orrery light)", () => {
  test.beforeEach(({ page }) => open(page));

  test("Composer: Send is disabled while the draft is empty or blank", async ({
    page,
  }) => {
    await expect(sendButton(page)).toBeDisabled();
    await composer(page).fill("   ");
    await expect(sendButton(page)).toBeDisabled();
    await composer(page).fill("Rotate it now");
    await expect(sendButton(page)).toBeEnabled();
  });

  test("Composer: Enter sends and clears; the reply streams; Stop finishes it", async ({
    page,
  }) => {
    await composer(page).fill("Rotate it now");
    await composer(page).press("Enter");
    await expect(
      page.locator('.orr-message[data-role="user"]').last(),
    ).toHaveText(/Rotate it now/);
    await expect(composer(page)).toHaveValue("");
    const reply = page.locator(".orr-message").last();
    await expect(reply).toHaveAttribute("data-status", "streaming");
    await expect(reply).toHaveAttribute("aria-busy", "true");
    await expect(reply.getByRole("button", { name: "Copy" })).toHaveCount(0);
    // While streaming: Stop in place of Send, and Enter sends nothing.
    await expect(sendButton(page)).toHaveCount(0);
    await composer(page).fill("Another");
    await composer(page).press("Enter");
    await expect(page.locator('.orr-message[data-role="user"]')).toHaveCount(3);
    await expect(composer(page)).toHaveValue("Another");
    await page.getByRole("button", { name: "Stop" }).click();
    // Stop must not also submit the draft.
    await expect(page.locator('.orr-message[data-role="user"]')).toHaveCount(3);
    await expect(composer(page)).toHaveValue("Another");
    await expect(reply).toHaveAttribute("data-status", "done");
    await expect(reply).not.toHaveAttribute("aria-busy", /.*/);
    await expect(reply.getByRole("button", { name: "Copy" })).toBeVisible();
    await expect(sendButton(page)).toBeEnabled();
  });

  test("Composer: Shift+Enter adds a line, and the box grows, then scrolls past eight lines", async ({
    page,
  }) => {
    const box = composer(page);
    const one = (await box.boundingBox())!.height;
    await box.click();
    await page.keyboard.type("one");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("two");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("three");
    await expect(box).toHaveValue("one\ntwo\nthree");
    await expect(page.locator('.orr-message[data-role="user"]')).toHaveCount(2);
    const three = (await box.boundingBox())!.height;
    expect(three).toBeGreaterThan(one);
    await box.fill(
      Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n"),
    );
    const capped = await box.evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      max: parseFloat(getComputedStyle(el).maxHeight),
      scrolls: el.scrollHeight > el.clientHeight,
    }));
    expect(capped.height).toBeLessThanOrEqual(capped.max + 1);
    expect(capped.scrolls).toBe(true);
  });

  test("Composer: Send and Stop pressed from the keyboard put focus back in the box, with no stray line", async ({
    page,
  }) => {
    const box = composer(page);
    await box.fill("Hello");
    // Past the attach button, to Send, and then to Stop in its place.
    for (const next of ["Stop", "Send"]) {
      await box.press("Tab");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: next })).toBeVisible();
      await expect(box).toBeFocused();
      await expect(box).toHaveValue("");
    }
    await expect(page.locator('.orr-message[data-role="user"]')).toHaveCount(3);
  });

  test("Composer: the hint describes the text box", async ({ page }) => {
    await expect(composer(page)).toHaveAccessibleDescription(
      "Enter sends. Shift+Enter starts a new line.",
    );
  });

  test("Thread: a polite log that opens at the latest message", async ({
    page,
  }) => {
    await expect(thread(page)).toHaveAttribute("aria-live", "polite");
    const gap = await thread(page).evaluate(
      (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
    );
    expect(gap).toBeLessThanOrEqual(1);
  });

  test("Thread: stays where the person scrolled while a reply grows, follows a sent message", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 600 });
    await open(page);
    await composer(page).fill("First");
    await composer(page).press("Enter");
    await page.getByRole("button", { name: "Stop" }).click();
    await thread(page).evaluate((el) => (el.scrollTop = 0));
    await thread(page).dispatchEvent("scroll");
    // A reply growing while scrolled up does not move the view.
    await page
      .locator(".orr-message")
      .last()
      .evaluate((el) => {
        const p = document.createElement("p");
        p.textContent = "More words arrive. ".repeat(40);
        el.querySelector(".orr-message__body")!.append(p);
      });
    await page.waitForTimeout(100);
    expect(await thread(page).evaluate((el) => el.scrollTop)).toBe(0);
    // Sending brings the view back to the end.
    await composer(page).fill("Second");
    await composer(page).press("Enter");
    await expect
      .poll(() =>
        thread(page).evaluate(
          (el) => el.scrollHeight - el.scrollTop - el.clientHeight,
        ),
      )
      .toBeLessThanOrEqual(1);
  });

  test("Thread and CodeBlock: keyboard focus draws the one ring", async ({
    page,
  }) => {
    for (const el of [thread(page), page.locator(".orr-codeblock__pre")]) {
      await el.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(el).toBeFocused();
      const ring = await el.evaluate((n) => {
        const cs = getComputedStyle(n);
        const probe = document.createElement("span");
        probe.style.color = "var(--accent)";
        document.body.append(probe);
        const accent = getComputedStyle(probe).color;
        probe.remove();
        return {
          style: cs.outlineStyle,
          width: cs.outlineWidth,
          color: cs.outlineColor,
          accent,
        };
      });
      expect(ring.style).toBe("solid");
      expect(ring.width).toBe("2px");
      expect(ring.color).toBe(ring.accent);
    }
  });

  test("Message: feedback is aria-pressed, one at a time, and can be taken back", async ({
    page,
  }) => {
    const reply = page
      .locator(".orr-message")
      .filter({ hasText: "Create the new key" });
    const good = reply.getByRole("button", { name: "Good reply" });
    const bad = reply.getByRole("button", { name: "Bad reply" });
    await expect(good).toHaveAttribute("aria-pressed", "false");
    await good.click();
    await expect(good).toHaveAttribute("aria-pressed", "true");
    await bad.click();
    await expect(good).toHaveAttribute("aria-pressed", "false");
    await expect(bad).toHaveAttribute("aria-pressed", "true");
    await bad.click();
    await expect(bad).toHaveAttribute("aria-pressed", "false");
    await expect(reply.getByRole("button", { name: "Retry" })).toBeVisible();
  });

  test("Message and CodeBlock: Copy writes the text and says Copied", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const reply = page
      .locator(".orr-message")
      .filter({ hasText: "Create the new key" });
    await reply.getByRole("button", { name: "Copy Shell code" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "orbit keys create --project staging\norbit keys revoke --project staging --older-than 90d --except-newest 1 --confirm",
    );
    await expect(reply.getByRole("button", { name: "Copied" })).toBeVisible();
    await expect(
      reply.locator(".orr-codeblock").getByRole("status"),
    ).toHaveText("Copied");
    await reply.getByRole("button", { name: "Copy", exact: true }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "Create the new key first",
    );
  });

  test("Message: the error line says what stopped, and Try again retries", async ({
    page,
  }) => {
    const failed = page.locator('.orr-message[data-status="error"]');
    await expect(failed).toContainText(
      "This reply stopped before it finished.",
    );
    await failed.getByRole("button", { name: "Try again" }).click();
    await expect(failed).toContainText("Retried.");
  });

  test("CodeBlock: the label is the sans, the code is mono, a long line scrolls and takes focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await open(page);
    const block = page.locator(".orr-codeblock");
    await expect(block.locator(".orr-codeblock__label")).toHaveText("Shell");
    const fonts = await block.evaluate((el) => ({
      label: getComputedStyle(el.querySelector(".orr-codeblock__label")!)
        .fontFamily,
      code: getComputedStyle(el.querySelector("code")!).fontFamily,
      sans: getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans")
        .trim(),
      mono: getComputedStyle(document.documentElement)
        .getPropertyValue("--font-mono")
        .trim(),
    }));
    expect(fonts.label.replace(/\s/g, "")).toBe(fonts.sans.replace(/\s/g, ""));
    expect(fonts.code.replace(/\s/g, "")).toBe(fonts.mono.replace(/\s/g, ""));
    const pre = block.locator("pre");
    expect(await pre.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
      true,
    );
    await expect(pre).toHaveAttribute("tabindex", "0");
    await expect(pre.locator("code")).toHaveClass("language-bash");
  });
});

test.describe("reduced motion", () => {
  for (const motion of ["no-preference", "reduce"] as const) {
    test(`the streaming caret ${motion === "reduce" ? "holds still" : "blinks"} (${motion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: motion });
      await open(page);
      await composer(page).fill("Rotate it now");
      await composer(page).press("Enter");
      const caret = await page
        .locator('.orr-message[data-status="streaming"] .orr-message__body')
        .evaluate((el) => {
          const cs = getComputedStyle(el, "::after");
          return { content: cs.content, animation: cs.animationName };
        });
      expect(caret.content).toBe('""');
      expect(caret.animation).toBe(
        motion === "reduce" ? "none" : "orr-message-caret",
      );
    });
  }
});

/** In-page: a drawing's ink in the window, its stroke included. */
function ink(svg: SVGSVGElement) {
  const xs = [...svg.querySelectorAll<SVGGraphicsElement>("path, rect, circle")]
    .map((shape) => {
      const box = shape.getBBox();
      const half = parseFloat(getComputedStyle(shape).strokeWidth) / 2;
      const m = shape.getScreenCTM()!;
      return [
        m.a * (box.x - half) + m.e,
        m.a * (box.x + box.width + half) + m.e,
      ];
    })
    .flat();
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

/** In-page: a line of text's ink, from its box and its font's own side bearings. */
function textInk(el: Element) {
  const words = document.createRange();
  words.selectNodeContents(el);
  const box = words.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = pen.measureText(el.textContent!.trim());
  return {
    left: box.left - m.actualBoundingBoxLeft,
    right: box.right - (m.width - m.actualBoundingBoxRight),
  };
}

test.describe("line-up: the actions under a message", () => {
  /** A reply with no time, so Copy leads its line. */
  async function reply(page: Page) {
    await composer(page).fill("Rotate it");
    await composer(page).press("Enter");
    await page.getByRole("button", { name: "Stop" }).click();
    const message = page.locator(".orr-message").last();
    await message
      .locator(".orr-message__body")
      .evaluate((el) => (el.textContent = "Reading it"));
    return message;
  }
  const helpers = `${ink};${textInk}`;
  const starts = (message: ReturnType<Page["locator"]>) =>
    message.evaluate((el, helpers) => {
      const { ink, textInk } = new Function(
        `${helpers}; return { ink, textInk };`,
      )();
      const icon = ink(el.querySelector(".orr-message__actions svg")!);
      const text = textInk(el.querySelector(".orr-message__body")!);
      return {
        left: icon.left - text.left,
        right: text.right - icon.right,
      };
    }, helpers);

  for (const [brand, theme] of LINEUP_BRANDS)
    for (const width of [1280, 320])
      test(`${brand} ${theme} at ${width}: Copy's drawing starts at the text, its ring is whole and it answers over 44px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await open(page);
        await setBrand(page, brand, theme);
        const message = await reply(page);
        const { left } = await starts(message);
        expect
          .soft(Math.abs(left), `ink ${left.toFixed(2)}px off the text`)
          .toBeLessThanOrEqual(2);

        await composer(page).focus();
        await page.keyboard.press("Shift+Tab");
        const copy = message.getByRole("button", { name: "Copy" });
        await expect(copy).toBeFocused();
        const ring = await focusRing(page, "");
        expect(ring.style).toBe("solid");
        expect(ring.width).toBe(ring.ringWidth);
        expect(ring.color).toBe(ring.accent);
        expect(ring.clippedBy).toEqual([]);

        const reach = await copy.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
          const hits = (dx: number) =>
            el.contains(document.elementFromPoint(x + dx, y));
          let [from, to] = [0, 0];
          while (from < 60 && hits(-from - 0.5)) from += 0.5;
          while (to < 60 && hits(to + 0.5)) to += 0.5;
          return { from, to };
        });
        expect(reach.from + reach.to).toBeGreaterThanOrEqual(43);
        // Beside the author's column there is room on both sides, so it is centered too.
        if (brand === "orrery")
          expect(Math.min(reach.from, reach.to)).toBeGreaterThanOrEqual(21);
      });

  test("right to left, Copy's drawing starts at the text's right edge", async ({
    page,
  }) => {
    for (const brand of ["orrery", "riot"]) {
      await open(page);
      await setBrand(page, brand, "light");
      await page.evaluate(() => (document.documentElement.dir = "rtl"));
      const { right } = await starts(await reply(page));
      expect
        .soft(Math.abs(right), `${brand}: ink ${right.toFixed(2)}px off`)
        .toBeLessThanOrEqual(2);
    }
  });

  test("at 200% text, Copy's drawing still starts at the text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await open(page);
    await doubleText(page);
    const { left } = await starts(await reply(page));
    expect(Math.abs(left), `ink ${left.toFixed(2)}px off`).toBeLessThanOrEqual(
      2,
    );
  });

  /**
   * Fourteen actions with no time before them: three lines or more at 320px. The ones that start or end a line are
   * pressed toggles, whose fill could hide a ring. Under the reply, or under the person's own message.
   */
  const wrapped = (page: Page, role: "assistant" | "user") =>
    page.evaluate((role) => {
      const meta = [...document.querySelectorAll(".orr-message__meta")].at(-1)!;
      const row = meta.querySelector(".orr-message__actions")!;
      const first = row.querySelector("button")!;
      for (let i = 0; i < 13; i++) {
        const more = first.cloneNode(true) as Element;
        more.setAttribute("aria-label", `More ${i}`);
        row.append(more);
      }
      if (role === "user")
        [...document.querySelectorAll('.orr-message[data-role="user"]')]
          .at(-1)!
          .querySelector(".orr-message__main")!
          .append(meta.parentElement!);
      const buttons = [...row.querySelectorAll("button")];
      const tops = buttons.map((b) => b.getBoundingClientRect().top);
      buttons.forEach((b, i) => {
        b.dataset.testid = `action-${i}`;
        if (tops[i] !== tops[i - 1] || tops[i] !== tops[i + 1])
          b.setAttribute("aria-pressed", "true");
      });
      return new Set(tops).size;
    }, role);

  /** In-page: each action focused in turn: what cuts its ring, and how far presses on it reach along each axis. */
  const audit = () => {
    const buttons = [
      ...document.querySelectorAll<HTMLElement>('[data-testid^="action-"]'),
    ];
    return buttons.map((el) => {
      el.scrollIntoView({ block: "center" });
      el.focus({ preventScroll: true });
      const cs = getComputedStyle(el);
      const reach = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
      const r = el.getBoundingClientRect();
      let cut = 0;
      for (let a = el.parentElement; a; a = a.parentElement) {
        if (getComputedStyle(a).overflowX === "visible") continue;
        const b = a.getBoundingClientRect();
        cut = Math.max(cut, b.left - r.left + reach, r.right + reach - b.right);
      }
      const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      const span = (dx: number, dy: number) => {
        let n = 0;
        while (
          n < 60 &&
          el.contains(
            document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5)),
          )
        )
          n += 0.5;
        return n;
      };
      return {
        ring: el.matches(":focus-visible") && cs.outlineStyle === "solid",
        cut,
        wide: span(-1, 0) + span(1, 0),
        tall: span(0, -1) + span(0, 1),
      };
    });
  };

  /** The painted contrast of a focused action's ring against what lies just inside it, on both sides of its box. */
  async function ringContrast(page: Page, action: Locator) {
    await action.focus();
    // Past the fill's own fade.
    await page.waitForTimeout(250);
    const ring = await action.evaluate((el) =>
      parseFloat(getComputedStyle(el).outlineWidth),
    );
    const shot = (await action.screenshot()).toString("base64");
    return page.evaluate(
      async ([shot, ring]) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${shot}`;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = picture.width;
        canvas.height = picture.height;
        const pen = canvas.getContext("2d")!;
        pen.drawImage(picture, 0, 0);
        const light = (x: number) => {
          const [r, g, b] = [
            ...pen.getImageData(x, Math.round(picture.height / 2), 1, 1).data,
          ].map((v) => {
            const c = v / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ratio = (x: number, z: number) => {
          const [a, b] = [light(x), light(z)].sort((m, n) => n - m);
          return (a + 0.05) / (b + 0.05);
        };
        const last = picture.width - 1;
        return Math.min(ratio(1, ring + 1), ratio(last - 1, last - ring - 1));
      },
      [shot, ring] as const,
    );
  }

  for (const brand of ["orrery", "riot", "ledger", "cotterpin"])
    for (const role of ["assistant", "user"] as const)
      for (const dir of ["ltr", "rtl"])
        test(`${brand}, ${role}, ${dir}: actions wrapped onto three lines each show a whole ring and answer over 44px`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: 320, height: 900 });
          await open(page);
          await setBrand(page, brand, "light");
          await page.evaluate(
            (dir) => (document.documentElement.dir = dir),
            dir,
          );
          await reply(page);
          expect(await wrapped(page, role)).toBeGreaterThanOrEqual(3);
          // The keyboard is in use, so focus draws the ring.
          await composer(page).focus();
          await page.keyboard.press("Shift+Tab");
          const actions = await page.evaluate(audit);
          expect(actions).toHaveLength(14);
          actions.forEach((a, i) => {
            expect.soft(a.ring, `action ${i} draws the ring`).toBe(true);
            expect.soft(a.cut, `action ${i}: ring cut`).toBeLessThanOrEqual(0);
            // One button answers any press, so two 44px areas cannot overlap. 43: a press lands on a whole pixel.
            expect.soft(a.wide, `action ${i}: wide`).toBeGreaterThanOrEqual(43);
            expect.soft(a.tall, `action ${i}: tall`).toBeGreaterThanOrEqual(43);
          });
          // The first is a pressed toggle, the second is not.
          for (const i of [0, 1])
            expect
              .soft(
                await ringContrast(page, page.getByTestId(`action-${i}`)),
                `action ${i}: ring against what it encloses`,
              )
              .toBeGreaterThanOrEqual(3);
        });

  test("under a message at the end of the line, the last drawing ends at the bubble's edge, or at the words where no bubble is drawn", async ({
    page,
  }) => {
    await openSpecimen(page);
    for (const id of ["orrery-light", "orrery-dark"])
      for (const style of ["bubble", "aligned"]) {
        const off = await panel(page, id)
          .locator(`[data-cell="user, actions, ${style} tokens"]`)
          .evaluate(
            (cell, [helpers, style]) => {
              const { ink, textInk } = new Function(
                `${helpers}; return { ink, textInk };`,
              )();
              const body = cell.querySelector(".orr-message__body")!;
              const edge =
                style === "bubble"
                  ? body.getBoundingClientRect()
                  : textInk(body);
              const icons = cell.querySelectorAll(".orr-message__actions svg");
              return edge.right - ink(icons[icons.length - 1]).right;
            },
            [helpers, style] as const,
          );
        expect
          .soft(Math.abs(off), `${id}, ${style}: ${off.toFixed(2)}px off`)
          .toBeLessThanOrEqual(2);
      }
  });

  for (const width of [1280, 320])
    test(`Cotterpin at ${width}: the messages keep to the composer's lines`, async ({
      page,
    }) => {
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
        route.fulfill({ contentType: "text/css", body: "" }),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/products.html?product=cotterpin");
      await expect(page.locator(".orr-thread .orr-card").first()).toBeVisible();
      const m = await page.evaluate(() => {
        const edges = (selector: string) => {
          const r = document.querySelector(selector)!.getBoundingClientRect();
          return [r.left, r.right];
        };
        return {
          card: edges(".orr-thread .orr-card"),
          composer: edges(".orr-composer__box"),
        };
      });
      for (const i of [0, 1])
        expect(Math.abs(m.card[i] - m.composer[i])).toBeLessThanOrEqual(0.5);
    });
});

/** A message that holds every kind of rich text, then the ways a reply can end. */
async function openRich(page: Page, query = "") {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto(`/fixtures/kit-thread.html?view=rich${query}`);
  await expect(page.getByTestId("rich")).toBeVisible();
}
const RICH_LOOKS = [
  ["orrery", "light", ""],
  ["orrery", "dark", ""],
  ["riot", "light", ""],
  ["riot", "dark", ""],
  ["launch", "light", ""],
  ["ledger", "dark", ""],
  ["console", "light", ""],
  ["cotterpin", "light", ""],
  ["cotterpin", "dark", ""],
  ["orrery", "light", "&ground=accent"],
  ["launch", "dark", "&ground=accent"],
  ["riot", "light", "&ground=accent"],
] as const;

test.describe("rich text in a message", () => {
  for (const [brand, theme, ground] of RICH_LOOKS)
    test(`${brand} ${theme}${ground && " on its accent"}: axe, and nothing widens a 320px page`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 900 });
      await openRich(page, ground);
      await setBrand(page, brand, theme);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(
        result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
      await doubleText(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
    });

  test("headings step down to the body, in the brand's title face, and group with what follows", async ({
    page,
  }) => {
    for (const brand of ["orrery", "riot"]) {
      await openRich(page);
      await setBrand(page, brand, "light");
      const m = await page.getByTestId("rich").evaluate((el) => {
        const px = (n: Element, p: string) =>
          parseFloat(getComputedStyle(n).getPropertyValue(p));
        const heads = [...el.querySelectorAll("h1, h2, h3, h4")];
        const probe = document.createElement("span");
        probe.style.cssText =
          "font-family: var(--kit-font-display); font-weight: var(--kit-weight-title)";
        el.append(probe);
        const { fontFamily, fontWeight } = getComputedStyle(probe);
        const face = fontFamily + fontWeight;
        probe.remove();
        return {
          sizes: heads.map((h) => px(h, "font-size")),
          body: px(el.querySelector("p")!, "font-size"),
          faces: heads.every((h) => {
            const cs = getComputedStyle(h);
            return cs.fontFamily + cs.fontWeight === face;
          }),
          room: heads.slice(1).map((h) => {
            const at = h.getBoundingClientRect();
            return {
              above: at.top - h.previousElementSibling!.getBoundingClientRect().bottom,
              below: h.nextElementSibling!.getBoundingClientRect().top - at.bottom,
            };
          }),
        };
      });
      for (let i = 1; i < 4; i++)
        expect(m.sizes[i], brand).toBeLessThan(m.sizes[i - 1]);
      expect(m.sizes[3]).toBeGreaterThanOrEqual(m.body);
      expect(m.faces).toBe(true);
      for (const r of m.room) expect(r.above).toBeGreaterThan(r.below * 1.5);
    }
  });

  test("wide code and tables scroll inside the message, from the keyboard too, with the one ring", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await openRich(page);
    const rich = page.getByTestId("rich");
    for (const [selector, before] of [
      ["pre", "a"],
      ["table", "pre"],
    ]) {
      const box = rich.locator(selector);
      expect(
        await box.evaluate((el) => el.scrollWidth > el.clientWidth),
        selector,
      ).toBe(true);
      await rich.locator(before).focus();
      await page.keyboard.press("Tab");
      await expect(box).toBeFocused();
      const ring = await focusRing(page, "");
      expect(ring.style).toBe("solid");
      expect(ring.width).toBe(ring.ringWidth);
      expect(ring.color).toBe(ring.accent);
      expect(ring.clippedBy).toEqual([]);
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => box.evaluate((el) => el.scrollLeft))
        .toBeGreaterThan(0);
    }
    await expect(rich.getByRole("group", { name: "Code" })).toHaveCount(1);
    await expect(rich.getByRole("table")).toHaveCount(1);
    await expect(rich.getByRole("checkbox", { name: "Done" })).toHaveCount(2);
    // With room, neither scrolls, and neither stops the Tab key.
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect(rich.locator("table")).not.toHaveAttribute("tabindex", /.*/);
  });

  test("a table and code that arrive later, from a component of their own, become tab stops too", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await openRich(page);
    const body = page.getByTestId("failed").locator(".orr-message__body");
    await body.evaluate((el) => {
      const pre = document.createElement("pre");
      pre.innerHTML = "<code></code>";
      el.append(pre);
      pre.firstElementChild!.textContent = "x".repeat(200);
    });
    await expect(body.locator("pre")).toHaveAttribute("tabindex", "0");
  });

  test("a task list draws its boxes in place of the bullets, ticked apart from not", async ({
    page,
  }) => {
    await openRich(page);
    for (const forced of ["none", "active"] as const) {
      await page.emulateMedia({ forcedColors: forced });
      const items = page.getByTestId("rich").locator(".task-list-item");
      await expect(items.first()).toHaveCSS("list-style-type", "none");
      const shots = await Promise.all(
        [0, 1].map((i) => items.nth(i).locator("input").screenshot()),
      );
      expect(shots[0].equals(shots[1]), forced).toBe(false);
    }
  });

  test("a kit part inside a message keeps its own look", async ({ page }) => {
    await page.goto("/fixtures/kit-chat.html");
    const pre = page.locator(".orr-message .orr-codeblock__pre");
    await expect(pre).toHaveCSS("border-top-width", "0px");
  });
});

test.describe("how a reply ends", () => {
  test.beforeEach(({ page }) => openRich(page));

  test("stopped: it keeps its words, says Stopped in words, and offers Copy and Retry", async ({
    page,
  }) => {
    const reply = page.getByTestId("stopped");
    await expect(reply).toContainText("older than ninety days");
    await expect(reply.getByText("Stopped.")).toBeVisible();
    await expect(reply.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(reply.getByRole("button", { name: "Copy" })).toBeVisible();
    await expect(reply).not.toHaveAttribute("aria-busy", /.*/);
    // Quiet: the muted text role, never a status color.
    const [note, muted] = await reply.evaluate((el) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-muted)";
      el.append(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      return [
        getComputedStyle(el.querySelector(".orr-message__note")!).color,
        muted,
      ];
    });
    expect(note).toBe(muted);
  });

  test("failed: it keeps its words, says so, and offers Try again", async ({
    page,
  }) => {
    const reply = page.getByTestId("failed");
    await expect(reply).toContainText("Start with the two");
    await expect(reply.getByText("The reply didn't finish.")).toBeVisible();
    await expect(
      reply.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
  });
});

test.describe("the writing caret", () => {
  /** [what the reply ends on, its body's HTML, the element that holds the last word]. */
  const ENDS = [
    ["a paragraph", "<p>One two</p>", "p"],
    ["plain text", "One two", ".orr-message__body"],
    ["text after a bold word", "One <b>two</b> three", ".orr-message__body"],
    ["a bold word", "<p>One <b>two</b></p>", "b"],
    ["a list", "<p>One</p><ul><li>two</li><li>three</li></ul>", "li:last-child"],
    ["a loose list", "<ol><li><p>two</p></li><li><p>three</p></li></ol>", "li:last-child p"],
    ["a nested list", "<ul><li>two<ul><li>three</li></ul></li></ul>", "li li"],
    ["a word after a nested list's item", "<ul><li>two<ul><li>three</li></ul></li><li>four</li></ul>", "li + li"],
    ["a quote", "<blockquote><p>One two</p></blockquote>", "p"],
    ["a heading", "<p>One</p><h2>Two</h2>", "h2"],
    ["code", "<p>One</p><pre><code>two\nthree four\n</code></pre>", "code"],
    ["code cut at an indent", "<pre><code>two {\n  </code></pre>", "code"],
    ["a table's last word", "<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>one</td><td></td></tr></tbody></table>", "td"],
    ["a table's heads", "<table><thead><tr><th>A</th><th>Bee</th></tr></thead></table>", "th:last-child"],
    ["a wrapper", "<div><p>One</p><ul><li>two</li></ul></div>", "li"],
  ] as const;
  for (const [what, html, holder] of ENDS)
    test(`sits right after the last word of ${what}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openRich(page);
      const found = await page
        .getByTestId("failed")
        .evaluate(
          async (el, [html, holder]) => {
            const body = el.querySelector(".orr-message__body")!;
            el.dataset.status = "streaming";
            body.innerHTML = html;
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
            const drawn = [body, ...body.querySelectorAll("*")].filter(
              (n) => getComputedStyle(n, "::after").content === '""',
            );
            const last = holder.startsWith(".")
              ? body
              : body.querySelector(holder)!;
            // Its last word, up to the last character that shows.
            const texts = document.createTreeWalker(last, NodeFilter.SHOW_TEXT);
            let text = texts.nextNode() as Text;
            for (let n: Node | null = text; n; n = texts.nextNode())
              if ((n as Text).data.trim()) text = n as Text;
            const end = text.data.trimEnd().length;
            const range = document.createRange();
            range.setStart(text, end - 1);
            range.setEnd(text, end);
            const word = range.getBoundingClientRect();
            el.scrollIntoView({ block: "center" });
            const at = range.getBoundingClientRect();
            return { carets: drawn.length, x: at.right, y: at.top + at.height / 2, h: word.height };
          },
          [html, holder] as const,
        );
      expect(found.carets).toBe(1);
      // The pixel a caret's width and its gap past the word is the caret's, and the one past that is not.
      const clip = { x: found.x + 1, y: found.y - 2, width: 20, height: 4 };
      const shot = (await page.screenshot({ clip })).toString("base64");
      const ink = await page.evaluate(async (shot) => {
        const picture = new Image();
        picture.src = `data:image/png;base64,${shot}`;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = picture.width;
        canvas.height = picture.height;
        const pen = canvas.getContext("2d")!;
        pen.drawImage(picture, 0, 0);
        return Array.from({ length: 20 }, (_, x) => pen.getImageData(x, 2, 1, 1).data[0] < 128);
      }, shot);
      expect(ink.filter(Boolean).length, JSON.stringify(ink)).toBeGreaterThanOrEqual(7);
      expect(ink.filter(Boolean).length).toBeLessThanOrEqual(9);
      expect(ink.indexOf(true)).toBeLessThanOrEqual(5);
    });

  test("shows before the first word, and once under something that is not words", async ({
    page,
  }) => {
    await openRich(page);
    const carets = (html: string) =>
      page.getByTestId("failed").evaluate((el, html) => {
        const body = el.querySelector(".orr-message__body")!;
        el.dataset.status = "streaming";
        body.innerHTML = html;
        return [body, ...body.querySelectorAll("*")]
          .filter((n) => getComputedStyle(n, "::after").content === '""')
          .map((n) => n.className || n.localName);
      }, html);
    expect(await carets("")).toEqual(["orr-message__body"]);
    expect(await carets("<p>One</p><hr>")).toEqual(["orr-message__body"]);
    expect(
      await carets('<p>One</p><div class="orr-card"><p>Two</p></div>'),
    ).toEqual(["orr-message__body"]);
  });
});

test.describe("a touch screen", () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });

  test("Composer: Enter starts a new line, the button sends, and nothing mentions Shift", async ({
    page,
  }) => {
    await open(page);
    const box = composer(page);
    await box.tap();
    await page.keyboard.type("one");
    await page.keyboard.press("Enter");
    await page.keyboard.type("two");
    await expect(box).toHaveValue("one\ntwo");
    await expect(page.locator('.orr-message[data-role="user"]')).toHaveCount(2);
    await expect(page.locator(".orr-composer")).not.toContainText("Shift");
    expect(await box.getAttribute("aria-describedby")).toBeNull();
    await sendButton(page).tap();
    await expect(
      page.locator('.orr-message[data-role="user"]').last(),
    ).toContainText("one");
    await expect(box).toHaveValue("");
  });
});
