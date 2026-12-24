"use client";
import {
  Children,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Button as SdkButton } from "@ui-sdk/react/button";
import { Toggle as SdkToggle } from "@ui-sdk/react/toggle";
import { cx } from "../cx";

type SelectedChangeDetails = Parameters<
  NonNullable<ComponentProps<typeof SdkToggle>["onPressedChange"]>
>[1];

// One component, three kinds: static (a tag), selectable (a filter, given any selection prop) and removable (given
// onRemove). A chip is one or the other: given onRemove, the selection props are ignored.
export type ChipProps = Omit<
  ComponentProps<"span">,
  "className" | "children" | "onChange" | "onSelect"
> & {
  /** The chip's text. */
  children: ReactNode;
  /** Selectable: blocks pressing. Removable: blocks the remove button. A static chip ignores it. */
  disabled?: boolean;
  /** Whether it is selected, when you control it; pair with onSelectedChange. Makes the chip a toggle button. */
  selected?: boolean;
  /** Whether it starts selected, when it manages its own state. Makes the chip a toggle button. */
  defaultSelected?: boolean;
  /** Called with the next selected state, true or false; the details argument is optional to take. */
  onSelectedChange?: (
    selected: boolean,
    details: SelectedChangeDetails,
  ) => void;
  /** Called when the person presses the remove button, or Backspace or Delete on it. Drop the chip here. */
  onRemove?: () => void;
  /** The remove button's verb, read before the chip's text ("Remove Mars"). */
  removeLabel?: string;
  className?: string;
};

// What can take focus inside a chip: a selectable chip is itself the button; a removable chip's remove button.
const FOCUSABLE = ".orr-chip[data-selectable], .orr-chip__remove";
const TABBABLE =
  'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

const usable = (el: Element): el is HTMLElement =>
  el instanceof HTMLElement &&
  !el.matches(":disabled, [aria-disabled='true'], [inert] *") &&
  el.getClientRects().length > 0;

/**
 * Where focus goes once this chip is gone: the next chip in its row, else the previous one, else the nearest
 * tab stop before the row. Read before the removal, while the row is still whole.
 */
function focusAfterRemoval(chip: HTMLElement): HTMLElement | null {
  const row = chip.parentElement;
  if (row) {
    const chips = [...row.children].filter((c) => c.matches(".orr-chip"));
    const at = chips.indexOf(chip);
    const stop = (c: Element) =>
      [c, ...c.querySelectorAll(FOCUSABLE)].find(
        (el) => el.matches(FOCUSABLE) && usable(el),
      ) as HTMLElement | undefined;
    for (const c of chips.slice(at + 1)) {
      const s = stop(c);
      if (s) return s;
    }
    for (const c of chips.slice(0, at).reverse()) {
      const s = stop(c);
      if (s) return s;
    }
  }
  const outside = row ?? chip;
  const before = [...chip.ownerDocument.querySelectorAll(TABBABLE)].filter(
    (el) =>
      !outside.contains(el) &&
      outside.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING &&
      usable(el),
  );
  return (before.at(-1) as HTMLElement | undefined) ?? null;
}

/**
 * Words beside an icon, in a box of their own: a box with an icon in it cannot center on its letters (chip.css). A lone
 * space stays as it is: between two words it is read, and beside an icon the row drops it.
 */
function boxed(children: ReactNode): ReactNode {
  const parts = Children.toArray(children);
  const isWords = (part: ReactNode) =>
    typeof part === "string" || typeof part === "number";
  if (parts.every(isWords)) return children;
  const runs: ReactNode[] = [];
  let words = "";
  const end = () => {
    if (words)
      runs.push(
        words.trim() ? (
          <span key={`words-${runs.length}`} className="orr-chip__word">
            {words}
          </span>
        ) : (
          words
        ),
      );
    words = "";
  };
  for (const part of parts) {
    if (isWords(part)) words += part;
    else {
      end();
      runs.push(part);
    }
  }
  end();
  return runs;
}

/**
 * Chip on UI SDK: a compact token for a filter or a tag. Styles: kit.css (.orr-chip).
 * Static by default. Given selected, defaultSelected or onSelectedChange it is a toggle button (UI SDK Toggle,
 * aria-pressed). Given onRemove it carries a remove button named "Remove <text>"; Backspace or Delete on that
 * button removes too, and focus moves to the next chip, else the previous, else the tab stop before the row.
 *
 * ```tsx
 * <div role="group" aria-label="Filters" style={{ display: "flex", gap: "var(--space-12)" }}>
 *   <Chip selected={moons} onSelectedChange={setMoons}>Has moons</Chip>
 *   {tags.map((t) => <Chip key={t} onRemove={() => drop(t)}>{t}</Chip>)}
 * </div>
 * ```
 */
export function Chip({
  children,
  disabled,
  className,
  selected,
  defaultSelected,
  onSelectedChange,
  onRemove,
  removeLabel = "Remove",
  ...rest
}: ChipProps) {
  const label = boxed(children);
  const labelId = useId();
  const removeId = useId();
  const root = useRef<HTMLSpanElement>(null);
  // The other two kinds take the caller's ref with the rest of the props; this one's element has a ref of its own.
  useImperativeHandle(
    onRemove ? (rest.ref as Ref<HTMLSpanElement>) : undefined,
    () => root.current!,
    [],
  );
  // Set when this chip is removed while its remove button holds focus; read when the chip unmounts.
  const refocus = useRef<HTMLElement | null>(null);

  useEffect(
    () => () => {
      const target = refocus.current;
      if (!target?.isConnected) return;
      // The chip is gone, so focus fell to the body. Anything else means the caller already moved it.
      const active = target.ownerDocument.activeElement;
      if (active === null || active === target.ownerDocument.body)
        target.focus();
    },
    [],
  );

  if (onRemove) {
    const remove = (button: HTMLElement) => {
      const chip = root.current;
      refocus.current =
        chip && button.ownerDocument.activeElement === button
          ? focusAfterRemoval(chip)
          : null;
      onRemove();
      // The caller kept the chip: forget the target, so a later unmount does not pull focus.
      requestAnimationFrame(() => {
        if (root.current?.isConnected) refocus.current = null;
      });
    };
    return (
      // Component class first: the kit baseline keys each element by its first orr- class.
      <span
        {...rest}
        ref={root}
        data-removable=""
        data-disabled={disabled ? "" : undefined}
        className={cx("orr-chip", "orr-control", className)}
      >
        <span id={labelId} className="orr-chip__label">
          {label}
        </span>
        {/* Named "Remove <text>": the button reads its own aria-label, then the chip's text. */}
        <SdkButton
          id={removeId}
          aria-label={removeLabel}
          aria-labelledby={`${removeId} ${labelId}`}
          disabled={disabled}
          className="orr-chip__remove"
          onClick={(event) => remove(event.currentTarget)}
          onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
            if (event.key !== "Backspace" && event.key !== "Delete") return;
            event.preventDefault();
            // Held down, the key would remove every chip focus lands on in turn.
            if (!event.repeat && !disabled) remove(event.currentTarget);
          }}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
          </svg>
        </SdkButton>
      </span>
    );
  }

  if (
    selected !== undefined ||
    defaultSelected !== undefined ||
    onSelectedChange
  ) {
    return (
      <SdkToggle
        {...(rest as Omit<ComponentProps<typeof SdkToggle>, "className">)}
        pressed={selected}
        defaultPressed={defaultSelected}
        onPressedChange={onSelectedChange}
        disabled={disabled}
        data-selectable=""
        className={cx("orr-chip", "orr-control", className)}
      >
        <span className="orr-chip__label">{label}</span>
      </SdkToggle>
    );
  }

  return (
    <span {...rest} className={cx("orr-chip", "orr-control", className)}>
      <span className="orr-chip__label">{label}</span>
    </span>
  );
}
