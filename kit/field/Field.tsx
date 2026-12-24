"use client";
import type { ComponentProps } from "react";
import {
  Field as SdkField,
  FieldDescription as SdkFieldDescription,
  FieldError as SdkFieldError,
  FieldLabel as SdkFieldLabel,
} from "@ui-sdk/react/field";
import { Input as SdkInput } from "@ui-sdk/react/input";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";

type WithClass<P> = Omit<P, "className"> & { className?: string };

function Root({
  className,
  ...props
}: WithClass<ComponentProps<typeof SdkField>>) {
  return <SdkField {...props} className={cx("orr-field", className)} />;
}

function Label({
  className,
  ...props
}: WithClass<ComponentProps<typeof SdkFieldLabel>>) {
  return (
    <SdkFieldLabel {...props} className={cx("orr-field__label", className)} />
  );
}

function Description({
  className,
  ...props
}: WithClass<ComponentProps<typeof SdkFieldDescription>>) {
  return (
    <SdkFieldDescription
      {...props}
      className={cx("orr-field__description", className)}
    />
  );
}

function ErrorMessage({
  className,
  children,
  ...props
}: WithClass<ComponentProps<typeof SdkFieldError>>) {
  return (
    <SdkFieldError {...props} className={cx("orr-field__error", className)}>
      {(state) => {
        const words =
          typeof children === "function"
            ? children(state)
            : (children ?? state.message);
        // No words, no sign: the error stays empty, and field.css leaves the hint in its place.
        if (words == null || words === "" || typeof words === "boolean")
          return null;
        return (
          <>
            <Icon name="alert" size={16} />
            <span>{words}</span>
          </>
        );
      }}
    </SdkFieldError>
  );
}

/**
 * Field on UI SDK: the label, description and error are wired to the control
 * (label `for`, `aria-describedby`, `aria-invalid`) by UI SDK.
 *
 * ```tsx
 * <Field.Root invalid={!!error}>
 *   <Field.Label>Email</Field.Label>
 *   <Input type="email" />
 *   <Field.Description>We reply within a day.</Field.Description>
 *   <Field.Error match={!!error}>{error}</Field.Error>
 * </Field.Root>
 * ```
 */
export const Field = { Root, Label, Description, Error: ErrorMessage };

// size is the kit's drawn size, so the native size attribute (a width in characters) is not taken.
export type InputProps = WithClass<
  Omit<ComponentProps<typeof SdkInput>, "size">
> & {
  /** m draws at the hit target (44px); s draws 32px, for a dense header or toolbar, and keeps a 44px hit area. */
  size?: "s" | "m";
};

/** Text input. Inside Field.Root it takes the field's label, description, error and state. */
export function Input({ className, size = "m", ...props }: InputProps) {
  return (
    <SdkInput
      {...props}
      data-size={size === "s" ? "s" : undefined}
      className={cx("orr-input", className)}
    />
  );
}
