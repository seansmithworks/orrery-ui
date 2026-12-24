import { test, expect, type Page } from "@playwright/test";
import { PANELS, openSpecimen, panel } from "./kit-test";

/**
 * shapes.kit.spec.ts: Gauge, Steps, Bleed, PageHeader size l, NumberInput and a marked LineChart.
 *
 * On the specimen page, once per panel: a gauge's meter role and words, that its fill is cut at the value and its mark
 * and the mark's label stay on the scale, with the bar and with a drawing; a step list's order, its current step, its
 * connector reaching the next marker, and a row that ticks from a press or the keyboard with a 44px target; a bleed that
 * reaches both edges of its page with its words on the page's columns.
 */

const cell = (page: Page, id: string, name: string, c: string) =>
  panel(page, id).locator(`[data-block="${name}"] [data-cell="${c}"]`);

test.beforeEach(({ page }) => openSpecimen(page));

for (const id of PANELS) {
  test.describe(id, () => {
    test("Gauge: a named meter that says its amount and its mark", async ({
      page,
    }) => {
      const meter = cell(page, id, "Gauge", "mark").getByRole("meter", {
        name: "Battery",
      });
      await expect(meter).toHaveAttribute("aria-valuenow", "68");
      await expect(meter).toHaveAttribute(
        "aria-valuetext",
        "68%, Leave at 85%",
      );
      const over = cell(page, id, "Gauge", "negative").getByRole("meter");
      await expect(over).toHaveAttribute("aria-valuenow", "100");
    });

    test("Gauge: the fill is cut at the value, and the mark and its label stay on the scale", async ({
      page,
    }) => {
      const got = await cell(page, id, "Gauge", "mark")
        .locator(".orr-gauge")
        .evaluate((el) => {
          const box = (s: string) =>
            el.querySelector(s)!.getBoundingClientRect();
          const scale = box(".orr-gauge__scale"),
            mark = box(".orr-gauge__mark"),
            label = box(".orr-gauge__mark-label > span");
          return {
            clip: getComputedStyle(el.querySelector(".orr-gauge__fill")!)
              .clipPath,
            mark: ((mark.left + mark.right) / 2 - scale.left) / scale.width,
            inside:
              label.left >= scale.left - 1 && label.right <= scale.right + 1,
            above: label.bottom <= mark.top,
          };
        });
      expect(got.clip).toMatch(/32(\.\d+)?%/);
      expect(got.mark).toBeCloseTo(0.85, 2);
      expect(got.inside).toBe(true);
      expect(got.above).toBe(true);
    });

    test("Gauge: a drawing's two pictures lie on each other", async ({
      page,
    }) => {
      const [a, b] = await cell(page, id, "Gauge", "own drawing")
        .locator("svg")
        .evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            return [r.left, r.top, r.width, r.height];
          }),
        );
      expect(a).toEqual(b);
      expect(a[2]).toBeGreaterThan(100);
    });

    test("Steps: an ordered list, one current step, a word for the finished one", async ({
      page,
    }) => {
      const list = cell(page, id, "Steps", "rest").getByRole("list");
      expect(await list.evaluate((el) => el.tagName)).toBe("OL");
      await expect(list.locator('[aria-current="step"]')).toHaveCount(1);
      await expect(list.locator("li").first()).toContainText("Done");
    });

    test("Steps: every connector ends at the next marker, drawn or not", async ({
      page,
    }) => {
      for (const c of ["rest", "own drawing"]) {
        const gaps = await cell(page, id, "Steps", c)
          .locator("ol")
          .evaluate((ol) => {
            const all = (s: string) =>
              [...ol.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
            const joins = all(".orr-steps__connector"),
              marks = all(".orr-steps__marker");
            return marks
              .slice(1)
              .map((m, i) =>
                Math.abs((m.top + m.bottom) / 2 - joins[i].bottom),
              );
          });
        expect(gaps).toHaveLength(2);
        for (const g of gaps) expect(g).toBeLessThanOrEqual(1);
      }
    });

    test("Steps: a row ticks from its words and from Space, shows the ring on its marker, and is 44px tall", async ({
      page,
    }) => {
      const list = cell(page, id, "Steps", "checkable");
      const print = list.getByRole("checkbox", { name: "Print the label" });
      await expect(print).not.toBeChecked();
      // The checkbox answers over the whole row, so a press on the words lands on it.
      await list.getByText("Print the label").click({ force: true });
      await expect(print).toBeChecked();
      await page.keyboard.press("Space");
      await expect(print).not.toBeChecked();
      const ring = await print.evaluate((el) => {
        const m = el.parentElement!.querySelector(".orr-steps__marker")!;
        const at = (n: Element) => {
          const r = n.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height];
        };
        return {
          style: getComputedStyle(el).outlineStyle,
          input: at(el),
          marker: at(m),
        };
      });
      expect(ring.style).toBe("solid");
      expect(ring.input).toEqual(ring.marker);
      for (const h of await list
        .locator("label")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
        expect(h).toBeGreaterThanOrEqual(44);
    });

    test("Bleed: the picture reaches both edges of the page and its words keep the page's column", async ({
      page,
    }) => {
      const got = await cell(page, id, "Bleed", "title and panel")
        .locator(".orr-page")
        .evaluate((el) => {
          const box = (s: string) =>
            el.querySelector(s)!.getBoundingClientRect();
          const p = el.getBoundingClientRect(),
            pic = box(".orr-bleed__picture"),
            over = box(".orr-bleed__over");
          const margin = parseFloat(
            getComputedStyle(el).gridTemplateColumns.split(" ")[0],
          );
          return [
            pic.left - p.left,
            p.right - pic.right,
            pic.top - p.top,
            over.left - p.left - margin,
          ];
        });
      for (const d of got) expect(Math.abs(d)).toBeLessThanOrEqual(1);
    });

    test("Bleed: on the selected ground a button is a block that stands off it, with words that read", async ({
      page,
    }) => {
      const got = await cell(
        page,
        id,
        "Bleed",
        "controls on the selected ground",
      )
        .locator(".orr-bleed")
        .evaluate((el) => {
          // A pixel of a canvas turns any CSS color into numbers.
          const ctx = document.createElement("canvas").getContext("2d")!;
          const lum = (color: string) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data]
              .slice(0, 3)
              .map((v) => v / 255)
              .map((v) =>
                v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
              );
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const ratio = (a: string, b: string) => {
            const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
            return (x + 0.05) / (y + 0.05);
          };
          const css = (s: string) => getComputedStyle(el.querySelector(s)!);
          const ground = css(".orr-bleed__picture").backgroundColor;
          const button = css('.orr-button[data-variant="primary"]');
          const input = css(".orr-input");
          return {
            block: ratio(button.backgroundColor, ground),
            words: ratio(button.color, button.backgroundColor),
            edge: ratio(input.borderTopColor, ground),
            typed: ratio(input.color, input.backgroundColor),
          };
        });
      expect(got.block).toBeGreaterThanOrEqual(3);
      expect(got.words).toBeGreaterThanOrEqual(4.5);
      expect(got.edge).toBeGreaterThanOrEqual(3);
      expect(got.typed).toBeGreaterThanOrEqual(4.5);
    });

    test("NumberInput: an invalid box keeps its edge read-only and under the pointer", async ({
      page,
    }) => {
      const edge = (c: string) =>
        cell(page, id, "NumberInput", c)
          .locator(".orr-number__group")
          .evaluate((el) => getComputedStyle(el).borderTopColor);
      const red = await edge("invalid");
      expect(red).not.toBe(await edge("rest"));
      expect(await edge("invalid, read-only")).toBe(red);
      await cell(page, id, "NumberInput", "invalid")
        .locator(".orr-number__group")
        .hover();
      await page.waitForTimeout(300);
      expect(await edge("invalid")).toBe(red);
    });

    test("Gauge: what is being added follows the value, and past the end it reads negative", async ({
      page,
    }) => {
      for (const [c, to] of [
        ["adding", 0.65],
        ["adding past the end", 1],
      ] as const) {
        const got = await cell(page, id, "Gauge", c)
          .locator(".orr-gauge__scale")
          .evaluate((el) => {
            const s = el.getBoundingClientRect(),
              a = el
                .querySelector(".orr-gauge__adding")!
                .getBoundingClientRect();
            return [(a.left - s.left) / s.width, (a.right - s.left) / s.width];
          });
        expect(got[0]).toBeCloseTo(c === "adding" ? 0.4 : 0.8, 2);
        expect(got[1]).toBeCloseTo(to, 2);
      }
      await expect(
        cell(page, id, "Gauge", "adding past the end").locator("[data-over]"),
      ).toHaveCount(1);
    });

    test("NumberInput: types, steps from its buttons and the arrow keys, stops at its ends, with 44px buttons", async ({
      page,
    }) => {
      const c = cell(page, id, "NumberInput", "rest");
      const box = c.getByRole("textbox", { name: "Copies" });
      await c.getByRole("button", { name: "One more" }).click();
      await expect(box).toHaveValue("3");
      await box.focus();
      await page.keyboard.press("ArrowDown");
      await expect(box).toHaveValue("2");
      await box.fill("20");
      await page.keyboard.press("Enter");
      await expect(box).toHaveValue("9");
      await expect(c.getByRole("button", { name: "One more" })).toBeDisabled();
      for (const b of await c.getByRole("button").all()) {
        const r = (await b.boundingBox())!;
        expect(r.width).toBeGreaterThanOrEqual(44);
        expect(r.height).toBeGreaterThanOrEqual(44);
      }
    });

    test("LineChart: the mark sits at its value and the data stops short of the range", async ({
      page,
    }) => {
      const got = await cell(page, id, "Chart", "marked line")
        .locator(".orr-chart__plot")
        .evaluate((el) => {
          const p = el.getBoundingClientRect(),
            m = el.querySelector(".orr-chart__limit")!.getBoundingClientRect(),
            d = el.querySelector(".orr-chart__point")!.getBoundingClientRect();
          return {
            mark: (m.top - p.top) / p.height,
            last: ((d.left + d.right) / 2 - p.left) / p.width,
            values: [...el.querySelectorAll(".orr-chart__value")].map(
              (v) => v.textContent,
            ),
          };
        });
      expect(got.mark).toBeCloseTo(0.15, 1);
      expect(got.last).toBeCloseTo(10 / 14, 2);
      expect(got.values).toEqual(["12", "43", "68"]);
    });
  });
}
