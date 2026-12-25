// Material presets, colored by the brand. Loaded with the scene, never with the page.
import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
} from "three";
import { mix, type SceneLook } from "./look";

export type SceneMaterials = {
  base: MeshStandardMaterial;
  raised: MeshStandardMaterial;
  /** `raised`, with the marks of a lathe. For flat and turned parts that have been through `lathed`. */
  brushed: MeshPhysicalMaterial;
  ink: MeshStandardMaterial;
  mark: MeshPhysicalMaterial;
  /** Soft dark where two parts meet. For `contact` only. */
  contact: MeshBasicMaterial;
  relook(look: SceneLook): void;
  dispose(): void;
};

const between = (from: number, to: number, share: number) =>
  from + (to - from) * share;

/** One of each preset. Share them between meshes, and pass every new look to `relook`. */
export function createMaterials(look: SceneLook): SceneMaterials {
  const base = new MeshStandardMaterial();
  const raised = new MeshStandardMaterial();
  const brushed = new MeshPhysicalMaterial();
  const ink = new MeshStandardMaterial();
  const mark = new MeshPhysicalMaterial({ clearcoat: 1 });
  const contact = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    dithering: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const all = [base, raised, brushed, ink, mark, contact];

  // UN-DIALED: how each preset answers `finish`, from paint (0) to polished metal (1).
  function relook({ materials: m, ground, dark }: SceneLook) {
    // A dark stand on a dark page would melt into it, so it takes some of the light role. Paint keeps its color: a
    // painted brand draws a line round it instead.
    base.color.set(dark ? mix(m.raised, m.base, m.finish * 0.2) : m.base);
    base.roughness = between(0.85, 0.34, m.finish);
    // Paint shows its own color. Metal takes some of the brand's selected color, as an alloy does.
    // On a light page it takes some of the ink too, or bright metal would wash out against it.
    const alloy = mix(m.mark, m.raised, m.finish * 0.4);
    for (const metal of [raised, brushed]) {
      metal.color.set(dark ? alloy : mix(m.ink, alloy, m.finish * 0.3));
      metal.metalness = m.finish;
      metal.roughness = between(0.6, 0.24, m.finish);
    }
    brushed.anisotropy = m.finish * 0.75;
    ink.color.set(dark ? mix(m.raised, m.ink, m.finish * 0.07) : m.ink);
    ink.metalness = m.finish * 0.6;
    ink.roughness = between(0.5, 0.3, m.finish);
    mark.color.set(m.mark);
    mark.roughness = between(0.55, 0.3, m.finish);
    mark.clearcoatRoughness = between(0.25, 0.06, m.finish);
    contact.color.set(mix("#000000", ground, dark ? 0.9 : 0.72));
  }
  relook(look);

  return {
    base,
    raised,
    brushed,
    ink,
    mark,
    contact,
    relook,
    dispose() {
      for (const material of all) material.dispose();
    },
  };
}

/**
 * Gives a shape centered on the y axis the marks of a lathe: brushed round the axis, so polished
 * metal catches light in a bow tie. Call it before moving the shape.
 */
export function lathed<Shape extends BufferGeometry>(shape: Shape): Shape {
  const { position, normal } = shape.attributes;
  const tangent = new Float32Array(position.count * 4);
  const [n, t] = [new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    t.set(-position.getZ(i), 0, position.getX(i));
    t.addScaledVector(n, -t.dot(n));
    if (t.lengthSq() < 1e-10) t.set(n.y, -n.x, 0);
    if (t.lengthSq() < 1e-10) t.set(1, 0, 0);
    t.normalize();
    tangent.set([t.x, t.y, t.z, 1], i * 4);
  }
  shape.setAttribute("tangent", new BufferAttribute(tangent, 4));
  return shape;
}

/**
 * The soft dark line where a round part stands on a flat one, which a lamp's shadow alone never
 * gives. Dark at `radius`, gone at `outer` and, for a ring, at `inner`.
 */
export function contactGeometry(
  radius: number,
  outer: number,
  inner = 0,
  strength = 0.5,
): BufferGeometry {
  const around = 64;
  const stops: [number, number][] = [
    [inner, inner ? 0 : strength],
    [radius, strength],
    [radius + (outer - radius) * 0.3, strength * 0.42],
    [radius + (outer - radius) * 0.6, strength * 0.12],
    [outer, 0],
  ];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  stops.forEach(([r, alpha], ring) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      position.push(Math.cos(a) * r, 0, -Math.sin(a) * r);
      color.push(1, 1, 1, alpha);
      if (ring && i < around) {
        const b = ring * (around + 1) + i;
        const p = b - around - 1;
        index.push(p, b, b + 1, p, b + 1, p + 1);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(position), 3),
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(color), 4),
  );
  geometry.setIndex(index);
  return geometry;
}

/** `contactGeometry` as a mesh that never casts or takes a shadow. `userData.plain` keeps the outline off any mesh. */
export function contact(
  materials: SceneMaterials,
  ...shape: Parameters<typeof contactGeometry>
): Mesh {
  const mesh = new Mesh(contactGeometry(...shape), materials.contact);
  mesh.renderOrder = 1;
  mesh.userData.plain = true;
  return mesh;
}
