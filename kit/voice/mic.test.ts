// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { MicError, openMic, problemOf } from "./mic";
import { BAR_REACH, moveBars, settleBars, stepOf } from "./level";

const browser = (getUserMedia: unknown, secure = true) => {
  vi.stubGlobal("isSecureContext", secure);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: getUserMedia ? { getUserMedia } : undefined,
  });
};
afterEach(() => vi.unstubAllGlobals());

describe("openMic", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["NotFoundError", "no-device"],
    ["OverconstrainedError", "no-device"],
    ["NotReadableError", "device-busy"],
    ["TypeError", "engine"],
  ])("reads the browser's %s as %s", async (name, problem) => {
    browser(() => Promise.reject(new DOMException("", name)));
    const error = await openMic().catch((e) => e);
    expect(error).toBeInstanceOf(MicError);
    expect(problemOf(error)).toBe(problem);
  });

  it("does not ask on a page that is not secure", async () => {
    browser(undefined, false);
    await expect(openMic()).rejects.toMatchObject({ problem: "insecure" });
  });

  it("lets go of a microphone that opened after a cancel", async () => {
    const stop = vi.fn();
    browser(async () => ({ getTracks: () => [{ stop }] }));
    const cancel = new AbortController();
    cancel.abort();
    await expect(openMic({ signal: cancel.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it.each(["AudioContext", "createAnalyser", "createMediaStreamSource"])(
    "lets go of everything when %s fails after the person said yes",
    async (step) => {
      const stop = vi.fn();
      const close = vi.fn(async () => {});
      const fail = () => {
        throw new DOMException("", "NotSupportedError");
      };
      browser(async () => ({ getTracks: () => [{ stop }] }));
      vi.stubGlobal(
        "AudioContext",
        class {
          state = "suspended";
          close = close;
          constructor() {
            if (step === "AudioContext") fail();
          }
          createAnalyser = () => (step === "createAnalyser" ? fail() : {});
          createMediaStreamSource = fail;
        },
      );
      const error = await openMic().catch((e) => e);
      expect(error).toBeInstanceOf(MicError);
      expect(problemOf(error)).toBe("engine");
      expect(stop).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(step === "AudioContext" ? 0 : 1);
    },
  );
});

describe("the level", () => {
  it("rises from the middle out, faster than it falls, and settles", () => {
    const rest = BAR_REACH.map(() => 0);
    const up = moveBars(rest, 1, 16);
    expect(up[2]).toBeGreaterThan(0);
    expect([up[1], up[3]]).toEqual([0, 0]);
    let bars = rest;
    for (let i = 0; i < 60; i++) bars = moveBars(bars, 1, 16);
    expect(Math.min(...bars)).toBeGreaterThan(0.95);
    expect(1 - moveBars(bars, 0, 16)[2]).toBeLessThan(up[2]);
    for (let i = 0; i < 300; i++) bars = moveBars(bars, 0, 16);
    expect(Math.max(...bars)).toBeLessThan(0.005);
  });

  it("comes to rest within 300ms of the last sound, at any frame rate", () => {
    for (const frame of [8, 16, 33]) {
      let bars = BAR_REACH.map(() => 1);
      for (let t = 0; t < 300 - frame; t += frame) bars = settleBars(bars, frame);
      expect(bars, `${frame}ms frames`).toEqual(BAR_REACH.map(() => 0));
    }
  });

  it("has three steps", () => {
    expect([0, 0.3, 0.9].map(stepOf)).toEqual([0, 1, 2]);
  });
});
