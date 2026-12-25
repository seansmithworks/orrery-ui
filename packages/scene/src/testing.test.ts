import { expect, it } from "vitest";
import { stageAt, tellStage } from "./testing";
import type { StageHandle } from "./types";

/** Just enough of an element: it knows what is inside it. */
const element = (...inside: Element[]) => {
  const made = {
    contains: (other: Element) =>
      other === made || inside.some((child) => child.contains(other)),
  } as unknown as Element;
  return made;
};
const stage = () => ({}) as StageHandle;

it("keeps two scenes on one page apart", () => {
  const [first, second] = [element(), element()];
  const [left, right] = [element(first), element(second)];
  const [a, b] = [stage(), stage()];
  tellStage(first, a);
  tellStage(second, b);
  expect([stageAt(left), stageAt(right)]).toEqual([a, b]);
  expect(stageAt(right)).toBe(b);
  tellStage(first, null);
  expect(stageAt(left)).toBeNull();
  expect(stageAt(right)).toBe(b);
  tellStage(second, null);
  expect(stageAt(right)).toBeNull();
});
