// The adapter between Orrery's voice interface and whatever listens and speaks: a hosted model, an on-device one, or
// the scripted fake in scripted.ts. Types only. An engine sends events; the session (session.ts) turns them into states.

/** Why voice cannot go on. Each has its own words and a way forward (words.ts). */
export type VoiceProblem =
  | "denied"
  | "no-device"
  | "device-busy"
  | "insecure"
  | "engine";

/** push-to-talk hears the person only between press and release; hands-free hears them until muted. */
export type VoiceMode = "hands-free" | "push-to-talk";

export type VoiceEvent =
  /** The microphone is open to the person (hands-free: after opening, and after each reply). */
  | { type: "listening" }
  /**
   * The person's words, in full so far. `final` ends the phrase. A final phrase with no text says that nothing was
   * heard, and is the answer an engine owes to a release() with no words in it. A phrase dropped by discard(), by
   * muting or by a change of mode takes its id with it: the next phrase needs a new one.
   */
  | { type: "heard"; id: string; text: string; final: boolean }
  | { type: "thinking" }
  /** The reply's words, in full so far. */
  | { type: "reply"; id: string; text: string; final: boolean }
  /**
   * Playback of this reply began. Optional: send it again as playback goes on, with `heardChars`, the characters
   * spoken so far counting the word being said. The caption then follows the voice. Without it the caption shows the
   * newest two lines of the text, which may run ahead of the voice.
   */
  | { type: "speaking"; id: string; heardChars?: number }
  /** Playback of this reply finished. */
  | { type: "spoken"; id: string }
  /** The reply was cut off, by interrupt() or by the person talking over it, after this many characters were heard. */
  | { type: "interrupted"; id: string; heardChars: number }
  | { type: "problem"; problem: VoiceProblem; message?: string }
  /** The engine ended the session itself. Not sent in answer to close(). */
  | { type: "closed" };

export interface VoiceOpenOptions {
  mode: VoiceMode;
  speakReplies: boolean;
  /** Aborted when the person cancels. An engine whose microphone opens after that must let it go at once. */
  signal: AbortSignal;
}

export interface VoiceEngine {
  /** True when it cannot work offline; the interface then shows the offline state by itself. */
  needsNetwork: boolean;
  /**
   * Asks for the microphone and gets ready. Called only from a press. Resolves once the engine can hear; when it
   * cannot, sends a `problem`, or rejects, which reads as the `engine` problem.
   */
  open(options: VoiceOpenOptions): Promise<void>;
  /** Lets go of the microphone and stops any reply. Safe to call at any time, more than once. */
  close(): void;
  /** Switching to push-to-talk stops hearing until the next press(). */
  setMode(mode: VoiceMode): void;
  /** Hands-free only. Muting drops the phrase being spoken; a reply goes on. */
  setMuted(muted: boolean): void;
  /** From the next reply on; turning it off also silences the one being spoken, which keeps its text. */
  setSpeakReplies(on: boolean): void;
  /** Push-to-talk: the person starts talking. */
  press(): void;
  /** Push-to-talk: the person is done, and the turn is sent. */
  release(): void;
  /** Push-to-talk: drops the turn being spoken. Nothing is sent, and its id is not used again. */
  discard(): void;
  /** Stops the reply now. */
  interrupt(): void;
  subscribe(listener: (event: VoiceEvent) => void): () => void;
  /** 0 to 1. Read once per frame, never sent as an event, so the level never re-renders React. */
  level(who: "person" | "assistant"): number;
}
