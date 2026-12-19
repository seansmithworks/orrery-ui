// Typecheck-only (npm run typecheck): the sort and row callbacks a coding agent writes must compile.
import { useState, type ReactElement } from "react";
import { RowList, Table, type TableSort } from "../index";

export function TableCallbacks(): ReactElement {
  const [dir, setDir] = useState<TableSort>("none");
  return (
    <>
      <Table.Root aria-label="Invoices">
        <Table.Head>
          <Table.Row>
            {/* A no-argument arrow that flips the state. */}
            <Table.Header
              numeric
              sort={dir}
              onSort={() =>
                setDir(dir === "ascending" ? "descending" : "ascending")
              }
            >
              Amount
            </Table.Header>
            {/* A string literal state. */}
            <Table.Header
              sort="none"
              onSort={(event) => void event.currentTarget}
            >
              Due
            </Table.Header>
          </Table.Row>
        </Table.Head>
      </Table.Root>
      <RowList.Root aria-label="People">
        <RowList.Row title="Ada" onClick={() => setDir("none")} />
        <RowList.Row title="Grace" href="/grace" current />
      </RowList.Root>
    </>
  );
}
