import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * records.kit.spec.ts: a Table with narrow="list" (fixtures/kit-controls.html). Where its columns fit it is a table;
 * where they don't, each row is a record: the name and its controls on one line, then each fact under its label. It is
 * a table to a screen reader at every width: Chromium's own tree is read here, and kit/table/Table.test.tsx holds the
 * roles the parts write for the browsers that drop a table's when its display changes. The rest runs in WebKit too:
 * ORRERY_BROWSERS=all npx playwright test -c example/playwright.config.ts records.kit --project=webkit.
 * The whole page is kit/table/KeyList.example.tsx. Then <code> in a cell, a row and a value: the brand's fixed-width
 * font.
 */

const BRANDS = [
  ["orrery", "light"],
  ["orrery", "dark"],
  ["riot", "light"],
  ["riot", "dark"],
  ["ledger", "light"],
  ["console", "light"],
  ["solar", "dark"],
] as const;

async function open(
  page: Page,
  view: "keys" | "records",
  width: number,
  brand = "orrery",
  theme = "light",
) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ contentType: "text/css", body: "" }),
  );
  await page.setViewportSize({ width, height: 900 });
  await page.goto(
    `/fixtures/kit-controls.html?view=${view}&brand=${brand}&theme=${theme}`,
  );
  await expect(page.locator(".orr-table").first()).toBeVisible();
}
const sideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** In-page: each body row's cells and controls, and which words of the table are drawn. */
function drawn(table: Element) {
  const box = (el: Element) => {
    const b = el.getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  };
  const words = (el: Element) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return box(range as unknown as Element);
  };
  const shown = (el: Element) => {
    const b = el.getBoundingClientRect();
    return b.width > 1 && b.height > 1;
  };
  return {
    table: box(table),
    headers: [...table.querySelectorAll("th")]
      .filter(shown)
      .map((el) => el.textContent),
    rows: [...table.querySelectorAll("tbody tr")].map((row) => ({
      box: box(row),
      cells: [...row.querySelectorAll("td")].map((td) => ({
        ...words(td),
        cell: box(td),
        label: [...td.querySelectorAll('[aria-hidden="true"]:not(svg)')]
          .filter(shown)
          .map((el) => ({ ...box(el), text: el.textContent }))[0],
      })),
      controls: [...row.querySelectorAll(".orr-button")].map(box),
    })),
  };
}
const table = (page: Page, name: string) =>
  page.getByRole("table", { name }).evaluate(drawn);
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

test.describe("API keys", () => {
  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: a table where it is wide`, async ({ page }) => {
      for (const width of [768, 1100]) {
        await open(page, "keys", width, brand, theme);
        const { headers, rows } = await table(page, "API keys");
        expect(headers.slice(0, 4)).toEqual([
          "Name",
          "Key",
          "Created",
          "Last used",
        ]);
        for (const row of rows) {
          expect(spread(row.cells.map((c) => c.cell.top))).toBeLessThan(1);
          expect(row.cells.filter((c) => c.label)).toEqual([]);
          expect(row.controls).toHaveLength(2);
          // One line each: a key is never broken in two.
          for (const c of row.cells.slice(0, 4))
            expect(c.bottom - c.top).toBeLessThan(32);
        }
        for (const i of [0, 1, 2, 3])
          expect(spread(rows.map((r) => r.cells[i].left))).toBeLessThan(1);
      }
    });

  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: a record with labeled facts on a phone`, async ({
      page,
    }) => {
      for (const width of [320, 390]) {
        await open(page, "keys", width, brand, theme);
        const { headers, rows, table: edge } = await table(page, "API keys");
        expect(headers).toEqual([]);
        for (const { cells, controls } of rows) {
          const [name, key, created, used] = cells;
          expect(created.label?.text).toBe("Created");
          expect(used.label?.text).toBe("Last used");
          // The key under the name, then the two facts side by side, all from the same line.
          expect(key.top).toBeGreaterThanOrEqual(name.bottom - 1);
          expect(created.top).toBeGreaterThanOrEqual(key.bottom);
          expect(Math.abs(created.top - used.top)).toBeLessThan(1);
          expect(used.left).toBeGreaterThan(created.right);
          expect(
            spread([name.left, key.left, created.left, edge.left]),
          ).toBeLessThan(1);
          // Rename and revoke beside the name, the last at the edge.
          expect(controls).toHaveLength(2);
          for (const c of controls) {
            expect(c.left).toBeGreaterThan(name.right);
            expect(
              Math.abs((c.top + c.bottom) / 2 - (name.top + name.bottom) / 2),
            ).toBeLessThan(1);
          }
          expect(controls[1].right - edge.right).toBeCloseTo(8, 0);
          expect(controls[1].left - controls[0].right).toBeCloseTo(12, 0);
        }
        // The facts keep their columns from record to record.
        expect(spread(rows.map((r) => r.cells[3].left))).toBeLessThan(1);
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      }
      const { violations } = await new AxeBuilder({ page })
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });

  test("it is a table to a screen reader on a phone too, and each fact is said once", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "only Chromium gives its tree");
    await open(page, "keys", 390);
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
      nodes: { ignored: boolean; role?: { value: string }; name?: { value: string } }[];
    };
    const named = (role: string) =>
      nodes
        .filter((n) => !n.ignored && n.role?.value === role)
        .map((n) => n.name?.value);
    expect(named("table")).toEqual(["API keys"]);
    expect(named("columnheader")).toEqual([
      "Name",
      "Key",
      "Created",
      "Last used",
      "Actions",
    ]);
    expect(named("cell").slice(0, 4)).toEqual([
      "Staging server",
      "sk_live_…9QfT",
      "Dec 18, 2026",
      "Never",
    ]);
  });

  test("rename, revoke and create, by keyboard", async ({ page }) => {
    await open(page, "keys", 390);
    await page.getByRole("button", { name: "Rename Mobile app" }).press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("CI pipeline");
    await page.keyboard.press("Enter");
    await expect(dialog).toContainText("Another key has this name.");
    await dialog.getByLabel("Name").fill("Phone app");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Rename Phone app" }),
    ).toBeFocused();

    await page.getByRole("button", { name: "Revoke Phone app" }).press("Enter");
    await dialog.getByRole("button", { name: "Revoke key" }).press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: "Phone app", exact: true })).toHaveCount(0);
    const create = page.getByRole("button", { name: "Create key" });
    await expect(create).toBeFocused();

    await page.keyboard.press("Enter");
    await dialog.getByLabel("Name").fill("Staging two");
    await page.keyboard.press("Enter");
    await expect(dialog.locator("pre")).toContainText("sk_live_");
    await expect(dialog.getByRole("button", { name: "Done" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: "Staging two", exact: true })).toBeVisible();
  });
});

test("two keys that end in the same four characters are still two keys", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let n = 0;
    crypto.randomUUID = () => `0-0-0-${n++}-00009QfT` as ReturnType<typeof crypto.randomUUID>;
  });
  await open(page, "keys", 390);
  const cell = (name: string) => page.getByRole("cell", { name, exact: true });
  await page.getByRole("button", { name: "Create key" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Twin");
  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect(cell("sk_live_…9QfT")).toHaveCount(2);
  await page.getByRole("button", { name: "Rename Twin" }).press("Enter");
  await dialog.getByLabel("Name").fill("Twin two");
  await page.keyboard.press("Enter");
  await expect(cell("Twin two")).toHaveCount(1);
  await expect(cell("Staging server")).toHaveCount(1);
  await page.getByRole("button", { name: "Revoke Twin two" }).press("Enter");
  await dialog.getByRole("button", { name: "Revoke key" }).press("Enter");
  await expect(cell("Twin two")).toHaveCount(0);
  await expect(cell("Staging server")).toHaveCount(1);
});

test.describe("other records", () => {
  test("whatever takes focus in a header is drawn", async ({ page }) => {
    await open(page, "records", 390);
    const hidden = await page
      .locator("th")
      .locator("a, button, input:not([aria-hidden]), [tabindex='0']")
      .evaluateAll((els) =>
        els
          .filter((el) => (el as HTMLElement).tabIndex >= 0)
          .filter((el) => {
            const th = el.closest("th")!.getBoundingClientRect();
            return th.width <= 1 || th.height <= 1;
          })
          .map((el) => el.textContent),
      );
    expect(hidden).toEqual([]);
    await expect(page.getByRole("link", { name: "Name" })).toBeVisible();
    // The words with nothing to press stay read out only.
    const size = page.getByRole("columnheader", { name: "Size" });
    expect((await size.boundingBox())!.width).toBe(1);
  });

  test("a checkbox stands before the name, on its line", async ({ page }) => {
    for (const width of [320, 390]) {
      await open(page, "records", width);
      const row = page
        .getByRole("table", { name: "Files" })
        .locator("tbody tr")
        .first();
      const at = (sel: string) =>
        row.locator(sel).first().evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const b = (
            el.matches(".orr-checkbox, .orr-button") ? el : range
          ).getBoundingClientRect();
          return { left: b.left, right: b.right, middle: (b.top + b.bottom) / 2, top: b.top };
        });
      const [box, name, trash, size] = [
        await at(".orr-checkbox"),
        await at("th"),
        await at(".orr-button"),
        await at("[data-labeled]"),
      ];
      expect(Math.abs(box.middle - name.middle)).toBeLessThan(1.5);
      expect(Math.abs(trash.middle - name.middle)).toBeLessThan(1.5);
      expect(name.left - box.right).toBeCloseTo(12, 0);
      expect(trash.left).toBeGreaterThan(name.right);
      expect(size.top).toBeGreaterThan(name.middle);
      const colors = await row.evaluate((el) =>
        [el, el.querySelector("th")!].map((e) => getComputedStyle(e).color),
      );
      expect(colors[1]).toBe(colors[0]);
    }
  });

  test("a row's own header is its name, drawn on a phone", async ({ page }) => {
    await open(page, "records", 390);
    const name = page.getByRole("rowheader", { name: "Monday" });
    const box = (await name.boundingBox())!;
    expect(box.width).toBeGreaterThan(100);
    expect(box.height).toBeGreaterThan(16);
    await expect(name).toHaveCSS("font-size", "14px");
  });

  test("with stickyHeader, the headers to sort by stay in view", async ({
    page,
  }) => {
    await open(page, "records", 390);
    await page.setViewportSize({ width: 390, height: 300 });
    const invoices = page.getByRole("table", { name: "Invoices" });
    await invoices
      .locator("tbody tr")
      .nth(1)
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    const sort = invoices.getByRole("button", { name: "Due" });
    const box = (await sort.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeLessThan(40);
    // And over the record that scrolls under it.
    expect(
      await sort.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.left + 4, b.top + b.height / 2));
      }),
    ).toBe(true);
  });

  test("a header to sort by stays; the rest are only read out", async ({
    page,
  }) => {
    await open(page, "records", 390);
    expect((await table(page, "Invoices")).headers).toEqual(["Due", "Amount"]);
    await expect(
      page.getByRole("columnheader", { name: "Due" }),
    ).toHaveAttribute("aria-sort", "ascending");
    await page.setViewportSize({ width: 1100, height: 900 });
    expect((await table(page, "Invoices")).headers).toHaveLength(4);
  });

  test("controls with words go under the facts, and the fill reaches past the text without a scroll", async ({
    page,
  }) => {
    for (const width of [320, 390]) {
      await open(page, "records", width);
      const { rows, table: edge } = await table(page, "Deployments");
      for (const { cells, controls } of rows)
        for (const c of controls) {
          expect(c.top).toBeGreaterThanOrEqual(cells[3].bottom);
          expect(c.left).toBeGreaterThanOrEqual(edge.left - 0.5);
        }
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await page.locator("main").evaluate((el) => (el.style.paddingInline = "0"));
      await page
        .getByRole("table", { name: "Invoices" })
        .locator("tbody tr")
        .nth(1)
        .hover();
      expect(
        await page
          .getByRole("table", { name: "Invoices" })
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);
    }
  });

  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: code in a cell, a row and a value is the brand's fixed-width font`, async ({
      page,
    }) => {
      await open(page, "records", 390, brand, theme);
      const found = await page.locator("code").evaluateAll((els) => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.fontFamily = "var(--font-mono)";
        probe.style.fontSize = "var(--kit-size-small)";
        const want = getComputedStyle(probe);
        return els.map((el) => {
          const own = getComputedStyle(el);
          return (
            own.fontFamily === want.fontFamily && own.fontSize === want.fontSize
          );
        });
      });
      expect(found).toEqual([true, true, true, true]);
      const { violations } = await new AxeBuilder({ page })
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });
});

for (const width of [390, 900])
  test.describe(`a header that sticks, at ${width}`, () => {
    test.beforeEach(async ({ page }) => {
      await open(page, "sticky", width);
      await page.setViewportSize({ width, height: 400 });
    });

    /** In-page: is it what is drawn at its own top, middle and bottom. */
    const seen = (el: Element) => {
      const b = el.getBoundingClientRect();
      return [b.top + 2, (b.top + b.bottom) / 2, b.bottom - 2].every((y) =>
        el.contains(document.elementFromPoint((b.left + b.right) / 2, y)),
      );
    };

    test("a row's own header stays in its row", async ({ page }) => {
      const row = page.locator("tbody tr").nth(5);
      const within = () =>
        row.evaluate((el) => {
          const name = el.querySelector("th")!.getBoundingClientRect();
          return Math.round(name.top - el.getBoundingClientRect().top);
        });
      const before = await within();
      await row.evaluate((el) =>
        window.scrollTo(
          0,
          scrollY +
            el.getBoundingClientRect().top +
            el.getBoundingClientRect().height / 2,
        ),
      );
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
      expect(await within()).toBe(before);
    });

    test("Shift+Tab never stops behind it", async ({ page, browserName }) => {
      const button = (n: number) =>
        page.getByRole("button", { name: `Remove Build ${n}`, exact: true });
      await button(12).focus();
      for (let n = 11; n; n--) {
        await page.keyboard.press(
          `${browserName === "webkit" ? "Alt+" : ""}Shift+Tab`,
        );
        await expect(button(n)).toBeFocused();
        expect(await button(n).evaluate(seen), `build ${n}`).toBe(true);
      }
    });

    test("a button among the controls' own words is drawn", async ({
      page,
    }) => {
      expect(
        await page.getByRole("button", { name: "Add a build" }).evaluate(seen),
      ).toBe(true);
    });
  });
