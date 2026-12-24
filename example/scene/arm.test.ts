import { expect, it } from "vitest";
import { createArm } from "./arm";

const WAITS = { gears: 2.4, above: 0.05 };
const share =
  (gears: number, above = 0) =>
  (pose: string) =>
    pose === "gears" ? gears : pose === "above" ? above : 0;
/** How far that looks: a whole turn is no move at all, half a turn is the most there is. */
const turned = (angle: number) =>
  Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
const STEP = 1 / 60;
/** The wheel's own turn in a frame, at the orrery's fastest. */
const PER_FRAME = 0.22 * STEP;

for (const part of [0.01, 0.25, 0.5, 0.75, 0.99])
  it(`never jumps while the wheel turns for five minutes at a share of ${part}`, () => {
    const arm = createArm(WAITS);
    let wheel = 3.85;
    // Sets off from rest, as the camera does, to a share it then stays at.
    let last = arm(wheel, share(0));
    last = arm(wheel, share(part));
    let most = 0;
    for (let i = 0; i < 300 / STEP; i++) {
      wheel -= PER_FRAME;
      const now = arm(wheel, share(part));
      most = Math.max(most, turned(now - last));
      last = now;
    }
    // Never faster than its own wheel.
    expect(most).toBeLessThanOrEqual(PER_FRAME + 1e-9);
  });

/** Moves both shares in small steps through the points given. Returns the largest step the arm made. */
function travel(path: [gears: number, above: number][], start: number) {
  const arm = createArm(WAITS);
  let wheel = start;
  let last = arm(wheel, share(...path[0]));
  let most = 0;
  for (let i = 1; i < path.length; i++)
    for (let n = 1; n <= 100; n++) {
      const at = [0, 1].map(
        (k) => path[i - 1][k] + ((path[i][k] - path[i - 1][k]) * n) / 100,
      );
      wheel -= PER_FRAME;
      const now = arm(wheel, share(at[0], at[1]));
      most = Math.max(most, turned(now - last));
      last = now;
    }
  return { most, last, wheel };
}
const starts = Array.from({ length: 64 }, (_, i) => (i / 32) * Math.PI);

it("turns back midway, and goes from one waiting place to the other, without a jump", () => {
  for (const start of starts)
    for (const path of [
      [
        [0, 0],
        [0.6, 0],
        [0, 0],
        [0.4, 0],
        [1, 0],
      ],
      [
        [1, 0],
        [0.5, 0],
        [0.8, 0],
        [0, 0],
      ],
      [
        [1, 0],
        [0, 1],
        [0, 0],
      ],
      [
        [0, 0],
        [0.5, 0],
        [0.2, 0.6],
        [0.7, 0.1],
        [0, 1],
      ],
    ] as [number, number][][])
      // Half a turn or less over each leg, or two halves when it changes its mind: well under a tenth a step.
      expect(travel(path, start).most).toBeLessThan(0.1);
});

it("arrives where it should wait, and comes back to its wheel", () => {
  for (const start of starts) {
    const there = travel(
      [
        [0, 0],
        [1, 0],
      ],
      start,
    );
    expect(Math.cos(there.last - WAITS.gears)).toBeCloseTo(1, 9);
    const back = travel(
      [
        [0, 0],
        [1, 0],
        [0, 0],
      ],
      start,
    );
    expect(back.last).toBe(back.wheel);
  }
});

it("leaves by the short way however long it waited", () => {
  const arm = createArm(WAITS);
  let wheel = 0;
  for (let i = 0; i < 50_000; i++) arm((wheel -= PER_FRAME), share(1));
  const at = arm(wheel, share(1));
  expect(Math.abs(at - wheel)).toBeLessThanOrEqual(Math.PI);
});
