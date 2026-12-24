import type { ComponentPropsWithRef } from "react";
import { cx } from "../cx";
import { Icon, type IconName } from "../icon/Icon";

/** The status role the callout reads: neutral no judgment, positive done or safe, caution needs a look, negative failed or risky. */
export type CalloutTone = "neutral" | "positive" | "caution" | "negative";

const SIGN: Record<CalloutTone, IconName> = {
  neutral: "info",
  positive: "check",
  caution: "warning",
  negative: "alert",
};

export type CalloutProps = Omit<
  ComponentPropsWithRef<"div">,
  "className" | "title"
> & {
  /** The status role: it tints the fill and border. The words still carry the meaning. */
  tone?: CalloutTone;
  /** One short line in the title weight above the body, such as "Sync paused". */
  title?: string;
  className?: string;
};

/**
 * Callout: a boxed note set apart from the text around it, tinted by a status role. A title line, then the body.
 * The whole box is tinted, fill and border alike: never a bar on one edge. The tone's sign sits before the title, as
 * decoration: the words say what it is.
 * Styles: kit.css (.orr-callout).
 *
 * ```tsx
 * <Callout tone="caution" title="Sync paused">Two accounts need you to sign in again.</Callout>
 * ```
 */
export function Callout({
  tone = "neutral",
  title,
  className,
  children,
  ...props
}: CalloutProps) {
  return (
    <div {...props} data-tone={tone} className={cx("orr-callout", className)}>
      <Icon name={SIGN[tone]} size={16} className="orr-callout__sign" />
      <div className="orr-callout__text">
        {title !== undefined && <p className="orr-callout__title">{title}</p>}
        <div className="orr-callout__body">{children}</div>
      </div>
    </div>
  );
}
