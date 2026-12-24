// The frame. It never imports three.js: the stage does, and it loads when a scene comes near the
// screen. A scene file takes its materials from "./materials", which loads with it.
export { Scene, type SceneProps } from "./Scene";
export { readLook, type SceneLook } from "./look";
export type {
  Pose,
  SceneSetup,
  StageHandle,
  StageStats,
  Triple,
} from "./types";
