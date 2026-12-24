// A person's own brand: made from a few answers (tokens/new-brand.mjs --mine), kept as source in their app, built into
// the copy by scripts/add-kit.mjs --brand <folder>. Everything here runs from a copy of the repo with no node_modules,
// as a person who cloned it and installed nothing would have it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HERE = fileURLToPath(new URL("..", import.meta.url));
const made: string[] = [];
const temp = (name: string) => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), `orrery ${name} `)),
  );
  made.push(dir);
  return dir;
};
afterAll(() =>
  made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

let repo = "";
beforeAll(() => {
  repo = temp("clone");
  for (const f of [
    "kit",
    "tokens",
    "scripts",
    "artifact",
    "package.json",
    "package-lock.json",
  ])
    fs.cpSync(path.join(HERE, f), path.join(repo, f), { recursive: true });
});

const app = () => {
  const dir = temp("own app");
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "package.json"), "{}");
  return dir;
};
const node = (cwd: string, script: string, args: string[]) =>
  spawnSync(process.execPath, [path.join(repo, script), ...args], {
    cwd,
    encoding: "utf8",
  });

const ANSWERS: Record<string, string> = {
  "--page": "#f4f7f2",
  "--text": "#17261f",
  "--accent": "#0f6b52",
  "--font": "Fernwell Sans",
  "--corners": "10",
};
const mine = (
  cwd: string,
  over: Record<string, string> = {},
  folder = "brand",
) =>
  node(cwd, "tokens/new-brand.mjs", [
    "--mine",
    folder,
    ...Object.entries({ ...ANSWERS, ...over }).flat(),
  ]);
const add = (cwd: string, ...args: string[]) =>
  node(cwd, "scripts/add-kit.mjs", ["--no-install", ...args]);
const read = (...at: string[]) => fs.readFileSync(path.join(...at), "utf8");
const json = (...at: string[]) => JSON.parse(read(...at));

/** WCAG 2.2, worked out here rather than borrowed from the code under test. */
const ratio = (a: string, b: string) => {
  const lum = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("a brand from a few answers", () => {
  it("writes light and dark, keeps every choice, and the kit goes in wearing it", () => {
    const at = app();
    const out = mine(at, { "--name": "fernwell" });
    expect(out.stderr).toBe("");
    expect(out.status).toBe(0);
    const light = json(at, "brand/modes/light.tokens.json").color;
    expect([light.page.$value, light.text.$value, light.accent.$value]).toEqual(
      ["#f4f7f2", "#17261f", "#0f6b52"],
    );
    expect(json(at, "brand/modes/dark.tokens.json").color.page.$value).toMatch(
      /^#/,
    );
    expect(json(at, "brand/brand.tokens.json").font.sans.$value[0]).toBe(
      "Fernwell Sans",
    );

    const added = add(at, "--brand", "./brand");
    expect(added.stderr).toBe("");
    const css = read(at, "src/orrery/brand/fernwell.css");
    expect(css).toContain("--orrery-accent: #0f6b52;");
    expect(css).toContain("prefers-color-scheme: dark");
    expect(read(at, "src/orrery/brand/fernwell.system.css")).toContain(
      "--orrery-kit-font-display: var(--orrery-font-sans);",
    );
    expect(read(at, "src/orrery/orrery.css")).toContain(
      "./brand/fernwell.system.css",
    );
    expect(json(at, "src/orrery/orrery.json")).toMatchObject({
      brand: "fernwell",
      source: "brand",
    });
    expect(
      json(at, "brand/modes/light.tokens.json").color.radius,
    ).toBeUndefined();
    expect(
      json(at, "brand/brand.tokens.json").radius["radius-control"].$value,
    ).toEqual({ value: 10, unit: "px" });
  });

  it("lifts panels and popups off a worked-out dark page", () => {
    const at = app();
    mine(at, { "--page": "#f3f6f1", "--text": "#1c2a23", "--accent": "#2f4fd0" });
    const dark = json(at, "brand/modes/dark.tokens.json").color;
    for (const role of ["layer-1", "layer-2", "floating"]) expect(dark[role].$value).not.toBe(dark.page.$value);
    expect(ratio(dark.accent.$value, dark["layer-2"].$value)).toBeGreaterThanOrEqual(3);
  });

  it("uses the dark colors a person gives, as given", () => {
    const at = app();
    expect(
      mine(at, {
        "--dark-page": "#101814",
        "--dark-text": "#eef4ee",
        "--dark-accent": "#6fd0ae",
      }).status,
    ).toBe(0);
    const dark = json(at, "brand/modes/dark.tokens.json").color;
    expect([dark.page.$value, dark.text.$value, dark.accent.$value]).toEqual([
      "#101814",
      "#eef4ee",
      "#6fd0ae",
    ]);
  });

  it("is never told its fonts are generic: Inter, Plus Jakarta Sans, mono headings", () => {
    for (const [body, heading] of [
      ["Inter", "Plus Jakarta Sans"],
      ["Plus Jakarta Sans", "Space Mono"],
    ]) {
      const at = app();
      const out = mine(at, { "--font": body, "--heading-font": heading });
      expect(out.stderr).toBe("");
      expect(add(at, "--brand", "./brand").stderr).toBe("");
      expect(read(at, "src/orrery/brand/mine.css")).toContain(
        `--orrery-font-display: ${heading.includes(" ") ? `"${heading}"` : heading}`,
      );
      expect(read(at, "src/orrery/brand/mine.system.css")).toContain(
        "--orrery-kit-font-display: var(--orrery-font-display);",
      );
    }
  });

  it("never writes over a brand that is there", () => {
    const at = app();
    mine(at);
    const before = read(at, "brand/brand.tokens.json");
    const out = mine(at, { "--accent": "#1234aa" });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("already");
    expect(read(at, "brand/brand.tokens.json")).toBe(before);
  });

  it("says which answers are missing or not colors", () => {
    const at = app();
    const out = node(at, "tokens/new-brand.mjs", ["--mine", "--page", "#fff"]);
    expect(out.status).toBe(2);
    expect(out.stderr).toMatch(/--text.*--accent.*--font.*--corners/s);
    expect(mine(at, { "--accent": "teal" }).stderr).toMatch(
      /--accent.*teal.*#/s,
    );
    expect(fs.existsSync(path.join(at, "brand"))).toBe(false);
  });
});

describe("a color that can't be read", () => {
  it("is refused, with a passing color that really passes, and nothing written", () => {
    const at = app();
    const out = mine(at, { "--accent": "#ffd400" });
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(
      /accent #ffd400 on the page #f4f7f2 is 1\.\d+:1.*needs 3:1/,
    );
    expect(fs.existsSync(path.join(at, "brand"))).toBe(false);
    const better = /--accent "(#[0-9a-f]{6})"/.exec(out.stderr)![1];
    expect(ratio(better, "#f4f7f2")).toBeGreaterThanOrEqual(3);
    // Nearest: not simply black.
    expect(ratio(better, "#f4f7f2")).toBeLessThan(3.2);
    expect(mine(at, { "--accent": better }).status).toBe(0);
    expect(json(at, "brand/modes/light.tokens.json").color.accent.$value).toBe(
      better,
    );
  });

  it("says so when no color can satisfy both sides", () => {
    const at = app();
    const out = mine(at, {
      "--page": "#ffffff",
      "--on-accent": "#333333",
      "--accent": "#0055ff",
    });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("No accent color can");
    const words = /--on-accent "(#[0-9a-f]{6})"/.exec(out.stderr)![1];
    expect(ratio(words, "#0055ff")).toBeGreaterThanOrEqual(4.5);
    expect(fs.existsSync(path.join(at, "brand"))).toBe(false);
  });

  it("is caught the same way after the person edits the source, and the copy stays as it was", () => {
    const at = app();
    mine(at);
    expect(add(at, "--brand", "./brand").status).toBe(0);
    const before = read(at, "src/orrery/brand/mine.css");
    const file = path.join(at, "brand/modes/light.tokens.json");
    fs.writeFileSync(file, read(file).replace("#17261f", "#c8d0ca"));
    const out = add(at);
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(
      /Light mode: your text color #c8d0ca on the page #f4f7f2 is 1\.\d+:1/,
    );
    expect(out.stderr).toMatch(/passes: #[0-9a-f]{6}/);
    expect(read(at, "src/orrery/brand/mine.css")).toBe(before);
  });
});

describe("the source stays in the app", () => {
  it("is built again when Orrery is brought up to date, with no --brand", () => {
    const at = app();
    mine(at);
    add(at, "--brand", "./brand");
    const file = path.join(at, "brand/modes/light.tokens.json");
    fs.writeFileSync(file, read(file).replace("#0f6b52", "#0a5a44"));
    const out = add(at);
    expect(out.stderr).toBe("");
    expect(read(at, "src/orrery/brand/mine.css")).toContain(
      "--orrery-accent: #0a5a44;",
    );
  });

  it("stays the person's own when its folder is called what a brand of this repo is", () => {
    const at = app();
    mine(at, {}, "launch");
    expect(add(at, "--brand", "./launch").stderr).toBe("");
    expect(add(at).stderr).toBe("");
    expect(json(at, "src/orrery/orrery.json")).toMatchObject({ brand: "mine", source: "launch" });
  });

  it("reads a color written by hand, with no type beside it", () => {
    const at = app();
    mine(at);
    const file = path.join(at, "brand/modes/light.tokens.json");
    const doc = json(file);
    delete doc.color.$type;
    fs.writeFileSync(file, JSON.stringify(doc));
    expect(add(at, "--brand", "./brand").stderr).toBe("");
  });

  it("takes a font file, and copies it beside the brand's CSS", () => {
    const at = app();
    const bytes = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0, 255, 128, 10]);
    fs.writeFileSync(path.join(at, "Fernwell-Bold.woff2"), bytes);
    const out = mine(at, { "--font": "./Fernwell-Bold.woff2" });
    expect(out.stderr).toBe("");
    expect(
      fs.readFileSync(path.join(at, "brand/fonts/Fernwell-Bold.woff2")),
    ).toEqual(bytes);
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    expect(
      fs.readFileSync(
        path.join(at, "src/orrery/brand/fonts/Fernwell-Bold.woff2"),
      ),
    ).toEqual(bytes);
    const css = read(at, "src/orrery/brand/mine.css");
    expect(css).toMatch(
      /@font-face \{[^}]*font-family: "Fernwell";[^}]*url\("\.\/fonts\/Fernwell-Bold\.woff2"\)[^}]*font-weight: 700;/,
    );
    expect(add(at, "--status").stdout).toContain("as Orrery made it");
  });

  it("takes a web address for a font, on the stylesheet's first line", () => {
    const at = app();
    const url =
      "https://fonts.googleapis.com/css2?family=Karla:wght@400;700&display=swap";
    expect(mine(at, { "--font": url }).stderr).toBe("");
    add(at, "--brand", "./brand");
    expect(read(at, "src/orrery/orrery.css").split("\n")[0]).toBe(
      `@import url("${url}");`,
    );
    expect(read(at, "src/orrery/brand/mine.css")).toContain(
      "--orrery-font-sans: Karla,",
    );
  });

  it("can be a copy of one of this repo's brand folders, and comes out the same", () => {
    const at = app();
    fs.cpSync(path.join(repo, "tokens/brands/launch"), path.join(at, "brand"), {
      recursive: true,
    });
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    const other = app();
    add(other, "--brand", "launch");
    // All but the first line, which says where each was built from.
    const both = (dir: string) =>
      ["launch.css", "launch.system.css"].map((f) =>
        read(dir, "src/orrery/brand", f).replace(/^.*\n/, ""),
      );
    expect(both(at)).toEqual(both(other));
  });

  it("is named plainly when the folder is missing or its files are broken", () => {
    const at = app();
    expect(add(at, "--brand", "./nope").stderr).toMatch(/no folder.*nope/);
    fs.mkdirSync(path.join(at, "empty"));
    expect(add(at, "--brand", "./empty").stderr).toMatch(
      /empty.*brand\.tokens\.json/,
    );
    mine(at);
    const light = path.join(at, "brand/modes/light.tokens.json");
    const good = read(light);
    fs.writeFileSync(light, "{ not json");
    expect(add(at, "--brand", "./brand").stderr).toMatch(
      /light\.tokens\.json.*JSON/,
    );
    fs.rmSync(light);
    expect(add(at, "--brand", "./brand").stderr).toMatch(
      /modes\/light\.tokens\.json.*missing/,
    );
    fs.writeFileSync(light, good.replace("#0f6b52", "greenish"));
    expect(add(at, "--brand", "./brand").stderr).toMatch(
      /color\.accent.*greenish/,
    );
    expect(fs.existsSync(path.join(at, "src/orrery"))).toBe(false);
  });
});
