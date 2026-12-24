import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS, FOCUS_SENTINEL } from "./kit-test";
import { LINEUP_BRANDS, doubleText } from "./page-brand";

/**
 * shell.kit.spec.ts: AppShell, Sidebar, NavList, PageHeader, Section, Page, Split and Stack on one app screen
 * (fixtures/kit-shell.html), in every brand and mode, on a desktop (1440 wide) and a phone (390 wide).
 *
 * The screen sets no look of its own, so these prove the brand's composition reaches the layout through tokens:
 *  - grid: the Page column's width and start offset follow --kit-layout-max-width, -gutter and -lead, and Split's
 *    panes follow --kit-layout-split and meet on a column of the base grid;
 *  - surface: the sidebar's ground follows --kit-layout-step and the header's rule --kit-layout-rule;
 *  - density: Stack's gap is --kit-layout-gap;
 *  - the current NavList item takes the brand's fill and weight and never a bar on its edge;
 *  - the six brands lay out six different screens with zero props.
 * Then behavior: the phone drawer (a modal Dialog), the TabBar swap, the aside, a Group's toggle, hit areas and axe.
 * PageHeader's actions center on its title block, with and without a description.
 * Each desktop and phone screen is attached as a screenshot (no pixel baseline: the look awaits Sean's review).
 */

const BRANDS = [
  ["orrery", ["light", "dark"]],
  ["solar", ["dark"]],
  ["launch", ["light", "dark"]],
  ["ledger", ["light", "dark"]],
  ["console", ["light", "dark"]],
  ["riot", ["light", "dark"]],
] as const;

async function open(
  page: Page,
  brand: string,
  theme: string,
  width: number,
  extra = "",
) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.setViewportSize({ width, height: 900 });
  await page.goto(
    `/fixtures/kit-shell.html?brand=${brand}&theme=${theme}${extra}`,
  );
  await expect(page.locator(".orr-shell")).toBeVisible();
}

/** In-page: the composition as rendered, and the tokens it should follow. */
function measure() {
  const root = document.documentElement;
  const num = (name: string) =>
    parseFloat(getComputedStyle(root).getPropertyValue(name));
  const px = (name: string) => {
    const probe = document.createElement("div");
    probe.style.width = `var(${name})`;
    document.body.append(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return w;
  };
  // Every color as "r g b a" in 0-255 (alpha 0-1): color-mix() results compute as color(srgb ...), roles as rgb().
  const norm = (c: string) => {
    const n = c.match(/[\d.]+/g)!.map(Number);
    const [r, g, b, a = 1] = c.startsWith("color(") ? n : n;
    const k = c.startsWith("color(") ? 255 : 1;
    return [r, g, b]
      .map((v) => Math.round(v * k))
      .concat(a)
      .join(" ");
  };
  const color = (value: string) => {
    const probe = document.createElement("div");
    probe.style.color = value;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return norm(c);
  };
  const box = (sel: string) =>
    document.querySelector(sel)!.getBoundingClientRect();
  const page = box(".orr-page");
  const header = box(".orr-pageheader");
  const main = box(".orr-split__main");
  const side = box(".orr-split__side");
  const current = document.querySelector(
    '.orr-sidebar .orr-navlist__item[aria-current="page"]',
  )!;
  const items = [
    ...document.querySelectorAll(".orr-shell__sidebar .orr-navlist__item"),
  ];
  const stack = document.querySelector(".orr-section__body > .orr-stack")!;
  return {
    tokens: {
      max: px("--kit-layout-max-width"),
      gutter: px("--kit-layout-gutter"),
      lead: num("--kit-layout-lead"),
      split: num("--kit-layout-split"),
      gap: px("--kit-layout-gap"),
      rule: px("--kit-layout-rule"),
      step: num("--kit-layout-step"),
      sidebar: px("--kit-sidebar-width"),
      fill: num("--kit-nav-active-fill"),
      weight: getComputedStyle(root)
        .getPropertyValue("--kit-nav-active-weight")
        .trim(),
      page: color("var(--page)"),
      layer1: color("var(--layer-1)"),
      current: color(
        "color-mix(in srgb, transparent, var(--selected) calc(var(--kit-nav-active-fill) * 100%))",
      ),
    },
    pageWidth: page.width,
    columnLeft: header.left - page.left,
    columnWidth: header.width,
    mainWidth: main.width,
    sideWidth: side.width,
    sideBesideMain: Math.abs(side.top - main.top) < 1,
    stackGap: parseFloat(getComputedStyle(stack).rowGap),
    sidebarWidth: box(".orr-shell__sidebar").width,
    sidebarBg: norm(
      getComputedStyle(
        document.querySelector(".orr-shell__sidebar .orr-sidebar")!,
      ).backgroundColor,
    ),
    headerRule: parseFloat(
      getComputedStyle(document.querySelector(".orr-shell__header")!)
        .borderBottomWidth,
    ),
    currentBg: norm(getComputedStyle(current).backgroundColor),
    currentWeight: getComputedStyle(current).fontWeight,
    currentCount: document.querySelectorAll(
      '.orr-shell__sidebar [aria-current="page"]',
    ).length,
    edgeBands: items
      .map((el) => getComputedStyle(el))
      .filter(
        (s) =>
          parseFloat(s.borderLeftWidth) > 0 ||
          parseFloat(s.borderRightWidth) > 0 ||
          (s.boxShadow.includes("inset") && !s.boxShadow.startsWith("none")),
      ).length,
    shortestItem: Math.min(
      ...items
        .map((el) => el.getBoundingClientRect().height)
        .filter((h) => h > 0),
    ),
    headingCase: [...document.querySelectorAll(".orr-navlist__heading")].map(
      (el) =>
        `${getComputedStyle(el).textTransform} ${getComputedStyle(el).letterSpacing}`,
    ),
  };
}

const close = (a: number, b: number, by = 1.5) =>
  expect(Math.abs(a - b), `${a} vs ${b}`).toBeLessThanOrEqual(by);

for (const [brand, themes] of BRANDS) {
  for (const theme of themes) {
    test.describe(`${brand} ${theme}`, () => {
      test("desktop: the composition follows the brand's layout tokens", async ({
        page,
      }, info) => {
        await open(page, brand, theme, 1440);
        const m = await page.evaluate(measure);
        const t = m.tokens;

        // grid: the column is the brand's cap (or what fits), offset by the gutter plus the lead's share of the rest.
        const avail = m.pageWidth - 2 * t.gutter;
        close(m.columnWidth, Math.min(t.max, avail));
        close(m.columnLeft, t.gutter + Math.max(0, avail - t.max) * t.lead);
        // grid: Split's panes in the brand's ratio, side by side on a desktop.
        expect(m.sideBesideMain).toBe(true);
        // The main pane also holds the gutters its extra shares span (kit/layout/layout.css).
        close(m.mainWidth, t.split * m.sideWidth + (t.split - 1) * t.gap, 0.5);
        // density: Stack's default gap is the brand's.
        close(m.stackGap, t.gap, 0.01);
        // surface: the sidebar's width and ground, and the rule under the header.
        close(m.sidebarWidth, t.sidebar, 0.5);
        expect(m.sidebarBg).toBe(t.step === 0 ? t.page : t.layer1);
        close(m.headerRule, t.rule, 0.01);
        // NavList: one current item, in the brand's fill and weight, no bar on any row's edge, 44px rows, plain headings.
        expect(m.currentCount).toBe(1);
        expect(m.currentBg).toBe(t.current);
        expect(m.currentWeight).toBe(t.weight);
        expect(m.edgeBands).toBe(0);
        expect(m.shortestItem).toBeGreaterThanOrEqual(44);
        for (const h of m.headingCase) expect(h).toBe("none normal");

        await info.attach(`${brand}-${theme}-desktop`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
      });

      test("phone: the sidebar moves into a drawer behind the menu button", async ({
        page,
      }, info) => {
        await open(page, brand, theme, 390);
        await expect(page.locator(".orr-shell__sidebar")).toBeHidden();
        const menu = page.getByRole("button", { name: "Menu" });
        await expect(menu).toBeVisible();
        // Split stacks: the side pane drops below the main pane.
        const [main, side] = await Promise.all([
          page.locator(".orr-split__main").boundingBox(),
          page.locator(".orr-split__side").boundingBox(),
        ]);
        expect(side!.y).toBeGreaterThan(main!.y + main!.height - 1);
        await info.attach(`${brand}-${theme}-phone`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });

        await menu.focus();
        await page.keyboard.press("Enter");
        const drawer = page.getByRole("dialog", { name: "Menu" });
        await expect(drawer).toBeVisible();
        await page.waitForFunction(() =>
          ((s) => s.opacity === "1" && s.transform === "none")(
            getComputedStyle(document.querySelector(".orr-shell__drawer")!),
          ),
        );
        const box = await drawer.boundingBox();
        expect(box!.x).toBe(0);
        expect(box!.height).toBe(900);
        await info.attach(`${brand}-${theme}-drawer`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
        // Following a link closes the drawer and opens that page.
        await drawer.getByRole("link", { name: /Signals/ }).click();
        await expect(drawer).toBeHidden();
        await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect(
          page
            .locator(".orr-shell__sidebar")
            .getByRole("link", { name: /Signals/ }),
        ).toHaveAttribute("aria-current", "page");
      });
    });
  }
}

test("the six brands compose six different screens with zero props", async ({
  page,
}) => {
  const seen = new Map<string, string>();
  for (const [brand] of BRANDS) {
    await open(page, brand, brand === "solar" ? "dark" : "light", 1440);
    const m = await page.evaluate(measure);
    const key = [
      Math.round(m.columnLeft),
      Math.round(m.columnWidth),
      m.tokens.split,
      Math.round(m.sidebarWidth),
      m.tokens.step,
      m.tokens.rule,
      m.tokens.fill,
      m.currentWeight,
    ].join(" ");
    expect(
      seen.get(key),
      `${brand} lays out like ${seen.get(key)}`,
    ).toBeUndefined();
    seen.set(key, brand);
  }
});

test("drawer: Escape closes it and focus returns to the menu button", async ({
  page,
}) => {
  await open(page, "orrery", "light", 390);
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
  await expect(menu).toBeFocused();
});

test("tabBar: a phone shows the TabBar in place of the menu button; a desktop hides it", async ({
  page,
}) => {
  await open(page, "ledger", "light", 390, "&tabbar=1");
  await expect(
    page.getByRole("navigation", { name: "Main tabs" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Menu" })).toHaveCount(0);
  await expect(page.locator(".orr-shell__header")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("navigation", { name: "Main tabs" }),
  ).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("aside: right of main on a desktop, below it on a phone", async ({
  page,
}) => {
  await open(page, "riot", "light", 1440, "&aside=1");
  const aside = page.getByRole("complementary", { name: "Details" });
  const main = page.getByRole("main");
  let [a, m] = [await aside.boundingBox(), await main.boundingBox()];
  expect(a!.x).toBeGreaterThanOrEqual(m!.x + m!.width - 1);
  await page.setViewportSize({ width: 390, height: 900 });
  [a, m] = [await aside.boundingBox(), await main.boundingBox()];
  expect(a!.y).toBeGreaterThanOrEqual(m!.y + m!.height - 1);
});

test("NavList.Group: the toggle opens and closes its list from the keyboard", async ({
  page,
}) => {
  await open(page, "orrery", "light", 1440);
  const nav = page.locator(".orr-shell__sidebar");
  const toggle = nav.getByRole("button", { name: "Reports" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByRole("link", { name: "Weekly" })).toBeHidden();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Weekly" })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("NavList: Section headings name their lists; the current link is aria-current", async ({
  page,
}) => {
  await open(page, "orrery", "light", 1440);
  const nav = page.locator(".orr-shell__sidebar");
  await expect(nav.getByRole("list", { name: "Workspace" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Signals 3" })).toBeVisible();
});

for (const [brand, theme, width] of [
  ["orrery", "light", 1440],
  ["orrery", "dark", 390],
  ["riot", "light", 1440],
  ["solar", "dark", 390],
  ["ledger", "dark", 1440],
] as const) {
  test(`axe: ${brand} ${theme} at ${width}`, async ({ page }) => {
    await open(page, brand, theme, width, "&aside=1");
    const result = await new AxeBuilder({ page })
      .withTags(TAGS)
      .exclude(FOCUS_SENTINEL)
      .analyze();
    expect(
      result.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target.join(" ")),
      })),
    ).toEqual([]);
  });
}

test.describe("PageHeader: the actions line up with the title block", () => {
  /** In-page: the header at one size, with or without its description: the title block's box and the buttons'. */
  function header(args: { size: "m" | "l"; described: boolean }) {
    const el = document.querySelector<HTMLElement>(".orr-pageheader")!;
    el.dataset.size = args.size;
    const words = el.querySelector<HTMLElement>(
      ".orr-pageheader__description",
    )!;
    words.style.display = args.described ? "" : "none";
    const titles = el
      .querySelector(".orr-pageheader__titles")!
      .getBoundingClientRect();
    const buttons = [
      ...el.querySelectorAll(".orr-pageheader__actions > *"),
    ].map((b) => b.getBoundingClientRect());
    const top = Math.min(...buttons.map((b) => b.top));
    const bottom = Math.max(...buttons.map((b) => b.bottom));
    return {
      wrapped: top >= titles.bottom,
      gap: top - titles.bottom,
      center: (top + bottom) / 2 - (titles.top + titles.bottom) / 2,
      bottom: bottom - titles.bottom,
    };
  }

  const check = async (page: Page, wrapped: boolean) => {
    for (const described of [true, false]) {
      const m = await page.evaluate(header, { size: "m", described });
      const l = await page.evaluate(header, { size: "l", described });
      const what = described ? "with a description" : "without one";
      expect(m.wrapped, what).toBe(wrapped);
      if (wrapped) close(m.gap, 16, 0.5);
      else close(m.center, 0, 0.5);
      if (l.wrapped) close(l.gap, 16, 0.5);
      else close(l.bottom, 0, 0.5);
    }
  };

  for (const [brand, theme] of LINEUP_BRANDS)
    test(`${brand} ${theme}: centered on a desktop, --space-16 below on a phone, size l on the title's foot`, async ({
      page,
    }) => {
      await open(page, brand, theme, 1280);
      await check(page, false);
      await page.setViewportSize({ width: 320, height: 900 });
      await check(page, true);
    });

  test("right to left, and at 200% text", async ({ page }) => {
    await open(page, "orrery", "light", 1280);
    await page.evaluate(() => (document.documentElement.dir = "rtl"));
    await check(page, false);
    await doubleText(page);
    await check(page, false);
  });
});
