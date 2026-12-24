import { expect, it } from "vitest";
import { createTurntable } from "./turn";

const FRAME = 1000 / 60;
/** Drags at a steady speed for ten frames. Returns the time it ends. */
function swipe(
  table: ReturnType<typeof createTurntable>,
  perFrame: { x?: number; y?: number },
) {
  table.grab(0);
  for (let i = 1; i <= 10; i++)
    table.drag((perFrame.x ?? 0) * i, (perFrame.y ?? 0) * i, i * FRAME);
  return 10 * FRAME;
}
const table = () => {
  const made = createTurntable();
  made.limit(-10, 50);
  return made;
};
const settle = (made: ReturnType<typeof createTurntable>) => {
  for (let i = 0; i < 300; i++) made.advance(1 / 60);
};

it("follows the hand one to one, then keeps going the way it was thrown and stops", () => {
  const made = table();
  const end = swipe(made, { x: 10 });
  expect(made.turn).toBeCloseTo(40);
  made.drop(end, true);
  made.advance(1 / 60);
  // The first frame after the throw moves about as far as the last one before it.
  expect(made.turn - 40).toBeGreaterThan(3);
  expect(made.turn - 40).toBeLessThan(4.1);
  settle(made);
  expect(made.moving).toBe(false);
  expect(made.turn).toBeGreaterThan(60);
});

it("does not throw when the hand stopped first, or when the drag was canceled", () => {
  const stopped = table();
  stopped.drop(swipe(stopped, { x: 10 }) + 200, true);
  expect(stopped.moving).toBe(false);
  const canceled = table();
  canceled.drop(swipe(canceled, { x: 10 }), false);
  expect(canceled.moving).toBe(false);
});

it("can be caught mid-turn, where it is", () => {
  const made = table();
  made.drop(swipe(made, { x: 10 }), true);
  for (let i = 0; i < 5; i++) made.advance(1 / 60);
  const at = made.turn;
  made.grab(1000);
  expect(made.moving).toBe(false);
  made.advance(1);
  expect(made.turn).toBe(at);
  made.drag(5, 0, 1010);
  expect(made.turn).toBeCloseTo(at + 2);
});

it("resists more the further a tilt goes past its limit, then springs back to it", () => {
  const made = table();
  made.grab(0);
  const at = [130, 150, 170, 5000].map((y, i) => {
    made.drag(0, y, i + 1);
    return made.tilt - 50;
  });
  expect(at[0]).toBeGreaterThan(0);
  expect(at[0]).toBeLessThan(2);
  expect(at[2] - at[1]).toBeLessThan(at[1] - at[0]);
  expect(at[3]).toBeLessThan(14);
  made.drop(1000, true);
  settle(made);
  expect(made.tilt).toBe(50);
});

it("does not jump when it is caught past the limit", () => {
  const made = table();
  made.grab(0);
  made.drag(0, 180, 1);
  made.drop(1000, true);
  made.advance(1 / 60);
  const at = made.tilt;
  expect(at).toBeGreaterThan(50);
  made.grab(1100);
  made.drag(0, 0, 1101);
  expect(made.tilt).toBeCloseTo(at, 6);
});

it("hands a tilt thrown past the limit to the spring, which brings it back", () => {
  const made = table();
  made.drop(swipe(made, { y: 11 }), true);
  let highest = 0;
  for (let i = 0; i < 300; i++) {
    made.advance(1 / 60);
    highest = Math.max(highest, made.tilt);
  }
  expect(highest).toBeGreaterThan(50);
  expect(made.tilt).toBe(50);
});

it("goes home the short way, carrying its speed", () => {
  const made = table();
  made.drop(swipe(made, { x: 10 }), true);
  made.advance(1 / 60);
  const at = made.turn;
  made.home();
  made.advance(1 / 240);
  expect(made.turn).toBeGreaterThan(at);
  settle(made);
  expect(made.turn).toBeCloseTo(0, 9);
  expect(made.moving).toBe(false);
});

it("is simply there for a key, and holds the limit", () => {
  const made = table();
  made.set(30, 80);
  expect([made.turn, made.tilt, made.moving]).toEqual([30, 50, false]);
});

it("springs back from past the limit after a canceled drag too", () => {
  const made = table();
  made.grab(0);
  made.drag(0, 180, 1);
  made.drop(2, false);
  expect(made.moving).toBe(true);
  settle(made);
  expect(made.tilt).toBe(50);
});

it("settles at once: a coast stops, a spring arrives, a hand keeps its hold", () => {
  const coasting = table();
  coasting.drop(swipe(coasting, { x: 10 }), true);
  coasting.advance(1 / 60);
  const at = coasting.turn;
  coasting.settle();
  expect([coasting.turn, coasting.moving]).toEqual([at, false]);

  const homing = table();
  homing.set(90, 20);
  homing.home();
  homing.advance(1 / 60);
  homing.settle();
  expect([homing.turn, homing.tilt, homing.moving]).toEqual([0, 0, false]);

  const held = table();
  held.grab(0);
  held.drag(0, 180, 1);
  const tilt = held.tilt;
  held.settle();
  expect(held.tilt).toBe(tilt);
});
