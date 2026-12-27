import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * A brand that has no colored block (its words could not be read on one): data-ground="accent" leaves the element a
 * plain part of the page, and every part in it looks as it does there. The brand is a real one, a red page made by
 * tokens/new-brand.mjs; the page is the colored ground fixture with that brand in place of its own.
 */

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
let brand = "";

test.beforeAll(() => {
  const app = mkdtempSync(join(tmpdir(), "orrery-no-ground-"));
  try {
    writeFileSync(join(app, "package.json"), "{}");
    execFileSync(
      process.execPath,
      [join(REPO, "tokens/new-brand.mjs"), "--mine", "brand", "--page", "#c1121f", "--text", "#ffffff", "--accent", "#ffffff", "--font", "Inter", "--corners", "10"],
      { cwd: app },
    );
    brand = execFileSync(
      process.execPath,
      ["--input-type=module", "-e", `const { buildBrand } = await import(${JSON.stringify(join(REPO, "tokens/lib/brand-folder.mjs"))}); const b = buildBrand(${JSON.stringify(join(app, "brand"))}); process.stdout.write(b.css + b.systemCss);`],
      { cwd: app, encoding: "utf8" },
    );
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});

async function open(page: Page, on: "accent" | "page", view = "states") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/fixtures/kit-ground.html?brand=orrery&theme=light&view=${view}&on=${on}`);
  await page.getByTestId("ground").waitFor();
  // The fixture's own brand is the first style in the head; this one takes its place.
  await page.evaluate((css) => {
    // The fixture and the kit load Orrery's own brand, which has a block. An app holds only its brand, so whatever
    // else declares the block's variables goes.
    const drop = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule && /^:root|data-brand/.test(rule.selectorText))
          for (const name of [...rule.style])
            if (/^--ground-(accent|page)-/.test(name)) rule.style.removeProperty(name);
        if ("cssRules" in rule) drop((rule as CSSGroupingRule).cssRules);
      }
    };
    document.head.querySelector("style")!.textContent = css;
    for (const sheet of document.styleSheets) drop(sheet.cssRules);
  }, brand);
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
}

/** What is painted, of an element and everything in it. */
const painted = (page: Page, selector: string, at = 0) =>
  page
    .locator(selector)
    .nth(at)
    .evaluate((root) =>
      [root, ...root.querySelectorAll("*")].flatMap((el) =>
        ["", "::before", "::after"].map((pseudo) => {
          const s = getComputedStyle(el, pseudo || null);
          return `${el.tagName} ${el.getAttribute("class")}${pseudo}: ${["color", "background-color", "border-top-color", "border-top-width", "outline-style", "outline-color", "box-shadow", "fill", "stroke"].map((p) => s.getPropertyValue(p)).join(" | ")}`;
        }),
      ),
    );

const ROOT = '[data-testid="ground"]';
const PRESSED =
  ":is(.orr-button, .orr-chip, .orr-tabs__tab, .orr-row__main, .orr-table__row, .orr-select, .orr-input, .orr-textarea, .orr-checkbox, .orr-radio, .orr-switch):not([data-disabled], [disabled])";

test("no colored block: at rest, every part looks as it does on the page", async ({
  page,
}) => {
  const got: Record<string, string[]> = {};
  for (const on of ["page", "accent"] as const) {
    await open(page, on);
    got[on] = await painted(page, ROOT);
  }
  expect(got.page.length).toBeGreaterThan(100);
  expect(got.accent).toEqual(got.page);
});

test("no colored block: under the pointer, pressed and focused, the same", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const got: Record<string, string[]> = {};
  for (const on of ["page", "accent"] as const) {
    await open(page, on);
    const out: string[] = [];
    const parts = page.locator(`${ROOT} ${PRESSED}`);
    const count = await parts.count();
    expect(count).toBeGreaterThan(8);
    for (let i = 0; i < count; i++) {
      const part = parts.nth(i);
      await part.scrollIntoViewIfNeeded();
      await part.hover({ force: true });
      out.push(...(await painted(page, `${ROOT} ${PRESSED}`, i)).map((l) => `hover ${i} ${l}`));
      await page.mouse.down();
      out.push(...(await painted(page, `${ROOT} ${PRESSED}`, i)).map((l) => `press ${i} ${l}`));
      // Let go away from the part, so nothing is changed by it.
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    await open(page, on);
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      out.push(
        await page.evaluate((i) => {
          const el = document.activeElement!;
          const s = getComputedStyle(el);
          return `focus ${i} ${el.tagName} ${el.getAttribute("class")}: ${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} ${s.backgroundColor} ${s.color}`;
        }, i),
      );
    }
    got[on] = out;
  }
  expect(got.accent).toEqual(got.page);
});

test("no colored block: the Ground part and its main button are readable", async ({
  page,
}) => {
  await open(page, "accent", "block");
  const button = page.locator(`${ROOT} .orr-button[data-variant="primary"]`).first();
  expect(await button.evaluate((el) => getComputedStyle(el).backgroundColor)).toMatch(/^(rgb\(255, 255, 255\)|color\(srgb 1 1 1\))$/);
});
