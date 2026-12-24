import type { PerspectiveCamera, Scene } from "three";
import type { SceneLook } from "./look";

export type Triple = [number, number, number];

/** Where the camera stands and what it looks at, written for a 50mm lens. */
export type Pose = { position: Triple; target: Triple; label: string };

/** What a product's scene file exports by default. It builds the subject and gives back its poses. */
export type SceneSetup = (stage: {
  scene: Scene;
  camera: PerspectiveCamera;
  look: SceneLook;
  /** Draw once more: something changed outside `frame`. */
  invalidate(): void;
}) => {
  poses: Record<string, Pose>;
  /** Ambient movement. `seconds` counts only the time the scene has been playing. */
  frame?(seconds: number): void;
  /** The brand or the mode changed. */
  relook?(look: SceneLook): void;
  dispose(): void;
};

export type StageStats = {
  /** Frames drawn since the scene started. */
  frames: number;
  /** For the last frame, shadows included. */
  calls: number;
  triangles: number;
  /** What the graphics card still holds. Both are 0 after `dispose`. */
  geometries: number;
  textures: number;
  /** Device pixels per CSS pixel in use. */
  ratio: number;
};

export type StageHandle = {
  setPose(name: string): void;
  setTurn(degrees: number, now?: boolean): void;
  setLook(look: SceneLook): void;
  setPlaying(playing: boolean): void;
  setVisible(visible: boolean): void;
  setReduced(reduced: boolean): void;
  stats(): StageStats;
  dispose(): void;
};

export type StageOptions = {
  /** The stage adds its canvas here and fills it. */
  host: HTMLElement;
  setup: SceneSetup;
  look: SceneLook;
  pose: string;
  turn: number;
  playing: boolean;
  visible: boolean;
  reduced: boolean;
  onReady(): void;
  /** The graphics context went away. */
  onLost(): void;
  /** It can be had again: start a new stage. */
  onRestored(): void;
};
