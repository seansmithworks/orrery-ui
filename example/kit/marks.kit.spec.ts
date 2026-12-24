import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

/**
 * marks.kit.spec.ts: marks that must survive a state, read from the kit's own CSS over plain markup, in every brand.
 *
 *  - Table: a status word on a hovered row is at least 4.5:1, on the page, both layers and a floating surface;
 *  - Field and Checkbox: an invalid edge stays negative under the pointer and read-only;
 *  - NumberInput at its end still firms its edge under the pointer; an error with no words leaves the hint in place;
 *  - Button: a disabled toggle that is on does not look like one that is off; a size l IconButton is square;
 *  - Chip: an icon and its word stand --space-4 apart, and the word at the height it has alone;
 *  - NavList: a caller's own list in the Root sits as the kit's own does;
 *  - Solar and Console keep a filled secondary button.
 *
 * :hover is answered by [data-hover], so one page reads every cell without a pointer. No dev server is used.
 */

const ROOT = path.join(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const inline = (file: string): string =>
  read(file).replace(/@import\s+"([^"]+)";/g, (_: string, f: string) =>
    inline(path.join(path.dirname(file), f)),
  );
const KIT = inline("kit/kit.css").replace(/:hover\b/g, "[data-hover]");
const BRANDS = readdirSync(path.join(ROOT, "tokens/generated/css"))
  .filter((f) => f.endsWith(".system.css"))
  .map((f) => f.replace(".system.css", ""));

async function open(page: Page, brand: string, theme: string, body: string) {
  const css = [`${brand}.css`, `${brand}.system.css`]
    .map((f) => read(`tokens/generated/css/${f}`))
    .join("\n");
  await page.setContent(
    `<!doctype html><html data-theme="${theme}"><style>${css}\n${KIT}</style><body>${body}</body></html>`,
  );
}

/** Contrast of an element's text over its own fill over a ground, painted, so any color syntax is read. */
const CONTRAST = `(el, ground) => {
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const g = c.getContext("2d", { willReadFrequently: true });
  const paint = (...fills) => { g.clearRect(0, 0, 1, 1); for (const f of fills) { g.fillStyle = f; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = (rgb) => { const [r, gr, b] = rgb.map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * gr + 0.0722 * b; };
  const s = getComputedStyle(el), under = paint(ground, s.backgroundColor), ink = paint(ground, s.backgroundColor, s.color);
  const [hi, lo] = [lum(ink), lum(under)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}`;

const TONES = ["positive", "caution", "negative"];
const GROUNDS = ["page", "layer-1", "layer-2", "floating"];

test("Table: a status word on a hovered row reads at 4.5:1 in every brand", async ({
  page,
}) => {
  const table = `<table class="orr-table"><tbody class="orr-table__body"><tr class="orr-table__row" data-hover>${TONES.map((t) => `<td class="orr-table__cell" data-tone="${t}">Word</td>`).join("")}</tr></tbody></table>`;
  const low: string[] = [];
  for (const brand of BRANDS)
    for (const theme of ["light", "dark"]) {
      await open(page, brand, theme, table);
      const got = await page.evaluate(
        ([contrast, grounds]) => {
          const ratio = eval(contrast as string) as (
            el: Element,
            ground: string,
          ) => number;
          const s = getComputedStyle(document.documentElement);
          return (grounds as string[]).flatMap((g) =>
            [...document.querySelectorAll("td")].map((td) => ({
              what: `${td.dataset.tone} on ${g}`,
              ratio: ratio(td, s.getPropertyValue(`--${g}`)),
            })),
          );
        },
        [CONTRAST, GROUNDS],
      );
      low.push(
        ...got
          .filter((x) => x.ratio < 4.5)
          .map((x) => `${brand} ${theme}: ${x.what} ${x.ratio.toFixed(2)}`),
      );
    }
  expect(low).toEqual([]);
});

test("an invalid edge stays negative under the pointer, and read-only", async ({
  page,
}) => {
  await open(
    page,
    "orrery",
    "light",
    `<i id="want" style="color: var(--negative)"></i>
     <input class="orr-input" data-invalid data-hover />
     <input class="orr-input" data-invalid readonly />
     <span class="orr-checkbox" data-invalid data-hover></span>
     <input class="orr-input" data-size="s" data-invalid data-hover />
     <input class="orr-input" data-size="s" data-invalid readonly />`,
  );
  const { want, got } = await page.evaluate(() => ({
    want: getComputedStyle(document.querySelector("#want")!).color,
    got: [...document.querySelectorAll(".orr-input, .orr-checkbox")].map(
      (el) => {
        const s = getComputedStyle(el);
        return el.getAttribute("data-size") === "s"
          ? s.boxShadow.replace(/ 0px.*/, "")
          : s.borderTopColor;
      },
    ),
  }));
  expect(got).toEqual(Array(5).fill(want));
});

test("NumberInput firms its edge under the pointer at its end too, and a wordless error leaves the hint", async ({
  page,
}) => {
  await open(
    page,
    "orrery",
    "light",
    `<i style="color: var(--text)"></i>
     <div class="orr-number"><div class="orr-number__group" data-hover><button class="orr-number__step" data-disabled disabled></button><input class="orr-number__control" /></div></div>
     <div class="orr-field"><p class="orr-field__description">Hint</p><div class="orr-field__error"></div></div>`,
  );
  const got = await page.evaluate(() => ({
    edge: getComputedStyle(document.querySelector(".orr-number__group")!)
      .borderTopColor,
    text: getComputedStyle(document.querySelector("i")!).color,
    hint: getComputedStyle(document.querySelector(".orr-field__description")!)
      .display,
  }));
  expect(got.edge).toBe(got.text);
  expect(got.hint).toBe("block");
});

test("Button: a disabled toggle still says it is on, and a size l IconButton is square", async ({
  page,
}) => {
  const b = (more: string) =>
    `<button class="orr-button" ${more}><span class="orr-button__label">B</span></button>`;
  await open(
    page,
    "orrery",
    "light",
    ["quiet", "secondary"]
      .flatMap((v) => ["true", "false"].map((on) => b(`data-variant="${v}" data-disabled aria-pressed="${on}"`)))
      .join("") + b(`data-variant="quiet" data-icon data-size="l"`),
  );
  const [quietOn, quietOff, on, off, large] = await page
    .locator("button")
    .evaluateAll((els) =>
      els.map((el) => ({
        fill: getComputedStyle(el).backgroundColor,
        box: [el.offsetWidth, el.offsetHeight],
      })),
    );
  expect(quietOn.fill).not.toBe(quietOff.fill);
  expect(on.fill).not.toBe(off.fill);
  expect(large.box).toEqual([48, 48]);
});

test("Chip: a word sits at the same height with an icon as without", async ({
  page,
}) => {
  const svg = `<svg width="16" height="16"></svg>`;
  // Chip.tsx's own markup; kit/states.test.tsx holds it to it.
  const chip = (inner: string) =>
    `<span class="orr-chip orr-control"><span class="orr-chip__label">${inner}</span></span>`;
  const word = `<span class="orr-chip__word">Moon</span>`;
  for (const brand of BRANDS) {
    await open(page, brand, "light", chip("Moon") + chip(svg + word));
    const [alone, beside] = await page
      .locator(".orr-chip")
      .evaluateAll((els) =>
        els.map((el) => {
          const range = document.createRange();
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          range.selectNode(walk.nextNode()!);
          return (
            range.getBoundingClientRect().top - el.getBoundingClientRect().top
          );
        }),
      );
    expect(beside, brand).toBeCloseTo(alone, 1);
  }
});

test("Chip: an icon stands --space-4 from its word", async ({ page }) => {
  await open(
    page,
    "orrery",
    "light",
    `<span class="orr-chip orr-control"><span class="orr-chip__label"><svg width="16" height="16"></svg><b>Moon</b></span></span>`,
  );
  const gap = await page.evaluate(
    () =>
      document.querySelector("b")!.getBoundingClientRect().left -
      document.querySelector("svg")!.getBoundingClientRect().right,
  );
  expect(gap).toBeCloseTo(4, 1);
});

test("NavList: a caller's own list in the Root has no marker, indent or margin", async ({
  page,
}) => {
  const row = (tag: string) =>
    `<${tag} class="orr-navlist__entry"><a class="orr-navlist__item" href="#">Home</a></${tag}>`;
  await open(
    page,
    "orrery",
    "light",
    `<nav class="orr-navlist">${row("div")}<ul>${row("li")}${row("li")}</ul>${row("div")}</nav>`,
  );
  const { lefts, gaps, marker } = await page.evaluate(() => {
    const at = [...document.querySelectorAll("a")].map((a) =>
      a.getBoundingClientRect(),
    );
    const nav = getComputedStyle(document.querySelector("nav")!);
    return {
      lefts: at.map((r) => r.left - at[0].left),
      gaps: [at[1].top - at[0].bottom, at[3].top - at[2].bottom].map(
        (gap) => gap - parseFloat(nav.rowGap),
      ),
      marker: getComputedStyle(document.querySelector("li")!).listStyleType,
    };
  });
  expect(lefts).toEqual([0, 0, 0, 0]);
  expect(gaps).toEqual([0, 0]);
  expect(marker).toBe("none");
  await open(
    page,
    "orrery",
    "light",
    `<nav class="orr-navlist"><ul hidden>${row("li")}</ul></nav>`,
  );
  await expect(page.locator("ul")).toBeHidden();
});

test("Solar and Console draw a filled secondary button", async ({ page }) => {
  for (const brand of ["solar", "console"]) {
    await open(
      page,
      brand,
      "dark",
      `<button class="orr-button" data-variant="secondary">Save</button><i style="color: var(--layer-2)"></i>`,
    );
    const alpha = await page.locator("button").evaluate((el) => {
      const c = document.createElement("canvas").getContext("2d")!;
      const read = (color: string) => {
        c.clearRect(0, 0, 1, 1);
        c.fillStyle = color;
        c.fillRect(0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data];
      };
      return [
        read(getComputedStyle(el).backgroundColor),
        read(getComputedStyle(document.querySelector("i")!).color),
      ];
    });
    expect(alpha[0], brand).toEqual(alpha[1]);
  }
});
