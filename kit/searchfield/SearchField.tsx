"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import {
  createInputController,
  InputClear,
  InputGroup,
} from "@ui-sdk/react/input";
import { IconButton } from "../button/Button";
import { cx } from "../cx";
import { Field, Input, type InputProps } from "../field/Field";
import { Icon } from "../icon/Icon";

export type SearchFieldProps = Omit<
  InputProps,
  "type" | "children" | "render" | "results" | "aria-label" | "aria-labelledby"
> & {
  /** What is searched, such as Search orbits. It always names the field; hideLabel takes it off the page. */
  label: string;
  /** Draws no label, where the icon and the place say enough. A screen reader still reads it. */
  hideLabel?: boolean;
  /** Called after the person clears the text, with the button or Escape, once onValueChange has had the empty value. */
  onClear?: () => void;
  /** The clear button's accessible name. */
  clearLabel?: string;
  /** What the search found, in words, such as 3 people. Said to a screen reader once typing pauses; drawn nowhere. */
  results?: string;
  /** On the whole field, label included, as className is. */
  style?: CSSProperties;
};

// How long typing has to pause before the results are said: a reading delay, not motion. Shorter, and a screen reader
// is cut off by its own echo of the keys.
const PAUSE = 700;

/** The results, said once per search. `search` counts edits, so the same words after a new search are said again. */
function Results({ words = "", search }: { words?: string; search: number }) {
  const first = useRef(words);
  const [said, setSaid] = useState({ words: "", search: 0 });
  useEffect(() => {
    // What the page opened with is not news.
    if (search === 0 && words === first.current) return;
    const timer = setTimeout(() => setSaid({ words, search }), PAUSE);
    return () => clearTimeout(timer);
  }, [words, search]);
  return (
    <span role="status" className="orr-search__results">
      {said.words && <span key={said.search}>{said.words}</span>}
    </span>
  );
}

const never = () => () => {};
/** False in the server's markup and while React takes it over, true from then on. */
const useLive = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/**
 * SearchField on UI SDK: the kit's Input with a search icon, its own label and a button that clears it. Styles: kit.css
 * (.orr-search). Escape clears the text; with none, Escape passes on, so a dialog around the field can close. It is a
 * whole field: do not put it in a Field.Root. Not for a Menu: a menu holds only items, and a box that filters them is a
 * combobox.
 *
 * ```tsx
 * <SearchField label="Search people" value={query} onValueChange={setQuery} results={`${found.length} people`} />
 * ```
 */
export function SearchField({
  label,
  hideLabel = false,
  size = "m",
  onClear,
  clearLabel = "Clear search",
  results,
  controller,
  disabled,
  onValueChange,
  onKeyDown,
  className,
  style,
  ...props
}: SearchFieldProps) {
  const [own] = useState(createInputController);
  const input = controller ?? own;
  const [search, setSearch] = useState(0);

  const change: SearchFieldProps["onValueChange"] = (value, details) => {
    onValueChange?.(value, details);
    if (details.canceled) return;
    setSearch((n) => n + 1);
    if (details.reason === "clear-press") onClear?.();
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event as Parameters<NonNullable<typeof onKeyDown>>[0]);
    if (event.defaultPrevented) return;
    // While an input method is composing, every key is its own: Escape drops the draft and Enter takes it.
    // keyCode 229 is Safari's word for the same.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== "Escape") return;
    if (!event.currentTarget.value || props.readOnly) return;
    // Spent on the text: nothing around the field hears it too, UI SDK's layers or a handler of the page's own.
    event.preventDefault();
    event.stopPropagation();
    input.clear({ reason: "clear-press", event: event.nativeEvent });
  };

  // UI SDK learns what the input holds once it is in the page, so the server's markup has no clear button of its own.
  const live = useLive();
  const servedFull =
    !!(props.value ?? props.defaultValue) && !disabled && !props.readOnly;

  const clear: ReactElement<Record<string, unknown>> = (
    <IconButton
      icon="close"
      variant="quiet"
      size="s"
      aria-label={clearLabel}
      className="orr-search__clear"
    />
  );

  return (
    <Field.Root
      disabled={disabled}
      data-size={size === "s" ? "s" : undefined}
      className={cx("orr-search", className)}
      style={style}
    >
      {!hideLabel && <Field.Label>{label}</Field.Label>}
      <InputGroup className="orr-search__box">
        <Input
          {...props}
          {...(hideLabel && { "aria-label": label })}
          type="search"
          size={size}
          controller={input}
          onValueChange={change}
          onKeyDown={keyDown}
          className="orr-search__input"
        />
        <Icon
          name="search"
          size={size === "s" ? 16 : 20}
          className="orr-search__icon"
        />
        {live ? <InputClear render={clear} /> : servedFull && clear}
      </InputGroup>
      <Results words={results} search={search} />
    </Field.Root>
  );
}
