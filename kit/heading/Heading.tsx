import type { ComponentPropsWithRef } from "react";
import { cx } from "../cx";

/** The heading's rank: 1 renders h1, 4 renders h4. The size follows the rank. */
export type HeadingLevel = 1 | 2 | 3 | 4;

export type HeadingProps = Omit<ComponentPropsWithRef<"h2">, "className"> & {
  /** The rank in the page outline. It picks the tag and the size together: never skip a rank for a look. */
  level?: HeadingLevel;
  className?: string;
};

/**
 * Heading: a title in the page outline. level picks the h-tag and its type role together (1 lead, 2 heading,
 * 3 subhead, 4 body), in the brand's title face and weight, with balanced lines. Styles: kit.css (.orr-heading).
 *
 * ```tsx
 * <Heading level={2}>What changed this week</Heading>
 * ```
 */
export function Heading({ level = 2, className, ...props }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <Tag
      {...props}
      data-level={level}
      className={cx("orr-heading", className)}
    />
  );
}
