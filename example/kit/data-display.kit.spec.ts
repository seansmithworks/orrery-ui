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
 * data-display.kit.spec.ts: Figure, DataList and RowList, Table, and the charts.
 *
 * On the specimen page, once per panel: semantics (dl, ul, table, role img and its hidden data table), the change's
 * sign beside its status color, row links and buttons with their ring and hit area, the sort button's
 * aria-sort and keys, the one curve the brand picks, axe.
 *
 * On example/fixtures/kit-data-display.html, once per brand and mode: the golden examples render with that brand's
 * kit hooks (row rule, figure weight, chart stroke and curve), and a full-page screenshot is attached to the
 * report. Pixels are evidence, not a gate: CI is Linux and development is macOS.
 */

const block = (page: Page, id: string, name: string) =>
  panel(page, id).locator(`[data-block="${name}"]`);
const cell = (page: Page, id: string, name: string, c: string) =>
  block(page, id, name).locator(`[data-cell="${c}"]`);

/** In-page: the computed value of a custom property on an element. Passed with its name as the argument. */
const prop = (el: Element, name: string) =>
  getComputedStyle(el).getPropertyValue(name).trim();

/** In-page: contrast of a part's text on its row's fill over the page, once the fill has settled. */
async function inkOnRow(row: Element, part: string) {
  const main = row.querySelector(".orr-row__main")!;
  await Promise.all(main.getAnimations().map((a) => a.finished));
  const c = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true })!;
  const lum = (...colors: string[]) => {
    c.clearRect(0, 0, 1, 1);
    for (const x of colors) {
      c.fillStyle = x;
      c.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const page = getComputedStyle(row.closest("main")!).backgroundColor;
  const fill = getComputedStyle(main).backgroundColor;
  const ink = getComputedStyle(row.querySelector(part)!).color;
  const [hi, lo] = [lum(page, fill, ink), lum(page, fill)].sort(
    (a, b) => b - a,
  );
  return (hi + 0.05) / (lo + 0.05);
}

test.describe("specimen", () => {
  test.beforeEach(({ page }) => openSpecimen(page));

  for (const id of PANELS) {
    test.describe(id, () => {
      test("Figure: the number is tabular data, its label sits under it, the change carries its sign and no arrow", async ({
        page,
      }) => {
        const money = cell(page, id, "Figure", "split currency");
        const data = money.locator("data");
        await expect(data).toHaveAttribute("value", "48312.07");
        await expect(data).toHaveText("$48,312.07");
        await expect(money.locator(".orr-figure__fraction")).toHaveText(".07");
        expect(
          await money
            .locator(".orr-figure__value")
            .evaluate((el) => getComputedStyle(el).fontVariantNumeric),
        ).toBe("tabular-nums");
        // Label after the number, never above it.
        expect(
          await money
            .locator(".orr-figure")
            .evaluate((el) =>
              [...el.children].map((c) =>
                c.className.replace("orr-figure__", ""),
              ),
            ),
        ).toEqual(["value", "label"]);

        for (const [c, text, role] of [
          ["positive", "+4.2%", "--positive"],
          ["negative", "-12%", "--negative"],
          ["caution", "+40%", "--caution"],
          ["number change", "-81 signups", "--negative"],
          ["flat", "0%", "--text-muted"],
        ] as const) {
          const change = cell(page, id, "Figure", c).locator(
            ".orr-figure__change",
          );
          await expect(change).toHaveText(text);
          await expect(change.locator("svg")).toHaveCount(0);
          const [color, expected] = await change.evaluate((el, r) => {
            const probe = document.createElement("span");
            probe.style.color = `var(${r})`;
            el.append(probe);
            const e = getComputedStyle(probe).color;
            probe.remove();
            return [getComputedStyle(el).color, e];
          }, role);
          expect(color).toBe(expected);
        }
      });

      test("DataList: a dl of dt and dd pairs, values in tabular numerals", async ({
        page,
      }) => {
        const list = cell(page, id, "DataList", "pairs").locator(
          "dl.orr-datalist",
        );
        await expect(list.locator("> div > dt")).toHaveText([
          "Plan",
          "Seats",
          "Renews",
        ]);
        await expect(list.locator("> div > dd")).toHaveText([
          "Team",
          "12 of 20",
          "Mar 1, 2027",
        ]);
        expect(
          await list
            .locator("dd")
            .first()
            .evaluate((el) => getComputedStyle(el).fontVariantNumeric),
        ).toBe("tabular-nums");
      });

      test("DataList: pairs carry no rule but the one above a bold total", async ({
        page,
      }) => {
        const items = (c: string) =>
          cell(page, id, "DataList", c)
            .locator(".orr-datalist__item")
            .evaluateAll((els) =>
              els.map((el) => {
                const cs = getComputedStyle(el);
                return {
                  rule: cs.borderTopWidth,
                  want: cs.getPropertyValue("--kit-row-rule").trim(),
                  weights: [...el.children].map(
                    (c) => +getComputedStyle(c).fontWeight,
                  ),
                };
              }),
            );
        expect((await items("pairs")).map((i) => i.rule)).toEqual([
          "0px",
          "0px",
          "0px",
        ]);
        const four = await items("with a total");
        const want = four[3].want === "0" ? "0px" : four[3].want;
        expect(four.map((i) => i.rule)).toEqual(["0px", "0px", "0px", want]);
        for (const w of four[3].weights) expect(w).toBeGreaterThanOrEqual(600);
        for (const w of four[2].weights) expect(w).toBeLessThan(600);
      });

      test("DataList: one pair and a total has one rule; a total alone has no rule and no room for one", async ({
        page,
      }) => {
        const items = cell(page, id, "DataList", "with a total").locator(
          ".orr-datalist__item",
        );
        const total = () =>
          items.last().evaluate((el) => {
            const cs = getComputedStyle(el);
            return {
              rule: cs.borderTopWidth,
              style: cs.borderTopStyle,
              margin: cs.marginTop,
              top: cs.paddingTop,
              bottom: cs.paddingBottom,
            };
          });
        const drop = (n: number) =>
          items.evaluateAll(
            (els, k) => els.slice(0, k).forEach((e) => e.remove()),
            n,
          );
        await drop(2);
        await expect(items).toHaveCount(2);
        expect((await total()).style).toBe("solid");
        expect((await total()).margin).not.toBe("0px");
        await drop(1);
        await expect(items).toHaveCount(1);
        const alone = await total();
        expect([alone.rule, alone.margin]).toEqual(["0px", "0px"]);
        expect(alone.top).toBe(alone.bottom);
      });

      test("RowList: the chevron points toward the end side in right-to-left", async ({
        page,
      }) => {
        const list = cell(page, id, "DataList", "rows that open");
        const mark = list.locator(".orr-row__opens").first();
        await expect(mark).toHaveCSS("transform", "none");
        await list.evaluate((el) => el.setAttribute("dir", "rtl"));
        await expect(mark).toHaveCSS("transform", "matrix(-1, 0, 0, 1, 0, 0)");
      });

      test("RowList: the line under a value with a sign starts under the value's words", async ({
        page,
      }) => {
        for (const value of [
          "Done",
          "Waiting on customs in Aberdeen until Monday",
        ]) {
          const [words, meta] = await cell(
            page,
            id,
            "DataList",
            "rows that open",
          )
            .locator(".orr-rows")
            .evaluate((list, v) => {
              (list as HTMLElement).style.width = "240px";
              const end = list.querySelector(".orr-row__end")!;
              end.querySelector(".orr-row__meta")?.remove();
              end.insertAdjacentHTML(
                "beforeend",
                '<span class="orr-row__meta">46 min</span>',
              );
              const text = end.querySelector(".orr-row__trailing")!.lastChild!;
              text.nodeValue = v;
              return [
                text,
                end.querySelector(".orr-row__meta")!.firstChild!,
              ].map((n) => {
                const r = document.createRange();
                r.selectNodeContents(n);
                return r.getBoundingClientRect().left;
              });
            }, value);
          expect(Math.abs(words - meta), value).toBeLessThanOrEqual(0.5);
        }
      });

      test("RowList: a value that fits keeps to one line beside a long title", async ({
        page,
      }) => {
        const lines = await cell(page, id, "DataList", "link rows")
          .locator(".orr-rows")
          .evaluate((list) => {
            (list as HTMLElement).style.width = "300px";
            const row = list.querySelector(".orr-row")!;
            row.querySelector(".orr-row__title")!.textContent =
              "Northwind Traders of Aberdeen and the northern isles";
            const value = row.querySelector(".orr-row__trailing")!;
            value.textContent = "2 h 30 min";
            const r = document.createRange();
            r.selectNodeContents(value);
            return r.getClientRects().length;
          });
        expect(lines).toBe(1);
      });

      test("RowList: a row that opens ends in one chevron, on one line, and its name is only its words", async ({
        page,
      }) => {
        const list = cell(page, id, "DataList", "rows that open");
        const rows = list.locator(".orr-row__main");
        await expect(rows).toHaveCount(2);
        const marks = list.locator(
          ".orr-row__main > .orr-row__opens:last-child > svg[aria-hidden='true']",
        );
        await expect(marks).toHaveCount(2);
        const xs = (l: Locator) =>
          l.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
        const [a, b] = await xs(marks);
        expect(Math.abs(a - b)).toBeLessThanOrEqual(0.5);
        // The signs beside the values still share their own line.
        const [c, d] = await xs(list.locator(".orr-row__trailing > svg"));
        expect(Math.abs(c - d)).toBeLessThanOrEqual(0.5);
        await expect(rows.nth(0)).toHaveAccessibleName(/^Fuel line\s*Done$/);
        // A list that marks its current row shows its choice beside it; a button may act in place.
        for (const c of ["link rows", "button rows", "static rows"])
          await expect(
            cell(page, id, "DataList", c).locator(".orr-row__opens"),
          ).toHaveCount(0);
      });

      test("RowList: no rule touches the current row's fill, and no row changes height", async ({
        page,
      }) => {
        const rows = await cell(page, id, "DataList", "link rows")
          .locator(".orr-row")
          .evaluateAll((els) =>
            els.map((el) => ({
              color: getComputedStyle(el).borderTopColor,
              rule: getComputedStyle(el).borderTopWidth,
              main: el.firstElementChild!.getBoundingClientRect().height,
              height: el.getBoundingClientRect().height,
            })),
          );
        // The second row is the current one: its own rule and the next row's.
        expect(rows.slice(1).map((r) => r.color)).toEqual([
          "rgba(0, 0, 0, 0)",
          "rgba(0, 0, 0, 0)",
        ]);
        for (const r of rows)
          expect(r.height).toBeCloseTo(r.main + parseFloat(r.rule), 1);
      });

      test("RowList: static rows are text, link rows are links, button rows are buttons, current is announced", async ({
        page,
      }) => {
        const stat = cell(page, id, "DataList", "static rows");
        await expect(stat.getByRole("list", { name: "Crew" })).toBeVisible();
        await expect(stat.getByRole("link")).toHaveCount(0);
        await expect(stat.getByRole("button")).toHaveCount(0);

        const links = cell(page, id, "DataList", "link rows").getByRole("link");
        await expect(links).toHaveCount(3);
        await expect(links.nth(0)).toHaveAccessibleName(/Northwind/);
        await expect(links.nth(1)).toHaveAttribute("aria-current", "true");
        await expect(links.nth(0)).not.toHaveAttribute("aria-current", /.*/);

        const buttons = cell(page, id, "DataList", "button rows").getByRole(
          "button",
        );
        await expect(buttons).toHaveCount(2);
        await expect(buttons.nth(0)).toHaveAttribute("type", "button");
      });

      test("RowList: an interactive row draws the ring and is at least the hit target tall", async ({
        page,
      }) => {
        for (const row of [
          cell(page, id, "DataList", "link rows").getByRole("link").first(),
          cell(page, id, "DataList", "button rows").getByRole("button").first(),
        ]) {
          await row.focus();
          await page.keyboard.press("Shift+Tab");
          await page.keyboard.press("Tab");
          await expect(row).toBeFocused();
          expectRing(await focusRing(page, id));
          const box = (await row.boundingBox())!;
          const min = parseFloat(await row.evaluate(prop, "--hit-target-min"));
          expect(box.height).toBeGreaterThanOrEqual(min);
        }
      });

      test("Table: headers are column headers, sort states are aria-sort, numeric columns align to the end", async ({
        page,
      }) => {
        const states = cell(page, id, "Table", "sort states");
        const headers = states.getByRole("columnheader");
        await expect(headers).toHaveCount(3);
        for (const [i, sort] of ["ascending", "none", "descending"].entries()) {
          await expect(headers.nth(i)).toHaveAttribute("scope", "col");
          await expect(headers.nth(i)).toHaveAttribute("aria-sort", sort);
        }
        await expect(
          states.getByRole("button", { name: "Amount" }),
        ).toBeVisible();
        const plain = cell(page, id, "Table", "plain");
        await expect(plain.getByRole("button")).toHaveCount(0);
        await expect(
          plain.getByRole("columnheader").first(),
        ).not.toHaveAttribute("aria-sort", /.*/);
        const align = await plain
          .getByRole("cell", { name: "14" })
          .evaluate((el) => [
            getComputedStyle(el).textAlign,
            getComputedStyle(el).fontVariantNumeric,
          ]);
        expect(align).toEqual(["end", "tabular-nums"]);
      });

      test("Table: the sort button flips aria-sort with Enter, Space and a press; the caller reorders the rows", async ({
        page,
      }) => {
        const live = cell(page, id, "Table", "live");
        const header = live.getByRole("columnheader", { name: "Amount" });
        const button = live.getByRole("button", { name: "Amount" });
        const clients = live.locator("tbody tr td:first-child");
        await expect(header).toHaveAttribute("aria-sort", "none");
        await button.focus();
        await page.keyboard.press("Enter");
        await expect(header).toHaveAttribute("aria-sort", "ascending");
        await expect(clients).toHaveText(["Kiln & Co.", "Northwind", "Harbor"]);
        await page.keyboard.press("Space");
        await expect(header).toHaveAttribute("aria-sort", "descending");
        await expect(clients).toHaveText(["Harbor", "Northwind", "Kiln & Co."]);
        await button.click();
        await expect(header).toHaveAttribute("aria-sort", "ascending");
      });

      test("Table: the sort button draws the ring and reaches the hit target through its pseudo-element", async ({
        page,
      }) => {
        const button = cell(page, id, "Table", "live").getByRole("button", {
          name: "Amount",
        });
        await button.focus();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(button).toBeFocused();
        expectRing(await focusRing(page, id));
        const reach = await button.evaluate((el) => {
          const a = getComputedStyle(el, "::after");
          const r = el.getBoundingClientRect();
          return {
            w: r.width - 2 * parseFloat(a.left),
            h: r.height - 2 * parseFloat(a.top),
            min: parseFloat(
              getComputedStyle(el).getPropertyValue("--hit-target-min"),
            ),
          };
        });
        expect(reach.w).toBeGreaterThanOrEqual(reach.min - 0.5);
        expect(reach.h).toBeGreaterThanOrEqual(reach.min - 0.5);
      });

      test("Charts: a picture named by its summary, a hidden data table, one curve drawn, the brand's stroke", async ({
        page,
      }) => {
        const line = cell(page, id, "Chart", "line");
        await expect(
          line.getByRole("img", { name: "Builds per day rose from 12 to 34." }),
        ).toBeVisible();
        const table = line.locator(".orr-chart__table table");
        await expect(table.getByRole("row")).toHaveCount(10);
        await expect(table.getByRole("rowheader").first()).toHaveText("1");
        await expect(table.getByRole("cell").last()).toHaveText("34");
        const box = (await line.locator(".orr-chart__table").boundingBox())!;
        expect(box.width).toBeLessThanOrEqual(1);
        // The plot's text and marks are inside role img; nothing in it is read on its own.
        await expect(
          line.locator(".orr-chart__figure svg:not([aria-hidden='true'])"),
        ).toHaveCount(0);

        const curves = await line
          .locator(".orr-chart__line")
          .evaluateAll((els) =>
            els.map((el) => ({
              k: el.getAttribute("data-curve"),
              opacity: getComputedStyle(el).opacity,
              stroke: getComputedStyle(el).strokeWidth,
              want: getComputedStyle(el)
                .getPropertyValue("--kit-chart-curve")
                .trim(),
              width: getComputedStyle(el)
                .getPropertyValue("--kit-chart-stroke")
                .trim(),
            })),
          );
        expect(curves).toHaveLength(3);
        for (const c of curves) {
          expect(c.opacity).toBe(c.k === c.want ? "1" : "0");
          expect(c.stroke).toBe(c.width);
        }

        await expect(
          cell(page, id, "Chart", "bar").getByRole("img", {
            name: /Net seats per week/,
          }),
        ).toBeVisible();
        await expect(
          cell(page, id, "Chart", "bar").locator(
            ".orr-chart__bar[data-highlight]",
          ),
        ).toHaveCount(1);
        await expect(
          cell(page, id, "Chart", "sparkline").getByRole("img", {
            name: "Up from 12 to 34",
          }),
        ).toBeVisible();
        // Charts draw with the selected role, not the accent.
        const [stroke, selected] = await line
          .locator(".orr-chart__line")
          .first()
          .evaluate((el) => {
            const probe = document.createElement("span");
            probe.style.color = "var(--selected)";
            el.closest("[data-brand]")!.append(probe);
            const s = getComputedStyle(probe).color;
            probe.remove();
            return [getComputedStyle(el).stroke, s];
          });
        expect(stroke).toBe(selected);
      });

      test("Table: its reach past the text makes nothing scroll", async ({
        page,
      }) => {
        const past = await cell(page, id, "Table", "plain")
          .locator(".orr-table")
          .evaluate((el) => {
            const box = document.createElement("div");
            box.style.overflowX = "auto";
            el.replaceWith(box);
            box.append(el);
            return box.scrollWidth - box.clientWidth;
          });
        expect(past).toBe(0);
      });

      test("axe: the panel, data display blocks included, has no violations", async ({
        page,
      }) => {
        test.setTimeout(120_000);
        expect(await violations(page, id)).toEqual([]);
      });
    });
  }
});

// Brands with a kit section of their own, plus orrery; each in both of its modes.
const BRANDS = ["orrery", "launch", "ledger", "console", "riot"] as const;
const THEMES = ["light", "dark"] as const;

/**
 * In-page: what is wrong with each row at this width, by case. The value sits beside the title while it fits there
 * on one line with the title at its floor. Otherwise it goes under it, and only a word wider than the row breaks.
 * Values with a sign, in a list without pictures, share a column instead: they stay in it and wrap at spaces, a word
 * wider, with its sign, than half the row may break, and under 320px the title may go below its floor.
 */
function rowFaults(list: Element) {
  const faults: string[] = [];
  const say = (bad: boolean, what: string) => bad && faults.push(what);
  const rtl = getComputedStyle(list).direction === "rtl";
  const box = (el: Element) => el.getBoundingClientRect();
  // Distances from the list's start edge, whichever side that is.
  // From where its rows' contents start: a brand that frames its lists sets them in.
  const whole = list.getBoundingClientRect();
  const inset =
    parseFloat(getComputedStyle(list).borderLeftWidth) +
    parseFloat(getComputedStyle(list.querySelector(".orr-row")!).paddingLeft);
  const edge = new DOMRect(
    whole.x + inset,
    whole.y,
    whole.width - 2 * inset,
    whole.height,
  );
  const start = (b: DOMRect) =>
    rtl ? edge.right - b.right : b.left - edge.left;
  const end = (b: DOMRect) => start(b) + b.width;
  const range = (n: Node, from: number, to: number) => {
    const r = document.createRange();
    r.setStart(n, from);
    r.setEnd(n, to);
    return r;
  };
  const texts = (el: Element) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const out: Text[] = [];
    while (walk.nextNode()) out.push(walk.currentNode as Text);
    return out;
  };
  const lines = (r: Range) =>
    new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size;
  /** The width of words on one line, in the font of an element. */
  const natural = (words: string, like: Element) => {
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;white-space:nowrap";
    probe.textContent = words;
    like.append(probe);
    const w = box(probe).width;
    probe.remove();
    return w;
  };

  const get = (name: string) => list.querySelector(`.orr-row__${name}`);
  const text = get("text")!;
  const valueEnd = get("end")!;
  const trailing = get("trailing")!;
  const meta = get("meta");
  const opens = get("opens");
  const main = getComputedStyle(get("main")!);
  const gap = parseFloat(main.columnGap);
  const floor = parseFloat(main.getPropertyValue("--orr-row-text-min")) || 96;
  const room =
    (opens ? start(box(opens)) - gap : edge.width) - start(box(text));

  const title = natural(get("title")!.textContent!, get("title")!);
  const sign = trailing.querySelector(":scope > svg");
  const column = sign !== null && !get("leading");
  const least = column && edge.width < 320 ? 56 : floor;
  say(box(text).width < Math.min(least, title) - 0.5, "title under its floor");

  // Words beside a sign, or under them, have the row less the sign.
  const lead = sign ? 16 + 8 : 0;
  for (const part of [trailing, meta])
    for (const n of part ? texts(part) : [])
      for (const word of n.data.matchAll(/\S+/g)) {
        const r = range(n, word.index, word.index + word[0].length);
        say(
          lines(r) > 1 &&
            natural(word[0], n.parentElement!) <=
              (column ? edge.width / 2 : room) - lead,
          `"${word[0]}" split`,
        );
      }
  const value = list.getAttribute("data-value")!;
  // An amount is one thing to read, so it is on one line at every width.
  if (/amount/.test(value) || (value === "time" && !(column && edge.width < 240)))
    for (const n of texts(trailing))
      say(lines(range(n, 0, n.length)) > 1, `"${n.data}" on two lines`);

  for (const el of [list, ...list.querySelectorAll("*")]) {
    const chevron = el.closest(".orr-row__opens");
    // A row that is a link reaches 8px past its words on both sides; a chevron's box, 4px past its ink.
    if (el.matches(".orr-rows, .orr-row, .orr-row__main") || !box(el).width)
      continue;
    const spare = chevron ? 4.5 : 0.5;
    say(
      start(box(el)) < -spare || end(box(el)) > edge.width + spare,
      `${el.classList[0] ?? el.tagName} leaves the list`,
    );
  }
  for (const n of texts(list))
    for (const b of range(n, 0, n.length).getClientRects())
      say(start(b) < -0.5 || end(b) > edge.width + 0.5, "words leave the list");
  const part = trailing.querySelector(".orr-button, .orr-chip");
  if (part) say(part.scrollWidth > part.clientWidth, "a part is squeezed");

  const under = box(valueEnd).top >= box(text).bottom - 0.5;
  const widest = Math.max(
    (part ? box(part).width : natural(texts(trailing)[0].data, trailing)) +
      lead,
    meta ? natural(meta.textContent!, meta) + lead : 0,
  );
  // Within half a pixel either is right: the browser rounds.
  const spare = room - (floor + gap + widest);
  say(
    spare > 0.5 && under && !column,
    "under the title though it fits beside it",
  );
  say(
    spare < -0.5 && !under && !column,
    "beside the title though it does not fit",
  );
  const ink = (el: Element) => {
    const n = texts(el)[0];
    return Math.min(
      ...[...range(n, 0, n.length).getClientRects()].map((b) => start(b)),
    );
  };
  say(column && under, "leaves its column");
  if (under)
    say(
      Math.abs(start(box(valueEnd)) - start(box(text))) > 0.5,
      "does not start under the title",
    );
  // The two lines end together; in a column of signs, the second starts under the value's words.
  if (meta)
    say(
      Math.abs(
        column
          ? ink(meta) - ink(trailing)
          : end(box(meta)) - end(box(trailing)),
      ) > 0.5,
      "its second line is off",
    );
  for (const el of [opens, get("leading")]) {
    if (!el) continue;
    const row = box(get("main")!);
    const b = box(el);
    say(
      Math.abs(b.top + b.height / 2 - row.top - row.height / 2) > 1,
      "chevron or picture off center",
    );
  }
  return faults.map((f) => `${list.getAttribute("data-case")}: ${f}`);
}

for (const brand of ["orrery", "riot"])
  test(`RowList, ${brand}: at any width a value fits beside the title or goes under it, whole`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto(`/fixtures/kit-rows.html?brand=${brand}`);
    // The widths here are the room a row has: a brand that frames its lists keeps its inset outside them. They are the
    // same for a brand that reads larger, since a phone is no wider for it.
    await page.addStyleTag({
      content: ".orr-rows { box-sizing: content-box !important }",
    });
    const lists = page.locator("[data-case]");
    // 2 directions, 3 hosts, 9 text values in 8 rows each, and 2 parts in 2.
    await expect(lists).toHaveCount(2 * 3 * (4 * 2 * 9 + 2 * 2));
    const table: Record<string, string[]> = {};
    for (const width of [208, 240, 320, 480]) {
      await page.evaluate(
        (w) => document.documentElement.style.setProperty("--w", `${w}px`),
        width,
      );
      const faults = (
        await Promise.all((await lists.all()).map((l) => l.evaluate(rowFaults)))
      ).flat();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        )
      )
        faults.push("the page scrolls sideways");
      table[`${width}px`] = faults;
    }
    expect(table).toEqual({
      "208px": [],
      "240px": [],
      "320px": [],
      "480px": [],
    });
  });

test("RowList: under a value whose sign comes last, the second line starts with the words", async ({
  page,
}) => {
  await page.goto("/fixtures/kit-rows.html");
  const [words, meta] = await page
    .locator('[data-extra="sign last"] .orr-row__end')
    .evaluate((end) =>
      [...end.children].map((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect().left;
      }),
    );
  expect(Math.abs(words - meta)).toBeLessThanOrEqual(0.5);
});

/** In-page: where things are, from the list's start and top edges, and how many lines each run of words takes. */
function measured(list: Element) {
  const rtl = getComputedStyle(list).direction === "rtl";
  // From where its rows' contents start: a brand that frames its lists sets them in.
  const whole = list.getBoundingClientRect();
  const inset =
    parseFloat(getComputedStyle(list).borderLeftWidth) +
    parseFloat(getComputedStyle(list.querySelector(".orr-row")!).paddingLeft);
  const edge = new DOMRect(
    whole.x + inset,
    whole.y,
    whole.width - 2 * inset,
    whole.height,
  );
  const at = (r: Element | Range) => {
    const b = r.getBoundingClientRect();
    const start = rtl ? edge.right - b.right : b.left - edge.left;
    return {
      start,
      end: start + b.width,
      top: b.top - edge.top,
      bottom: b.bottom - edge.top,
    };
  };
  const words = (el: Element) => {
    const r = document.createRange();
    r.selectNodeContents(
      [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE) ?? el,
    );
    const tops = [...r.getClientRects()].map((b) => Math.round(b.top));
    return { ...at(r), lines: new Set(tops).size };
  };
  return {
    width: edge.width,
    rows: [...list.querySelectorAll(".orr-row")].map((row) => {
      const get = (s: string) => row.querySelector(`.orr-row__${s}`);
      const sign = row.querySelector(".orr-row__trailing > svg");
      const meta = get("meta");
      return {
        text: at(get("text")!),
        title: words(get("title")!),
        end: at(get("end")!),
        sign: sign && at(sign),
        value: words(get("trailing")!),
        meta: meta && words(meta),
        chevron: get("opens") && at(get("opens")!),
      };
    }),
  };
}

/** What is wrong with a list whose values share a column: signs in a line, and an end by the chevron. */
function columnFaults({ width, rows }: ReturnType<typeof measured>) {
  const faults: string[] = [];
  const say = (bad: boolean, what: string) => bad && faults.push(what);
  const signs = rows.flatMap((r) => (r.sign ? [r.sign.start] : []));
  say(Math.max(...signs) - Math.min(...signs) > 0.5, "signs off line");
  // The column reaches the gap before the chevron, or the list's end; so do its widest words, while none wrap
  // and no sign has gone above an amount that needs the whole column.
  const stop = rows[0].chevron ? rows[0].chevron.start - 12 : width;
  for (const r of rows)
    say(Math.abs(r.end.end - stop) > 0.5, "column ends early or late");
  if (
    rows.every(
      (r) => r.value.lines === 1 && !(r.sign && r.sign.bottom <= r.value.top),
    )
  )
    say(
      Math.abs(Math.max(...rows.map((r) => r.value.end)) - stop) > 0.5,
      "widest value ends early or late",
    );
  say(
    rows.some((r) => r.end.top >= r.text.bottom - 0.5),
    "value under the title",
  );
  return faults;
}

for (const brand of ["orrery", "riot"]) {
  test(`RowList, ${brand}: a list sized by its content shows every word on one line`, async ({
    page,
  }) => {
    await page.goto(`/fixtures/kit-rows.html?only=content&brand=${brand}`);
    const lists = page.locator("[data-content]");
    // 2 directions, 5 parents, with and without picture and chevron, 2 sizes, 3 rows.
    await expect(lists).toHaveCount(2 * 5 * 4 * 2 * 3);
    const faults: string[] = [];
    for (const list of await lists.all()) {
      const name = await list.getAttribute("data-content");
      const { width, rows } = await list.evaluate(measured);
      const [r] = rows;
      for (const [part, w] of Object.entries({
        title: r.title,
        value: r.value,
        meta: r.meta!,
      }))
        if (w.lines !== 1) faults.push(`${name}: ${part} on ${w.lines} lines`);
      if (r.end.top >= r.text.bottom - 0.5) faults.push(`${name}: value under`);
      if (Math.max(r.end.end, r.title.end) > width + 0.5)
        faults.push(`${name}: leaves the list`);
    }
    expect(faults).toEqual([]);
  });

  test(`RowList, ${brand}: signs stand in one line, in a column that ends by the chevron`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/fixtures/kit-rows.html?only=signs&brand=${brand}`);
    // The widths here are the room a row has: a brand that frames its lists keeps its inset outside them. They are the
    // same for a brand that reads larger, since a phone is no wider for it.
    await page.addStyleTag({
      content: ".orr-rows { box-sizing: content-box !important }",
    });
    const lists = page.locator("[data-signs]");
    // 2 directions, with and without chevron, 2 sizes, 3 lists.
    await expect(lists).toHaveCount(2 * 2 * 2 * 3);
    const toggled = page.locator("[data-toggled]");
    const toggle = page.getByRole("button", { name: "Toggle the signed row" });
    const faults: string[] = [];
    for (const width of [240, 320, 560, 900]) {
      await page.evaluate(
        (w) => document.documentElement.style.setProperty("--w", `${w}px`),
        width,
      );
      for (const list of await lists.all()) {
        const name = `${width}px ${await list.getAttribute("data-signs")}`;
        const at = await list.evaluate(measured);
        const say = (bad: boolean, what: string) =>
          bad && faults.push(`${name}: ${what}`);
        // Size l has no shared column: its amounts are too wide for one in a narrow list.
        if (!name.includes("size l"))
          for (const what of columnFaults(at)) say(true, what);
        for (const r of at.rows) {
          const under = r.end.top >= r.text.bottom - 0.5;
          say(!under && r.text.end > r.end.start + 0.5, "title over the value");
          say(r.value.end > at.width + 0.5, "value leaves the list");
          // An amount never wraps. A phrase at size l may, in a display face too wide for it on a phone.
          const phrase = brand === "riot" && name.includes("size l statuses");
          if (name.includes("amounts") || width >= (phrase ? 560 : 320))
            say(r.value.lines > 1, "value on two lines");
        }
      }
      // A signed row that joins a list brings the column, and takes it away when it leaves.
      const before = await toggled.evaluate(measured);
      await toggle.click();
      const joined = await toggled.evaluate(measured);
      expect(joined.rows).toHaveLength(3);
      for (const what of columnFaults(joined))
        faults.push(`${width}px toggled: ${what}`);
      await toggle.click();
      expect(await toggled.evaluate(measured)).toEqual(before);
    }
    expect(faults).toEqual([]);
  });
}

test.describe("brands", () => {
  for (const brand of BRANDS) {
    for (const theme of THEMES) {
      test(`${brand} ${theme}: the golden examples draw with the brand's kit hooks`, async ({
        page,
      }, info) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(
          `/fixtures/kit-data-display.html?brand=${brand}&theme=${theme}`,
        );
        await expect(
          page.locator("[data-component=Chart] .orr-chart__line").first(),
        ).toBeAttached();

        const root = page.locator("html");
        await expect(root).toHaveAttribute("data-brand", brand);
        const hook = (name: string) => root.evaluate(prop, name);

        const weight = await page
          .locator(".orr-figure__value")
          .first()
          .evaluate((el) => getComputedStyle(el).fontWeight);
        expect(weight).toBe(await hook("--kit-figure-weight"));

        const rule = await hook("--kit-row-rule");
        const rowBorder = await page
          .locator(".orr-row + .orr-row")
          .first()
          .evaluate((el) => getComputedStyle(el).borderTopWidth);
        expect(rowBorder).toBe(rule === "0" ? "0px" : rule);

        // Every payment opens its invoice: one chevron each, on one line.
        const chevrons = await page
          .locator(".orr-row__opens > svg")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
        expect(chevrons).toHaveLength(3);
        expect(new Set(chevrons).size).toBe(1);

        // Under the pointer a row's fill has no rule on either side, as in a Table.
        const second = page.locator(".orr-row").nth(1);
        // At rest the rule is drawn in --line.
        const [atRest, line] = await second.evaluate((el) => {
          const probe = document.createElement("span");
          probe.style.color = "var(--line)";
          el.append(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return [getComputedStyle(el).borderTopColor, c];
        });
        expect(atRest).toBe(line);
        expect(atRest).not.toBe("rgba(0, 0, 0, 0)");
        const before = (await second.boundingBox())!.height;
        await second.locator("a").hover();
        // A framed list keeps them: they are its frame, and the fill stands inside it.
        const framed = (await hook("--kit-row-frame")).trim() === "1";
        for (const n of [1, 2])
          await expect(page.locator(".orr-row").nth(n)).toHaveCSS(
            "border-top-color",
            framed ? atRest : "rgba(0, 0, 0, 0)",
          );
        expect((await second.boundingBox())!.height).toBe(before);
        // Muted words firm on the hover tint, so they still meet AA.
        for (const part of [".orr-row__secondary", ".orr-row__meta"])
          expect(await second.evaluate(inkOnRow, part)).toBeGreaterThanOrEqual(
            4.5,
          );
        await page.mouse.move(0, 0);

        // Bars from zero stand up in every brand: one that writes its corner as a plain 0 must not lose their height.
        const tallest = await page
          .locator("[data-component=Chart] .orr-chart__bars[data-foot] rect")
          .evaluateAll((els) =>
            Math.max(...els.map((el) => el.getBoundingClientRect().height)),
          );
        expect(tallest).toBeGreaterThan(100);

        const want = await hook("--kit-chart-curve");
        const shown = await page
          .locator("[data-component=Chart] .orr-chart .orr-chart__line")
          .evaluateAll((els) =>
            els
              .filter((el) => getComputedStyle(el).opacity === "1")
              .map((el) => el.getAttribute("data-curve")),
          );
        // Line chart and sparkline: one curve each, the brand's.
        expect(shown).toEqual([want]);
        const spark = await page
          .locator(".orr-sparkline .orr-chart__line")
          .evaluateAll((els) =>
            els
              .filter((el) => getComputedStyle(el).opacity === "1")
              .map((el) => el.getAttribute("data-curve")),
          );
        expect(spark).toEqual([want]);

        // No sideways scroll at a phone width either.
        await page.setViewportSize({ width: 375, height: 800 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);

        await page.setViewportSize({ width: 1280, height: 900 });
        await info.attach(`${brand}-${theme}`, {
          body: await page.screenshot({ fullPage: true }),
          contentType: "image/png",
        });
      });
    }
  }
});
