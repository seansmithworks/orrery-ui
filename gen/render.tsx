// renderTree(tree, { onAction }) draws a screen-as-data tree (gen/README.md) with the real kit components.
// The tree is checked first; an invalid tree draws nothing and its errors come back instead.
// The tree is data only: types resolve through Maps of the kit's own exports, props are passed as JSON values,
// chart accessors become field readers, and action strings become click handlers. Nothing in the tree is evaluated.
import { createElement, type ComponentType, type ReactNode } from "react";
import * as Kit from "../kit";
import catalogJson from "../kit/catalog.json";
// @ts-expect-error plain .mjs module with no types
import { checkTree } from "./check.mjs";

export type TreeNode = {
  type: string;
  props?: Record<string, unknown>;
  children?: (TreeNode | string)[];
  text?: string;
  action?: string;
};
export type Tree = { brand: string; root: TreeNode };
export type TreeError = { path: string; rule: string; message: string };
export type Action = { verb: string; arg: string };
export type RenderResult = {
  ok: boolean;
  element: ReactNode;
  errors: TreeError[];
};

type CatalogEntry = {
  description?: string;
  parts?: Record<string, { description?: string }>;
};
const catalog = catalogJson as unknown as {
  components: Record<string, CatalogEntry>;
};

// Own-property lookups only: an unknown type, "toString" or "__proto__" never reaches an inherited member.
const KIT = new Map<string, unknown>(Object.entries(Kit));
const CATALOG = new Map<string, CatalogEntry>(
  Object.entries(catalog.components),
);
const CHARTS = new Set(["LineChart", "BarChart"]);
const ACCESSORS = ["x", "y"];

/** "send:Break down by region" -> { verb: "send", arg: "Break down by region" }; a bare "retry" has an empty arg. */
export function parseAction(action: string): Action | null {
  const m = /^([a-z]+)(?::([\s\S]*))?$/.exec(action);
  return m ? { verb: m[1], arg: m[2] ?? "" } : null;
}

/** The kit component for a catalog type, or a reason it cannot be drawn. */
function resolve(
  type: string,
): ComponentType<Record<string, unknown>> | string {
  const [name, part] = type.split(".");
  const entry = CATALOG.get(name);
  const spec = part
    ? entry?.parts && Object.hasOwn(entry.parts, part)
      ? entry.parts[part]
      : undefined
    : entry;
  if (!spec) return `"${type}" is not in the catalog.`;
  // The catalog marks factories such as Menu.createController; they are functions but not components.
  if (spec.description?.startsWith("Not a component"))
    return `"${type}" is not a component.`;
  const top = KIT.get(name);
  const found = part
    ? top !== null && typeof top === "object" && Object.hasOwn(top, part)
      ? (top as Record<string, unknown>)[part]
      : undefined
    : top;
  if (
    typeof found === "function" ||
    (found !== null && typeof found === "object" && "$$typeof" in found)
  ) {
    return found as ComponentType<Record<string, unknown>>;
  }
  return `"${type}" has no kit export.`;
}

const field = (name: string) => (d: unknown) =>
  d !== null && typeof d === "object" && Object.hasOwn(d, name)
    ? (d as Record<string, unknown>)[name]
    : undefined;

export function renderTree(
  tree: unknown,
  opts: { onAction?: (a: Action) => void } = {},
): RenderResult {
  const checked = checkTree(tree, catalog) as {
    ok: boolean;
    errors: TreeError[];
  };
  if (!checked.ok) return { ok: false, element: null, errors: checked.errors };

  const errors: TreeError[] = [];
  const draw = (
    node: TreeNode | string,
    path: string,
    key?: number,
  ): ReactNode => {
    if (typeof node === "string") return node;
    const Comp = resolve(node.type);
    if (typeof Comp === "string") {
      errors.push({ path: `${path}.type`, rule: "render", message: Comp });
      return null;
    }
    const [name] = node.type.split(".");
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node.props ?? {})) {
      props[k] =
        CHARTS.has(name) && ACCESSORS.includes(k) && typeof v === "string"
          ? field(v)
          : v;
    }
    if (node.action !== undefined) {
      const a = parseAction(node.action);
      if (a) props.onClick = () => opts.onAction?.(a);
    }
    if (key !== undefined) props.key = key;
    const kids: ReactNode[] = [];
    if (typeof node.text === "string") kids.push(node.text);
    (node.children ?? []).forEach((c, i) =>
      kids.push(draw(c, `${path}.children[${i}]`, i)),
    );
    return kids.length
      ? createElement(Comp, props, ...kids)
      : createElement(Comp, props);
  };

  const element = draw((tree as Tree).root, "$.root");
  if (errors.length) return { ok: false, element: null, errors };
  return { ok: true, element, errors: [] };
}
