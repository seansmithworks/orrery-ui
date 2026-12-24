// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it } from "vitest";
import { stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
afterEach(() => at.clear());

const still = () => "orrStill" in document.documentElement.dataset;

it("marks the page after a key or a press with no pointer behind it, until a pointer is used", async () => {
  await at.mount(<move.Count value={1} />);
  expect(still()).toBe(false);
  await at.key(window, "Enter");
  expect(still()).toBe(true);
  await at.pointer("pointerdown", window, {});
  expect(still()).toBe(false);
  // A screen reader presses a button with a click alone.
  const button = document.body.appendChild(document.createElement("button"));
  await at.act(async () => button.click());
  expect(still()).toBe(true);
  await at.click(button);
  expect(still()).toBe(false);
  button.remove();
});

it("stops listening when the last piece leaves, and cleans up after itself", async () => {
  const one = await at.mount(<move.Count value={1} />);
  const two = await at.mount(<move.Count value={2} />, { strict: true });
  await one.unmount();
  await at.key(window, "Enter");
  expect(still()).toBe(true);
  await two.unmount();
  expect(still()).toBe(false);
  await at.key(window, "Enter");
  expect(still()).toBe(false);
});
