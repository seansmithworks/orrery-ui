import { describe, expect, it } from "vitest";
import { yPosition } from "./geometry";

describe("yPosition", () => {
  it("runs top down over the domain", () => {
    expect(yPosition(0, [0, 10])).toBe(100);
    expect(yPosition(10, [0, 10])).toBe(0);
  });
  it("returns the vertical middle when the domain has no span", () => {
    expect(yPosition(5, [5, 5])).toBe(50);
  });
});
