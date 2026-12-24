// @vitest-environment jsdom
// How long a toast stays, what it says and what it leaves alone. What needs a window (F6, the top layer, an open
// Dialog, a phone) is in example/kit/toast.kit.spec.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toast } from "../index";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has neither; nothing here is measured or animated.
  Element.prototype.getAnimations ??= () => [];
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Toast.Region />));
});
afterEach(() => {
  act(() => Toast.show.dismiss());
  pass(1000);
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const settle = async (ms = 0) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
// jsdom has no top layer, so the region is drawn at the end of the body.
const toasts = () => [
  ...document.querySelectorAll<HTMLElement>(".orr-toast:not([data-ending-style])"),
];
const titles = () =>
  toasts().map((t) => t.querySelector(".orr-toast__title")!.textContent);
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  )!;
const announcer = (kind: "" | "assertive") =>
  document.querySelector(`[data-ui-sdk-announcer="${kind}"]`)!;
/** Everything put in a live region from here on, in order. */
function hears(kind: "" | "assertive") {
  const heard: string[] = [];
  const el = announcer(kind);
  const set = Object.getOwnPropertyDescriptor(Node.prototype, "textContent")!;
  Object.defineProperty(el, "textContent", {
    configurable: true,
    get: () => set.get!.call(el),
    set: (text: string) => {
      if (text) heard.push(text);
      set.set!.call(el, text);
    },
  });
  return heard;
}
const undo = { label: "Undo", onAction: () => {} };

describe("how long a toast stays", () => {
  it.each([
    ["a plain one", () => Toast.show("Saved"), 5_000],
    ["one with an action", () => Toast.show("Archived", { action: undo }), 10_000],
    [
      "one with an action that went well",
      () => Toast.show.success("Archived", { action: undo }),
      10_000,
    ],
  ])("%s", (_, show, ms) => {
    act(() => void show());
    pass(ms - 100);
    expect(toasts()).toHaveLength(1);
    pass(200);
    expect(toasts()).toHaveLength(0);
  });

  it("a failure stays until dismissed, however it is shown", async () => {
    act(() => {
      Toast.show.error("Not saved", { action: undo });
      Toast.show("Payment failed", { tone: "negative" });
      Toast.show.promise(Promise.reject(new Error("x")), {
        loading: "Saving",
        success: "Saved",
        error: "Not saved either",
      });
    });
    await settle(3_600_000);
    expect(titles()).toEqual(["Not saved either", "Payment failed", "Not saved"]);
    act(() => button("Dismiss").click());
    expect(toasts()).toHaveLength(2);
  });

  it("the time stops under the pointer and with focus inside", () => {
    act(() => void Toast.show("Saved"));
    const region = document.querySelector(".orr-toasts")!;
    const fire = (type: string) =>
      act(() => void region.dispatchEvent(new MouseEvent(type)));
    pass(4_000);
    fire("pointerenter");
    pass(60_000);
    expect(toasts()).toHaveLength(1);
    fire("pointerleave");
    act(() => toasts()[0].focus());
    pass(60_000);
    expect(toasts()).toHaveLength(1);
  });

  it("the time stops while the tab is hidden", () => {
    act(() => void Toast.show("Saved"));
    const seen = vi.spyOn(document, "visibilityState", "get");
    seen.mockReturnValue("hidden");
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    pass(60_000);
    expect(toasts()).toHaveLength(1);
    seen.mockRestore();
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    pass(5_100);
    expect(toasts()).toHaveLength(0);
  });
});

describe("what a toast says", () => {
  it("is announced once, title and line, politely; a failure at once", () => {
    const [polite, assertive] = [hears(""), hears("assertive")];
    act(
      () => void Toast.show("Message archived", { description: "From Mae" }),
    );
    act(() => void Toast.show.error("Not saved"));
    pass(60_000);
    expect(polite).toEqual(["Message archived. From Mae"]);
    expect(assertive).toEqual(["Not saved"]);
    // Nothing the eye sees is a live region too, or it would be read twice.
    const region = document.querySelector(".orr-toasts")!;
    expect(region.closest("[aria-live]")).toBe(null);
    expect(
      region.querySelector("[aria-live], [role=status], [role=alert]"),
    ).toBe(null);
  });

  it("never moves focus", () => {
    const field = document.createElement("input");
    host.before(field);
    field.focus();
    act(() => {
      Toast.show("Saved");
      Toast.show.error("Not saved", { action: undo });
    });
    pass(1_000);
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it("a promise's toast waits, then says which, and keeps nothing from before", async () => {
    let done!: (n: number) => void;
    act(
      () =>
        void Toast.show.promise(new Promise<number>((r) => (done = r)), {
          loading: "Sending",
          success: (n) => `${n} sent`,
          error: "Not sent",
        }),
    );
    await settle(60_000);
    expect(titles()).toEqual(["Sending"]);
    expect(toasts()[0].dataset.tone).toBe("neutral");
    await act(async () => done(3));
    expect(titles()).toEqual(["3 sent"]);
    expect(toasts()[0].dataset.tone).toBe("positive");
    await settle(5_500);
    expect(toasts()).toHaveLength(0);
  });

  it("the same id replaces the toast, its line and action too", () => {
    act(() => {
      Toast.show("Archived", { id: "a", description: "One", action: undo });
      Toast.show("Moved back", { id: "a" });
    });
    expect(titles()).toEqual(["Moved back"]);
    expect(document.querySelector(".orr-toast__description")).toBe(null);
    expect(button("Undo")).toBe(undefined);
    pass(5_100);
    expect(toasts()).toHaveLength(0);
  });

  it("shows three at most, the newest first; a failure pushed out comes back", async () => {
    act(() => {
      Toast.show.error("Not saved");
      for (const n of [1, 2, 3]) Toast.show(`Saved ${n}`);
    });
    await settle(100);
    expect(titles()).toEqual(["Saved 3", "Saved 2", "Saved 1"]);
    await settle(5_100);
    expect(titles()).toEqual(["Not saved"]);
  });
});

describe("an action", () => {
  it("runs once and closes the toast; a slow one is busy and holds it open", async () => {
    let done!: () => void;
    const onAction = vi.fn(() => new Promise<void>((r) => (done = r)));
    act(
      () =>
        void Toast.show("Archived", { action: { label: "Undo", onAction } }),
    );
    act(() => button("Undo").click());
    act(() => button("Undo").click());
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(button("Undo").getAttribute("aria-busy")).toBe("true");
    await settle(60_000);
    expect(toasts()).toHaveLength(1);
    await act(async () => done());
    expect(toasts()).toHaveLength(0);
  });
});
