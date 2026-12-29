import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  PANELS,
  openSpecimen,
  heldPopupsShown,
  panel,
  violations,
  focusRing,
  expectRing,
} from "./kit-test";

/**
 * tooltip.kit.spec.ts: the Tooltip block on the specimen page, once per brand panel.
 * The live tooltips are the two in the "rest" cell: an icon button named by its tooltip
 * (type="label") and a text button described by its tooltip. They render in place, hidden until
 * shown, in the top layer. The "open below" and "open above" cells are held-open pictures inside
 * their own frames (.spec-tooltip-frame), which are inert. Every wait is on state, never on time.
 *
 * UI SDK's checkPattern has no tooltip pattern (its list is listbox, menu, menubar, tabs,
 * radio-group, toolbar, tree, dialog, alertdialog, disclosure, accordion, combobox, slider, switch,
 * checkbox), and none of them fits a label that cannot take focus, so the WAI-ARIA tooltip
 * contract is asserted directly below: the tooltip role, the name or description wiring, hover and
 * keyboard focus open it, Escape dismisses it, and it holds nothing focusable.
 */

test.beforeEach(async ({ page }) => {
  await openSpecimen(page);
  // This block's own wait: the six held-open labels (two per panel) have faded in.
  await page.waitForFunction(heldPopupsShown, {
    frame: ".spec-tooltip-frame",
    popup: ".orr-tooltip",
    count: 6,
  });
});

const block = (page: Page, id: string) =>
  panel(page, id).locator('[data-block="Tooltip"]');
const cell = (page: Page, id: string, name: string) =>
  block(page, id).locator(`[data-cell="${name}"]`);

/** The two live tooltips: each trigger and its label (a hidden element until shown). */
function live(page: Page, id: string) {
  const c = cell(page, id, "rest");
  return {
    cell: c,
    icon: c.getByRole("button", { name: "Save chart" }),
    iconTip: c.locator(".orr-tooltip", { hasText: "Save chart" }),
    text: c.getByRole("button", { name: "Export" }),
    textTip: c.locator(".orr-tooltip", { hasText: "Downloads the chart" }),
  };
}

/** Waits until the label has finished fading in. */
async function settledOpen(tip: Locator) {
  await expect(tip).toBeVisible();
  await tip.evaluate(
    (p) =>
      new Promise<void>((resolve) => {
        const tick = () =>
          getComputedStyle(p).opacity === "1" && p.getAnimations().length === 0
            ? resolve()
            : requestAnimationFrame(tick);
        tick();
      }),
  );
}

const rectOf = (el: Locator) =>
  el.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });

/** A real pointer on the element's center: the tooltip opens after UI SDK's rest delay. */
async function hover(page: Page, el: Locator) {
  await el.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const r = await rectOf(el);
  await page.mouse.move((r.left + r.right) / 2, (r.top + r.bottom) / 2);
}

for (const id of PANELS) {
  test.describe(`panel ${id}: Tooltip`, () => {
    test("the tooltip is in the page from the start, hidden, with the tooltip role", async ({
      page,
    }) => {
      const { iconTip, textTip } = live(page, id);
      await expect(iconTip).toHaveAttribute("role", "tooltip");
      await expect(textTip).toHaveAttribute("role", "tooltip");
      await expect(iconTip).toBeHidden();
      await expect(textTip).toBeHidden();
    });

    test("an icon-only trigger is named by its tooltip; a text trigger is described by it", async ({
      page,
    }) => {
      const { icon, text } = live(page, id);
      await expect(icon).toHaveAccessibleName("Save chart");
      await expect(text).toHaveAccessibleName("Export");
      await expect(text).toHaveAccessibleDescription(
        "Downloads the chart as an SVG file.",
      );
    });

    test("opens when the pointer rests on the trigger, and closes when it leaves", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      await page.mouse.move(2, 2);
      await expect(textTip).toBeHidden();
    });

    test("opens when keyboard focus reaches the trigger; Escape closes it and focus stays on the trigger", async ({
      page,
    }) => {
      const { icon, iconTip } = live(page, id);
      await icon.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(icon).toBeFocused();
      await settledOpen(iconTip);
      await page.keyboard.press("Escape");
      await expect(iconTip).toBeHidden();
      await expect(icon).toBeFocused();
    });

    test("it holds only text: nothing in it can take focus, and Tab goes past it", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await text.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await settledOpen(textTip);
      expect(
        await textTip.evaluate(
          (t) =>
            t.querySelectorAll(
              "a[href], button, input, select, textarea, [tabindex]",
            ).length,
        ),
      ).toBe(0);
      expect(await textTip.evaluate((t) => t.tabIndex)).toBe(-1);
      await page.keyboard.press("Tab");
      expect(
        await textTip.evaluate((t) => t.contains(document.activeElement)),
      ).toBe(false);
    });

    test("opens above the trigger, centered on it, the kit's 4px offset away", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      await expect(textTip).toHaveAttribute("data-side", "top");
      const [t, p] = [await rectOf(text), await rectOf(textTip)];
      expect(t.top - p.bottom).toBeCloseTo(4, 0);
      expect((t.left + t.right) / 2).toBeCloseTo((p.left + p.right) / 2, 0);
    });

    test("the open label stays in its cell, under the panel's brand, and is on top at its center", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      expect(
        await textTip.evaluate((p) => {
          const r = p.getBoundingClientRect();
          return {
            inCell: !!p.closest('[data-cell="rest"]'),
            panel: p.closest("[data-brand]")?.getAttribute("data-panel"),
            onTop: p.contains(
              document.elementFromPoint(
                r.left + r.width / 2,
                r.top + r.height / 2,
              ),
            ),
          };
        }),
      ).toEqual({ inCell: true, panel: id, onTop: true });
    });

    test("drawing: ink, not paper: a --text fill under --page words at 4.5:1 or more, never the trigger's fill, at the control radius, small type", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      const got = await textTip.evaluate((p) => {
        const cs = getComputedStyle(p);
        const trigger = [
          ...p.closest('[data-cell="rest"]')!.querySelectorAll("button"),
        ].find((b) => b.textContent === "Export")!;
        const probe = document.createElement("span");
        probe.style.cssText =
          "background: var(--text); color: var(--page); border: var(--line-width) solid transparent; border-radius: var(--radius-control); box-shadow: 0 0 0 var(--line-width) var(--page); font-size: var(--kit-size-small)";
        p.append(probe);
        const want = getComputedStyle(probe);
        // Any computed color as sRGB bytes.
        const ctx = document
          .createElement("canvas")
          .getContext("2d", { willReadFrequently: true })!;
        const luminance = (color: string) => {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const [hi, lo] = [
          luminance(cs.color),
          luminance(cs.backgroundColor),
        ].sort((x, y) => y - x);
        const out = {
          contrast: (hi + 0.05) / (lo + 0.05),
          drawing: {
            fill: cs.backgroundColor === want.backgroundColor,
            words: cs.color === want.color,
            unlikeTrigger:
              cs.backgroundColor !== getComputedStyle(trigger).backgroundColor,
            border: cs.borderTopColor === want.borderTopColor,
            width: cs.borderTopWidth === want.borderTopWidth,
            radius: cs.borderTopLeftRadius === want.borderTopLeftRadius,
            size: cs.fontSize === want.fontSize,
            ring: cs.boxShadow === want.boxShadow,
          },
        };
        probe.remove();
        return out;
      });
      expect(got.drawing).toEqual({
        fill: true,
        words: true,
        unlikeTrigger: true,
        border: true,
        width: true,
        radius: true,
        size: true,
        ring: true,
      });
      expect(got.contrast).toBeGreaterThanOrEqual(4.5);
    });

    test("focus ring: --ring-width solid --accent on the keyboard-focused trigger", async ({
      page,
    }) => {
      const { text } = live(page, id);
      await text.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(text).toBeFocused();
      expectRing(await focusRing(page, id));
    });

    test("an open tooltip has no axe violation", async ({ page }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      expect(await violations(page, id)).toEqual([]);
    });

    test("right to left: the label reads right to left and stays centered on its trigger", async ({
      page,
    }) => {
      const { cell: c, text, textTip } = live(page, id);
      await c.evaluate((el) => el.setAttribute("dir", "rtl"));
      await hover(page, text);
      await settledOpen(textTip);
      expect(await textTip.evaluate((p) => getComputedStyle(p).direction)).toBe(
        "rtl",
      );
      const [t, p] = [await rectOf(text), await rectOf(textTip)];
      expect((t.left + t.right) / 2).toBeCloseTo((p.left + p.right) / 2, 0);
    });
  });

  test.describe(`panel ${id}: Tooltip at 400px`, () => {
    test.use({ viewport: { width: 400, height: 900 } });

    test("the label stays inside the window with its 8px gutter and wraps instead of overflowing", async ({
      page,
    }) => {
      const { text, textTip } = live(page, id);
      await hover(page, text);
      await settledOpen(textTip);
      const r = await rectOf(textTip);
      expect(r.left).toBeGreaterThanOrEqual(8 - 0.5);
      expect(r.right).toBeLessThanOrEqual(400 - 8 + 0.5);
      expect(
        await textTip.evaluate((p) => p.scrollWidth <= p.clientWidth),
      ).toBe(true);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true);
    });
  });
}

/**
 * What is painted from 6px outside the label's left edge to 2px inside it, read off a screenshot
 * with a primary button laid under the label (which is in the top layer): the primary's fill, the
 * label's, and the strongest contrast any pixel between them reaches against the label's.
 */
async function edgeOverPrimary(page: Page, tip: Locator) {
  await tip.evaluate((t) => {
    const r = t.getBoundingClientRect();
    const under = document.createElement("button");
    under.className = "orr-button";
    under.dataset.variant = "primary";
    under.style.cssText = `position: fixed; pointer-events: none; left: ${r.left - 20}px; top: ${r.top - 20}px; width: ${r.width + 40}px; height: ${r.height + 40}px`;
    t.closest("[data-cell]")!.append(under);
  });
  const r = await rectOf(tip);
  const shot = await page.screenshot({
    clip: {
      x: Math.round(r.left) - 6,
      y: Math.round((r.top + r.bottom) / 2),
      width: 8,
      height: 1,
    },
  });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, 1).data;
    const luminance = Array.from({ length: img.width }, (_, i) => {
      const [red, green, blue] = [0, 1, 2].map((k) => {
        const c = px[i * 4 + k] / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    });
    const ratio = (x: number, y: number) =>
      (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    const label = luminance[img.width - 1];
    return {
      fills: ratio(luminance[0], label),
      ring: Math.max(...luminance.map((l) => ratio(l, label))),
    };
  }, `data:image/png;base64,${shot.toString("base64")}`);
}

for (const id of ["orrery-light", "orrery-dark"]) {
  test(`${id}: over a primary button, the same ink, a ring in --page parts the label from it`, async ({
    page,
  }) => {
    const { text, textTip } = live(page, id);
    await hover(page, text);
    await settledOpen(textTip);
    const edge = await edgeOverPrimary(page, textTip);
    console.log(
      `${id}: primary vs label ${edge.fills.toFixed(2)}:1, ring vs label ${edge.ring.toFixed(2)}:1`,
    );
    expect(edge.fills).toBeLessThan(1.5);
    expect(edge.ring).toBeGreaterThanOrEqual(3);
  });
}

test("forced colors: the clear border is painted, so the label keeps an edge", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  const { text, textTip } = live(page, "orrery-light");
  await hover(page, text);
  await settledOpen(textTip);
  const edge = await textTip.evaluate((p) => {
    const cs = getComputedStyle(p);
    return {
      width: parseFloat(cs.borderTopWidth),
      style: cs.borderTopStyle,
      clear: /^rgba\(.*, 0\)$/.test(cs.borderTopColor),
      sameAsFill: cs.borderTopColor === cs.backgroundColor,
    };
  });
  expect(edge.width).toBeGreaterThanOrEqual(1);
  expect(edge).toMatchObject({
    style: "solid",
    clear: false,
    sameAsFill: false,
  });
});

test.describe("golden example (fixtures/kit-examples.html)", () => {
  test("Tooltip example: the icon button is named by its tooltip and Export is described by its", async ({
    page,
  }) => {
    await page.goto("/fixtures/kit-examples.html");
    const example = page.locator(
      '[data-example="kit/tooltip/Tooltip.example.tsx"]',
    );
    await expect(
      example.getByRole("button", { name: "Save chart" }),
    ).toHaveCount(1);
    await expect(
      example.getByRole("button", { name: "Export" }),
    ).toHaveAccessibleDescription("Downloads the chart as an SVG file.");
  });
});
