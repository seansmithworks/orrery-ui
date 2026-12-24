"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { VoiceEngine, VoiceMode } from "./engine";
import {
  canStop,
  createVoiceController,
  statusOf,
  type VoiceController,
  type VoiceState,
  type VoiceStatus,
  type VoiceTurn,
} from "./session";

export type UseVoiceOptions = {
  /** What listens and speaks. Make it once and keep it, such as in useState(() => createEngine()). */
  engine: VoiceEngine;
  /** The mode it starts in; the person switches it in the bar. */
  mode?: VoiceMode;
  /** Whether replies are spoken from the start; the person switches it in the bar. Captions show either way. */
  speakReplies?: boolean;
  /** auto: a reply heard aloud is not also read by a screen reader. always: it is, for people who read braille. */
  announceReplies?: "auto" | "always";
};

type Actions = Pick<
  VoiceController,
  | "start"
  | "end"
  | "press"
  | "release"
  | "discard"
  | "stop"
  | "setMuted"
  | "setMode"
  | "setSpeakReplies"
  | "level"
>;

export type VoiceSession = VoiceState &
  Actions & {
    /** The one state to show, of nine. */
    status: VoiceStatus;
    /** There is a reply to stop. */
    canStop: boolean;
    /** The props a turn's Message takes. Its body is <Voice.Text turn={turn} />. */
    messageProps: (turn: VoiceTurn) => {
      role: "user" | "assistant";
      status: "streaming" | "done";
      copyText: string;
      "aria-live"?: "off";
    };
  };

/** A state and the actions on it as one object. useVoice makes it; a specimen can make a still one. */
export function toVoiceSession(
  state: VoiceState,
  actions: Actions,
  announceReplies: "auto" | "always" = "auto",
): VoiceSession {
  return {
    ...state,
    ...actions,
    status: statusOf(state),
    canStop: canStop(state),
    messageProps: (turn) => ({
      role: turn.role,
      status: turn.status === "streaming" ? "streaming" : "done",
      copyText: turn.text,
      ...(turn.aloud && announceReplies === "auto"
        ? { "aria-live": "off" as const }
        : {}),
    }),
  };
}

/**
 * One voice session on an engine, for Voice.Root. The microphone opens only when session.start() runs, from a
 * press, and is let go on End, on a problem, when the connection drops and when the component unmounts. After that,
 * start() does nothing.
 *
 * ```tsx
 * const [engine] = useState(() => createEngine());
 * const session = useVoice({ engine });
 * ```
 */
export function useVoice({
  engine,
  mode = "push-to-talk",
  speakReplies = false,
  announceReplies = "auto",
}: UseVoiceOptions): VoiceSession {
  const [first] = useState({ mode, speakReplies });
  const controller = useMemo(
    () => createVoiceController(engine, first),
    [engine, first],
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  useEffect(() => {
    const detach = controller.attach();
    const online = () => controller.setOnline(navigator.onLine);
    online();
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      detach();
    };
  }, [controller]);

  return useMemo(
    () => toVoiceSession(state, controller, announceReplies),
    [state, controller, announceReplies],
  );
}
