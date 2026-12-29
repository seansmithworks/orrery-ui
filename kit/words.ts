import { Children, Fragment, isValidElement, type ReactNode } from "react";

/** The bare words of a node: a sign or any other element in it is not read. */
export function wordsOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child)
        ? child.type === Fragment
          ? wordsOf(child.props.children)
          : ""
        : String(child),
    )
    .join("")
    .trim();
}
