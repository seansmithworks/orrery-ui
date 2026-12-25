// A brand that draws thick rules gets a scene drawn the same way: each part again, a little larger
// and inside out, in the rule's color. The line keeps its width on screen at any distance.
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  ShaderMaterial,
  Vector2,
  type Object3D,
} from "three";
import { luminance, OUTLINE_FROM, type SceneLook } from "./look";

/** UN-DIALED: how far apart in luminance a part and its line have to be for the line to show. */
const READS = 0.05;

/** The same shape with one normal at each corner, so the larger copy has no gaps at hard edges. */
function hull(source: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", source.attributes.position.clone());
  geometry.setIndex(source.index);
  const { position, normal } = source.attributes;
  const sums = new Map<string, [number, number, number]>();
  const keys: string[] = [];
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)]
      .map((v) => Math.round(v * 1e4))
      .join();
    keys.push(key);
    const sum = sums.get(key) ?? [0, 0, 0];
    sum[0] += normal.getX(i);
    sum[1] += normal.getY(i);
    sum[2] += normal.getZ(i);
    sums.set(key, sum);
  }
  const smooth = new Float32Array(position.count * 3);
  keys.forEach((key, i) => {
    const [x, y, z] = sums.get(key)!;
    const length = Math.hypot(x, y, z) || 1;
    smooth.set([x / length, y / length, z / length], i * 3);
  });
  geometry.setAttribute("normal", new BufferAttribute(smooth, 3));
  return geometry;
}

export function createOutline(root: Object3D) {
  const material = new ShaderMaterial({
    side: BackSide,
    uniforms: {
      color: { value: new Color() },
      width: { value: 0 },
      size: { value: new Vector2(1, 1) },
    },
    vertexShader: `
      uniform float width;
      uniform vec2 size;
      void main() {
        vec4 at = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec2 out2 = (projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy;
        at.xy += normalize(out2 + 1e-6) * (2.0 * width / size) * at.w;
        at.z += 0.0015 * at.w; // behind the part it outlines, even a flat one
        gl_Position = at;
      }`,
    fragmentShader: `
      uniform vec3 color;
      void main() {
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  let hulls: Mesh[] = [];
  let rule = 0;
  // UN-DIALED: half the brand's rule at this view width, thinner on a smaller view.
  const FULL = 720;
  function draw() {
    const { size, width } = material.uniforms;
    width.value = (rule / 2) * Math.min(1, size.value.x / FULL);
  }

  function clear() {
    for (const mesh of hulls) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    hulls = [];
  }

  return {
    relook({ line }: SceneLook) {
      clear();
      if (line.width < OUTLINE_FROM) return;
      material.uniforms.color.value.set(line.color);
      rule = line.width;
      draw();
      const parts: Mesh[] = [];
      // A black part gets no black line: nobody would see it, and each line draws its part again.
      const reads = ({ material }: Mesh) => {
        const { color } = material as { color?: Color };
        const part = color && luminance(`#${color.getHexString()}`);
        return (
          part === undefined || Math.abs(part - luminance(line.color)) > READS
        );
      };
      root.traverse((object) => {
        if (object instanceof Mesh && !object.userData.plain && reads(object))
          parts.push(object);
      });
      hulls = parts.map((part) => {
        const mesh = new Mesh(hull(part.geometry), material);
        part.add(mesh);
        return mesh;
      });
    },
    /** The view's size in CSS pixels, which the line's width is measured in. */
    resize(width: number, height: number) {
      material.uniforms.size.value.set(width, height);
      draw();
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}
