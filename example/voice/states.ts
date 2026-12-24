// The nine states as still sessions, for the page's Show control, the sheet and the kit specimen. Each is reached
// through the real reducer, so a still can never show something a person could not see.
import {
  initialVoiceState,
  reduceVoice,
  toVoiceSession,
  type VoiceAction,
  type VoiceEvent,
  type VoiceSession,
  type VoiceStatus,
} from "../../kit/voice";

const event = (e: VoiceEvent): VoiceAction => ({ type: "engine", event: e });
const START: VoiceAction[] = [{ type: "start" }, { type: "opened" }];
const ASK: VoiceAction[] = [
  ...START,
  event({ type: "heard", id: "1", text: "Is there room on the Friday ferry?", final: true }),
  event({ type: "thinking" }),
];
const ANSWER: VoiceAction[] = [
  ...ASK,
  event({
    type: "reply",
    id: "1",
    text: "Yes, six places are left on the 9:40 crossing. Shall I hold two of them for you?",
    final: true,
  }),
  event({ type: "speaking", id: "1" }),
];

/** Reached hands-free with spoken replies, except idle, which is push-to-talk waiting for a press. */
const STEPS: Record<VoiceStatus, VoiceAction[]> = {
  idle: [{ type: "mode", mode: "push-to-talk" }, ...START],
  asking: [{ type: "start" }],
  listening: [
    ...START,
    event({ type: "heard", id: "1", text: "Is there room on the", final: false }),
  ],
  thinking: ASK,
  speaking: ANSWER,
  interrupted: [
    ...ANSWER,
    { type: "stop" },
    event({ type: "interrupted", id: "1", heardChars: 47 }),
  ],
  muted: [...START, { type: "mute", on: true }],
  error: [{ type: "start" }, event({ type: "problem", problem: "denied" })],
  offline: [...START, { type: "online", online: false }],
};

export const STATUSES = Object.keys(STEPS) as VoiceStatus[];

const nothing = () => {};
/** A session held in one state. Its controls do nothing, and its level is fixed. */
export function stillSession(status: VoiceStatus): VoiceSession {
  const start = initialVoiceState({
    needsNetwork: true,
    mode: "hands-free",
    speakReplies: true,
  });
  return toVoiceSession(STEPS[status].reduce(reduceVoice, start), {
    start: nothing,
    end: nothing,
    press: nothing,
    release: nothing,
    discard: nothing,
    stop: nothing,
    setMuted: nothing,
    setMode: nothing,
    setSpeakReplies: nothing,
    level: () => 0.7,
  });
}
