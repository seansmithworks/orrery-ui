import { useEffect } from "react";

// Nothing animates on a key press (Emil Kowalski's standards, which DESIGN.md adopts for everything but the morph).
// The pieces ask here instead of asking each product. "By key" means the last thing the person used was the keyboard,
// or something that presses for them, such as a screen reader or voice control, so it also covers a change that
// arrives a moment after the press.

/** On <html> while the keyboard was last used. springs.css reads it: every job's time becomes 0. */
const MARK = "orrStill";

let key = false;
let users = 0;
let listening: AbortController | null = null;
const waiting = new Set<() => void>();

/** True when what is changing now was asked for with the keyboard: go straight to the end state. */
export const byKey = () => key;

function used(byKeyboard: boolean) {
  key = byKeyboard;
  if (key) document.documentElement.dataset[MARK] = "";
  else delete document.documentElement.dataset[MARK];
}

/** A drag is the pointer's doing, whatever key is touched meanwhile. */
export const usedPointer = () => {
  if (key) used(false);
};

/** Runs once, the next time anything is pressed. Returns a function that forgets it. */
export function onNextPress(run: () => void): () => void {
  waiting.add(run);
  return () => void waiting.delete(run);
}

function pressed(byKeyboard: boolean) {
  used(byKeyboard);
  const runs = [...waiting];
  waiting.clear();
  for (const run of runs) run();
}

/** Every piece calls this. The first one mounted starts listening and the last one stops. */
export function usePresses() {
  useEffect(() => {
    if (users++ === 0) {
      listening = new AbortController();
      const options = { capture: true, signal: listening.signal };
      window.addEventListener("keydown", () => pressed(true), options);
      window.addEventListener("pointerdown", () => pressed(false), options);
      // A click with no pointer behind it. It comes after the keydown when there was one, so nothing is run twice.
      window.addEventListener(
        "click",
        (event) => {
          if (event.detail === 0) used(true);
        },
        options,
      );
    }
    return () => {
      if (--users > 0) return;
      listening?.abort();
      used(false);
      waiting.clear();
    };
  }, []);
}
