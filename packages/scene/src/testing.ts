// For tests and tuning, not for products: the stage that is running, which the frame keeps to itself.
import type { StageHandle } from "./types";

let running: StageHandle | null = null;
const watchers = new Set<(stage: StageHandle | null) => void>();

/** Called with the running stage now and each time one starts, and with null when it stops. */
export function watchStage(watcher: (stage: StageHandle | null) => void) {
  watchers.add(watcher);
  watcher(running);
  return () => {
    watchers.delete(watcher);
  };
}

/** The frame's side of it. */
export function tellStage(stage: StageHandle | null) {
  running = stage;
  for (const watcher of watchers) watcher(stage);
}
