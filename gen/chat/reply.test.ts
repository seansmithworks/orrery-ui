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
  expect(words(node("Callout", { title: "Use it today" }, "Spinach"))).toEqual(["Use it today\nSpinach", "Note, Use it today, Spinach"]);
  expect(words(button("send:What next?"))).toEqual(["", "Button, What next?"]);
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

it("the model is told the 14 parts and the facts as they are now", () => {
  const facts = factsOf({ ...KITCHEN, shelf: [{ id: 0, item: " Spinach ", amount: "", days: "30" }, { id: 1, item: " ", amount: "2", days: "" }] });
  // An empty box is unknown, not zero, and a row with no name isn't there.
  expect(facts.shelf).toEqual([{ item: "Spinach", amount: null, use_by_days: 30 }]);
  const prompt = buildPrompt(catalog, facts);
  expect(prompt).toContain(JSON.stringify(facts));
  expect(Object.keys(replyCatalog(catalog).components)).toHaveLength(14);
  expect(prompt).not.toMatch(/Dialog\.|href:/);
  expect(factsOf(KITCHEN).recipes[0].steps).toHaveLength(5);
});
