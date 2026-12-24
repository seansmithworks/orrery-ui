// @vitest-environment jsdom
// The server's half of the clear button: UI SDK learns what an input holds only once it is in the page.
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { SearchField, type SearchFieldProps } from "../index";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const field = (props: Partial<SearchFieldProps>) => (
  <SearchField label="Search" {...props} />
);
const serve = (props: Partial<SearchFieldProps>) => {
  const host = document.createElement("div");
  host.innerHTML = renderToString(field(props));
  document.body.append(host);
  return host;
};
const clears = (host: HTMLElement) =>
  host.querySelectorAll('button[aria-label="Clear search"]').length;

it("serves the clear button with the text it clears, and only then", () => {
  expect(clears(serve({ defaultValue: "luna" }))).toBe(1);
  expect(clears(serve({ value: "luna", onValueChange: () => {} }))).toBe(1);
  expect(clears(serve({}))).toBe(0);
  expect(clears(serve({ value: "", onValueChange: () => {} }))).toBe(0);
  expect(clears(serve({ defaultValue: "luna", disabled: true }))).toBe(0);
  expect(clears(serve({ defaultValue: "luna", readOnly: true }))).toBe(0);
});

it("takes the served button over without a warning, and it clears", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const host = serve({ defaultValue: "luna" });
  const redrawn: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(host, field({ defaultValue: "luna" }), {
      onRecoverableError: (error) => redrawn.push(error),
    });
  });
  expect(redrawn).toEqual([]);
  expect(said.mock.calls).toEqual([]);
  expect(clears(host)).toBe(1);
  await act(async () => host.querySelector("button")!.click());
  expect(host.querySelector("input")!.value).toBe("");
  expect(clears(host)).toBe(0);
});
