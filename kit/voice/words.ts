// Every word the voice parts show or announce. Pure: a state in, words out.
import type { VoiceProblem } from "./engine";
import {
  statusOf,
  type VoiceState,
  type VoiceStatus,
  type VoiceTurn,
} from "./session";

const PROBLEMS: Record<VoiceProblem, { title: string; detail: string }> = {
  denied: {
    title: "The microphone is blocked.",
    detail:
      "Allow it for this page in your browser's site settings, then try again.",
  },
  "no-device": {
    title: "No microphone was found.",
    detail: "Plug one in or turn it on, then try again.",
  },
  "device-busy": {
    title: "The microphone is in use.",
    detail: "Close the other app that is using it, then try again.",
  },
  insecure: {
    title: "The microphone needs a secure page.",
    detail: "Open this page at its https address, then try again.",
  },
  engine: {
    title: "Voice stopped working.",
    detail: "Nothing is being heard. Try again, or type instead.",
  },
};
const OFFLINE = {
  title: "You're offline. Voice needs a connection.",
  detail: "Press the microphone when it returns.",
};
const ASKING = "Allow the microphone in your browser.";
const HOW_TO_TALK =
  "Hold the microphone while you talk, or press once to start and again to send.";
const NOTES = { discarded: "Not sent.", "nothing-heard": "Nothing was heard." };

const STATUS: Record<VoiceStatus, string> = {
  offline: "Offline",
  error: "Voice is off",
  asking: "Waiting",
  interrupted: "Go ahead",
  speaking: "Speaking",
  thinking: "Thinking",
  muted: "Muted",
  listening: "Listening",
  idle: "Ready",
};

/** The state in a word or two, beside the level. */
export function statusWords(state: VoiceState): string {
  const status = statusOf(state);
  if (status === "thinking" && replyInProgress(state)) return "Replying";
  if (status === "listening" && state.hearing) return "Hearing you";
  return STATUS[status];
}

export type VoiceCaption =
  /** Words being heard or spoken. */
  | { kind: "speech"; who: VoiceTurn["role"]; text: string }
  /** What to do next. */
  | { kind: "hint"; text: string }
  /** What went wrong, and the way forward. */
  | { kind: "problem"; title: string; detail: string };

const lastTurn = (state: VoiceState) => state.turns[state.turns.length - 1];
/** The answer under way has words to show. */
const replyInProgress = (state: VoiceState) =>
  !!lastTurn(state)?.text && lastTurn(state).id === state.replyId;

/** The first `count` string units of a text, never ending inside a character such as an emoji. */
function upTo(text: string, count: number): string {
  let end = 0;
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    if (!(end + segment.length <= count)) break;
    end += segment.length;
  }
  return text.slice(0, end);
}

/** The last turn's words. While its voice reports how far it has got, only the words it has reached. */
const wordsOf = (state: VoiceState) => {
  const last = lastTurn(state);
  if (!last) return "";
  return last.id === state.speakingId && state.spokenChars !== null
    ? upTo(last.text, state.spokenChars)
    : last.text;
};

/** The line to show: the words being heard or spoken now, or what to do when there are none. */
export function captionOf(state: VoiceState): VoiceCaption {
  const hint = (text: string): VoiceCaption => ({ kind: "hint", text });
  const pushed = state.mode === "push-to-talk";
  const last = lastTurn(state);
  if (state.partial !== null && state.partial !== "")
    return { kind: "speech", who: "user", text: state.partial };
  switch (statusOf(state)) {
    case "offline":
      return { kind: "problem", ...OFFLINE };
    case "error": {
      const { title, detail } = PROBLEMS[state.problem ?? "engine"];
      return {
        kind: "problem",
        title: state.problemMessage ?? title,
        detail,
      };
    }
    case "asking":
      return hint(ASKING);
    case "thinking":
    case "speaking":
      // The question stays up while it is thought about, then the reply takes over. An older reply never shows.
      return wordsOf(state) &&
        (last.role === "user" || replyInProgress(state))
        ? { kind: "speech", who: last.role, text: wordsOf(state) }
        : hint("One moment.");
    case "interrupted":
      return hint(
        pushed
          ? "The reply stopped. Hold or press the microphone to talk."
          : "The reply stopped. Talk when you're ready.",
      );
    case "muted":
      return hint("You can't be heard until you turn mute off.");
    case "listening":
      return hint(
        pushed
          ? "Let go to send. After a single press, press again to send."
          : "Talk when you're ready. A pause sends it.",
      );
    case "idle":
      if (!state.open) return hint("Press the microphone to start.");
      return hint(
        state.note ? `${NOTES[state.note]} ${HOW_TO_TALK}` : HOW_TO_TALK,
      );
  }
}

/**
 * What the status region says next. Only changes the person has to know about: never each partial word, and never
 * thinking or speaking, which would talk over the reply.
 */
export function announcementFor(prev: VoiceState, next: VoiceState): string {
  const was = statusOf(prev);
  const now = statusOf(next);
  if (prev.active && !next.active) return "Voice ended.";
  if (!next.active) return next.announcement;
  if (now === was && prev.active && prev.note === next.note)
    return next.announcement;
  switch (now) {
    case "offline":
      return OFFLINE.title;
    case "error": {
      const caption = captionOf(next);
      return caption.kind === "problem"
        ? `${caption.title} ${caption.detail}`
        : "";
    }
    case "asking":
      return ASKING;
    case "listening":
    case "muted":
    case "interrupted":
      return `${STATUS[now]}.`;
    case "thinking":
    case "speaking":
      return "";
    case "idle":
      if (next.note) return NOTES[next.note];
      // Ready is news after a wait, and noise after every reply.
      return was === "asking" || was === "offline"
        ? `Ready. ${next.open ? HOW_TO_TALK : "Press the microphone to start."}`
        : "";
  }
}

/** A reply split where the person stopped hearing it. The second part is empty unless it was cut off. */
export function splitHeard(turn: VoiceTurn): [heard: string, unheard: string] {
  if (turn.status !== "interrupted" || turn.heardChars === null)
    return [turn.text, ""];
  const heard = upTo(turn.text, turn.heardChars);
  return [heard, turn.text.slice(heard.length)];
}
