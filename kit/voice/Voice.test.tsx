// @vitest-environment jsdom
import { act, Profiler, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "../composer/Composer";
import { Message } from "../message/Message";
import { Thread } from "../thread/Thread";
import { createManualClock, createScriptedEngine } from "./scripted";
import type { VoiceEngine } from "./engine";
import { useVoice, type UseVoiceOptions } from "./useVoice";
import { HOLD_MS, Voice } from "./Voice";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let clock: ReturnType<typeof createManualClock>;
let renders = 0;
let engine: VoiceEngine;
/** The page's own clock, which measures a hold. */
let pageTime = 0;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(performance, "now").mockImplementation(() => pageTime);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  clock = createManualClock();
  renders = 0;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Chat(options: Omit<UseVoiceOptions, "engine">) {
  const [made] = useState(() =>
    (engine = createScriptedEngine(
      {
        turns: [{ says: "Any room on Friday?", reply: "Yes, six places are left on Friday." }],
        needsNetwork: true,
      },
      clock,
    )),
  );
  const [draft, setDraft] = useState("Two seats");
  const session = useVoice({ engine: made, ...options });
  return (
    <Profiler id="root" onRender={() => renders++}>
      <Voice.Root session={session}>
        <Thread.Root>
          {session.turns.map((turn) => (
            <Message key={turn.id} {...session.messageProps(turn)}>
              <Voice.Text turn={turn} />
            </Message>
          ))}
        </Thread.Root>
        {session.active ? (
          <Voice.Bar />
        ) : (
          <Composer value={draft} onValueChange={setDraft} tools={<Voice.Button />} />
        )}
      </Voice.Root>
    </Profiler>
  );
}

const render = (options: Omit<UseVoiceOptions, "engine"> = {}) => act(() => root.render(<Chat {...options} />));
const button = (name: string) => {
  const found = [...host.querySelectorAll("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
};
const press = (name: string) =>
  act(() => {
    button(name).focus();
    button(name).click();
  });
const key = (type: "keydown" | "keyup", name: string, init: KeyboardEventInit = {}) =>
  act(() => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...init }),
    );
  });
const pass = (ms: number) =>
  act(async () => {
    clock.advance(ms);
    await Promise.resolve();
  });
const status = () => host.querySelector(".orr-voice-bar")?.getAttribute("data-status") ?? "none";
const said = () => host.querySelector('[role="status"].orr-voice__announcement')!.textContent;
const focused = () =>
  document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;
const start = async () => {
  press("Talk");
  await pass(500);
};

describe("Voice", () => {
  it("keyboard only: start, hold to talk, Stop, End, and focus is never lost", async () => {
    render();
    press("Talk");
    expect([status(), focused(), said()]).toEqual([
      "asking",
      "Talk",
      "Allow the microphone in your browser.",
    ]);
    await pass(500);
    expect(status()).toBe("idle");

    key("keydown", " ");
    key("keydown", " ", { repeat: true });
    await pass(900);
    expect(status()).toBe("listening");
    expect(button("Talk").getAttribute("aria-pressed")).toBe("true");
    pageTime += 900;
    key("keyup", " ");
    expect(status()).toBe("thinking");
    act(() => button("Stop").focus());
    await pass(1100);
    act(() => button("Stop").click());
    expect([status(), focused()]).toEqual(["interrupted", "Talk"]);
    expect(host.querySelector(".orr-voice-text__note")?.textContent).toBe(" Interrupted");

    press("End");
    expect([status(), focused(), said()]).toEqual(["none", "Talk", "Voice ended."]);
    expect(host.querySelectorAll(".orr-message")).toHaveLength(2);
  });

  it("a tap keeps the turn open and the next one sends it", async () => {
    render();
    await start();
    key("keydown", "Enter");
    pageTime += HOLD_MS - 1;
    key("keyup", "Enter");
    await pass(900);
    expect(status()).toBe("listening");
    key("keydown", "Enter");
    pageTime += 20;
    key("keyup", "Enter");
    expect(status()).toBe("thinking");
  });

  it("Escape drops a turn first, then ends the session", async () => {
    render();
    await start();
    key("keydown", " ");
    await pass(900);
    key("keydown", "Escape");
    expect([status(), said()]).toEqual(["idle", "Not sent."]);
    pageTime += 900;
    key("keyup", " ");
    expect(status()).toBe("idle");
    key("keydown", "Escape");
    expect([status(), focused()]).toEqual(["none", "Talk"]);
  });

  it("losing focus during a hold drops the turn", async () => {
    render();
    await start();
    key("keydown", " ");
    await pass(900);
    act(() => button("End").focus());
    expect([status(), said()]).toEqual(["idle", "Not sent."]);
    await pass(5000);
    expect(host.querySelectorAll(".orr-message")).toHaveLength(0);
  });

  const pointer = (type: string) =>
    act(() => void button("Talk").dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })));

  it("a hold the system takes away drops the turn, and one that is let go sends it", async () => {
    render();
    await start();
    // A pointer made up by a test cannot be captured.
    button("Talk").setPointerCapture = () => {};
    const release = vi.spyOn(engine, "release");
    const discard = vi.spyOn(engine, "discard");
    for (const [type, state, sent, dropped] of [
      ["pointercancel", "idle", 0, 1],
      ["pointerup", "thinking", 1, 1],
    ] as const) {
      pointer("pointerdown");
      await pass(900);
      expect(status()).toBe("listening");
      pageTime += 900;
      pointer(type);
      expect([status(), release.mock.calls.length, discard.mock.calls.length]).toEqual([state, sent, dropped]);
    }
  });

  it("unmounting closes the engine", async () => {
    render({ mode: "hands-free" });
    await start();
    const close = vi.spyOn(engine, "close");
    act(() => root.render(null));
    expect(close).toHaveBeenCalledTimes(1);
  });

  const blurred = () => act(() => (document.activeElement as HTMLElement).blur());
  it.each<[string, () => void, string | null]>([
    ["moved focus away", blurred, null],
    [
      "pressed elsewhere, in Safari, where the pressed button never had focus",
      () => {
        blurred();
        act(() => button("Mute").click());
        act(() => void document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
      },
      null,
    ],
    [
      "only switched windows",
      () => act(() => void document.activeElement!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))),
      "Type instead",
    ],
  ])("when the parts swap, focus for someone who %s", async (_, leave, lands) => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    render({ mode: "hands-free" });
    await start();
    expect(focused()).toBe("Mute");
    leave();
    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(status()).toBe("offline");
    if (lands) expect(focused()).toBe(lands);
    else expect(document.activeElement).toBe(document.body);
  });

  it("a click with no pointer or key, as a screen reader sends, taps", async () => {
    render();
    await start();
    press("Talk");
    await pass(900);
    expect(status()).toBe("listening");
    press("Talk");
    expect(status()).toBe("thinking");
  });

  it("hands-free: Mute is a pressed button and a word", async () => {
    render({ mode: "hands-free" });
    await start();
    expect([status(), said()]).toEqual(["listening", "Listening."]);
    press("Mute");
    expect([status(), said(), button("Mute").getAttribute("aria-pressed")]).toEqual(["muted", "Muted.", "true"]);
    expect(host.querySelector(".orr-voice-bar__status")!.textContent).toBe("Muted");
    press("Mute");
    expect(status()).toBe("listening");
  });

  it("muting during a reply crosses the microphone out while the reply goes on", async () => {
    render({ mode: "hands-free", speakReplies: true });
    await start();
    for (let i = 0; i < 40 && status() !== "speaking"; i++) await pass(100);
    const strokes = () => button("Mute").querySelectorAll("path").length;
    const before = strokes();
    press("Mute");
    expect([status(), strokes() - before]).toEqual(["speaking", 1]);
  });

  it("losing the connection keeps focus, and Type instead goes to the text box with its draft", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const change = (on: boolean) => {
      online.mockReturnValue(on);
      act(() => void window.dispatchEvent(new Event(on ? "online" : "offline")));
    };
    render();
    await start();
    change(false);
    expect([status(), focused(), said()]).toEqual([
      "offline",
      "Type instead",
      "You're offline. Voice needs a connection.",
    ]);
    change(true);
    expect([status(), focused()]).toEqual(["idle", "Talk"]);
    // Its return opened nothing: the button starts again.
    press("Talk");
    expect(status()).toBe("asking");
    change(false);
    press("Type instead");
    expect(status()).toBe("none");
    expect(document.activeElement).toBe(host.querySelector("textarea"));
    expect(host.querySelector("textarea")!.value).toBe("Two seats");
  });

  it("a finished phrase is announced once by the Thread; the caption is never live", async () => {
    render();
    await start();
    key("keydown", " ");
    for (let i = 0; i < 4; i++) {
      await pass(190);
      expect(said()).toBe("Listening.");
      expect(host.querySelectorAll('[role="log"] .orr-message')).toHaveLength(0);
    }
    const caption = host.querySelector(".orr-voice-caption")!;
    expect(caption.textContent).toBe("Any room on Friday?");
    expect(caption.closest("[aria-live], [role=status], [role=log], [role=alert]")).toBeNull();
    pageTime += 900;
    key("keyup", " ");
    expect(host.querySelectorAll('[role="log"] .orr-message')).toHaveLength(1);
  });

  it.each([
    [{ speakReplies: true }, "off"],
    [{ speakReplies: true, announceReplies: "always" as const }, null],
    [{}, null],
  ])("the reply's Message with %j has aria-live %s", async (options, live) => {
    render(options);
    await start();
    key("keydown", " ");
    await pass(900);
    pageTime += 900;
    key("keyup", " ");
    await pass(1200);
    const [mine, theirs] = host.querySelectorAll(".orr-message");
    expect(mine.getAttribute("aria-live")).toBeNull();
    expect(theirs.getAttribute("aria-live")).toBe(live);
  });

  it("the level moves without rendering React", async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => frames.push(fn));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    render();
    await start();
    key("keydown", " ");
    await pass(900);
    frames.splice(0, frames.length - 1);
    const before = renders;
    const seen = new Set<string>();
    for (let i = 0; i < 600; i++) {
      pageTime += 16;
      clock.advance(16);
      frames.shift()!(pageTime);
      seen.add(host.querySelector<HTMLElement>(".orr-voice-level__bar")!.style.getPropertyValue("--orr-voice-level"));
    }
    expect(seen.size).toBeGreaterThan(50);
    expect(renders).toBe(before);
  });
});
