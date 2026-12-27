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

// ---- The copy add-kit writes, on a page of its own: as an app holds it.

/** A brand made from the answers, copied into an app: the copy's CSS, brand first, then the parts named. */
function copy(
  accent: string,
  more: string[] = [],
  dark: "app" | "system" = "app",
  [page, text] = ["#ffffff", "#111111"],
) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-copy-"));
  made.push(at);
  fs.mkdirSync(path.join(at, "src"));
  fs.writeFileSync(path.join(at, "package.json"), "{}");
  const run = (script: string, args: string[]) =>
    execFileSync(process.execPath, [path.join(REPO, script), ...args], {
      cwd: at,
      stdio: "pipe",
    });
  run("tokens/new-brand.mjs", [
    "--mine",
    "brand",
    ...["--page", page, "--text", text, "--accent", accent, ...more],
    ...["--font", "Arial", "--corners", "10"],
  ]);
  run("scripts/add-kit.mjs", ["--no-install", "--brand", "./brand", "--dark", dark]);
  return [
    "brand/mine.css",
    "brand/mine.system.css",
    "kit/kit.css",
    "kit/control.css",
    "kit/button/button.css",
    "kit/chip/chip.css",
    "kit/bleed/bleed.css",
  ]
    .map((f) => fs.readFileSync(path.join(at, "src/orrery", f), "utf8"))
    .join("\n")
    .replace(/@import [^;]+;\n/g, "");
}

async function show(page: Page, css: string, body: string) {
  await page.setContent(
    `<!doctype html><html><head><style>${css}
      *, *::before, *::after { transition: none !important; }
      body { background: var(--orrery-page); color: var(--orrery-text); padding: 40px; }
    </style></head><body>${body}</body></html>`,
  );
}
const SAVE = `<button class="orr-button" data-variant="primary">Save</button>`;

for (const theme of ["light", "dark"])
  for (const system of ["light", "dark"] as const)
    for (const how of ["class", "data-theme"])
      test(`an app that runs its own dark mode: ${theme} by ${how}, on a ${system} system`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: system });
        await show(page, copy("#d13d5f", ["--dark-accent", "#777777"]), SAVE);
        await page.evaluate(
          ([theme, how]) => {
            const root = document.documentElement;
            if (how === "data-theme") root.dataset.theme = theme;
            else if (theme === "dark") root.classList.add("dark");
          },
          [theme, how],
        );
        const got = await states(page, page.locator(".orr-button"));
        for (const [state, value] of Object.entries(got))
          expect.soft(value, `${state}`).toBeGreaterThanOrEqual(4.5);
      });

/** The css block that follows "recolor one section" in a doc, as written. */
function example(doc: string) {
  const text = fs.readFileSync(path.join(REPO, doc), "utf8");
  const from = text.indexOf("recolor one section");
  return /```css\n([\s\S]*?)```/.exec(text.slice(from))?.[1] ?? "";
}
for (const doc of ["kit/README.md", "scripts/add-kit/guide.md"])
  test(`the section recolor in ${doc}, pasted as written, reads`, async ({
    page,
  }) => {
    const rule = example(doc);
    const section = /^\s*\.([\w-]+)\s*\{/m.exec(rule)?.[1];
    expect(section, "a css block for a section").toBeTruthy();
    await show(
      page,
      copy("#ffd400") + rule,
      `<div class="${section}">${SAVE}
        <button class="orr-chip orr-control" data-selectable data-pressed>Near</button></div>`,
    );
    for (const selector of [".orr-button", ".orr-chip"]) {
      const got = await states(page, page.locator(selector));
      for (const [state, value] of Object.entries(got))
        expect.soft(value, `${selector} ${state}`).toBeGreaterThanOrEqual(4.5);
    }
    // The ring is the section's line color, and is seen on the page.
    await page.locator(".orr-chip").focus();
    await page.keyboard.press("Shift+Tab");
    const ring = await page.locator(".orr-button:focus-visible").evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.outlineColor, getComputedStyle(document.body).backgroundColor];
    });
    expect(ratio(ring[0], ring[1]), ring.join(" on ")).toBeGreaterThanOrEqual(3);
  });

test("a button on a Bleed's picture shades with its own words, not the page's state ink", async ({
  page,
}) => {
  // #d13d5f shades black on the page. On a selected Bleed the button is white with rose words.
  await show(
    page,
    copy("#d13d5f"),
    `<div class="orr-bleed" data-ground="selected"><div class="orr-bleed__over">${SAVE}</div></div>`,
  );
  const button = page.locator(".orr-button");
  await button.hover();
  await page.mouse.down();
  const [r, g] = await button.evaluate((el) => {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
  });
  expect(r, "pressed fill leans to the rose words, not to gray").toBeGreaterThan(g + 8);
});

test("a tinted toggle that is on keeps its words on a red page", async ({
  page,
}) => {
  await show(
    page,
    copy("#f5c01f", [], "app", ["#c1121f", "#ffffff"]),
    `<button class="orr-button" data-variant="quiet" aria-pressed="true">Bold</button>`,
  );
  const toggle = page.locator(".orr-button");
  // The tint may be see-through: it is read as the screen lays it over the page.
  const read = () =>
    toggle.evaluate((el) => {
      const ctx = document.createElement("canvas").getContext("2d")!;
      const paint = (...colors: string[]) => {
        for (const color of colors) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return `rgb(${r}, ${g}, ${b})`;
      };
      const fill = paint(
        getComputedStyle(document.body).backgroundColor,
        getComputedStyle(el).backgroundColor,
      );
      return [paint(getComputedStyle(el).color), fill];
    });
  const got: Record<string, number> = { rest: ratio(...((await read()) as [string, string])) };
  await toggle.hover();
  got.hover = ratio(...((await read()) as [string, string]));
  await page.mouse.down();
  got.press = ratio(...((await read()) as [string, string]));
  console.log("toggle on a red page", JSON.stringify(got));
  for (const [state, value] of Object.entries(got))
    expect.soft(value, state).toBeGreaterThanOrEqual(4.5);
});

/** WCAG 2.2 contrast of two rgb() colors. */
function ratio(a: string, b: string) {
  const lum = (v: string) =>
    (v.match(/\d+(\.\d+)?/g) ?? [])
      .slice(0, 3)
      .map((n) => Number(n) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
