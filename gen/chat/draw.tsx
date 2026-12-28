// Draws one part of a reply with the kit. The part comes from a model, so it is checked first, against the same short
// list of parts the model was given (prompt.mjs): anything else draws nothing.
import type { DrawPart } from "../../jobs/chat/source";
// @ts-expect-error plain .mjs module with no types
import { checkTree } from "../check.mjs";
import { renderTree, type TreeNode } from "../render";
// @ts-expect-error plain .mjs module with no types
import { replyCatalog } from "./prompt.mjs";
import { copyOf, find, flat, nameOf } from "./words";

const PARTS = replyCatalog();
const BRAND = "orrery";

/** A button in a reply can only ask the next question. */
const ASKS = /^send:\s*\S/;
const buttons = (node: TreeNode): TreeNode[] => [
  ...(node.type === "Button" ? [node] : []),
  ...(node.children ?? []).flatMap((child) => (typeof child === "string" ? [] : buttons(child))),
];

/** The two ends of a line's x, short enough to stand side by side on a phone. The model isn't asked: the data knows. */
function ends({ data, x }: Record<string, unknown>) {
  if (!Array.isArray(data) || data.length < 2 || typeof x !== "string") return undefined;
  return [data[0], data.at(-1)].map((datum) => {
    const name = String((datum as Record<string, unknown> | null)?.[x] ?? "");
    return name.length > 20 ? `${name.slice(0, 19)}…` : name;
  });
}

/** Every cell after a row's first under its column's name, where the model left that out. */
const labeled = (node: TreeNode, columns: string[]): TreeNode => ({
  ...node,
  children: node.children?.map((child, i) => {
    if (typeof child === "string") return child;
    if (child.type !== "Table.Cell") return labeled(child, columns);
    return i && columns[i] ? { ...child, props: { label: columns[i], ...child.props } } : child;
  }),
});

/** What a part needs in a chat column and the model may not have given it. */
function fitted(node: TreeNode): TreeNode {
  if (node.type === "LineChart") {
    const xLabels = ends(node.props ?? {});
    return xLabels ? { ...node, props: { ...node.props, xLabels } } : node;
  }
  if (node.type === "Table.Root")
    return { ...labeled(node, find(node, "Table.Header").map(flat)), props: { ...node.props, narrow: "list" } };
  return node;
}

/** As it is drawn: nothing but a button takes a press, and none does while a reply is on its way. */
function ready(node: TreeNode, busy: boolean): TreeNode {
  const { action, ...rest } = fitted(node);
  const children = rest.children?.map((child) => (typeof child === "string" ? child : ready(child, busy)));
  const drawn: TreeNode = { ...rest, ...(children && { children }) };
  if (node.type !== "Button") return drawn;
  return { ...drawn, action, props: { ...node.props, disabled: busy } };
}

export const drawPart: DrawPart = (part, { send, busy }) => {
  const node = part as TreeNode;
  const { errors } = checkTree({ brand: BRAND, root: node }, PARTS);
  const why: string[] = errors.map(({ message }: { message: string }) => message);
  if (!why.length && !buttons(node).every(({ action }) => ASKS.test(action ?? "")))
    why.push("A button in a reply needs an action that sends a question.");
  if (!why.length) {
    const { element, errors } = renderTree({ brand: BRAND, root: ready(node, busy) }, { onAction: ({ arg }) => send(arg.trim()) });
    if (element) return { element, copy: copyOf(node), name: nameOf(node) };
    why.push(...errors.map(({ message }) => message));
  }
  console.warn("A part of the reply was left out.", why, part);
  return null;
};
