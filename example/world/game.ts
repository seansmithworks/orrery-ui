// The planetoid scene. Loaded lazily by main.tsx, so three.js stays out of the first bundle.
// The scene owns no UI: it reports what happens through GameEvents and takes settings through
// the returned Game. Its palette is greys only, like the kit's neutral brand: the glimmers are
// the one light thing in the world.
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  BufferGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Timer,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLIMMER_COUNT } from "./content";

export type Quality = "low" | "balanced" | "high";

export type GameOptions = {
  quality: Quality;
  dayCycle: boolean;
  sway: boolean;
};

export type GameEvents = {
  /** A glimmer was picked up. `found` is how many are held now. */
  onCollect(index: number, found: number): void;
  /** True when the player stands on the lit side of the planetoid. */
  onDaylight(isDay: boolean): void;
  /** The player moved for the first time this run. */
  onFirstMove(): void;
};

export type Game = {
  setPaused(paused: boolean): void;
  setOptions(options: Partial<GameOptions>): void;
  restart(): void;
  /** Test hook: put the player on a glimmer so the next frame picks it up. */
  debugGoTo(index: number): void;
  /** Frame-to-frame times in ms since the last call, oldest first. */
  takeFrameTimes(): number[];
  dispose(): void;
};

const R = 10; // planetoid radius
const WALK = 3.2; // surface units per second
const RUN = 5.6;
const TURN = 2.2; // radians per second
const PICKUP = 0.11; // radians of arc: about 1.1 units on the surface
const DAY_SECONDS = 150; // one full sun orbit

// Scene greys. Day sky sits near the light page, night sky on the dark page, so the kit's two
// modes and the world read as one.
const SKY_DAY = new Color("#dcdce0");
const SKY_NIGHT = new Color("#0b0b0c");
const GROUND_LOW = new Color("#4a4a50");
const GROUND_HIGH = new Color("#a4a4aa");

const UP = new Vector3(0, 1, 0);

/** Seeded PRNG, so every run places the world the same way. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Terrain height as a fraction of R, for a unit direction. */
function terrain(d: Vector3) {
  return (
    0.045 *
      Math.sin(3.1 * d.x + 1.3) *
      Math.sin(2.7 * d.y + 0.4) *
      Math.sin(3.3 * d.z + 2.1) *
      2 +
    0.018 * Math.sin(7.3 * d.x + 0.7) * Math.sin(6.1 * d.z + 1.9) +
    0.012 * Math.sin(9.7 * d.y + 2.6) * Math.sin(8.3 * d.x + 0.2)
  );
}
const surfaceRadius = (d: Vector3) => R * (1 + terrain(d));

function randomDir(rand: () => number) {
  const u = rand() * 2 - 1;
  const a = rand() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return new Vector3(s * Math.cos(a), u, s * Math.sin(a));
}

/** Six spots spread over the sphere, none near the start (the north pole). */
function glimmerDirs(rand: () => number) {
  const dirs: Vector3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < GLIMMER_COUNT; i++) {
    const y = 0.55 - (i / (GLIMMER_COUNT - 1)) * 1.4; // from mid north to deep south
    const r = Math.sqrt(1 - y * y);
    const a = i * golden + rand() * 0.4;
    dirs.push(new Vector3(r * Math.cos(a), y, r * Math.sin(a)).normalize());
  }
  return dirs;
}

export function createGame(
  canvas: HTMLCanvasElement,
  initial: GameOptions,
  events: GameEvents,
): Game {
  let options = { ...initial };
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = SKY_DAY.clone();
  scene.fog = new Fog(SKY_DAY.clone(), 22, 70);

  const camera = new PerspectiveCamera(55, 1, 0.1, 400);

  // Light: a sun that orbits the planetoid, a hemisphere fill, and a dim moonlight fill.
  const sun = new DirectionalLight(0xffffff, 2);
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -14;
  sc.right = 14;
  sc.top = 14;
  sc.bottom = -14;
  sc.near = 1;
  sc.far = 70;
  scene.add(sun, sun.target);
  const fill = new HemisphereLight(0xffffff, 0x3a3a40, 0.7);
  scene.add(fill);

  const rand = mulberry32(7);

  // ---- Planetoid
  const groundGeo = new IcosahedronGeometry(R, 36);
  const pos = groundGeo.getAttribute("position") as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const v = new Vector3();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const h = terrain(v);
    v.multiplyScalar(R * (1 + h));
    pos.setXYZ(i, v.x, v.y, v.z);
    c.copy(GROUND_LOW).lerp(
      GROUND_HIGH,
      Math.min(1, Math.max(0, (h + 0.06) / 0.14)),
    );
    colors.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute("color", new Float32BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new Mesh(
    groundGeo,
    new MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
    }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  // A still, dark sea in the low ground.
  const sea = new Mesh(
    new SphereGeometry(R * 0.985, 64, 48),
    new MeshStandardMaterial({
      color: "#5a5a60",
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  sea.receiveShadow = true;
  scene.add(sea);

  // ---- Props, instanced. Placed on dry ground, away from the start.
  const place = (
    mesh: InstancedMesh,
    count: number,
    scaleFor: () => Vector3,
    lift = 0,
  ) => {
    const m = new Matrix4();
    const q = new Quaternion();
    const spin = new Quaternion();
    let n = 0;
    let guard = 0;
    while (n < count && guard++ < count * 40) {
      const d = randomDir(rand);
      if (terrain(d) < -0.012 || d.y > 0.97) continue;
      q.setFromUnitVectors(UP, d);
      spin.setFromAxisAngle(UP, rand() * Math.PI * 2);
      q.multiply(spin);
      const s = scaleFor();
      m.compose(d.clone().multiplyScalar(surfaceRadius(d) + lift * s.y), q, s);
      mesh.setMatrixAt(n++, m);
    }
    mesh.count = n;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return n;
  };

  const MAX_TREES = 140;
  const treeGeo = new ConeGeometry(0.22, 0.95, 6);
  treeGeo.translate(0, 0.45, 0);
  const trees = new InstancedMesh(
    treeGeo,
    new MeshStandardMaterial({
      color: "#34343a",
      flatShading: true,
      roughness: 0.9,
    }),
    MAX_TREES,
  );
  const treesPlaced = place(trees, MAX_TREES, () => {
    const s = 0.6 + rand() * 0.6;
    return new Vector3(s, s * (0.9 + rand() * 0.6), s);
  });

  const stoneGeo = new DodecahedronGeometry(0.5, 0);
  stoneGeo.translate(0, 0.35, 0);
  const stones = new InstancedMesh(
    stoneGeo,
    new MeshStandardMaterial({
      color: "#a9a9ae",
      flatShading: true,
      roughness: 0.8,
    }),
    40,
  );
  place(stones, 40, () => {
    const s = 0.35 + rand() * 0.6;
    return new Vector3(s, s * (1 + rand() * 1.2), s);
  });

  // Landmark arches: half rings standing on the ground, like pieces of an orrery left out.
  const arcGeo = new TorusGeometry(1.6, 0.09, 8, 40, Math.PI);
  // The rings light up once every glimmer is found: the win, shown in the world.
  const arcMat = new MeshStandardMaterial({
    color: "#e4e4e8",
    roughness: 0.4,
    metalness: 0.3,
    emissive: "#ffffff",
    emissiveIntensity: 0,
  });
  const arcs = new InstancedMesh(
    arcGeo,
    arcMat,
    6,
  );
  place(arcs, 6, () => new Vector3(1, 1, 1), -0.05);

  // ---- Sky: stars and a moon.
  const starPos = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    const d = randomDir(rand).multiplyScalar(150 + rand() * 40);
    starPos.set([d.x, d.y, d.z], i * 3);
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute("position", new Float32BufferAttribute(starPos, 3));
  const starMat = new PointsMaterial({
    color: 0xffffff,
    size: 1.6,
    sizeAttenuation: false,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const stars = new Points(starGeo, starMat);
  scene.add(stars);

  const moon = new Mesh(
    new SphereGeometry(1.1, 24, 16),
    new MeshStandardMaterial({
      color: "#c8c8cc",
      roughness: 1,
      flatShading: true,
    }),
  );
  scene.add(moon);

  // ---- Glimmers: a white crystal on a faint beam, so each can be found from afar.
  const crystalGeo = new OctahedronGeometry(0.32, 0);
  const crystalMat = new MeshBasicMaterial({ color: 0xffffff });
  const beamGeo = new CylinderGeometry(0.05, 0.05, 14, 6, 1, true);
  beamGeo.translate(0, 7, 0);
  const beamMat = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const glimmers = glimmerDirs(rand).map((dir) => {
    const g = new Group();
    g.quaternion.setFromUnitVectors(UP, dir);
    g.position
      .copy(dir)
      .multiplyScalar(Math.max(surfaceRadius(dir), R * 0.985) + 0.9);
    const crystal = new Mesh(crystalGeo, crystalMat);
    const beam = new Mesh(beamGeo, beamMat);
    g.add(crystal, beam);
    scene.add(g);
    return { dir, group: g, crystal, found: false, fade: 1 };
  });

  // ---- The player: a small orrery. A body, a tilted ring, and a moonlet riding the ring.
  const player = new Group();
  const body = new Mesh(
    new SphereGeometry(0.34, 24, 16),
    new MeshStandardMaterial({
      color: "#f2f2f4",
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  body.castShadow = true;
  const ringPivot = new Group();
  ringPivot.rotation.set(Math.PI / 2 + 0.5, 0, 0.25);
  const ring = new Mesh(
    new TorusGeometry(0.62, 0.035, 8, 48),
    new MeshStandardMaterial({
      color: "#1d1d1f",
      roughness: 0.5,
      metalness: 0.4,
    }),
  );
  ring.castShadow = true;
  const moonlet = new Mesh(new SphereGeometry(0.09, 12, 8), crystalMat);
  moonlet.position.set(0.62, 0, 0);
  ringPivot.add(ring, moonlet);
  body.position.y = 0.55;
  ringPivot.position.y = 0.55;
  player.add(body, ringPivot);
  scene.add(player);

  // ---- State
  const p = new Vector3(); // unit direction of the player from the centre
  const f = new Vector3(); // unit heading, tangent at p
  let found = 0;
  let moved = false;
  let isDay: boolean | null = null;
  let sunAngle = 0.9;
  let clockT = 0;
  let camYaw = 0;
  let camPitch = 0.42;
  let camDist = 7.5;
  const camPos = new Vector3();
  let camReady = false;

  function reset() {
    arcMat.emissiveIntensity = 0;
    p.set(0, 1, 0);
    f.set(0, 0, -1);
    found = 0;
    moved = false;
    camYaw = 0;
    camReady = false;
    for (const g of glimmers) {
      g.found = false;
      g.fade = 1;
      g.group.visible = true;
      g.group.scale.setScalar(1);
    }
  }
  reset();

  // ---- Input
  const keys = new Set<string>();
  const MOVE_KEYS = new Set([
    "w",
    "a",
    "s",
    "d",
    "arrowup",
    "arrowdown",
    "arrowleft",
    "arrowright",
    "shift",
  ]);
  const accepts = (e: KeyboardEvent) =>
    !paused && (e.target === canvas || e.target === document.body);
  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (!MOVE_KEYS.has(k) || !accepts(e)) return;
    keys.add(k);
    if (k.startsWith("arrow")) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const onBlur = () => keys.clear();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  let drag: { x: number; y: number; id: number } | null = null;
  const onPointerDown = (e: PointerEvent) => {
    if (paused) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    camYaw -= (e.clientX - drag.x) * 0.006;
    camPitch = Math.min(
      1.2,
      Math.max(0.12, camPitch + (e.clientY - drag.y) * 0.004),
    );
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) drag = null;
  };
  const onWheel = (e: WheelEvent) => {
    if (paused) return;
    e.preventDefault();
    camDist = Math.min(14, Math.max(4, camDist * Math.exp(e.deltaY * 0.001)));
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  // ---- Sizing and quality
  function applyQuality() {
    const cap =
      options.quality === "high" ? 2 : options.quality === "balanced" ? 1.5 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    const shadows = options.quality === "high";
    if (renderer.shadowMap.enabled !== shadows) {
      renderer.shadowMap.enabled = shadows;
      sun.castShadow = shadows;
      // Materials compile shadow code in or out; ask them to rebuild.
      scene.traverse((o) => {
        const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
        if (mat && "needsUpdate" in mat) mat.needsUpdate = true;
      });
    }
    trees.count =
      options.quality === "low" ? Math.round(treesPlaced * 0.4) : treesPlaced;
    resize();
  }
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  applyQuality();

  // ---- Frame
  const timer = new Timer();
  timer.connect(document);
  let paused = true;
  let frameTimes: number[] = [];
  let lastStamp = 0;
  const tmp = new Vector3();
  const axis = new Vector3();
  const q = new Quaternion();
  const m = new Matrix4();
  const skyNow = new Color();

  function step(dt: number) {
    const t = clockT;
    // Movement on the sphere: turning spins the heading about the up direction; walking
    // rotates both up and heading about the axis at right angles to them.
    const turn =
      (keys.has("a") || keys.has("arrowleft") ? 1 : 0) -
      (keys.has("d") || keys.has("arrowright") ? 1 : 0);
    const go =
      (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
      (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    if (turn) {
      q.setFromAxisAngle(p, turn * TURN * dt);
      f.applyQuaternion(q);
    }
    if (go) {
      const speed = keys.has("shift") ? RUN : WALK;
      axis.crossVectors(p, f).normalize();
      q.setFromAxisAngle(axis, (go * speed * dt) / R);
      p.applyQuaternion(q).normalize();
      f.applyQuaternion(q);
      // Keep the heading tangent as rounding error builds up.
      f.addScaledVector(p, -f.dot(p)).normalize();
      // Ease the look offset back behind the player while walking.
      camYaw *= Math.exp(-dt * 1.5);
      if (!moved) {
        moved = true;
        events.onFirstMove();
      }
    }

    // Place the player on the ground (or float on the sea).
    const groundR = Math.max(surfaceRadius(p), R * 0.985);
    player.position.copy(p).multiplyScalar(groundR);
    tmp.crossVectors(f, p).normalize(); // right-hand side
    m.makeBasis(tmp, p, f.clone().negate());
    player.quaternion.setFromRotationMatrix(m);
    if (options.sway) ringPivot.rotation.y = t * 1.4;
    if (options.sway)
      body.position.y = ringPivot.position.y = 0.55 + Math.sin(t * 2.2) * 0.05;

    // Pickups.
    for (let i = 0; i < glimmers.length; i++) {
      const g = glimmers[i];
      if (g.found) {
        if (g.fade > 0) {
          g.fade = options.sway ? Math.max(0, g.fade - dt * 2.5) : 0;
          g.group.scale.setScalar(Math.max(0.001, g.fade));
          g.group.visible = g.fade > 0;
        }
        continue;
      }
      if (options.sway) g.crystal.rotation.y = t * 1.2 + i;
      if (p.angleTo(g.dir) < PICKUP) {
        g.found = true;
        found++;
        events.onCollect(i, found);
      }
    }

    if (found === glimmers.length && arcMat.emissiveIntensity < 1) {
      arcMat.emissiveIntensity = options.sway
        ? Math.min(1, arcMat.emissiveIntensity + dt * 0.8)
        : 1;
    }

    // Sun and moon.
    if (options.dayCycle) sunAngle += (dt / DAY_SECONDS) * Math.PI * 2;
    const sunDir = tmp
      .set(Math.cos(sunAngle), 0.35, Math.sin(sunAngle))
      .normalize();
    sun.position.copy(player.position).addScaledVector(sunDir, 35);
    sun.target.position.copy(player.position);
    const light = p.dot(sunDir); // 1 at noon, -1 at midnight, for where the player stands
    const day = Math.min(1, Math.max(0, (light + 0.25) / 0.6));
    sun.intensity = 2 * Math.min(1, Math.max(0, (light + 0.1) / 0.3));
    fill.intensity = 0.8 + 0.3 * day;
    skyNow.copy(SKY_NIGHT).lerp(SKY_DAY, day);
    (scene.background as Color).copy(skyNow);
    scene.fog!.color.copy(skyNow);
    starMat.opacity = 1 - day;
    const nowDay =
      isDay === null ? light > 0 : isDay ? light > -0.08 : light > 0.08;
    if (nowDay !== isDay) {
      isDay = nowDay;
      events.onDaylight(nowDay);
    }
    const moonA = options.dayCycle ? t * 0.08 : 2.2;
    moon.position.set(
      Math.cos(moonA) * 24,
      Math.sin(moonA * 0.7) * 8,
      Math.sin(moonA) * 24,
    );

    // Camera: behind and above the player, swung by the drag offset, eased into place.
    const back = f.clone().negate().applyAxisAngle(p, camYaw);
    const target = player.position.clone().addScaledVector(p, 0.8);
    const want = target
      .clone()
      .addScaledVector(back, camDist * Math.cos(camPitch))
      .addScaledVector(p, camDist * Math.sin(camPitch));
    // Never let the camera dip under the ground.
    const wantR = want.length();
    const wantDir = want.clone().normalize();
    const floor = surfaceRadius(wantDir) + 0.6;
    if (wantR < floor) want.copy(wantDir).multiplyScalar(floor);
    if (!camReady) {
      camPos.copy(want);
      camReady = true;
    } else {
      camPos.lerp(want, 1 - Math.exp(-dt * 6));
    }
    camera.position.copy(camPos);
    if (options.sway)
      camera.position.addScaledVector(p, Math.sin(t * 0.9) * 0.08);
    camera.up.copy(p);
    camera.lookAt(target);
  }

  function frame(stamp: number) {
    timer.update(stamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    if (lastStamp) frameTimes.push(stamp - lastStamp);
    if (frameTimes.length > 4000) frameTimes = frameTimes.slice(-2000);
    lastStamp = stamp;
    clockT += dt;
    step(dt);
    renderer.render(scene, camera);
  }

  function setPaused(next: boolean) {
    paused = next;
    keys.clear();
    drag = null;
    lastStamp = 0;
    renderer.setAnimationLoop(next ? null : frame);
    if (next) {
      // Draw once so the paused frame matches the current state.
      step(0);
      renderer.render(scene, camera);
    }
  }
  setPaused(true);

  return {
    setPaused,
    setOptions(next) {
      const qualityChanged = next.quality && next.quality !== options.quality;
      options = { ...options, ...next };
      if (qualityChanged) applyQuality();
      if (paused) {
        step(0);
        renderer.render(scene, camera);
      }
    },
    restart() {
      reset();
      isDay = null;
      if (paused) {
        step(0);
        renderer.render(scene, camera);
      }
    },
    debugGoTo(index) {
      const g = glimmers[index];
      if (!g) return;
      // Stand on it; the next frame's pickup check finds it, as it would after a walk.
      camReady = false;
      p.copy(g.dir);
      f.copy(UP).addScaledVector(p, -UP.dot(p));
      if (f.lengthSq() < 1e-6) f.set(1, 0, 0).addScaledVector(p, -p.x);
      f.normalize();
    },
    takeFrameTimes() {
      const out = frameTimes;
      frameTimes = [];
      return out;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      timer.dispose();
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      scene.traverse((o) => {
        const mesh = o as Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as
          MeshStandardMaterial | MeshStandardMaterial[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
    },
  };
}
