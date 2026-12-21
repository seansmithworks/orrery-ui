import { Children, type ComponentPropsWithRef } from "react";
import { cx } from "../cx";

export type ProseProps = Omit<ComponentPropsWithRef<"div">, "className"> & {
  className?: string;
};

/**
 * Prose: a run of reading text at a measured line length (--layout-measure). Children are blocks: Text, Heading,
 * p, ul, ol, blockquote. A bare string child becomes its own paragraph, so a list of strings reads as paragraphs.
 * Spacing between blocks, list markers and the extra room above a heading come from here. Styles: kit.css
 * (.orr-prose).
 *
 * ```tsx
 * <Prose>
 *   <Heading level={2}>Why it dipped</Heading>
 *   Two of the three regions paused campaigns on Monday.
 *   <ul><li>North: paused</li><li>West: paused</li></ul>
 * </Prose>
 * ```
 */
export function Prose({ className, children, ...props }: ProseProps) {
  return (
    <div {...props} className={cx("orr-prose", className)}>
      {Children.map(children, (child) =>
        typeof child === "string" || typeof child === "number" ? (
          <p>{child}</p>
        ) : (
          child
        ),
      )}
    </div>
  );
}
