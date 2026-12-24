// Shapes an instrument maker would recognize: gears that mesh, turned parts, swan-neck arms and an
// engraved ring. Every shape is built here from numbers; nothing is downloaded.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lathed } from "../../packages/scene/src/materials";

const TAU = Math.PI * 2;

/** Drops the triangles with no area: a lathe makes a ring of them at every hard edge. */
function solid(shape: BufferGeometry): BufferGeometry {
  const { position, normal, tangent } = shape.attributes;
  const keep: number[] = [];
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-16) keep.push(i, i + 1, i + 2);
  }
  const pick = (from: typeof position) =>
    new BufferAttribute(
      new Float32Array(
        keep.flatMap((i) =>
          Array.from({ length: from.itemSize }, (_, k) =>
            from.getComponent(i, k),
          ),
        ),
      ),
      from.itemSize,
    );
  const result = new BufferGeometry();
  result.setAttribute("position", pick(position));
  result.setAttribute("normal", pick(normal));
  if (tangent) result.setAttribute("tangent", pick(tangent));
  shape.dispose();
  return result;
}

/**
 * Many shapes as one, so a whole group of parts is one draw call per material. `keepMarks` keeps the
 * lathe marks, which only the brushed material reads.
 */
export function merge(
  shapes: BufferGeometry[],
  keepMarks = false,
): BufferGeometry {
  const plain = shapes.map((shape) => {
    if (!keepMarks) shape.deleteAttribute("tangent");
    const flat = shape.index ? shape.toNonIndexed() : shape;
    if (flat !== shape) shape.dispose();
    flat.deleteAttribute("uv");
    return solid(flat);
  });
  const merged = mergeGeometries(plain);
  for (const shape of plain) shape.dispose();
  return merged;
}

/** The pitch radius of a gear with this many teeth. Two gears mesh at the sum of theirs. */
export const pitchRadius = (teeth: number, module: number) =>
  (teeth * module) / 2;

/**
 * Where the second gear has to start for its gap to meet the first gear's tooth. `first` is the
 * first gear's rotation and `direction` the angle from it to the second.
 */
export function meshAngle(
  first: number,
  teeth: number,
  secondTeeth: number,
  direction: number,
): number {
  const sum = Math.PI - teeth * (direction - first);
  return direction + Math.PI - sum / secondTeeth;
}

/** A flat gear lying on y = 0, with spokes cut out of it when `spokes` is set. */
export function gear({
  teeth,
  module,
  thickness,
  bore,
  spokes = 0,
}: {
  teeth: number;
  module: number;
  thickness: number;
  bore: number;
  spokes?: number;
}): BufferGeometry {
  const pitch = pitchRadius(teeth, module);
  const root = pitch - module * 1.2;
  const tip = pitch + module * 0.95;
  const step = TAU / teeth;
  // Where each corner of a tooth sits, in teeth: straight sides and a narrowed tip.
  const flank: [number, number][] = [
    [root, -0.33],
    [tip, -0.14],
    [tip, 0.14],
    [root, 0.33],
  ];
  const outline: Vector2[] = [];
  for (let i = 0; i < teeth; i++)
    for (const [r, at] of flank) {
      const a = (i + at) * step;
      outline.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
  const shape = new Shape(outline);
  shape.holes.push(new Path().absarc(0, 0, bore, 0, TAU, true));
  if (spokes) {
    const outer = root - module * 1.7;
    const inner = bore + module * 2.6;
    const width = module * 1.5;
    for (let i = 0; i < spokes; i++) {
      const from = (i / spokes) * TAU;
      const to = ((i + 1) / spokes) * TAU;
      const gapIn = width / inner / 2;
      const gapOut = width / outer / 2;
      const hole = new Path();
      hole.absarc(0, 0, outer, from + gapOut, to - gapOut, false);
      hole.absarc(0, 0, inner, to - gapIn, from + gapIn, true);
      hole.closePath();
      shape.holes.push(hole);
    }
  }
  const bevel = Math.min(0.009, module * 0.25);
  return lathed(
    new ExtrudeGeometry(shape, {
      depth: thickness - bevel * 2,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      curveSegments: 8,
    })
      .translate(0, 0, bevel)
      .rotateX(-Math.PI / 2),
  );
}

/** A part turned on a lathe. `profile` is radius and height, bottom to top; a repeated point is a hard edge. */
export function turned(
  profile: [number, number][],
  around = 32,
): BufferGeometry {
  return lathed(
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      around,
    ),
  );
}

/** A turned bead: a torus-like bulge between two heights. */
export function bead(
  radius: number,
  bulge: number,
  from: number,
  to: number,
): [number, number][] {
  const steps = 6;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI;
    return [
      radius + Math.sin(a) * bulge,
      from + ((1 - Math.cos(a)) / 2) * (to - from),
    ];
  });
}

/** A rod through `points` that thins from one radius to another. */
export function rod(
  points: [number, number, number][],
  from: number,
  to: number,
  along = 40,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    false,
    "centripetal",
  );
  const around = 10;
  const tube = new TubeGeometry(curve, along, 1, around, false);
  const position = tube.attributes.position;
  const normal = tube.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / (around + 1)) / along;
    const shift = from + (to - from) * t - 1;
    position.setXYZ(
      i,
      position.getX(i) + normal.getX(i) * shift,
      position.getY(i) + normal.getY(i) * shift,
      position.getZ(i) + normal.getZ(i) * shift,
    );
  }
  return tube;
}

/** Engraved marks round a ring, every `long`th one longer. */
export function graduations({
  count,
  long,
  radius,
  y,
}: {
  count: number;
  long: number;
  radius: [number, number];
  y: number;
}): BufferGeometry[] {
  const [inner, outer] = radius;
  return Array.from({ length: count }, (_, i) => {
    const major = i % long === 0;
    const length = (outer - inner) * (major ? 1 : 0.45);
    return new BoxGeometry(length, 0.008, major ? 0.022 : 0.011)
      .translate(outer - length / 2, y, 0)
      .rotateY((i / count) * TAU);
  });
}
