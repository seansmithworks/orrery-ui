// The page's "Use my microphone": the scripted conversation with a real microphone behind it. The browser really asks,
// every refusal is real, and the level is the person's own voice. The words still come from the script.
import {
  openMic,
  problemOf,
  type Mic,
  type VoiceEngine,
  type VoiceEvent,
  type VoiceMode,
} from "../../kit/voice";

export function withMicrophone(
  engine: VoiceEngine,
  wanted: () => boolean,
): VoiceEngine {
  const listeners = new Set<(event: VoiceEvent) => void>();
  let mic: Mic | null = null;
  const problem = (error: unknown) => {
    for (const listener of [...listeners])
      listener({ type: "problem", problem: problemOf(error) });
  };
  const close = () => {
    mic?.close();
    mic = null;
    engine.close();
  };
  // Push-to-talk hears nothing between presses.
  const hearAlways = (mode: VoiceMode) => mic?.setOn(mode === "hands-free");

  return {
    ...engine,
    async open(options) {
      if (wanted()) {
        try {
          const opened = await openMic({
            signal: options.signal,
            onLost: () => problem(new DOMException("", "NotFoundError")),
          });
          // Canceled since it opened: close() has already run, and nothing else would let go of it.
          if (options.signal.aborted) {
            opened.close();
            throw new DOMException("Canceled", "AbortError");
          }
          mic = opened;
        } catch (error) {
          if (options.signal.aborted) throw error;
          return problem(error);
        }
        hearAlways(options.mode);
      }
      await engine.open(options);
    },
    close,
    setMode(mode) {
      hearAlways(mode);
      engine.setMode(mode);
    },
    setMuted(muted) {
      mic?.setOn(!muted);
      engine.setMuted(muted);
    },
    press() {
      mic?.setOn(true);
      engine.press();
    },
    release() {
      mic?.setOn(false);
      engine.release();
    },
    discard() {
      mic?.setOn(false);
      engine.discard();
    },
    subscribe(listener) {
      listeners.add(listener);
      const off = engine.subscribe(listener);
      return () => {
        listeners.delete(listener);
        off();
      };
    },
    level: (who) =>
      who === "person" && mic ? mic.level() : engine.level(who),
  };
}
