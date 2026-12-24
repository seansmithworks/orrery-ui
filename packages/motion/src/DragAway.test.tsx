// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { biggestStep, stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
beforeEach(() => at.setReduced(false));
afterEach(() => at.clear());

const body = () => document.querySelector<HTMLElement>(".orr-drag-away__body")!;
const x = () => body().getBoundingClientRect().left;
const fade = () => Number(body().style.opacity);
const press = (px: number) =>
  at.pointer("pointerdown", document.querySelector(".words")!, { x: px });
/** Drags from `from` in steps of `by` a frame, and leaves the finger down. */
const drag = async (from: number, by: number, frames: number) => {
  await press(from);
  let now = from;
  for (let i = 0; i < frames; i++) {
    now += by;
    await at.pointer("pointermove", window, { x: now });
    await at.run(16);
  }
  return now;
};
const lift = (px: number) => at.pointer("pointerup", window, { x: px });

const alone = async (
  props: Partial<import("./DragAway.tsx").DragAwayProps> = {},
) => {
  const onAway = vi.fn();
  const view = await at.mount(
    <move.DragAway actionLabel="Dismiss" onAway={onAway} {...props}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  return { ...view, onAway };
};

it("follows the finger, and a slow short drag springs back", async () => {
  const { onAway } = await alone();
  const end = await drag(200, -10, 6);
  expect(x()).toBe(-50);
  await at.run(96);
  await lift(end);
  await at.run(600);
  expect(x()).toBe(0);
  expect(onAway).not.toHaveBeenCalled();
});

it("let go at speed, it carries on that way at that speed and tells once it is out of sight", async () => {
  const { onAway } = await alone();
  const end = await drag(200, -12, 5);
  const last = x();
  await lift(end);
  expect(onAway).not.toHaveBeenCalled();
  await at.run(16);
  expect(x() - last).toBeLessThan(-12);
  const fades: number[] = [];
  await at.run(100, () => fades.push(fade()));
  expect(biggestStep(fades)).toBeLessThan(0.35);
  await at.run(600);
  expect(onAway).toHaveBeenCalledTimes(1);
});

it("the button does the same job, by fading where it is", async () => {
  const { onAway } = await alone();
  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === "Dismiss",
  )!;
  await at.click(button);
  await at.run(600, () => expect(x()).toBe(0));
  expect(onAway).toHaveBeenCalledTimes(1);
});

it("with one way out, the other way resists and always comes back", async () => {
  const { onAway } = await alone({ only: "start" });
  const end = await drag(0, 30, 10);
  expect(x()).toBeGreaterThan(40);
  expect(x()).toBeLessThan(140);
  await lift(end);
  await at.run(600);
  expect(x()).toBe(0);
  expect(onAway).not.toHaveBeenCalled();
});

it("a flick back toward home does not throw it away", async () => {
  const { onAway } = await alone();
  await drag(400, -30, 6);
  let now = 220;
  for (let i = 0; i < 3; i++) {
    now += 15;
    await at.pointer("pointermove", window, { x: now });
    await at.run(16);
  }
  await lift(now);
  await at.run(600);
  expect(x()).toBe(0);
  expect(onAway).not.toHaveBeenCalled();
});

it("caught on its way back, it stops under the finger", async () => {
  await alone();
  const end = await drag(200, -10, 8);
  await at.run(96);
  await lift(end);
  await at.run(64);
  const caught = x();
  expect(caught).toBeLessThan(-5);
  await press(300);
  await at.run(48);
  expect(x()).toBe(caught);
  await at.pointer("pointermove", window, { x: 290 });
  await at.run(16);
  expect(x()).toBeCloseTo(caught - 10, 5);
  await lift(290);
});

it("a vertical move is left to the page", async () => {
  await alone();
  await press(100);
  await at.pointer("pointermove", window, { x: 101, y: 30 });
  await at.pointer("pointermove", window, { x: 10, y: 30 });
  expect(x()).toBe(0);
});

it("kept by the product, it comes back into view", async () => {
  await alone({ onAway: () => {} });
  await lift(await drag(200, -30, 5));
  await at.run(1500);
  expect([x(), fade()]).toEqual([0, 1]);
});

it("reduced motion: it dims instead of moving, and fades out", async () => {
  await at.setReduced(true);
  const { onAway } = await alone();
  const end = await drag(200, -20, 6);
  expect(x()).toBe(0);
  expect(fade()).toBeCloseTo(0.5, 5);
  await lift(end);
  await at.run(100);
  expect(fade()).toBeGreaterThan(0.05);
  await at.run(200, () => expect(x()).toBe(0));
  expect(onAway).toHaveBeenCalledTimes(1);
});

it("in a list: told at once, and put back mid-flight it returns from where it was at the speed it had", async () => {
  let set: (keys: string[]) => void;
  function List() {
    const [keys, setKeys] = useState(["a", "b"]);
    set = setKeys;
    return (
      <move.MoveList items={keys} getKey={(k) => k} label="Rows">
        {(key) => (
          <move.DragAway
            actionLabel="Remove"
            onAway={() => setKeys((now) => now.filter((k) => k !== key))}
          >
            <span className="words">{key}</span>
          </move.DragAway>
        )}
      </move.MoveList>
    );
  }
  await at.mount(<List />);
  const end = await drag(300, -25, 4);
  await lift(end);
  expect(document.querySelectorAll("li[inert]").length).toBe(1);
  const seen: number[] = [x()];
  await at.run(48, () => seen.push(x()));
  const last = x();
  const step = seen.at(-1)! - seen.at(-2)!;
  expect(step).toBeLessThan(0);
  await at.act(async () => set(["a", "b"]));
  expect(x()).toBe(last);
  const back: number[] = [last];
  await at.run(800, () => back.push(x()));
  expect(biggestStep(back)).toBeLessThan(Math.abs(last) * 0.4);
  expect(x()).toBe(0);
  expect(document.querySelectorAll("li").length).toBe(2);
});

it("removed mid-drag, it says nothing and leaves nothing running", async () => {
  const { onAway, unmount } = await alone();
  const end = await drag(200, -30, 5);
  await unmount();
  await lift(end);
  await at.run(48);
  const asked = at.framesAsked();
  await at.run(400);
  expect(at.framesAsked()).toBe(asked);
  expect(onAway).not.toHaveBeenCalled();
});
