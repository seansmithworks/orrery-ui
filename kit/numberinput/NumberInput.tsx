"use client";
import {
  useEffect,
  useRef,
  useState,
  type AriaAttributes,
  type ComponentProps,
} from "react";
import {
  NumberInput as SdkNumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { Icon } from "../icon/Icon";
import { cx } from "../cx";

/** What belongs to the input itself, not to the box around it: what names it, points at it or focuses it. */
type ControlProps = Pick<
  ComponentProps<typeof NumberInputControl>,
  | "ref"
  | "id"
  | "autoFocus"
  | "tabIndex"
  | "inputMode"
  | "enterKeyHint"
  | keyof AriaAttributes
>;
/** What the input is called: its aria-labelledby, its aria-label, or its <label>. */
const nameOf = (input: HTMLInputElement) => {
  const by = input.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
  const text = (els: Iterable<Element | null>) =>
    [...els].map((el) => el?.textContent?.trim()).join(" ").trim();
  return (
    text(by.map((id) => input.ownerDocument.getElementById(id))) ||
    input.getAttribute("aria-label")?.trim() ||
    text(input.labels ?? [])
  );
};
const CONTROL = /^(id|autoFocus|tabIndex|inputMode|enterKeyHint|aria-.+)$/;

export type NumberInputProps = Omit<
  ComponentProps<typeof SdkNumberInput>,
  "className" | "children" | keyof ControlProps
> &
  ControlProps & {
    /** The accessible name, when no Field.Label names it. */
    "aria-label"?: string;
    /** What an empty box shows, muted, such as 0. */
    placeholder?: string;
    /** The accessible name of the button that steps down. Defaults to One less, then the field's name. */
    decreaseLabel?: string;
    /** The accessible name of the button that steps up. Defaults to One more, then the field's name. */
    increaseLabel?: string;
    className?: string;
  };

/**
 * NumberInput: a number to type or to step, with a button on each side, for a count made by hand. The number is large, so it reads
 * at arm's length, and each button is a full hit target that repeats while held. Inside Field.Root it takes the field's label,
 * description, error and state. min and max clamp what is typed when it is left; leave max off where going over needs
 * a word instead. An id, a ref, autoFocus and every aria attribute go to the input. Styles: kit.css (.orr-number).
 *
 * ```tsx
 * <Field.Root>
 *   <Field.Label>Guests</Field.Label>
 *   <NumberInput min={1} max={8} defaultValue={2} />
 * </Field.Root>
 * ```
 */
export function NumberInput({
  decreaseLabel,
  increaseLabel,
  placeholder,
  ref,
  className,
  ...props
}: NumberInputProps) {
  // Only the ones that were given: an undefined id or description would undo what the Field gives the input.
  const given = Object.entries(props).filter(([, v]) => v !== undefined);
  const control: ControlProps = Object.fromEntries(
    given.filter(([k]) => CONTROL.test(k)),
  );
  const root = Object.fromEntries(given.filter(([k]) => !CONTROL.test(k)));
  // The buttons say whose they are, wherever the input's name comes from: its own label, an id or a <label>.
  const box = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    const input = box.current?.querySelector("input");
    if (input) setName(nameOf(input));
  });
  const step = (words: string) => (name ? `${words}, ${name}` : words);
  return (
    <SdkNumberInput
      {...root}
      ref={box}
      className={cx("orr-number", className)}
    >
      <NumberInputGroup className="orr-number__group">
        <NumberInputDecrement
          className="orr-number__step"
          aria-label={decreaseLabel ?? step("One less")}
        >
          <Icon name="minus" />
        </NumberInputDecrement>
        <NumberInputControl
          {...control}
          ref={ref}
          className="orr-number__control"
          placeholder={placeholder}
        />
        <NumberInputIncrement
          className="orr-number__step"
          aria-label={increaseLabel ?? step("One more")}
        >
          <Icon name="plus" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </SdkNumberInput>
  );
}
