import { expect, it } from "vitest";
import { cappedRatio, createGovernor, overBudget, SAMPLE } from "./quality";

const run = (
  governor: ReturnType<typeof createGovernor>,
  ms: number,
  drawn: number,
  frames = SAMPLE,
) => {
  let last: number | null = null;
  for (let i = 0; i < frames; i++) last = governor.frame(ms, drawn) ?? last;
  return last;
};

it("caps the resolution at the screen's own and at the limit", () => {
  expect(cappedRatio(3, 2)).toBe(2);
  expect(cappedRatio(1, 2)).toBe(1);
  expect(cappedRatio(0, 2)).toBe(1);
});

it("steps down 2, 1.5, 1 when the median frame is slow, and stops there", () => {
  const governor = createGovernor();
  expect(run(governor, 25, 2)).toBe(1.5);
  expect(run(governor, 25, 1.5)).toBe(1);
  expect(run(governor, 25, 1)).toBeNull();
  expect(governor.cap).toBe(1);
});

it("keeps the resolution for fast frames, a few slow ones, and a sleeping tab", () => {
  const governor = createGovernor();
  expect(run(governor, 16.7, 2)).toBeNull();
  run(governor, 40, 2, 20);
  expect(run(governor, 16.7, 2)).toBeNull();
  governor.rest();
  run(governor, 40, 2, SAMPLE - 1);
  expect(governor.frame(5000, 2)).toBeNull();
  expect(run(governor, 40, 2, SAMPLE - 1)).toBeNull();
});

it("names what is over budget", () => {
  expect(overBudget({ calls: 100, triangles: 100_000 })).toEqual([]);
  expect(overBudget({ calls: 101, triangles: 5 })).toEqual([
    "101 draw calls (limit 100)",
  ]);
});
