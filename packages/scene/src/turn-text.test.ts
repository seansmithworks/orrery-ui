import { expect, it } from "vitest";
import { KEY_STEP, keyView, nearest, viewText, wrap } from "./turn-text";

it("keeps an angle within a half turn each way", () => {
  expect([0, 180, -180, 190, -190, 720].map(wrap)).toEqual([
    0, 180, 180, -170, 170, 0,
  ]);
});

it("turns the short way across the back", () => {
  expect(nearest(170, -170)).toBe(190);
  expect(nearest(-350, 0)).toBe(-360);
});

it("answers the four arrows and Home, and leaves other keys alone", () => {
  const view = { turn: 30, tilt: 10 };
  expect(keyView("ArrowRight", view)).toEqual({
    turn: 30 + KEY_STEP,
    tilt: 10,
  });
  expect(keyView("ArrowLeft", view)).toEqual({ turn: 30 - KEY_STEP, tilt: 10 });
  expect(keyView("ArrowUp", view)).toEqual({ turn: 30, tilt: 10 + KEY_STEP });
  expect(keyView("ArrowDown", view)).toEqual({ turn: 30, tilt: 10 - KEY_STEP });
  expect(keyView("Home", view)).toEqual({ turn: 0, tilt: 0 });
  expect(keyView("Tab", view)).toBeNull();
});

it("reads the view out in words", () => {
  expect(
    [
      { turn: 0, tilt: 0 },
      { turn: 30, tilt: 0 },
      { turn: -45.4, tilt: 0.2 },
      { turn: 540, tilt: 0 },
      { turn: 0, tilt: 15 },
      { turn: -30, tilt: -8 },
    ].map(viewText),
  ).toEqual([
    "Front",
    "30 degrees right",
    "45 degrees left",
    "Back",
    "Front, 15 degrees higher",
    "30 degrees left, 8 degrees lower",
  ]);
});
