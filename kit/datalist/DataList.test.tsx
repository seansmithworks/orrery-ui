import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RowList, type RowListRowProps } from "./DataList";

const opens = (props: Partial<RowListRowProps>) =>
  renderToString(<RowList.Row title="Northwind" {...props} />).includes(
    "orr-row__opens",
  );

describe("RowList chevron", () => {
  it("is on for a link and off for a button or a static row", () => {
    expect(opens({ href: "#a" })).toBe(true);
    expect(opens({ onClick: () => {} })).toBe(false);
    expect(opens({})).toBe(false);
  });
  it("is off wherever current is passed, whatever its value", () => {
    for (const current of [true, false, undefined])
      expect(opens({ href: "#a", current })).toBe(false);
  });
  it("follows opens, except on a static row", () => {
    expect(opens({ onClick: () => {}, opens: true })).toBe(true);
    expect(opens({ href: "#a", opens: false })).toBe(false);
    expect(opens({ href: "#a", current: undefined, opens: true })).toBe(true);
    expect(opens({ opens: true })).toBe(false);
  });
});
