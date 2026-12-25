// @vitest-environment jsdom
// What the server sends: All is right on the first paint, before any box has mounted.
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { CheckboxGroup } from "../index";

afterEach(() => vi.restoreAllMocks());

const VALUES = ["a", "b", "c"];
/** aria-checked of each box in the server's markup, All first. */
const served = (value: string[], allValues?: string[]) => {
  const host = document.createElement("div");
  host.innerHTML = renderToString(
    <CheckboxGroup.Root
      aria-label="Topics"
      defaultValue={value}
      allValues={allValues}
    >
      <CheckboxGroup.All>All</CheckboxGroup.All>
      {VALUES.map((v) => (
        <CheckboxGroup.Item key={v} value={v}>
          {v}
        </CheckboxGroup.Item>
      ))}
    </CheckboxGroup.Root>,
  );
  return [...host.querySelectorAll('[role="checkbox"]')].map((el) =>
    el.getAttribute("aria-checked"),
  );
};

it("draws none, some and all from the server", () => {
  expect(served([], VALUES)).toEqual(["false", "false", "false", "false"]);
  expect(served(["b"], VALUES)).toEqual(["mixed", "false", "true", "false"]);
  expect(served(VALUES, VALUES)).toEqual(["true", "true", "true", "true"]);
});

it("warns once when All has no allValues to go by", () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  served(["a"]);
  served(["a"]);
  expect(warned.mock.calls.filter(([m]) => /allValues/.test(m))).toHaveLength(1);
});
