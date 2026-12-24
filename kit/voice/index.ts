// Everything voice: the parts, the hook, the adapter's types, the session with no React, the scripted fake and the
// microphone helper. kit/index.ts exports only Voice, which carries the hook.
export {
  Voice,
  type VoiceBarProps,
  type VoiceButtonProps,
  type VoiceCaptionProps,
  type VoiceLevelProps,
  type VoiceRootProps,
  type VoiceTextProps,
} from "./Voice";
export {
  toVoiceSession,
  useVoice,
  type UseVoiceOptions,
  type VoiceSession,
} from "./useVoice";
export {
  createVoiceController,
  initialVoiceState,
  reduceVoice,
  statusOf,
  type VoiceAction,
  type VoiceController,
  type VoicePhase,
  type VoiceState,
  type VoiceStatus,
  type VoiceTurn,
} from "./session";
export type {
  VoiceEngine,
  VoiceEvent,
  VoiceMode,
  VoiceOpenOptions,
  VoiceProblem,
} from "./engine";
export {
  createManualClock,
  createScriptedEngine,
  type VoiceClock,
  type VoiceScript,
} from "./scripted";
export { MicError, openMic, problemOf, type Mic } from "./mic";
