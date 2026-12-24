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

// Waiting for an answer: each way to take it away, against each answer, in a list and on its own.
type Answer = "never" | "true" | "false" | "rejects" | "nothing";
const ANSWERS: Answer[] = ["never", "true", "false", "rejects", "nothing"];
const REMOVE = "Remove";

/** Calls to onAway wait until the test answers them, so what is on screen meanwhile can be looked at. */
function product(answer: Answer) {
  const calls: { yes(): void; no(): void; fail(): void }[] = [];
  const onAway = vi.fn(() => {
    if (answer === "nothing") return undefined;
    return new Promise<never>((resolve, reject) =>
      calls.push({
        yes: () => resolve(true as never),
        no: () => resolve(false as never),
        fail: () => reject(new Error("offline")),
      }),
    );
  });
  const settle = (nth = 0) =>
    at.act(async () => {
      if (answer === "true") calls[nth].yes();
      if (answer === "false") calls[nth].no();
      if (answer === "rejects") calls[nth].fail();
    });
  return { onAway: onAway as unknown as () => void, spy: onAway, settle };
}
const card = (key: string) => document.getElementById(`card-${key}`)!;
const removeOf = (key: string) =>
  card(key)
    .closest(".orr-drag-away")!
    .querySelector<HTMLElement>(".orr-drag-away__body > button")!;
const bodyOf = (key: string) =>
  card(key).closest<HTMLElement>(".orr-drag-away__body")!;
const shown = (key: string) =>
  [bodyOf(key).style.opacity, bodyOf(key).getBoundingClientRect().left].join();
const away = {
  press: (key: string) => at.click(removeOf(key)),
  key: (key: string) => at.enter(removeOf(key)),
  drag: async (key: string) => {
    await at.pointer("pointerdown", card(key), { x: 300 });
    for (let now = 270; now >= 150; now -= 30) {
      await at.pointer("pointermove", window, { x: now });
      await at.run(16);
    }
    await at.pointer("pointerup", window, { x: 150 });
  },
};
const HOW = Object.keys(away) as (keyof typeof away)[];
let setKeys: (keys: string[]) => void;
function Cards({
  list,
  from = ["a", "b", "c"],
  onAway,
}: {
  list: boolean;
  from?: string[];
  onAway: (key: string) => void;
}) {
  const [keys, set] = useState(from);
  setKeys = set;
  const one = (key: string) => (
    <move.DragAway key={key} actionLabel={REMOVE} onAway={() => onAway(key)}>
      <span id={`card-${key}`}>{key}</span>
    </move.DragAway>
  );
  if (!list) return keys.map(one);
  return (
    <move.MoveList items={keys} getKey={(k) => k} label="Rows">
      {one}
    </move.MoveList>
  );
}
const ignoreRejections = () => {
  const failed = () => {};
  process.on("unhandledRejection", failed);
  return () => process.off("unhandledRejection", failed);
};

for (const list of [true, false])
  for (const how of HOW)
    it.each(ANSWERS)(
      `waiting, ${list ? "in a list" : "alone"}, by ${how}: asked once, out of sight and reach until the answer (%s)`,
      async (answer) => {
        const done = ignoreRejections();
        const { onAway, spy, settle } = product(answer);
        await at.mount(<Cards list={list} onAway={onAway} />);
        removeOf("b").focus();
        await away[how]("b");
        await at.run(600);
        // Every other way to ask, while the first is not answered. jsdom ignores inert, so these do arrive.
        for (const again of HOW) await away[again]("b");
        await at.run(300);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(bodyOf("b").style.opacity).toBe("0");
        expect(card("b").closest("[inert]")).not.toBeNull();
        expect(document.activeElement).toBe(removeOf("c"));

        await settle();
        await at.run(800);
        const kept = answer === "false" || answer === "rejects";
        expect(card("b").closest("[inert]") === null).toBe(kept);
        expect(bodyOf("b").style.opacity).toBe(kept ? "1" : "0");
        if (kept) {
          expect(shown("b")).toBe("1,0");
          expect(document.activeElement).toBe(removeOf("b"));
          // And it can be asked for again.
          await away[how]("b");
          await at.run(600);
          expect(spy).toHaveBeenCalledTimes(2);
        } else {
          await at.act(async () => setKeys(["a", "c"]));
          await at.run(800);
          expect(document.getElementById("card-b")).toBeNull();
          expect(document.activeElement).toBe(removeOf("c"));
        }
        done();
      },
    );

for (const how of HOW)
  it.each(ANSWERS)(
    `undone while waiting, then taken away again by ${how}: a late answer to the first call changes nothing (%s)`,
    async (answer) => {
      const done = ignoreRejections();
      // Undone while the row is still on its way out, and once it has gone.
      for (const wait of [32, 800]) {
        const first = product(answer);
        const second = product("never");
        let asked = 0;
        const { unmount } = await at.mount(
          <Cards
            list
            onAway={() => {
              if (asked++) return second.onAway();
              setKeys(["a", "c"]);
              return first.onAway();
            }}
          />,
        );
        await away[how]("b");
        await at.run(wait);
        await at.act(async () => setKeys(["a", "b", "c"]));
        await at.run(800);
        expect(shown("b")).toBe("1,0");
        expect(card("b").closest("[inert]")).toBeNull();
        await away[how]("b");
        await at.run(600);
        expect(second.spy).toHaveBeenCalledTimes(1);
        await first.settle();
        await at.run(800);
        expect(bodyOf("b").style.opacity).toBe("0");
        expect(card("b").closest("[inert]")).not.toBeNull();
        await unmount();
      }
      done();
    },
  );

it("a no that comes while the row is on its way out does not turn it around; putting it back does", async () => {
  const { onAway, settle } = product("false");
  await at.mount(
    <Cards
      list
      onAway={() => {
        setKeys(["a", "c"]);
        return onAway();
      }}
    />,
  );
  await away.drag("b");
  await at.run(32);
  const left = () => bodyOf("b").getBoundingClientRect().left;
  let last = left();
  await settle();
  for (let i = 0; i < 3; i++) {
    await at.run(16);
    expect(left()).toBeLessThan(last);
    last = left();
  }
  await at.act(async () => setKeys(["a", "b", "c"]));
  await at.run(800);
  expect(shown("b")).toBe("1,0");
  expect(card("b").closest("[inert]")).toBeNull();
});

it("focus skips a row that is waiting too, and falls back to the list, or to the control before", async () => {
  const { onAway } = product("never");
  const { unmount } = await at.mount(<Cards list onAway={onAway} />);
  await away.key("b");
  removeOf("a").focus();
  await away.key("a");
  expect(document.activeElement).toBe(removeOf("c"));
  await away.key("c");
  expect(document.activeElement!.tagName).toBe("UL");
  await unmount();
  await at.mount(<Cards list={false} onAway={onAway} />);
  removeOf("c").focus();
  await away.key("c");
  expect(document.activeElement).toBe(removeOf("b"));
});

it("it comes back without taking focus from where the person has put it since", async () => {
  const { onAway, settle } = product("false");
  await at.mount(<Cards list onAway={onAway} />);
  removeOf("b").focus();
  await away.press("b");
  removeOf("a").focus();
  await settle();
  await at.run(300);
  expect(document.activeElement).toBe(removeOf("a"));
});

it("its button pressed while a finger has it: it goes once, and stops following", async () => {
  const { onAway, spy } = product("never");
  await at.mount(<Cards list onAway={onAway} />);
  await at.pointer("pointerdown", card("b"), { x: 300 });
  await at.pointer("pointermove", window, { x: 280 });
  await at.pointer("pointermove", window, { x: 260 });
  await away.key("b");
  await at.pointer("pointermove", window, { x: 100 });
  await at.run(16);
  expect(bodyOf("b").getBoundingClientRect().left).toBeGreaterThan(-60);
  await at.pointer("pointerup", window, { x: 100 });
  await at.run(300);
  expect(spy).toHaveBeenCalledTimes(1);
});

for (const how of HOW)
  it.each(ANSWERS)(
    `taken off the page while waiting, by ${how}: the answer starts nothing (%s)`,
    async (answer) => {
      const done = ignoreRejections();
      for (const list of [true, false]) {
        const { onAway, settle } = product(answer);
        const { unmount } = await at.mount(
          <Cards list={list} onAway={onAway} />,
        );
        await away[how]("b");
        await at.run(600);
        await unmount();
        await at.run(48);
        const asked = at.framesAsked();
        await settle();
        await at.run(200);
        expect(at.framesAsked()).toBe(asked);
      }
      done();
    },
  );
