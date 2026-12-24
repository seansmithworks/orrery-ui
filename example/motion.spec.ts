import { test, expect } from "@playwright/test";

/** Smoke test for motion.html: the page renders its heading with no console errors. */
test("motion page loads with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/motion.html");
  await expect(
    page.getByRole("heading", { level: 1, name: "Motion" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
