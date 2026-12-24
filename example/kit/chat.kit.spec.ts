import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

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
