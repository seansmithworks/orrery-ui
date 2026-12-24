"use client";
import type { ComponentProps } from "react";
import {
  NumberInput as SdkNumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { Icon } from "../icon/Icon";
import { cx } from "../cx";

export type NumberInputProps = Omit<
  ComponentProps<typeof SdkNumberInput>,
  "className" | "children"
> & {
  /** The accessible name, when no Field.Label names it. */
  "aria-label"?: string;
  /** What an empty box shows, muted, such as 0. */
  placeholder?: string;
  /** The accessible name of the button that steps down. */
  decreaseLabel?: string;
  /** The accessible name of the button that steps up. */
  increaseLabel?: string;
  className?: string;
};

/**
 * NumberInput: a number to type or to step, with a button on each side, for a count made by hand. The number is large, so it reads
 * at arm's length, and each button is a full hit target that repeats while held. Inside Field.Root it takes the field's label,
 * description, error and state. min and max clamp what is typed when it is left; leave max off where going over needs
 * a word instead. Styles: kit.css (.orr-number).
 *
 * ```tsx
 * <Field.Root>
 *   <Field.Label>Guests</Field.Label>
 *   <NumberInput min={1} max={8} defaultValue={2} />
 * </Field.Root>
 * ```
 */
export function NumberInput({
  decreaseLabel = "One less",
  increaseLabel = "One more",
  "aria-label": label,
  placeholder,
  className,
  ...props
}: NumberInputProps) {
  return (
    <SdkNumberInput {...props} className={cx("orr-number", className)}>
      <NumberInputGroup className="orr-number__group">
        <NumberInputDecrement
          className="orr-number__step"
          aria-label={decreaseLabel}
        >
          <Icon name="minus" />
        </NumberInputDecrement>
        <NumberInputControl
          className="orr-number__control"
          aria-label={label}
          placeholder={placeholder}
        />
        <span className="orr-number__ring" aria-hidden="true" />
        <NumberInputIncrement
          className="orr-number__step"
          aria-label={increaseLabel}
        >
          <Icon name="plus" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </SdkNumberInput>
  );
}
