// Golden example: a list of invoices the person can sort by amount or due date. The kit draws the sort button
// and announces aria-sort; the rows are sorted here. Numeric columns align to the end with tabular numerals.
import { useState } from "react";
import { Table, type TableSort } from "../index";

const INVOICES = [
  { id: "1042", client: "Northwind Traders", due: "2026-12-28", amount: 1280 },
  { id: "1041", client: "Kiln & Co.", due: "2026-12-20", amount: 640.5 },
  { id: "1040", client: "Harbor Supply", due: "2027-01-04", amount: 2315.25 },
  { id: "1038", client: "Fieldnote Studio", due: "2026-12-31", amount: 480 },
];

type Key = "due" | "amount";
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function InvoiceTable() {
  const [sort, setSort] = useState<{ key: Key; dir: TableSort }>({
    key: "due",
    dir: "ascending",
  });
  const by = (key: Key) => () =>
    setSort((s) => ({
      key,
      dir: s.key === key && s.dir === "ascending" ? "descending" : "ascending",
    }));
  const rows = [...INVOICES].sort((a, b) => {
    const d =
      sort.key === "amount" ? a.amount - b.amount : a.due.localeCompare(b.due);
    return sort.dir === "descending" ? -d : d;
  });
  const state = (key: Key) => (sort.key === key ? sort.dir : "none");
  return (
    <Table.Root aria-label="Open invoices">
      <Table.Head>
        <Table.Row>
          <Table.Header>Client</Table.Header>
          <Table.Header sort={state("due")} onSort={by("due")}>
            Due
          </Table.Header>
          <Table.Header numeric sort={state("amount")} onSort={by("amount")}>
            Amount
          </Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {rows.map((r) => (
          <Table.Row key={r.id}>
            <Table.Cell>{r.client}</Table.Cell>
            <Table.Cell>
              <time dateTime={r.due}>{date.format(new Date(r.due))}</time>
            </Table.Cell>
            <Table.Cell numeric>{money.format(r.amount)}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}
