// The stage: three.js, one canvas and one clock. Loaded only when a scene is near the screen.
import {
  Box3,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
} from "three";
import { DEFAULT_OPEN_SPRING, SNAP_SPRING } from "../../../src/motion";
import { createOutline } from "./outline";
import { cappedRatio, createGovernor, overBudget } from "./quality";
import { createSpring, type SpringShape } from "./spring";
import { createStudio } from "./studio";
import { nearest } from "./turn";
import type { StageHandle, StageOptions, StageStats } from "./types";

declare const process: { env: { NODE_ENV?: string } };

/** The lens poses are written for, in mm. */
const POSE_LENS = 50;
/** Half the height of 35mm film. */
const HALF_FILM = 12;
const UP = new Vector3(0, 1, 0);
/** The longest step a frame may take, so a slow frame is a slow move and never a jump. */
const LONGEST_STEP = 0.1;

export function createStage(options: StageOptions): StageHandle {
  const { host, setup, onReady, onLost, onRestored } = options;
  let { look, playing, visible, reduced } = options;

  const canvas = document.createElement("canvas");
  // Asked for here rather than by three.js, which logs an error when WebGL 2 is missing or refused.
  // A machine with no graphics card would draw it in software, seconds a frame: refused as well.
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) throw new Error("WebGL 2 is not available.");
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearAlpha(0);

  const scene = new Scene();
  const camera = new PerspectiveCamera();
  let dirty = true;
  let request = 0;
  const undo: (() => void)[] = [];

  function wake() {
    if (!request && visible && !document.hidden && !gone)
      request = requestAnimationFrame(tick);
  }
  function invalidate() {
    dirty = true;
    wake();
  }

  let gone = false;
  let subject: ReturnType<typeof setup>;
  let studio: ReturnType<typeof createStudio>;
  try {
    subject = setup({ scene, camera, look, invalidate });
    undo.push(() => subject.dispose());
    subject.frame?.(0);
    studio = createStudio(
      renderer,
      scene,
      new Box3().setFromObject(scene),
      look,
    );
    undo.push(() => studio.dispose());
  } catch (error) {
    release();
    throw error;
  }
  const outline = createOutline(scene);
  undo.push(() => outline.dispose());
  outline.relook(look);

  // ---- The camera: a pose and a turn, each on a dialed spring. UN-DIALED: which spring does which.
  const poseOf = (name: string) =>
    subject.poses[name] ?? Object.values(subject.poses)[0];
  const flat = (name: string) => {
    const { position, target } = poseOf(name);
    return [...position, ...target];
  };
  const pose = createSpring(
    DEFAULT_OPEN_SPRING as SpringShape,
    flat(options.pose),
  );
  const turn = createSpring(SNAP_SPRING as SpringShape, [options.turn]);
  const target = new Vector3();

  function aim() {
    const [x, y, z, tx, ty, tz] = pose.value;
    target.set(tx, ty, tz);
    // A longer lens stands further back by the same factor, so the subject keeps its size.
    camera.position
      .set(x - tx, y - ty, z - tz)
      .multiplyScalar(look.lens / POSE_LENS)
      .applyAxisAngle(UP, (-turn.value[0] * Math.PI) / 180)
      .add(target);
    camera.lookAt(target);
    const distance = camera.position.distanceTo(target);
    camera.near = distance / 20;
    camera.far = distance * 6;
    camera.fov = (2 * Math.atan(HALF_FILM / look.lens) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }

  // ---- Size
  const governor = createGovernor();
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setPixelRatio(cappedRatio(window.devicePixelRatio, governor.cap));
    renderer.setSize(width, height, false);
    outline.resize(width, height);
    camera.aspect = width / height;
    invalidate();
  }
  const sized = new ResizeObserver(resize);
  sized.observe(host);
  undo.push(() => sized.disconnect());

  // ---- One clock. It runs while something moves and stops when nothing does.
  let seconds = 0;
  let last = 0;
  let frames = 0;
  let cost = { calls: 0, triangles: 0 };

  function draw() {
    aim();
    renderer.render(scene, camera);
    frames++;
    dirty = false;
    cost = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
    if (frames !== 1) return;
    onReady();
    if (process.env.NODE_ENV !== "production") {
      // The outline is this frame's own doing, so it is not held against the product.
      const over = overBudget({
        calls: cost.calls - outline.cost.calls,
        triangles: cost.triangles - outline.cost.triangles,
      });
      if (over.length)
        console.warn(`[orrery scene] Over budget: ${over.join(", ")}.`);
    }
  }

  function tick(now: number) {
    request = 0;
    const gap = last ? now - last : 0;
    const step = Math.min(gap / 1000, LONGEST_STEP);
    const ambient = playing && !!subject.frame;
    if (ambient) {
      seconds += step;
      subject.frame!(seconds);
      const cap = governor.frame(gap, renderer.getPixelRatio());
      if (cap !== null) resize();
    }
    const moving = pose.moving || turn.moving;
    if (moving) {
      pose.advance(step);
      turn.advance(step);
    }
    if (ambient || moving || dirty) draw();
    if (ambient || pose.moving || turn.moving || dirty) {
      last = now;
      wake();
    } else rest();
  }
  function rest() {
    last = 0;
    governor.rest();
    cancelAnimationFrame(request);
    request = 0;
  }
  const seen = () => (document.hidden ? rest() : invalidate());
  document.addEventListener("visibilitychange", seen);
  undo.push(() => document.removeEventListener("visibilitychange", seen));

  // ---- A lost context: say so, and let it come back
  const lost = (event: Event) => {
    event.preventDefault();
    rest();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  undo.push(() => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
  });

  host.append(canvas);
  resize();

  function release() {
    gone = true;
    cancelAnimationFrame(request);
    for (const step of undo.reverse()) step();
    undo.length = 0;
    renderer.dispose();
    // Browsers keep about 16 contexts for a page and free a dropped one late. Give it back now.
    renderer.forceContextLoss();
    canvas.remove();
  }

  return {
    setPose(name) {
      if (reduced) pose.jump(flat(name));
      else pose.to(flat(name));
      invalidate();
    },
    setTurn(degrees, now = false) {
      const next = [nearest(turn.value[0], degrees)];
      if (now || reduced) turn.jump(next);
      else turn.to(next);
      invalidate();
    },
    setLook(next) {
      look = next;
      studio.relook(look);
      subject.relook?.(look);
      outline.relook(look);
      invalidate();
    },
    setPlaying(next) {
      playing = next;
      if (playing) wake();
    },
    setVisible(next) {
      visible = next;
      if (visible) invalidate();
      else rest();
    },
    setReduced(next) {
      reduced = next;
    },
    stats: (): StageStats => ({
      frames,
      ...cost,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      ratio: renderer.getPixelRatio(),
    }),
    dispose: release,
  };
}
