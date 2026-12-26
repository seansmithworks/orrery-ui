import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * A person's own brand: the words on the main button, Delete and a chosen chip read at rest, under the pointer and
 * pressed, as the browser paints them. The brand is made and built here, and worn by the specimen.
 */

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const made: string[] = [];

function brand(accent: string, page: string, text: string) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-words-"));
  made.push(at);
  execFileSync(process.execPath, [
    path.join(REPO, "tokens/new-brand.mjs"),
    "--mine",
    path.join(at, "brand"),
    ...["--page", page, "--text", text, "--accent", accent],
    ...["--font", "Arial", "--corners", "10"],
  ], { cwd: at });
  return execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const { buildBrand } = await import(${JSON.stringify(path.join(REPO, "tokens/lib/brand-folder.mjs"))});
       const b = buildBrand(${JSON.stringify(path.join(at, "brand"))});
       process.stdout.write(b.css.replace(/@import [^;]+;\\n/g, "") + b.systemCss);`,
    ],
    { encoding: "utf8" },
  );
}
test.afterAll(() =>
  made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

async function wear(page: Page, css: string) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.goto("/fixtures/kit-ground.html?brand=orrery&theme=light&view=states&on=page");
  await page.locator(".orr-button").first().waitFor();
  await page.evaluate((css) => {
    // The specimen's own brand is taken out: an app holds only the person's.
    for (const el of document.querySelectorAll("[data-brand], [data-theme]")) {
      el.removeAttribute("data-brand");
      el.removeAttribute("data-theme");
    }
    document.documentElement.dataset.theme = "light";
    const style = document.createElement("style");
    style.textContent = css + "*, *::before, *::after { transition: none !important; }";
    document.head.append(style);
  }, css);
}

/** Contrast of an element's words on its fill, from the pixels a canvas paints for each. */
const contrast = (el: Locator) =>
  el.evaluate((node) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    const rgb = (value: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = (value: string) =>
      rgb(value)
        .map((n) => n / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const s = getComputedStyle(node);
    const [hi, lo] = [lum(s.color), lum(s.backgroundColor)].sort((a, b) => b - a);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  });

async function states(page: Page, el: Locator) {
  await el.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const rest = await contrast(el);
  await el.hover();
  const hover = await contrast(el);
  await page.mouse.down();
  const press = await contrast(el);
  await page.mouse.move(0, 0);
  await page.mouse.up();
  return { rest, hover, press };
}

const FREE = ":not([data-disabled], [data-loading], [data-ground] *, .orr-bleed *)";
for (const [name, accent, page_, text] of [
  ["red #d01f1f", "#d01f1f", "#f4f7f2", "#17261f"],
  ["rose #d13d5f", "#d13d5f", "#ffffff", "#111111"],
  ["yellow", "#ffd400", "#ffffff", "#111111"],
  ["navy", "#0b1f3a", "#ffffff", "#111111"],
  ["lime", "#c6ff00", "#ffffff", "#111111"],
  ["black", "#000000", "#ffffff", "#111111"],
  ["red page", "#ffffff", "#c1121f", "#ffffff"],
]) {
  test(`words read at rest, hover and press: ${name}`, async ({ page }, info) => {
    await wear(page, brand(accent, page_, text));
    const got: Record<string, unknown> = {};
    for (const [part, selector] of [
      ["primary", `.orr-button[data-variant="primary"]:not([data-tone])${FREE}`],
      ["delete", `.orr-button[data-variant="primary"][data-tone="negative"]${FREE}`],
      ["chip", `.orr-chip[data-pressed][data-selectable]${FREE}`],
    ]) {
      const el = page.locator(selector).first();
      if (!(await el.count())) continue;
      const s = await states(page, el);
      got[part] = s;
      for (const [state, value] of Object.entries(s))
        expect.soft(value, `${part} ${state}`).toBeGreaterThanOrEqual(4.5);
    }
    console.log(`MEASURED ${name} ${JSON.stringify(got)}`);
    expect(Object.keys(got)).toContain("primary");
    await info.attach("measured", { body: JSON.stringify(got) });
  });
}
