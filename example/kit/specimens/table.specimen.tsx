import { useState } from "react";
import { Table, type TableSort } from "../../../kit";
import type { SpecimenProps } from "../specimen";

export const block = "Table";
export const note = "strawman";

/** A live table: pressing Amount cycles its sort; the behavior suite drives it. */
function Sortable() {
  const [dir, setDir] = useState<TableSort>("none");
  const rows = [
    ["Northwind", 1280],
    ["Kiln & Co.", 640.5],
    ["Harbor", 2315.25],
  ] as const;
  const sorted =
    dir === "none"
      ? rows
      : [...rows].sort((a, b) =>
          dir === "ascending" ? a[1] - b[1] : b[1] - a[1],
        );
  return (
    <Table.Root aria-label="Invoices">
      <Table.Head>
        <Table.Row>
          <Table.Header>Client</Table.Header>
          <Table.Header
            numeric
            sort={dir}
            onSort={() =>
              setDir(dir === "ascending" ? "descending" : "ascending")
            }
          >
            Amount
          </Table.Header>
        </Table.Row>
      </Table.Head>
      <Table.Body>
        {sorted.map(([client, amount]) => (
          <Table.Row key={client}>
            <Table.Cell>{client}</Table.Cell>
            <Table.Cell numeric>
              {amount.toLocaleString("en-US", {
                style: "currency",
                currency: "USD",
              })}
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

// A table is as wide as its columns; each cell spans the specimen grid so three columns fit at 400px.
const WIDE = { gridColumn: "1 / -1" } as const;

export default function TableSpecimen(_: SpecimenProps) {
  return (
    <div className="spec-fields">
      <div className="spec-cell" style={WIDE} data-cell="plain">
        <span className="spec-label" aria-hidden="true">
          plain
        </span>
        <Table.Root aria-label="Seats">
          <Table.Head>
            <Table.Row>
              <Table.Header>Team</Table.Header>
              <Table.Header numeric>Seats</Table.Header>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            <Table.Row>
              <Table.Cell>Design</Table.Cell>
              <Table.Cell numeric>8</Table.Cell>
            </Table.Row>
            <Table.Row>
              <Table.Cell>Engineering</Table.Cell>
              <Table.Cell numeric>14</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </div>
      <div className="spec-cell" style={WIDE} data-cell="sort states">
        <span className="spec-label" aria-hidden="true">
          sort states
        </span>
        <Table.Root aria-label="Sort states" stickyHeader>
          <Table.Head>
            <Table.Row>
              <Table.Header sort="ascending" onSort={() => {}}>
                Due
              </Table.Header>
              <Table.Header sort="none" onSort={() => {}}>
                Client
              </Table.Header>
              <Table.Header numeric sort="descending" onSort={() => {}}>
                Amount
              </Table.Header>
            </Table.Row>
          </Table.Head>
          <Table.Body>
            <Table.Row>
              <Table.Cell>Dec 20</Table.Cell>
              <Table.Cell>Kiln & Co.</Table.Cell>
              <Table.Cell numeric>$640.50</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </div>
      <div className="spec-cell" data-cell="selected">
        <span className="spec-label" aria-hidden="true">
          selected
        </span>
        <Table.Root aria-label="Open invoices">
          <Table.Body>
            {["Kiln & Co.", "Harbor"].map((name, i) => (
              <Table.Row key={name} selected={i === 0}>
                <Table.Cell>{name}</Table.Cell>
                <Table.Cell numeric>$95.00</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </div>
      <div
        className="spec-cell"
        style={WIDE}
        data-cell="live"
        data-live-table=""
      >
        <span className="spec-label" aria-hidden="true">
          live
        </span>
        <Sortable />
      </div>
    </div>
  );
}
