import {
  Children,
  Fragment,
  isValidElement,
  type ComponentPropsWithRef,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import { cx } from "../cx";
import { Icon } from "../icon/Icon";

type Own<T extends keyof React.JSX.IntrinsicElements> = Omit<
  ComponentPropsWithRef<T>,
  "className"
> & { className?: string };

// ---- DataList: label and value pairs, a <dl>.

function DataListRoot({ className, ...props }: Own<"dl">) {
  return <dl {...props} className={cx("orr-datalist", className)} />;
}

export type DataListItemProps = Omit<Own<"div">, "children"> & {
  /** What the value is: Plan, Region, Renews. */
  label: ReactNode;
  /** The value, aligned to the end with tabular numerals. */
  value: ReactNode;
  /** The sum of the pairs above it, such as an order's total: bold, under the brand's row rule. The last item. */
  total?: boolean;
};

function DataListItem({
  label,
  value,
  total,
  className,
  ...props
}: DataListItemProps) {
  return (
    <div
      {...props}
      data-total={total ? "" : undefined}
      className={cx("orr-datalist__item", className)}
    >
      <dt className="orr-datalist__term">{label}</dt>
      <dd className="orr-datalist__value">{value}</dd>
    </div>
  );
}

/**
 * DataList: label and value pairs as a description list. Styles: kit.css (.orr-datalist).
 * The pairs are one fact sheet, parted by space (--kit-row-pad); only a total is ruled off (--kit-row-rule).
 *
 * ```tsx
 * <DataList.Root>
 *   <DataList.Item label="Plan" value="Team" />
 *   <DataList.Item label="Seats" value="12 of 20" />
 *   <DataList.Item label="Total" value="$240.00" total />
 * </DataList.Root>
 * ```
 */
export const DataList = { Root: DataListRoot, Item: DataListItem };

// ---- RowList: rich rows, a <ul>.

export type RowListRootProps = Own<"ul"> & {
  /** The type step of the rows: m for a working list, l for a few rows that are the screen's own subject. */
  size?: "m" | "l";
};

function RowListRoot({ size = "m", className, ...props }: RowListRootProps) {
  return (
    // The role is said outright: Safari drops a list's when its CSS takes the markers away.
    <ul
      role="list"
      {...props}
      data-size={size === "l" ? "l" : undefined}
      className={cx("orr-rows", className)}
    />
  );
}

export type RowListRowProps = Omit<
  Own<"li">,
  "title" | "children" | "onClick"
> & {
  /** The row's name, one line or wrapping. */
  title: ReactNode;
  /** A muted line under the title. */
  secondary?: ReactNode;
  /** An avatar or icon before the text. Decorative marks need aria-hidden. */
  leading?: ReactNode;
  /** The value at the end, such as an amount or a status chip. For something to press, see actions. */
  trailing?: ReactNode;
  /** A muted line under the trailing value, such as a time. */
  meta?: ReactNode;
  /**
   * One to three controls at the end, in a fragment: a Select, a Button, an IconButton, a Menu, at size s. Each keeps
   * its column from row to row, and a narrow list puts them under the text. null holds an empty place; a word stands
   * in for a control this row doesn't have, such as Owner. They sit outside the row's own link or button.
   * A component of your own may return the fragment, leave out its first controls, or return one word. A null anywhere
   * but first, or a word beside a control, holds a place only in the fragment passed here.
   */
  actions?: ReactNode;
  /**
   * The status role its leading mark and trailing value read. The words still carry the meaning. muted steps back:
   * a row that is done, beside rows that still want something.
   */
  tone?: "neutral" | "muted" | "positive" | "caution" | "negative";
  /** Makes the whole row one link. */
  href?: string;
  /** Makes the whole row one button. Ignored when href is set. */
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** Marks the row as the current one (aria-current) and fills it with the selected role. */
  current?: boolean;
  /**
   * Ends the row in a chevron, the sign that it opens something. On by default for a link; off where current is
   * passed, whatever its value (undefined too), since that list shows its choice beside it. A row with onClick may
   * act in place, so it asks for the sign. Ignored on a static row and on one with actions.
   */
  opens?: boolean;
};

/** True when a value opens with bare words, which CSS cannot see: in Done and a check, the check is its first child. */
function wordsFirst(node: ReactNode): boolean {
  const first = Children.toArray(node)[0];
  if (isValidElement<{ children?: ReactNode }>(first))
    return first.type === Fragment && wordsFirst(first.props.children);
  return first !== undefined;
}

/** The bare words of a value, without its sign. */
function wordsOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child)
        ? child.type === Fragment
          ? wordsOf(child.props.children)
          : ""
        : String(child),
    )
    .join("")
    .trim();
}

// What Intl.NumberFormat writes, in any locale: digits of any script with their separators; a sign on either side; and
// what it counts, before or after: a symbol (CA$, kr), a code (CHF), a unit (km/h), a percent or a short scale (Mio.).
// Intl joins them with a space that does not break; typed by hand it may be a plain one, taken beside a symbol, a code
// or a percent.
const GAP = "[\\u00a0\\u202f\\u2009]";
const SIGN = "[+\\-\\u2011\\u2212]";
const DIGITS = `\\p{Nd}+(?:(?:[.,'\u2019\u066b\u066c]|${GAP}| (?=\\p{Nd}{3}(?!\\p{Nd})))\\p{Nd}+)*(?:E-?\\p{Nd}+)?`;
const LETTER = "[\\p{L}\\p{M}\\p{Sc}./\u00b0\u0970%\u2030\u066a\u22c5\u00b2\u00b3]";
const SYMBOL = "[\\p{L}\\p{M}./]{0,4}\\p{Sc}[\\p{L}\\p{M}]{0,2}";
const BEFORE = `(?:${SYMBOL}(?: |${GAP})?|[%\\u066a]|[A-Z]{3} |${LETTER}{1,8}(?:${GAP}${LETTER}{1,8})?(?:${GAP}|(?=${SIGN}\\p{Nd}{1,3}(?!\\p{Nd}))))`;
const AFTER = `(?:${LETTER}{1,5}|(?:${GAP}${LETTER}{1,8}){1,3}| (?:${SYMBOL}|[A-Z]{3}|%))`;
const AMOUNT = new RegExp(
  `^\\(?${SIGN}?${BEFORE}?${SIGN}?${GAP}?${DIGITS}${SIGN}?(?:${AFTER}(?:${GAP}${LETTER}{1,8})?)?${SIGN}?\\)?$`,
  "u",
);
/** An amount with its currency in words: 1,280.00 Canadian dollars. */
const NAMED = new RegExp(
  `^${SIGN}?${DIGITS}(?: [\\p{L}\\p{M}.]{1,14}){1,4}$`,
  "u",
);

/**
 * How a value that is an amount is held together: $1,280.00, CHF 48.20, (CA$12.00) and -48.2% are one thing to read, so
 * they stay on one line. The rest says how long it is, past 10, 14 and 18 characters, as a phone holds a long one at a
 * smaller step; spaced is a short one with a space in it. named wraps between its words. A code, a phrase or a number past 24 is undefined, and may break.
 */
function amountOf(
  value: ReactNode,
): "" | "spaced" | "long" | "longer" | "longest" | "named" | undefined {
  // The marks that keep a right-to-left amount in order are not drawn.
  const words = wordsOf(value).replace(/[\u061c\u200e\u200f\u2066-\u2069]/g, "");
  if (NAMED.test(words) && !AMOUNT.test(words)) return "named";
  const long = [...words].length;
  if (long > 24 || !AMOUNT.test(words)) return undefined;
  if (long > 10)
    return long > 18 ? "longest" : long > 14 ? "longer" : "long";
  return /\s/.test(words) ? "spaced" : "";
}

/** The controls as one list, whatever fragments they came in. A null keeps its place, so the ones after it do too. */
function placesOf(node: ReactNode): ReactNode[] {
  const places: ReactNode[] = [];
  Children.forEach(node, (child) => {
    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      child.type === Fragment
    )
      places.push(...placesOf(child.props.children));
    else places.push(child);
  });
  return places;
}

/** An address given places to break, after its @ and before each dot, so a narrow row never cuts it in a word. */
function breakable(text: ReactNode): ReactNode {
  if (typeof text !== "string" || !/^\S+@\S+$/.test(text)) return text;
  return text
    .replace(/@/g, "@\n")
    .replace(/\./g, "\n.")
    .split("\n")
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 && <wbr />}
        {part}
      </Fragment>
    ));
}

function RowListRow({
  title,
  secondary,
  leading,
  trailing,
  meta,
  actions,
  href,
  onClick,
  opens,
  tone = "neutral",
  className,
  ...rest
}: RowListRowProps) {
  const { current, ...props } = rest;
  const interactive = href !== undefined || onClick !== undefined;
  // A link opens a page, unless its list marks the current row: that list shows its choice beside it. Passed is
  // enough: current={isOpen || undefined} is undefined on every row but one.
  const places = placesOf(actions);
  const acts = places.some((place) => place !== null && place !== "");
  const words = acts ? breakable : (text: ReactNode) => text;
  const chevron =
    interactive &&
    !acts &&
    (opens ?? (href !== undefined && !("current" in rest)));
  // Spans only: a row that is a button may hold phrasing content alone.
  const content = (
    <>
      {leading !== undefined && (
        <span className="orr-row__leading">{leading}</span>
      )}
      <span className="orr-row__body">
        <span className="orr-row__text">
          <span className="orr-row__title">{words(title)}</span>
          {secondary !== undefined && (
            <span className="orr-row__secondary">{words(secondary)}</span>
          )}
        </span>
        {(trailing !== undefined || meta !== undefined) && (
          <span className="orr-row__end">
            {trailing !== undefined && (
              <span
                className="orr-row__trailing"
                data-words-first={wordsFirst(trailing) ? "" : undefined}
                data-amount={amountOf(trailing)}
              >
                {trailing}
              </span>
            )}
            {meta !== undefined && (
              <span className="orr-row__meta">{meta}</span>
            )}
          </span>
        )}
      </span>
      {chevron && (
        <span className="orr-row__opens">
          <Icon name="chevron-right" size={16} />
        </span>
      )}
    </>
  );
  const aria = current ? ({ "aria-current": "true" } as const) : {};
  return (
    <li
      {...props}
      data-tone={tone === "neutral" ? undefined : tone}
      className={cx("orr-row", className)}
    >
      {href !== undefined ? (
        <a
          {...aria}
          href={href}
          className="orr-row__main"
          data-interactive=""
          data-current={current ? "" : undefined}
        >
          {content}
        </a>
      ) : onClick ? (
        <button
          {...aria}
          type="button"
          onClick={onClick}
          className="orr-row__main"
          data-interactive=""
          data-current={current ? "" : undefined}
        >
          {content}
        </button>
      ) : (
        <div className="orr-row__main">{content}</div>
      )}
      {acts && (
        <span className="orr-row__actions">
          {/* Each control is itself a cell of the list's grid, so the CSS counts what is on the page, whatever
              component it came in. Only an empty place and a bare word need an element of their own. */}
          {places.map((place, i) =>
            place === null || place === "" ? (
              <span key={i} className="orr-row__none" />
            ) : typeof place === "string" || typeof place === "number" ? (
              <span key={i} className="orr-row__word">
                {place}
              </span>
            ) : (
              <Fragment key={i}>{place}</Fragment>
            ),
          )}
        </span>
      )}
    </li>
  );
}

/**
 * RowList: rich rows with a leading mark, a title and a secondary line, and a trailing value and meta.
 * Styles: kit.css (.orr-rows). Given href a row is one link; given onClick, one button; otherwise static.
 * A link row ends in a chevron, the sign that it opens; see opens. A row to act on ends in controls; see actions.
 *
 * ```tsx
 * <RowList.Root aria-label="Recent payments">
 *   <RowList.Row title="Northwind" secondary="Invoice 1042" trailing="$1,280.00" meta="Today" href="/p/1042" />
 * </RowList.Root>
 *
 * <RowList.Row
 *   title="Priya Raman"
 *   secondary="priya@northwind.example"
 *   actions={
 *     <>
 *       <Select.Root … />
 *       <IconButton icon="trash" size="s" variant="quiet" tone="negative" aria-label="Remove Priya Raman" />
 *     </>
 *   }
 * />
 * ```
 */
export const RowList = { Root: RowListRoot, Row: RowListRow };
