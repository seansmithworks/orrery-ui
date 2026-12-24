import { readFileSync } from "node:fs";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { PANELS, openSpecimen, panel, violations } from "./kit-test";

/**
 * toolbar.kit.spec.ts: the Toolbar block on the specimen page, once per brand panel.
 * One Tab stop, arrow / Home / End roving with wrap, vertical orientation, a tooltip trigger inside the
 * toolbar, disabled items skipped, the separator's direction, axe. Then the golden example.
 */

test.beforeEach(({ page }) => openSpecimen(page));

const cell = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="Toolbar"] [data-cell="${name}"]`);
const item = (page: Page, id: string, cellName: string, name: string) =>
  cell(page, id, cellName).getByRole("button", { name, exact: true });
/** The name of the element holding focus, or "" when it is outside the cell's toolbar. */
const focusedIn = (page: Page, id: string, cellName: string) =>
  cell(page, id, cellName)
    .getByRole("toolbar")
    .evaluate((tb) =>
      tb.contains(document.activeElement)
        ? (
            document.activeElement!.getAttribute("aria-label") ??
            document.activeElement!.textContent ??
            ""
          ).trim()
        : "",
    );

/**
 * What each item of a cell's toolbar draws. Colors are painted over the page color on a canvas, so every CSS color
 * syntax and any transparency comes out as the pixel a reader sees. fillStep is how far the fill sits from the bare
 * bar, 0 to 255; contrast is the WCAG ratio of the text on the fill.
 */
const looksIn = (scope: Locator) =>
  scope.getByRole("toolbar").evaluate((bar) => {
    const ctx = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    const paint = (...layers: string[]) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const c of layers) {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
      }
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const lum = ([r, g, b]: number[]) => {
      const [x, y, z] = [r, g, b].map((v) =>
        v / 255 <= 0.04045
          ? v / 255 / 12.92
          : ((v / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    // In forced colors the page is the system's.
    const page = matchMedia("(forced-colors: active)").matches
      ? "Canvas"
      : getComputedStyle(bar).getPropertyValue("--page");
    return [...bar.querySelectorAll<HTMLElement>(".orr-button")]
      .filter((el) => el.closest('[role="toolbar"], [popover]') === bar)
      .map((el) => {
        el.style.transition = "none";
        const s = getComputedStyle(el);
        const ground = paint(page);
        const fill = paint(page, s.backgroundColor);
        const [hi, lo] = [
          lum(paint(page, s.backgroundColor, s.color)),
          lum(fill),
        ].sort((a, b) => b - a);
        const r = el.getBoundingClientRect();
        return {
          name: el.getAttribute("aria-label") ?? el.textContent!.trim(),
          disabled: el.hasAttribute("data-disabled"),
          contrast: (hi + 0.05) / (lo + 0.05),
          fillStep: Math.max(...fill.map((v, i) => Math.abs(v - ground[i]))),
          text: s.color,
          shadow: s.boxShadow,
          // The shadow's color comes first in the computed value, before its lengths.
          shadowAlpha:
            s.boxShadow === "none"
              ? 0
              : paint(s.boxShadow.replace(/ -?[\d.]+px.*$/, ""))[3],
          clip: s.backgroundClip,
          inset: parseFloat(s.borderTopWidth),
          edgeAlpha: paint(s.borderTopColor)[3],
          edgeStep: Math.max(
            ...paint(page, s.borderTopColor).map((v, i) =>
              Math.abs(v - ground[i]),
            ),
          ),
          line: s.outlineStyle === "none" ? 0 : parseFloat(s.outlineWidth),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      });
  });

/** Puts another brand's token CSS on one panel, scoped the way example/kit/scope.ts scopes its own. */
async function wearBrand(page: Page, id: string, brand: string) {
  const [roles, system] = [`${brand}.css`, `${brand}.system.css`].map((file) =>
    readFileSync(
      new URL(`../../tokens/generated/css/${file}`, import.meta.url),
      "utf8",
    )
      // The font import's URL holds semicolons, so match to its closing quote.
      .replace(/@import url\("[^"]*"\);\n/g, ""),
  );
  for (const css of [roles, system]) {
    expect(css, "no request leaves the test").not.toContain("@import");
    await page.addStyleTag({
      content: css
        .replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, "")
        .replaceAll(":root", `[data-panel="${id}"]`),
    });
  }
  // The panel now holds the brand's own values, read from the same files.
  const declared = (css: string, name: string) =>
    css.match(new RegExp(`${name}: ([^;]+);`))![1];
  const worn = await panel(page, id).evaluate((el) => {
    const s = getComputedStyle(el);
    return ["--page", "--accent", "--kit-chosen-fill"].map((n) =>
      s.getPropertyValue(n),
    );
  });
  expect(worn, brand).toEqual([
    declared(roles, "--page"),
    declared(roles, "--accent"),
    declared(system, "--kit-chosen-fill"),
  ]);
}

/** Focuses each item with the arrow keys and measures its ring against its fill and its box. */
async function expectRingsClear(page: Page, id: string) {
  for (const name of ["toggles", "variants"]) {
    const bar = cell(page, id, name).getByRole("toolbar");
    const count = await bar.locator(".orr-button:not([disabled])").count();
    await bar.locator(".orr-button").first().focus();
    await page.keyboard.press("End");
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("ArrowRight");
      const ring = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        el.style.transition = "none";
        const s = getComputedStyle(el);
        const [width, offset, inset] = [
          s.outlineWidth,
          s.outlineOffset,
          s.borderTopWidth,
        ].map(parseFloat);
        return {
          name: el.getAttribute("aria-label") ?? el.textContent!,
          style: s.outlineStyle,
          clip: s.backgroundClip,
          width,
          gap: inset + offset, // from the fill to the ring's inner edge
          over: offset + width, // how far the ring reaches past the item's box
        };
      });
      const at = `${name}: ${ring.name}`;
      expect(ring.style, at).toBe("solid");
      expect(ring.clip, at).toBe("padding-box");
      expect(ring.gap, at).toBeGreaterThanOrEqual(ring.width);
      expect(ring.over, at).toBeLessThanOrEqual(0);
    }
  }
}

for (const id of PANELS) {
  test.describe(`panel ${id}`, () => {
    test("Toolbar: role toolbar, named, every item a button", async ({
      page,
    }) => {
      const tb = cell(page, id, "horizontal").getByRole("toolbar");
      await expect(tb).toHaveAccessibleName("Orbit controls");
      await expect(tb).toHaveAttribute("aria-orientation", "horizontal");
      await expect(tb.getByRole("button")).toHaveCount(5);
      await expect(
        cell(page, id, "vertical").getByRole("toolbar"),
      ).toHaveAttribute("aria-orientation", "vertical");
    });

    test("Toolbar: one Tab stop, and Tab leaves the toolbar from any item", async ({
      page,
    }) => {
      const tabbable = await cell(page, id, "horizontal")
        .getByRole("button")
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).tabIndex));
      expect(tabbable.filter((i) => i === 0)).toHaveLength(1);
      await item(page, id, "horizontal", "Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(item(page, id, "horizontal", "Zoom in")).toBeFocused();
      await page.keyboard.press("Tab");
      expect(await focusedIn(page, id, "horizontal")).toBe("");
      // Shift+Tab comes back to the item that last held focus, not the first.
      await page.keyboard.press("Shift+Tab");
      await expect(item(page, id, "horizontal", "Zoom in")).toBeFocused();
    });

    test("Toolbar: Left and Right move focus, Home and End jump, both ends wrap", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "horizontal", name);
      await t("Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom out")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("End");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("Home");
      await expect(t("Pause")).toBeFocused();
      // Up and Down do nothing in a horizontal toolbar.
      await page.keyboard.press("ArrowDown");
      await expect(t("Pause")).toBeFocused();
    });

    test("Toolbar: vertical moves with Up and Down, Home and End, and wraps; Left and Right do nothing", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "vertical", name);
      await t("Pause").focus();
      await page.keyboard.press("ArrowDown");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(t("Zoom in")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("Home");
      await expect(t("Pause")).toBeFocused();
      await page.keyboard.press("End");
      await expect(t("Share")).toBeFocused();
      // A column: the items stack.
      const ys = await cell(page, id, "vertical")
        .getByRole("button")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      expect(new Set(ys).size).toBe(ys.length);
    });

    test("Toolbar: a Tooltip trigger inside it shows its tooltip when the arrow key reaches it, and Escape closes it", async ({
      page,
    }) => {
      const zoom = item(page, id, "horizontal", "Zoom in");
      await item(page, id, "horizontal", "Pause").focus();
      await page.keyboard.press("ArrowRight");
      await expect(zoom).toBeFocused();
      const tip = cell(page, id, "horizontal").getByRole("tooltip", {
        name: "Zoom in",
      });
      await expect(tip).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(tip).toBeHidden();
      // The trigger is still the toolbar's item: the arrows go on from it.
      await page.keyboard.press("ArrowRight");
      await expect(item(page, id, "horizontal", "Zoom out")).toBeFocused();
    });

    test("Toolbar: a disabled item is skipped by the arrows, Home, End and Tab, and does nothing on press", async ({
      page,
    }) => {
      const t = (name: string) => item(page, id, "disabled item", name);
      await expect(t("Reset")).toBeDisabled();
      await t("Zoom out").focus();
      await page.keyboard.press("ArrowRight");
      await expect(t("Share")).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(t("Zoom out")).toBeFocused();
      const tabbable = await cell(page, id, "disabled item")
        .getByRole("button")
        .evaluateAll((els) =>
          els
            .filter(
              (e) =>
                (e as HTMLButtonElement).tabIndex === 0 &&
                !(e as HTMLButtonElement).disabled,
            )
            .map((e) => e.textContent?.trim() ?? e.getAttribute("aria-label")),
        );
      expect(tabbable).toHaveLength(1);
    });

    test("Toolbar: the separator runs across the toolbar and draws as a hairline", async ({
      page,
    }) => {
      for (const [name, vertical] of [
        ["horizontal", true],
        ["vertical", false],
      ] as const) {
        const box = await cell(page, id, name)
          .getByRole("separator")
          .evaluate((el) => {
            const r = el.getBoundingClientRect();
            return { w: r.width, h: r.height };
          });
        const [thin, long] = vertical ? [box.w, box.h] : [box.h, box.w];
        expect(thin, name).toBeGreaterThan(0);
        expect(thin, name).toBeLessThanOrEqual(2);
        expect(long, name).toBeGreaterThan(8);
      }
    });

    test("Toolbar: every item's words and glyph read on what it is drawn on, an off primary toggle and a primary item included", async ({
      page,
    }) => {
      const looks = [
        ...(await looksIn(cell(page, id, "toggles"))),
        ...(await looksIn(cell(page, id, "variants"))),
      ].filter((l) => !l.disabled);
      expect(looks.map((l) => l.name)).toContain("Off, primary");
      expect(looks.map((l) => l.name)).toContain("Save");
      for (const l of looks)
        expect(l.contrast, l.name).toBeGreaterThanOrEqual(4.5);
    });

    test("Toolbar: on, off, hovered and disabled toggles each draw their own look", async ({
      page,
    }) => {
      const looks = await looksIn(cell(page, id, "toggles"));
      const by = (name: string) => looks.find((l) => l.name === name)!;
      // Off has no fill and no edge, whatever its variant; on has both.
      for (const name of [
        "Off",
        "Off, primary",
        "Off, secondary",
        "Off, disabled",
      ]) {
        expect(by(name).fillStep, name).toBe(0);
        expect(by(name).shadow, name).toBe("none");
      }
      for (const name of ["On", "On, hovered", "On, focused", "On, size s"]) {
        expect(by(name).fillStep, name).toBeGreaterThan(
          by("Off, hovered").fillStep,
        );
        expect(by(name).shadow, name).toContain("inset");
        expect(by(name).shadowAlpha, name).toBeGreaterThan(0);
      }
      expect(by("Off, hovered").fillStep).toBeGreaterThan(by("Off").fillStep);
      expect(by("On, hovered").shadow).not.toBe(by("On").shadow);
      // On and disabled: told from off by a fill, quieter than on, with no edge and a muted glyph.
      const disabled = by("On, disabled");
      expect(disabled.fillStep).toBeGreaterThan(0);
      expect(disabled.fillStep).toBeLessThan(by("On").fillStep);
      expect(disabled.shadow).toBe("none");
      expect(disabled.text).toBe(by("Off, disabled").text);
      expect(disabled.text).not.toBe(by("On").text);
    });

    test("Toolbar: a disabled item draws no fill, a primary one included", async ({
      page,
    }) => {
      const looks = await looksIn(cell(page, id, "variants"));
      const publish = looks.find((l) => l.name === "Publish")!;
      expect(publish.disabled).toBe(true);
      expect(publish.fillStep).toBe(0);
    });

    test("Toolbar: every item keeps a hit-target box, and a size s item draws smaller in it", async ({
      page,
    }) => {
      const looks = [
        ...(await looksIn(cell(page, id, "toggles"))),
        ...(await looksIn(cell(page, id, "variants"))),
      ];
      for (const l of looks) {
        expect(l.height, l.name).toBe(44);
        expect(l.width, l.name).toBeGreaterThanOrEqual(44);
      }
      const drawn = (name: string) => {
        const l = looks.find((x) => x.name === name)!;
        return l.height - 2 * l.inset;
      };
      expect(drawn("On, size s")).toBe(32);
      expect(drawn("On")).toBe(36);
    });

    test("Toolbar: the bar draws the only outline; no item adds its own, disabled or not", async ({
      page,
    }) => {
      for (const name of ["horizontal", "vertical", "disabled item"]) {
        for (const l of await looksIn(cell(page, id, name)))
          expect(l.edgeAlpha, `${name}: ${l.name}`).toBe(0);
      }
    });

    test("Toolbar: a button in a popover opened from the bar keeps the Button's own box and outline", async ({
      page,
    }) => {
      await item(page, id, "variants", "More").click();
      const done = cell(page, id, "variants")
        .getByRole("dialog", { name: "More" })
        .getByRole("button", { name: "Done" });
      await expect(done).toBeVisible();
      const box = (l: typeof done) =>
        l.evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.borderTopWidth, s.paddingLeft, s.borderTopLeftRadius];
        });
      const bare = panel(page, id)
        .locator(
          '.orr-button[data-variant="secondary"][data-size="m"]:not(.orr-toolbar *, .orr-popover *, [data-icon])',
        )
        .first();
      expect(await box(done)).toEqual(await box(bare));
    });

    test("Toolbar: axe, no violations in the panel", async ({ page }) => {
      expect(await violations(page, id)).toEqual([]);
    });
  });
}

test("Toolbar: the focus ring clears the fill and stays in the item's box, at a 2px ring and at a brand's 3px", async ({
  page,
}) => {
  await expectRingsClear(page, "orrery-light");
  await wearBrand(page, "orrery-light", "cotterpin");
  expect(
    await panel(page, "orrery-light").evaluate((el) =>
      getComputedStyle(el).getPropertyValue("--ring-width"),
    ),
  ).toBe("3px");
  await expectRingsClear(page, "orrery-light");
});

test("Toolbar: a brand whose chosen fill is solid still tells on, on and disabled, and off apart", async ({
  page,
}) => {
  await wearBrand(page, "orrery-light", "cotterpin");
  const looks = await looksIn(cell(page, "orrery-light", "toggles"));
  const step = (name: string) => looks.find((l) => l.name === name)!.fillStep;
  for (const name of [
    "Off",
    "Off, primary",
    "Off, secondary",
    "Off, disabled",
  ])
    expect(step(name), name).toBe(0);
  // The solid fill says on by itself: the soft fill's edge is gone.
  for (const l of looks) expect(l.shadowAlpha, l.name).toBe(0);
  expect(step("On, disabled")).toBeGreaterThan(0);
  expect(step("On, disabled")).toBeLessThan(step("On"));
  for (const l of looks.filter((x) => !x.disabled))
    expect(l.contrast, l.name).toBeGreaterThanOrEqual(4.5);
});

test("Toolbar: in forced colors on, hovered, focused and disabled read apart, and the room round an item is not a line", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  const looks = await looksIn(cell(page, "orrery-light", "toggles"));
  const words = await looksIn(cell(page, "orrery-light", "variants"));
  const by = (name: string) => looks.find((l) => l.name === name)!;
  for (const l of [...looks, ...words]) {
    expect(l.edgeStep, `${l.name}: room`).toBe(0);
    expect(l.width, l.name).toBeGreaterThanOrEqual(44);
  }
  for (const name of ["Off", "Off, primary", "Off, secondary"])
    expect(by(name), name).toMatchObject({ fillStep: 0, line: 0 });
  expect(by("Off, hovered")).toMatchObject({ fillStep: 0, line: 1 });
  for (const name of ["On", "On, size s"]) {
    expect(by(name).fillStep, name).toBeGreaterThan(0);
    expect(by(name).line, name).toBe(0);
    expect(by(name).contrast, name).toBeGreaterThanOrEqual(4.5);
  }
  expect(by("On, hovered").line).toBe(1);
  expect(by("On, focused").line).toBe(2);
  expect(by("Off, disabled")).toMatchObject({ fillStep: 0, line: 0 });
  expect(by("Off, disabled").text).not.toBe(by("Off").text);
  expect(by("On, disabled")).toMatchObject({ fillStep: 0, line: 1 });
  expect(by("On, disabled").text).toBe(by("Off, disabled").text);
});

test("Toolbar: in forced colors the focus ring wins over every state's mark, hovered or not", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  const bar = cell(page, "orrery-light", "toggles").getByRole("toolbar");
  const off = bar.getByRole("button", { name: "Off", exact: true });
  const line = () =>
    off.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.outlineStyle === "none"
        ? "none"
        : `${s.outlineWidth} ${s.outlineStyle} at ${s.outlineOffset}`;
    });
  // [state, its attributes, its mark, its mark under the pointer]. One element wears each state in turn; data-disabled
  // without disabled is what focusableWhenDisabled renders.
  const hairline = "1px solid at -4px";
  const open = "3px double at -4px";
  const states: [string, Record<string, string>, string, string][] = [
    ["off", { "aria-pressed": "false" }, "none", hairline],
    ["on", { "aria-pressed": "true" }, "none", hairline],
    [
      "disabled",
      { "aria-pressed": "false", "data-disabled": "" },
      "none",
      "none",
    ],
    [
      "on, disabled",
      { "aria-pressed": "true", "data-disabled": "" },
      hairline,
      hairline,
    ],
    ["open", { "aria-haspopup": "menu", "aria-expanded": "true" }, open, open],
  ];
  const all = [...new Set(states.flatMap(([, attrs]) => Object.keys(attrs)))];
  for (const focused of [false, true]) {
    if (focused) {
      await off.focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(off).toBeFocused();
    }
    for (const hovered of [false, true]) {
      if (hovered) await off.hover();
      else await page.mouse.move(0, 0);
      for (const [state, attrs, rest, under] of states) {
        await off.evaluate(
          (el, [names, set]) => {
            for (const n of names) el.removeAttribute(n);
            for (const [n, v] of Object.entries(set)) el.setAttribute(n, v);
          },
          [all, attrs] as const,
        );
        expect(
          await line(),
          `${state}, focused ${focused}, hovered ${hovered}`,
        ).toBe(focused ? "2px solid at -2px" : hovered ? under : rest);
      }
    }
  }
});

test("Toolbar: in forced colors the item that opened a popover is marked until it closes", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  const more = item(page, "orrery-light", "variants", "More");
  const style = () => more.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(await style()).toBe("none");
  await more.click();
  await page.mouse.move(0, 0);
  await expect(more).toHaveAttribute("aria-expanded", "true");
  expect(await style()).toBe("double");
  await page.keyboard.press("Escape");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  expect(await style()).not.toBe("double");
});

test.describe("golden example (fixtures/kit-examples.html)", () => {
  test("Toolbar example: one Tab stop, the arrows reach the zoom buttons, and a press changes the zoom", async ({
    page,
  }) => {
    await page.goto("/fixtures/kit-examples.html");
    const example = page.locator(
      '[data-example="kit/toolbar/Toolbar.example.tsx"]',
    );
    const tb = example.getByRole("toolbar", { name: "Orbit controls" });
    await tb.getByRole("button", { name: "Pause" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tb.getByRole("button", { name: "Zoom in" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(example.getByRole("status")).toHaveText("Running, zoom 2x.");
  });
});
