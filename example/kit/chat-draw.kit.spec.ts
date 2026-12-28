import { test, expect, type Page } from "@playwright/test";

/**
 * chat-draw.kit.spec.ts: parts drawn in a reply (jobs/chat/drawn.tsx, gen/chat/draw.tsx) on a phone, on
 * example/fixtures/chat-screen.html?draw. What a reply may hold is in jobs/chat/blocks.test.ts and gen/chat/reply.test.ts.
 */

const WIDTHS = [360, 390] as const;
const node = (type: string, props: object, ...children: unknown[]) => ({ type, props, children });

async function answer(page: Page, width: number, ...lines: (object | string)[]) {
  await page.setViewportSize({ width, height: 800 });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ contentType: "text/css", body: "" }));
  await page.goto("/fixtures/chat-screen.html?reply=script&draw=yes");
  await page.getByRole("textbox", { name: "Message" }).fill("What next?");
  // Enter is a new line on a phone.
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".orr-chat__status")).toHaveText("Writing a reply");
  const text = lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n");
  await page.evaluate((t) => (window.reply.say(t), window.reply.end()), `Here it is.\n\n\`\`\`orrery\n${text}\n\`\`\``);
  await expect(page.locator(".orr-chat__status")).not.toHaveText("Writing a reply");
}
const sideways = (page: Page) =>
  page.getByRole("log").evaluate((el) => el.scrollWidth - el.clientWidth);

for (const width of WIDTHS) {
  test(`${width}px: a long label on a drawn button wraps, and a short one is as tall as ever`, async ({ page }) => {
    const long = "Show me every step for the green shakshuka, with the amounts for four people";
    const button = (label: string) => ({ type: "Button", action: "send:Go", children: [label] });
    await answer(page, width, button(long), node("Card.Root", {}, node("Card.Body", {}, button(long))), button("Short"));
    for (const one of await page.getByRole("button", { name: long }).all()) {
      expect(await one.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
      expect((await one.boundingBox())!.x + (await one.boundingBox())!.width).toBeLessThanOrEqual(width);
    }
    expect((await page.getByRole("button", { name: "Short" }).boundingBox())!.height).toBe(44);
    expect(await sideways(page)).toBe(0);
  });

  test(`${width}px: a table with no word about phones breaks none of its own`, async ({ page }) => {
    const row = (part: string, ...cells: string[]) => node("Table.Row", {}, ...cells.map((c) => node(part, {}, c)));
    const names = ["Dish", "Minutes", "Serves", "Difficulty", "Ingredients"];
    await answer(
      page,
      width,
      node(
        "Table.Root",
        {},
        node("Table.Head", {}, row("Table.Header", ...names)),
        node("Table.Body", {}, row("Table.Cell", "Shakshuka", "25", "2", "Straightforward", "Spinach, eggs"), row("Table.Cell", "Rice bowl", "35", "4", "Intermediate", "Chickpeas, yogurt")),
      ),
    );
    // One line each: a word that broke would take two.
    for (const word of ["Shakshuka", "Straightforward", "Intermediate"]) {
      const lines = await page.locator(".orr-table").evaluate((table, said) => {
        const texts = document.createTreeWalker(table, NodeFilter.SHOW_TEXT);
        while (texts.nextNode() && texts.currentNode.textContent !== said);
        const range = document.createRange();
        range.selectNodeContents(texts.currentNode);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      }, word);
      expect(lines, word).toBe(1);
    }
    await expect(page.locator(".orr-table__label", { hasText: "Difficulty" }).first()).toBeVisible();
    expect(await sideways(page)).toBe(0);
  });

  test(`${width}px: a line chart says where it starts and ends`, async ({ page }) => {
    const data = ["Nov 9", "Nov 16", "Nov 23", "Dec 21"].map((week, i) => ({ week, dollars: 90 + i }));
    await answer(page, width, node("LineChart", { data, x: "week", y: "dollars", summary: "Up" }));
    for (const end of ["Nov 9", "Dec 21"]) await expect(page.getByText(end, { exact: true })).toBeInViewport({ ratio: 1 });
    expect(await sideways(page)).toBe(0);
  });
}

test("360px: two long names at a chart's ends share its width", async ({ page }) => {
  const names = ["WWWWWWWWWWWWWWWWWWWWWWWW", "Wednesday the twenty-second of September"];
  const data = names.map((name, i) => ({ name, km: i }));
  const many = Array.from({ length: 14 }, (_, i) => ({ name: names[i ? 1 : 0], km: i }));
  await answer(page, 360, ...[data, many].map((d, i) => node(i ? "BarChart" : "LineChart", { data: d, x: "name", y: "km", summary: "Up" })));
  await expect(page.locator(".orr-chart__x")).toHaveCount(2);
  expect(await sideways(page)).toBe(0);
  for (const row of await page.locator(".orr-chart__x").all()) {
    const [first, last] = await row.locator("span").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
    expect(first.right).toBeLessThanOrEqual(last.left);
    expect(last.right).toBeLessThanOrEqual(360);
  }
});

for (const names of [["September 14", "The very long name of the last thing on this chart, in full"], ["The very long name of the first thing on this chart, in full", "September 14"]]) {
  test(`360px: a short name at a chart's ${names[0].length < 20 ? "start" : "end"} stays whole beside a long one`, async ({ page }) => {
    const data = (n: number) => Array.from({ length: n }, (_, i) => ({ name: i ? names[1] : names[0], km: i + 1 }));
    await answer(page, 360, ...[2, 14].map((n) => node(n > 2 ? "BarChart" : "LineChart", { data: data(n), x: "name", y: "km", summary: "Up" })));
    await expect(page.locator(".orr-chart__x")).toHaveCount(2);
    const cut = await page.locator(".orr-chart__x > span").evaluateAll((all) => all.map((el) => el.scrollWidth > el.clientWidth));
    const short = names.map((name) => name.length > 20);
    expect(cut).toEqual([...short, ...short]);
    expect(await sideways(page)).toBe(0);
  });
}

test("a line nested far too deep drops, and the chat stays", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await answer(page, 390, `${"[".repeat(100_000)}${"]".repeat(100_000)}`, { type: "Text", children: ["Still here"] });
  await expect(page.getByText("Here it is.")).toBeVisible();
  await expect(page.getByText("Still here", { exact: true })).toBeVisible();
  await expect(page.locator(".orr-chat__undrawn")).toHaveText("Part of this reply couldn't be drawn.");
  expect(errors).toEqual([]);
});
