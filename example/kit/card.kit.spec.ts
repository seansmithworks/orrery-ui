import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  PANELS,
  openSpecimen,
  panel,
  violations,
  focusRing,
  expectRing,
} from "./kit-test";

/**
 * Card behavior: element, passthrough, focus ring, roles and contrast, once per panel.
 * The cells are in example/kit/specimens/card.specimen.tsx.
 */

test.beforeEach(({ page }) => openSpecimen(page));

const cell = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="Card"] [data-cell="${name}"]`);

/** Computed colors of a cell's card, composited: text over fill over page, border over fill over page. */
async function colors(page: Page, id: string, name: string) {
  return page.evaluate(
    ({ id, name }) => {
      type RGBA = [number, number, number, number];
      const parse = (s: string): RGBA => {
        const m = s.match(/^rgba?\(([^)]+)\)$/);
        if (m) {
          const [r, g, b, a = "1"] = m[1].split(/[\s,/]+/).filter(Boolean);
          return [+r, +g, +b, +a];
        }
        const c = s.match(/^color\(srgb ([^)]+)\)$/);
        if (c) {
          const [r, g, b, a = "1"] = c[1].split(/[\s/]+/).filter(Boolean);
          return [+r * 255, +g * 255, +b * 255, +a];
        }
        throw new Error(`unparsed color: ${s}`);
      };
      const over = (top: RGBA, under: RGBA): RGBA => {
        const a = top[3] + under[3] * (1 - top[3]);
        const ch = (i: number) =>
          (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a;
        return [ch(0), ch(1), ch(2), a];
      };
      const root = document.querySelector(
        `[data-panel="${id}"] [data-block="Card"] [data-cell="${name}"]`,
      )!;
      const card = root.querySelector(".orr-card") as HTMLElement;
      const p = document.querySelector(`[data-panel="${id}"]`) as HTMLElement;
      const cs = getComputedStyle(card);
      const page = over(
        parse(getComputedStyle(p).backgroundColor),
        [255, 255, 255, 1],
      );
      const fill = over(parse(cs.backgroundColor), page);
      const border = over(parse(cs.borderTopColor), fill);
      const text = over(parse(cs.color), fill);
      return { page, fill, border, text, borderWidth: cs.borderTopWidth };
    },
    { id, name },
  );
}

const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

for (const id of PANELS) {
  test.describe(`Card, panel ${id}`, () => {
    test("renders as div by default and as the element asked for", async ({
      page,
    }) => {
      expect(
        await cell(page, id, "rest")
          .locator(".orr-card")
          .evaluate((e) => e.tagName),
      ).toBe("DIV");
      expect(
        await cell(page, id, "parts")
          .locator(".orr-card")
          .evaluate((e) => e.tagName),
      ).toBe("ARTICLE");
    });

    test("passes className, aria-* and ref through", async ({ page }) => {
      const card = cell(page, id, "parts").locator(".orr-card");
      await expect(card).toHaveClass(/\borr-card\b.*\bcard-extra\b/);
      await expect(card).toHaveAttribute("aria-labelledby", `${id}-card-title`);
      await expect(card).toHaveAttribute("data-ref", "ARTICLE");
      await expect(
        page.locator(`[data-panel="${id}"] [id="${id}-card-title"]`),
      ).toHaveText("Rename orbit");
    });

    test("a focused child's ring is not clipped by the card", async ({
      page,
    }) => {
      for (const [name, target] of [
        ["button", "button"],
        ["field", "input"],
      ] as const) {
        const c = cell(page, id, name);
        await c.locator(".orr-card").evaluate((e) => {
          const o = getComputedStyle(e);
          if (o.overflowX !== "visible" || o.overflowY !== "visible")
            throw new Error("card clips its content");
        });
        await c.locator(target).first().focus();
        const ring = await focusRing(page, id);
        expectRing(ring);
        // The ring's box against the card: it may reach past the card's padding edge, never be cut.
        expect(ring.clippedBy).toEqual([]);
      }
    });

    test("the footer's first button starts where the heading does", async ({
      page,
    }) => {
      const card = cell(page, id, "parts").locator(".orr-card");
      const heading = (await card.locator("h4").boundingBox())!;
      const first = (await card.locator("button").first().boundingBox())!;
      expect(Math.abs(first.x - heading.x)).toBeLessThanOrEqual(0.5);
    });

    test("long content wraps inside the card", async ({ page }) => {
      const fits = await cell(page, id, "overflow").evaluate((c) => {
        const card = c.querySelector(".orr-card") as HTMLElement;
        const text = c.querySelector("p") as HTMLElement;
        const a = card.getBoundingClientRect();
        const r = document.createRange();
        r.selectNodeContents(text);
        return [...r.getClientRects()].every(
          (b) => b.left >= a.left && b.right <= a.right,
        );
      });
      expect(fits).toBe(true);
    });

    test("axe: no violations", async ({ page }) => {
      expect(await violations(page, id)).toEqual([]);
    });

    test("adds no role and no tab stop of its own", async ({ page }) => {
      const cards = panel(page, id).locator('[data-block="Card"] .orr-card');
      const n = await cards.count();
      expect(n).toBe(8);
      for (let i = 0; i < n; i++) {
        const card = cards.nth(i);
        await expect(card).not.toHaveAttribute("role", /.*/);
        await expect(card).not.toHaveAttribute("tabindex", /.*/);
      }
      // Tabbing through the block lands only on the Buttons and Inputs inside the cards.
      const stops = await panel(page, id)
        .locator('[data-block="Card"]')
        .evaluate((block) => {
          const sel =
            'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])';
          return [...block.querySelectorAll(sel)].map((e) => e.tagName);
        });
      expect(stops).toEqual([
        "BUTTON",
        "INPUT",
        "BUTTON",
        "BUTTON",
        "BUTTON",
        "BUTTON",
        "BUTTON",
        "BUTTON",
      ]);
    });

    test("contrast: text on the fill is at least 4.5:1; the edge is measured", async ({
      page,
    }, info) => {
      for (const name of ["rest", "button", "field", "parts", "overflow"]) {
        const c = await colors(page, id, name);
        const text = ratio(c.text, c.fill);
        const edge = ratio(c.border, c.page);
        const fillEdge = ratio(c.fill, c.page);
        info.annotations.push({
          type: `contrast ${name}`,
          description: `text/fill ${text.toFixed(2)}, border/page ${edge.toFixed(2)}, fill/page ${fillEdge.toFixed(2)}`,
        });
        console.log(
          `card ${id} ${name}: text/fill ${text.toFixed(2)}, border/page ${edge.toFixed(2)}, fill/page ${fillEdge.toFixed(2)}`,
        );
        expect(text).toBeGreaterThanOrEqual(4.5);
        // The border is drawn (width > 0) and distinguishable at all; the 3:1 edge question is the owner's.
        expect(parseFloat(c.borderWidth)).toBeGreaterThan(0);
        expect(edge).toBeGreaterThan(1);
      }
    });
  });
}

/** Where a footer's buttons sit: Remove's row and ends, against Save's and the footer's. */
async function footerBoxes(card: Locator) {
  const box = async (l: Locator) => (await l.boundingBox())!;
  const footer = await box(card.locator(".orr-card__footer"));
  const save = await box(card.getByRole("button", { name: "Save" }));
  const remove = await box(card.getByRole("button", { name: "Remove" }));
  return {
    oneLine: remove.y === save.y,
    // How far Save starts from the text edge, and Remove ends from the far one.
    saveStart: Math.abs(save.x - footer.x),
    removeStart: Math.abs(remove.x - save.x),
    removeEnd: Math.abs(remove.x + remove.width - (footer.x + footer.width)),
  };
}

test.describe("golden example (fixtures/kit-examples.html)", () => {
  for (const width of [1280, 320]) {
    test(`Remove sits at the far end from Save on one line, under it when they wrap, ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/fixtures/kit-examples.html");
      const card = page.locator(
        '[data-example="kit/card/Card.example.tsx"] .orr-card',
      );
      const at = await footerBoxes(card);
      expect(at.saveStart).toBeLessThanOrEqual(0.5);
      expect(at.oneLine).toBe(width === 1280);
      expect(at.oneLine ? at.removeEnd : at.removeStart).toBeLessThanOrEqual(
        0.5,
      );
    });
  }
});

for (const id of PANELS) {
  for (const width of [480, 288]) {
    test(`Card, panel ${id}: Save, Cancel and Remove in a ${width}px card`, async ({
      page,
    }) => {
      const card = cell(page, id, "remove").locator(".orr-card");
      await card.evaluate((el, w) => (el.style.width = `${w}px`), width);
      const at = await footerBoxes(card);
      expect(at.saveStart).toBeLessThanOrEqual(0.5);
      expect(at.oneLine).toBe(width === 480);
      expect(at.oneLine ? at.removeEnd : at.removeStart).toBeLessThanOrEqual(
        0.5,
      );
      // Cancel stays beside Save either way.
      const save = (await card
        .getByRole("button", { name: "Save" })
        .boundingBox())!;
      const cancel = (await card
        .getByRole("button", { name: "Cancel" })
        .boundingBox())!;
      expect(cancel.y).toBe(save.y);
      expect(cancel.x - (save.x + save.width)).toBeLessThanOrEqual(8.5);
    });
  }
}

/** Lays a footer out at a width, and measures from its start: each thing in it that has a box, in reading order. */
const laidOut = (card: Locator, width: number) =>
  card.evaluate((el, w) => {
    (el as HTMLElement).style.width = `${w}px`;
    const footer = el.querySelector(".orr-card__footer")!;
    const f = footer.getBoundingClientRect();
    return [...footer.childNodes].flatMap((n) => {
      const r = document.createRange();
      if (n instanceof Element) r.selectNode(n);
      else r.selectNodeContents(n);
      const b = r.getBoundingClientRect();
      if (!b.width) return [];
      return [{ start: b.left - f.left, end: f.right - b.right, top: b.top }];
    });
  }, width);

test("Card footer: a Remove drawn by Dialog.Trigger takes the far end, and starts where Save does when it wraps", async ({
  page,
}) => {
  await page.goto("/fixtures/kit-rows.html");
  const card = page.locator('[data-extra="footer"]');
  await expect(card.getByRole("button", { name: "Remove" })).toBeVisible();
  const [save, remove] = await laidOut(card, 440);
  expect(save.start).toBeLessThanOrEqual(0.5);
  expect(remove.end).toBeLessThanOrEqual(0.5);
  expect(remove.start).toBeGreaterThan(200);
  const wrapped = (await laidOut(card, 160))[1];
  expect(wrapped.top).toBeGreaterThan(save.top);
  expect(wrapped.start).toBeLessThanOrEqual(0.5);
});

for (const id of PANELS) {
  test.describe(`Card footer, panel ${id}: what comes before Remove`, () => {
    const noteCard = (page: Page) =>
      cell(page, id, "note and remove").locator(".orr-card");
    const threeCard = (page: Page) =>
      cell(page, id, "remove").locator(".orr-card");

    test("words before Remove: it takes the far end, and their start when it wraps", async ({
      page,
    }) => {
      const wide = (await laidOut(noteCard(page), 480)).at(-1)!;
      expect(wide.end).toBeLessThanOrEqual(0.5);
      expect(wide.start).toBeGreaterThan(200);
      const [words, remove] = await laidOut(noteCard(page), 240);
      expect(remove.top).toBeGreaterThan(words.top);
      expect(remove.start).toBeLessThanOrEqual(0.5);
    });

    test("words longer than the line: Remove still starts where they do", async ({
      page,
    }) => {
      await noteCard(page)
        .locator(".orr-card__footer")
        .evaluate((el) => {
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          walk.nextNode()!.nodeValue =
            "Last saved today by Ada Okafor from the harbor office";
        });
      const remove = (await laidOut(noteCard(page), 288)).at(-1)!;
      expect(remove.start).toBeLessThanOrEqual(0.5);
    });

    test("a link before Remove, or a closed popup's empty mount, gives it the far end too", async ({
      page,
    }) => {
      const footer = threeCard(page).locator(".orr-card__footer");
      await footer.evaluate((el) => {
        const mount = document.createElement("div");
        mount.style.display = "contents";
        el.lastElementChild!.before(mount);
      });
      let at = await laidOut(threeCard(page), 480);
      expect(at.at(-1)!.end).toBeLessThanOrEqual(0.5);
      expect(at[1].end).toBeGreaterThan(at.at(-1)!.end + 100);

      await footer.evaluate((el) => {
        const link = document.createElement("a");
        link.href = "#history";
        link.textContent = "See history";
        while (el.children.length > 1) el.firstElementChild!.remove();
        el.prepend(link);
      });
      at = await laidOut(threeCard(page), 480);
      expect(at).toHaveLength(2);
      expect(at[0].start).toBeLessThanOrEqual(0.5);
      expect(at[1].end).toBeLessThanOrEqual(0.5);
      at = await laidOut(threeCard(page), 200);
      expect(at[1].top).toBeGreaterThan(at[0].top);
      expect(at[1].start).toBeLessThanOrEqual(0.5);
    });

    test("words sit level with the button beside them", async ({ page }) => {
      const card = noteCard(page);
      await laidOut(card, 480);
      // The words' own line, not their box, which a stretched item fills top to bottom.
      const middle = (l: Locator) =>
        l.evaluate((el) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          const b = r.getBoundingClientRect();
          return b.top + b.height / 2;
        });
      const words = await middle(card.getByText("Last saved today"));
      const remove = await middle(card.getByRole("button"));
      expect(Math.abs(words - remove)).toBeLessThanOrEqual(1);
    });

    for (const [name, html] of [
      ["a plain button", "<button>Undo</button>"],
      ["a wrapped button", "<div><button>Undo</button></div>"],
      ["a checkbox label", '<label><input type="checkbox"> Tell them</label>'],
    ])
      test(`${name} after Remove is drawn after it, as Tab visits it`, async ({
        page,
      }) => {
        const footer = threeCard(page).locator(".orr-card__footer");
        await footer.evaluate(
          (el, h) => el.insertAdjacentHTML("beforeend", h),
          html,
        );
        const at = (await laidOut(threeCard(page), 640)).map((b) => b.start);
        expect(at).toHaveLength(4);
        expect(at).toEqual([...at].sort((a, b) => a - b));
      });

    test("another destructive button, a popup's mount and hidden things after Remove leave it at the far end", async ({
      page,
    }) => {
      const footer = threeCard(page).locator(".orr-card__footer");
      await footer.evaluate((el) =>
        el.insertAdjacentHTML(
          "beforeend",
          '<div class="orr-popover__positioner"></div><input type="hidden"><span hidden>x</span>',
        ),
      );
      let at = await laidOut(threeCard(page), 640);
      expect(at).toHaveLength(3);
      expect(at[2].end).toBeLessThanOrEqual(0.5);
      await footer.evaluate((el) => {
        const remove = el.querySelector('[data-tone="negative"]')!;
        remove.after(remove.cloneNode(true));
      });
      at = await laidOut(threeCard(page), 640);
      expect(at).toHaveLength(4);
      expect(at[3].end).toBeLessThanOrEqual(0.5);
      // The free room is before the pair, not inside it (the two are equally wide).
      const pair = at[2].end - at[3].end;
      expect(pair).toBeGreaterThan(0);
      expect(at[1].end - at[2].end).toBeGreaterThan(pair + 20);
    });

    test("a hidden thing before a lone Remove leaves it at the start", async ({
      page,
    }) => {
      const footer = threeCard(page).locator(".orr-card__footer");
      for (const html of ['<input type="hidden">', "<span hidden>x</span>"]) {
        await footer.evaluate((el, h) => {
          while (el.children.length > 1) el.firstElementChild!.remove();
          el.insertAdjacentHTML("afterbegin", h);
        }, html);
        const at = await laidOut(threeCard(page), 480);
        expect(at).toHaveLength(1);
        expect(at[0].start, html).toBeLessThanOrEqual(0.5);
      }
    });

    test("a lone destructive button, and one that confirms, stay at the start", async ({
      page,
    }) => {
      const footer = threeCard(page).locator(".orr-card__footer");
      // Cancel beside a filled Remove: it is the main action, so nothing parts them.
      await footer.evaluate((el) => {
        el.firstElementChild!.remove();
        el.lastElementChild!.setAttribute("data-variant", "primary");
      });
      const [cancel, confirm] = await laidOut(threeCard(page), 480);
      expect(cancel.start).toBeLessThanOrEqual(0.5);
      expect(confirm.start).toBeLessThan(120);
      // Alone, and quiet again.
      await footer.evaluate((el) => {
        el.firstElementChild!.remove();
        el.lastElementChild!.setAttribute("data-variant", "quiet");
      });
      const [alone] = await laidOut(threeCard(page), 480);
      expect(alone.start).toBeLessThanOrEqual(0.5);
    });
  });
}
