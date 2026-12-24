import type { ComponentPropsWithRef, MouseEventHandler } from "react";
import { cx } from "../cx";

type Own<T extends keyof React.JSX.IntrinsicElements> = Omit<
  ComponentPropsWithRef<T>,
  "className"
> & { className?: string };

export type TableRootProps = Own<"table"> & {
  /** Keeps the header row at the top of the nearest scrolling ancestor. */
  stickyHeader?: boolean;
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
};

function Root({ stickyHeader, className, ...props }: TableRootProps) {
  return (
    <table
      {...props}
      data-sticky-header={stickyHeader ? "" : undefined}
      className={cx("orr-table", className)}
    />
  );
}

function Head({ className, ...props }: Own<"thead">) {
  return <thead {...props} className={cx("orr-table__head", className)} />;
}

function Body({ className, ...props }: Own<"tbody">) {
  return <tbody {...props} className={cx("orr-table__body", className)} />;
}

function Row({ selected, className, ...props }: TableRowProps) {
  return (
    <tr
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

function Header({
  numeric,
  sort,
  onSort,
  className,
  children,
  ...props
}: TableHeaderProps) {
  return (
    <th
      scope="col"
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
      ) : (
        children
      )}
    </th>
  );
}

function Cell({
  numeric,
  tone = "neutral",
  className,
  ...props
}: TableCellProps) {
  return (
    <td
      {...props}
      data-tone={tone === "neutral" ? undefined : tone}
      data-numeric={numeric ? "" : undefined}
      className={cx("orr-table__cell", className)}
    />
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
 */
export const Table = { Root, Head, Body, Row, Header, Cell };
