import type {
  ComponentPropsWithRef,
  MouseEventHandler,
  ReactNode,
} from "react";
import { cx } from "../cx";

type Own<T extends keyof React.JSX.IntrinsicElements> = Omit<
  ComponentPropsWithRef<T>,
  "className"
> & { className?: string };

export type TableRootProps = Own<"table"> & {
  /** Keeps the header row at the top of the nearest scrolling ancestor. */
  stickyHeader?: boolean;
  /**
   * list: where the table is too narrow for its columns, a phone above all, each row is drawn as a record instead: its
   * first cell as the name, its actions beside that, then each fact under its label. Still a table to a screen reader.
   */
  narrow?: "list";
};

/** The sort state a header announces through aria-sort. */
export type TableSort = "ascending" | "descending" | "none";

export type TableHeaderProps = Omit<Own<"th">, "onClick"> & {
  /** Aligns the column to the end with tabular numerals. Set it on the column's cells too. */
  numeric?: boolean;
  /** The column's sort state, announced as aria-sort. The kit never sorts rows; you do. */
  sort?: TableSort;
  /** Makes the header a sort button, called on press. Flip sort and reorder the rows here. */
  onSort?: MouseEventHandler<HTMLButtonElement>;
  /** The header over the rows' controls: its words, such as Actions, are read out and not drawn. */
  actions?: boolean;
};

export type TableRowProps = Own<"tr"> & {
  /** Fills the row as chosen. Say it in words or with a Checkbox in the row too: the fill alone is not announced. */
  selected?: boolean;
};

export type TableCellProps = Own<"td"> & {
  /** The status role its words read, for a state such as Overdue. The words still carry the meaning. */
  tone?: "neutral" | "positive" | "caution" | "negative";
  /** Aligns the cell to the end with tabular numerals. */
  numeric?: boolean;
  /** The column's name, drawn over the value where narrow="list" draws records. Left out, the value has its own line. */
  label?: ReactNode;
  /** The row's controls: one to three, at size s. They sit at the end, and beside the name in a record. */
  actions?: boolean;
};

// The parts say their roles outright: a record is drawn with other display values, and some browsers take a table's
// roles away with those.
function Root({ stickyHeader, narrow, className, ...props }: TableRootProps) {
  const table = (
    <table
      role="table"
      {...props}
      data-sticky-header={stickyHeader ? "" : undefined}
      data-narrow={narrow}
      className={cx("orr-table", className)}
    />
  );
  // A table can't be the box its own width is asked of.
  return narrow ? <div className="orr-table-room">{table}</div> : table;
}

function Head({ className, ...props }: Own<"thead">) {
  return <thead role="rowgroup" {...props} className={cx("orr-table__head", className)} />;
}

function Body({ className, ...props }: Own<"tbody">) {
  return <tbody role="rowgroup" {...props} className={cx("orr-table__body", className)} />;
}

function Row({ selected, className, ...props }: TableRowProps) {
  return (
    <tr
      role="row"
      {...props}
      data-selected={selected ? "" : undefined}
      className={cx("orr-table__row", className)}
    />
  );
}

function SortGlyph({ sort }: { sort: TableSort }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {sort === "ascending" ? (
        <path d="M6 10V2M3 5l3-3 3 3" />
      ) : sort === "descending" ? (
        <path d="M6 2v8M3 7l3 3 3-3" />
      ) : (
        <path d="M3.5 4.5L6 2l2.5 2.5M3.5 7.5L6 10l2.5-2.5" />
      )}
    </svg>
  );
}

const HEADS: Record<string, string | undefined> = {
  col: "columnheader",
  colgroup: "columnheader",
  row: "rowheader",
  rowgroup: "rowheader",
};

function Header({
  numeric,
  sort,
  onSort,
  actions,
  scope = "col",
  className,
  children,
  ...props
}: TableHeaderProps) {
  return (
    <th
      scope={scope}
      role={HEADS[scope]}
      {...props}
      aria-sort={sort}
      data-numeric={numeric ? "" : undefined}
      className={cx("orr-table__header", className)}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className="orr-table__sort"
          data-sorted={sort && sort !== "none" ? "" : undefined}
        >
          {children}
          <SortGlyph sort={sort ?? "none"} />
        </button>
      ) : actions ? (
        <span className="orr-table__said">{children}</span>
      ) : (
        children
      )}
    </th>
  );
}

function Cell({
  numeric,
  tone = "neutral",
  label,
  actions,
  className,
  children,
  ...props
}: TableCellProps) {
  return (
    <td
      role="cell"
      {...props}
      data-tone={tone === "neutral" ? undefined : tone}
      data-numeric={numeric ? "" : undefined}
      data-labeled={label !== undefined ? "" : undefined}
      data-actions={actions ? "" : undefined}
      className={cx("orr-table__cell", className)}
    >
      {/* Hidden from a screen reader, which has the column's header. */}
      {label !== undefined && (
        <span className="orr-table__label" aria-hidden="true">
          {label}
        </span>
      )}
      {children}
    </td>
  );
}

/**
 * Table: a semantic table for rows of records. Styles: kit.css (.orr-table).
 * Density and row rules are the brand's (--kit-table-cell-pad, --kit-row-rule). Numeric columns align to the end
 * with tabular numerals. A sortable header is a button inside the th, with aria-sort on the th; sorting the rows
 * is the caller's job.
 *
 * ```tsx
 * <Table.Root aria-label="Invoices">
 *   <Table.Head><Table.Row>
 *     <Table.Header>Client</Table.Header>
 *     <Table.Header numeric sort={dir} onSort={flip}>Amount</Table.Header>
 *   </Table.Row></Table.Head>
 *   <Table.Body>...</Table.Body>
 * </Table.Root>
 * ```
 *
 * Records to manage, with three or more facts each: narrow="list" on the root, a label on each fact's cell, and the
 * controls in a last cell with actions. KeyList.example.tsx is the whole page.
 */
export const Table = { Root, Head, Body, Row, Header, Cell };
