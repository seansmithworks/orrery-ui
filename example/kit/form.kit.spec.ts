import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TAGS } from "./kit-test";

/**
 * form.kit.spec.ts: Form on its own page (fixtures/kit-forms.html): widths and stacking by the form's own size, Enter, the
 * first invalid field after a failed submit, a second submit while sending, reset, the status line, a form in a dialog, a
 * card and a panel, long labels, right to left, axe.
 */

const open = (page: Page, view: string, rest = "") =>
  page.goto(`/fixtures/kit-forms.html?view=${view}${rest}`);
const submits = (page: Page) =>
  page.evaluate(() => (window as unknown as { submits: string[][][] }).submits);
const width = (l: Locator) =>
  l.evaluate((el) => el.getBoundingClientRect().width);
const noSideScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

/** Every time words arrive in the status line, as a screen reader would be told: one entry per change. */
async function hear(form: Locator) {
  await form.getByRole("status").evaluate((status) => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    new MutationObserver((records) => {
      const added = records.some(
        (r) => r.type === "characterData" || r.addedNodes.length,
      );
      if (added && status.textContent) heard.push(status.textContent);
    }).observe(status, { childList: true, subtree: true, characterData: true });
  });
  return () =>
    form.page().evaluate(() => (window as unknown as { heard: string[] }).heard);
}
const answer = (page: Page, a: { status?: string; bad?: string }) =>
  page.evaluate(
    (next) =>
      (window as unknown as { answer: (a: unknown) => void }).answer(next),
    a,
  );

test.describe("layout", () => {
  test("at 1280 a form is 480 wide, its actions start at its edge with the main one first, and the destructive one ends it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, "settings");
    const form = page.locator("form");
    expect(await width(form)).toBe(480);
    const box = async (name: string) =>
      (await form.getByRole("button", { name }).boundingBox())!;
    const f = (await form.boundingBox())!;
    const [save, discard, off] = [
      await box("Save changes"),
      await box("Discard"),
      await box("Turn off all"),
    ];
    expect(save.x).toBeCloseTo(f.x, 0);
    expect(discard.x - (save.x + save.width)).toBeCloseTo(12, 0);
    expect(off.x + off.width).toBeCloseTo(f.x + f.width, 0);
    expect(discard.y).toBe(save.y);
    expect(off.y).toBe(save.y);
    // Fields 24 apart, the actions 32 under the last one.
    const row = (await form.locator(".orr-form__row").boundingBox())!;
    expect(save.y - (row.y + row.height)).toBeCloseTo(24 + 16, 0);
  });

  test("Tab goes through the actions in the order they are drawn", async ({
    page,
  }) => {
    for (const w of [1280, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await open(page, "settings");
      await page.getByRole("button", { name: "Save changes" }).focus();
      const seen = [];
      for (let i = 0; i < 3; i++) {
        seen.push(
          await page.evaluate(() => {
            const r = document.activeElement!.getBoundingClientRect();
            return { text: document.activeElement!.textContent, x: r.x, y: r.y };
          }),
        );
        await page.keyboard.press("Tab");
      }
      expect(seen.map((s) => s.text)).toEqual([
        "Save changes",
        "Discard",
        "Turn off all",
      ]);
      const drawn = [...seen].sort((a, b) => a.y - b.y || a.x - b.x);
      expect(drawn).toEqual(seen);
    }
  });

  test("at 390 each action fills the width, main first, and a row becomes one column", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await open(page, "settings");
    const form = page.locator("form");
    const w = await width(form);
    expect(w).toBe(358);
    const buttons = await form
      .locator(".orr-form__actions .orr-button")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent, width: r.width, y: r.y };
        }),
      );
    expect(buttons.map((b) => b.width)).toEqual([w, w, w]);
    expect(buttons.map((b) => b.text)).toEqual([
      "Save changes",
      "Discard",
      "Turn off all",
    ]);
    expect(buttons[1].y).toBeGreaterThan(buttons[0].y);
    const [from, to] = await form
      .locator(".orr-form__row > *")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
    expect(to).toBeGreaterThan(from);
  });

  for (const view of ["settings", "form", "served", "places", "sized"])
    test(`${view}: nothing scrolls sideways at 320, in either direction of reading`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      for (const dir of ["ltr", "rtl"]) {
        await open(page, view, `&dir=${dir}`);
        await expect(page.locator("form").first()).toBeVisible();
        expect(await noSideScroll(page)).toBe(0);
      }
    });

  test("the form's own width decides: a 320px card stacks on a wide screen, and the change is at 440", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, "places");
    const stacked = (id: string) =>
      page
        .getByTestId(id)
        .locator(".orr-form__actions .orr-button")
        .evaluateAll(
          (els) =>
            new Set(els.map((el) => el.getBoundingClientRect().y)).size ===
            els.length,
        );
    expect(await stacked("in-card")).toBe(false);
    expect(await stacked("in-panel")).toBe(false);
    expect(await stacked("in-narrow-card")).toBe(true);

    const form = page.getByTestId("in-card");
    for (const [w, want] of [
      [440, false],
      [439, true],
    ] as const) {
      await form.evaluate((el, px) => {
        el.style.width = `${px}px`;
      }, w);
      expect(await width(form)).toBe(w);
      expect(await stacked("in-card"), `at ${w}`).toBe(want);
    }
  });

  test("a form sized by its content keeps its full width where there is room, and fits a phone where there is not", async ({
    page,
  }) => {
    for (const [w, want] of [
      [1280, 480],
      [390, 358],
    ]) {
      await page.setViewportSize({ width: w, height: 900 });
      await open(page, "sized");
      const forms = page.locator("[data-sized] form");
      await expect(forms).toHaveCount(7);
      const widths = await forms.evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().width)),
      );
      expect(widths).toEqual(Array(7).fill(want));
    }
  });

  test("a label longer than the form takes a second line; one that fits stays on one, and the buttons that do not fit together wrap", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, "sized");
    const buttons = page.getByTestId("long").locator(".orr-button");
    const heights = () =>
      buttons.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().height),
      );
    expect(await heights()).toEqual([44, 44, 44]);
    await page.setViewportSize({ width: 320, height: 900 });
    const [save, drop] = await heights();
    expect(save).toBeGreaterThan(44);
    expect(drop).toBe(44);
    const cut = await buttons.evaluateAll((els) =>
      els.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
    );
    expect(cut).toBe(0);
  });

  test("right to left: the main action starts at the right and the destructive one ends at the left", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page, "settings", "&dir=rtl");
    const f = (await page.locator("form").boundingBox())!;
    const save = (await page
      .getByRole("button", { name: "Save changes" })
      .boundingBox())!;
    const off = (await page
      .getByRole("button", { name: "Turn off all" })
      .boundingBox())!;
    expect(save.x + save.width).toBeCloseTo(f.x + f.width, 0);
    expect(off.x).toBeCloseTo(f.x, 0);
  });
});

test.describe("submit", () => {
  test("Enter in a text field submits every value under its name", async ({
    page,
  }) => {
    await open(page, "form");
    await page.getByLabel("Email").press("Enter");
    await expect(page.getByRole("status")).toHaveText("Saved.");
    expect(await submits(page)).toEqual([
      [
        ["email", "ana@orbitlab.co"],
        ["topics", "replies"],
        ["topics", "news"],
        ["often", "daily"],
        ["plan", "basic"],
      ],
    ]);
  });

  for (const [blank, words, role] of [
    ["all", "Enter your email address.", "textbox"],
    ["email", "Enter your email address.", "textbox"],
    ["topics", "Choose at least one.", "checkbox"],
    ["often", "Choose how often.", "radio"],
    ["plan", "Choose a plan.", "combobox"],
  ])
    test(`with ${blank} blank, a submit is stopped, the error shows and focus lands on the first bad field`, async ({
      page,
    }) => {
      await open(page, "form", `&blank=${blank}`);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText(words)).toBeVisible();
      const focused = page.locator(":focus");
      await expect(focused).toHaveRole(role as "textbox");
      if (blank === "topics")
        await expect(focused).toHaveAccessibleName("Replies");
      if (blank === "often")
        await expect(focused).toHaveAccessibleName("Every day");
      expect(await submits(page)).toEqual([]);
      await expect(page.getByRole("status")).toHaveText("");
    });

  test("an address the browser refuses stops the submit too, from the keyboard", async ({
    page,
  }) => {
    await open(page, "form");
    await page.getByLabel("Email").fill("ana@");
    await page.getByLabel("Email").press("Enter");
    await expect(page.getByText("Enter a full address.")).toBeVisible();
    await expect(page.getByLabel("Email")).toBeFocused();
    expect(await submits(page)).toEqual([]);
  });

  for (const [bad, name] of [
    ["callsign", "Call sign"],
    ["crew", "Ben"],
    ["seat", "Left"],
    ["berth", "Berth"],
  ])
    test(`when the server refuses ${bad}, focus goes to ${name}`, async ({
      page,
    }) => {
      await open(page, "served");
      await page.getByRole("button", { name: "Board" }).click();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(1);
      await answer(page, { bad });
      await expect(page.locator(":focus")).toHaveAccessibleName(
        new RegExp(`^${name}`),
      );
    });

  test("focus stays with a person who has moved on before the server answers", async ({
    page,
  }) => {
    await open(page, "served");
    await page.getByRole("button", { name: "Board" }).click();
    const left = page.getByRole("radio", { name: "Left" });
    await left.focus();
    await answer(page, { bad: "callsign" });
    await expect(page.getByText("That one is taken.")).toBeVisible();
    await page.waitForTimeout(100);
    await expect(left).toBeFocused();
  });

  test("while sending, a second submit does nothing: Enter, the same button, another submit button, a script", async ({
    page,
  }) => {
    await open(page, "served");
    const board = page.getByRole("button", { name: "Board" });
    await board.dblclick();
    await expect(board).toHaveAttribute("aria-busy", "true");
    await page.getByLabel("Call sign").press("Enter");
    await board.click({ force: true });
    await board.press("Enter");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.evaluate(() => document.querySelector("form")!.requestSubmit());
    expect(await submits(page)).toHaveLength(1);
    await answer(page, { status: "Saved." });
    await expect(page.getByRole("status")).toHaveText("Saved.");
    await page.getByLabel("Call sign").press("Enter");
    expect(await submits(page)).toHaveLength(2);
  });

  test("reset puts every field back, clears the errors and empties the status", async ({
    page,
  }) => {
    await open(page, "form");
    const email = page.getByLabel("Email");
    await email.fill("");
    await page.getByRole("checkbox", { name: "Everything" }).click();
    await page.getByRole("radio", { name: "Every week" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Enter your email address.")).toBeVisible();
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page.getByText("Enter your email address.")).toBeHidden();
    await expect(email).toHaveValue("ana@orbitlab.co");
    await expect(page.getByRole("radio", { name: "Every day" })).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "Everything" }),
    ).toHaveAttribute("aria-checked", "mixed");
    await expect(page.getByRole("status")).toHaveText("");
  });
});

test.describe("status", () => {
  test("is in the page from the start, empty and taking no room", async ({
    page,
  }) => {
    await open(page, "form");
    const status = page.getByRole("status");
    await expect(status).toHaveCount(1);
    await expect(status).toBeEmpty();
    const gap = await page.evaluate(() => {
      const form = document.querySelector("form")!.getBoundingClientRect();
      const actions = document
        .querySelector(".orr-form__actions")!
        .getBoundingClientRect();
      return form.bottom - actions.bottom;
    });
    expect(gap).toBe(0);
  });

  test("says each change once, and says the same words again after a second submit", async ({
    page,
  }) => {
    await open(page, "form");
    const heard = await hear(page.getByTestId("required"));
    const email = page.getByLabel("Email");
    await email.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Saved.");
    await page.waitForTimeout(100);
    expect(await heard()).toEqual(["Saved."]);
    // The page's state does not change at all this time.
    await email.press("Enter");
    await expect.poll(heard).toEqual(["Saved.", "Saved."]);
    await page.waitForTimeout(100);
    expect(await heard()).toHaveLength(2);
  });

  test("with a server: silent while sending, then once per answer, also for the same words", async ({
    page,
  }) => {
    await open(page, "served");
    const heard = await hear(page.getByTestId("served"));
    const board = page.getByRole("button", { name: "Board" });
    const send = async (a: { status?: string; bad?: string }) => {
      await board.click();
      await expect(board).toHaveAttribute("aria-busy", "true");
      const before = (await heard()).length;
      await page.waitForTimeout(100);
      expect(await heard()).toHaveLength(before);
      await answer(page, a);
      await expect(board).not.toHaveAttribute("aria-busy", "true");
      await page.waitForTimeout(100);
    };
    await send({ status: "Saved." });
    expect(await heard()).toEqual(["Saved."]);
    await send({ status: "Saved." });
    expect(await heard()).toEqual(["Saved.", "Saved."]);
    await send({ status: "Not saved.", bad: "seat" });
    expect(await heard()).toEqual(["Saved.", "Saved.", "Not saved."]);
    await expect(page.getByRole("status").locator("svg")).toHaveAttribute(
      "data-name",
      "alert",
    );
  });
});

test.describe("golden example", () => {
  test("the server's refusal lands on its field; a save says so once, and an edit takes the words away", async ({
    page,
  }) => {
    await open(page, "settings");
    const email = page.getByLabel("Email address");
    const save = page.getByRole("button", { name: "Save changes" });
    // By class: UI SDK keeps an announcer of its own on the page.
    const status = page.locator(".orr-form__status");
    const refusal = page.getByLabel("Delivery").getByText("Another crew member");
    await email.fill("ada@orbit.dev");
    await save.click();
    await expect(refusal).toBeVisible();
    await expect(email).toBeFocused();
    await expect(status).toBeEmpty();
    await email.fill("ana@orbit.dev");
    await expect(refusal).toBeHidden();
    await email.press("Enter");
    await expect(status).toHaveText("Settings saved.");
    await page.getByRole("checkbox", { name: "Product news" }).click();
    await expect(status).toBeEmpty();
  });
});

test.describe("groups and places", () => {
  test("a group is named by its legend and described by its description", async ({
    page,
  }) => {
    await open(page, "settings");
    const group = page.getByRole("group", { name: "Delivery" });
    await expect(group).toHaveAccessibleDescription(
      "We only write when something needs you.",
    );
  });

  test("in a dialog: Enter submits it, a blank name is focused, and a form around the dialog hears nothing", async ({
    page,
  }) => {
    await open(page, "places");
    await page.getByRole("button", { name: "Open dialog" }).click();
    const form = page.getByTestId("in-dialog");
    const name = form.getByLabel("Name");
    await name.fill("");
    await name.press("Enter");
    await expect(form.getByText("Enter a name.")).toBeVisible();
    await expect(name).toBeFocused();
    expect(await submits(page)).toEqual([]);
    await name.fill("Orbit 8");
    await name.press("Enter");
    await expect(form.locator(".orr-form__status")).toHaveText("Renamed.");
    expect(await submits(page)).toEqual([
      [
        ["q", ""],
        ["name", "Orbit 8"],
      ],
    ]);
  });
});

test.describe("axe", () => {
  for (const [brand, theme] of [
    ["orrery", "light"],
    ["orrery", "dark"],
    ["riot", "light"],
  ])
    test(`${brand} ${theme}: no violations, at rest, with errors and with each tone`, async ({
      page,
    }) => {
      const check = async () =>
        (
          await new AxeBuilder({ page })
            .withTags([...TAGS, "best-practice"])
            .analyze()
        ).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html)}`);
      const q = `&brand=${brand}&theme=${theme}`;
      for (const view of ["settings", "form", "sized", "group", "search"]) {
        await open(page, view, q);
        await expect(page.locator("form, [role=search], .orr-search").first()).toBeVisible();
        expect(await check(), view).toEqual([]);
      }
      await open(page, "form", `${q}&blank=all`);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Choose a plan.")).toBeVisible();
      expect(await check(), "errors").toEqual([]);
      await open(page, "form", q);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("status")).toHaveText("Saved.");
      expect(await check(), "saved").toEqual([]);
    });
});
