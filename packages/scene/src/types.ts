import type { PerspectiveCamera, Scene } from "three";
import type { SceneLook } from "./look";
import type { View } from "./turn-text";

export type Triple = [number, number, number];

/** Where the camera stands and what it looks at, written for a 50mm lens. */
export type Pose = {
  position: Triple;
  target: Triple;
  label: string;
};

/** What a product's scene file exports by default. It builds the subject and gives back its poses. */
export type SceneSetup = (stage: {
  scene: Scene;
  camera: PerspectiveCamera;
  look: SceneLook;
  /** Draw once more: something changed outside `frame`. */
  invalidate(): void;
}) => {
  poses: Record<string, Pose>;
  /** Movement of its own, which gets a Pause button. `seconds` counts only the time the scene has been playing. */
  frame?(seconds: number): void;
  /**
   * For parts that answer to the camera, such as an arm that steps out of a close view. Called for each frame drawn,
   * after `frame`. `share` says how far the camera is into a pose, 0 to 1, on the camera's own spring.
   */
  posed?(share: (pose: string) => number): void;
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
  /** The clock runs. False means nothing is drawn until something changes. */
  running: boolean;
};

export type StageHandle = {
  /** Move the camera to a pose, or, `now`, be there. Either way the view is square to it again. */
  setPose(name: string, now?: boolean): void;
  /** Turn and tilt to here at once, in degrees. */
  setView(turn: number, tilt: number): void;
  /** Take hold of the subject, even while it moves. Times are event times, in ms. */
  grab(time: number): void;
  /** Pixels from where it was grabbed. */
  drag(x: number, y: number, time: number): void;
  /** `thrown` keeps the speed of the hand. A canceled touch, or one that turns out to be a scroll, does not. */
  drop(time: number, thrown: boolean): void;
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
  view: View;
  playing: boolean;
  visible: boolean;
  reduced: boolean;
  /** The first frame is drawn. `moves`: the scene has a `frame`, so there is something to pause. */
  onReady(moves: boolean): void;
  /** The view moved, by hand or on its own. Called with each frame that shows it. */
  onView(view: View): void;
  /** The graphics context went away. */
  onLost(): void;
  /** It can be had again: start a new stage. */
  onRestored(): void;
};
