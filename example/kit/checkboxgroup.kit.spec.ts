import { test, expect, type Page } from "@playwright/test";
import {
  PANELS,
  expectRing,
  focusRing,
  openSpecimen,
  panel,
  violations,
} from "./kit-test";

/**
 * checkboxgroup.kit.spec.ts: the CheckboxGroup block on the specimen page, once per brand panel, then the group in a form
 * (fixtures/kit-forms.html): names, keyboard, All through none, some and all, disabled boxes, hit areas that never
 * overlap, submit and reset, right to left, a narrow window.
 */

const cell = (page: Page, id: string, name: string) =>
  panel(page, id).locator(
    `[data-block="CheckboxGroup"] [data-cell="${name}"]`,
  );
const box = (page: Page, id: string, name: string, label: string) =>
  cell(page, id, name).getByRole("checkbox", { name: label, exact: true });

/**
 * In-page: the pairs of boxes whose hit areas overlap, and the boxes that miss a press 21px above, 21px below or 21.5px
 * beside their center. Areas that touch meet at 22, and the browser snaps that line to a pixel, half of one either way. The hit area is the ::after, whose inset starts inside the box's border.
 */
function hitAreas(root: Element) {
  const rects = [...root.querySelectorAll(".orr-checkbox")].map((el) => {
    const r = el.getBoundingClientRect();
    const inset =
      -parseFloat(getComputedStyle(el, "::after").top) - el.clientTop;
    return {
      el,
      top: r.top - inset,
      bottom: r.bottom + inset,
      height: r.height + 2 * inset,
    };
  });
  const overlaps = rects.flatMap((a, i) =>
    rects
      .slice(i + 1)
      .filter((b) => a.bottom > b.top + 0.05 && b.bottom > a.top + 0.05)
      .map((b) => `${a.bottom} > ${b.top}`),
  );
  const misses = rects.flatMap(({ el }) => {
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    return [
      [x, y - 21],
      [x, y + 21],
      [x + 21.5, y],
    ]
      .filter(
        ([px, py]) =>
          document.elementFromPoint(px, py)?.closest(".orr-checkbox") !== el,
      )
      .map(([px, py]) => `${px - x},${py - y}`);
  });
  return { count: rects.length, heights: rects.map((r) => r.height), overlaps, misses };
}

test.describe("specimen", () => {
  test.beforeEach(({ page }) => openSpecimen(page));

  for (const id of PANELS) {
    test.describe(`panel ${id}`, () => {
      test("a group named by its label and described by its hint; All shows none, a dash, or all", async ({
        page,
      }) => {
        const group = cell(page, id, "none").getByRole("group");
        await expect(group).toHaveAccessibleName("Send me");
        await expect(group).toHaveAccessibleDescription("Choose any that help.");
        for (const [name, state, mark] of [
          ["none", "false", null],
          ["some", "mixed", ".orr-checkbox__dash"],
          ["all", "true", ".orr-checkbox__tick"],
        ] as const) {
          const all = box(page, id, name, "Everything");
          await expect(all).toHaveAttribute("aria-checked", state);
          if (mark) await expect(all.locator(mark)).toBeVisible();
        }
        const all = box(page, id, "none", "Everything");
        const controls = (await all.getAttribute("aria-controls"))!.split(" ");
        expect(controls).toHaveLength(3);
      });

      test("each box is a tab stop, and Space on All goes none, all, none, then some, all", async ({
        page,
      }) => {
        const all = box(page, id, "none", "Everything");
        const boxes = cell(page, id, "none").getByRole("checkbox");
        const state = () =>
          boxes.evaluateAll((els) =>
            els.map((el) => el.getAttribute("aria-checked")),
          );
        await all.focus();
        await page.keyboard.press("Space");
        await expect.poll(state).toEqual(["true", "true", "true", "true"]);
        await page.keyboard.press("Space");
        await expect.poll(state).toEqual(["false", "false", "false", "false"]);
        await page.keyboard.press("Tab");
        await expect(box(page, id, "none", "Replies")).toBeFocused();
        await page.keyboard.press("Space");
        await expect.poll(state).toEqual(["mixed", "true", "false", "false"]);
        await page.keyboard.press("Tab");
        await expect(box(page, id, "none", "Weekly summary")).toBeFocused();
        await all.focus();
        await page.keyboard.press("Space");
        await expect.poll(state).toEqual(["true", "true", "true", "true"]);
      });

      test("All leaves a disabled box as it is, ticked or not", async ({
        page,
      }) => {
        const c = "disabled item";
        const all = box(page, id, c, "Everything");
        const replies = box(page, id, c, "Replies");
        await expect(replies).toBeDisabled();
        await all.click();
        await expect(all).toHaveAttribute("aria-checked", "true");
        await all.click();
        await expect(replies).toHaveAttribute("aria-checked", "true");
        await expect(box(page, id, c, "Product news")).toHaveAttribute(
          "aria-checked",
          "false",
        );
        await expect(all).toHaveAttribute("aria-checked", "mixed");
      });

      test("a press on a label ticks its box once; a disabled group takes none", async ({
        page,
      }) => {
        const label = (name: string) =>
          cell(page, id, name).locator("label", { hasText: "Product news" });
        await label("some").click();
        await expect(box(page, id, "some", "Product news")).toHaveAttribute(
          "aria-checked",
          "true",
        );
        await label("disabled").click({ force: true });
        await expect(box(page, id, "disabled", "Product news")).toHaveAttribute(
          "aria-checked",
          "false",
        );
      });

      test("invalid is on the group, with its error in the description and the negative edge on every box", async ({
        page,
      }) => {
        const group = cell(page, id, "invalid").getByRole("group");
        await expect(group).toHaveAttribute("aria-invalid", "true");
        await expect(group).toHaveAccessibleDescription(/Choose at least one\./);
        const edges = await group.evaluate((el) => {
          const probe = document.createElement("span");
          probe.style.color = "var(--negative)";
          el.append(probe);
          const negative = getComputedStyle(probe).color;
          probe.remove();
          return [...el.querySelectorAll(".orr-checkbox")].map(
            (b) => getComputedStyle(b).borderTopColor === negative,
          );
        });
        expect(edges).toEqual([true, true, true, true]);
      });

      test("no two hit areas overlap, and each answers over 44px", async ({
        page,
      }) => {
        const r = await cell(page, id, "none").evaluate(hitAreas);
        expect(r.count).toBe(4);
        expect(r.heights).toEqual([44, 44, 44, 44]);
        expect(r.overlaps).toEqual([]);
        expect(r.misses).toEqual([]);
      });

      test("the focus ring is the one ring, never clipped; axe finds nothing", async ({
        page,
      }) => {
        await box(page, id, "all", "Everything").focus();
        await page.keyboard.press("Tab");
        expectRing(await focusRing(page, id));
        expect(await violations(page, id)).toEqual([]);
      });
    });
  }
});

test.describe("in a form", () => {
  const open = (page: Page, view: string, rest = "") =>
    page.goto(`/fixtures/kit-forms.html?view=${view}${rest}`);
  const submits = (page: Page) =>
    page.evaluate(() => (window as unknown as { submits: string[][][] }).submits);

  test("values go under one name, in the order drawn, All sends nothing, and reset restores them", async ({
    page,
  }) => {
    await open(page, "group");
    const save = page.getByRole("button", { name: "Save" });
    const picked = page.getByTestId("picked");
    await page.getByRole("checkbox", { name: "Wednesday" }).click();
    await page.getByRole("checkbox", { name: "Monday" }).click();
    await expect(picked).toHaveText("mon tue wed");
    await save.click();
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(picked).toHaveText("tue");
    await save.click();
    expect(await submits(page)).toEqual([
      [
        ["days", "mon"],
        ["days", "tue"],
        ["days", "wed"],
      ],
      [["days", "tue"]],
    ]);
  });

  test("required: a tick clears the error, and unticking the last one brings it back", async ({
    page,
  }) => {
    await open(page, "form", "&blank=topics");
    const error = page.getByText("Choose at least one.");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(error).toBeVisible();
    await page.getByRole("checkbox", { name: "Product news" }).click();
    await expect(error).toBeHidden();
    await page.getByRole("checkbox", { name: "Product news" }).click();
    await expect(error).toBeVisible();
  });

  for (const [brand, theme] of [
    ["orrery", "light"],
    ["riot", "light"],
    ["console", "light"],
    ["launch", "light"],
  ])
    test(`${brand}: at 320, with a label over many lines, hit areas stay apart, left to right and right to left`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      for (const dir of ["ltr", "rtl"]) {
        await open(page, "group", `&brand=${brand}&theme=${theme}&dir=${dir}`);
        const group = page.getByTestId("days");
        const lines = await group
          .locator("label")
          .nth(2)
          .evaluate(
            (el) => el.getBoundingClientRect().height / 21,
          );
        expect(lines).toBeGreaterThan(3);
        const r = await group.evaluate(hitAreas);
        expect(r.overlaps).toEqual([]);
        expect(r.misses.filter((m) => !m.startsWith("21.5,"))).toEqual([]);
        const edge = await group.evaluate((el) => {
          const g = el.getBoundingClientRect();
          const b = el.querySelector(".orr-checkbox")!.getBoundingClientRect();
          return { left: b.left - g.left, right: g.right - b.right };
        });
        expect(dir === "ltr" ? edge.left : edge.right).toBeCloseTo(0, 0);
      }
    });
});
