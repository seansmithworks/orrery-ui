import { existsSync, readdirSync } from "node:fs";
import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * controls.kit.spec.ts: a RowList whose rows end in controls (fixtures/kit-controls.html), and the page they make, the
 * member list (kit/datalist/MemberList.example.tsx). Each control keeps its column from row to row, whatever the words
 * in it; in a narrow list they go under the text; an address breaks after its @ or before a dot; a repeated delete is quiet
 * until it is pointed at. Then PageHeader's title and action on one line, and a Select's text on touch.
 */

const BRANDS = [
  ["orrery", "light"],
  ["orrery", "dark"],
  ["riot", "light"],
  ["launch", "light"],
  ["console", "light"],
  ["solar", "dark"],
] as const;
/** Every brand in the repo. */
const FOLDER = new URL("../../tokens/brands/", import.meta.url);
const EVERY = readdirSync(FOLDER).filter((brand) =>
  existsSync(new URL(`${brand}/brand.tokens.json`, FOLDER)),
);
/** The lists in view, by what their rows end in. */
const KINDS = [
  "icons",
  "words",
  "three",
  "component",
  "missing first",
  "missing last",
  "own word",
  "stack",
  "stack of one",
  "one",
];

async function open(
  page: Page,
  view: string,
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
  await expect(
    page.locator(".orr-pageheader, .orr-rows, .orr-button").first(),
  ).toBeVisible();
}
const listWidth = (page: Page, w: number) =>
  page.evaluate(
    (w) => document.documentElement.style.setProperty("--w", `${w}px`),
    w,
  );
const sideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Every type step the page has, at twice its size. */
const doubleText = (page: Page) =>
  page.evaluate(() => {
    const own = getComputedStyle(document.documentElement);
    for (const sheet of document.styleSheets)
      for (const rule of sheet.cssRules)
        if (rule instanceof CSSStyleRule)
          for (const name of rule.style)
            if (/^--type-size-\d+$/.test(name))
              document.documentElement.style.setProperty(
                name,
                `${2 * parseFloat(own.getPropertyValue(name))}px`,
              );
  });

/** In-page: every row's text, picture and controls, measured from the list's start edge. */
function measure(list: Element) {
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
  const at = (el: Element | null) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const start = rtl ? edge.right - b.right : b.left - edge.left;
    return { start, end: start + b.width, top: b.top, bottom: b.bottom };
  };
  return {
    width: edge.width,
    // Two controls, one with words, go under the text below 34 letter heights: sooner where a brand's text is larger.
    stacks: list.clientWidth < 34 * parseFloat(getComputedStyle(list).fontSize),
    rows: [...list.querySelectorAll(".orr-row")].map((row) => ({
      picture: at(row.querySelector(".orr-row__leading > *")),
      title: at(row.querySelector(".orr-row__title")),
      text: at(row.querySelector(".orr-row__text"))!,
      controls: [...row.querySelectorAll(".orr-select, .orr-button")].map(
        (el) => ({
          ...at(el)!,
          select: el.matches(".orr-select"),
          icon: el.matches("[data-icon]"),
        }),
      ),
    })),
  };
}
type Row = ReturnType<typeof measure>["rows"][number];
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

/** What is wrong with a list, for a reader who looks down its columns. */
function faults(
  { width, rows }: ReturnType<typeof measure>,
  kind: string,
  stacked: boolean,
) {
  const out: string[] = [];
  const say = (bad: boolean, what: string) => bad && out.push(what);
  const held = rows.filter((r) => r.controls.length);
  say(held.length < 2, "no controls");
  if (held.length < 2) return out;
  say(spread(rows.map((r) => r.text.start)) > 0.5, "text off line");
  const selects = held.flatMap((r) => r.controls.filter((c) => c.select));
  if (selects.length) {
    say(spread(selects.map((c) => c.start)) > 0.5, "selects start off line");
    say(spread(selects.map((c) => c.end)) > 0.5, "selects end off line");
    say(
      selects.some((c) => c.end - c.start < 100),
      "a select is too narrow",
    );
    say(
      !stacked && selects.some((c) => c.end - c.start > 200),
      "a select is too wide",
    );
  }
  const last = held.flatMap((r) =>
    r.controls.filter((c) => !c.select).slice(-1),
  );
  say(spread(last.map((c) => c.end)) > 0.5, "last controls end off line");
  say(
    last.some((c) => c.end < width - 1 || c.end > width + 16.5),
    "the last control is not at the end",
  );
  for (const r of held) {
    const under = r.controls.every((c) => c.top >= r.text.bottom);
    const beside = r.controls.every((c) => c.start >= r.text.end);
    say(stacked ? !under : !beside, stacked ? "not under" : "not beside");
    if (stacked && r.controls[0].select)
      say(
        Math.abs(r.controls[0].start - r.text.start) > 0.5,
        "controls off the text",
      );
    r.controls.slice(1).forEach((c, i) =>
      say(
        // On one line; on two, the space is above.
        c.top < r.controls[i].bottom
          ? c.start - r.controls[i].end < 11.5
          : c.top - r.controls[i].bottom < 11.5,
        "controls too close",
      ),
    );
  }
  return out.map((f) => `${kind}: ${f}`);
}
const picturesOff = (rows: Row[]) =>
  rows.filter((r) => {
    if (!r.picture) return false;
    const middle = (r.picture.top + r.picture.bottom) / 2;
    // Within the first two lines, and never above the text by more than the picture stands out of them.
    return middle < r.text.top || middle > r.title!.bottom + 14;
  }).length;

/** In-page: the lines an address takes, as words. */
function lines(el: Element) {
  const out: string[] = [];
  let top = NaN;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode())
    for (let i = 0; i < n.textContent!.length; i++) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const y = r.getBoundingClientRect().top;
      if (Math.abs(y - top) > 2 || Number.isNaN(top)) out.push("");
      top = y;
      out[out.length - 1] += n.textContent![i];
    }
  return out;
}

test.describe("rows with controls", () => {
  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: controls keep their columns, beside the text at 1200 and under it on a phone`, async ({
      page,
    }) => {
      const table: Record<string, string[]> = {};
      for (const [window, width] of [
        [1200, 1120],
        [390, 358],
        [320, 288],
      ]) {
        await open(page, "list", window, brand, theme);
        await listWidth(page, width);
        const found: string[] = [];
        for (const dir of ["ltr", "rtl"])
          for (const kind of KINDS)
            for (const links of ["", " links"]) {
              const name = `${dir} ${kind}${links}`;
              const list = page.locator(`[data-list="${name}"]`);
              const m = await list.evaluate(measure);
              // One small button never needs a line of its own.
              const stacked = window < 1200 && !/one$/.test(kind);
              found.push(...faults(m, name, stacked));
              if (picturesOff(m.rows)) found.push(`${name}: a picture is low`);
            }
        if ((await sideScroll(page)) > 0) found.push("scrolls sideways");
        table[window] = found;
      }
      expect(table).toEqual({ 1200: [], 390: [], 320: [] });
    });

  test("it goes by the list's own width, not the window's", async ({
    page,
  }) => {
    await open(page, "list", 1200);
    const list = page.locator('[data-list="ltr icons"]');
    await listWidth(page, 360);
    expect(faults(await list.evaluate(measure), "", true)).toEqual([]);
    await listWidth(page, 640);
    expect(faults(await list.evaluate(measure), "", false)).toEqual([]);
  });

  test("a row that opens and has no controls ends in its chevron, on the title's line", async ({
    page,
  }) => {
    await open(page, "list", 1200);
    for (const width of [320, 640]) {
      await listWidth(page, width);
      const at = await page
        .locator('[data-list="ltr icons links"] .orr-row')
        .last()
        .evaluate((row) => {
          const box = (s: string) =>
            row.querySelector(s)!.getBoundingClientRect();
          const [main, opens] = [box(".orr-row__main"), box(".orr-row__opens")];
          return {
            middle: (opens.top + opens.bottom - main.top - main.bottom) / 2,
            end: row.getBoundingClientRect().right - opens.right,
          };
        });
      expect(Math.abs(at.middle)).toBeLessThanOrEqual(1);
      expect(Math.abs(at.end + 4)).toBeLessThanOrEqual(0.5);
    }
  });

  test("controls in the caller's own element go under the text too, and its Select keeps a width", async ({
    page,
  }) => {
    await open(page, "list", 1200);
    const list = page.locator("[data-wrapped]");
    await listWidth(page, 358);
    expect(faults(await list.evaluate(measure), "", true)).toEqual([]);
    await listWidth(page, 640);
    expect(faults(await list.evaluate(measure), "", false)).toEqual([]);
  });

  test("a wrapper that is a column stands beside the text, or under it, and squeezes neither it nor the Select", async ({
    page,
  }) => {
    for (const [window, width] of [
      [1200, 1120],
      [390, 358],
      [320, 288],
    ]) {
      await open(page, "list", window);
      await listWidth(page, width);
      const m = await page.locator("[data-stack]").evaluate(measure);
      const off = m.rows.filter(({ text, controls: [role, trash] }) => {
        const clear =
          window === 1200 ? role.start >= text.end : role.top >= text.bottom;
        return !(
          clear &&
          text.end - text.start > 200 &&
          role.end - role.start > 100 &&
          role.end < width + 0.5 &&
          trash.top >= role.bottom
        );
      });
      expect(off, `${window}`).toEqual([]);
      expect(spread(m.rows.map((r) => r.controls[0].start))).toBeLessThan(0.5);
      const tall = (el: Element) => el.getBoundingClientRect().height;
      const plain = await page
        .locator('[data-list="ltr icons"] .orr-select')
        .first()
        .evaluate(tall);
      expect(plain).toBe(32);
      expect(
        await page
          .locator("[data-stack] .orr-select")
          .evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().height),
          ),
        `Select heights at ${window}`,
      ).toEqual(m.rows.map(() => plain));
    }
  });

  test("a word in a control's place is set and placed as the roles are, wherever it was written", async ({
    page,
  }) => {
    for (const [window, width] of [
      [1200, 1120],
      [390, 358],
      [320, 288],
    ]) {
      await open(page, "list", window);
      await listWidth(page, width);
      const quiet = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--text-muted)";
        return getComputedStyle(probe).color;
      });
      for (const dir of ["ltr", "rtl"])
        for (const kind of ["icons", "component", "own word"]) {
          const at = await page
            .locator(`[data-list="${dir} ${kind}"]`)
            .evaluate((list, stacked) => {
              const text = (el: Element) => {
                const walk = document.createTreeWalker(
                  el,
                  NodeFilter.SHOW_TEXT,
                );
                const range = document.createRange();
                range.selectNodeContents(walk.nextNode()!);
                const box = range.getBoundingClientRect();
                const rtl = getComputedStyle(list).direction === "rtl";
                return { start: rtl ? -box.right : box.left, top: box.top };
              };
              const cell = list.querySelector(".orr-row__actions")!;
              const own = getComputedStyle(cell.firstElementChild ?? cell);
              // Beside the text it lines up with the roles, and under it with the text.
              const beside = list.querySelector(
                stacked ? ".orr-row__title" : ".orr-select__value",
              )!;
              return {
                off: Math.abs(text(cell).start - text(beside).start),
                color: own.color,
                size: own.fontSize,
                role: getComputedStyle(list.querySelector(".orr-select")!)
                  .fontSize,
              };
            }, window < 1200);
          const name = `${window} ${dir} ${kind}`;
          expect(at.off, name).toBeLessThan(0.6);
          expect(at.color, name).toBe(quiet);
          expect(at.size, name).toBe(at.role);
        }
    }
  });

  test("a list in a column that centers takes the width there is", async ({
    page,
  }) => {
    for (const width of [1200, 390]) {
      await open(page, "list", width);
      const [column, list] = await page
        .locator("[data-column], [data-centered]")
        .evaluateAll((els) =>
          els.map((el) => el.getBoundingClientRect().width),
        );
      expect(column).toBeGreaterThan(300);
      expect(list).toBe(column);
    }
  });

  test("a list sized by its content has a width", async ({ page }) => {
    await open(page, "list", 1200);
    const sized = page.locator("[data-sized]");
    const m = await sized.evaluate(measure);
    expect(m.width).toBeGreaterThanOrEqual(240);
    expect(m.rows[0].controls).toHaveLength(2);
    await page.setViewportSize({ width: 320, height: 900 });
    expect((await sized.evaluate(measure)).width).toBeLessThanOrEqual(288);
  });

  test("an address breaks after its @ or before a dot, never in a word", async ({
    page,
  }) => {
    await open(page, "list", 1200);
    for (const width of [288, 358, 480, 500, 640]) {
      await listWidth(page, width);
      const bad: string[] = [];
      for (const kind of KINDS)
        for (const el of await page
          .locator(`[data-list="ltr ${kind}"] .orr-row__secondary`)
          .all()) {
          const out = await el.evaluate(lines);
          out.slice(1).forEach((line, i) => {
            if (!line.startsWith(".") && !out[i].endsWith("@"))
              bad.push(`${kind} ${width}: ${out.join(" / ")}`);
          });
        }
      expect(bad).toEqual([]);
    }
  });

  for (const [brand, theme] of BRANDS)
    test(`text at 200%, ${brand} ${theme}: nothing leaves the list, at 1200, 390 and 320`, async ({
      page,
    }) => {
      for (const [window, width] of [
        [1200, 1120],
        [390, 358],
        [320, 288],
      ]) {
        await open(page, "list", window, brand, theme);
        await listWidth(page, width);
        await doubleText(page);
        await expect(page.locator("[data-list] .orr-select")).not.toHaveCount(
          0,
        );
        expect(
          await sideScroll(page),
          `${brand} ${window}`,
        ).toBeLessThanOrEqual(0);
        const out = await page.locator("[data-list]").evaluateAll((lists) =>
          lists.flatMap((l) => {
            const edge = l.getBoundingClientRect();
            return [
              ...l.querySelectorAll(
                ".orr-select, .orr-button, .orr-row__title, .orr-row__secondary",
              ),
            ]
              .filter((el) => {
                const b = el.getBoundingClientRect();
                return (
                  b.left < edge.left - 16.5 ||
                  b.right > edge.right + 16.5 ||
                  (el.matches(".orr-select") && b.width < 64)
                );
              })
              .map((el) => `${l.getAttribute("data-list")}: ${el.textContent}`);
          }),
        );
        expect(out, `${brand} ${window}`).toEqual([]);
      }
    });

  test("a row that is a link keeps its controls outside it, and both work", async ({
    page,
  }) => {
    await open(page, "list", 1200);
    await listWidth(page, 640);
    const list = page.locator('[data-list="ltr icons links"]');
    await expect(list.locator("a :is(button, [role=combobox])")).toHaveCount(0);
    await list.getByRole("combobox", { name: "Role for Marcus Bell" }).click();
    const option = page.getByRole("option", { name: "Owner" });
    await expect(option).toBeVisible();
    // The list being a size container does not move the popup off its Select.
    const gap = await list.evaluate((l) => {
      const select = l.querySelector(".orr-select[data-open]")!;
      const popup = l.querySelector(".orr-select__popup[data-open]")!;
      return (
        popup.getBoundingClientRect().top -
        select.getBoundingClientRect().bottom
      );
    });
    // The popup may still be growing from --orr-enter-scale.
    expect(Math.abs(gap - 4)).toBeLessThan(4);
    await option.click();
    await expect(
      list.getByRole("combobox", { name: "Role for Marcus Bell" }),
    ).toHaveText("Owner");
    expect(page.url()).not.toContain("#");
    await list.getByRole("link", { name: /Marcus Bell/ }).click();
    expect(decodeURI(page.url())).toContain("#Marcus Bell");
  });

  /** In-page: 21px out from a control's center, each way, still lands on it. */
  const thefts = (list: Locator) =>
    list.evaluate((l) =>
      [...l.querySelectorAll<HTMLElement>(".orr-select, .orr-button")].flatMap(
        (el) => {
          el.scrollIntoView({ block: "center" });
          const b = el.getBoundingClientRect();
          const [x, y] = [b.left + b.width / 2, b.top + b.height / 2];
          return [
            [x - 21, y],
            [x + 21, y],
            [x, y - 21],
            [x, y + 21],
          ]
            .filter(
              ([px, py]) =>
                document
                  .elementFromPoint(px, py)
                  ?.closest(".orr-select, .orr-button") !== el,
            )
            .map(() => el.getAttribute("aria-label") ?? el.textContent);
        },
      ),
    );
  test("every control has a press area of 44px that is its own", async ({
    page,
  }) => {
    for (const [window, width] of [
      [1200, 1120],
      [390, 358],
      [320, 288],
    ]) {
      await open(page, "list", window, "console");
      await listWidth(page, width);
      const lists = page.locator('[data-list^="ltr"]');
      await expect(lists).toHaveCount(2 * KINDS.length);
      for (const list of await lists.all()) {
        await expect(
          list.locator(".orr-select, .orr-button").first(),
        ).toBeVisible();
        expect(
          await thefts(list),
          `${window} ${await list.getAttribute("data-list")}`,
        ).toEqual([]);
      }
    }
  });
});

test.describe("a repeated delete", () => {
  /** In-page: a role, as the color it computes to. */
  const role = (page: Page, name: string) =>
    page.evaluate((name) => {
      const probe = document.createElement("span");
      probe.style.color = `var(--${name})`;
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    }, name);
  /** In-page: how much redder than green a color is, 0 to 1. */
  const red = (el: Element) => {
    const c = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = getComputedStyle(el).color;
    c.fillRect(0, 0, 1, 1);
    const [r, g] = c.getImageData(0, 0, 1, 1).data;
    return (r - g) / 255;
  };
  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: muted at rest, negative under the pointer and while pressed`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "list", 1200, brand, theme);
      const trash = page
        .locator('[data-list="ltr icons"]')
        .getByRole("button", { name: "Remove Marcus Bell" });
      await expect(trash).toHaveCSS("color", await role(page, "text-muted"));
      const rest = await trash.evaluate(red);
      await trash.hover();
      await expect.poll(() => trash.evaluate(red)).toBeGreaterThan(rest + 0.15);
      await page.mouse.down();
      await expect.poll(() => trash.evaluate(red)).toBeGreaterThan(rest + 0.15);
      await page.mouse.up();
    });
});

test.describe("a repeated delete, with no hover", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("takes the negative role while it is pressed", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "buttons", 390);
    expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(
      true,
    );
    const trash = page.getByRole("button", { name: "rest" });
    // Beside the button's own properties, so the mix it takes under a press reads the same.
    const colors = await trash.evaluate((el) =>
      [
        "color-mix(in srgb, var(--negative) var(--orr-tone-share), var(--text))",
        "var(--text-muted)",
      ].map((color) => {
        const probe = el.appendChild(document.createElement("i"));
        probe.style.color = color;
        const made = getComputedStyle(probe).color;
        probe.remove();
        return made;
      }),
    );
    expect(colors[0]).not.toBe(colors[1]);
    await expect(trash).toHaveCSS("color", colors[1]);
    const box = (await trash.boundingBox())!;
    await page.mouse.move(box.x + 16, box.y + 16);
    await page.mouse.down();
    await expect(trash).toHaveCSS("color", colors[0]);
    await page.mouse.up();
  });
});

test.describe("a quiet delete is muted at rest only", () => {
  /** In-page: a button's ink and fill as painted over the page, and the contrast between them. */
  const drawn = (el: Element) => {
    const c = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    const paint = (...layers: string[]) => {
      for (const layer of layers) {
        c.fillStyle = layer;
        c.fillRect(0, 0, 1, 1);
      }
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => {
        const x = v / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const own = getComputedStyle(el);
    const page = getComputedStyle(document.querySelector("main")!);
    const fill = paint(page.backgroundColor, own.backgroundColor);
    const ink = paint(own.color);
    const [hi, lo] = [light(fill), light(ink)].sort((a, b) => b - a);
    return { ink, fill, contrast: (hi + 0.05) / (lo + 0.05) };
  };
  for (const brand of EVERY)
    for (const theme of ["light", "dark"])
      test(`${brand} ${theme}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, "buttons", 1200, brand, theme);
        const button = (name: string) =>
          page.locator(`.orr-button[aria-label="${name}"]`);
        const look = (name: string) => button(name).evaluate(drawn);
        const role = (name: string) =>
          page.evaluate((name) => {
            const probe = document.body.appendChild(
              document.createElement("i"),
            );
            probe.style.color = `var(--${name})`;
            return getComputedStyle(probe).color;
          }, name);
        const [muted, negative] = [
          await role("text-muted"),
          await role("negative"),
        ];
        for (const name of ["rest", "disabled", "disabled on", "sending"])
          await expect(button(name), name).toHaveCSS("color", muted);

        // On, it is any other toggle that is on, with the pointer over it too.
        const on = await look("on");
        expect(on).toEqual(await look("plain on"));
        expect(on.contrast).toBeGreaterThanOrEqual(3);
        await button("plain on").hover();
        const plain = await look("plain on");
        await button("on").hover();
        expect(await look("on")).toEqual(plain);
        expect(plain.contrast).toBeGreaterThanOrEqual(3);

        // While what it opened shows, it is marked in its own role.
        await expect(button("opens")).toHaveCSS("color", negative);
        expect((await look("opens")).contrast).toBeGreaterThanOrEqual(3);
      });
});

test.describe("PageHeader: the title and its action", () => {
  /** In-page: is the action under the title, how wide is the line under the title. */
  const header = (el: Element) => {
    const at = (s: string) => el.querySelector(s)!.getBoundingClientRect();
    const [title, actions, words] = [
      at("h1"),
      at(".orr-pageheader__actions"),
      at(".orr-pageheader__description"),
    ];
    const edge = el.getBoundingClientRect();
    return {
      below: actions.top >= title.bottom,
      atEnd: Math.abs(actions.right - edge.right) < 1,
      words: words.width,
    };
  };
  const at = (page: Page, name: string) =>
    page.locator(`[data-header="${name}"]`).evaluate(header);

  /** In-page: does what the title asks for, eight characters or its longest word, fit the row beside the actions. */
  const fits = (el: Element) => {
    const title = el.querySelector("h1")!;
    const row = el.querySelector(".orr-pageheader__row")!;
    const actions = el.querySelector<HTMLElement>(".orr-pageheader__actions")!;
    const probe = (width: string, text = "") => {
      const span = title.appendChild(document.createElement("span"));
      span.style.cssText = `position: absolute; width: ${width}`;
      span.textContent = text;
      const w = span.getBoundingClientRect().width;
      span.remove();
      return w;
    };
    const asks = Math.max(
      probe("8ch"),
      probe("min-content", title.textContent!),
    );
    actions.style.cssText = "position: absolute; width: max-content";
    const taken = actions.getBoundingClientRect().width;
    actions.style.cssText = "";
    const gap = parseFloat(getComputedStyle(row).columnGap);
    return asks + gap + taken <= row.getBoundingClientRect().width;
  };

  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: share a line on a phone when they fit, by the space there is`, async ({
      page,
    }) => {
      /** The action is beside the title exactly when it fits. A wide face at a large step may not have the room at 320. */
      const besideIfFits = async (name: string, width: number) => {
        const what = `${name} at ${width}`;
        const room = await page
          .locator(`[data-header="${name}"]`)
          .evaluate(fits);
        if (brand === "orrery" || width >= 390)
          expect(room, what).toBe(true);
        expect((await at(page, name)).below, what).toBe(!room);
        return room;
      };
      for (const width of [320, 390]) {
        await open(page, "header", width, brand, theme);
        for (const name of ["short", "wordy"]) {
          const h = await at(page, name);
          if (!(await besideIfFits(name, width))) continue;
          expect(h.atEnd, `${name} at ${width}`).toBe(true);
          expect(h.words).toBeGreaterThanOrEqual(120);
        }
        // A long title wraps before the action goes under it.
        await besideIfFits("long title", width);
        expect((await at(page, "two")).below).toBe(true);
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      }
      // The same narrow box in a wide window.
      await page.setViewportSize({ width: 1200, height: 900 });
      for (const name of ["short", "wordy", "long title", "two"])
        expect((await at(page, name)).below, `${name} at 1200`).toBe(false);
      await page
        .locator("[data-header]")
        .evaluateAll((els) =>
          els.forEach((el) => ((el as HTMLElement).style.width = "358px")),
        );
      expect((await at(page, "short")).below).toBe(false);
      expect((await at(page, "two")).below).toBe(true);
    });

  /** In-page: the boxes the header draws, from its top left corner. */
  const boxes = (el: Element) => {
    const edge = el.getBoundingClientRect();
    const box = (s: string) => {
      const found = el.querySelector(s);
      if (!found) return null;
      const b = found.getBoundingClientRect();
      return {
        left: b.left - edge.left,
        right: edge.right - b.right,
        top: b.top - edge.top,
        bottom: b.bottom - edge.top,
        center: (b.top + b.bottom) / 2 - edge.top,
      };
    };
    return {
      title: box("h1")!,
      titles: box(".orr-pageheader__titles")!,
      words: box(".orr-pageheader__description"),
      action: box(".orr-button")!,
    };
  };
  /** Fonts differ by machine, and Verdana is as wide as any: what a test expects is measured, never assumed. */
  const FONTS = ["", "Verdana"];
  const use = async (page: Page, font: string) => {
    if (font)
      await page.addStyleTag({
        content: `* { font-family: ${font} !important }`,
      });
  };
  /** The actions are whole, under the title, from the row's start, and the description is under them. */
  const expectUnder = async (page: Page, name: string, what: string) => {
    const el = page.locator(`[data-header="${name}"]`);
    const { title, words, action } = await el.evaluate(boxes);
    expect(action.top, what).toBeGreaterThanOrEqual(title.bottom);
    expect(Math.abs(action.left), what).toBeLessThan(1);
    const bottom = await el
      .locator(".orr-pageheader__actions")
      .evaluate(
        (a) =>
          a.getBoundingClientRect().bottom -
          a.closest("[data-header]")!.getBoundingClientRect().top,
      );
    expect(words!.top, what).toBeGreaterThanOrEqual(bottom);
    expect(Math.abs(words!.left), what).toBeLessThan(1);
    expect(Math.abs(words!.right), what).toBeLessThan(1);
  };
  for (const [brand, theme, font] of [
    ...BRANDS.map(([brand, theme]) => [brand, theme, ""]),
    ["orrery", "light", "Verdana"],
  ])
    test(`${brand} ${theme}${font && ` in ${font}`}: on a phone the description runs the full width under both`, async ({
      page,
    }) => {
      for (const width of [320, 390, 479, 768, 1200]) {
        await open(page, "header", width, brand, theme);
        await use(page, font);
        const look = (name: string) =>
          page.locator(`[data-header="${name}"]`).evaluate(boxes);
        for (const name of ["long words", "long words l"]) {
          const { title, titles, words, action } = await look(name);
          const what = `${name} at ${width}`;
          if (width < 480) {
            const beside = await page
              .locator(`[data-header="${name}"]`)
              .evaluate(fits);
            // From 390 a title of 30px or less has room in any font, so a header that always drops the action fails here.
            const step = await page
              .locator(`[data-header="${name}"] h1`)
              .evaluate((h) => parseFloat(getComputedStyle(h).fontSize));
            if (width >= 390 && step <= 30) expect(beside, what).toBe(true);
            if (!beside) {
              await expectUnder(page, name, what);
              continue;
            }
          }
          expect(Math.abs(action.right), what).toBeLessThan(1);
          if (width < 480) {
            // From 440 an l title's line is taller than a button, so the two centers are half of that apart.
            const over = await page
              .locator(`[data-header="${name}"]`)
              .evaluate((el) => {
                const line = parseFloat(
                  getComputedStyle(el.querySelector("h1")!).lineHeight,
                );
                const button = el.querySelector(".orr-button")!;
                return line - button.getBoundingClientRect().height;
              });
            expect(Math.abs(title.center - action.center), what).toBeLessThan(
              Math.max(0, over / 2) + 1,
            );
            expect(Math.abs(words!.left), what).toBeLessThan(1);
            expect(Math.abs(words!.right), what).toBeLessThan(1);
            expect(words!.top, what).toBeGreaterThanOrEqual(action.bottom);
          } else {
            // As it was: the words stay in the title's column, and the action centers on both (l stands on the foot).
            expect(words!.right, what).toBeGreaterThan(action.right + 60);
            expect(
              Math.abs(
                name === "long words"
                  ? titles.center - action.center
                  : titles.bottom - action.bottom,
              ),
              what,
            ).toBeLessThan(1);
          }
        }
        // With no words there is nothing to move: the title is its own height, the action centered on it.
        const { title, titles, action } = await look("no words");
        expect(title.bottom - title.top).toBeCloseTo(
          titles.bottom - titles.top,
        );
        expect(title.bottom - title.top).toBeLessThan(44);
        // Its line wraps by the whole title, which a wide face at a large step may leave no room beside.
        const room = await page
          .locator('[data-header="no words"]')
          .evaluate((el) => {
            const row = el.querySelector(".orr-pageheader__row")!;
            const text = document.createRange();
            text.selectNodeContents(el.querySelector("h1")!);
            const width = (r: Element | Range) =>
              r.getBoundingClientRect().width;
            return (
              width(row) -
              parseFloat(getComputedStyle(row).columnGap) -
              width(text) -
              width(el.querySelector(".orr-pageheader__actions")!)
            );
          });
        if (room >= 0)
          expect(Math.abs(title.center - action.center)).toBeLessThan(1);
        else {
          expect(action.top).toBeGreaterThanOrEqual(title.bottom);
          expect(Math.abs(action.left)).toBeLessThan(1);
        }
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      }
    });

  test("on a phone nothing in it prints over anything else, whatever the actions are", async ({
    page,
  }) => {
    /** In-page: every pair that touches, and how the description lies. */
    const faults = (els: Element[]) =>
      els.flatMap((el) => {
        const name = (el as HTMLElement).dataset.header;
        const edge = el.getBoundingClientRect();
        const rect = (e: Element) => e.getBoundingClientRect();
        const actions = el.querySelector(".orr-pageheader__actions");
        const description = el.querySelector(".orr-pageheader__description");
        if (!actions || !description) return [];
        const title = el.querySelector("h1")!;
        const words = document.createRange();
        words.selectNodeContents(title);
        const parts: [string, DOMRect][] = [
          ["the title", words.getBoundingClientRect()],
          ["the description", rect(description)],
          ...[...actions.querySelectorAll(".orr-button, .orr-select")].map(
            (e): [string, DOMRect] => [e.textContent || "the select", rect(e)],
          ),
        ];
        const found = parts.flatMap(([a, p], i) =>
          parts
            .slice(i + 1)
            .filter(
              ([, q]) =>
                p.left < q.right - 0.5 &&
                q.left < p.right - 0.5 &&
                p.top < q.bottom - 0.5 &&
                q.top < p.bottom - 0.5,
            )
            .map(([b]) => `${name}: ${a} and ${b} overlap`),
        );
        const last = rect(description);
        if (parts.some(([, p]) => p.bottom > last.bottom + 0.5))
          found.push(`${name}: the description is not last`);
        if (
          Math.abs(last.left - edge.left) > 1 ||
          Math.abs(last.right - edge.right) > 1
        )
          found.push(`${name}: the description is not the full width`);
        if (parts.some(([, p]) => p.right > edge.right + 1))
          found.push(`${name}: past the edge`);
        return found;
      });
    const all: Record<number, string[]> = {};
    for (const width of [320, 390, 440, 479])
      for (const view of ["matrix", "header"]) {
        await open(page, view, width);
        const headers = page.locator("[data-header]");
        expect(await headers.count()).toBeGreaterThan(9);
        const found = await headers.evaluateAll(faults);
        if (found.length) all[width] = [...(all[width] ?? []), ...found];
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      }
    expect(all).toEqual({});
  });

  for (const font of FONTS)
    test(`on a phone a short title stays whole, in ${font || "the default font"}`, async ({
      page,
    }) => {
      for (const width of [320, 360, 375, 390]) {
        await open(page, "header", width);
        await use(page, font);
        // One button, one with an icon, and two wide ones; then the same in a card's narrower room.
        for (const room of [width, 263 + width - 375]) {
          const found = await page.locator("[data-header]").evaluateAll(
            (els, room) =>
              els
                .filter((el) => /^(long words|icon|too wide)$/.test((el as HTMLElement).dataset.header!))
                .map((el) => {
                  (el as HTMLElement).style.maxWidth = `${room}px`;
                  const words = document.createRange();
                  words.selectNodeContents(el.querySelector("h1")!);
                  return `${(el as HTMLElement).dataset.header}: ${words.getClientRects().length} line`;
                }),
            room,
          );
          expect(found, `${room} at ${width}`).toEqual([
            "long words: 1 line",
            "icon: 1 line",
            "too wide: 1 line",
          ]);
        }
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      }
    });

  for (const font of FONTS)
    test(`on a phone a long title wraps beside one button or two, and its first line is theirs, in ${font || "the default font"}`, async ({
      page,
    }) => {
      await open(page, "matrix", 390);
      await use(page, font);
      for (const count of ["one", "two"])
        for (const size of ["m", "l"]) {
          const name = `${count}, Everyone in the Aberdeen office, ${size}`;
          const el = page.locator(`[data-header="${name}"]`);
          const beside = await el.evaluate(fits);
          // One button has room in any font; two may not.
          if (count === "one") expect(beside, name).toBe(true);
          if (!beside) {
            await expectUnder(page, name, name);
            continue;
          }
          const { lines, title, buttons } = await el.evaluate((el) => {
            const h1 = el.querySelector("h1")!;
            const words = document.createRange();
            words.selectNodeContents(h1);
            const middle = (b: DOMRect) => (b.top + b.bottom) / 2;
            const lines = [...words.getClientRects()].map(middle);
            return {
              lines: lines.length,
              title: lines[0],
              buttons: [...el.querySelectorAll(".orr-button")].map((b) =>
                middle(b.getBoundingClientRect()),
              ),
            };
          });
          expect(lines, name).toBeGreaterThan(1);
          for (const button of buttons)
            expect(Math.abs(button - title), name).toBeLessThan(1.5);
        }
    });
});

for (const touch of [false, true])
  test.describe(`Select, ${touch ? "on touch" : "with a mouse"}`, () => {
    test.use({ hasTouch: touch, isMobile: touch });
    const type = (el: Element) => {
      const { fontSize, lineHeight } = getComputedStyle(el);
      return { fontSize, lineHeight };
    };
    test("size s has the text of a size s Button, and a 44px press area", async ({
      page,
    }) => {
      await open(page, "list", 390);
      // By role: the last step takes data-size away.
      const select = page.getByRole("combobox").first();
      await expect(select).toHaveAttribute("data-size", "s");
      const button = page
        .locator('.orr-button[data-size="s"]:not([data-icon])')
        .first();
      expect(await select.evaluate(type)).toEqual(await button.evaluate(type));
      expect(
        await select.evaluate((el) => {
          const reach = getComputedStyle(el, "::after");
          return el.getBoundingClientRect().height - 2 * parseFloat(reach.top);
        }),
      ).toBeGreaterThanOrEqual(44);
      // Size m is the form's: 16px on touch, as the Inputs beside it are.
      await select.evaluate((el) => delete (el as HTMLElement).dataset.size);
      await expect(select).toHaveCSS("font-size", touch ? "16px" : "14px");
    });
    test("in a row the role is no larger than the name, and a word in its place is the same size", async ({
      page,
    }) => {
      await open(page, "page", 390);
      const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize);
      const list = page.getByRole("list", { name: "Members" });
      const role = await list.locator(".orr-select").first().evaluate(size);
      const name = await list.locator(".orr-row__title").first().evaluate(size);
      expect(role).toBeLessThanOrEqual(name);
      expect(await list.locator(".orr-row__word").first().evaluate(size)).toBe(
        role,
      );
    });
  });

test.describe("the member list", () => {
  const members = (page: Page) => page.getByRole("list", { name: "Members" });
  const row = (page: Page, name: string) =>
    members(page).getByRole("listitem").filter({ hasText: name });

  test("inviting adds a pending row and says so; the same address is refused", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Email address").fill("Ada@northwind.example");
    await dialog.getByRole("button", { name: "Send invite" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, "ada@northwind.example")).toContainText("Invited");
    await expect(page.locator(".orr-toast")).toContainText(
      "ada@northwind.example",
    );
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    await dialog.getByLabel("Email address").fill("ada@northwind.example");
    await dialog.getByRole("button", { name: "Send invite" }).click();
    await expect(dialog).toContainText("already");
  });

  test("the last owner is locked until there is a second one", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    const priya = row(page, "Priya Raman");
    await expect(priya).toContainText("Owner");
    await expect(priya.locator(".orr-select, .orr-button")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Role for Marcus Bell" }).click();
    await page.getByRole("option", { name: "Owner" }).click();
    await expect(page.locator(".orr-toast")).toContainText("Marcus Bell");
    await expect(priya.locator(".orr-select, .orr-button")).toHaveCount(2);
  });

  test("removing asks first; keeping returns to the button, removing goes to the list and says so", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    const remove = page.getByRole("button", { name: "Remove Marcus Bell" });
    await remove.click();
    const dialog = page.getByRole("dialog", { name: "Remove Marcus Bell?" });
    await dialog.getByRole("button", { name: "Keep" }).click();
    await expect(dialog).toBeHidden();
    await expect(remove).toBeFocused();
    await remove.press("Enter");
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, "Marcus Bell")).toHaveCount(0);
    await expect(page.locator(".orr-toast")).toContainText("Marcus Bell");
    await expect(members(page)).toBeFocused();
  });

  test("a role that is not Owner is kept, and an invited owner does not free the last one", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    const role = (who: string) =>
      page.getByRole("combobox", { name: `Role for ${who}` });
    const choose = async (who: string, name: string) => {
      await role(who).click();
      await page.getByRole("option", { name }).click();
      await expect(role(who)).toHaveText(name);
      await expect(page.getByRole("listbox")).toHaveCount(0);
    };
    await choose("Kenji Watanabe", "Admin");
    await choose("sam.ortiz@northwind.example", "Owner");
    await expect(
      row(page, "Priya Raman").locator(".orr-select, .orr-button"),
    ).toHaveCount(0);
    await expect(role("Kenji Watanabe")).toHaveText("Admin");
  });

  test("the invite opens on its field, and an empty, a short or a malformed address is refused aloud", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    const rows = members(page).getByRole("listitem");
    const before = await rows.count();
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const email = dialog.getByLabel("Email address");
    await expect(email).toBeFocused();
    for (const [address, words] of [
      ["", "Enter an email address."],
      ["ada", "Enter a full address"],
      ["ada@northwind", "Enter a full address"],
      ["marcus@northwind.example", "already on the list"],
    ]) {
      await email.fill(address);
      await expect(dialog.locator(".orr-field__error")).toHaveCount(0);
      // From the field, so focus does not move and nothing reads it again but the announcement.
      await email.press("Enter");
      await expect(dialog.locator(".orr-field__error")).toContainText(words);
      await expect(
        page.locator("[data-ui-sdk-announcer]", { hasText: words }),
      ).toHaveCount(1);
      await expect(email).toBeFocused();
      await expect(email).toHaveAttribute("aria-invalid", "true");
      await expect(rows).toHaveCount(before);
      // Again, with nothing changed: it is said again.
      const again = page.evaluate(
        () =>
          new Promise<string>((said) => {
            const region = document.querySelector(
              '[data-ui-sdk-announcer=""]',
            )!;
            new MutationObserver(
              () => region.textContent && said(region.textContent),
            ).observe(region, { childList: true, characterData: true });
          }),
      );
      await email.press("Enter");
      expect(await again).toContain(words);
      await expect(email).toBeFocused();
    }
  });

  test("canceling the invite in the last row takes it away; focus goes to the list, in the kit's ring", async ({
    page,
  }) => {
    await open(page, "page", 1200);
    const rows = members(page).getByRole("listitem");
    const before = await rows.count();
    await expect(rows.last()).toContainText("sam.ortiz@northwind.example");
    await page
      .getByRole("button", { name: "Cancel invite to sam.ortiz" })
      .press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Cancel invite" }).press("Enter");
    await expect(dialog).toBeHidden();
    await expect(rows).toHaveCount(before - 1);
    await expect(row(page, "sam.ortiz")).toHaveCount(0);
    await expect(page.locator(".orr-toast")).toContainText("Canceled");
    await expect(members(page)).toBeFocused();
    const [ring, accent] = await members(page).evaluate((el) => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = "var(--accent)";
      const { outlineStyle, outlineColor, outlineWidth } = getComputedStyle(el);
      const width = getComputedStyle(el).getPropertyValue("--ring-width");
      return [
        [outlineStyle, outlineColor, outlineWidth],
        ["solid", getComputedStyle(probe).color, width.trim()],
      ];
    });
    expect(ring).toEqual(accent);
  });

  for (const [brand, theme] of BRANDS)
    test(`${brand} ${theme}: columns line up, nothing scrolls sideways, axe is clean`, async ({
      page,
    }) => {
      for (const width of [1200, 390, 320]) {
        await open(page, "page", width, brand, theme);
        const m = await members(page).evaluate(measure);
        expect(m.rows.length).toBeGreaterThan(6);
        expect(faults(m, "page", m.stacks)).toEqual([]);
        expect(await sideScroll(page)).toBeLessThanOrEqual(0);
        const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        expect(
          axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`),
        ).toEqual([]);
      }
      await doubleText(page);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });

  test("forced colors: each control is drawn, and axe is clean", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", "WebKit has no forced colors");
    await page.emulateMedia({ forcedColors: "active" });
    await open(page, "page", 390);
    const trash = page.getByRole("button", { name: "Remove Marcus Bell" });
    const system = (keyword: string) =>
      page.evaluate((k) => {
        const probe = document.createElement("button");
        probe.style.cssText = `color: ${k}; forced-color-adjust: none`;
        document.body.append(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      }, keyword);
    // The page's ink, as a button's is: never the page's own color.
    expect([await system("ButtonText"), await system("CanvasText")]).toContain(
      await trash.evaluate((el) => getComputedStyle(el).color),
    );
    await trash.hover();
    expect(await trash.evaluate((el) => getComputedStyle(el).color)).not.toBe(
      await system("Canvas"),
    );
    const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });
});
