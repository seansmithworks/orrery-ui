// For tests only: the stages that are running, which each frame keeps to itself.
import type { StageHandle } from "./types";

const running = new Map<Element, StageHandle>();

/** The running stage of the frame at, round or inside `element`. Null when it shows its poster. */
export function stageAt(element: Element): StageHandle | null {
  for (const [frame, stage] of running)
    if (frame.contains(element) || element.contains(frame)) return stage;
  return null;
}

/** The frame's side of it. */
export function tellStage(frame: Element, stage: StageHandle | null) {
  if (stage) running.set(frame, stage);
  else running.delete(frame);
}
