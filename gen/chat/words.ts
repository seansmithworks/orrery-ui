// A drawn part in words: what Copy takes of it, and the one line a screen reader is told. Both read the tree, not the screen.
import type { TreeNode } from "../render";

type Child = TreeNode | string;
const inside = (node: TreeNode): Child[] => [...(node.text === undefined ? [] : [node.text]), ...(node.children ?? [])];
const isNode = (child: Child): child is TreeNode => typeof child !== "string";

/** Every node of a type under this one. */
export function find(node: TreeNode, type: string): TreeNode[] {
  return inside(node)
    .filter(isNode)
    .flatMap((child) => (child.type === type ? [child] : find(child, type)));
}
const said = (...values: unknown[]) =>
  values.filter((v) => v !== undefined && v !== null && v !== "").map(String);
/** All the text under a node, on one line. */
export const flat = (node: Child): string => (isNode(node) ? inside(node).map(flat).join(" ").replace(/\s+/g, " ").trim() : node);

function figure({ value, format, unit, label, change, changeAs, changeFormat, changeLabel }: Record<string, unknown>) {
  const number = (n: unknown, options?: unknown) =>
    typeof n === "number" ? new Intl.NumberFormat("en-US", options as Intl.NumberFormatOptions).format(n) : n;
  const percent = { style: "percent", maximumFractionDigits: 1 };
  const moved =
    change === undefined
      ? ""
      : said(number(change, { ...((changeFormat ?? (changeAs === "number" ? format : percent)) as object), signDisplay: "exceptZero" }), changeLabel).join(" ");
  return said(label && `${label}:`, number(value, format), unit, moved && `(${moved})`).join(" ");
}

/** A table is its rows with a tab between cells, a list a line for each, and a chart what it shows. No buttons, no code. */
export function copyOf(node: Child): string {
  if (!isNode(node)) return node;
  const props = node.props ?? {};
  const [name, part] = node.type.split(".");
  if (name === "Button") return "";
  if (name === "BarChart" || name === "LineChart") return said(props.summary).join("");
  if (name === "Figure") return figure(props);
  if (part === "Root") {
    if (name === "Table")
      return find(node, "Table.Row")
        .map((row) => inside(row).map(flat).join("\t"))
        .join("\n");
    if (name === "DataList")
      return find(node, "DataList.Item")
        .map(({ props: p }) => `${p?.label}: ${p?.value}`)
        .join("\n");
    if (name === "RowList")
      return find(node, "RowList.Row")
        .map(({ props: p }) => said(p?.title, p?.secondary, p?.trailing, p?.meta).join(", "))
        .join("\n");
    if (name === "Steps")
      return find(node, "Steps.Step")
        .map((step, i) => `${i + 1}. ${said(flat(step), step.props?.detail).join(". ")}`)
        .join("\n");
  }
  const within = inside(node).map(copyOf);
  // Words and pieces of words make one line; parts each have their own.
  const body = within.filter(Boolean).join(inside(node).some(isNode) ? "\n" : "");
  return said(props.title, props.description, body).join("\n");
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "Table, 8 rows", or what is in it: "Use soon: list, 4 rows". */
export function nameOf(node: TreeNode): string {
  const [name] = node.type.split(".");
  const data = node.props?.data;
  const points = Array.isArray(data) ? data.length : 0;
  switch (name) {
    case "Table":
      return `Table, ${count(find(node, "Table.Body").flatMap((b) => find(b, "Table.Row")).length, "row")}`;
    case "RowList":
      return `List, ${count(find(node, "RowList.Row").length, "row")}`;
    case "DataList":
      return `List, ${count(find(node, "DataList.Item").length, "row")}`;
    case "Steps":
      return count(find(node, "Steps.Step").length, "step");
    case "BarChart":
      return `Bar chart, ${count(points, "bar")}`;
    case "LineChart":
      return `Line chart, ${count(points, "point")}`;
    case "Button":
      return `Button, ${flat(node)}`;
    case "Figure":
    case "Text":
      return copyOf(node);
    case "Callout":
      return `Note, ${copyOf(node).replace(/\n+/g, ", ")}`;
  }
  const within = inside(node).filter(isNode).map(nameOf).filter(Boolean).join(", ");
  return said(node.props?.title, within).join(": ") || flat(node);
}
