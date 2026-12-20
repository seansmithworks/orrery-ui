import type { ComponentPropsWithRef } from "react";
import { cx } from "../cx";

export type SeparatorProps = Omit<
  ComponentPropsWithRef<"hr">,
  "className" | "children"
> & {
  className?: string;
};

/**
 * Separator: a horizontal rule between two groups that spacing alone does not part. It draws the brand's line
 * width in the line role and adds no margin: the gap of the Stack, Grid or Prose it sits in spaces it.
 * Styles: kit.css (.orr-separator).
 *
 * ```tsx
 * <Stack><Text>Totals</Text><Separator /><Text>Notes</Text></Stack>
 * ```
 */
export function Separator({ className, ...props }: SeparatorProps) {
  return <hr {...props} className={cx("orr-separator", className)} />;
}
