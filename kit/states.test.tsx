// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BarChart,
  Button,
  Callout,
  Checkbox,
  Chip,
  Field,
  IconButton,
  Input,
  Menu,
  RowList,
  Table,
  Tabs,
} from "./index";

// React's act() needs this flag outside a test renderer.
(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (ui: ReactNode) => act(() => root.render(ui));
/** One attribute of every element a selector matches, in order; null where it is absent. */
const attrs = (selector: string, name: string) =>
  [...host.querySelectorAll(selector)].map((el) => el.getAttribute(name));
const texts = (selector: string) =>
  [...host.querySelectorAll(selector)].map((el) => el.textContent);

describe("negative tone", () => {
  it("marks a destructive Button on every variant and leaves the rest alone", () => {
    draw(
      <>
        <Button tone="negative">Delete</Button>
        <Button variant="primary" tone="negative">
          Delete project
        </Button>
        <Button>Keep</Button>
      </>,
    );
    expect(attrs("button", "data-tone")).toEqual([
      "negative",
      "negative",
      null,
    ]);
    expect(attrs("button", "data-variant")).toEqual([
      "secondary",
      "primary",
      "secondary",
    ]);
  });

  it("sits on a row and a cell, never on the neutral ones", () => {
    draw(
      <>
        <RowList.Root>
          <RowList.Row title="Radio check" trailing="Failed" tone="negative" />
          <RowList.Row title="Fuel line" trailing="Done" />
        </RowList.Root>
        <Table.Root>
          <Table.Body>
            <Table.Row selected>
              <Table.Cell tone="negative">Overdue</Table.Cell>
              <Table.Cell>Paid</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </>,
    );
    expect(attrs("li", "data-tone")).toEqual(["negative", null]);
    draw(
      <RowList.Root>
        <RowList.Row title="Fuel line" trailing="Skipped" tone="muted" />
      </RowList.Root>,
    );
    expect(attrs("li", "data-tone")).toEqual(["muted"]);
    draw(
      <Table.Root>
        <Table.Body>
          <Table.Row selected>
            <Table.Cell tone="negative">Overdue</Table.Cell>
            <Table.Cell>Paid</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>,
    );
    expect(attrs("td", "data-tone")).toEqual(["negative", null]);
    expect(attrs("tr", "data-selected")).toEqual([""]);
  });
});

describe("a field's error", () => {
  it("is said in words behind a hidden sign, and the hint stays in the control's description", () => {
    draw(
      <Field.Root invalid>
        <Field.Label>Work email</Field.Label>
        <Input />
        <Field.Description>We send the receipt here.</Field.Description>
        <Field.Error match>Enter a full email address.</Field.Error>
      </Field.Root>,
    );
    const input = host.querySelector("input")!;
    const said = (input.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(said).toContain("Enter a full email address.");
    expect(said).toContain("We send the receipt here.");
    expect(attrs(".orr-field__error svg", "aria-hidden")).toEqual(["true"]);
  });

  it("marks the checkbox it is about", () => {
    draw(
      <Field.Root invalid>
        <Field.Label>
          <Checkbox />I agree
        </Field.Label>
        <Field.Error match>Agree to go on.</Field.Error>
      </Field.Root>,
    );
    expect(attrs("[role=checkbox]", "aria-invalid")).toEqual(["true"]);
  });

  it("with no words shows no sign, so the hint keeps its place", () => {
    for (const none of ["", null, undefined, false, () => ""]) {
      draw(
        <Field.Root invalid>
          <Field.Label>Work email</Field.Label>
          <Input />
          <Field.Description>We send the receipt here.</Field.Description>
          <Field.Error match>{none}</Field.Error>
        </Field.Root>,
      );
      const error = host.querySelector(".orr-field__error");
      expect(error?.childNodes.length ?? 0).toBe(0);
    }
  });
});

describe("Menu.Trigger", () => {
  const arrows = (label: ReactNode, arrow?: boolean) => {
    draw(
      <Menu.Root>
        <Menu.Trigger arrow={arrow}>{label}</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item value="a">A</Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    return host.querySelectorAll(".orr-menu__arrow").length;
  };

  it("draws an arrow after words, a value among them included", () => {
    expect(arrows("Sort")).toBe(1);
    expect(arrows(["Sort: ", "name"])).toBe(1);
    expect(arrows(["Page ", 2])).toBe(1);
  });

  it("draws none after a sign or an element, and arrow settles it either way", () => {
    expect(arrows("⋯")).toBe(0);
    expect(arrows(<svg />)).toBe(0);
    expect(arrows([<svg key="i" />, "Sort"])).toBe(0);
    expect(arrows("⋯", true)).toBe(1);
    expect(arrows("Sort", false)).toBe(0);
  });
});

describe("Tabs.Tab count", () => {
  it("is said after the label, and only where it is given", () => {
    draw(
      <Tabs.Root defaultValue="all">
        <Tabs.List>
          <Tabs.Tab value="all" count={0}>
            All
          </Tabs.Tab>
          <Tabs.Tab value="due" count={12}>
            Due
          </Tabs.Tab>
          <Tabs.Tab value="done">Done</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>,
    );
    expect(texts("[role=tab]")).toEqual(["All 0", "Due 12", "Done"]);
  });
});

describe("a toggle IconButton", () => {
  it("announces on and off, and stays a plain button without pressed", () => {
    draw(
      <>
        <IconButton icon="star" aria-label="Star" pressed />
        <IconButton icon="eye" aria-label="Watch" pressed={false} />
        <IconButton icon="close" aria-label="Close" />
      </>,
    );
    expect(attrs("button", "aria-pressed")).toEqual(["true", "false", null]);
  });
});

describe("Callout", () => {
  it("draws its tone's sign as decoration", () => {
    draw(
      <Callout tone="caution" title="Your card expires soon">
        Update it.
      </Callout>,
    );
    expect(attrs(".orr-callout svg", "aria-hidden")).toEqual(["true"]);
  });
});

describe("Chip", () => {
  it("gives the words beside an icon a box of their own, and words alone none", () => {
    draw(
      <Chip>
        <svg /> Moons of {"Mars"}
      </Chip>,
    );
    const label = host.querySelector(".orr-chip__label")!;
    expect([...label.children].map((el) => el.tagName.toLowerCase())).toEqual([
      "svg",
      "span",
    ]);
    expect(label.lastElementChild!.className).toBe("orr-chip__word");
    expect(label.textContent!.trim()).toBe("Moons of Mars");
    draw(
      <Chip>
        <b>New</b> <i>moon</i>
      </Chip>,
    );
    expect(host.querySelector(".orr-chip__label")!.textContent).toBe("New moon");
    draw(<Chip>Mars</Chip>);
    expect(host.querySelector(".orr-chip__label")!.innerHTML).toBe("Mars");
  });
});

describe("BarChart names", () => {
  const chart = (n: number) =>
    draw(
      <BarChart
        data={Array.from({ length: n }, (_, i) => i + 1)}
        x={(d) => `D${d}`}
        y={(d) => d}
        highlight={n - 1}
        summary="Up every day"
        xLabels={["first", "last"]}
        yLabels={["0", String(n)]}
      />,
    );

  it("name every bar up to twelve, and write the highlighted value first", () => {
    chart(12);
    expect(texts(".orr-chart__bar-name")).toHaveLength(12);
    // The names the width leaves out are still said.
    expect(texts(".orr-chart__table > li").slice(0, 2)).toEqual([
      "D1: 1",
      "D2: 2",
    ]);
    expect(texts(".orr-chart__x")).toEqual([]);
    expect(texts(".orr-chart__bar-value")).toHaveLength(12);
    expect(texts(".orr-chart__bar-value")[0]).toBe("12");
    // Said once: the bars say the range.
    expect(texts(".orr-chart__y > span")).toEqual([]);
  });

  it("fall back to the two ends past twelve", () => {
    chart(13);
    expect(texts(".orr-chart__bar-name")).toEqual([]);
    expect(texts(".orr-chart__x > span")).toEqual(["first", "last"]);
  });
});
