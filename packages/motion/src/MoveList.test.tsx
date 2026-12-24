// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { biggestStep, page, ROW, stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
beforeEach(() => at.setReduced(false));
afterEach(() => at.clear());

let set: (keys: string[]) => void;
let handles = false;
let refuse = false;
function List({ start }: { start: string[] }) {
  const [keys, setKeys] = useState(start);
  set = setKeys;
  return (
    <move.MoveList
      items={keys}
      getKey={(k) => k}
      getName={(k) => `Row ${k}`}
      label="Rows"
      onMove={
        handles
          ? (key, to) => {
              if (refuse) return;
              setKeys((now) => {
                const rest = now.filter((k) => k !== key);
                return [...rest.slice(0, to), key, ...rest.slice(to)];
              });
            }
          : undefined
      }
    >
      {(key) => (
        <div className="row" id={key}>
          {handles && <move.MoveHandle />}
          <button>Open</button>
          <button>Remove</button>
        </div>
      )}
    </move.MoveList>
  );
}
const show = async (start: string[], options?: { strict?: boolean }) => {
  const view = await at.mount(<List start={start} />, options);
  const li = (key: string) =>
    document.getElementById(key)?.closest("li") ?? null;
  const body = (key: string) => li(key)!.firstElementChild as HTMLElement;
  return {
    ...view,
    li,
    body,
    top: (key: string) => body(key).getBoundingClientRect().top,
    fade: (key: string) => Number(body(key).style.opacity),
    present: () =>
      [...document.querySelectorAll("li:not([inert]) .row")].map((p) => p.id),
    all: () => [...document.querySelectorAll("li .row")].map((p) => p.id),
    to: (keys: string[]) => at.act(async () => set(keys)),
    said: () => document.querySelector("[role=status]")?.textContent,
    handle: (key: string) => body(key).querySelector("button")!,
  };
};
beforeEach(() => {
  handles = false;
  refuse = false;
});

it("nothing moves on first load, in strict mode too", async () => {
  const v = await show(["a", "b"], { strict: true });
  await at.run(200, () => {
    expect([v.top("a"), v.top("b")]).toEqual([0, ROW]);
    expect([v.fade("a"), v.fade("b")]).toEqual([1, 1]);
  });
  await v.unmount();
});

it("a new row fades in and travels by the brand's own amount; the row it pushes slides over from where it was", async () => {
  const root = document.documentElement.style;
  root.setProperty("--orr-move-enter-travel", "12px");
  const v = await show(["a", "b"]);
  await v.to(["a", "n", "b"]);
  root.removeProperty("--orr-move-enter-travel");
  expect(v.fade("n")).toBe(0);
  expect(v.top("n")).toBe(ROW + 12);
  await at.run(16);
  expect(v.top("b")).toBeLessThan(ROW * 1.5);
  const seen: number[] = [];
  await at.run(700, () => seen.push(v.top("b")));
  expect(v.fade("n")).toBe(1);
  expect([v.top("n"), v.top("b")]).toEqual([ROW, ROW * 2]);
  await v.unmount();
});

it("a row put back mid-exit goes on from what was on screen, with no jump", async () => {
  const v = await show(["a", "b", "c"]);
  const tops: number[] = [];
  const fades: number[] = [];
  const note = () => {
    tops.push(v.top("c"));
    fades.push(v.fade("b"));
  };
  note();
  await v.to(["a", "c"]);
  await at.run(48, note);
  expect(v.fade("b")).toBeGreaterThan(0.02);
  expect(v.fade("b")).toBeLessThan(0.7);
  const row = v.li("b");
  const [fade, top, speed] = [
    v.fade("b"),
    v.top("c"),
    tops.at(-1)! - tops.at(-2)!,
  ];
  await v.to(["a", "b", "c"]);
  expect(v.li("b")).toBe(row);
  expect(v.li("b")!.matches("[inert]")).toBe(false);
  await at.run(16, note);
  // c was on its way up. It is still going up the frame after, a little slower: no jump and no dead stop.
  expect(v.top("c")).toBeLessThan(top);
  expect(top - v.top("c")).toBeLessThan(Math.abs(speed) * 1.2);
  expect(Math.abs(v.fade("b") - fade)).toBeLessThan(0.2);
  await at.run(800, note);
  expect(biggestStep(tops)).toBeLessThan(ROW * 0.3);
  expect(biggestStep(fades)).toBeLessThan(0.35);
  expect(v.present()).toEqual(["a", "b", "c"]);
  expect([v.fade("b"), v.top("b"), v.top("c")]).toEqual([1, ROW, ROW * 2]);
  await v.unmount();
});

it("five rows removed quickly leave the right rows and none stuck", async () => {
  const v = await show(["a", "b", "c", "d", "e", "f", "g"]);
  let keys = ["a", "b", "c", "d", "e", "f", "g"];
  for (const gone of ["b", "f", "a", "d", "c"]) {
    keys = keys.filter((k) => k !== gone);
    await v.to(keys);
    await at.run(32);
  }
  expect(v.present()).toEqual(["e", "g"]);
  await at.run(1000);
  expect(v.all()).toEqual(["e", "g"]);
  expect([v.top("e"), v.top("g")]).toEqual([0, ROW]);
  await v.unmount();
});

it("a row removed the moment it was added still goes", async () => {
  const v = await show(["a"]);
  await v.to(["a", "n"]);
  await v.to(["a"]);
  await at.run(600);
  expect(v.all()).toEqual(["a"]);
  await v.unmount();
});

it("focus goes to the same control in the next row, then the previous row, then the list", async () => {
  const v = await show(["a", "b", "c"]);
  const remove = (key: string) =>
    v.body(key).querySelectorAll("button")[1] as HTMLElement;
  remove("b").focus();
  await v.to(["a", "c"]);
  expect(v.li("b")!.matches("[inert]")).toBe(true);
  expect(document.activeElement).toBe(remove("c"));
  await v.to(["a"]);
  expect(document.activeElement).toBe(remove("a"));
  await v.to([]);
  expect(document.activeElement).toBe(document.querySelector("ul"));
  await v.unmount();
});

it("focus elsewhere is left alone", async () => {
  const v = await show(["a", "b"]);
  const button = v.body("a").querySelector("button")!;
  button.focus();
  await v.to(["a"]);
  expect(document.activeElement).toBe(button);
  await v.unmount();
});

it("reduced motion: rows fade in place, the gap closes only once the row is gone, nothing moves by transform", async () => {
  await at.setReduced(true);
  const v = await show(["a", "b", "c"]);
  await v.to(["a", "c", "n"]);
  const still = () => {
    for (const div of document.querySelectorAll<HTMLElement>("li > div"))
      expect(["", "none"]).toContain(div.style.transform);
  };
  await at.run(100, still);
  expect(v.fade("b")).toBeGreaterThan(0.3);
  expect(v.top("c")).toBe(ROW * 2);
  await at.run(200, still);
  expect(v.all()).toEqual(["a", "c", "n"]);
  expect(v.top("c")).toBe(ROW);
  await v.unmount();
});

it("turning Reduce Motion on takes effect on the next change", async () => {
  const v = await show(["a", "b"]);
  await at.setReduced(true);
  await v.to(["n", "a", "b"]);
  expect(v.body("n").style.transform).toMatch(/^(none)?$/);
  await v.unmount();
});

it("dragging: the row follows the finger, neighbors make room, and letting go keeps the speed", async () => {
  handles = true;
  const v = await show(["a", "b", "c", "d"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 20 });
  const seen: number[] = [];
  let y = 20;
  while (y < 150) {
    y += 10;
    await at.pointer("pointermove", window, { y });
    await at.run(16, () => seen.push(v.top("a")));
  }
  // Grabbed 30px down (the press plus the first step), so it is drawn 30px above the finger.
  expect(v.top("a")).toBeCloseTo(120, 5);
  expect(v.present()).toEqual(["b", "c", "a", "d"]);
  expect(biggestStep(seen)).toBeLessThan(10.01);
  const last = v.top("a");
  await at.pointer("pointerup", window, { y });
  await at.run(16);
  // Its place is 20px back the other way, but the finger was still going, so the row goes on first.
  expect(v.top("a") - last).toBeGreaterThan(4);
  await at.run(700);
  expect(v.top("a")).toBe(ROW * 2);
  expect(v.said()).toBe("Row a moved to 3 of 4.");
  expect(v.li("a")!.dataset.lifted).toBeUndefined();
  await v.unmount();
});

it("a neighbor gives way at half a row, and comes back at the same point", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 20 + ROW / 2 - 1 });
  expect(v.present()).toEqual(["a", "b", "c"]);
  await at.pointer("pointermove", window, { y: 20 + ROW / 2 + 1 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  await at.pointer("pointermove", window, { y: 20 + ROW / 2 + 1 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  await at.pointer("pointermove", window, { y: 20 + ROW / 2 - 1 });
  expect(v.present()).toEqual(["a", "b", "c"]);
  await v.unmount();
});

it("a row caught while it is still settling stays where it was caught", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 60 });
  await at.pointer("pointerup", window, { y: 60 });
  await at.run(48);
  const caught = v.top("a");
  expect(caught).not.toBe(ROW);
  await at.pointer("pointerdown", v.handle("a"), { y: 60 });
  await at.pointer("pointermove", window, { y: 66 });
  expect(Math.abs(v.top("a") - caught)).toBeLessThan(6.01);
  await at.pointer("pointerup", window, { y: 66 });
  await at.run(700);
  expect(v.top("a") % ROW).toBe(0);
  await v.unmount();
});

it("Escape puts the row back and says so", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 130 });
  expect(v.present()).toEqual(["b", "c", "a"]);
  await at.key(window, "Escape");
  expect(v.present()).toEqual(["a", "b", "c"]);
  expect(v.said()).toBe("Row a is back where it was.");
  await at.run(700);
  expect(v.top("a")).toBe(0);
  await v.unmount();
});

it("a list that refuses the move gets the row back", async () => {
  handles = true;
  refuse = true;
  const v = await show(["a", "b"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.pointer("pointerup", window, { y: 70 });
  await at.run(700);
  expect(v.present()).toEqual(["a", "b"]);
  expect(v.top("a")).toBe(0);
  await v.unmount();
});

it("a list that refused a place is asked again once its rows have changed", async () => {
  handles = true;
  refuse = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 60 });
  expect(v.present()).toEqual(["a", "b", "c"]);
  refuse = false;
  await at.pointer("pointermove", window, { y: 61 });
  expect(v.present()).toEqual(["a", "b", "c"]);
  await v.to(["a", "c", "b"]);
  await at.pointer("pointermove", window, { y: 62 });
  expect(v.present()).toEqual(["c", "a", "b"]);
});

it("arrow keys, Home and End move the row, keep focus on the handle and announce the place", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  v.handle("a").focus();
  await at.key(v.handle("a"), "ArrowDown");
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.said()).toBe("Row a moved to 2 of 3.");
  expect(document.activeElement).toBe(v.handle("a"));
  await at.key(v.handle("a"), "End");
  expect(v.present()).toEqual(["b", "c", "a"]);
  await at.key(v.handle("a"), "ArrowDown");
  expect(v.said()).toBe("Row a moved to 3 of 3.");
  await at.key(v.handle("a"), "Home");
  expect(v.present()).toEqual(["a", "b", "c"]);
  await v.unmount();
});

it("reduced motion: a dragged row steps from place to place and never moves by transform", async () => {
  handles = true;
  await at.setReduced(true);
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 80 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.top("a")).toBe(ROW);
  await at.pointer("pointerup", window, { y: 80 });
  expect(v.said()).toBe("Row a moved to 2 of 3.");
  expect(v.li("a")!.dataset.lifted).toBeUndefined();
  await v.unmount();
});

it("removed mid-drag and mid-move, it leaves no frames or listeners running", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.run(16);
  await v.unmount();
  await at.pointer("pointermove", window, { y: 130 });
  await at.pointer("pointerup", window, { y: 130 });
  await at.run(48);
  const asked = at.framesAsked();
  await at.run(200);
  expect(at.framesAsked()).toBe(asked);
  expect(at.reduceListeners()).toBe(0);
});

it("a row is never seen where its neighbor covers half of it or more", async () => {
  const v = await show(["a", "b", "c"]);
  const covered = () => {
    const gap = v.top("c") - ROW;
    if (gap < ROW / 2) expect(v.fade("b")).toBeLessThan(0.05);
  };
  await v.to(["a", "c"]);
  await at.run(160, covered);
  await at.run(500);
  await v.to(["a", "b", "c"]);
  await at.run(400, covered);
  expect(v.fade("b")).toBeGreaterThan(0.9);
});

const everyBox = (v: Awaited<ReturnType<typeof show>>, keys: string[]) =>
  keys.map((k) => [v.top(k), v.fade(k)]);

it("by keyboard: arrows, Home, End and the menu land at once, and the row stays lifted while its handle has focus", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  v.handle("a").focus();
  for (const [key, order] of [
    ["ArrowDown", ["b", "a", "c"]],
    ["End", ["b", "c", "a"]],
    ["ArrowUp", ["b", "a", "c"]],
    ["Home", ["a", "b", "c"]],
  ] as const) {
    await at.key(v.handle("a"), key);
    await at.run(16);
    expect(v.present()).toEqual(order);
    expect(everyBox(v, [...order])).toEqual([
      [0, 1],
      [ROW, 1],
      [ROW * 2, 1],
    ]);
    expect(v.handle("a").dataset.carried).toBe("");
    expect(document.activeElement).toBe(v.handle("a"));
  }
  await at.act(async () => v.handle("a").blur());
  expect(v.handle("a").dataset.carried).toBeUndefined();

  await at.enter(v.handle("a"));
  await at.run(300);
  const bottom = [...document.querySelectorAll("[role=menuitem]")].find(
    (el) => el.textContent === "Move to the bottom",
  ) as HTMLElement;
  await at.enter(bottom);
  await at.run(16);
  expect(v.present()).toEqual(["b", "c", "a"]);
  expect(everyBox(v, ["b", "c", "a"])).toEqual([
    [0, 1],
    [ROW, 1],
    [ROW * 2, 1],
  ]);
});

it("chosen in the menu with a pointer, the move still animates", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.click(v.handle("a"));
  await at.run(300);
  const bottom = [...document.querySelectorAll("[role=menuitem]")].find(
    (el) => el.textContent === "Move to the bottom",
  ) as HTMLElement;
  await at.click(bottom);
  expect(v.present()).toEqual(["b", "c", "a"]);
  expect(v.top("a")).toBe(0);
  expect(v.handle("a").dataset.carried).toBeUndefined();
  await at.run(700);
  expect(v.top("a")).toBe(ROW * 2);
});

it("by keyboard: rows go and come back at once, and the one that came back is marked until the next press", async () => {
  const v = await show(["a", "b", "c"]);
  await at.key(window, "Enter");
  await v.to(["a", "c"]);
  await at.run(16);
  expect(v.all()).toEqual(["a", "c"]);
  expect(v.top("c")).toBe(ROW);
  await v.to(["a", "b", "c"]);
  await at.run(16);
  expect(everyBox(v, ["a", "b", "c"])).toEqual([
    [0, 1],
    [ROW, 1],
    [ROW * 2, 1],
  ]);
  expect(v.li("b")!.dataset.landed).toBe("");
  expect(v.li("a")!.dataset.landed).toBeUndefined();
  await at.key(window, "Tab");
  expect(v.li("b")!.dataset.landed).toBeUndefined();
});

it("a list opened with the keyboard marks nothing (strict: true)", async () => {
  const button = document.body.appendChild(document.createElement("button"));
  await at.mount(<move.Count value={1} />);
  await at.enter(button);
  const v = await show(["a", "b"], { strict: true });
  expect(document.querySelector("[data-landed]")).toBeNull();
  expect(v.fade("a")).toBe(1);
  button.remove();
});

it("by keyboard while a row is still fading out from a pointer, nothing visible is left behind", async () => {
  const v = await show(["a", "b", "c", "d"]);
  await v.to(["a", "c", "d"]);
  await at.run(32);
  await at.key(window, "Enter");
  await v.to(["a", "d"]);
  await at.run(16);
  expect(v.li("c") === null || v.fade("c") === 0).toBe(true);
  expect(v.top("d")).toBe(ROW);
  await at.run(500);
  expect(v.all()).toEqual(["a", "d"]);
});

it("a key pressed during a drag does not make the drag jump", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.key(window, "Shift");
  await at.pointer("pointermove", window, { y: 60 });
  expect(v.present()).toEqual(["b", "a", "c"]);
  expect(v.top("b")).toBe(ROW);
  await at.run(48);
  expect(v.top("b")).toBeLessThan(ROW);
  expect(v.top("b")).toBeGreaterThan(0);
});

it("the list changes mid-drag: Escape still puts the row back beside its old neighbors", async () => {
  handles = true;
  const v = await show(["a", "b", "c", "d"]);
  await at.pointer("pointerdown", v.handle("b"), { y: 60 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.pointer("pointermove", window, { y: 170 });
  expect(v.present()).toEqual(["a", "c", "d", "b"]);
  await v.to(["n", "a", "c", "d", "b"]);
  await at.key(window, "Escape");
  await at.run(16);
  expect(v.present()).toEqual(["n", "a", "b", "c", "d"]);
  expect(v.said()).toBe("Row b is back where it was.");
  expect(v.top("b")).toBe(ROW * 2);
});

it("the neighbor above is gone by then: the row goes back before the one below", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("b"), { y: 60 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.pointer("pointermove", window, { y: 130 });
  expect(v.present()).toEqual(["a", "c", "b"]);
  await v.to(["n", "c", "b"]);
  await at.key(window, "Escape");
  await at.run(16);
  expect(v.present()).toEqual(["n", "b", "c"]);
});

it("the list changes mid-drag and the row is dropped where it was: nothing is announced", async () => {
  handles = true;
  const v = await show(["a", "b"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await v.to(["n", "a", "b"]);
  await at.pointer("pointerup", window, { y: 20 });
  expect(v.present()).toEqual(["n", "a", "b"]);
  expect(v.said()).toBe("");
});

it("the same announcement twice running is new words in the page both times", async () => {
  handles = true;
  refuse = true;
  const v = await show(["a", "b"]);
  const words = () => document.querySelector("[role=status]")!.firstChild;
  await at.key(v.handle("a"), "ArrowDown");
  const first = words();
  expect(first!.textContent).toBe("Row a moved to 2 of 2.");
  await at.key(v.handle("a"), "ArrowDown");
  expect(words()!.textContent).toBe("Row a moved to 2 of 2.");
  expect(words()).not.toBe(first);
});

it("the browser takes the touch: the row goes back and the drag is over", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.pointer("pointercancel", window, { y: 70 });
  expect(v.present()).toEqual(["a", "b", "c"]);
  await at.pointer("pointermove", window, { y: 130 });
  await at.run(700);
  expect(v.present()).toEqual(["a", "b", "c"]);
  expect(v.top("a")).toBe(0);
});

it("the window loses focus: the row goes back", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 70 });
  await at.act(async () => void window.dispatchEvent(new Event("blur")));
  expect(v.present()).toEqual(["a", "b", "c"]);
});

it("a second finger neither moves the row, ends the drag nor starts another", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 25 });
  await at.run(16);
  const held = v.top("a");
  await at.pointer("pointermove", window, { y: 140, id: 2 });
  await at.run(16);
  expect(v.top("a")).toBe(held);
  await at.pointer("pointerup", window, { y: 140, id: 2 });
  await at.pointer("pointercancel", window, { y: 140, id: 2 });
  expect(v.li("a")!.dataset.lifted).toBe("");
  await at.pointer("pointerdown", v.handle("b"), { y: 60, id: 2 });
  await at.pointer("pointermove", window, { y: 140, id: 2 });
  expect(v.li("b")!.dataset.lifted).toBeUndefined();
  await at.pointer("pointermove", window, { y: 30 });
  await at.run(16);
  expect(v.top("a")).toBe(held + 5);
});

it("a mouse press on a handle a finger already holds does not take over the drag", async () => {
  handles = true;
  const v = await show(["a", "b", "c"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.pointer("pointermove", window, { y: 30 });
  const mouse = { id: 9, primary: true };
  await at.pointer("pointerdown", v.handle("a"), { y: 90, ...mouse });
  await at.pointer("pointermove", window, { y: 100, ...mouse });
  await at.pointer("pointermove", window, { y: 140, ...mouse });
  await at.run(16);
  expect(v.top("a")).toBe(10);
  expect(v.present()).toEqual(["a", "b", "c"]);
});

it("the page scrolls under a still finger: the row stays under it and moves through the list", async () => {
  handles = true;
  const v = await show(["a", "b", "c", "d"]);
  await at.pointer("pointerdown", v.handle("a"), { y: 10 });
  await at.pointer("pointermove", window, { y: 20 });
  await at.run(16);
  const held = v.top("a");
  page.scrolled = ROW;
  await at.act(async () => void document.dispatchEvent(new Event("scroll")));
  await at.run(16);
  expect(v.top("a")).toBe(held);
  expect(v.present()).toEqual(["b", "a", "c", "d"]);
});

it("a sideways move on the handle is not a drag", async () => {
  handles = true;
  const v = await show(["a", "b"]);
  await at.pointer("pointerdown", v.handle("a"), { x: 0, y: 10 });
  await at.pointer("pointermove", window, { x: 30, y: 12 });
  await at.pointer("pointermove", window, { x: 30, y: 90 });
  expect(v.li("a")!.dataset.lifted).toBeUndefined();
  expect(v.present()).toEqual(["a", "b"]);
});

it("at either end there is nowhere further to go, and nothing is said", async () => {
  handles = true;
  const v = await show(["a", "b"]);
  await at.key(v.handle("a"), "ArrowUp");
  await at.key(v.handle("b"), "ArrowDown");
  expect(v.present()).toEqual(["a", "b"]);
  expect(v.said()).toBe("");
});
