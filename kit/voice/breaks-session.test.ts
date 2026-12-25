// @vitest-environment jsdom
// Ways a session, its engine or the microphone can fail. Each test here failed before the fix beside it, except the
// ones under "holds", which keep what already worked.
import { createElement, StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withMicrophone } from "../../example/voice/microphone";
import type { VoiceEngine, VoiceEvent } from "./engine";
import { openMic } from "./mic";
import { createManualClock, createScriptedEngine } from "./scripted";
import { createVoiceController, statusOf } from "./session";
import { useVoice, type VoiceSession } from "./useVoice";

const tick = () => new Promise((r) => setTimeout(r));

/** An engine that does nothing but record what it was asked. */
function silentEngine(over: Partial<VoiceEngine> = {}) {
  const calls: string[] = [];
  const listeners = new Set<(event: VoiceEvent) => void>();
  const log = (name: string) => () => void calls.push(name);
  const engine: VoiceEngine = {
    needsNetwork: true,
    open: async () => void calls.push("open"),
    close: log("close"),
    setMode: log("setMode"),
    setMuted: log("setMuted"),
    setSpeakReplies: log("setSpeakReplies"),
    press: log("press"),
    release: log("release"),
    discard: log("discard"),
    interrupt: log("interrupt"),
    subscribe: (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
    level: () => 0,
    ...over,
  };
  const send = (event: VoiceEvent) => [...listeners].forEach((fn) => fn(event));
  return { engine, calls, send, listeners };
}

/** A microphone in the browser: one track, and what became of it. */
function browserMic(closeContext: () => Promise<void> = async () => {}) {
  const track = Object.assign(new EventTarget(), {
    stop: vi.fn(),
    enabled: true,
  });
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [track] }));
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      close = closeContext;
      resume = () => Promise.reject(new DOMException("", "InvalidStateError"));
      createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: () => {} });
      createMediaStreamSource = () => ({ connect: () => {} });
    },
  );
  return { track, getUserMedia };
}

const thrown: (() => void)[] = [];
/** Errors the session reports instead of throwing at the engine. */
const holdReports = () => {
  thrown.length = 0;
  vi.stubGlobal("queueMicrotask", (fn: () => void) => void thrown.push(fn));
};
const boom = () => {
  throw new Error("boom");
};

afterEach(() => vi.unstubAllGlobals());

describe("letting go of the microphone", () => {
  it("a start after the component is gone opens nothing", async () => {
    const { engine, calls } = silentEngine();
    const voice = createVoiceController(engine);
    voice.attach()();
    voice.start();
    await tick();
    expect(calls).toEqual([]);
    expect(voice.getState().active).toBe(false);
    // StrictMode takes a component away and brings it back.
    voice.attach();
    voice.start();
    await tick();
    expect(voice.getState().open).toBe(true);
    voice.end();
  });

  it.each<VoiceEvent>([
    { type: "problem", problem: "no-device" },
    { type: "closed" },
  ])(
    "a listener that throws on %o does not keep the engine open",
    async (event) => {
      holdReports();
      const { engine, calls, send } = silentEngine();
      const voice = createVoiceController(engine);
      voice.attach();
      voice.start();
      await tick();
      voice.subscribe(boom);
      send(event);
      expect(calls).toEqual(["open", "close"]);
      // It is still reported.
      expect(thrown).toHaveLength(1);
      expect(thrown[0]).toThrow("boom");
    },
  );

  it("a listener that throws does not hide the change from the others", async () => {
    holdReports();
    const { engine } = silentEngine();
    const voice = createVoiceController(engine);
    voice.attach();
    const seen: string[] = [];
    voice.subscribe(boom);
    voice.subscribe(() => void seen.push(statusOf(voice.getState())));
    voice.start();
    await tick();
    expect(seen).toEqual(["asking", "idle"]);
    expect(voice.getState().problem).toBe(null);
    voice.end();
  });

  it("a cancel that lands as the microphone opens still lets go of it", async () => {
    const { track, getUserMedia } = browserMic();
    // Every moment between the browser's yes and the engine's start.
    for (let turns = 0; turns < 8; turns++) {
      track.stop.mockClear();
      const inner = silentEngine();
      const engine = withMicrophone(inner.engine, () => true);
      const cancel = new AbortController();
      let yes = () => {};
      getUserMedia.mockImplementationOnce(
        () => new Promise((r) => (yes = () => r({ getTracks: () => [track] }))),
      );
      const opened = engine
        .open({
          mode: "hands-free",
          speakReplies: false,
          signal: cancel.signal,
        })
        .catch(() => {});
      yes();
      for (let i = 0; i < turns; i++) await Promise.resolve();
      cancel.abort();
      engine.close();
      await opened;
      expect(track.stop, `${turns} turns later`).toHaveBeenCalled();
      expect(engine.level("person")).toBe(0);
    }
  });
});

describe("two that share one controller", () => {
  it("one leaving does not keep the other from starting", async () => {
    const { engine, calls } = silentEngine();
    const controller = createVoiceController(engine);
    const first = controller.attach();
    const second = controller.attach();
    first();
    controller.start();
    await tick();
    expect(calls.filter((call) => call === "open")).toHaveLength(1);
    second();
    controller.start();
    first();
    controller.start();
    await tick();
    expect(calls.filter((call) => call === "open")).toHaveLength(1);
    expect(controller.getState().active).toBe(false);
  });
});

describe("an engine that throws", () => {
  it("close: End still ends", async () => {
    const { engine } = silentEngine({ close: boom });
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    await tick();
    expect(() => voice.end()).not.toThrow();
    expect(voice.getState()).toMatchObject({ active: false, open: false });
  });

  it("close: another session can still start", async () => {
    const one = createVoiceController(silentEngine({ close: boom }).engine);
    one.attach();
    one.start();
    await tick();
    const next = silentEngine();
    const two = createVoiceController(next.engine);
    two.attach();
    expect(() => two.start()).not.toThrow();
    await tick();
    expect(two.getState().open).toBe(true);
    two.end();
  });

  it.each(["press", "release", "discard", "interrupt"] as const)(
    "%s: says voice stopped working and lets go, instead of waiting for ever",
    async (method) => {
      const { engine, calls } = silentEngine({ [method]: boom });
      const voice = createVoiceController(engine);
      voice.attach();
      voice.start();
      await tick();
      expect(() => {
        voice.press();
        if (method === "discard") voice.discard();
        else voice.release();
        voice.stop();
      }).not.toThrow();
      expect(voice.getState()).toMatchObject({
        problem: "engine",
        open: false,
        talking: false,
      });
      expect(calls.filter((c) => c === "close")).toHaveLength(1);
    },
  );

  it("setMuted, setMode, setSpeakReplies: the same", async () => {
    for (const [method, act] of [
      ["setMuted", (v) => v.setMuted(true)],
      ["setMode", (v) => v.setMode("push-to-talk")],
      ["setSpeakReplies", (v) => v.setSpeakReplies(true)],
    ] as [string, (v: ReturnType<typeof createVoiceController>) => void][]) {
      const { engine } = silentEngine({ [method]: boom });
      const voice = createVoiceController(engine, { mode: "hands-free" });
      voice.attach();
      voice.start();
      await tick();
      expect(() => act(voice), method).not.toThrow();
      expect(voice.getState().problem, method).toBe("engine");
    }
  });
});

describe("a listener that acts on what it sees", () => {
  it("starting again on a problem opens again", async () => {
    const { engine, calls, send } = silentEngine();
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    await tick();
    voice.subscribe(() => voice.getState().problem && voice.start());
    send({ type: "problem", problem: "engine" });
    await tick();
    expect(calls).toEqual(["open", "close", "open"]);
    expect(voice.getState().open).toBe(true);
    voice.end();
  });

  it("ending on a press does not press an engine that is closed", async () => {
    const { engine, calls } = silentEngine();
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    await tick();
    voice.subscribe(() => voice.getState().talking && voice.end());
    voice.press();
    expect(calls).toEqual(["open", "close"]);
  });
});

describe("openMic", () => {
  it("a microphone already let go is not reported as lost", async () => {
    const { track } = browserMic();
    const onLost = vi.fn();
    const mic = await openMic({ onLost });
    mic.close();
    track.dispatchEvent(new Event("ended"));
    expect(onLost).not.toHaveBeenCalled();
  });

  it("closing twice, or an audio context that will not close, is quiet", async () => {
    const loose = vi.fn();
    process.on("unhandledRejection", loose);
    const { track } = browserMic(() =>
      Promise.reject(new DOMException("", "InvalidStateError")),
    );
    const mic = await openMic();
    mic.close();
    mic.close();
    await tick();
    await tick();
    process.off("unhandledRejection", loose);
    expect(track.stop).toHaveBeenCalled();
    expect(loose).not.toHaveBeenCalled();
  });
});

describe("holds", () => {
  it("unplugged in the middle: says so and lets go", async () => {
    const { track } = browserMic();
    const inner = silentEngine();
    const voice = createVoiceController(
      withMicrophone(inner.engine, () => true),
    );
    voice.attach();
    voice.start();
    await tick();
    expect(voice.getState().open).toBe(true);
    track.dispatchEvent(new Event("ended"));
    expect(voice.getState()).toMatchObject({
      problem: "no-device",
      open: false,
    });
    expect(track.stop).toHaveBeenCalled();
  });

  it("End, then start at once: the first microphone is let go and the second stays", async () => {
    const first = browserMic();
    const second = Object.assign(new EventTarget(), {
      stop: vi.fn(),
      enabled: true,
    });
    const answers: ((s: unknown) => void)[] = [];
    first.getUserMedia.mockImplementation(
      () => new Promise((r) => answers.push(r as never)),
    );
    const voice = createVoiceController(
      withMicrophone(silentEngine().engine, () => true),
    );
    voice.attach();
    voice.start();
    voice.end();
    voice.start();
    voice.start();
    expect(answers).toHaveLength(2);
    answers[1]({ getTracks: () => [second] });
    await tick();
    answers[0]({ getTracks: () => [first.track] });
    await tick();
    expect([
      first.track.stop.mock.calls.length,
      second.stop.mock.calls.length,
    ]).toEqual([1, 0]);
    expect(voice.getState().open).toBe(true);
    voice.end();
    expect(second.stop).toHaveBeenCalled();
  });

  it("a flapping connection never opens the engine by itself", async () => {
    const { engine, calls } = silentEngine();
    const voice = createVoiceController(engine);
    voice.attach();
    voice.start();
    for (const online of [false, true, false, true]) voice.setOnline(online);
    await tick();
    expect(calls).toEqual(["open", "close"]);
    expect(voice.getState()).toMatchObject({ open: false, phase: "idle" });
  });

  it("the scripted engine leaves no timer behind when it is closed", async () => {
    const clock = createManualClock();
    const engine = createScriptedEngine(
      { turns: [{ says: "Any room?", reply: "Yes." }] },
      clock,
    );
    const seen = vi.fn();
    engine.subscribe(seen);
    const cancel = new AbortController();
    const opened = engine.open({
      mode: "hands-free",
      speakReplies: true,
      signal: cancel.signal,
    });
    opened.catch(() => {});
    clock.advance(1500);
    const count = seen.mock.calls.length;
    cancel.abort();
    engine.close();
    clock.advance(60_000);
    expect(seen).toHaveBeenCalledTimes(count);
  });

  const Probe = ({
    engine,
    out,
  }: {
    engine: VoiceEngine;
    out: (s: VoiceSession) => void;
  }) => {
    const session = useVoice({ engine });
    out(session);
    return createElement("i", null, session.status);
  };

  it("StrictMode: works after the double mount, and unmounting lets go", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const { engine, calls, listeners } = silentEngine();
    let session!: VoiceSession;
    const root = createRoot(document.createElement("div"));
    const probe = createElement(Probe, {
      engine,
      out: (s: VoiceSession) => void (session = s),
    });
    await act(async () => root.render(createElement(StrictMode, null, probe)));
    await act(async () => session.start());
    expect([session.open, listeners.size]).toEqual([true, 1]);
    await act(async () => root.unmount());
    expect([calls, listeners.size]).toEqual([["open", "close"], 0]);
  });

  it("renders on a server", () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("navigator", undefined);
    const html = renderToString(
      createElement(Probe, { engine: silentEngine().engine, out: () => {} }),
    );
    expect(html).toBe("<i>idle</i>");
  });
});
