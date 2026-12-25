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
