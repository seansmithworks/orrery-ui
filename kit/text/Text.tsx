import type { ComponentPropsWithRef } from "react";
import { cx } from "../cx";

/** The text role: default the body text, muted the secondary text. */
export type TextTone = "default" | "muted";
/** The type step: s caption, m small body (the kit's running text), l body. */
export type TextSize = "s" | "m" | "l";

export type TextProps = Omit<ComponentPropsWithRef<"p">, "className"> & {
  /** default reads as body text; muted steps it back for secondary lines. */
  tone?: TextTone;
  /** The type step: s caption, m the kit's running text, l body for long reading. */
  size?: TextSize;
  className?: string;
};

/**
 * Text: one paragraph of body text in a type role, never a hand-set size. Its last line never ends on a lone word.
 * Styles: kit.css (.orr-text).
 *
 * ```tsx
 * <Text tone="muted">Updated two minutes ago.</Text>
 * ```
 */
export function Text({
  tone = "default",
  size = "m",
  className,
  ...props
}: TextProps) {
  return (
    <p
      {...props}
      data-tone={tone}
      data-size={size}
      className={cx("orr-text", className)}
    />
  );
}
