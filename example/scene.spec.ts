import { test, expect } from "@playwright/test";

/** Smoke test for scene.html: the page renders its heading with no console errors. */
test("scene page loads with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/scene.html");
  await expect(
    page.getByRole("heading", { level: 1, name: "3D" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
