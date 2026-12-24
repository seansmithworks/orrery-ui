// A fake engine that plays a written conversation, for demos and tests. No microphone, sound, network or randomness:
// the same script on the same clock sends the same events. What the person "says" is the script's next line.
import type {
  VoiceEngine,
  VoiceEvent,
  VoiceMode,
  VoiceProblem,
} from "./engine";

export type VoiceClock = {
  now(): number;
  /** Runs `fn` once after `ms`, and returns a way to cancel it. */
  after(ms: number, fn: () => void): () => void;
};

const realClock: VoiceClock = {
  now: () => performance.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

/** A clock that moves only when told to, so a test plays a conversation instantly. */
export function createManualClock(): VoiceClock & {
  advance(ms: number): void;
} {
  let time = 0;
  let jobs: { at: number; fn: () => void }[] = [];
  return {
    now: () => time,
    after(ms, fn) {
      const job = { at: time + ms, fn };
      jobs.push(job);
      return () => {
        jobs = jobs.filter((j) => j !== job);
      };
    },
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const next = jobs
          .filter((j) => j.at <= end)
          .sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        jobs = jobs.filter((j) => j !== next);
        time = next.at;
        next.fn();
      }
      time = end;
    },
  };
}

export type VoiceScript = {
  turns: {
    /** What the person says. */
    says: string;
    reply: string;
    /** Hands-free with spoken replies: the person talks over this reply once this many of its words were heard. */
    talkedOverAfter?: number;
  }[];
  /** What the browser answers when asked for the microphone. never: the prompt is left open. */
  permission?: "granted" | "never" | VoiceProblem;
  needsNetwork?: boolean;
};

// How the fake paces itself, in ms. Demo timing, not interface timing.
const PERMISSION = 500;
const PAUSE = 700;
const WORD = 190;
const THINK = 900;
// Text arrives twice as fast as the voice reads it, as it does from a real model, so a cut reply has an unheard part.
const TEXT_WORD = 110;

export function createScriptedEngine(
  script: VoiceScript,
  clock: VoiceClock = realClock,
): VoiceEngine {
  const listeners = new Set<(event: VoiceEvent) => void>();
  const emit = (event: VoiceEvent) => {
    for (const listener of [...listeners]) listener(event);
  };

  let isOpen = false;
  let mode: VoiceMode = "push-to-talk";
  let muted = false;
  let speakReplies = false;
  let index = 0;
  /** Each phrase has its own id, so a dropped one is never taken for the next. */
  let phrases = 0;
  let phrase = "0";
  let cancel = () => {};
  /** The phrase being heard: how many of its words so far. null when the person is not being heard. */
  let heard: number | null = null;
  let thinking = false;
  let reply: { id: string; words: string[]; aloud: boolean; tick: number } | null =
    null;

  const wait = (ms: number, fn: () => void) => {
    cancel();
    cancel = clock.after(ms, fn);
  };
  const quiet = () => {
    cancel();
    heard = null;
    thinking = false;
    reply = null;
  };
  const line = () => script.turns[index];
  const voiced = () => (reply ? Math.floor(reply.tick / 2) : 0);

  function hear(pause = PAUSE) {
    heard = 0;
    phrase = String(phrases++);
    const words = line()?.says.split(" ");
    if (!words) return;
    const next = () => {
      heard = (heard ?? 0) + 1;
      emit({
        type: "heard",
        id: phrase,
        text: words.slice(0, heard).join(" "),
        final: false,
      });
      if (heard < words.length) wait(WORD, next);
      else if (mode === "hands-free") wait(PAUSE, send);
    };
    wait(pause, next);
  }

  function send() {
    const turn = line();
    const id = phrase;
    quiet();
    index += 1;
    emit({ type: "heard", id, text: turn.says, final: true });
    emit({ type: "thinking" });
    thinking = true;
    wait(THINK, () => {
      thinking = false;
      reply = { id, words: turn.reply.split(" "), aloud: speakReplies, tick: 0 };
      answer(turn.talkedOverAfter);
    });
  }

  function answer(talkedOverAfter?: number) {
    if (!reply) return;
    reply.tick += 1;
    const { id, words, aloud, tick } = reply;
    if (tick <= words.length)
      emit({
        type: "reply",
        id,
        text: words.slice(0, tick).join(" "),
        final: tick === words.length,
      });
    // The first word starts at once, and each one takes two ticks.
    if (aloud && (tick === 1 || tick % 2 === 0))
      emit({
        type: "speaking",
        id,
        heardChars: words.slice(0, voiced() + 1).join(" ").length,
      });
    if (
      aloud &&
      mode === "hands-free" &&
      !muted &&
      talkedOverAfter !== undefined &&
      voiced() >= talkedOverAfter
    ) {
      cut();
      hear(0);
      return;
    }
    const over = aloud ? voiced() >= words.length : tick >= words.length;
    if (!over) wait(TEXT_WORD, () => answer(talkedOverAfter));
    else {
      quiet();
      if (aloud) emit({ type: "spoken", id });
      settle();
    }
  }

  /** Stops the reply and says how much of it was heard, and sends the rest of its text. */
  function cut() {
    if (!reply) return;
    const { id, words, aloud, tick } = reply;
    const heardWords = aloud ? voiced() : Math.min(tick, words.length);
    const kept = aloud ? words : words.slice(0, heardWords);
    quiet();
    emit({
      type: "interrupted",
      id,
      heardChars: words.slice(0, heardWords).join(" ").length,
    });
    emit({ type: "reply", id, text: kept.join(" "), final: true });
  }

  /** Between turns. */
  function settle() {
    if (mode !== "hands-free") return;
    emit({ type: "listening" });
    if (!muted) hear();
  }

  return {
    needsNetwork: script.needsNetwork ?? false,
    open(options) {
      ({ mode, speakReplies } = options);
      muted = false;
      const permission = script.permission ?? "granted";
      return new Promise<void>((resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          quiet();
          reject(new DOMException("Canceled", "AbortError"));
        });
        if (permission === "never") return;
        wait(PERMISSION, () => {
          if (permission !== "granted") {
            emit({ type: "problem", problem: permission });
            return;
          }
          isOpen = true;
          if (index >= script.turns.length) index = 0;
          resolve();
          if (mode === "hands-free") hear();
        });
      });
    },
    close() {
      isOpen = false;
      quiet();
    },
    setMode(next) {
      mode = next;
      muted = false;
      // A reply goes on; the new mode applies after it.
      if (!isOpen || thinking || reply) return;
      quiet();
      if (mode === "hands-free") hear();
    },
    setMuted(on) {
      muted = on;
      if (!isOpen || mode !== "hands-free") return;
      if (thinking || reply) return;
      if (on) quiet();
      else hear();
    },
    setSpeakReplies(on) {
      speakReplies = on;
      if (!on && reply?.aloud) reply.aloud = false;
    },
    press() {
      cut();
      hear(WORD);
    },
    release() {
      if (heard) send();
      else {
        quiet();
        emit({ type: "heard", id: phrase, text: "", final: true });
      }
    },
    discard: quiet,
    interrupt() {
      if (reply) cut();
      else quiet();
      if (mode === "hands-free" && !muted) hear();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    level(who) {
      const live =
        who === "person" ? !!heard : !!reply?.aloud && voiced() > 0;
      if (!live) return 0;
      // Two waves that never line up read as speech, and are the same on every run.
      const t = clock.now();
      return (
        0.25 + 0.45 * Math.sin(t / 130) ** 2 + 0.3 * Math.sin(t / 47) ** 2
      );
    },
  };
}
