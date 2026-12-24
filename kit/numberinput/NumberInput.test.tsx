// @vitest-environment jsdom
import { act, createRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Field } from "../field/Field";
import { NumberInput } from "./NumberInput";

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
const input = () =>
  host.querySelector<HTMLInputElement>(".orr-number__control")!;

it("takes its name, description, id and ref on the input, not on the box around it", () => {
  const ref = createRef<HTMLInputElement>();
  draw(
    <>
      <label htmlFor="copies">Copies</label>
      <p id="hint">Up to nine.</p>
      <NumberInput
        id="copies"
        ref={ref}
        aria-describedby="hint"
        inputMode="numeric"
        data-testid="box"
        defaultValue={2}
      />
    </>,
  );
  expect(input().labels?.[0].textContent).toBe("Copies");
  expect(input().getAttribute("aria-describedby")).toContain("hint");
  expect(input().inputMode).toBe("numeric");
  expect(ref.current).toBe(input());
  const box = host.querySelector(".orr-number")!;
  expect(box.id).not.toBe("copies");
  expect(box.hasAttribute("aria-describedby")).toBe(false);
  expect(box.getAttribute("data-testid")).toBe("box");
});

it("focuses the input when it opens with autoFocus", () => {
  draw(<NumberInput aria-label="Copies" autoFocus defaultValue={1} />);
  expect(document.activeElement).toBe(input());
});

it("keeps what the Field gives it when a prop is passed but undefined", () => {
  draw(
    <Field.Root invalid>
      <Field.Label>Seats</Field.Label>
      <NumberInput
        id={undefined}
        aria-describedby={undefined}
        defaultValue={44}
      />
      <Field.Error match>14 too many</Field.Error>
    </Field.Root>,
  );
  expect(input().labels?.[0].textContent).toBe("Seats");
  const said = (input().getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent);
  expect(said).toContain("14 too many");
});

it("steps from its buttons and stops at its ends", () => {
  draw(<NumberInput aria-label="Nights" min={1} max={2} defaultValue={1} />);
  const [less, more] = host.querySelectorAll("button");
  expect(less.disabled || less.hasAttribute("data-disabled")).toBe(true);
  expect(more.getAttribute("aria-label")).toBe("One more, Nights");
});

it("names its buttons after the field, wherever the name comes from, and a caller's own label wins", () => {
  const labels = () =>
    [...host.querySelectorAll("button")].map((b) =>
      b.getAttribute("aria-label"),
    );
  draw(
    <Field.Root>
      <Field.Label>Guests</Field.Label>
      <NumberInput defaultValue={2} />
    </Field.Root>,
  );
  expect(labels()).toEqual(["One less, Guests", "One more, Guests"]);
  draw(
    <>
      <h3 id="beds">Beds</h3>
      <NumberInput aria-labelledby="beds" defaultValue={2} />
    </>,
  );
  expect(labels()).toEqual(["One less, Beds", "One more, Beds"]);
  draw(
    <NumberInput
      aria-label="Trays"
      decreaseLabel="Take a tray away"
      defaultValue={2}
    />,
  );
  expect(labels()).toEqual(["Take a tray away", "One more, Trays"]);
});

it("follows a label outside it when its words change without a render of its own", async () => {
  draw(
    <>
      <h3 id="beds">Beds</h3>
      <NumberInput aria-labelledby="beds" defaultValue={2} />
      <label htmlFor="cots">Cots</label>
      <NumberInput id="cots" defaultValue={1} />
    </>,
  );
  await act(async () => {
    host.querySelector("h3")!.firstChild!.nodeValue = "Rooms";
    host.querySelector("label")!.textContent = "Cribs";
  });
  expect(
    [...host.querySelectorAll("button")].map((b) =>
      b.getAttribute("aria-label"),
    ),
  ).toEqual([
    "One less, Rooms",
    "One more, Rooms",
    "One less, Cribs",
    "One more, Cribs",
  ]);
});
