// A shadow that can fade. A shadow map only knows drawn or not drawn, so a share of its pixels is left out, spread so
// evenly that the map's own blur mixes them to a flat tone. alphaHash does it with noise, and the noise shows.
import { MeshDepthMaterial } from "three";

/** For `customDepthMaterial`. Its `opacity` is how strong the shadow is, 0 to 1. */
export function fadingShadow(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    // The R2 sequence: any few pixels in a row hold about as many of each level, and no pattern repeats.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <alphahash_fragment>",
      "if (diffuseColor.a <= fract(dot(floor(gl_FragCoord.xy), vec2(0.7548777, 0.5698403)))) discard;",
    );
  };
  return material;
}
