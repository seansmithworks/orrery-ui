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

describe("RowList actions", () => {
  const html = (props: Partial<RowListRowProps>) =>
    renderToString(<RowList.Row title="Priya Raman" {...props} />);
  const cells = (actions: RowListRowProps["actions"]) =>
    html({ actions }).match(
      /<span class="orr-row__actions">(.*)<\/span><\/li>/,
    )?.[1];

  it("sit beside a row's link or button, never in it", () => {
    for (const props of [{ href: "#a" }, { onClick: () => {} }]) {
      const row = html({ ...props, actions: <i>Remove</i> });
      expect(row).toMatch(/<\/(a|button)><span class="orr-row__actions">/);
      expect(row).not.toContain("orr-row__opens");
    }
  });
  it("take one column each, and null keeps a column's place", () => {
    expect(
      cells(
        <>
          {null}
          <i>Remove</i>
        </>,
      ),
    ).toBe('<span class="orr-row__none"></span><i>Remove</i>');
  });
  it("are the same cells from a component as from a fragment", () => {
    const controls = (
      <>
        <i>Member</i>
        <i>Remove</i>
      </>
    );
    const Controls = () => controls;
    expect(cells(<Controls />)).toBe(cells(controls));
    expect(cells(controls)).toBe("<i>Member</i><i>Remove</i>");
  });
  it("mark a word that stands in place of a control", () => {
    expect(cells("Owner")).toBe('<span class="orr-row__word">Owner</span>');
  });
  it("let an address break after its @ and before a dot, only in a row with actions", () => {
    const secondary = "sam.ortiz@northwind.example";
    expect(html({ secondary, actions: <i /> })).toContain(
      "sam<wbr/>.ortiz@<wbr/>northwind<wbr/>.example",
    );
    expect(html({ secondary })).toContain(secondary);
  });
  it("are left out when there are none", () => {
    for (const actions of [undefined, null, false])
      expect(html({ actions })).not.toContain("orr-row__actions");
  });
});
