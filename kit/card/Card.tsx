import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  type ComponentPropsWithRef,
  type ReactNode,
} from "react";
import { renderElement, type PartProps } from "@ui-sdk/react/primitive";
import { cx } from "../cx";

// className and children are plain: UI SDK's state-function forms have no state to read on a card.
export type CardProps = Omit<PartProps<"div">, "className" | "children"> &
  Pick<ComponentPropsWithRef<"div">, "children"> & {
    className?: string;
  };

type SlotProps = Omit<ComponentPropsWithRef<"div">, "className"> & {
  className?: string;
};

/** The card surface: a plain in-flow container. `render` swaps the element (section, article, li). */
function Root({ className, render, ...props }: CardProps) {
  return renderElement(
    "div",
    { ...props, className: cx("orr-card", className) },
    render,
  );
}

/** A picture at the top of the card, out to its edges and cut to its corners. */
function Media({ className, ...props }: SlotProps) {
  return <div {...props} className={cx("orr-card__media", className)} />;
}

function Header({ className, ...props }: SlotProps) {
  return <div {...props} className={cx("orr-card__header", className)} />;
}

function Body({ className, ...props }: SlotProps) {
  return <div {...props} className={cx("orr-card__body", className)} />;
}

/** Children as one flat list: fragments opened, each element's key prefixed by its fragment's. */
function flat(children: ReactNode, path = ""): ReactNode[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return [child];
    const key = path + child.key;
    return child.type === Fragment
      ? flat(child.props.children, key)
      : [cloneElement(child, { key })];
  });
}

/** Bare words in a span, joined where React splits them, so the footer's CSS can place them like any other item. */
function spanWords(children: ReactNode) {
  const items: ReactNode[] = [];
  for (const child of flat(children)) {
    const last = items.at(-1);
    if (typeof child !== "string" && typeof child !== "number")
      items.push(child);
    else if (typeof last === "string") items[items.length - 1] = last + child;
    else items.push(String(child));
  }
  return items.map((item, i) =>
    typeof item === "string" && item.trim() ? (
      <span key={`words-${i}`}>{item}</span>
    ) : (
      item
    ),
  );
}

/** A row of actions from the start, main action first. A Button with tone negative goes last, at the far end. */
function Footer({ className, children, ...props }: SlotProps) {
  return (
    <div {...props} className={cx("orr-card__footer", className)}>
      {spanWords(children)}
    </div>
  );
}

/**
 * Card: an in-flow surface at elevation level 1. It has no role, no tab stop and no state of its own.
 *
 * ```tsx
 * <Card.Root render={<article />} aria-labelledby="t">
 *   <Card.Header><h3 id="t">Orbit 7</h3></Card.Header>
 *   <Card.Body>...</Card.Body>
 *   <Card.Footer><Button>Open</Button></Card.Footer>
 * </Card.Root>
 * ```
 */
export const Card = { Root, Media, Header, Body, Footer };
