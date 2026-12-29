import { test, expect, type Page } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * ground.kit.spec.ts: parts on a solid block of the accent (data-ground="accent"), in every brand folder and mode.
 * Everything is read from what the browser computes, over what is really behind it: each background between the element
 * and the page is laid down in turn. Hover and press are a real pointer's, and focus is a real Tab key's.
 */

const BRANDS = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../tokens/brands",
);
const LOOKS = readdirSync(BRANDS)
  .filter((b) => existsSync(resolve(BRANDS, b, "brand.tokens.json")))
  .flatMap((brand) =>
    readdirSync(resolve(BRANDS, brand, "modes")).map((f) => ({
      brand,
      theme: f.replace(".tokens.json", ""),
    })),
  );

async function open(
  page: Page,
  { brand, theme }: { brand: string; theme: string },
  view: string,
  on = "accent",
) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    `/fixtures/kit-ground.html?brand=${brand}&theme=${theme}&view=${view}&on=${on}`,
  );
  await page.getByTestId("ground").waitFor();
}

/** In the page: reads painted colors. Installed once per load. */
function install() {
  const px = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  })!;
  /** The colors laid over each other, first at the back, as one opaque color. */
  const paint = (colors: string[]) => {
    px.fillStyle = "#fff";
    px.fillRect(0, 0, 1, 1);
    for (const c of colors) {
      px.fillStyle = c;
      px.fillRect(0, 0, 1, 1);
    }
    return [...px.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  /** Every background from the page up to and with the element. */
  const under = (el: Element | null) => {
    const stack: string[] = [];
    for (let e = el; e; e = e.parentElement)
      stack.unshift(getComputedStyle(e).backgroundColor);
    return stack;
  };
  const light = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (stack: string[], color: string) => {
    const [a, b] = [paint([...stack, color]), paint(stack)].map(light);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  /** The element's own words, each run in its own color, against what it is on. Words that are off are exempt (WCAG 1.4.3). */
  const words = (root: Element) =>
    [root, ...root.querySelectorAll("*")].flatMap((el) => {
      if (el.closest("[data-disabled], [disabled], [hidden]")) return [];
      const s = getComputedStyle(el);
      const out: { what: string; ratio: number }[] = [];
      const say = (what: string, color: string) =>
        out.push({
          what: `${what} ${el.className || el.tagName} in ${el.closest("[data-case]")?.getAttribute("data-case")}`,
          ratio: contrast(under(el), color),
        });
      if (
        [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim())
      )
        say("words", s.color);
      if (el.matches("svg")) say("icon", s.color);
      // Not the native input behind a checkbox, a switch or a number, whose value is never drawn.
      if (
        el.matches(
          "textarea, input:not([type=checkbox], [type=radio], [type=hidden])",
        )
      ) {
        const field = el as HTMLInputElement;
        if (field.value) say("typed", s.color);
        else if (field.placeholder)
          say("placeholder", getComputedStyle(el, "::placeholder").color);
      }
      return out;
    });
  /** A control's edge against both sides of it, or its fill against the outside when it is filled. */
  const edge = (el: Element) => {
    const s = getComputedStyle(el);
    const out = under(el.parentElement);
    // The line it draws: round it, under it in a brand whose fields are lines to write on, or an inset shadow where a
    // short field keeps clear borders for its press area.
    const clear = (color: string) => /^transparent$|^rgba\(.*, 0\)$|\/ 0\)$/.test(color);
    const side = (["Top", "Bottom"] as const).find(
      (at) => parseFloat(s[`border${at}Width`]) && !clear(s[`border${at}Color`]),
    );
    const line = side
      ? s[`border${side}Color`]
      : (/^(\w+\([^)]*\)).* inset$/.exec(s.boxShadow)?.[1] ?? "transparent");
    const outside = Math.max(
      contrast(out, line),
      contrast(out, s.backgroundColor),
    );
    const isFill =
      contrast(out, s.backgroundColor) >= contrast(out, line) - 0.01;
    return isFill ? outside : Math.min(outside, contrast(under(el), line));
  };
  Object.assign(window, { ground: { paint, under, contrast, words, edge } });
}
type Reader = {
  paint: (colors: string[]) => number[];
  under: (el: Element | null) => string[];
  contrast: (stack: string[], color: string) => number;
  words: (root: Element) => { what: string; ratio: number }[];
  edge: (el: Element) => number;
};
declare global {
  interface Window {
    ground: Reader;
  }
}

/** Everything that takes a press on the states page, and a table's rows, which fill under the pointer. */
const PRESSED =
  ":is(.orr-button, .orr-chip, .orr-tabs__tab, .orr-row__main, .orr-table__body .orr-table__row, .orr-select, .orr-input, .orr-textarea, .orr-checkbox, .orr-radio, .orr-switch):not([data-disabled], [disabled])";
/** Controls whose edge says where they are. A button of words is said by its words, and so is a chosen chip: there, as on
    the page, the brand's soft fill is what says chosen. */
const EDGED =
  ":is(.orr-input, .orr-textarea:not([data-bare]), .orr-select, .orr-checkbox, .orr-radio, .orr-switch, .orr-number__group, .orr-composer__box, .orr-button[data-variant='primary'], .orr-chip[data-selectable]:not([data-pressed])):not([data-disabled], [disabled], .orr-number__control)";

for (const look of LOOKS) {
  const name = `${look.brand} ${look.theme}`;

  test(`ground, ${name}: words read at 4.5:1 and edges at 3:1, at rest, under the pointer and pressed`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await open(page, look, "states");
    await page.evaluate(install);
    const low: string[] = [];
    const read = async (state: string, at?: number) =>
      low.push(
        ...(await page.evaluate(
          ([state, at, pressed, edged]) => {
            const { words, edge } = window.ground;
            const root = document.querySelector('[data-testid="ground"]')!;
            const one = at === null ? root : root.querySelectorAll(pressed)[at];
            const where = (el: Element) =>
              `${el.closest("[data-case]")?.getAttribute("data-case")}, ${state}`;
            const edges = [one, ...one.querySelectorAll(edged)].filter((e) =>
              e.matches(edged),
            );
            return [
              ...words(one).map((w) => ({ ...w, needs: 4.5 })),
              ...edges.map((e) => ({
                what: `edge ${e.className}`,
                ratio: edge(e),
                needs: 3,
              })),
            ]
              .filter((r) => r.ratio < r.needs)
              .map(
                (r) =>
                  `${where(one)}: ${r.what} ${r.ratio.toFixed(2)} under ${r.needs}`,
              );
          },
          [state, at ?? null, PRESSED, EDGED] as const,
        )),
      );
    // It is a block of the accent, and not the page with other colors.
    const block = await page.evaluate(() => {
      const { paint, under } = window.ground;
      const root = getComputedStyle(document.documentElement);
      return {
        is: paint(under(document.querySelector('[data-testid="ground"]'))),
        accent: paint([root.getPropertyValue("--accent")]),
      };
    });
    expect.soft(block.is).toEqual(block.accent);

    // Status words on a chosen row, on the block and in a card: nothing measured is not a pass.
    await expect(
      page.locator(
        '[data-case^="table"] [data-selected] .orr-table__cell[data-tone]',
      ),
    ).toHaveCount(6);

    await read("rest");
    const all = page.getByTestId("ground").locator(PRESSED);
    for (let i = 0; i < (await all.count()); i++) {
      const el = all.nth(i);
      await el.scrollIntoViewIfNeeded();
      const box = (await el.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await read("hover", i);
      await page.mouse.down();
      await read("pressed", i);
      // Let go elsewhere, so nothing is switched or opened.
      await page.mouse.move(1, 1);
      await page.mouse.up();
    }
    expect(low).toEqual([]);
  });

  test(`ground, ${name}: a state can be seen, and the ring reads at 3:1 on what is around it`, async ({
    page,
  }) => {
    await open(page, look, "states");
    await page.evaluate(install);
    // Hover and press each change the fill of a button.
    for (const kind of ["primary", "secondary", "quiet"]) {
      const button = page.locator(`[data-case="${kind}"] .orr-button`);
      const fill = () =>
        button.evaluate((el) =>
          window.ground.paint(window.ground.under(el)).join(),
        );
      const rest = await fill();
      await button.hover();
      const hover = await fill();
      await page.mouse.down();
      const pressed = await fill();
      await page.mouse.up();
      await page.mouse.move(1, 1);
      expect(new Set([rest, hover, pressed]).size, kind).toBe(3);
    }
    const stops = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const ring = await page.evaluate(() => {
        const el = document.activeElement!;
        if (el === document.body) return null;
        // A composer's text has no edge of its own: its box draws the ring.
        const drawn =
          el.closest(".orr-composer__box") && el.matches("textarea")
            ? el.parentElement!
            : el;
        const s = getComputedStyle(drawn);
        // Drawn outside the element, or inside it when the offset is negative.
        const on = parseFloat(s.outlineOffset) < 0 ? drawn : drawn.parentElement;
        return {
          what: `${el.closest("[data-case]")?.getAttribute("data-case")} ${el.className || el.textContent}`,
          style: s.outlineStyle,
          width: s.outlineWidth,
          needs: s.getPropertyValue("--ring-width"),
          ratio: window.ground.contrast(
            window.ground.under(on),
            s.outlineColor,
          ),
        };
      });
      if (!ring || stops.has(ring.what)) continue;
      stops.add(ring.what);
      expect.soft(ring.style, ring.what).toBe("solid");
      expect.soft(ring.width, ring.what).toBe(ring.needs);
      expect.soft(ring.ratio, ring.what).toBeGreaterThanOrEqual(3);
    }
    expect(stops.size).toBeGreaterThan(20);
    expect([...stops].filter((s) => s.startsWith("composer orr-textarea"))).toHaveLength(1);
  });

  test(`ground, ${name}: what floats over the block has the colors it has over the page`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const over: Record<string, Record<string, string[]>> = {};
    for (const on of ["page", "accent"]) {
      await open(page, look, "floating", on);
      over[on] = await floating(page);
    }
    expect(Object.keys(over.page)).toHaveLength(9);
    for (const part of Object.keys(over.page))
      expect(over.accent[part], part).toEqual(over.page[part]);
    // A block inside a floating part is a block, not the panel it is in, and a menu out of that one is a menu again.
    const nested = over.accent["popover"].find((l) =>
      l.includes("data-nested"),
    );
    expect(nested).toContain(`background-color: ${await accent(page)}`);
    const popup = (part: string) =>
      over.accent[part].filter((l) => !l.includes("orr-dialog__backdrop"));
    expect(popup("popover in a block in a dialog")).toEqual(
      popup("popover in a block in a popover"),
    );
  });
}

test("ground, red-proof: the same block with the page's own roles on it fails, so the reading above can", async ({
  page,
}) => {
  await open(page, { brand: "launch", theme: "light" }, "states");
  await page.evaluate(install);
  const read = () =>
    page.evaluate((edged) => {
      const root = document.querySelector('[data-testid="ground"]')!;
      const { words, edge } = window.ground;
      return {
        words: words(root).filter((w) => w.ratio < 4.5).length,
        edges: [...root.querySelectorAll(edged)].filter((e) => edge(e) < 3)
          .length,
      };
    }, EDGED);
  expect(await read()).toEqual({ words: 0, edges: 0 });
  await page.getByTestId("ground").evaluate((el) => {
    el.removeAttribute("data-ground");
    el.style.backgroundColor = "var(--accent)";
  });
  const bare = await read();
  expect(bare.words).toBeGreaterThan(10);
  expect(bare.edges).toBeGreaterThan(0);
});

test("ground: an app's own data-brand attribute in a block changes nothing", async ({
  page,
}) => {
  await open(page, { brand: "launch", theme: "light" }, "block");
  const [plain, logo] = await page.getByTestId("ground").evaluate((block) =>
    [{}, { brand: "acme" }].map((data) => {
      const link = document.createElement("a");
      link.href = "#logo";
      const el = document.createElement("span");
      Object.assign(el.dataset, data);
      el.append("Logo", link);
      block.append(el);
      return [el, link].map((e) => getComputedStyle(e).color);
    }),
  );
  expect(logo).toEqual(plain);
});

test("ground: a brand whose lines are strong on its page has strong lines on the block, each edge no heavier than it asks", async ({
  page,
}) => {
  for (const look of LOOKS) {
    const seen: Record<string, number>[] = [];
    for (const on of ["page", "accent"]) {
      await open(page, look, "states", on);
      await page.evaluate(install);
      seen.push(
        await page.locator('[data-case="card"] .orr-card').evaluate((card) => {
          const { contrast, under } = window.ground;
          const probe = document.createElement("i");
          card.parentElement!.append(probe);
          const of = (role: string) => {
            probe.style.color = `var(--${role})`;
            return contrast(
              under(card.parentElement),
              getComputedStyle(probe).color,
            );
          };
          const roles = ["text", "line", "line-strong", "field-border"];
          const out = Object.fromEntries(roles.map((r) => [r, of(r)]));
          probe.remove();
          return out;
        }),
      );
    }
    const [own, here] = seen;
    if (own["line"] < 3) continue;
    const edges = ["line", "line-strong", "field-border"];
    // The ink itself only where the page draws that edge in its text color, and for a brand that draws them all so.
    const full = (at: Record<string, number>, role: string) =>
      at[role] > at["text"] * 0.98;
    for (const role of edges) {
      const name = `${look.brand} ${look.theme} ${role}`;
      expect(here[role], name).toBeGreaterThanOrEqual(3);
      if (full(here, role)) expect(full(own, role), name).toBe(true);
      if (edges.every((r) => full(own, r)))
        expect(full(here, role), name).toBe(true);
      // `line` is the edge of a control that is off: never heavier than a live one's.
      expect(here["line"], name).toBeLessThanOrEqual(here[role]);
    }
  }
});

const accent = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--accent)";
    document.body.append(probe);
    const is = getComputedStyle(probe).color;
    probe.remove();
    return is;
  });

/** Opens each floating part in turn and reads every color of everything in it. */
async function floating(page: Page) {
  const read = (selector: string) =>
    page
      .locator(selector)
      .filter({ visible: true })
      .last()
      .evaluate((root) => {
        const PROPS =
          "color background-color border-top-color border-right-color border-bottom-color border-left-color outline-color box-shadow fill stroke caret-color text-decoration-color background-image".split(
            " ",
          );
        const parts = [...document.querySelectorAll(".orr-dialog__backdrop")]
          .filter((b) => b.checkVisibility())
          .concat(root, ...root.querySelectorAll("*"));
        return parts.flatMap((el) =>
          [undefined, "::before", "::after", "::placeholder"].map((pseudo) => {
            const s = getComputedStyle(el, pseudo);
            const nested = el.hasAttribute("data-nested") ? " data-nested" : "";
            return `${el.tagName}.${el.getAttribute("class")}${nested}${pseudo ?? ""} ${PROPS.map((p) => `${p}: ${s.getPropertyValue(p)}`).join("; ")}`;
          }),
        );
      });
  const shown = async (selector: string) => {
    const el = page.locator(selector).filter({ visible: true }).last();
    await el.waitFor();
    await expect
      .poll(() => el.evaluate((e) => getComputedStyle(e).opacity))
      .toBe("1");
    // Its own fade is done; nothing else moves under reduced motion.
    return read(selector);
  };
  const press = (label: string) =>
    page.getByRole("button", { name: label, exact: true }).first().click();
  const out: Record<string, string[]> = {};

  // An arrow before a list has drawn its highlight moves from nowhere. Wait for the row it is on.
  const lit = (role: "menuitem" | "option", name: string) =>
    expect(page.getByRole(role, { name, exact: true })).toHaveAttribute(
      "data-highlighted",
      "",
    );

  await press("Menu");
  await expect(page.locator(".orr-menu__popup")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await lit("menuitem", "First");
  out["menu"] = await shown(".orr-menu__popup");
  await page.keyboard.press("End");
  await lit("menuitem", "More");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".orr-menu__popup:visible")).toHaveCount(2);
  await lit("menuitem", "Third");
  out["submenu"] = await shown(".orr-menu__popup");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator(".orr-menu__popup:visible")).toHaveCount(0);

  await page.getByRole("combobox", { name: "Select" }).click();
  await lit("option", "One");
  await page.keyboard.press("ArrowDown");
  await lit("option", "Two");
  out["select"] = await shown(".orr-select__popup");
  await page.keyboard.press("Escape");
  await expect(page.locator(".orr-select__popup:visible")).toHaveCount(0);

  for (const kind of ["popover", "dialog"]) {
    await press(kind === "popover" ? "Popover" : "Dialog");
    out[kind] = await shown(`.orr-${kind}`);
    await page
      .locator(`[data-nested="${kind}"]`)
      .getByRole("button", { name: "Deeper" })
      .click();
    out[`popover in a block in a ${kind}`] = await shown(
      `[data-nested="${kind}"] .orr-popover`,
    );
    await page.keyboard.press("Escape");
    await expect(
      page.locator("[data-nested] .orr-popover:visible"),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(`.orr-${kind}:visible`)).toHaveCount(0);
  }

  await page.getByRole("button", { name: "Tooltip", exact: true }).hover();
  out["tooltip"] = await shown(".orr-tooltip");
  await page.mouse.move(1, 1);

  await press("Toast");
  out["toast"] = await shown(".orr-toast");
  return out;
}

test("ground, forced colors: the block keeps an edge, and its fields and what it opens keep theirs", async ({
  page,
}) => {
  for (const theme of ["light", "dark"]) {
    await page.emulateMedia({ forcedColors: "active" });
    const colors: Record<string, string[]> = {};
    for (const on of ["page", "accent"]) {
      await open(page, { brand: "launch", theme }, "states", on);
      // Every part paints on the block what it paints on the page: the person's own colors.
      colors[on] = await page.getByTestId("ground").evaluate((root) =>
        [...root.querySelectorAll("*")].map((el) => {
          const s = getComputedStyle(el);
          return `${el.tagName}.${el.getAttribute("class")} ${["color", "background-color", "border-top-color", "outline-style", "fill", "stroke"].map((p) => s.getPropertyValue(p)).join("; ")}`;
        }),
      );
      const s = await page.getByTestId("ground").evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          fill: s.backgroundColor,
          line: s.outlineStyle,
          color: s.outlineColor,
        };
      });
      if (on === "accent") {
        expect(s.line).toBe("solid");
        expect(s.color).not.toBe(s.fill);
      }
    }
    expect(colors.accent).toEqual(colors.page);
  }
});

test("ground: a brand of its own inside a block looks as it does on the page, at rest, under the pointer and pressed", async ({
  page,
}) => {
  // Both ways round: a block whose states go to black, and one whose states follow the label.
  for (const [brand, inside, theme] of [
    ["launch", "riot", "light"],
    ["orrery", "launch", "light"],
    ["riot", "germane", "dark"],
  ]) {
    const seen: Record<string, string[]> = {};
    for (const on of ["page", "accent"]) {
      await open(page, { brand, theme }, `block&inside=${inside}`, on);
      const inner = page.getByTestId("inside");
      const read = () =>
        inner.evaluate((root) =>
          [root, ...root.querySelectorAll("*")].map((el) => {
            const s = getComputedStyle(el);
            return `${el.tagName}.${el.getAttribute("class")} ${["color", "background-color", "border-top-color", "outline-color", "fill", "stroke"].map((p) => s.getPropertyValue(p)).join("; ")}`;
          }),
        );
      seen[on] = await read();
      const all = inner.locator(
        ".orr-button, .orr-chip, .orr-table__body .orr-table__row",
      );
      for (let i = 0; i < (await all.count()); i++) {
        await all.nth(i).hover();
        seen[on].push(...(await read()));
        await page.mouse.down();
        seen[on].push(...(await read()));
        await page.mouse.move(1, 1);
        await page.mouse.up();
      }
      // Its words are its own brand's text, not the block's.
      const words = await inner.evaluate((root) => {
        const own = document.createElement("i");
        own.style.color = "var(--text)";
        root.append(own);
        const pair = [
          getComputedStyle(root.querySelector("p")!).color,
          getComputedStyle(own).color,
        ];
        own.remove();
        return pair;
      });
      expect(words[0]).toBe(words[1]);
    }
    // On the page a bare paragraph takes the outer brand's text; everything the kit draws is alike.
    const parts = (on: string) =>
      seen[on].filter((l) => /^(A|\w+\.orr-)/.test(l));
    expect(parts("accent"), `${inside} in ${brand}`).toEqual(parts("page"));
  }
});

test("ground: the attribute on <body> makes the whole page the block", async ({
  page,
}) => {
  await open(
    page,
    { brand: "launch", theme: "light" },
    "states&root=body",
    "page",
  );
  const [body, block] = await page.evaluate(() => {
    const own = document.createElement("i");
    own.style.color = "var(--ground-accent-page)";
    document.documentElement.append(own);
    const block = getComputedStyle(own).color;
    own.remove();
    return [getComputedStyle(document.body).backgroundColor, block];
  });
  expect(body).toBe(block);
});
