import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { TAGS } from "./kit-test";

/**
 * avatar.kit.spec.ts: Avatar on example/fixtures/kit-feedback.html?states, in every brand and mode: real pictures
 * arriving and failing, the box that never changes, and the initials' fit and contrast. The name and the list:
 * kit/avatar/avatar.test.tsx; initials in each script: kit/avatar/initials.test.ts.
 */

const open = async (page: Page, query = "") => {
  await page.goto(`/fixtures/kit-feedback.html?states&${query}`);
  await expect(page.locator(".orr-avatars")).toHaveCount(3);
};

test("the box is the same before the picture, with it and without it", async ({
  page,
}) => {
  let send!: () => void;
  const held = new Promise<void>((r) => (send = r));
  await page.route(/orrery-iris-portrait\.jpg/, async (route) => {
    await held;
    await route.continue();
  });
  await open(page);
  const sizes = () =>
    page
      .locator('[data-part="Avatar"] .orr-avatar')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(Math.round).join(" ");
        }),
      );
  const first = page.getByRole("img", { name: "Ada Lovelace" }).first();
  await expect(first.locator(".orr-avatar__initials")).toHaveText("A");
  const before = await sizes();
  send();
  await expect(first).toHaveAttribute("data-loading-status", "loaded");
  await expect(first.locator(".orr-avatar__initials")).toHaveCount(0);
  expect(await sizes()).toEqual(before);
  const img = (await first.locator("img").boundingBox())!;
  expect([img.width, img.height]).toEqual([24, 24]);
});

test("a picture that fails shows the initials and still reads the full name", async ({
  page,
}) => {
  await page.route(/nowhere\.png/, (route) => route.fulfill({ status: 404 }));
  await open(page);
  const broken = page.getByTestId("broken");
  await expect(broken).toHaveAttribute("data-loading-status", "error");
  await expect(broken).toHaveAccessibleName("Broken Picture");
  await expect(broken.locator(".orr-avatar__initials")).toBeVisible();
  await expect(broken.locator(".orr-avatar__initials")).toHaveText("BP");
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
    test(`${brand} ${theme}: initials fit their box; no axe violation`, async ({
      page,
    }) => {
      await open(page, `brand=${brand}&theme=${theme}`);
      expect(
        await page.locator(".orr-avatar:not(:has(img))").evaluateAll((els) =>
          els.flatMap((el) => {
            const words = el.querySelector(".orr-avatar__initials") ?? el;
            const range = document.createRange();
            range.selectNodeContents(words);
            const w = range.getBoundingClientRect().width;
            return w > el.getBoundingClientRect().width - 4
              ? [`${el.textContent} ${w}`]
              : [];
          }),
        ),
      ).toEqual([]);
      const { violations } = await new AxeBuilder({ page })
        .include('[data-part="Avatar"]')
        .withTags(TAGS)
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });
