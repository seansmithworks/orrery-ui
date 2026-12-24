"use client";
import { createContext, useContext, type ComponentProps } from "react";
import { CheckboxGroup as SdkCheckboxGroup } from "@ui-sdk/react/checkbox";
import { Checkbox, type CheckboxProps } from "../checkbox/Checkbox";
import { cx } from "../cx";

export type CheckboxGroupRootProps = Omit<
  ComponentProps<typeof SdkCheckboxGroup>,
  "className" | "onValueChange"
> & {
  /** Every value in the group. CheckboxGroup.All needs it to be right on the first paint, before the boxes mount. */
  allValues?: string[];
  /** Called with the ticked values, in the order the boxes appear; the details argument is optional to take. */
  onValueChange?: ComponentProps<typeof SdkCheckboxGroup>["onValueChange"];
  className?: string;
};

// The group decides what is ticked and what the boxes are called when sent, so an option takes neither.
type GroupOwns =
  | "checked"
  | "defaultChecked"
  | "onCheckedChange"
  | "indeterminate"
  | "parent"
  | "name"
  | "required"
  | "value";

export type CheckboxGroupItemProps = Omit<CheckboxProps, GroupOwns> &
  Pick<ComponentProps<"label">, "children"> & {
    /** Names the option; it is in the group's value while it is ticked. */
    value: string;
  };

export type CheckboxGroupAllProps = Omit<CheckboxProps, GroupOwns> &
  Pick<ComponentProps<"label">, "children">;

// The kit has no @types/node; the consumer's bundler replaces process.env.NODE_ENV (as Iris does).
declare const process: { env: { NODE_ENV?: string } };
let warnedAll = false;
const KnowsAll = createContext(true);

/**
 * The group: one list of ticked values. Inside Field.Root the field's label names it, and its error shows for a required
 * group with nothing ticked.
 */
function Root({ allValues, className, ...props }: CheckboxGroupRootProps) {
  return (
    <KnowsAll value={allValues !== undefined}>
      <SdkCheckboxGroup
        {...props}
        allValues={allValues}
        className={cx("orr-checkbox-group", className)}
      />
    </KnowsAll>
  );
}

/** One option: a label that holds the box and its text, so a press on the text ticks it. className goes on the box. */
function Item({ children, ...props }: CheckboxGroupItemProps) {
  return (
    // Component classes first: the kit baseline keys each element by its first orr- class.
    <label className="orr-checkbox-option">
      <Checkbox {...props} />
      {children}
    </label>
  );
}

/** Ticks every option that is not disabled, or clears them. A dash shows while only some are ticked. It submits nothing. */
function All({ children, ...props }: CheckboxGroupAllProps) {
  const known = useContext(KnowsAll);
  if (process.env.NODE_ENV !== "production" && !known && !warnedAll) {
    warnedAll = true;
    console.warn(
      "[orrery kit] CheckboxGroup.All needs allValues on CheckboxGroup.Root. Without it, All cannot tell none from some until the boxes have mounted, so its first paint is wrong.",
    );
  }
  return (
    <label className="orr-checkbox-option">
      <Checkbox {...props} parent />
      {children}
    </label>
  );
}

/**
 * CheckboxGroup on UI SDK: choose any of a set, each a kit Checkbox with its text. Styles: kit.css (.orr-checkbox-group).
 * Each box is a tab stop and Space ticks it. The group sits in a Field.Root whose label names it; the description and
 * error belong to the group:
 *
 * ```tsx
 * <Field.Root>
 *   <Field.Label>Send me</Field.Label>
 *   <CheckboxGroup.Root name="send" allValues={["replies", "news"]} required>
 *     <CheckboxGroup.All>Everything</CheckboxGroup.All>
 *     <CheckboxGroup.Item value="replies">Replies</CheckboxGroup.Item>
 *     <CheckboxGroup.Item value="news">Product news</CheckboxGroup.Item>
 *   </CheckboxGroup.Root>
 *   <Field.Error match="valueMissing">Choose at least one.</Field.Error>
 * </Field.Root>
 * ```
 */
export const CheckboxGroup = { Root, Item, All };
