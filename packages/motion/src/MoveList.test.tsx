// @vitest-environment jsdom
import { useState } from "react";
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

it("a new row fades in and travels 8px; the row it pushes slides over from where it was", async () => {
  const v = await show(["a", "b"]);
  await v.to(["a", "n", "b"]);
  expect(v.fade("n")).toBe(0);
  expect(v.top("n")).toBe(ROW + 8);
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
  await at.run(80, note);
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
  expect(biggestStep(fades)).toBeLessThan(0.3);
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
