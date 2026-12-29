"use client";
import type { ComponentProps, ReactNode } from "react";
import { Button as SdkButton } from "@ui-sdk/react/button";
import { cx } from "../cx";
import { wordsOf } from "../words";
import { Icon, type IconName } from "../icon/Icon";

export type ButtonVariant = "primary" | "secondary" | "quiet";
export type ButtonSize = "s" | "m" | "l";
export type ButtonTone = "neutral" | "negative";

// children is a plain node: the kit wraps it in a label span, so UI SDK's state-function children do not apply.
export type ButtonProps = Omit<
  ComponentProps<typeof SdkButton>,
  "className" | "children"
> &
  Pick<ComponentProps<"button">, "children"> & {
    /** primary: accent fill. secondary: an outline, or a layer fill where the brand sets one. quiet: text only. */
    variant?: ButtonVariant;
    /**
     * negative: the action destroys something. primary fills with the negative role, for the button that confirms it;
     * secondary and quiet keep their fill and set the label in it, for the button that leads there. A quiet IconButton,
     * the delete each row of a list repeats, stays muted until it is pointed at or pressed.
     */
    tone?: ButtonTone;
    /** m is the hit target (44px); s draws 32px and keeps a 44px hit area; l is the one act a phone screen is for. */
    size?: ButtonSize;
    /** Disabled for input, still focusable, announced as busy. */
    loading?: boolean;
    className?: string;
  };

/** Button on UI SDK. Styles: kit.css (.orr-button). */
export function Button({
  variant = "secondary",
  tone = "neutral",
  size = "m",
  loading = false,
  disabled,
  focusableWhenDisabled,
  className,
  children,
  onKeyDown,
  ...rest
}: ButtonProps) {
  // Disabled but focusable (always so while loading): UI SDK ignores the press, but Enter and
  // Space would still dispatch a native click on the element. Cancel the keydown, as Base UI did,
  // so no click event fires at all.
  const inert = loading || (disabled && focusableWhenDisabled);
  // While loading, the label stays in place (and in the accessible name) but is not painted;
  // the spinner sits over it, so the button keeps its width.
  return (
    <SdkButton
      {...rest}
      onKeyDown={(event) => {
        if (inert && event.key !== "Tab") event.preventDefault();
        onKeyDown?.(event);
      }}
      disabled={disabled || loading}
      focusableWhenDisabled={loading || focusableWhenDisabled}
      aria-busy={loading || undefined}
      data-variant={variant}
      data-tone={tone === "negative" ? tone : undefined}
      data-size={size}
      data-long={wordsOf(children).length > 16 ? "" : undefined}
      data-loading={loading ? "" : undefined}
      className={cx("orr-button", className)}
    >
      <span className="orr-button__label">{children}</span>
      {loading && <span className="orr-button__spinner" aria-hidden="true" />}
    </SdkButton>
  );
}

type Named =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-labelledby": string; "aria-label"?: string };

// The glyph is required, as other content is: an icon from the set by name, or a custom glyph as children.
type Glyph =
  | {
      /** An icon from the kit's set, drawn in place of children. */
      icon: IconName;
      children?: never;
    }
  | {
      /** A custom glyph, such as an svg, when the kit's set has no fitting icon. */
      children: ReactNode;
    };

export type IconButtonProps = Omit<
  ButtonProps,
  "aria-label" | "aria-labelledby" | "children"
> &
  Named &
  Glyph & {
    /** Makes it a toggle and says whether it is on (aria-pressed). An on toggle takes the chosen fill. */
    pressed?: boolean;
  };

// The kit has no @types/node; the consumer's bundler replaces process.env.NODE_ENV (as Iris does).
declare const process: { env: { NODE_ENV?: string } };
let warnedNameless = false;

/** A square Button holding one icon. It has no visible text, so it requires an accessible name. */
export function IconButton({ pressed, ...props }: IconButtonProps) {
  const label = props["aria-label"]?.trim();
  const labelledBy = props["aria-labelledby"]?.trim();
  if (
    process.env.NODE_ENV !== "production" &&
    !label &&
    !labelledBy &&
    !warnedNameless
  ) {
    warnedNameless = true;
    console.warn(
      "[orrery kit] IconButton has no accessible name. Give it an aria-label (or aria-labelledby): it shows only an icon, so a screen reader has nothing to announce.",
    );
  }
  if ("icon" in props && props.icon) {
    const { icon, ...button } = props;
    return (
      <Button aria-pressed={pressed} {...button} data-icon="">
        <Icon name={icon} />
      </Button>
    );
  }
  return <Button aria-pressed={pressed} {...props} data-icon="" />;
}
