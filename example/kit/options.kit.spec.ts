import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * options.kit.spec.ts: the opt-in kit options on example/fixtures/kit-options.html, once per brand panel (orrery and
 * riot, light). Each option sits beside its default in [data-option="<name>"], cells [data-cell="default"|"new"].
 *
 *  - size s (Input, Select.Trigger, Button): draws --space-32, answers presses over --hit-target-min each way.
 *  - Textarea bare: no border, fill or padding; keeps the focus ring, at 3:1 on the field and the page.
 *  - Chip shape: --kit-radius-chip, default --radius-round; a scope that sets it changes only the chip.
 *  - TabBar: nav landmark, links, one aria-current="page", selected roles, safe-area padding, hit areas, Tab order.
 *  - Hero, tracking and display face: the tokens resolve in each brand.
 *  - Radio.Group horizontal: one row, aria-orientation, arrow keys, hit areas apart.
 *  - Switch placement end: the switch right of its text, the description under the text and below the switch.
 *  - Switch locked: on look kept, aria-readonly, focusable, presses and keys ignored, lock drawn.
 *  - axe on both panels.
 */

const PANELS = ["orrery", "riot"] as const;

test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto("/fixtures/kit-options.html");
  await expect(page.locator('[data-panel="riot"] .orr-tabbar')).toBeVisible();
});

const option = (page: Page, id: string, name: string, cell: string) =>
  page.locator(
    `[data-panel="${id}"] [data-option="${name}"] [data-cell="${cell}"]`,
  );

/** WCAG 2.2 contrast ratio of two computed rgb() colors. */
function contrast(a: string, b: string) {
  const lum = (c: string) => {
    const [r, g, bl] = c
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map((x) => {
        const v = Number(x) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A custom property of the panel, resolved to px through a probe. */
const tokenPx = (page: Page, id: string, prop: string) =>
  page.evaluate(
    ([id, prop]) => {
      const probe = document.createElement("div");
      probe.style.height = `var(${prop})`;
      document.querySelector(`[data-panel="${id}"]`)!.append(probe);
      const px = parseFloat(getComputedStyle(probe).height);
      probe.remove();
      return px;
    },
    [id, prop],
  );

/** A color-mix() computes to color(srgb ...); the same color as the rgb() a role computes to. */
const asRgb = (color: string) => {
  const m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(color);
  return m
    ? `rgb(${m
        .slice(1)
        .map((v) => Math.round(Number(v) * 255))
        .join(", ")})`
    : color;
};
/** A color role of the panel, as the computed color. */
const cssColor = (page: Page, id: string, value: string) =>
  page.evaluate(
    ([id, value]) => {
      const probe = document.createElement("span");
      probe.style.color = value;
      document.querySelector(`[data-panel="${id}"]`)!.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    },
    [id, value],
  );
const roleColor = (page: Page, id: string, role: string) =>
  cssColor(page, id, `var(--${role})`);
/** The chosen fill of kit/control.css: the brand's share of the selected role. */
const CHOSEN =
  "color-mix(in srgb, var(--selected) calc(var(--kit-chosen-fill) * 100%), transparent)";
/** The mark on it: the text role on a tint, the on-selected mark on the solid fill. */
const CHOSEN_MARK =
  "color-mix(in srgb, var(--on-selected) clamp(0%, calc((var(--kit-chosen-fill) - 0.5) * 100000%), 100%), var(--text))";

/**
 * In-page: how far presses through the element's center reach, each way, counting only the element (and its
 * pseudo-elements and children). The same probe as kit-text.spec.ts: everything else is made unpressable first.
 */
async function hitArea(el: Locator) {
  return el.evaluate((node) => {
    const doc = node.ownerDocument;
    const style = doc.createElement("style");
    style.textContent =
      "html[data-hit-probe] * { pointer-events: none !important; }" +
      "html[data-hit-probe] [data-hit-probe], html[data-hit-probe] [data-hit-probe] *, " +
      "html[data-hit-probe] [data-hit-probe]::before, html[data-hit-probe] [data-hit-probe]::after { pointer-events: auto !important; }";
    doc.head.append(style);
    doc.documentElement.setAttribute("data-hit-probe", "");
    node.setAttribute("data-hit-probe", "");
    node.scrollIntoView({ block: "center", inline: "center" });
    const r = node.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hits = (x: number, y: number) => {
      const h = doc.elementFromPoint(x, y);
      return !!h && (h === node || node.contains(h));
    };
    const reach = (dx: number, dy: number) => {
      let d = 0;
      while (d < 200 && hits(cx + dx * (d + 0.5), cy + dy * (d + 0.5)))
        d += 0.5;
      return d;
    };
    const out = {
      width: reach(-1, 0) + reach(1, 0) + 1,
      height: reach(0, -1) + reach(0, 1) + 1,
    };
    node.removeAttribute("data-hit-probe");
    doc.documentElement.removeAttribute("data-hit-probe");
    style.remove();
    return out;
  });
}

/** The drawn height: the box, less the transparent block borders a size s Input draws inside. */
const drawnHeight = (el: Locator) =>
  el.evaluate((node) => {
    const cs = getComputedStyle(node);
    if (!node.matches('.orr-input[data-size="s"]'))
      return node.getBoundingClientRect().height;
    const clear = (side: "top" | "bottom") =>
      cs.getPropertyValue(`border-${side}-color`) === "rgba(0, 0, 0, 0)"
        ? parseFloat(cs.getPropertyValue(`border-${side}-width`))
        : 0;
    return node.getBoundingClientRect().height - clear("top") - clear("bottom");
  });

for (const id of PANELS) {
  test.describe(id, () => {
    test("size s: Input, Select.Trigger and Button draw --space-32 and keep a --hit-target-min hit area; size m draws --kit-control-height", async ({
      page,
    }) => {
      const hit = await tokenPx(page, id, "--hit-target-min");
      const dense = await tokenPx(page, id, "--space-32");
      expect(hit).toBeGreaterThanOrEqual(44);
      for (const [cell, drawn] of [
        ["default", await tokenPx(page, id, "--kit-control-height")],
        ["new", dense],
      ] as const) {
        const row = option(page, id, "dense", cell);
        const controls = [
          row.locator(".orr-input"),
          row.locator(".orr-select"),
          row.locator(".orr-button"),
        ];
        for (const c of controls) {
          await expect(c).toBeVisible();
          expect(await drawnHeight(c)).toBeCloseTo(drawn, 0);
          const area = await hitArea(c);
          // Each reach stops half a pixel inside the edge it finds, so a box exactly at the floor measures min - 1.
          expect(area.height).toBeGreaterThanOrEqual(hit - 1);
          expect(area.width).toBeGreaterThanOrEqual(hit - 1);
        }
      }
      // A press on the input's reach, above its drawn box, focuses it.
      const input = option(page, id, "dense", "new").locator(".orr-input");
      const box = (await input.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + 2);
      await expect(input).toBeFocused();
    });

    test("size s Input: the stroke is an inset ring that firms on hover, and the focus ring hugs the drawn box", async ({
      page,
    }) => {
      const input = option(page, id, "dense", "new").locator(".orr-input");
      const rest = await input.evaluate((n) => getComputedStyle(n).boxShadow);
      expect(rest).toContain("inset");
      expect(rest).toContain(await roleColor(page, id, "field-border"));
      await input.hover();
      await expect
        .poll(() => input.evaluate((n) => getComputedStyle(n).boxShadow))
        .toContain(await roleColor(page, id, "text"));
      await input.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const ring = await input.evaluate((n) => {
        const cs = getComputedStyle(n);
        return {
          width: cs.outlineWidth,
          style: cs.outlineStyle,
          color: cs.outlineColor,
          offset: parseFloat(cs.outlineOffset),
          border: parseFloat(cs.borderTopWidth),
          ringWidth: getComputedStyle(n.closest("[data-brand]")!)
            .getPropertyValue("--ring-width")
            .trim(),
        };
      });
      expect(ring.style).toBe("solid");
      expect(ring.width).toBe(ring.ringWidth);
      expect(ring.color).toBe(await roleColor(page, id, "accent"));
      // The ring sits --ring-width outside the drawn box: the offset pulls it back over the transparent reach.
      expect(ring.offset + ring.border).toBeCloseTo(
        parseFloat(ring.ringWidth),
        1,
      );
    });

    test("Textarea bare: no border, fill or padding, and the keyboard focus ring stays, at 3:1 on the field and the page", async ({
      page,
    }) => {
      const framed = option(page, id, "bare", "default").locator(
        ".orr-textarea",
      );
      const bare = option(page, id, "bare", "new").locator(".orr-textarea");
      const look = (l: Locator) =>
        l.evaluate((n) => {
          const cs = getComputedStyle(n);
          return {
            border: cs.borderTopWidth,
            fill: cs.backgroundColor,
            padding: cs.paddingTop,
            resize: cs.resize,
          };
        });
      expect(await look(framed)).not.toMatchObject({ border: "0px" });
      expect(await look(bare)).toEqual({
        border: "0px",
        fill: "rgba(0, 0, 0, 0)",
        padding: "0px",
        resize: "none",
      });
      await bare.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(bare).toBeFocused();
      const ring = await bare.evaluate((n) => ({
        style: getComputedStyle(n).outlineStyle,
        color: getComputedStyle(n).outlineColor,
      }));
      expect(ring.style).toBe("solid");
      expect(ring.color).toBe(await roleColor(page, id, "accent"));
      // With no border or fill of its own, the ring reads against what a composer puts behind it: the field fill or the page.
      for (const ground of ["field", "page"])
        expect(
          contrast(ring.color, await roleColor(page, id, ground)),
        ).toBeGreaterThanOrEqual(3);
    });

    test("Chip shape: --kit-radius-chip defaults to --radius-round, and a scope that sets it changes the chip only", async ({
      page,
    }) => {
      const radius = (l: Locator) =>
        l.first().evaluate((n) => getComputedStyle(n).borderTopLeftRadius);
      const round = await tokenPx(page, id, "--radius-round");
      const tick = await tokenPx(page, id, "--radius-tick");
      expect(
        parseFloat(
          await radius(
            option(page, id, "chip", "default").locator(".orr-chip"),
          ),
        ),
      ).toBe(round);
      expect(
        parseFloat(
          await radius(option(page, id, "chip", "new").locator(".orr-chip")),
        ),
      ).toBe(tick);
    });

    test("TabBar: a named nav of links, one current, the chosen fill on its icon, safe-area padding, 44px hit areas, Tab order", async ({
      page,
    }) => {
      const nav = page.getByRole("navigation", { name: `Main ${id}` });
      await expect(nav).toBeVisible();
      const links = nav.getByRole("link");
      await expect(links).toHaveText(["Home", "Activity", "Settings"]);
      await expect(nav.locator('[aria-current="page"]')).toHaveText("Activity");
      await expect(nav.locator("[aria-current]")).toHaveCount(1);

      const icon = nav.locator('[aria-current="page"] .orr-tabbar__icon');
      expect(
        await icon.evaluate((n) => getComputedStyle(n).backgroundColor),
      ).toBe(await cssColor(page, id, CHOSEN));
      expect(asRgb(await icon.evaluate((n) => getComputedStyle(n).color))).toBe(
        asRgb(await cssColor(page, id, CHOSEN_MARK)),
      );
      expect(
        await nav
          .locator(".orr-tabbar__item:not([aria-current])")
          .first()
          .evaluate((n) => getComputedStyle(n).color),
      ).toBe(await roleColor(page, id, "text-muted"));

      // The bar pads itself by the safe-area insets (0 on a desktop browser, so the declared rule is read).
      const declared = await page.evaluate(() => {
        const rules: string[] = [];
        const walk = (list: CSSRuleList) => {
          for (const r of list) {
            if ("cssRules" in r && (r as CSSGroupingRule).cssRules)
              walk((r as CSSGroupingRule).cssRules);
            if (r instanceof CSSStyleRule && r.selectorText === ".orr-tabbar")
              rules.push(r.cssText);
          }
        };
        for (const s of document.styleSheets) {
          // A cross-origin sheet (the brand font link) refuses its rules.
          try {
            walk(s.cssRules);
          } catch {
            continue;
          }
        }
        return rules.join("\n");
      });
      expect(declared).toContain("env(safe-area-inset-bottom)");

      const hit = await tokenPx(page, id, "--hit-target-min");
      for (let i = 0; i < 3; i++) {
        const area = await hitArea(links.nth(i));
        expect(area.height).toBeGreaterThanOrEqual(hit - 1);
        expect(area.width).toBeGreaterThanOrEqual(hit - 1);
      }

      await links.first().focus();
      await page.keyboard.press("Tab");
      await expect(links.nth(1)).toBeFocused();
      expect(
        await links.nth(1).evaluate((n) => getComputedStyle(n).outlineStyle),
      ).toBe("solid");
    });

    test("hero, tracking and display face: the new tokens resolve in the brand", async ({
      page,
    }) => {
      const hero = option(page, id, "hero", "new").locator(".opt-hero");
      expect(await hero.evaluate((n) => getComputedStyle(n).fontSize)).toBe(
        `${await tokenPx(page, id, "--type-size-80")}px`,
      );
      const spacing = (cls: string) =>
        option(page, id, "tracking", "new")
          .locator(cls)
          .evaluate(
            (n) =>
              parseFloat(getComputedStyle(n).letterSpacing) /
              parseFloat(getComputedStyle(n).fontSize),
          );
      expect(await spacing(".opt-track--tight")).toBeCloseTo(-0.02, 3);
      expect(await spacing(".opt-track--wide")).toBeCloseTo(0.08, 3);
      expect(
        await option(page, id, "tracking", "new")
          .locator(".opt-track--normal")
          .evaluate((n) => getComputedStyle(n).letterSpacing),
        // Chromium computes a zero letter-spacing as normal.
      ).toMatch(/^(normal|0px)$/);

      const face = await option(page, id, "face", "new")
        .locator(".opt-face--display")
        .evaluate((n) => getComputedStyle(n).fontFamily);
      const sans = await option(page, id, "face", "default")
        .locator(".opt-face--sans")
        .evaluate((n) => getComputedStyle(n).fontFamily);
      if (id === "orrery") expect(face).toBe(sans);
      else expect(face).toContain("Archivo Black");
    });

    test("Radio.Group horizontal: one row, aria-orientation horizontal, arrow keys choose, hit areas apart", async ({
      page,
    }) => {
      const stack = option(page, id, "radio", "default").getByRole(
        "radiogroup",
      );
      const row = option(page, id, "radio", "new").getByRole("radiogroup");
      await expect(row).toHaveAttribute("aria-orientation", "horizontal");
      expect(await stack.getAttribute("aria-orientation")).toBeNull();
      const tops = await row
        .locator(".orr-radio")
        .evaluateAll((els) =>
          els.map((e) => Math.round(e.getBoundingClientRect().top)),
        );
      expect(new Set(tops).size).toBe(1);
      const stackTops = await stack
        .locator(".orr-radio")
        .evaluateAll((els) =>
          els.map((e) => Math.round(e.getBoundingClientRect().top)),
        );
      expect(new Set(stackTops).size).toBe(3);

      const hit = await tokenPx(page, id, "--hit-target-min");
      const rings = row.locator(".orr-radio");
      const centers: number[] = [];
      for (let i = 0; i < 3; i++) {
        const area = await hitArea(rings.nth(i));
        expect(area.width).toBeGreaterThanOrEqual(hit - 1);
        expect(area.height).toBeGreaterThanOrEqual(hit - 1);
        const b = (await rings.nth(i).boundingBox())!;
        centers.push(b.x + b.width / 2);
      }
      for (let i = 1; i < 3; i++)
        expect(centers[i] - centers[i - 1]).toBeGreaterThanOrEqual(hit);

      await row.getByRole("radio", { name: "Auto" }).focus();
      await page.keyboard.press("ArrowLeft");
      await expect(row.getByRole("radio", { name: "Dark" })).toBeChecked();
      await page.keyboard.press("ArrowRight");
      await expect(row.getByRole("radio", { name: "Auto" })).toBeChecked();
    });

    test("Switch placement end: the switch sits right of its text, the description under the text and below the switch, and the text still toggles it", async ({
      page,
    }) => {
      const cell = option(page, id, "trailing", "new");
      const sw = cell.getByRole("switch", { name: "Weekly digest" });
      const label = cell.locator(".orr-field__label");
      const desc = cell.locator(".orr-field__description");
      const s = (await sw.boundingBox())!;
      const l = (await label.boundingBox())!;
      const d = (await desc.boundingBox())!;
      expect(Math.round(s.x + s.width)).toBe(Math.round(l.x + l.width));
      expect(Math.round(d.x)).toBe(Math.round(l.x));
      expect(d.y).toBeGreaterThanOrEqual(s.y + s.height);
      await expect(sw).toHaveAttribute("aria-checked", "true");
      // Press the text at the label's start edge, well clear of the switch and its hit area.
      await label.click({ position: { x: 8, y: l.height / 2 } });
      await expect(sw).toHaveAttribute("aria-checked", "false");
      // The default still leads: the switch is left of its text.
      const lead = option(page, id, "trailing", "default");
      const ls = (await lead.getByRole("switch").boundingBox())!;
      expect(Math.round(ls.x)).toBe(
        Math.round((await lead.locator(".orr-field__label").boundingBox())!.x),
      );
    });

    test("Switch locked: keeps the on look, is announced read-only, stays focusable, and ignores presses and keys", async ({
      page,
    }) => {
      const sw = option(page, id, "locked", "new").getByRole("switch", {
        name: "Single sign-on",
      });
      await expect(sw).toHaveAttribute("aria-readonly", "true");
      await expect(sw).toHaveAttribute("aria-checked", "true");
      await expect(sw).not.toHaveAttribute("aria-disabled", "true");
      await expect(sw.locator(".orr-switch__lock")).toBeVisible();
      expect(
        await sw.evaluate((n) => getComputedStyle(n).backgroundColor),
      ).toBe(await roleColor(page, id, "selected"));
      expect(await sw.evaluate((n) => getComputedStyle(n).cursor)).toBe(
        "default",
      );

      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "true");
      await sw.focus();
      await expect(sw).toBeFocused();
      await page.keyboard.press("Space");
      await page.keyboard.press("Enter");
      await expect(sw).toHaveAttribute("aria-checked", "true");
    });

    test("axe: no WCAG 2.2 AA violation in the panel", async ({ page }) => {
      const result = await new AxeBuilder({ page })
        .include(`[data-panel="${id}"]`)
        .withTags(TAGS)
        .analyze();
      expect(
        result.violations.map(
          (v) =>
            `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
        ),
      ).toEqual([]);
    });
  });
}
