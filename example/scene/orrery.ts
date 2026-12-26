// The orrery: a sun and three planets on swan-neck arms, driven by a real gear train. One arbor
// turns three stacked wheels; each wheel carries a tube up the column and an arm at the end of it.
import {
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";
import type { SceneSetup } from "../../packages/scene/src";
import { contact, createMaterials } from "../../packages/scene/src/materials";
import { createArm } from "./arm";
import { fadingShadow } from "./fading-shadow";
import {
  bead,
  gear,
  graduations,
  merge,
  meshAngle,
  pitchRadius,
  rod,
  turned,
} from "./parts";

/** UN-DIALED: radians a second at the drive arbor. The arms follow from their gears. */
const DRIVE = 0.32;
/** UN-DIALED: how many times the moon goes round for each turn of its planet's arm. */
const MOON_TURNS = 4;

const MODULE = 2.2 / 60; // every pair of wheels sums to 60 teeth, so one arbor drives all three
const ARBOR = { distance: 1.1, direction: -1.05 };
const WELL = 0.5; // the plate the gears stand on
const LAYER = 0.12;
const THICK = 0.055;
const SUN = 2.72;

type Wheel = {
  teeth: number;
  pinion: number;
  /** The arm's height on the column, and how far out its planet sits. */
  arm: number;
  reach: number;
  tube: number;
  start: number;
};
// The reaches keep the planets, the moon and the rings clear of each other all the way round.
// Bottom to top. The bottom wheel turns the innermost tube, so it carries the highest arm.
const WHEELS: Wheel[] = [
  { teeth: 36, pinion: 24, arm: 1.9, reach: 0.93, tube: 0.05, start: 3.85 },
  { teeth: 42, pinion: 18, arm: 1.56, reach: 1.55, tube: 0.075, start: 2.75 },
  { teeth: 48, pinion: 12, arm: 1.22, reach: 2.72, tube: 0.1, start: -0.42 },
];
const wheelY = (layer: number) => WELL + 0.1 + layer * LAYER;

const setup: SceneSetup = ({ scene, look }) => {
  const materials = createMaterials(look);
  const geometries: BufferGeometry[] = [];

  function mesh(shapes: BufferGeometry[], material: Material, parent: Group) {
    const geometry = merge(shapes, material === materials.brushed);
    geometries.push(geometry);
    const part = new Mesh(geometry, material);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  /** Lines cut into a part: no shadow of their own, and no outline. */
  function engraved(shapes: BufferGeometry[], parent: Group) {
    const part = mesh(shapes, materials.ink, parent);
    part.castShadow = part.receiveShadow = false;
    part.userData.plain = true;
  }
  function soft(parent: Group, y: number, ...shape: number[]) {
    const [radius, outer, inner, strength] = shape;
    const patch = contact(materials, radius, outer, inner, strength);
    geometries.push(patch.geometry);
    patch.position.y = y;
    parent.add(patch);
    return patch;
  }

  const root = new Group();
  scene.add(root);

  // ---- The stand
  mesh(
    [
      turned(
        [
          ...bead(2.0, 0.055, 0.13, 0.23),
          [1.97, 0.24],
          [1.93, 0.27],
          [1.9, 0.32],
          [1.89, 0.42],
          [1.91, 0.47],
          [1.95, 0.5],
          [1.95, 0.5],
          [1.99, 0.52],
          [2.0, 0.555],
          [1.99, 0.59],
          [1.97, 0.6],
          [1.97, 0.6],
          [1.62, 0.6],
          [1.62, 0.6],
          [1.62, WELL],
          [1.62, WELL],
          [0, WELL],
        ],
        72,
      ),
    ],
    materials.base,
    root,
  );
  const feet = [0, 1, 2].map((i) =>
    turned([[0, 0], [0.1, 0], [0.1, 0], ...bead(0.12, 0.08, 0.0, 0.14, 4)], 20)
      .translate(1.72, 0, 0)
      .rotateY((i / 3) * Math.PI * 2 + Math.PI / 6),
  );
  mesh(
    [
      // The calendar ring.
      turned(
        [
          [1.945, 0.6],
          [1.945, 0.622],
          [1.945, 0.622],
          [1.932, 0.632],
          [1.932, 0.632],
          [1.668, 0.632],
          [1.668, 0.632],
          [1.655, 0.622],
          [1.655, 0.622],
          [1.655, 0.6],
        ],
        72,
      ),
    ],
    materials.brushed,
    root,
  );
  mesh(
    [
      ...feet,
      // The bright line round the stand.
      new TorusGeometry(1.905, 0.014, 5, 72)
        .rotateX(Math.PI / 2)
        .translate(0, 0.37, 0),
    ],
    materials.raised,
    root,
  );
  engraved(
    graduations({ count: 72, long: 6, radius: [1.7, 1.9], y: 0.633 }),
    root,
  );
  soft(root, 0.004, 1.5, 2.6, 0, 0.62);

  // ---- The drive arbor and its three pinions
  const { distance, direction } = ARBOR;
  const arbor = new Group();
  arbor.position.set(
    Math.cos(direction) * distance,
    0,
    -Math.sin(direction) * distance,
  );
  root.add(arbor);
  mesh(
    WHEELS.map(({ teeth, pinion, start }, layer) =>
      gear({
        teeth: pinion,
        module: MODULE,
        thickness: THICK,
        bore: 0.03,
        spokes: pinion > 20 ? 5 : 0,
      })
        .rotateY(meshAngle(start, teeth, pinion, direction))
        .translate(0, wheelY(layer), 0),
    ),
    materials.ink,
    arbor,
  );
  mesh(
    [
      turned(
        [
          [0.075, WELL],
          [0.075, WELL + 0.05],
          [0.075, WELL + 0.05],
          [0.045, WELL + 0.06],
          [0.045, 0.95],
          ...bead(0.045, 0.035, 0.95, 1.0, 4),
          [0.03, 1.02],
          ...bead(0.03, 0.03, 1.03, 1.1, 4),
          [0, 1.11],
        ],
        16,
      ),
    ],
    materials.raised,
    arbor,
  );
  const arborContact = soft(root, WELL + 0.003, 0.1, 0.42, 0, 0.5);
  arborContact.position.x = arbor.position.x;
  arborContact.position.z = arbor.position.z;

  // ---- A second wheel on the far side, turned by the middle one
  const idle = { teeth: 18, direction: -2.45, wheel: 1 };
  const idler = new Group();
  const idleDistance = pitchRadius(
    WHEELS[idle.wheel].teeth + idle.teeth,
    MODULE,
  );
  idler.position.set(
    Math.cos(idle.direction) * idleDistance,
    0,
    -Math.sin(idle.direction) * idleDistance,
  );
  root.add(idler);
  mesh(
    [
      gear({
        teeth: idle.teeth,
        module: MODULE,
        thickness: THICK,
        bore: 0.03,
        spokes: 5,
      })
        .rotateY(
          meshAngle(
            WHEELS[idle.wheel].start,
            WHEELS[idle.wheel].teeth,
            idle.teeth,
            idle.direction,
          ),
        )
        .translate(0, wheelY(idle.wheel), 0),
    ],
    materials.ink,
    idler,
  );
  mesh(
    [
      turned(
        [
          [0.065, WELL],
          [0.065, WELL + 0.04],
          [0.065, WELL + 0.04],
          [0.036, WELL + 0.05],
          [0.036, 0.79],
          ...bead(0.036, 0.03, 0.79, 0.86, 4),
          [0, 0.87],
        ],
        16,
      ),
    ],
    materials.raised,
    idler,
  );

  // ---- The crank that drives it, through the side of the stand
  const crank = new Group();
  crank.rotation.order = "YXZ";
  crank.position.set(Math.cos(-2.05) * 1.88, 0.37, -Math.sin(-2.05) * 1.88);
  crank.rotation.y = -2.05;
  root.add(crank);
  mesh(
    [
      turned(
        [
          [0.075, 0],
          [0.075, 0.03],
          [0.075, 0.03],
          [0.032, 0.04],
          [0.032, 0.2],
          ...bead(0.032, 0.025, 0.2, 0.27, 4),
          [0, 0.275],
        ],
        14,
      ).rotateZ(-Math.PI / 2),
      rod(
        [
          [0.23, 0, 0],
          [0.24, 0, 0.12],
          [0.24, 0, 0.26],
        ],
        0.026,
        0.02,
        6,
      ),
    ],
    materials.raised,
    crank,
  );
  mesh(
    [
      turned(
        [
          [0, 0],
          [0.028, 0],
          [0.028, 0],
          [0.032, 0.05],
          [0.052, 0.16],
          [0.045, 0.21],
          [0, 0.225],
        ],
        14,
      )
        .rotateZ(-Math.PI / 2)
        .translate(0.24, 0, 0.26),
    ],
    materials.ink,
    crank,
  );

  // ---- Three wheels, three tubes, three arms
  // A wheel and its arm turn as one, except in a pose that wants the arms out of the way.
  const wheels: Group[] = [];
  const arms = WHEELS.map((wheel, layer) => {
    const under = new Group();
    const arm = new Group();
    root.add(under, arm);
    wheels.push(under);
    const { teeth, reach, tube, arm: y } = wheel;
    const bottom = wheelY(layer);
    const cup = SUN - PLANETS[layer].radius;
    mesh(
      [
        gear({
          teeth,
          module: MODULE,
          thickness: THICK,
          bore: tube,
          spokes: 6,
        }).translate(0, bottom, 0),
        // The tube, and the collar the arm leaves from.
        turned(
          [
            [tube + 0.05, bottom + THICK],
            [tube + 0.05, bottom + THICK + 0.03],
            [tube + 0.05, bottom + THICK + 0.03],
            [tube, bottom + THICK + 0.035],
            [tube, y - 0.09],
            [tube, y - 0.09],
            [tube + 0.045, y - 0.08],
            [tube + 0.05, y - 0.06],
            [tube + 0.05, y + 0.06],
            [tube + 0.045, y + 0.08],
            [tube, y + 0.09],
          ],
          20,
        ),
      ],
      materials.brushed,
      under,
    );
    mesh(
      [
        // The arm: out along the level, then up to the planet.
        rod(
          [
            [tube, y, 0],
            [reach * 0.45, y - 0.015, 0],
            [reach * 0.8, y + 0.01, 0],
            [reach * 0.97, y + 0.16, 0],
            [reach, y + 0.36, 0],
            [reach, cup - 0.02, 0],
          ],
          0.042,
          0.02,
          36,
        ),
        // The tail, and the weight that balances the planet.
        rod(
          [
            [-tube, y, 0],
            [-reach * 0.24, y, 0],
            [-reach * 0.36, y, 0],
          ],
          0.036,
          0.026,
          2,
        ),
        turned(
          [
            [0, -0.07],
            [0.05, -0.07],
            [0.05, -0.07],
            ...bead(0.05, 0.045, -0.06, 0.06),
            [0.03, 0.07],
            [0.02, 0.1],
            [0, 0.11],
          ],
          18,
        )
          .rotateZ(Math.PI / 2)
          .translate(-reach * 0.36, y, 0),
        // The cup under the planet.
        turned(
          [
            [0.02, cup - 0.1],
            [0.05, cup - 0.09],
            [0.05, cup - 0.075],
            [0.024, cup - 0.06],
            [0.03, cup - 0.03],
            [0.065, cup + 0.012],
          ],
          16,
        ).translate(reach, 0, 0),
      ],
      materials.raised,
      arm,
    );
    return arm;
  });
  soft(root, WELL + 0.003, 0.3, 1.05, 0, 0.55);

  // ---- The planets
  const [inner, middle, outer] = PLANETS;
  mesh(
    [
      new SphereGeometry(inner.radius, 28, 18).translate(
        WHEELS[0].reach,
        SUN,
        0,
      ),
    ],
    materials.ink,
    arms[0],
  );
  mesh(
    [
      new SphereGeometry(middle.radius, 36, 22).translate(
        WHEELS[1].reach,
        SUN,
        0,
      ),
    ],
    materials.base,
    arms[1],
  );
  const ringed = new Group();
  ringed.position.set(WHEELS[2].reach, SUN, 0);
  ringed.rotation.set(0.42, 0, 0.3);
  arms[2].add(ringed);
  mesh([new SphereGeometry(outer.radius, 44, 26)], materials.base, ringed);
  const latitudes = [-0.62, -0.42, 0.42, 0.62].map((at) =>
    new TorusGeometry(Math.cos(at) * outer.radius, 0.005, 3, 36)
      .rotateX(Math.PI / 2)
      .translate(0, Math.sin(at) * outer.radius, 0),
  );
  engraved(latitudes, ringed);
  const band = (from: number, to: number) =>
    turned(
      [
        [from, -0.008],
        [to, -0.008],
        [to, -0.008],
        [to, 0.008],
        [to, 0.008],
        [from, 0.008],
        [from, 0.008],
        [from, -0.008],
      ],
      64,
    );
  mesh([band(0.52, 0.65), band(0.68, 0.76)], materials.brushed, ringed);

  // The moon has its own small wheel, on the middle planet's post.
  const moon = new Group();
  moon.position.set(WHEELS[1].reach, 0, 0);
  arms[1].add(moon);
  mesh(
    [
      gear({
        teeth: 20,
        module: 0.0182,
        thickness: 0.035,
        bore: 0.026,
      }).translate(0, SUN - 0.42, 0),
      rod(
        [
          [0.03, SUN - 0.365, 0],
          [0.2, SUN - 0.36, 0],
          [0.31, SUN - 0.27, 0],
          [0.34, SUN - 0.12, 0],
          [0.34, SUN - 0.05, 0],
        ],
        0.014,
        0.01,
        14,
      ),
      new SphereGeometry(0.07, 16, 10).translate(0.34, SUN, 0),
    ],
    materials.raised,
    moon,
  );

  // The arms' shadows can fade, planets and all. The flags that say what casts one can't do it: they would switch it off
  // in a frame, and this kind of shadow map also draws whatever only receives one.
  const cast = fadingShadow();
  for (const arm of arms)
    arm.traverse((part) => (part.customDepthMaterial = cast));

  // ---- The sun, on an axis set at the Earth's tilt, inside two hoops
  mesh(
    [new SphereGeometry(SUN_RADIUS, 44, 24).translate(0, SUN, 0)],
    materials.mark,
    root,
  );
  const tilted = (shape: BufferGeometry) =>
    shape.rotateZ(TILT).rotateY(0.55).translate(0, SUN, 0);
  mesh(
    [
      turned(
        [
          [0.03, 1.9],
          [0.03, SUN - HOOP - 0.05],
          ...bead(0.03, 0.05, SUN - HOOP - 0.05, SUN - HOOP + 0.05),
          [0.035, SUN - HOOP + 0.07],
          [0.05, SUN - SUN_RADIUS - 0.03],
          [0.13, SUN - SUN_RADIUS + 0.02],
        ],
        18,
      ),
      tilted(new TorusGeometry(HOOP, 0.017, 5, 64)),
      tilted(new TorusGeometry(HOOP, 0.017, 5, 64).rotateX(Math.PI / 2)),
      ...[1, -1].map((end) =>
        tilted(
          turned(
            [
              [0.016, SUN_RADIUS - 0.02],
              [0.016, HOOP],
              ...bead(0.016, 0.03, HOOP, HOOP + 0.08),
              [0, HOOP + 0.085],
            ],
            10,
          ).rotateX(end > 0 ? 0 : Math.PI),
        ),
      ),
    ],
    materials.raised,
    root,
  );

  let { contrast } = look.key;
  const place = WAITS.map(createArm);
  return {
    poses: {
      front: {
        position: [0.16, 4.3, 11.5],
        target: [0.1, 1.4, 0],
        label: "Front",
      },
      gears: {
        position: [2.24, 3.75, 6.5],
        target: [0.05, 0.57, 0.25],
        label: "Gears",
      },
      above: {
        position: [0.85, 12.9, 2.6],
        target: [0.85, 0.9, -0.05],
        label: "Above",
      },
    },
    frame(seconds) {
      const turn = seconds * DRIVE;
      arbor.rotation.y = turn;
      crank.rotation.x = 2.2 + turn;
      WHEELS.forEach(({ teeth, pinion, start }, i) => {
        wheels[i].rotation.y = start - (turn * pinion) / teeth;
      });
      idler.rotation.y = (turn * WHEELS[idle.wheel].pinion) / idle.teeth;
      moon.rotation.y =
        0.9 + (turn * WHEELS[1].pinion * MOON_TURNS) / WHEELS[1].teeth;
    },
    posed(share) {
      arms.forEach((arm, i) => {
        arm.rotation.y = place[i](wheels[i].rotation.y, share);
      });
      // Gone in the gear view, which the planets are out of. A hard lamp never casts them: that high up, a sharp shadow
      // lands clear of its planet and reads as one more part.
      cast.opacity =
        contrast > HARD ? 0 : Math.min(1, Math.max(0, 1 - share("gears")));
    },
    relook(next) {
      materials.relook(next);
      contrast = next.key.contrast;
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      materials.dispose();
      cast.dispose();
      scene.remove(root);
    },
  };
};

/**
 * UN-DIALED: where each arm waits, inner to outer. In the gear view the short ones stay behind the gears, and the long
 * one reaches out of the picture to the right. From above only the long one waits, where the picture has room for it.
 */
const WAITS: Record<string, number>[] = [
  { gears: 2.46 },
  { gears: 1.5 },
  { gears: 0.65, above: 0.05 },
];

/** UN-DIALED: the lamp's contrast above which the arms and planets cast no shadow. */
const HARD = 0.7;

const SUN_RADIUS = 0.5;
const HOOP = 0.72;
const TILT = 0.41;
const PLANETS = [{ radius: 0.16 }, { radius: 0.25 }, { radius: 0.4 }];

export default setup;
