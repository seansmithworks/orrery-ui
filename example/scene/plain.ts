// A stand-in for checks of the frame: a few shapes that draw fast without a graphics card.
// ?subject=still only answers to the camera: it has no movement of its own. ?subject=broken throws.
// ?subject=heavy is over budget only once it is outlined.
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from "three";
import type { SceneSetup } from "../../packages/scene/src";
import { createMaterials } from "../../packages/scene/src/materials";

const subject = new URLSearchParams(location.search).get("subject");

const setup: SceneSetup = ({ scene, look }) => {
  const materials = createMaterials(look);
  const root = new Group();
  const ball =
    subject === "heavy"
      ? new SphereGeometry(1, 200, 101) // 40,000 triangles
      : new SphereGeometry(1, 24, 16);
  const parts = [
    new Mesh(new CylinderGeometry(2, 2, 0.4, 24), materials.base),
    new Mesh(ball.translate(0, 1.4, 0), materials.mark),
    new Mesh(new BoxGeometry(0.4, 0.4, 0.4), materials.raised),
  ];
  parts[2].position.set(1.6, 0.6, 0);
  for (const part of parts) part.castShadow = part.receiveShadow = true;
  root.add(...parts);
  scene.add(root);
  if (subject === "broken") throw new Error("A planet is missing.");
  return {
    poses: {
      front: { position: [0, 4, 11], target: [0, 1, 0], label: "Front" },
      gears: { position: [2, 3, 6], target: [0, 1, 0], label: "Gears" },
      above: { position: [0, 11, 4], target: [0, 1, 0], label: "Above" },
    },
    ...(subject !== "still" && {
      frame(seconds: number) {
        root.rotation.y = seconds * 0.3;
      },
    }),
    ...(subject === "still" && {
      posed(share: (pose: string) => number) {
        parts[2].position.y = 0.6 + share("gears");
      },
    }),
    relook: materials.relook,
    dispose() {
      for (const part of parts) part.geometry.dispose();
      materials.dispose();
      scene.remove(root);
    },
  };
};

export default setup;
