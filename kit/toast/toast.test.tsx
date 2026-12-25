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
    // No action, no button but the one that closes it.
    expect(toasts()[0].querySelectorAll("button")).toHaveLength(1);
    await act(async () => done(3));
    expect(titles()).toEqual(["3 sent"]);
    expect(toasts()[0].dataset.tone).toBe("positive");
    await settle(5_500);
    expect(toasts()).toHaveLength(0);
  });

  describe("two promises under one id", () => {
    type End = "saved" | "failed";
    const run = () => {
      let end!: (how: End) => void;
      const promise = new Promise<void>((ok, no) => {
        end = (how) => (how === "saved" ? ok() : no(new Error("x")));
      });
      return { promise, end: (how: End) => act(async () => end(how)) };
    };
    const start = (name: string, promise: Promise<void>) =>
      act(
        () =>
          void Toast.show.promise(promise, {
            id: "save",
            loading: `Saving ${name}`,
            success: `${name} saved`,
            error: `${name} not saved`,
          }),
      );
    it.each<[string, ["one" | "two", End][], string[], string[]]>([
      // what settles, in order; what shows after the first; what is left a minute after both
      ["one saves, two saves", [["one", "saved"], ["two", "saved"]], ["Saving two"], []],
      ["two saves, one saves", [["two", "saved"], ["one", "saved"]], ["two saved"], []],
      ["one saves, two fails", [["one", "saved"], ["two", "failed"]], ["Saving two"], ["two not saved"]],
      ["two fails, one saves", [["two", "failed"], ["one", "saved"]], ["two not saved"], ["two not saved"]],
      ["one fails, two saves", [["one", "failed"], ["two", "saved"]], ["one not saved", "Saving two"], []],
      ["two saves, one fails", [["two", "saved"], ["one", "failed"]], ["two saved"], []],
      ["one fails, two fails", [["one", "failed"], ["two", "failed"]], ["one not saved", "Saving two"], ["one not saved", "two not saved"]],
      ["two fails, one fails", [["two", "failed"], ["one", "failed"]], ["two not saved"], ["one not saved", "two not saved"]],
    ])("%s", async (_, order, between, left) => {
      const runs = { one: run(), two: run() };
      start("one", runs.one.promise);
      start("two", runs.two.promise);
      expect(titles()).toEqual(["Saving two"]);
      await runs[order[0][0]].end(order[0][1]);
      expect(titles()).toEqual(between);
      // Longer than a success stays: one that settled must not take the other with it.
      if (between.includes("Saving two")) await settle(20_000);
      await runs[order[1][0]].end(order[1][1]);
      await settle(60_000);
      expect(titles()).toEqual(left);
    });
  });

  it("two failures in the same words are one toast", async () => {
    const said = { id: "save", loading: "Saving", success: "Saved", error: "Not saved" };
    act(() => {
      Toast.show.promise(Promise.reject(new Error("x")), said);
      Toast.show.promise(Promise.reject(new Error("x")), said);
    });
    await settle(1_000);
    expect(titles()).toEqual(["Not saved"]);
  });

  it("two ids that fail in the same words are two toasts, and so is one shown by hand", async () => {
    const retry = { a: vi.fn(), b: vi.fn(), hand: vi.fn() };
    act(() => {
      Toast.show.error("Upload failed", {
        action: { label: "Hand", onAction: retry.hand },
      });
      for (const id of ["a", "b"] as const)
        Toast.show.promise(Promise.reject(new Error("x")), {
          id,
          loading: `Uploading ${id}.pdf`,
          success: "",
          error: {
            message: "Upload failed",
            action: { label: `Retry ${id}`, onAction: retry[id] },
          },
        });
    });
    await settle(1_000);
    expect(titles()).toEqual(["Upload failed", "Upload failed", "Upload failed"]);
    for (const name of ["Retry a", "Retry b", "Hand"])
      act(() => button(name).click());
    for (const pressed of Object.values(retry))
      expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("an earlier failure with an action of its own stays when a later one under its id succeeds", async () => {
    let fail!: () => void;
    act(() => {
      Toast.show.promise(new Promise((_, no) => (fail = () => no(new Error("x")))), {
        id: "save",
        loading: "Saving",
        success: "",
        error: { message: "Not saved", action: undo },
      });
      Toast.show.promise(Promise.resolve(), {
        id: "save",
        loading: "Saving",
        success: "Saved",
        error: "",
      });
    });
    await act(async () => fail());
    await settle(60_000);
    expect(titles()).toEqual(["Not saved"]);
  });

  it("words that cannot be made never leave it waiting", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = () => {
      throw new Error("words");
    };
    act(() => {
      Toast.show.promise(Promise.resolve(), { loading: "Saving", success: broken, error: "" });
      Toast.show.promise(Promise.reject(new Error("x")), { loading: "Sending", success: "", error: broken });
    });
    await settle(60_000);
    expect(titles()).toEqual(["Sending"]);
    expect(toasts()[0].dataset.tone).toBe("negative");
    expect(toasts()[0].textContent).toContain("That did not work.");
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it("a failure shows after its waiting toast was dismissed, and when the work throws at once; a success stays closed", async () => {
    const said = { loading: "Saving", success: "Saved", error: "Not saved" };
    let fail!: (e: Error) => void;
    act(() => {
      Toast.show.promise(new Promise((_, no) => (fail = no)), said);
      Toast.show.dismiss();
    });
    await act(async () => fail(new Error("x")));
    expect(titles()).toEqual(["Not saved"]);
    act(() => {
      Toast.show.dismiss();
      Toast.show.promise(Promise.resolve(), said);
      Toast.show.dismiss();
    });
    await settle(1_000);
    expect(titles()).toEqual([]);
    act(() => {
      Toast.show.promise(() => {
        throw new Error("x");
      }, said);
    });
    await settle(100);
    expect(titles()).toEqual(["Not saved"]);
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

  it("one that fails says so, at once, and stays with its button", async () => {
    const heard = hears("assertive");
    let fail!: () => void;
    const onAction = () => new Promise((_, no) => (fail = () => no(new Error("x"))));
    act(() => void Toast.show("Archived", { action: { label: "Undo", onAction } }));
    act(() => button("Undo").click());
    await act(async () => fail());
    await settle(3_600_000);
    expect(titles()).toEqual(["Archived"]);
    expect(toasts()[0].dataset.tone).toBe("negative");
    expect(toasts()[0].textContent).toContain("That did not work.");
    expect(heard).toEqual(["Archived. That did not work."]);
    expect(button("Undo").getAttribute("aria-busy")).not.toBe("true");
  });

  it("one that fails after its toast was dismissed still says so", async () => {
    let fail!: () => void;
    const onAction = () => new Promise((_, no) => (fail = () => no(new Error("x"))));
    act(() => void Toast.show("Archived", { action: { label: "Undo", onAction } }));
    act(() => button("Undo").click());
    act(() => button("Dismiss").click());
    await settle(1_000);
    expect(titles()).toEqual([]);
    await act(async () => fail());
    expect(titles()).toEqual(["Archived"]);
  });

  it("one that shows its own id again leaves that toast open", async () => {
    const save = () =>
      Toast.show.promise(new Promise(() => {}), {
        id: "save",
        loading: "Saving",
        success: "",
        error: "",
      });
    act(
      () =>
        void Toast.show.error("Not saved", {
          id: "save",
          action: { label: "Try again", onAction: () => void save() },
        }),
    );
    act(() => button("Try again").click());
    await settle(60_000);
    expect(titles()).toEqual(["Saving"]);
  });
});

describe("two regions", () => {
  it("draw one, warn, and the second takes over when the first goes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const both = (first: boolean) =>
      act(() =>
        root.render(
          <>
            {first && <Toast.Region key="a" label="One" />}
            <Toast.Region key="b" label="Two" />
          </>,
        ),
      );
    both(true);
    act(() => void Toast.show.error("Not saved"));
    expect(titles()).toEqual(["Not saved"]);
    expect(document.querySelectorAll(".orr-toasts")).toHaveLength(1);
    expect(warn.mock.calls.flat().join()).toContain("Toast.Region is on the page twice");
    both(false);
    expect(document.querySelectorAll(".orr-toasts")).toHaveLength(1);
    expect(titles()).toEqual(["Not saved"]);
    warn.mockRestore();
  });
});

describe("focus after the last one closes", () => {
  it("goes back only to where it came from, not to a field F6 left long ago", async () => {
    const field = document.createElement("input");
    host.before(field);
    field.focus();
    act(() => void Toast.show.error("One"));
    act(() => toasts()[0].focus());
    act(() => button("Dismiss").click());
    expect(document.activeElement).toBe(field);
    pass(1_000);

    act(() => void Toast.show.error("Two"));
    act(() => field.blur());
    act(() => button("Dismiss").focus());
    act(() => button("Dismiss").click());
    await settle(1_000);
    expect(document.activeElement).toBe(document.body);
    // Focus left with it, so the next one's time runs.
    act(() => void Toast.show("Three"));
    await settle(5_200);
    expect(titles()).toEqual([]);
    field.remove();
  });
});
