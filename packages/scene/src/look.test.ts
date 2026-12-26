import { describe, expect, it } from "vitest";
import { LOOK_DEFAULTS, lookFrom, luminance, mix, type Hex } from "./look";

const LIGHT = {
  "--page": "#ffffff",
  "--layer-1": "#f7f7f8",
  "--layer-2": "#efeff1",
  "--text": "#1d1d1f",
  "--selected": "#e6005c",
  "--line-strong": "#000000",
  "--line-width": "3px",
};
const DARK = {
  "--page": "#0b0b0c",
  "--layer-1": "#161617",
  "--layer-2": "#1f1f21",
  "--text": "#f5f5f7",
  "--selected": "#f5f5f7",
};
const from = (tokens: Record<string, string>) =>
  lookFrom(
    (name) => tokens[name] ?? "",
    (color, under): Hex =>
      color === "transparent"
        ? under
        : color.startsWith("#")
          ? color
          : "#000000",
  );

describe("lookFrom", () => {
  it("takes the machine's metal from the lighter of surface and text, and its ink from the darker", () => {
    expect(from(LIGHT).materials).toMatchObject({
      base: "#efeff1",
      raised: "#f7f7f8",
      ink: "#1d1d1f",
      mark: "#e6005c",
    });
    expect(from(DARK).materials).toMatchObject({
      base: "#1f1f21",
      raised: "#f5f5f7",
      ink: "#161617",
    });
  });

  it("knows a dark page, and reads the brand's rule", () => {
    expect(from(LIGHT)).toMatchObject({
      dark: false,
      line: { color: "#000000", width: 3 },
    });
    expect(from(DARK)).toMatchObject({ dark: true, line: { width: 0 } });
  });

  it("falls back to the defaults, and holds a brand's values within range", () => {
    expect(from(LIGHT).lens).toBe(LOOK_DEFAULTS["--orr-scene-lens"]);
    const set = from({
      ...LIGHT,
      "--orr-scene-finish": "4",
      "--orr-scene-light-angle": "-20",
      "--orr-scene-light-contrast": "0",
      "--orr-scene-lens": "3",
    });
    expect(set.materials.finish).toBe(1);
    expect(set.key).toMatchObject({ angle: -20, contrast: 0 });
    expect(set.lens).toBe(20);
  });

  it("never reads the accent, which is kept for focus and the primary button", () => {
    const names: string[] = [];
    lookFrom(
      (name) => (names.push(name), ""),
      (_, under) => under,
    );
    expect(names).not.toContain("--accent");
  });
});

it("mixes and measures colors", () => {
  expect(mix("#ffffff", "#000000", 0.5)).toBe("#808080");
  expect(luminance("#ffffff")).toBeCloseTo(1);
  expect(luminance("#000000")).toBe(0);
});
