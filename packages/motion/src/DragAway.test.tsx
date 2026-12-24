// @vitest-environment jsdom
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
      {props.children ?? <span className="words">Words</span>}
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

it.each([
  ["false", () => false as const],
  ["a promise of false", async () => false as const],
  ["a promise that fails", () => Promise.reject(new Error("offline"))],
])("kept by the product (%s), it comes back into view", async (_, onAway) => {
  const failed = (event: PromiseRejectionEvent | Error) => event;
  process.on("unhandledRejection", failed);
  await alone({ onAway });
  await lift(await drag(200, -30, 5));
  await at.run(1500);
  expect([x(), fade()]).toEqual([0, 1]);
  process.off("unhandledRejection", failed);
});

it("answered late, it stays out of sight until the answer", async () => {
  const onAway = vi.fn();
  await alone({ onAway });
  await lift(await drag(200, -30, 5));
  await at.run(500);
  expect(onAway).toHaveBeenCalledTimes(1);
  await at.run(1000, () => expect([x(), fade()]).toEqual([-400, 0]));
});

it("answered after it is gone, it starts nothing", async () => {
  let answer: (kept: false) => void = () => {};
  const { unmount } = await alone({
    onAway: () => new Promise<false>((done) => (answer = done)),
  });
  await lift(await drag(200, -30, 5));
  await at.run(600);
  await unmount();
  await at.run(48);
  const asked = at.framesAsked();
  await at.act(async () => answer(false));
  await at.run(200);
  expect(at.framesAsked()).toBe(asked);
});

it("caught after it was thrown, it is not taken away under the finger", async () => {
  const { onAway } = await alone();
  await lift(await drag(300, -12, 5));
  await at.run(32);
  const caught = x();
  expect(caught).toBeLessThan(-60);
  await press(200);
  await at.run(700, () => expect(x()).toBe(caught));
  expect(onAway).not.toHaveBeenCalled();
  expect(fade()).toBe(1);
  await lift(200);
  await at.run(700);
  expect(x()).toBe(0);
  expect(onAway).not.toHaveBeenCalled();
  // And it can be thrown again.
  await lift(await drag(300, -30, 5));
  await at.run(700);
  expect(onAway).toHaveBeenCalledTimes(1);
});

it("by keyboard the button takes it away at once, and it returns at once", async () => {
  const { onAway } = await alone();
  onAway.mockReturnValue(false);
  const button = [...document.querySelectorAll("button")].at(-1)!;
  await at.enter(button);
  expect(onAway).toHaveBeenCalledTimes(1);
  await at.run(16);
  expect([x(), fade()]).toEqual([0, 1]);
});

it("Escape during a drag puts it back at once", async () => {
  await alone();
  await drag(200, -10, 4);
  await at.key(window, "Escape");
  await at.run(16);
  expect(x()).toBe(0);
});

it.each([
  ["mounted elsewhere", (item: ReactNode) => createPortal(item, document.body)],
  [
    "drawn above the page from here",
    (item: ReactNode) => <div popover="auto">{item}</div>,
  ],
])(
  "a press in a menu opened from inside it (%s) is not a press on it",
  async (_, open) => {
    const picked = vi.fn();
    const onAway = vi.fn();
    await at.mount(
      <move.DragAway actionLabel="Dismiss" onAway={onAway}>
        <span className="words">Words</span>
        {open(
          <button className="item" onClick={picked}>
            Item
          </button>,
        )}
      </move.DragAway>,
    );
    const item = document.querySelector<HTMLElement>(".item")!;
    await at.pointer("pointerdown", item, { x: 300 });
    await at.pointer("pointermove", window, { x: 292 });
    await at.pointer("pointermove", window, { x: 100 });
    await at.run(16);
    expect(x()).toBe(0);
    await lift(100);
    expect(onAway).not.toHaveBeenCalled();
    // A drag on the card itself must not swallow a later click in the menu either.
    await lift(await drag(200, -10, 2));
    await at.act(
      async () =>
        void item.dispatchEvent(
          new MouseEvent("click", { bubbles: true, detail: 1 }),
        ),
    );
    expect(picked).toHaveBeenCalledTimes(1);
  },
);

it("a drag that ends on a button inside does not press it, and the next real press does", async () => {
  const pressed = vi.fn();
  await alone({
    children: (
      <button className="words" onClick={pressed}>
        Open
      </button>
    ),
  });
  const button = document.querySelector<HTMLElement>(".words")!;
  const click = () =>
    at.act(
      async () =>
        void button.dispatchEvent(
          new MouseEvent("click", { bubbles: true, detail: 1 }),
        ),
    );
  await lift(await drag(200, -10, 2));
  await click();
  expect(pressed).not.toHaveBeenCalled();
  await at.run(600);
  await at.click(button);
  expect(pressed).toHaveBeenCalledTimes(1);
});

it("a second finger, or a mouse as well, does not take over", async () => {
  await alone();
  await drag(200, -10, 3);
  const held = x();
  const words = document.querySelector(".words")!;
  for (const other of [{ id: 2 }, { id: 9, primary: true }]) {
    await at.pointer("pointerdown", words, { x: 300, ...other });
    await at.pointer("pointermove", window, { x: 280, ...other });
    await at.pointer("pointermove", window, { x: 200, ...other });
    await at.run(16);
    expect(x()).toBe(held);
  }
  await lift(170);
  await at.run(600);
  expect(x()).toBe(0);
  // A second finger here while the first is somewhere else on the page starts nothing.
  await at.pointer("pointerdown", words, { x: 300, id: 2 });
  await at.pointer("pointermove", window, { x: 280, id: 2 });
  await at.pointer("pointermove", window, { x: 200, id: 2 });
  await at.run(16);
  expect(x()).toBe(0);
});

it("a press in a text field selects text, it does not drag", async () => {
  await alone({ children: <input className="words" /> });
  await drag(200, -20, 3);
  expect(x()).toBe(0);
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

it("in a list: thrown off to the left and put back later, it comes in from the left", async () => {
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
  for (const strict of [false, true]) {
    const { unmount } = await at.mount(<List />, { strict });
    await lift(await drag(300, -25, 5));
    await at.run(800);
    expect(document.querySelectorAll("li").length).toBe(1);
    await at.act(async () => set(["a", "b"]));
    expect(x()).toBe(-400);
    const seen = [x()];
    await at.run(700, () => seen.push(x()));
    expect(Math.max(...seen)).toBeLessThan(5);
    expect(x()).toBe(0);
    // It came back, so the throw is over: taken out by something else, it does not come in from the side again.
    await at.act(async () => set(["b"]));
    await at.run(800);
    await at.act(async () => set(["a", "b"]));
    expect(x()).toBe(0);
    await at.run(700);
    // Removed with the button, it went nowhere, so it does not come in from the side.
    await at.click(document.querySelector("li button")!);
    await at.run(800);
    await at.act(async () => set(["a", "b"]));
    expect(x()).toBe(0);
    await unmount();
  }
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
