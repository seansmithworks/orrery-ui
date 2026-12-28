// @vitest-environment jsdom
// What a reply may draw, and what each part is in words. The parts are the catalog's; the checker's own rules are gen/check.test.ts.
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import catalog from "../../kit/catalog.json";
import { drawPart } from "./draw";
import { factsOf, KITCHEN } from "./kitchen";
// @ts-expect-error plain .mjs module with no types
import { buildPrompt, replyCatalog } from "./prompt.mjs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => void vi.restoreAllMocks());

const node = (type: string, props?: object, ...children: unknown[]) => ({ type, props, children });
const button = (action?: string) => ({ ...node("Button", {}, "What next?"), action });
const send = vi.fn();
const draw = (part: unknown, busy = false) => drawPart(JSON.parse(JSON.stringify(part)), { send, busy });
const refused = (part: unknown) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(draw(part)).toBeNull();
  expect(warn).toHaveBeenCalledOnce();
  warn.mockRestore();
};

const LIST = node(
  "RowList.Root",
  {},
  node("RowList.Row", { title: "Spinach", secondary: "200 g", trailing: "1 day" }),
  node("RowList.Row", { title: "Bread", trailing: "2 days" }),
);
const row = (part: string, ...cells: string[]) => node("Table.Row", {}, ...cells.map((c) => node(part, {}, c)));
const TABLE = node(
  "Table.Root",
  { narrow: "list" },
  node("Table.Head", {}, row("Table.Header", "Dish", "Minutes")),
  node("Table.Body", {}, row("Table.Cell", "Shakshuka", "25"), row("Table.Cell", "Rice bowl", "35")),
);
const CHART = node("BarChart", { data: [{ w: "a", d: 1 }, { w: "b", d: 2 }], x: "w", y: "d", summary: "Up from 1 to 2" });

it("each part in words, for Copy and for a screen reader", () => {
  const words = (part: unknown) => {
    const { copy, name } = draw(part)!;
    return [copy, name];
  };
  expect(words(LIST)).toEqual(["Spinach, 200 g, 1 day\nBread, 2 days", "List, 2 rows"]);
  expect(words(TABLE)).toEqual(["Dish\tMinutes\nShakshuka\t25\nRice bowl\t35", "Table, 2 rows"]);
  expect(words(CHART)).toEqual(["Up from 1 to 2", "Bar chart, 2 bars"]);
  expect(words(node("Section", { title: "Use soon" }, LIST))).toEqual([
    "Use soon\nSpinach, 200 g, 1 day\nBread, 2 days",
    "Use soon: List, 2 rows",
  ]);
  expect(words(node("Steps.Root", {}, node("Steps.Step", { detail: "In oil" }, "Soften an onion")))).toEqual([
    "1. Soften an onion. In oil",
    "1 step",
  ]);
  expect(words(node("DataList.Root", {}, node("DataList.Item", { label: "Serves", value: 2 })))).toEqual(["Serves: 2", "List, 1 row"]);
  const money = { value: 163, format: { style: "currency", currency: "USD", maximumFractionDigits: 0 }, label: "Last week", change: 0.57 };
  expect(words(node("Figure", money))).toEqual(["Last week: $163 (+57%)", "Last week: $163 (+57%)"]);
  // With no change there is nothing after the number.
  expect(words(node("Figure", { value: 1.2, unit: "kg", label: "Rice" }))).toEqual(["Rice: 1.2 kg", "Rice: 1.2 kg"]);
  expect(words(node("Figure", { value: 6, change: 0 }))).toEqual(["6 (0%)", "6 (0%)"]);
  expect(words(node("Callout", { title: "Use it today" }, "Spinach"))).toEqual(["Use it today\nSpinach", "Note, Use it today, Spinach"]);
  expect(words(button("send:What next?"))).toEqual(["", "Button, What next?"]);
});

const html = (part: unknown) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() => root.render(draw(part)!.element as ReactNode));
  return host;
};
const line = (x: string, xs: unknown[]) => node("LineChart", { data: xs.map((v, i) => ({ [x]: v, d: i })), x, y: "d", summary: "Up" });

it("a line chart names its two ends, from its data", () => {
  const ends = (part: unknown) => [...html(part).querySelectorAll(".orr-chart__x > span")].map((s) => s.textContent);
  expect(ends(line("week", ["Nov 9", "Nov 16", "Dec 21"]))).toEqual(["Nov 9", "Dec 21"]);
  expect(ends(line("year", [2019, 2024]))).toEqual(["2019", "2024"]);
  expect(ends(line("week", ["Only"]))).toEqual([]);
  // In a box too. What the model says the ends are isn't taken.
  expect(ends(node("Section", { title: "Spending" }, line("week", ["Nov 9", "Dec 21"])))).toEqual(["Nov 9", "Dec 21"]);
  refused({ ...line("week", ["a", "b"]), props: { ...line("week", ["a", "b"]).props, xLabels: ["x", "y"] } });
});

it("bars too many to be named one by one name their two ends", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => ({ day: `Day ${i + 1}`, km: i }));
  const words = (n: number) => html(node("BarChart", { data: days(n), x: "day", y: "km", summary: "Up" })).querySelector(".orr-chart__x")?.textContent;
  expect(words(14)).toBe("Day 1Day 14");
  // Each has its own name already.
  expect(words(5)).toBeUndefined();
});

it("a table reads on a phone, whether or not the model said so", () => {
  const plain = { ...TABLE, props: {} };
  const host = html(plain);
  expect(host.querySelector(".orr-table")!.hasAttribute("data-narrow")).toBe(true);
  const labels = [...host.querySelectorAll(".orr-table__label")].map((l) => l.textContent);
  expect(labels).toEqual(["Minutes", "Minutes"]);
  expect(draw(plain)!.copy).toBe(draw(TABLE)!.copy);
});

it("a button asks its question, and is off while a reply is on its way", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const press = (busy: boolean) => {
    act(() => root.render(draw(button("send: What next?"), busy)!.element as ReactNode));
    act(() => host.querySelector("button")!.click());
  };
  press(true);
  expect(send).not.toHaveBeenCalled();
  press(false);
  expect(send).toHaveBeenCalledExactlyOnceWith("What next?");
  act(() => root.unmount());
});

it("a button that does anything else, or nothing, is refused", () => {
  for (const action of [undefined, "copy:x", "retry:", "send:", "send: ", "delete:Spinach"]) refused(button(action));
  refused(node("Card.Root", {}, node("Card.Body", {}, button())));
});

it("only what the model is offered is drawn: no links, no other parts, and no throw for nonsense", () => {
  refused(node("RowList.Root", {}, node("RowList.Row", { title: "Spinach", href: "/spinach" })));
  refused(node("Button", { type: "submit" }, "Go"));
  refused(node("Dialog.Root"));
  refused(node("Image", { src: "a.png", alt: "" }));
  for (const bad of [{}, [], { type: 1 }, { type: "Text", children: 5 }, { type: "__proto__" }]) refused(bad);
  // A press belongs to a button; the row is still shown.
  expect(draw({ ...LIST, children: [{ ...(LIST.children[0] as object), action: "send:x" }] })).not.toBeNull();
});

it("an empty box is unknown, not zero, and a row with no name isn't there", () => {
  const facts = factsOf({ ...KITCHEN, shelf: [{ id: 0, item: " Spinach ", amount: "", days: "30" }, { id: 1, item: " ", amount: "2", days: "" }] });
  expect(facts.shelf).toEqual([{ item: "Spinach", amount: null, use_by_days: 30 }]);
  expect(factsOf(KITCHEN).recipes[0].steps).toHaveLength(5);
});

it("the model is told the app, its facts as they are now and the 14 parts, and nothing of any other app", () => {
  const facts = { berths: [{ name: "North", free: 3 }] };
  const about = "It keeps the berths of a harbor.";
  const { system, user } = buildPrompt({ app: "Quay", about, facts, history: [], ask: "How many are free?" });
  for (const given of ["Quay", about, JSON.stringify(facts)]) expect(system).toContain(given);
  expect(Object.keys(replyCatalog(catalog).components)).toHaveLength(14);
  expect(system).not.toMatch(/Dialog\.|href:/);
  // The parts are described in the kit's own words.
  expect(system.replace(/\nPARTS\n[\s\S]*(?=\nTWO EXAMPLES)/, "")).not.toMatch(/kitchen|shelf|recipe|spinach|bread|spending/i);
  expect(user).toContain("How many are free?");
});

it("the conversation goes in order, and the question last, never at the very start", () => {
  const history = [{ role: "user", text: "First?" }, { role: "assistant", text: "North." }];
  const { user } = buildPrompt({ app: "Quay", about: "", facts: {}, history, ask: "/help me @home" });
  expect(user).toMatch(/First\?[\s\S]*North\.[\s\S]*\/help me @home$/);
  // The claude command takes a message that opens with a slash as one of its own commands.
  expect(buildPrompt({ app: "Quay", about: "", facts: {}, history: [], ask: "/help me" }).user).toMatch(/^[^/][\s\S]*\/help me$/);
});
