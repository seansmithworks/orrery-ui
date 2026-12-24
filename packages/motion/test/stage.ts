// The repo's virtual clock (example/play/virtual-clock.ts) under vitest: time moves only when a test says so, so a
// busy machine cannot change a result. Import this first and load everything else through `await import`, because
// Motion and React read the clock's functions when they load.
import type { ReactNode } from "react";

/** jsdom has no layout. Rows are this tall, stacked in order, and drawn where their transforms put them. */
export const ROW = 50;

const reduce = { on: false, listeners: new Set<() => void>() };

export async function stage() {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    // The clock patches Web Animations, which jsdom lacks. It only needs something to patch.
    Animation: class {
      pause() {}
      finish() {}
      cancel() {}
    },
    matchMedia: () => ({
      get matches() {
        return reduce.on;
      },
      addEventListener: (_: string, fn: () => void) => reduce.listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) =>
        reduce.listeners.delete(fn),
      addListener: () => {},
      removeListener: () => {},
    }),
  });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return boxOf(this);
  };
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    get: () => 400,
  });
  history.replaceState(null, "", "?stage=1&clock=1");
  const { installClock } = await import("../../../example/play/virtual-clock");
  installClock();
  // Without it Motion animates with its own frames, which the clock drives; with it, it would ask jsdom to.
  delete (Element.prototype as { animate?: unknown }).animate;
  const clock = window.__vistaClock!;

  let frames = 0;
  const request = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb) => {
    frames++;
    return request(cb);
  };

  const { act, StrictMode, createElement } = await import("react");
  const { createRoot } = await import("react-dom/client");

  /** Moves time on in 60Hz frames, calling `each` after every one. */
  const run = async (ms: number, each?: () => void) => {
    for (let t = 0; t < ms; t += 16) {
      await act(() => clock.tick(16));
      each?.();
    }
  };
  const mounted = new Set<() => Promise<void>>();
  const mount = async (node: ReactNode, { strict = false } = {}) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const render = (next: ReactNode) =>
      act(async () =>
        root.render(strict ? createElement(StrictMode, null, next) : next),
      );
    await render(node);
    const unmount = () =>
      act(async () => {
        mounted.delete(unmount);
        root.unmount();
        host.remove();
      });
    mounted.add(unmount);
    return { host, render, unmount };
  };
  const pointer = (
    type: string,
    target: EventTarget,
    at: { x?: number; y?: number },
  ) => {
    const event = new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      isPrimary: true,
      pointerId: 1,
      button: 0,
      clientX: at.x ?? 0,
      clientY: at.y ?? 0,
    });
    Object.defineProperty(event, "timeStamp", { value: clock.now() });
    return act(async () => void target.dispatchEvent(event));
  };
  return {
    act,
    clock,
    run,
    mount,
    pointer,
    key: (target: EventTarget, key: string) =>
      act(
        async () =>
          void target.dispatchEvent(
            new KeyboardEvent("keydown", {
              key,
              bubbles: true,
              cancelable: true,
            }),
          ),
      ),
    click: (target: HTMLElement) => act(async () => target.click()),
    setReduced: (on: boolean) =>
      act(async () => {
        reduce.on = on;
        for (const fn of [...reduce.listeners]) fn();
      }),
    reduceListeners: () => reduce.listeners.size,
    /** How many frames have been asked for since the page started. Flat means nothing is running. */
    framesAsked: () => frames,
    /** Takes everything down, whatever state a test left it in. */
    clear: async () => {
      for (const unmount of [...mounted]) await unmount();
    },
  };
}

const shiftOf = (el: Element, axis: "X" | "Y") =>
  Number(
    new RegExp(`translate${axis}\\((-?[\\d.e-]+)px\\)`).exec(
      (el as HTMLElement).style?.transform ?? "",
    )?.[1] ?? 0,
  );

function boxOf(el: Element): DOMRect {
  const li = el.closest("li") as HTMLElement | null;
  let y = 0;
  if (li?.parentElement) {
    const flow = [...li.parentElement.children].filter(
      (row) => (row as HTMLElement).style.position !== "absolute",
    );
    y =
      li.style.position === "absolute"
        ? parseFloat(li.style.top)
        : flow.indexOf(li) * ROW;
  }
  let x = 0;
  for (let up: Element | null = el; up; up = up.parentElement) {
    x += shiftOf(up, "X");
    y += shiftOf(up, "Y");
  }
  const height = el.tagName === "UL" ? el.children.length * ROW : ROW;
  return new DOMRect(x, y, 400, height);
}

/** The largest change from one reading to the next. */
export const biggestStep = (values: number[]) =>
  Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i])));
