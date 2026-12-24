// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Button, EmptyState } from "../index";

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

it("titles itself with a real heading at the level given", () => {
  draw(<EmptyState kind="first" title="No invoices yet" />);
  expect(host.querySelector("h2")?.textContent).toBe("No invoices yet");
  draw(<EmptyState kind="first" level={3} title="No invoices yet" />);
  expect(host.querySelector("h3")?.textContent).toBe("No invoices yet");
});

it("draws a sign only when something is wrong, hidden from a screen reader", () => {
  for (const kind of ["first", "none"] as const) {
    draw(<EmptyState kind={kind} title="Nothing" />);
    expect(host.querySelector("svg")).toBe(null);
  }
  draw(<EmptyState kind="error" title="Invoices did not load" />);
  expect(host.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
});

it("draws no empty line or row for what it is not given", () => {
  draw(<EmptyState kind="none" title="No matches" />);
  expect(host.querySelector(".orr-emptystate")!.children).toHaveLength(1);
  draw(
    <EmptyState
      kind="none"
      title="No matches"
      description="Check the spelling."
      actions={<Button>Clear search</Button>}
      role="alert"
    />,
  );
  const el = host.querySelector(".orr-emptystate")!;
  expect(el.children).toHaveLength(3);
  expect(el.getAttribute("role")).toBe("alert");
});
