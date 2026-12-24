"use client";
import type { ComponentProps } from "react";
import {
  Toolbar as SdkToolbar,
  ToolbarButton,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar";
import { Button, type ButtonProps } from "../button/Button";
import { cx } from "../cx";

type WithClass<P> = Omit<P, "className"> & { className?: string };
type SdkRootProps = ComponentProps<typeof SdkToolbar>;
type Named =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-labelledby": string; "aria-label"?: string };

export type ToolbarRootProps = WithClass<
  Omit<SdkRootProps, "aria-label" | "aria-labelledby" | "controller" | "debug">
> &
  Named;

/**
 * The row (or column) of controls: one Tab stop, arrow keys between the items, Home and End to the ends. It draws
 * one hairline bar around them. Name it with aria-label or aria-labelledby.
 */
function Root({ className, orientation, ...props }: ToolbarRootProps) {
  return (
    <SdkToolbar
      {...props}
      orientation={orientation}
      className={cx("orr-toolbar", className)}
    />
  );
}

export type ToolbarItemProps = WithClass<ComponentProps<typeof ToolbarButton>> &
  Pick<ButtonProps, "variant" | "size" | "loading">;

/**
 * One control in the toolbar. It renders a kit Button; pass `render` with an IconButton, or with another element
 * that takes the toolbar's props. Inside a Tooltip, make it the trigger's `render`. A disabled item is skipped by the
 * arrow keys unless focusableWhenDisabled is set.
 */
function Item({
  render,
  focusableWhenDisabled = false,
  variant,
  size,
  loading,
  className,
  ...props
}: ToolbarItemProps) {
  return (
    <ToolbarButton
      {...props}
      className={cx("orr-toolbar__item", className)}
      focusableWhenDisabled={focusableWhenDisabled}
      render={
        render ?? <Button variant={variant} size={size} loading={loading} />
      }
    />
  );
}

/** A hairline between groups of items, across the way the toolbar runs. */
function Separator({
  className,
  ...props
}: WithClass<ComponentProps<typeof ToolbarSeparator>>) {
  return (
    <ToolbarSeparator
      {...props}
      className={cx("orr-toolbar__separator", className)}
    />
  );
}

/**
 * Toolbar on UI SDK: a group of controls with one tab stop and arrow-key movement between them. Styles: kit.css
 * (.orr-toolbar).
 *
 * ```tsx
 * <Toolbar.Root aria-label="Orbit controls">
 *   <Toolbar.Item>Pause</Toolbar.Item>
 *   <Toolbar.Separator />
 *   <Tooltip.Root>
 *     <Tooltip.Trigger render={<Toolbar.Item render={<IconButton aria-label="Zoom in">+</IconButton>} />} />
 *     <Tooltip.Popup>Zoom in</Tooltip.Popup>
 *   </Tooltip.Root>
 * </Toolbar.Root>
 * ```
 */
export const Toolbar = { Root, Item, Separator };
