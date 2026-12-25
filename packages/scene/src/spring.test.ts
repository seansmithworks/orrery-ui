import { expect, it } from "vitest";
import { DEFAULT_OPEN_SPRING, SNAP_SPRING } from "../../../src/motion";
import { createSpring, type SpringShape } from "./spring";

const open = DEFAULT_OPEN_SPRING as SpringShape;

it("arrives exactly, then stops asking for frames", () => {
  for (const shape of [open, SNAP_SPRING as SpringShape]) {
    const spring = createSpring(shape, [0, 10]);
    expect(spring.moving).toBe(false);
    spring.to([1, -10]);
    for (let i = 0; i < 120; i++) spring.advance(1 / 60);
    expect(spring.value).toEqual([1, -10]);
    expect(spring.moving).toBe(false);
  }
});

it("keeps its place and speed when it is redirected", () => {
  const spring = createSpring(open, [0]);
  spring.to([1]);
  for (let i = 0; i < 8; i++) spring.advance(1 / 60);
  const before = spring.value[0];
  spring.to([0]);
  spring.advance(1 / 240);
  // Still going the old way for a moment, not snapped back.
  expect(spring.value[0]).toBeGreaterThan(before);
});

it("does not depend on the frame rate, and survives a long frame", () => {
  const smooth = createSpring(open, [0]);
  const rough = createSpring(open, [0]);
  smooth.to([1]);
  rough.to([1]);
  for (let i = 0; i < 12; i++) smooth.advance(1 / 60);
  for (let i = 0; i < 2; i++) rough.advance(0.1);
  expect(rough.value[0]).toBeCloseTo(smooth.value[0], 6);
});

it("jumps when motion is reduced", () => {
  const spring = createSpring(open, [0]);
  spring.jump([5]);
  expect(spring.value).toEqual([5]);
  expect(spring.moving).toBe(false);
});
