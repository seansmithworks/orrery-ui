// The stage: three.js, one canvas and one clock. Loaded only when a scene is near the screen.
import {
  Box3,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  Spherical,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
} from "three";
import { DEFAULT_OPEN_SPRING } from "../../../src/motion";
import { createOutline } from "./outline";
import { cappedRatio, createGovernor, modelBytes, overBudget } from "./quality";
import { createSpring, type SpringShape } from "./spring";
import { createStudio } from "./studio";
import { createTurntable } from "./turn";
import type { StageHandle, StageOptions, StageStats } from "./types";

declare const process: { env: { NODE_ENV?: string } };

/** The lens poses are written for, in mm. */
const POSE_LENS = 50;
/** Half the height of 35mm film. */
const HALF_FILM = 12;
/** UN-DIALED: how low and how high the camera may stand, in degrees above the floor. */
const LOWEST = 3;
const HIGHEST = 84;
const DEGREE = Math.PI / 180;
/** The longest step a frame may take, so a slow frame is a slow move and never a jump. */
const LONGEST_STEP = 0.1;

type Steps = (() => void)[];
/** Takes down what was put up, last first, until `left` steps remain. */
function undoTo(steps: Steps, left: number) {
  while (steps.length > left) steps.pop()!();
}

export function createStage(options: StageOptions): StageHandle {
  // Each part of the stage says how to undo it as it is made, so a scene file that throws leaves nothing behind.
  const undo: Steps = [];
  try {
    return build(options, undo);
  } catch (error) {
    undoTo(undo, 0);
    throw error;
  }
}

function build(options: StageOptions, undo: Steps): StageHandle {
  const { host, setup, onReady, onView, onLost, onRestored } = options;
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
  undo.push(() => {
    renderer.dispose();
    // Browsers keep about 16 contexts for a page and free a dropped one late. Give it back now.
    renderer.forceContextLoss();
    canvas.remove();
  });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearAlpha(0);

  const scene = new Scene();
  const camera = new PerspectiveCamera();
  let dirty = true;
  let request = 0;

  function wake() {
    if (!request && visible && !document.hidden && !lost && !gone)
      request = requestAnimationFrame(tick);
  }
  function invalidate() {
    dirty = true;
    wake();
  }

  let gone = false;
  // The graphics context went away. Nothing can be drawn until a new stage has a new one.
  let lost = false;
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", onRestored);
  undo.push(() => {
    gone = true;
    cancelAnimationFrame(request);
    request = 0;
    canvas.removeEventListener("webglcontextlost", lose);
    canvas.removeEventListener("webglcontextrestored", onRestored);
  });
  // What stands in the context comes after this, and goes with it.
  const bare = undo.length;

  const subject = setup({ scene, camera, look, invalidate });
  undo.push(() => subject.dispose());
  subject.frame?.(0);
  subject.posed?.((name) => (name === options.pose ? 1 : 0));
  const studio = createStudio(
    renderer,
    scene,
    new Box3().setFromObject(scene),
    look,
  );
  undo.push(() => studio.dispose());
  const outline = createOutline(scene);
  undo.push(() => outline.dispose());
  outline.relook(look);

  // ---- The camera: a pose on a spring, seen from wherever the turntable stands. UN-DIALED: the pairing.
  const poseOf = (name: string) =>
    subject.poses[name] ?? Object.values(subject.poses)[0];
  // Where the camera stands, what it looks at, and its share of each pose, all on the one spring.
  const names = Object.keys(subject.poses);
  const flat = (name: string) => {
    const { position, target } = poseOf(name);
    return [...position, ...target, ...names.map((n) => (n === name ? 1 : 0))];
  };
  const share = (name: string) => pose.value[6 + names.indexOf(name)] ?? 0;
  const pose = createSpring(
    DEFAULT_OPEN_SPRING as SpringShape,
    flat(options.pose),
  );
  const table = createTurntable();
  function limit(name: string) {
    const { position, target } = poseOf(name);
    const [x, y, z] = position.map((v, i) => v - target[i]);
    const height = Math.atan2(y, Math.hypot(x, z)) / DEGREE;
    table.limit(Math.min(0, LOWEST - height), Math.max(0, HIGHEST - height));
  }
  limit(options.pose);
  table.set(options.view.turn, options.view.tilt);
  const target = new Vector3();
  const from = new Spherical();

  function aim() {
    const [x, y, z, tx, ty, tz] = pose.value;
    target.set(tx, ty, tz);
    from.setFromCartesianCoords(x - tx, y - ty, z - tz);
    from.theta -= table.turn * DEGREE;
    from.phi -= table.tilt * DEGREE;
    from.makeSafe();
    // A longer lens stands further back by the same factor, so the subject keeps its size.
    from.radius *= look.lens / POSE_LENS;
    camera.position.setFromSpherical(from).add(target);
    camera.lookAt(target);
    const distance = camera.position.distanceTo(target);
    camera.near = distance / 20;
    camera.far = distance * 6;
    camera.fov = (2 * Math.atan(HALF_FILM / look.lens) * 180) / Math.PI;
    camera.updateProjectionMatrix();
  }

  // ---- One clock. It runs while something moves and stops when nothing does.
  let seconds = 0;
  // How fast the ambient movement runs, 0 to 1. It gathers way and slows down; it never starts or stops dead.
  const pace = createSpring(DEFAULT_OPEN_SPRING as SpringShape, [0]);
  pace.to([playing ? 1 : 0]);
  let last = 0;
  let frames = 0;
  let cost = { calls: 0, triangles: 0 };

  function draw() {
    aim();
    subject.frame?.(seconds);
    subject.posed?.(share);
    renderer.render(scene, camera);
    frames++;
    dirty = false;
    cost = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
    if (frames === 1) onReady(!!subject.frame);
    if (process.env.NODE_ENV !== "production") judge();
  }

  // In development: say so when the scene costs more than it may, once for each limit and look.
  let peak = { calls: 0, triangles: 0 };
  const told = new Set<string>();
  function judge() {
    if (cost.calls <= peak.calls && cost.triangles <= peak.triangles) return;
    peak = cost;
    const models = modelBytes(
      performance.getEntriesByType("resource") as PerformanceResourceTiming[],
    );
    const over = overBudget({ ...cost, models }).filter(
      ({ what }) => !told.has(what),
    );
    if (!over.length) return;
    for (const { what } of over) told.add(what);
    console.warn(
      `[orrery scene] Over budget: ${over.map(({ words }) => words).join(", ")}.`,
    );
  }

  // ---- Size
  const governor = createGovernor();
  let drawnAt = "";
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height || lost) return;
    const ratio = cappedRatio(window.devicePixelRatio, governor.cap);
    const next = [width, height, ratio].join();
    if (next === drawnAt) return;
    drawnAt = next;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    studio.resize(width * ratio);
    outline.resize(width, height);
    camera.aspect = width / height;
    // A new size empties the canvas, so it is filled again before anyone can see that.
    if (frames) draw();
    else invalidate();
  }
  const sized = new ResizeObserver(resize);
  sized.observe(host);
  undo.push(() => sized.disconnect());

  function tick(now: number) {
    request = 0;
    const gap = last ? now - last : 0;
    const step = Math.min(gap / 1000, LONGEST_STEP);
    const ambient = !!subject.frame && (playing || pace.moving);
    if (ambient) {
      pace.advance(step);
      seconds += step * Math.max(0, pace.value[0]);
      dirty = true;
      if (governor.frame(gap, renderer.getPixelRatio()) !== null) resize();
    }
    if (pose.moving) {
      pose.advance(step);
      dirty = true;
    }
    if (table.moving) {
      table.advance(step);
      dirty = true;
    }
    if (dirty) {
      draw();
      onView({ turn: table.turn, tilt: table.tilt });
    }
    if (ambient || pose.moving || table.moving) {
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
  function lose(event: Event) {
    event.preventDefault();
    lost = true;
    rest();
    // Let go of everything now. Once the context is back, what it held before is not its own to delete.
    undoTo(undo, bare);
    onLost();
  }

  host.append(canvas);
  resize();

  return {
    setPose(name, now = false) {
      limit(name);
      if (now || reduced) {
        pose.jump(flat(name));
        table.set(0, 0);
      } else {
        pose.to(flat(name));
        table.home();
      }
      invalidate();
    },
    setView(turn, tilt) {
      table.set(turn, tilt);
      invalidate();
    },
    grab: table.grab,
    drag(x, y, time) {
      table.drag(x, y, time);
      invalidate();
    },
    drop(time, thrown) {
      table.drop(time, thrown);
      if (reduced) table.settle();
      invalidate();
    },
    setLook(next) {
      if (lost) return; // the next stage reads the look for itself
      look = next;
      studio.relook(look);
      subject.relook?.(look);
      outline.relook(look);
      peak = { calls: 0, triangles: 0 };
      told.clear();
      invalidate();
    },
    setPlaying(next) {
      playing = next;
      if (reduced) pace.jump([playing ? 1 : 0]);
      else pace.to([playing ? 1 : 0]);
      wake();
    },
    setVisible(next) {
      visible = next;
      if (visible) invalidate();
      else rest();
    },
    setReduced(next) {
      reduced = next;
      if (!reduced) return;
      // Whatever is on its way arrives now.
      pose.settle();
      table.settle();
      pace.settle();
      invalidate();
    },
    stats: (): StageStats => ({
      frames,
      ...cost,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      ratio: renderer.getPixelRatio(),
      running: request !== 0,
    }),
    dispose: () => undoTo(undo, 0),
  };
}
