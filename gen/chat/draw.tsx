// Draws one part of a reply with the kit. The part comes from a model, so it is checked first, against the same short
// list of parts the model was given (prompt.mjs): anything else draws nothing.
import catalog from "../../kit/catalog.json";
import type { DrawPart } from "../../jobs/chat/source";
// @ts-expect-error plain .mjs module with no types
import { checkTree } from "../check.mjs";
import { renderTree, type TreeNode } from "../render";
// @ts-expect-error plain .mjs module with no types
import { replyCatalog } from "./prompt.mjs";
import { copyOf, nameOf } from "./words";

const PARTS = replyCatalog(catalog);
const BRAND = "orrery";

/** A button in a reply can only ask the next question. */
const ASKS = /^send:\s*\S/;
const buttons = (node: TreeNode): TreeNode[] => [
  ...(node.type === "Button" ? [node] : []),
  ...(node.children ?? []).flatMap((child) => (typeof child === "string" ? [] : buttons(child))),
];

/** As it is drawn: nothing but a button takes a press, and none does while a reply is on its way. */
function ready(node: TreeNode, busy: boolean): TreeNode {
  const { action, ...rest } = node;
  const children = node.children?.map((child) => (typeof child === "string" ? child : ready(child, busy)));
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
