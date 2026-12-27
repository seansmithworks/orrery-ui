// The roles the parts write. A record is drawn with other display values, and some browsers take a table's own roles
// away with those, so each part says its role outright. A browser that keeps them hides a missing one: read the markup.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Table } from "../index";

/** The tag, scope and role of every element that has a place in a table. */
const roles = (el: ReactElement) =>
  [
    ...renderToStaticMarkup(el).matchAll(
      /<(table|thead|tbody|tr|th|td)\b([^>]*)>/g,
    ),
  ].map(([, tag, attrs]) =>
    [tag, attrs.match(/scope="(\w+)"/)?.[1], attrs.match(/role="(\w+)"/)?.[1]]
      .filter(Boolean)
      .join(" "),
  );

const table = (narrow?: "list") => (
  <Table.Root narrow={narrow} aria-label="Days">
    <Table.Head>
      <Table.Row>
        <Table.Header>Day</Table.Header>
        <Table.Header scope="colgroup">Orders</Table.Header>
        <Table.Header sort="none" onSort={() => {}}>
          Total
        </Table.Header>
        <Table.Header actions>Actions</Table.Header>
      </Table.Row>
    </Table.Head>
    <Table.Body>
      <Table.Row>
        <Table.Header scope="rowgroup">May</Table.Header>
        <Table.Header scope="row">Monday</Table.Header>
        <Table.Cell label="Orders">4</Table.Cell>
        <Table.Cell actions />
      </Table.Row>
    </Table.Body>
  </Table.Root>
);

describe("Table: every part says its role", () => {
  it.each([undefined, "list"] as const)("narrow=%s", (narrow) => {
    expect(roles(table(narrow))).toEqual([
      "table table",
      "thead rowgroup",
      "tr row",
      "th col columnheader",
      "th colgroup columnheader",
      "th col columnheader",
      "th col columnheader",
      "tbody rowgroup",
      "tr row",
      "th rowgroup rowheader",
      "th row rowheader",
      "td cell",
      "td cell",
    ]);
  });

  it("a role of the caller's own wins", () => {
    expect(
      roles(
        <Table.Root role="grid">
          <Table.Body>
            <Table.Row>
              <Table.Cell role="gridcell">4</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>,
      ),
    ).toEqual(["table grid", "tbody rowgroup", "tr row", "td gridcell"]);
  });
});
