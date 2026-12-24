import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { TAGS } from "./kit-test";

/**
 * emptystate.kit.spec.ts: EmptyState on example/fixtures/kit-feedback.html?states, in every brand and mode, and the
 * golden example's search. Its headings and signs: kit/emptystate/emptystate.test.tsx.
 */

const open = async (page: Page, query = "") => {
  await page.goto(`/fixtures/kit-feedback.html?states&${query}`);
  await expect(page.locator(".orr-emptystate")).toHaveCount(3);
};
const boxes = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    );

test("wide: it starts on the text's edge, its buttons side by side; a long word wraps", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const [section] = await boxes(page, '[data-part="EmptyState"] > :first-child');
  for (const t of await boxes(page, ".orr-emptystate__title")) {
    expect(t.left).toBeCloseTo(section.left, 0);
    expect(t.width).toBeLessThanOrEqual(440);
  }
  const [main, other] = await boxes(page, ".orr-emptystate__actions button");
  expect(main.top).toBe(other.top);
  expect(
    await page
      .locator(".orr-emptystate__title")
      .evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth)),
  ).toBe(true);
});

for (const width of [390, 320])
  test(`${width}: each button fills the width, the main one first, and nothing scrolls sideways`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const [state] = await boxes(page, ".orr-emptystate");
    const [main, other] = await boxes(page, ".orr-emptystate__actions button");
    expect(main.width).toBeCloseTo(state.width, 0);
    expect(other.width).toBeCloseTo(state.width, 0);
    expect(other.top - main.bottom).toBeCloseTo(12, 0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });

for (const brand of [
  "orrery",
  "launch",
  "solar",
  "ledger",
  "console",
  "riot",
  "skerrow",
  "germane",
  "cotterpin",
])
  for (const theme of ["light", "dark"])
    test(`${brand} ${theme}: no axe violation`, async ({ page }) => {
      await open(page, `brand=${brand}&theme=${theme}`);
      const { violations } = await new AxeBuilder({ page })
        .include('[data-part="EmptyState"]')
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });

test("golden example: clearing the search brings the list back, says the count and keeps focus", async ({
  page,
}) => {
  await page.goto("/fixtures/kit-examples.html");
  const example = page.locator(
    '[data-example="kit/emptystate/EmptyState.example.tsx"]',
  );
  await expect(example.getByRole("status")).toHaveText("0 people");
  await example.getByRole("button", { name: "Clear search" }).click();
  await expect(example.getByRole("status")).toHaveText("3 people");
  await expect(example.getByRole("searchbox")).toBeFocused();
});
