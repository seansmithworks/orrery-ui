import { expect, it } from "vitest";
import { KEY_STEP, keyTurn, nearest, turnText, wrap } from "./turn";

it("keeps an angle within a half turn each way", () => {
  expect([0, 180, -180, 190, -190, 720].map(wrap)).toEqual([
    0, 180, 180, -170, 170, 0,
  ]);
});

it("turns the short way across the back", () => {
  expect(nearest(170, -170)).toBe(190);
  expect(nearest(-350, 0)).toBe(-360);
});

it("answers arrows and Home, and leaves other keys alone", () => {
  expect(keyTurn("ArrowRight", 0)).toBe(KEY_STEP);
  expect(keyTurn("ArrowLeft", 0)).toBe(-KEY_STEP);
  expect(keyTurn("ArrowRight", 180)).toBe(KEY_STEP - 180);
  expect(keyTurn("Home", 95)).toBe(0);
  expect(keyTurn("Tab", 0)).toBeNull();
});

it("reads the turn out in words", () => {
  expect([0, 30, -45.4, 180].map(turnText)).toEqual([
    "Front",
    "30 degrees right",
    "45 degrees left",
    "Back",
  ]);
});
