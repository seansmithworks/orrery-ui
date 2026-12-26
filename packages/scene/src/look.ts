// Brand to light. Reads the page's color roles and the four scene properties, and returns plain values.
// No three.js here: a product that brings its own renderer can use this file alone.

/** A color as "#rrggbb", whatever notation the token used. */
export type Hex = string;

export type SceneLook = {
  /** The page behind the scene. Light bounces off it. */
  ground: Hex;
  /** The main light, and how soft or hard it falls. */
  key: {
    color: Hex;
    /** Degrees the light comes round from the front. Negative is from the left. */
    angle: number;
    /** 0 is a soft, even room; 1 is one hard lamp. */
    contrast: number;
  };
  /** The light from everywhere else. */
  fill: Hex;
  materials: {
    /** Stands, plinths and plates. */
    base: Hex;
    /** The machine: arms, rings and shafts. Always the lighter of the surface and the text. */
    raised: Hex;
    /** The dark parts. Always the darker of the two. */
    ink: Hex;
    /** The one part that stands for "this one": the brand's selected color. */
    mark: Hex;
    /** 0 is paint, 1 is polished metal. */
    finish: number;
  };
  /** The brand's drawn line. A brand with thick rules gets an outlined scene. */
  line: { color: Hex; width: number };
  /** Millimeters, as on a 35mm camera. A shorter lens stands closer, so the subject keeps its size. */
  lens: number;
  /** The page is dark. */
  dark: boolean;
};

/** UN-DIALED. What a brand gets until it sets the property of the same name. */
export const LOOK_DEFAULTS = {
  "--orr-scene-finish": 0.8,
  "--orr-scene-light-angle": -38,
  "--orr-scene-light-contrast": 0.45,
  "--orr-scene-lens": 70,
} as const;

/** UN-DIALED. The brand's line, in px, from which a scene is drawn with outlines. */
export const OUTLINE_FROM = 2;

type Rgb = [number, number, number];
const rgb = (hex: Hex): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
export const toHex = (channels: ArrayLike<number>): Hex =>
  "#" +
  [0, 1, 2]
    .map((i) => Math.round(channels[i]).toString(16).padStart(2, "0"))
    .join("");

/** `share` of `a` over `b`. */
export function mix(a: Hex, b: Hex, share: number): Hex {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v * share + y[i] * (1 - share)));
}

/** WCAG relative luminance, 0 to 1. */
export function luminance(hex: Hex): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const clamp = (v: number, low: number, high: number) =>
  Math.min(high, Math.max(low, v));

/**
 * The mapping, with the browser left out. `value` returns a custom property's text ("" when unset);
 * `paint` turns a CSS color into a hex as it looks over `under`.
 */
export function lookFrom(
  value: (name: string) => string,
  paint: (color: string, under: Hex) => Hex,
): SceneLook {
  const number = (name: keyof typeof LOOK_DEFAULTS) => {
    const n = parseFloat(value(name));
    return Number.isFinite(n) ? n : LOOK_DEFAULTS[name];
  };
  const ground = paint(value("--page") || "white", "#ffffff");
  const role = (name: string, fallback: string) =>
    paint(value(name) || fallback, ground);
  const text = role("--text", "black");
  const surface = role("--layer-1", "transparent");
  const [light, deep] =
    luminance(surface) > luminance(text) ? [surface, text] : [text, surface];
  const dark = luminance(ground) < 0.18;
  return {
    ground,
    // A white lamp with a little of the page in it, so nothing looks cut out of another picture.
    key: {
      color: mix("#ffffff", ground, dark ? 1 : 0.92),
      angle: number("--orr-scene-light-angle"),
      contrast: clamp(number("--orr-scene-light-contrast"), 0, 1),
    },
    fill: mix("#ffffff", ground, dark ? 0.12 : 0.8),
    materials: {
      base: role("--layer-2", "transparent"),
      raised: light,
      ink: deep,
      mark: role("--selected", text),
      finish: clamp(number("--orr-scene-finish"), 0, 1),
    },
    line: {
      color: role("--line-strong", text),
      width: parseFloat(value("--line-width")) || 0,
    },
    lens: clamp(number("--orr-scene-lens"), 20, 200),
    dark,
  };
}

let pen: CanvasRenderingContext2D | null = null;

/**
 * The brand's look where `element` sits. three.js cannot parse oklch or color-mix, so every color is
 * painted to one pixel and read back.
 */
export function readLook(element: Element): SceneLook {
  const style = getComputedStyle(element);
  if (!pen) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    pen = canvas.getContext("2d", { willReadFrequently: true });
  }
  const ctx = pen;
  return lookFrom(
    (name) => style.getPropertyValue(name).trim(),
    (color, under) => {
      if (!ctx) return under;
      ctx.fillStyle = under;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return toHex(ctx.getImageData(0, 0, 1, 1).data);
    },
  );
}
