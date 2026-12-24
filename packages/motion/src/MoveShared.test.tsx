// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { biggestStep, ROW, stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
beforeEach(() => at.setReduced(false));
afterEach(() => at.clear());

// Two places three rows apart. jsdom stacks li elements; the ship sits in the first or the last.
function Harbor({ berth }: { berth: "top" | "bottom" }) {
  const ship = (home: boolean) => (
    <move.MoveShared id="ship" home={home}>
      Tern
    </move.MoveShared>
  );
  return (
    <move.MoveRoot>
      <ul>
        <li>{berth === "top" && ship(false)}</li>
        <li />
        <li />
        <li>{berth === "bottom" && ship(true)}</li>
      </ul>
    </move.MoveRoot>
  );
}
const ship = () => document.querySelector<HTMLElement>(".orr-move-shared")!;
const top = () => ship().getBoundingClientRect().top;

it.each([false, true])(
  "starts exactly where the other copy was drawn and lands in its own place (strict: %s)",
  async (strict) => {
    const v = await at.mount(<Harbor berth="bottom" />, { strict });
    await at.run(100, () => expect(top()).toBe(ROW * 3));
    await v.render(<Harbor berth="top" />);
    const seen = [ROW * 3];
    await at.run(800, () => seen.push(top()));
    expect(biggestStep(seen)).toBeLessThan(ROW);
    expect(seen[1]).toBeGreaterThan(ROW * 2);
    expect(seen.at(-1)).toBe(0);
    expect(ship().style.zIndex).toBe("");
  },
);

it("sent back mid-way, it turns around from where it is, without stopping first", async () => {
  const v = await at.mount(<Harbor berth="bottom" />);
  await v.render(<Harbor berth="top" />);
  const seen = [ROW * 3];
  await at.run(80, () => seen.push(top()));
  const last = top();
  const step = last - seen.at(-2)!;
  expect(last).toBeGreaterThan(10);
  await v.render(<Harbor berth="bottom" />);
  await at.run(16, () => seen.push(top()));
  // Still on its way up in the first frame after, because it was moving. From rest it would already be going down.
  expect(top()).toBeLessThan(last);
  expect(top() - last).toBeGreaterThan(step * 1.1);
  await at.run(800, () => seen.push(top()));
  expect(biggestStep(seen)).toBeLessThan(ROW);
  expect(top()).toBe(ROW * 3);
});

it("sent with the keyboard, it is in its new place at once", async () => {
  const v = await at.mount(<Harbor berth="bottom" />);
  await at.key(window, "Enter");
  await v.render(<Harbor berth="top" />);
  expect(top()).toBe(0);
  expect(ship().style.opacity).toBe("1");
  await at.run(100, () => expect(top()).toBe(0));
});

it("reduced motion: it fades in at the new place and never moves", async () => {
  await at.setReduced(true);
  const v = await at.mount(<Harbor berth="bottom" />);
  expect(ship().style.opacity).toBe("1");
  await v.render(<Harbor berth="top" />);
  await at.run(16);
  expect(Number(ship().style.opacity)).toBeLessThan(0.2);
  await at.run(240, () => expect(top()).toBe(0));
  expect(ship().style.opacity).toBe("1");
});
