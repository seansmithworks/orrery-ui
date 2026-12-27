import { test, expect, type Page } from "@playwright/test";
import { openSpecimen } from "./kit-test";

/**
 * A brand color keeps its exact fill (accent, selected); rings, thin marks and edges read the line colors
 * (accent-line, selected-line). Read on the specimen with the two set apart, as a pale brand has them.
 */

const FILL = "rgb(255, 212, 0)";
const LINE = "rgb(122, 102, 0)";

async function pale(page: Page, edge = 1) {
  await openSpecimen(page);
  await page.addStyleTag({
    content: `[data-brand] { --accent: ${FILL}; --selected: ${FILL}; --accent-line: ${LINE}; --selected-line: ${LINE}; --on-accent: rgb(0, 0, 0); --on-selected: rgb(0, 0, 0); --kit-accent-edge: ${edge}; }
      *, *::before, *::after { transition: none !important; }`,
  });
}

/** A computed color of the first element that matches, as rgb() whatever syntax the browser answers in. */
const color = (page: Page, selector: string, prop: string, pseudo = "") =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (el, [prop, pseudo]) => {
        const got = getComputedStyle(el, pseudo || null).getPropertyValue(prop);
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.fillStyle = got;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return a === 0 ? "none" : `rgb(${r}, ${g}, ${b})`;
      },
      [prop, pseudo],
    );

test.describe("a pale brand color", () => {
  const panel = '[data-panel="orrery-light"]';

  test("fills with the exact color and edges it with the line color", async ({
    page,
  }) => {
    await pale(page);
    for (const s of [
      `.orr-checkbox[data-checked]`,
      `.orr-radio[data-checked]`,
      `.orr-switch[data-checked]`,
      `.orr-chip[data-pressed]`,
      `.orr-button[data-variant="primary"]`,
    ].map(
      (part) =>
        // On the page, not on a colored block or a Bleed, which turn every color to their own.
        `${panel} ${part}:not([data-disabled], [data-tone], [data-ground] *, .orr-bleed *)`,
    )) {
      expect.soft(await color(page, s, "background-color"), s).toBe(FILL);
      expect.soft(await color(page, s, "border-top-color"), s).toBe(LINE);
    }
  });

  test("draws rings and thin marks in the line color", async ({ page }) => {
    await pale(page);
    for (const [s, prop] of [
      [`${panel} .orr-tabs__indicator`, "background-color"],
      [`${panel} .orr-chart__line`, "stroke"],
      [`${panel} .orr-chart__point`, "background-color"],
    ])
      expect.soft(await color(page, s, prop), s).toBe(LINE);
    const input = page.locator(`${panel} .orr-input`).first();
    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await color(page, `${panel} .orr-input:focus`, "outline-color")).toBe(
      LINE,
    );
  });

  test("draws the ring round a composer's box and on a message's link, the person's too, in the line color", async ({
    page,
  }) => {
    await pale(page);
    await page.locator(`${panel} .orr-composer .orr-textarea:enabled`).first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(
      await color(page, `${panel} .orr-composer__box:has(:focus)`, "outline-color"),
    ).toBe(LINE);
    const link = page.locator(`${panel} .orr-message__body a[href]`).first();
    for (const role of ["assistant", "user"]) {
      await link.evaluate((el, role) => {
        el.closest<HTMLElement>(".orr-message")!.dataset.role = role;
      }, role);
      await link.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      expect(
        await color(page, `${panel} .orr-message__body a:focus`, "outline-color"),
        role,
      ).toBe(LINE);
    }
  });

  test("the button's edge is one variable", async ({ page }) => {
    await pale(page, 0);
    const primary = `${panel} .orr-button[data-variant="primary"]:not([data-disabled], [data-tone])`;
    expect(await color(page, primary, "border-top-color")).toBe("none");
    expect(await color(page, primary, "background-color")).toBe(FILL);
  });

  test("is still seen in forced colors: ticked, on, chosen, the main button and the focus ring", async ({
    page,
  }, info) => {
    await page.emulateMedia({ forcedColors: "active" });
    await pale(page);
    const read = (part: string, prop: string) =>
      color(page, `${panel} ${part}`, prop);
    const page_ = await page.evaluate(() => {
      const p = document.createElement("i");
      p.style.cssText = "background-color: Canvas; forced-color-adjust: none";
      document.body.append(p);
      const got = getComputedStyle(p).backgroundColor;
      p.remove();
      return got;
    });
    const seen = (a: string, what: string) =>
      expect.soft(ratio(a, page_), `${what} ${a} on ${page_}`).toBeGreaterThanOrEqual(3);
    const free = ":not([data-disabled], [data-ground] *, .orr-bleed *)";
    seen(await read(`.orr-checkbox[data-checked]${free}`, "background-color"), "ticked box");
    seen(await read(`.orr-checkbox[data-unchecked]${free}`, "border-top-color"), "empty box edge");
    seen(await read(`.orr-switch[data-checked]${free}`, "background-color"), "switch on");
    seen(await read(`.orr-switch[data-unchecked]${free}`, "border-top-color"), "switch off edge");
    seen(await read(`.orr-chip[data-pressed]${free}`, "background-color"), "chosen chip");
    seen(await read(`.orr-button[data-variant="primary"]${free}`, "border-top-color"), "main button edge");
    const input = page.locator(`${panel} .orr-input`).first();
    await input.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    expect(await input.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
    seen(await read(".orr-input:focus", "outline-color"), "focus ring");
    await page.locator(panel).screenshot({ path: info.outputPath("forced.png") });
  });
});

test("forced colors: a switch that is on keeps the selection color on its edge under the pointer", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openSpecimen(page);
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; }",
  });
  const on = page
    .locator(
      '[data-panel="orrery-light"] .orr-switch[data-checked]:not([data-disabled], [data-readonly], [data-invalid], [data-ground] *, .orr-bleed *)',
    )
    .first();
  await on.hover();
  const [edge, fill] = await on.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.borderTopColor, s.backgroundColor];
  });
  expect(edge).toBe(fill);
});

test("the sidebar's ring is the line color", async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto("/fixtures/kit-shell.html");
  await page.locator(".orr-navlist__item").first().waitFor();
  await page.addStyleTag({
    content: `:root, [data-brand] { --accent: ${FILL}; --accent-line: ${LINE}; } *, *::before, *::after { transition: none !important; }`,
  });
  // By keyboard, so that the ring is drawn.
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    if (await page.locator(".orr-navlist__item:focus-visible").count()) break;
  }
  expect(
    await color(page, ".orr-navlist__item:focus-visible", "outline-color"),
  ).toBe(LINE);
});

// The line roles point at the fills from :root, so a section's override moves the fill alone: kit/README.md says to set both.
test("a section that recolors the accent sets the line color with it", async ({
  page,
}) => {
  await openSpecimen(page);
  await page.addStyleTag({
    content: "*, *::before, *::after { transition: none !important; }",
  });
  const button =
    '[data-panel="orrery-light"] .orr-button[data-variant="primary"]:not([data-disabled], [data-tone], [data-ground] *, .orr-bleed *)';
  const ring = async (style: string) => {
    // A section inside the brand's element, as a page's own section is.
    await page
      .locator(button)
      .first()
      .evaluate(
        (el, style) => el.parentElement!.setAttribute("style", style),
        style,
      );
    await page.locator(button).first().focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    return color(page, `${button}:focus`, "outline-color");
  };
  const before = await ring("");
  expect(await ring(`--accent: ${FILL}`)).toBe(before);
  expect(await ring(`--accent: ${FILL}; --accent-line: ${LINE}`)).toBe(LINE);
});

test("forced colors: a chart's line is the system's selection, not the brand's line color", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await pale(page);
  const highlight = await page.evaluate(() => {
    const p = document.createElement("i");
    p.style.cssText = "background-color: Highlight; forced-color-adjust: none";
    document.body.append(p);
    const got = getComputedStyle(p).backgroundColor;
    p.remove();
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = got;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  });
  expect(
    await color(
      page,
      '[data-panel="orrery-light"] .orr-chart__line',
      "stroke",
    ),
  ).toBe(highlight);
});

/** WCAG 2.2 contrast of two rgb() colors. */
function ratio(a: string, b: string) {
  const lum = (v: string) =>
    (v.match(/\d+/g) ?? [])
      .slice(0, 3)
      .map((n) => Number(n) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
