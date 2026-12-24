// The room the scene stands in: one lamp, soft boxes to reflect, and a floor that only shows
// shadow, so the page itself is the backdrop.
import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector3,
  type Box3,
  type Texture,
  type WebGLRenderer,
} from "three";
import { mix, type SceneLook } from "./look";
import { contactGeometry } from "./materials";

/** The shadow map's side, in pixels, for a view of full size. */
const SHADOW = 2048;

const between = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** What polished parts reflect. Bright boxes over a dark room, or dark cards in a bright one. */
function room({ ground, fill, key, dark, materials }: SceneLook): Scene {
  const scene = new Scene();
  const box = new BoxGeometry();
  const add = (
    color: string,
    strength: number,
    at: [number, number, number],
    size: [number, number, number],
  ) => {
    const mesh = new Mesh(
      box,
      new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(strength),
      }),
    );
    mesh.position.set(...at);
    mesh.scale.set(...size);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  const walls = new Mesh(
    new SphereGeometry(20, 32, 16),
    new MeshBasicMaterial({
      color: new Color(fill).multiplyScalar(dark ? 2.4 : 0.5),
      side: BackSide,
    }),
  );
  scene.add(walls);
  // The floor is the page.
  const floor = new Mesh(
    new CircleGeometry(19, 32).rotateX(-Math.PI / 2),
    // Half its strength, or a loud page would repaint every part.
    new MeshBasicMaterial({
      color: mix(ground, dark ? ground : "#e4e4e4", 0.4),
    }),
  );
  floor.position.y = -4;
  scene.add(floor);
  // UN-DIALED: where the boxes and cards stand, and how bright they are.
  const lamp = dark ? 13 : 8;
  add(key.color, lamp, [-7, 9, 6], [8, 5, 0.1]);
  add(key.color, lamp * 0.7, [11, 5, 1], [2.2, 9, 0.1]);
  add(key.color, lamp * 0.8, [2, 6, -12], [12, 2, 0.1]);
  const card = mix(materials.ink, "#000000", 0.7);
  add(card, 1, [-12, 1.5, 0], [4, 7, 0.1]);
  add(card, 1, [5, 2, 12], [3, 9, 0.1]);
  add(card, 1, [9, 1, -9], [5, 6, 0.1]);
  return scene;
}

function empty(scene: Scene) {
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    (object.material as MeshBasicMaterial).dispose();
  });
}

export function createStudio(
  renderer: WebGLRenderer,
  scene: Scene,
  bounds: Box3,
  look: SceneLook,
) {
  const pmrem = new PMREMGenerator(renderer);
  let reflections: { texture: Texture; dispose(): void } | null = null;
  const center = bounds.getCenter(new Vector3());
  const radius = Math.max(0.001, bounds.getSize(new Vector3()).length() / 2);

  const rig = new Group();
  const lamp = new DirectionalLight();
  lamp.castShadow = true;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.012 * (radius / 3);
  Object.assign(lamp.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: radius * 0.5,
    far: radius * 5,
  });
  lamp.target.position.copy(center);
  const shade = new ShadowMaterial();
  const floor = new Mesh(
    new CircleGeometry(radius * 3, 64).rotateX(-Math.PI / 2),
    shade,
  );
  floor.position.set(center.x, bounds.min.y, center.z);
  floor.receiveShadow = true;
  // On a dark page a shadow has nothing to darken, so the lamp also lights the floor a little.
  const pool = new Mesh(
    contactGeometry(radius * 0.3, radius, 0, 1),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      dithering: true,
    }),
  );
  pool.position.copy(floor.position);
  pool.renderOrder = -1;
  floor.userData.plain = pool.userData.plain = true;
  rig.add(lamp, lamp.target, floor, pool);
  scene.add(rig);

  // Softness is in shadow map pixels, so it follows the map's size.
  let softness = 0;
  function soften() {
    lamp.shadow.radius = (softness * lamp.shadow.mapSize.x) / SHADOW;
  }
  // UN-DIALED: how contrast moves the balance between the lamp and the room.
  function relook(next: SceneLook) {
    const { key, dark, ground } = next;
    const around = (key.angle * Math.PI) / 180;
    // A hard lamp stands lower. High up, its sharp shadows would land just clear of what casts them.
    const up = between(1.37, 0.95, key.contrast);
    lamp.position.set(
      center.x + Math.sin(around) * Math.cos(up) * radius * 2.5,
      center.y + Math.sin(up) * radius * 2.5,
      center.z + Math.cos(around) * Math.cos(up) * radius * 2.5,
    );
    lamp.color.set(key.color);
    lamp.intensity = between(1.6, 3.2, key.contrast) * (dark ? 1.5 : 1);
    softness = between(14, 2.2, key.contrast);
    soften();
    lamp.shadow.blurSamples = 16;
    scene.environmentIntensity = between(1, 0.7, key.contrast);
    shade.color.set(mix("#000000", ground, dark ? 0.95 : 0.8));
    shade.opacity = dark ? 0.8 : between(0.2, 0.5, key.contrast);
    pool.visible = dark;
    pool.material.color.set(mix(key.color, ground, 0.12));

    const built = room(next);
    const before = reflections;
    reflections = pmrem.fromScene(built, 0.02);
    scene.environment = reflections.texture;
    before?.dispose();
    empty(built);
  }
  relook(look);

  return {
    relook,
    /** The view's width in device pixels. A small view gets a small shadow map: it could not show a finer one. */
    resize(pixels: number) {
      // UN-DIALED: where it halves.
      const size = SHADOW / (pixels > 1000 ? 1 : pixels > 500 ? 2 : 4);
      if (lamp.shadow.mapSize.x === size) return;
      lamp.shadow.mapSize.set(size, size);
      soften();
      lamp.shadow.dispose();
      lamp.shadow.map = lamp.shadow.mapPass = null;
    },
    dispose() {
      scene.remove(rig);
      scene.environment = null;
      reflections?.dispose();
      pmrem.dispose();
      floor.geometry.dispose();
      shade.dispose();
      pool.geometry.dispose();
      pool.material.dispose();
      lamp.dispose();
    },
  };
}
