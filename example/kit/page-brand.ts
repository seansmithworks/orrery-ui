import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Helpers for the line-up tests: any brand on any fixture that reads its tokens from <html>, and text at 200%.
 */

/** The brands the line-up tests run in: Orrery in both modes, then the four that hide the author's name. */
export const LINEUP_BRANDS = [
  ["orrery", "light"],
  ["orrery", "dark"],
  ["riot", "light"],
  ["ledger", "light"],
  ["cotterpin", "light"],
  ["launch", "light"],
] as const;

const CSS = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../tokens/generated/css",
);

/** Puts a brand's generated tokens on <html>. The system's mode block is dropped, so data-theme alone picks the mode. */
export async function setBrand(page: Page, brand: string, theme: string) {
  const content = [`${brand}.css`, `${brand}.system.css`]
    .map((file) =>
      readFileSync(resolve(CSS, file), "utf8")
        .replace(/@import [^;]+;\n/g, "")
        .replace(
          /@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g,
          "",
        ),
    )
    .join("\n");
  await page.evaluate(
    ([brand, theme]) => {
      document.documentElement.dataset.brand = brand;
      document.documentElement.dataset.theme = theme;
    },
    [brand, theme],
  );
  await page.addStyleTag({ content });
}

/** Every type step at twice its size, which is what a reader who asks for 200% text gets. Line heights are ratios. */
export async function doubleText(page: Page) {
  await page.evaluate(() => {
    const root = document.documentElement;
    const own = getComputedStyle(root);
    for (const step of [13, 14, 16, 22, 25, 30, 44]) {
      const name = `--type-size-${step}`;
      root.style.setProperty(
        name,
        `${2 * parseFloat(own.getPropertyValue(name))}px`,
      );
    }
  });
}
