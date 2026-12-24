// @vitest-environment jsdom
// Ways to break a list or a throw: what the person or the app does in the middle of something else.
import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { ROW, stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
beforeEach(() => at.setReduced(false));
afterEach(() => at.clear());

const reorder = (keys: string[], key: string, to: number) => {
  const rest = keys.filter((k) => k !== key);
  return [...rest.slice(0, to), key, ...rest.slice(to)];
};

let set: (keys: string[]) => void;
let setHandles: (on: boolean) => void;
type Options = {
  onMove?: (key: string, to: number) => void;
  row?: (key: string) => ReactNode;
  strict?: boolean;
};
function List({ start, onMove, row }: { start: string[] } & Options) {
  const [keys, setKeys] = useState(start);
  const [handles, show] = useState(true);
  set = setKeys;
  setHandles = show;
  return (
    <move.MoveList
      items={keys}
      getKey={(k) => k}
      getName={(k) => `Row ${k}`}
      label="Rows"
      onMove={onMove ?? ((key, to) => setKeys((now) => reorder(now, key, to)))}
    >
      {(key) => (
        <div className="row" id={key}>
          {handles && <move.MoveHandle />}
          {row?.(key)}
          <button>Remove</button>
        </div>
      )}
    </move.MoveList>
  );
}
const show = async (start: string[], { strict, ...options }: Options = {}) => {
  const view = await at.mount(<List start={start} {...options} />, { strict });
  const li = (key: string) => document.getElementById(key)!.closest("li")!;
  return {
    ...view,
    li,
    top: (key: string) =>
      li(key).firstElementChild!.getBoundingClientRect().top,
    present: () =>
      [...document.querySelectorAll("li:not([inert]) .row")].map((p) => p.id),
    to: (keys: string[]) => at.act(async () => set(keys)),
    said: () => document.querySelector("[role=status]")!.textContent,
    handle: (key: string) =>
      li(key).querySelector<HTMLElement>(".orr-move-handle")!,
  };
};
/** Any event the stage's own pointer() cannot make. On the stage's clock too, so its speed is the test's to set. */
const send = (type: string, target: EventTarget, init: PointerEventInit) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
    pointerId: 1,
    ...init,
  });
  Object.defineProperty(event, "timeStamp", { value: at.clock.now() });
  return at.act(async () => void target.dispatchEvent(event));
};
/** The click a browser makes of a press that ends where it began. */
const tap = async (target: EventTarget) => {
  await at.pointer("pointerdown", target, {});
  await at.pointer("pointerup", target, {});
  await send("click", target, { detail: 1 });
};
const pick = async (handle: HTMLElement, from: number, ...ys: number[]) => {
  await at.pointer("pointerdown", handle, { y: from });
  for (const y of ys) await at.pointer("pointermove", window, { y });
  await at.run(16);
};

it("after a drag, Enter on the handle still opens its menu", async () => {
  const v = await show(["a", "b", "c"]);
  const handle = v.handle("a");
  await pick(handle, 10, 20, 70);
  await at.pointer("pointerup", window, { y: 70 });
  await at.run(700);
  handle.focus();
  await at.enter(handle);
  expect(handle.getAttribute("aria-expanded")).toBe("true");
});

it("after a swipe that sprang back, a tap on the handle in the same row opens its menu", async () => {
  const v = await show(["a", "b"], {
    row: (key) => (
      <move.DragAway actionLabel="Remove" onAway={() => {}}>
        <span className="words">{key}</span>
        <move.MoveHandle />
      </move.DragAway>
    ),
  });
  // The row's own handle, outside the DragAway.
  await at.act(async () => setHandles(false));
  await at.pointer("pointerdown", v.li("a").querySelector(".words")!, { x: 0 });
  await at.pointer("pointermove", window, { x: 12 });
  await at.run(300);
  await at.pointer("pointerup", window, { x: 12 });
  await at.run(700);
  await tap(v.handle("a"));
  expect(v.handle("a").getAttribute("aria-expanded")).toBe("true");
});

it.each(["pointer", "keyboard"])(
  "removed under the finger and put back at once with the %s, the row is not left lifted",
  async (by) => {
    const v = await show(["a", "b", "c"]);
    await pick(v.handle("a"), 10, 20, 30);
    expect(v.li("a").dataset.lifted).toBe("");
    await v.to(["b", "c"]);
    await at.run(32);
    if (by === "keyboard") await at.key(document.body, "z");
    await v.to(["a", "b", "c"]);
    await at.pointer("pointerup", window, { y: 30 });
    await at.run(900);
    expect(v.top("a")).toBe(0);
    expect(v.li("a").dataset.lifted).toBeUndefined();
  },
);

it("the handles are taken away mid-drag: the row goes back to its place", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20, 30);
  expect(v.top("a")).not.toBe(0);
  await at.act(async () => setHandles(false));
  await at.run(900);
  expect(v.top("a")).toBe(0);
  expect(v.li("a").dataset.lifted).toBeUndefined();
});

it("Reduce Motion turned off mid-drag: the row still comes to rest in its place", async () => {
  await at.setReduced(true);
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20);
  await at.setReduced(false);
  await at.pointer("pointermove", window, { y: 80 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  await at.pointer("pointerup", window, { y: 80 });
  await at.run(900);
  expect(v.top("a")).toBe(ROW);
});

it("Reduce Motion turned on while a thrown thing is coming back, then caught: it is not left off to the side", async () => {
  await at.mount(
    <move.DragAway actionLabel="Dismiss" onAway={() => {}}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  const words = document.querySelector(".words")!;
  const x = () =>
    document.querySelector(".orr-drag-away__body")!.getBoundingClientRect()
      .left;
  await at.pointer("pointerdown", words, { x: 0 });
  await at.pointer("pointermove", window, { x: 10 });
  await at.pointer("pointermove", window, { x: 30 });
  await at.run(300);
  await at.pointer("pointerup", window, { x: 30 });
  await at.run(48);
  expect(x()).toBeGreaterThan(1);
  await at.setReduced(true);
  await at.pointer("pointerdown", words, { x: 30 });
  await at.run(16);
  await at.pointer("pointerup", window, { x: 30 });
  await at.run(900);
  expect(x()).toBeCloseTo(0);
});

it("focus on something Tab does not stop at moves on too when its row goes", async () => {
  const v = await show(["a", "b"], {
    row: (key) => (
      <p tabIndex={-1} className="note">
        {key}
      </p>
    ),
  });
  v.li("a").querySelector<HTMLElement>(".note")!.focus();
  await v.to(["b"]);
  expect(v.li("b").contains(document.activeElement)).toBe(true);
});

it.each(["handle", "swipe"])(
  "the press ended where the page could not see it (%s): nothing follows a pointer with no button down",
  async (what) => {
    const v = await show(["a", "b", "c"], {
      row: (key) => (
        <move.DragAway actionLabel="Remove" onAway={() => {}}>
          <span className="words">{key}</span>
        </move.DragAway>
      ),
    });
    const target =
      what === "handle" ? v.handle("a") : v.li("a").querySelector(".words")!;
    await send("pointerdown", target, { buttons: 1, ctrlKey: true });
    for (const px of [10, 45, 80])
      await send("pointermove", window, {
        buttons: 0,
        ...(what === "handle" ? { clientY: px } : { clientX: px }),
      });
    await at.run(16);
    expect(v.present()).toEqual(["a", "b", "c"]);
    expect(v.li("a").dataset.lifted).toBeUndefined();
    expect(
      v.li("a").querySelector(".orr-drag-away__body")!.getBoundingClientRect()
        .left,
    ).toBe(0);
  },
);

it("a row removed while its menu is open: the menu closes and focus goes to the next row", async () => {
  const v = await show(["a", "b"]);
  const handle = v.handle("a");
  handle.focus();
  await at.enter(handle);
  await at.run(300);
  expect(document.querySelector("[role=menu]")).not.toBeNull();
  await v.to(["b"]);
  await at.run(900);
  expect(document.querySelector("[role=menu]")).toBeNull();
  expect(v.li("b").contains(document.activeElement)).toBe(true);
});

// Below: tried, and it held.

it("strict mode, two lists: a drag in one leaves the other alone and nothing running", async () => {
  const v = await show(["a", "b"], { strict: true });
  const w = await at.mount(<List start={["x", "y"]} />);
  await pick(v.handle("a"), 10, 20, 70);
  await at.pointer("pointerup", window, { y: 70 });
  await at.run(900);
  expect(v.present()).toEqual(["b", "a", "x", "y"]);
  expect(
    [...document.querySelectorAll("[role=status]")].map((s) => s.textContent),
  ).toEqual(["Row a moved to 2 of 2.", ""]);
  await w.unmount();
});

it("the list is emptied mid-drag, and the finger goes on: nothing is asked for or thrown", async () => {
  const onMove = vi.fn();
  const v = await show(["a", "b"], { onMove });
  await pick(v.handle("a"), 10, 20);
  await v.to([]);
  await at.pointer("pointermove", window, { y: 200 });
  await at.pointer("pointerup", window, { y: 200 });
  await at.run(900);
  expect(onMove).not.toHaveBeenCalled();
  expect(document.querySelectorAll("li")).toHaveLength(0);
});

it("the focused row and the next one go together: focus goes to the one after", async () => {
  const v = await show(["a", "b", "c"]);
  v.li("a").querySelector<HTMLElement>("button:last-child")!.focus();
  await v.to(["c"]);
  expect(v.li("c").contains(document.activeElement)).toBe(true);
});

it("the app says no and yes at the same time: two rows thrown, one comes back and one goes", async () => {
  const answers = new Map<string, (keep: false | void) => void>();
  const v = await show(["a", "b", "c"], {
    row: (key) => (
      <move.DragAway
        actionLabel="Away"
        onAway={() =>
          new Promise<false | void>((done) => void answers.set(key, done))
        }
      >
        <span className="words">{key}</span>
      </move.DragAway>
    ),
  });
  const away = (key: string) =>
    v.li(key).querySelector<HTMLElement>(".orr-drag-away__body > button")!;
  await tap(away("a"));
  await tap(away("a"));
  await tap(away("b"));
  await at.act(async () => answers.get("a")!(false));
  await at.act(async () => answers.get("b")!());
  await v.to(["a", "c"]);
  await at.run(900);
  expect(v.present()).toEqual(["a", "c"]);
  expect(v.li("a").querySelector("[inert]")).toBeNull();
  expect(
    v.li("a").querySelector<HTMLElement>(".orr-drag-away__body")!.style.opacity,
  ).toBe("1");
});

it("thrown away in a list that takes it out in the same breath, focus and all", async () => {
  const v = await show(["a", "b"], {
    row: (key) => (
      <move.DragAway
        actionLabel="Away"
        onAway={() => flushSync(() => set(["b"]))}
      >
        <span className="words">{key}</span>
      </move.DragAway>
    ),
  });
  const away = v
    .li("a")
    .querySelector<HTMLElement>(".orr-drag-away__body > button")!;
  away.focus();
  await at.enter(away);
  await at.run(50);
  expect(v.present()).toEqual(["b"]);
  expect(v.li("b").contains(document.activeElement)).toBe(true);
});

it("a drag and its end arrive before the list has drawn the move: the place announced is the real one", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20);
  await at.act(async () => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientY: 70 }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 1, clientY: 70 }),
    );
  });
  await at.run(900);
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.said()).toBe("Row a moved to 2 of 3.");
});

it("a drag and Escape arrive before the list has drawn the move: the row still goes back", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20);
  await at.act(async () => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientY: 70 }),
    );
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
    );
  });
  await at.run(900);
  expect(v.present()).toEqual(["a", "b", "c"]);
});

it.each([
  ["let go", "pointerup"],
  ["the browser takes the touch", "pointercancel"],
])(
  "caught while it still slides, just after Reduce Motion was turned on (%s): the row is not left out of place",
  async (_, end) => {
    const v = await show(["a", "b", "c"]);
    await v.to(["b", "a", "c"]);
    await at.run(48);
    await at.setReduced(true);
    await pick(v.handle("a"), 40, 44);
    await at.pointer(end, window, { y: 44 });
    await at.run(900);
    expect(v.top("a")).toBe(v.present().indexOf("a") * ROW);
    expect(v.li("a").dataset.lifted).toBeUndefined();
  },
);

it("the row is dropped and taken out before it has settled, then put back: it is level with the others", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20, 70);
  await at.pointer("pointerup", window, { y: 70 });
  await at.run(32);
  await v.to(["b", "c"]);
  await at.run(32);
  await v.to(["b", "a", "c"]);
  await at.run(900);
  expect(v.top("a")).toBe(ROW);
  expect(v.li("a").dataset.lifted).toBeUndefined();
});

it("two rows thrown in one breath: both go, once each, and focus lands on what is left", async () => {
  const gone: string[] = [];
  const v = await show(["a", "b", "c"], {
    row: (key) => (
      <move.DragAway
        actionLabel="Away"
        onAway={() => {
          gone.push(key);
          set(["a", "b", "c"].filter((k) => !gone.includes(k)));
        }}
      >
        <span className="words">{key}</span>
      </move.DragAway>
    ),
  });
  const away = (key: string) =>
    v.li(key).querySelector<HTMLElement>(".orr-drag-away__body > button")!;
  const [a, b] = [away("a"), away("b")];
  a.focus();
  await at.act(async () => {
    a.click();
    b.click();
    a.click();
  });
  await at.run(900);
  expect(gone).toEqual(["a", "b"]);
  expect(v.present()).toEqual(["c"]);
  expect(v.li("c").contains(document.activeElement)).toBe(true);
});

it("an answer that comes after the page has gone, breaks nothing", async () => {
  let answer: (keep: false) => void = () => {};
  const v = await at.mount(
    <move.DragAway
      actionLabel="Dismiss"
      onAway={() => new Promise<false>((done) => void (answer = done))}
    >
      Words
    </move.DragAway>,
  );
  await at.enter(v.host.querySelector<HTMLElement>("button")!);
  await v.unmount();
  const asked = at.framesAsked();
  await at.act(async () => answer(false));
  await at.run(200);
  expect(at.framesAsked()).toBe(asked);
});

it("another button is pressed with a row in hand: it stays in hand until let go, once", async () => {
  const v = await show(["a", "b", "c"]);
  await send("pointerdown", v.handle("a"), { buttons: 1, clientY: 10 });
  await send("pointermove", window, { buttons: 1, clientY: 20 });
  await send("pointermove", window, { buttons: 3, clientY: 70 });
  await send("pointermove", window, { buttons: 1, clientY: 75 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.li("a").dataset.lifted).toBe("");
  await send("pointerup", window, { buttons: 0, clientY: 75 });
  await at.run(900);
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.li("a").dataset.lifted).toBeUndefined();
});

it("keys held with another key are left to the browser, and a held arrow stops at the end", async () => {
  const v = await show(["a", "b", "c"]);
  const handle = v.handle("a");
  handle.focus();
  const down = (init: KeyboardEventInit) =>
    at.act(
      async () =>
        void handle.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, ...init }),
        ),
    );
  for (const held of ["altKey", "ctrlKey", "metaKey"])
    await down({ key: "ArrowDown", [held]: true });
  expect(v.present()).toEqual(["a", "b", "c"]);
  for (let i = 0; i < 6; i++) await down({ key: "ArrowDown", repeat: true });
  expect(v.present()).toEqual(["b", "c", "a"]);
  expect(document.activeElement).toBe(handle);
});

it("Reduce Motion turned on mid-drag, then the rows change: it ends level with the others", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20, 30);
  await at.setReduced(true);
  await v.to(["d", "a", "b", "c"]);
  await at.pointer("pointerup", window, { y: 30 });
  await at.run(900);
  expect(v.top("a")).toBe(v.present().indexOf("a") * ROW);
  expect(v.li("a").dataset.lifted).toBeUndefined();
});

it("the row in hand is dragged past a row that is on its way out: it lands where it was put", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20);
  await v.to(["a", "c"]);
  await at.pointer("pointermove", window, { y: 60 });
  await at.pointer("pointerup", window, { y: 60 });
  await at.run(900);
  expect(v.present()).toEqual(["c", "a"]);
  expect(v.top("a")).toBe(ROW);
  expect(v.said()).toBe("Row a moved to 2 of 2.");
});

it("a swipe that starts on a link inside does not follow the link; a tap does", async () => {
  const followed = vi.fn();
  await at.mount(
    <move.DragAway actionLabel="Dismiss" onAway={() => {}}>
      <a
        href="#there"
        onClick={(event) => {
          event.preventDefault();
          followed();
        }}
      >
        There
      </a>
    </move.DragAway>,
  );
  const link = document.querySelector("a")!;
  await at.pointer("pointerdown", link, { x: 0 });
  await at.pointer("pointermove", window, { x: 12 });
  await at.run(300);
  await at.pointer("pointerup", window, { x: 12 });
  await send("click", link, { detail: 1 });
  expect(followed).not.toHaveBeenCalled();
  await tap(link);
  expect(followed).toHaveBeenCalledTimes(1);
});

it("focus in something thrown away on its own, by an app that takes it out at once, goes to the next control", async () => {
  let gone: (is: boolean) => void = () => {};
  function App() {
    const [is, setIs] = useState(false);
    gone = setIs;
    return (
      <>
        {!is && (
          <move.DragAway
            actionLabel="Dismiss"
            onAway={() => flushSync(() => gone(true))}
          >
            Words
          </move.DragAway>
        )}
        <button className="next">Next</button>
      </>
    );
  }
  const v = await at.mount(<App />);
  const button = v.host.querySelector<HTMLElement>("button")!;
  button.focus();
  await at.enter(button);
  expect(document.activeElement?.className).toBe("next");
});

// What the fixes above could have broken.

it("a flick whose last move already says no button still throws it", async () => {
  const onAway = vi.fn();
  const { host } = await at.mount(
    <move.DragAway actionLabel="Remove" onAway={onAway}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  const words = host.querySelector(".words")!;
  await send("pointerdown", words, { buttons: 1 });
  for (const clientX of [20, 60, 120]) {
    await at.run(16);
    await send("pointermove", window, { buttons: 1, clientX });
  }
  await at.run(16);
  await send("pointermove", window, { buttons: 0, clientX: 160 });
  await send("pointerup", window, { buttons: 0, clientX: 160 });
  await at.run(900);
  expect(onAway).toHaveBeenCalledTimes(1);
});

it("the button is lost in the middle of a swipe: it springs back and stops following", async () => {
  const onAway = vi.fn();
  const { host } = await at.mount(
    <move.DragAway actionLabel="Remove" onAway={onAway}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  const words = host.querySelector(".words")!;
  await send("pointerdown", words, { buttons: 1 });
  await send("pointermove", window, { buttons: 1, clientX: 60 });
  for (const clientX of [80, 100, 120])
    await send("pointermove", window, { buttons: 0, clientX });
  await at.run(900);
  expect(onAway).not.toHaveBeenCalled();
  expect(words.getBoundingClientRect().left).toBeCloseTo(0);
});

it("the last row is thrown away and the whole list goes with it: nothing fails", async () => {
  const failed = vi.fn();
  process.on("unhandledRejection", failed);
  function App() {
    const [keys, setKeys] = useState(["a"]);
    if (!keys.length) return <p>Nothing here</p>;
    return (
      <move.MoveList items={keys} getKey={(k) => k} label="Rows">
        {(key) => (
          <move.DragAway
            actionLabel="Remove"
            onAway={() => flushSync(() => setKeys([]))}
          >
            {key}
          </move.DragAway>
        )}
      </move.MoveList>
    );
  }
  const { host } = await at.mount(<App />);
  const button = host.querySelector<HTMLElement>("button")!;
  button.focus();
  await at.enter(button);
  await new Promise((done) => setImmediate(done));
  process.off("unhandledRejection", failed);
  expect(host.textContent).toBe("Nothing here");
  expect(failed).not.toHaveBeenCalled();
});

it("an Undo the app draws as the thing goes is the next control", async () => {
  function App() {
    const [gone, setGone] = useState(false);
    return (
      <>
        <move.DragAway
          actionLabel="Dismiss"
          onAway={() => flushSync(() => setGone(true))}
        >
          Words
        </move.DragAway>
        {gone && <button className="undo">Undo</button>}
        <button>Next</button>
      </>
    );
  }
  const { host } = await at.mount(<App />);
  const button = host.querySelector<HTMLElement>("button")!;
  button.focus();
  await at.enter(button);
  expect(document.activeElement?.className).toBe("undo");
});

it("a second finger on the handle during a swipe does not make the end of the swipe a press", async () => {
  const pressed = vi.fn();
  const v = await show(["a", "b"], {
    row: (key) => (
      <move.DragAway actionLabel="Remove" onAway={() => {}}>
        <button className="inside" onClick={pressed}>
          {key}
        </button>
        <move.MoveHandle />
      </move.DragAway>
    ),
  });
  const inside = v.li("a").querySelector(".inside")!;
  await at.pointer("pointerdown", inside, { x: 0 });
  await at.pointer("pointermove", window, { x: 12 });
  const handle = v.li("a").querySelector(".orr-drag-away .orr-move-handle")!;
  await at.pointer("pointerdown", handle, { id: 2 });
  await at.pointer("pointerup", window, { id: 2 });
  await at.run(300);
  await at.pointer("pointerup", window, { x: 12 });
  await send("click", inside, { detail: 1 });
  expect(pressed).not.toHaveBeenCalled();
});

it.each([
  ["right, slowing down", 1, [20, 110, 150, 165, 170]],
  ["left, slowing down", -1, [20, 110, 150, 165, 170]],
  [
    "right, slowing down and settling back 1px",
    1,
    [20, 110, 150, 165, 170, 169],
  ],
  [
    "left, slowing down and settling back 1px",
    -1,
    [20, 110, 150, 165, 170, 169],
  ],
])(
  "a quick swipe %s before it is let go is still a throw: it never turned back",
  async (_, way, xs) => {
    const onAway = vi.fn();
    const { host } = await at.mount(
      <move.DragAway actionLabel="Remove" onAway={onAway}>
        <span className="words">Words</span>
      </move.DragAway>,
    );
    const words = host.querySelector(".words")!;
    await at.pointer("pointerdown", words, { x: 0 });
    for (const x of xs) {
      await at.run(16);
      await at.pointer("pointermove", window, { x: x * way });
    }
    await at.pointer("pointerup", window, { x: xs.at(-1)! * way });
    await at.run(900);
    expect(onAway).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ["right", 1],
  ["left", -1],
])(
  "a swipe to the %s thrown back the way it came is not a throw, however far out it was",
  async (_, way) => {
    const onAway = vi.fn();
    const { host } = await at.mount(
      <move.DragAway actionLabel="Remove" onAway={onAway}>
        <span className="words">Words</span>
      </move.DragAway>,
    );
    await at.pointer("pointerdown", host.querySelector(".words")!, { x: 0 });
    for (const x of [10, 120, 230, 200, 160, 120]) {
      await at.run(16);
      await at.pointer("pointermove", window, { x: x * way });
    }
    await at.pointer("pointerup", window, { x: 120 * way });
    await at.run(900);
    expect(onAway).not.toHaveBeenCalled();
  },
);

it("Reduce Motion turned off mid-drag: the row follows the finger again, and no two rows are drawn in one place", async () => {
  await at.setReduced(true);
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20);
  expect(v.top("a")).toBe(0);
  await at.setReduced(false);
  await at.pointer("pointermove", window, { y: 80 });
  await at.run(900);
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect([v.top("b"), v.top("a"), v.top("c")]).toEqual([0, 60, 100]);
});

it("Reduce Motion turned on mid-drag: the row stops following, steps from place to place and lands at once", async () => {
  const v = await show(["a", "b", "c"]);
  await pick(v.handle("a"), 10, 20, 30);
  expect(v.top("a")).toBe(10);
  await at.setReduced(true);
  await at.pointer("pointermove", window, { y: 35 });
  await at.run(16);
  expect(v.top("a")).toBe(0);
  await at.pointer("pointermove", window, { y: 80 });
  await at.run(16);
  expect(["b", "a", "c"].map(v.top)).toEqual([0, ROW, 2 * ROW]);
  await at.pointer("pointerup", window, { y: 80 });
  await at.run(16);
  expect(["b", "a", "c"].map(v.top)).toEqual([0, ROW, 2 * ROW]);
});

it("Reduce Motion turned on and off mid-swipe: it fades in place, then follows the finger again at full strength", async () => {
  const { host } = await at.mount(
    <move.DragAway actionLabel="Remove" onAway={() => {}}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  const body = host.querySelector<HTMLElement>(".orr-drag-away__body")!;
  const drawn = () => [
    body.getBoundingClientRect().left,
    Number(body.style.opacity),
  ];
  await at.pointer("pointerdown", host.querySelector(".words")!, { x: 0 });
  await at.pointer("pointermove", window, { x: 10 });
  await at.pointer("pointermove", window, { x: 58 });
  await at.run(16);
  expect(drawn()).toEqual([48, 1]);
  await at.setReduced(true);
  await at.pointer("pointermove", window, { x: 58 });
  await at.run(16);
  expect(drawn()).toEqual([0, 0.75]);
  await at.setReduced(false);
  await at.pointer("pointermove", window, { x: 68 });
  await at.run(900);
  expect(drawn()).toEqual([58, 1]);
});

it("Reduce Motion turned off mid-swipe and let go without another move: it is not left faint", async () => {
  await at.setReduced(true);
  const { host } = await at.mount(
    <move.DragAway actionLabel="Remove" onAway={() => {}}>
      <span className="words">Words</span>
    </move.DragAway>,
  );
  const body = host.querySelector<HTMLElement>(".orr-drag-away__body")!;
  await at.pointer("pointerdown", host.querySelector(".words")!, { x: 0 });
  await at.pointer("pointermove", window, { x: 10 });
  await at.pointer("pointermove", window, { x: 58 });
  await at.setReduced(false);
  await at.run(300);
  await at.pointer("pointerup", window, { x: 58 });
  await at.run(900);
  expect(body.style.opacity).toBe("1");
});

it.each(["handle", "swipe"])(
  "the release was lost and one move said so, then a click with no move (%s): the click drops nothing",
  async (what) => {
    const onAway = vi.fn();
    const v = await show(["a", "b", "c"], {
      row: (key) => (
        <move.DragAway actionLabel="Remove" onAway={onAway}>
          <span className="words">{key}</span>
        </move.DragAway>
      ),
    });
    const to = (px: number) =>
      what === "handle" ? { clientY: px } : { clientX: px };
    const target =
      what === "handle" ? v.handle("a") : v.li("a").querySelector(".words")!;
    await send("pointerdown", target, { buttons: 1, ...to(10) });
    await send("pointermove", window, { buttons: 1, ...to(20) });
    await send("pointermove", window, { buttons: 0, ...to(130) });
    await at.run(300);
    await send("pointerdown", document.body, { buttons: 1, ...to(130) });
    await send("pointerup", document.body, { buttons: 0, ...to(130) });
    await at.run(900);
    expect(v.present()).toEqual(["a", "b", "c"]);
    expect(v.li("a").dataset.lifted).toBeUndefined();
    expect(onAway).not.toHaveBeenCalled();
  },
);
