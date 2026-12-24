// What the browser checks reach for: the running stage, to read its counters, and a way to take the scene down.
import type { StageHandle } from "../../packages/scene/src";
import { stageAt } from "../../packages/scene/src/testing";

export const hooks = window as {
  readonly __scene?: StageHandle | null;
  __showScene?: (shown: boolean) => void;
};
Object.defineProperty(hooks, "__scene", { get: () => stageAt(document.body) });
