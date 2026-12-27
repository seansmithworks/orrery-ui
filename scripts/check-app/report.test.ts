import { describe, expect, it } from "vitest";
import { exitCode, explain, group, isLocalAddress, parseArgs, placeBadges, textReport } from "./report.mjs";
import { commandPath } from "../add-kit.mjs";

const view = (name = "phone", theme = "light") => ({ id: `${name}-${theme}`, name, width: name === "phone" ? 390 : 1280, theme });
const thing = (key: string, more = {}) => ({ key, shape: "button.x", kind: "button", words: "Remove", near: "", component: "Button", selector: "td > button.x", ...more });
const raw = (rule: string, key: string, data = {}, more = {}, at = view()) => ({ rule, data, thing: thing(key, more), view: at, rect: { x: 0, y: 40, width: 80, height: 20 } });
const faint = { ratio: 2.1, need: 4.5 };
const page = (over = {}) => ({ url: "http://localhost:3000/", error: null, items: [], views: [view(), view("desktop")], pictures: [], skipped: [], ...over });

describe("levels and words", () => {
  it("says what a person notices and what to change, with no rule names", () => {
    const said = explain("color-contrast", faint);
    expect(said.level).toBe("fix");
    expect(said.what).toMatch(/hard to read/i);
    expect(said.change).toContain("2.1 to 1");
    expect(said.change).toContain("4.5 to 1");
  });
  it("only asks for a look at a near miss", () => {
    expect(explain("color-contrast", { ratio: 4.34, need: 4.5 }).level).toBe("look");
  });
  it("only asks for a look at a common blue a little under the standard", () => {
    expect(explain("color-contrast", { ratio: 3.63, need: 4.5 }).level).toBe("look");
    expect(explain("color-contrast", { ratio: 3.33, need: 4.5 }).level).toBe("fix");
  });
  it("does not repeat a link's words, which the entry already names", () => {
    expect(explain("dead-link", { detail: '"" has href="#", which goes nowhere' }).change).not.toContain('""');
  });
  it("cuts a selector too long to read", () => {
    const [item] = group([raw("color-contrast", "a", faint, { selector: `div#${"x".repeat(300)} > a` })]);
    expect(item.selector.length).toBeLessThanOrEqual(100);
  });
  it("says fix for a link that goes nowhere, and look when a script may be handling it", () => {
    expect(explain("dead-link", { detail: '"Pricing" has href="#", which goes nowhere' }).level).toBe("fix");
    expect(explain("dead-link", { detail: '"Pricing" has href="#", which goes nowhere', handled: true }).level).toBe("look");
  });
  it("leaves judgments as look", () => {
    for (const rule of ["hidden-label", "crowding", "long-lines", "current-mark"]) expect(explain(rule, { detail: "x" }).level).toBe("look");
  });
  it("has words for a rule it does not know", () => {
    const said = explain("some-new-axe-rule", { help: "Ensure the thing is right" });
    expect(said.level).toBe("look");
    expect(said.what).toContain("Ensure the thing is right");
  });
});

describe("grouping", () => {
  it("puts every problem of one thing under it once, across phone and desktop", () => {
    const items = group([
      raw("color-contrast", "a", faint),
      raw("color-contrast", "a", faint, {}, view("desktop")),
      raw("no-focus", "a", {}, {}, view("desktop")),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].count).toBe(1);
    expect(items[0].problems).toHaveLength(2);
    expect(items[0].seen).toEqual({ widths: ["phone", "desktop"], themes: ["light"] });
  });
  it("says the same problem on ten rows once, with a count", () => {
    const items = group(Array.from({ length: 10 }, (_, i) => raw("color-contrast", `row${i}`, faint)));
    expect(items).toHaveLength(1);
    expect(items[0].count).toBe(10);
    expect(items[0].boxes["phone-light"]).toHaveLength(10);
  });
  it("keeps different things apart", () => {
    expect(group([raw("color-contrast", "a", faint), raw("color-contrast", "b", faint, { shape: "p.y" })])).toHaveLength(2);
  });
  it("puts what is certainly wrong first and numbers in that order", () => {
    const items = group([
      raw("long-lines", "p", { detail: "x" }, { shape: "p" }),
      raw("color-contrast", "a", faint, { shape: "a" }),
      raw("sideways-scroll", "s", { detail: "the page scrolls sideways: 500px of content in a 390px window" }, { shape: "s" }),
    ]);
    expect(items.map((i) => [i.n, i.problems[0].rule])).toEqual([[1, "sideways-scroll"], [2, "color-contrast"], [3, "long-lines"]]);
  });
  it("drops the placeholder note when the field has no name at all", () => {
    const items = group([raw("hidden-label", "f", { detail: "x" }), raw("label", "f")]);
    expect(items[0].problems.map((p) => p.rule)).toEqual(["label"]);
  });
});

describe("exit codes", () => {
  const item = (level: string) => ({ level });
  it("is 0 with nothing to fix, also with things to look at", () => {
    expect(exitCode([page()])).toBe(0);
    expect(exitCode([page({ items: [item("look")] })])).toBe(0);
  });
  it("is 1 with something to fix", () => expect(exitCode([page({ items: [item("fix")] })])).toBe(1));
  it("is 2 when a page did not load, whatever the others say", () => {
    expect(exitCode([page({ items: [item("fix")] }), page({ error: "the server answered 404" })])).toBe(2);
  });
});

describe("the report", () => {
  it("never says all good, and says what it checked and what it cannot judge", () => {
    const said = textReport([page()]);
    expect(said).not.toMatch(/all good/i);
    expect(said).toContain("phone (390)");
    expect(said).toContain("desktop (1280)");
    expect(said).toMatch(/whether it looks good/i);
    expect(said).toMatch(/whether the words are true/i);
  });
  it("lists each thing with its words, its component and the change", () => {
    const said = textReport([page({ items: group(Array.from({ length: 4 }, (_, i) => raw("color-contrast", `r${i}`, faint))) })]);
    expect(said).toContain('1. Fix: "Remove" button (4 like this)');
    expect(said).toContain("Button");
    expect(said).toContain("td > button.x");
    expect(said).toMatch(/Change:/);
    expect(said).toContain("Found 1 problem to fix");
  });
  it("reports a page that did not load as that", () => {
    const said = textReport([page({ error: "nothing is drawn on the page" })]);
    expect(said).toContain("Not checked: nothing is drawn on the page");
    expect(said).not.toMatch(/nothing to fix/i);
  });
});

describe("the command line", () => {
  it("reads addresses and options", () => {
    const a = parseArgs(["http://localhost:3000", "--json", "--widths", "390", "--theme", "dark", "--out", "x", "--open"]);
    expect(a).toMatchObject({ targets: ["http://localhost:3000"], json: true, widths: [390], theme: "dark", out: "x", open: true });
  });
  it("defaults to phone and desktop, and dark only if the page has it", () => {
    expect(parseArgs(["x.html"])).toMatchObject({ widths: [390, 1280], theme: "auto", open: false });
  });
  it("refuses a wrong command", () => {
    for (const bad of [[], ["--what", "x"], ["x", "--theme", "blue"], ["x", "--widths", "wide"], ["x", "--out"]]) expect(parseArgs(bad).error).toBeTruthy();
  });
  it("lets --open run on this computer only", () => {
    for (const url of ["http://localhost:3000/", "http://127.0.0.1:5173/x", "http://[::1]:3000/", "http://app.localhost/"]) expect(isLocalAddress(url)).toBe(true);
    for (const url of ["https://example.com/", "http://localhost.example.com/", "http://192.168.1.4:3000/", "file:///a.html"]) expect(isLocalAddress(url)).toBe(false);
  });
});

describe("marks", () => {
  const overlaps = (a: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }, size: number) =>
    a.x < b.x + b.width && a.x + size > b.x && a.y < b.y + b.height && a.y + size > b.y;
  it("puts no number on top of what it points at, also at the edges", () => {
    const boxes = [{ x: 40, y: 40, width: 100, height: 30 }, { x: 40, y: 74, width: 100, height: 30 }, { x: 420, y: 40, width: 60, height: 30 }];
    const placed = placeBadges(boxes, 30, { width: 520, height: 400 });
    placed.forEach((at, i) => {
      expect(overlaps(at, boxes[i], 30)).toBe(false);
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x + 30).toBeLessThanOrEqual(520);
    });
    expect(new Set(placed.map((p) => `${p.x},${p.y}`)).size).toBe(3);
  });
});

describe("after review", () => {
  it("puts a number where it covers no words", () => {
    const box = { x: 200, y: 100, width: 80, height: 30 };
    const words = [{ x: 60, y: 90, width: 136, height: 50 }];
    const [spot] = placeBadges([box], 30, { width: 600, height: 400 }, words);
    const at = { ...spot, width: 30, height: 30 };
    for (const w of [...words, box]) expect(at.x < w.x + w.width && at.x + 30 > w.x && at.y < w.y + w.height && at.y + 30 > w.y).toBe(false);
  });

  it("uses the margin when words are all round the box", () => {
    const [spot] = placeBadges([{ x: 100, y: 100, width: 200, height: 30 }], 30, { width: 400, height: 300 }, [{ x: 34, y: 34, width: 332, height: 232 }]);
    expect([0, 370]).toContain(spot.x);
  });

  it("says crowding and movement in plain words", () => {
    expect(explain("crowding", { detail: '"Save" is 0px from the control beside it: they read as one' }).change).toBe('"Save" and the control next to it have no space between them. Put at least 8px there.');
    expect(explain("reduced-motion", { detail: "the animation enter moves by transform under reduced motion" }).change).toBe('Turn off the "enter" animation, or keep only a fade, inside @media (prefers-reduced-motion: reduce).');
  });

  it("takes --has, and passes a clean page only with it", () => {
    expect(parseArgs(["localhost:3000", "--has", "Ana Ruiz"])).toMatchObject({ has: "Ana Ruiz" });
    expect(parseArgs(["localhost:3000", "--has"]).error).toContain("--has needs the words");
    expect(parseArgs(["localhost:3000", "--anyway"]).error).toContain("unknown option --anyway");
    expect(exitCode([{ error: null, unsure: false, items: [] }])).toBe(0);
    expect(exitCode([{ error: null, unsure: true, items: [] }])).toBe(2);
    expect(exitCode([{ error: null, unsure: true, items: [{ level: "fix" }] }])).toBe(1);
  });

  it("keeps every number off the words, also with several on one row", () => {
    const words = [{ x: 34, y: 0, width: 332, height: 600 }];
    const boxes = [40, 140, 240].map((x) => ({ x, y: 100, width: 80, height: 30 }));
    for (const spot of placeBadges(boxes, 26, { width: 400, height: 600 }, words)) expect([0, 374]).toContain(spot.x);
  });

  it("opens with the doubt when no screen was named, and claims no numbers on a picture that has none", () => {
    const page = { url: "u", error: null, unsure: true, items: [], views: [], pictures: ["a.png"], skipped: [] };
    const said = textReport([page]).split("\n")[2];
    expect(said).toMatch(/^I can't tell whether this is the finished screen/);
    expect(textReport([{ ...page, unsure: false }])).toContain("Pictures (the numbers match the list above):");
    expect(textReport([{ ...page, unsure: false, unmarked: true }])).not.toContain("the numbers match");
  });
});

describe("the command in the guide", () => {
  it("name the check command the short way beside the app, and without the home folder's name from further off", () => {
    const file = "/home/ana/code/orrery-ui/scripts/check-app.mjs";
    expect(commandPath("/home/ana/code/shop", file, "/home/ana")).toBe("../orrery-ui/scripts/check-app.mjs");
    expect(commandPath("/srv/apps/a/b/shop", file, "/home/ana")).toBe("~/code/orrery-ui/scripts/check-app.mjs");
    expect(commandPath("/tmp/shop", file, "/home/ana")).toBe("~/code/orrery-ui/scripts/check-app.mjs");
    expect(commandPath("/home/ana/My Code/shop", "/home/ana/My Code/orrery-ui/scripts/check-app.mjs", "/home/ana")).toBe("../orrery-ui/scripts/check-app.mjs");
    expect(commandPath("/tmp/shop", "/srv/orrery-ui/scripts/check-app.mjs", "/home/ana")).toBe("../../srv/orrery-ui/scripts/check-app.mjs");
    expect(commandPath("/srv/a/b/c", "/home/ana/My Code/check-app.mjs", "/home/ana")).toBe('~/"My Code/check-app.mjs"');
  });
});
