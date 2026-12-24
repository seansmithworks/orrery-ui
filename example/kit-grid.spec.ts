import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { drawGrid, scanGrid } from "../kit/layout/on-grid";

/**
 * kit-grid.spec.ts: rule grid-system, drawn. Every screen the kit composes sits on the base grid that tokens:build writes,
 * in every brand, from a phone to a large monitor: the row and Split screen (fixtures/kit-grid.html), the app shell with
 * its sidebar (fixtures/kit-shell.html) and the block examples (fixtures/kit-blocks.html).
 *
 * The first tests plant layouts that miss the grid and prove the check names each one, so a green run means something.
 */

// Every brand folder, so a new brand is drawn too.
const BRANDS = readdirSync(join(import.meta.dirname, "../tokens/brands"));
// 1291 and 1399 are where six columns in console and launch just stop fitting.
const WIDTHS = [390, 640, 768, 1024, 1280, 1291, 1399, 1440, 1920];
const SCREENS = ["kit-grid", "kit-shell", "kit-blocks"];

async function open(page: Page, screen: string, brand: string) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto(
    `/fixtures/${screen}.html?brand=${brand}&theme=${brand === "solar" ? "dark" : "light"}`,
  );
  await expect(page.locator(".orr-page").first()).toBeVisible();
}

test.describe("the check", () => {
  const plant = async (page: Page, body: string, vars = "--grid-gutter: 16px;") => {
    await page.setViewportSize({ width: 1280, height: 800 });
    // 1200px of content: twelve columns of 85.33px, 16px between them.
    await page.setContent(`
      <style>
        :root { --grid-columns: 12; ${vars} }
        body { margin: 0; }
        .orr-page { display: grid; grid-template-columns: 40px 1200px 40px; }
        .orr-page > * { grid-column: 2; min-width: 0; }
        .row { display: flex; gap: 16px; }
        .grid { display: grid; gap: 16px; }
        .cell { min-height: 100px; }
      </style>${body}`);
    return page.evaluate(scanGrid);
  };
  const cell = '<div class="cell">x</div>';

  test("passes rows of 2, 3, 4 and 6, an 8 and 4 split, small rows, and what is inside a padded card", async ({ page }) => {
    const r = await plant(page, `<div class="orr-page">
      ${[2, 3, 4, 6].map((n) => `<div class="grid" style="grid-template-columns: repeat(${n}, 1fr)">${cell.repeat(n)}</div>`).join("")}
      <div class="row"><div class="cell" style="flex: 2 1 16px">x</div><div class="cell" style="flex: 1 1 0">x</div></div>
      <div class="row"><button>Save</button><button>Cancel</button></div>
      <div style="padding: 24px"><div class="grid" style="grid-template-columns: 1.7fr 1fr">${cell.repeat(2)}</div></div>
    </div>`);
    expect(r.off).toEqual([]);
    expect(r.blocks).toBe(7 + 15 + 2);
  });

  test("lets a kit Grid divide a Split pane evenly, but not a layout of your own in one", async ({ page }) => {
    const split = (cls: string) => `<div class="orr-page"><div class="row orr-split"><div class="cell" style="flex: 2 1 16px">
      <div class="grid ${cls}" style="grid-template-columns: repeat(3, 1fr)">${cell.repeat(3)}</div></div><div class="cell" style="flex: 1 1 0">x</div></div></div>`;
    expect((await plant(page, split("orr-grid"))).off).toEqual([]);
    expect((await plant(page, split(""))).off.length).toBe(3);
  });

  test("looks inside a Split's main pane past the seam's padding, where a block may end with the pane's room", async ({ page }) => {
    // Eight columns less 32px of seam: four columns are 389.33px, and the second block runs to the pane's end.
    const pane = (columns: string, cells: number) => `<div class="orr-page"><div class="row orr-split">
      <div class="orr-split__main" style="flex: 2 1 32px; box-sizing: border-box; padding-inline-end: 32px; flex-basis: 32px">
      <div class="grid" style="grid-template-columns: ${columns}">${cell.repeat(cells)}</div></div>
      <div class="cell" style="flex: 1 1 8px">x</div></div></div>`;
    expect((await plant(page, pane("389.33px 1fr", 2))).off).toEqual([]);
    expect((await plant(page, pane("repeat(3, 1fr)", 3))).off.length).toBe(3);
  });

  test("names an uneven split, five columns, a gap of its own, a shifted block and one that runs past the page", async ({ page }) => {
    const r = await plant(page, `<div class="orr-page">
      <div class="row" aria-label="split"><div class="cell" style="flex: 2 1 0">x</div><div class="cell" style="flex: 1 1 0">x</div></div>
      <div class="grid" aria-label="five" style="grid-template-columns: repeat(5, 1fr)">${cell.repeat(5)}</div>
      <div class="grid" aria-label="gap" style="grid-template-columns: repeat(3, 1fr); gap: 40px">${cell.repeat(3)}</div>
      <p aria-label="shifted" style="margin-left: 30px">x</p>
      <div aria-label="wide" style="width: 1230px">x</div>
    </div>`);
    const about = (what: string) => r.off.filter((l) => l.includes(`"${what}"`));
    expect(about("split")).toEqual([
      expect.stringContaining("ends 5.3px before column 8 ends"),
      expect.stringContaining("starts 5.3px before column 9 starts"),
    ]);
    expect(about("five").length).toBe(5);
    expect(about("gap").length).toBe(3);
    expect(about("shifted")).toEqual([expect.stringContaining("starts 30px after column 1 starts")]);
    expect(about("wide")).toEqual([expect.stringContaining("runs 30px past the last column")]);
    expect(r.off.length).toBe(12);
  });

  test("fails a screen with no Page and one whose tokens have no grid; data-off-grid needs a reason", async ({ page }) => {
    expect((await plant(page, cell)).off).toEqual([expect.stringContaining("no Page on this screen")]);
    expect((await plant(page, `<div class="orr-page">${cell}</div>`, "")).off).toEqual([expect.stringContaining("has no base grid")]);
    const five = (why: string) => `<div class="orr-page"><div class="grid" data-off-grid="${why}" style="grid-template-columns: repeat(5, 1fr)">${cell.repeat(5)}</div></div>`;
    const allowed = await plant(page, five("one column per weekday"));
    expect(allowed.off).toEqual([]);
    expect(allowed.allowed).toEqual([expect.stringContaining("one column per weekday")]);
    expect((await plant(page, five("because"))).off).toEqual([expect.stringContaining("needs a reason")]);
  });
});

for (const brand of BRANDS) {
  test(`${brand}: every screen is on the base grid from 390 to 1920 wide`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const off: string[] = [];
    for (const screen of SCREENS) {
      await open(page, screen, brand);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const r = await page.evaluate(scanGrid);
        expect(r.blocks, `${screen} at ${width}`).toBeGreaterThan(0);
        off.push(...r.off.map((l) => `${screen} at ${width}: ${l}`));
        // A phone keeps the grid's phone margin at both sides, whatever the brand's own is.
        if (width === 390) {
          const margin = await page.evaluate(() => {
            const p = document.querySelector(".orr-page")!;
            return getComputedStyle(p).gridTemplateColumns.split(" ").map(parseFloat);
          });
          expect(margin[0], `${screen} side margin`).toBeCloseTo(16, 0);
          expect(margin[2], `${screen} side margin`).toBeCloseTo(16, 0);
        }
      }
    }
    await open(page, "kit-grid", brand);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(drawGrid);
      await info.attach(`${brand}-${width}-grid`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    }
    expect(off).toEqual([]);
  });
}
