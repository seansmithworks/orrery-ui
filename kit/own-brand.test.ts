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
    "jobs",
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
    const built = colorsOf(at, "dark");
    const line = built["accent-line"] === "{color.accent}" ? built.accent : built["accent-line"];
    expect(ratio(line, built["layer-2"])).toBeGreaterThanOrEqual(3);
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
  it("is only a fill no ink reads on: the words given for it, named with words that pass", () => {
    const at = app();
    const out = mine(at, {
      "--page": "#ffffff",
      "--on-accent": "#333333",
      "--accent": "#0055ff",
    });
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(/#333333 on .*#0055ff is \d\.\d+:1/);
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

/** The brand's light or dark colors, as written. */
/** The brand's colors as it builds them, mode by mode, a pointer written "{color.<role>}" as in the files. */
const colorsOf = (at: string, mode: string): Record<string, string> => {
  const css = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const { buildBrand } = await import(${JSON.stringify(path.join(repo, "tokens/lib/brand-folder.mjs"))});
       process.stdout.write(buildBrand(${JSON.stringify(path.join(at, "brand"))}).css);`,
    ],
    { encoding: "utf8" },
  ).stdout;
  const block =
    mode === "dark" && css.includes(':root[data-theme="dark"] {\n')
      ? css.slice(css.indexOf(':root[data-theme="dark"]'))
      : css.slice(css.indexOf(":root {"));
  return Object.fromEntries(
    [...block.slice(0, block.indexOf("}")).matchAll(/--([\w-]+):\s*([^;]+);/g)].map(
      ([, role, value]) => [role, value.replace(/^var\(--([\w-]+)\)$/, "{color.$1}")],
    ),
  );
};
/** A brand made from the answers, then one of its files edited. */
const edited = (file: string, edit: (doc: any) => void, over: Record<string, string> = {}) => {
  const at = app();
  expect(mine(at, over).stderr).toBe("");
  const doc = json(at, "brand", file);
  edit(doc);
  fs.writeFileSync(path.join(at, "brand", file), JSON.stringify(doc));
  return at;
};
const light = "modes/light.tokens.json";

describe("a color that points at what it sits on", () => {
  it.each([
    ["on-accent", "accent"],
    ["on-negative", "negative"],
    ["scale-4-ink", "scale-4"],
  ])("is measured: %s on %s", (role, ground) => {
    const at = edited(light, (d) => (d.color[role] = { $value: `{color.${ground}}` }));
    const out = add(at, "--brand", "./brand");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("1.00:1");
    expect(out.stderr).toContain(role === "on-accent" ? "words-on-accent" : `color.${role}`);
    expect(out.stderr).toMatch(new RegExp(`\\(color\\.${role} in`));
    expect(fs.existsSync(path.join(at, "src/orrery"))).toBe(false);
  });

  it("names the role that was pointed, when text points at the page", () => {
    const at = edited(light, (d) => (d.color.text = { $value: "{color.page}" }));
    const out = add(at, "--brand", "./brand");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("Nearest text color that passes");
    expect(out.stderr).not.toMatch(/No color\.layer|Change color\.page|No color\.page/);
  });
});

describe("a value in a brand file", () => {
  const hostile = "x} body{display:none}";
  it.each<[string, string, (doc: any) => void]>([
    ["a font family with a brace", "brand.tokens.json", (d) => (d.font.sans.$value = [hostile])],
    ["a font family with an import", "brand.tokens.json", (d) => (d.font.sans.$value = ['a;}@import url("https://evil.example/x.css");'])],
    ["a radius unit", "brand.tokens.json", (d) => (d.radius["radius-control"].$value.unit = `px;} ${hostile}`)],
    ["a radius value", "brand.tokens.json", (d) => (d.radius["radius-control"].$value.value = `0} ${hostile}`)],
    ["a shadow blur", light, (d) => (d.shadow = { "shadow-lift": { $value: [shadow({ blur: { value: `0} ${hostile}`, unit: "px" } })] } })],
    ["a shadow color", light, (d) => (d.shadow = { "shadow-lift": { $value: [shadow({ color: { colorSpace: "hsl", components: [0, 0, 0], hex: `#000} ${hostile}` } })] } })],
    ["a line height", "brand.tokens.json", (d) => (d.type = { "line-height": { "14": { $type: "number", $value: `1} ${hostile}` } } })],
    ["a token's name", light, (d) => (d.color[hostile] = { $value: "#000000" })],
  ])("can't write CSS of its own: %s", (_, file, edit) => {
    const at = edited(file, edit);
    const out = add(at, "--brand", "./brand");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("can't be built");
    expect(fs.existsSync(path.join(at, "src/orrery"))).toBe(false);
  });

  it("keeps an apostrophe in a typeface name, quoted", () => {
    const at = app();
    expect(mine(at, { "--font": "O'Neil" }).stderr).toBe("");
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    expect(read(at, "src/orrery/brand/mine.css")).toContain(`--orrery-font-sans: "O'Neil",`);
  });
});

function shadow(over: object) {
  const px = { value: 1, unit: "px" };
  return { color: { colorSpace: "srgb", components: [0, 0, 0] }, offsetX: px, offsetY: px, blur: px, spread: px, ...over };
}

describe("nothing is written over, or outside the app", () => {
  const put = (at: string, file: string, text = "mine") => {
    fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true });
    fs.writeFileSync(path.join(at, file), text);
  };

  it.each(["brand/modes/light.tokens.json", "brand/elevation.tokens.json", "brand/modes/extra.tokens.json"])("stops at a %s that is there", (file) => {
    const at = app();
    put(at, file);
    const out = mine(at);
    expect(out.status).toBe(1);
    expect(out.stderr).toContain(file);
    expect(read(at, file)).toBe("mine");
    expect(fs.existsSync(path.join(at, "brand/brand.tokens.json"))).toBe(false);
  });

  it("stops at a font of the same name", () => {
    const at = app();
    put(at, "F.woff2", "new");
    put(at, "brand/fonts/F.woff2", "old");
    const out = mine(at, { "--font": "./F.woff2" });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("brand/fonts/F.woff2");
    expect(read(at, "brand/fonts/F.woff2")).toBe("old");
  });

  it("stops at two font files with one name", () => {
    const at = app();
    put(at, "a/F.woff2", "a");
    put(at, "b/F.woff2", "b");
    const out = node(at, "tokens/new-brand.mjs", ["--mine", ...Object.entries({ ...ANSWERS, "--font": "F=./a/F.woff2" }).flat(), "--font", "F=./b/F.woff2"]);
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(/a\/F\.woff2.*b\/F\.woff2/s);
    expect(fs.existsSync(path.join(at, "brand"))).toBe(false);
  });

  it("follows links first, and refuses what leads out", () => {
    const away = temp("elsewhere");
    const linked = app();
    fs.symlinkSync(away, path.join(linked, "brand"));
    expect(mine(linked).stderr).toContain("outside your app");
    expect(fs.readdirSync(away)).toEqual([]);

    const file = app();
    fs.mkdirSync(path.join(file, "brand"));
    fs.symlinkSync(path.join(away, "victim.json"), path.join(file, "brand/elevation.tokens.json"));
    expect(mine(file).stderr).toContain("outside your app");
    expect(fs.readdirSync(away)).toEqual([]);

    const up = app();
    const out = mine(up, {}, "../brand-outside");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("outside your app");
    expect(fs.existsSync(path.join(up, "../brand-outside"))).toBe(false);
  });

  it("builds only a brand folder that is in the app", () => {
    const other = app();
    mine(other);
    const at = app();
    const out = add(at, "--brand", path.join(other, "brand"));
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("outside your app");
  });
});

describe("what was given and what was worked out", () => {
  it("is listed", () => {
    const at = app();
    const out = mine(at);
    expect(out.stdout).toMatch(/You gave: .*#f4f7f2.*#17261f.*#0f6b52.*Fernwell Sans.*10/);
    for (const what of ["panels", "borders", "quiet text", "success, warning and error colors", "chart shades", "15px", "3px"]) expect(out.stdout).toContain(what);
  });

  it("keeps the words color given for the accent in dark too", () => {
    for (const words of ["#ffd400", "#fff6e0"]) {
      const at = app();
      expect(mine(at, { "--accent": "#0b1f3a", "--on-accent": words }).stderr).toBe("");
      expect(colorsOf(at, "dark")).toMatchObject({ accent: "#0b1f3a", "on-accent": words });
    }
  });

  it("asks, rather than making up a dark page for a page that is already dark", () => {
    const at = app();
    const out = mine(at, { "--page": "#141414", "--text": "#eeeeee", "--accent": "#6fd0ae", "--dark-accent": "#6fd0ae" });
    expect(out.status).toBe(2);
    expect(out.stderr).toContain("--dark-page");
    expect(fs.existsSync(path.join(at, "brand"))).toBe(false);
  });
});

describe("the commands as they are written", () => {
  /** A folder holding orrery-ui and a fresh app beside it, with the two packages already listed so nothing installs. */
  const beside = () => {
    const root = temp("as written");
    fs.symlinkSync(repo, path.join(root, "orrery-ui"));
    const at = path.join(root, "app");
    fs.mkdirSync(path.join(at, "src"), { recursive: true });
    const { packages } = json(repo, "package-lock.json");
    // The chat's too: the guide's commands add it, and nothing here may install.
    const dependencies = Object.fromEntries(["@ui-sdk/react", "@ui-sdk/core", "markdown-to-jsx", "remend"].map((n) => [n, packages[`node_modules/${n}`].version]));
    fs.writeFileSync(path.join(at, "package.json"), JSON.stringify({ dependencies }));
    return at;
  };
  const sh = (cwd: string, script: string) => spawnSync("bash", ["-ec", script], { cwd, encoding: "utf8" });
  const blocks = (file: string) =>
    [...read(repo, file).split("## Your brand")[1].split("\n## ")[0].matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);

  it.each(["kit/README.md", "scripts/add-kit/guide.md"])("run from %s", (file) => {
    const at = beside();
    const found = blocks(file);
    expect(found.length).toBeGreaterThan(0);
    for (const block of found) {
      const out = sh(at, block.replaceAll("<orrery-ui>", "../orrery-ui").replaceAll("{{folder}}", "src/orrery").replaceAll("{{dir}}", "src/orrery"));
      expect(out.stderr).toBe("");
      expect(out.status).toBe(0);
    }
    expect(fs.existsSync(path.join(at, "src/orrery/brand/mine.css"))).toBe(true);
  });

  it.each([
    ["a brand of Orrery's", "src/orrery"],
    ["their own brand", "src/orrery"],
    ["a brand of Orrery's", "my ui"],
    ["their own brand", "my ui"],
  ])("run from the AGENTS.md copied for %s, in %s", (which, folder) => {
    const first = beside();
    if (which === "their own brand") {
      expect(mine(first).stderr).toBe("");
      expect(add(first, folder, "--brand", "./brand").stderr).toBe("");
    } else expect(add(first, folder, "--brand", "launch").stderr).toBe("");
    const guide = read(first, `${folder}/AGENTS.md`);
    const commands = [...guide.matchAll(/```bash\n([\s\S]*?)```/g), ...guide.matchAll(/`(node <orrery-ui>[^`]*)`/g)].map((m) => m[1])
      // Needs the app running; example/check-app.spec.ts runs it.
      .filter((command) => !command.includes("check-app.mjs"));
    expect(commands.length).toBeGreaterThan(1);
    // In an app that has no brand yet: the commands make one, then point the copy at it.
    const at = beside();
    expect(add(at, folder).stderr).toBe("");
    expect(commands.filter((command) => command.includes("--job chat"))).toHaveLength(1);
    for (const command of commands) {
      const out = sh(at, command.replaceAll("<orrery-ui>", "../orrery-ui").replaceAll("<name>", "launch"));
      expect(out.stderr, command).toBe("");
      expect(out.status, command).toBe(0);
    }
    expect(fs.existsSync(path.join(at, folder, "jobs/chat/chat.md"))).toBe(true);
  });

  it("names the two brand folders so they can't be mixed up", () => {
    const at = app();
    mine(at);
    add(at, "--brand", "./brand");
    const guide = read(at, "src/orrery/AGENTS.md");
    expect(guide).toContain("`./brand/`");
    expect(guide).toContain("Don't edit `src/orrery/brand/`");
    expect(guide).not.toContain("Don't edit `brand/`");
  });

  it("prints a next step that runs, for a folder with a space in its name", () => {
    const at = beside();
    const out = mine(at, {}, "my brand");
    const next = /Next, from your app's folder: (.*)/.exec(out.stdout)![1];
    expect(sh(at, next).stderr).toBe("");
    expect(fs.existsSync(path.join(at, "src/orrery/brand/mine.css"))).toBe(true);
  });
});

describe("a brand that looks designed", () => {
  it("leaves panels a step off the page under a pale color", () => {
    for (const accent of ["#ffd400", "#39ff14", "#ffc2d9"]) {
      const at = app();
      expect(mine(at, { "--page": "#ffffff", "--accent": accent }).stderr).toBe("");
      expect(ratio(colorsOf(at, "light")["layer-2"], "#ffffff")).toBeGreaterThan(1.08);
    }
  });

  it("keeps delete apart from a red accent, and says so", () => {
    const at = app();
    const out = mine(at, { "--accent": "#d01f1f" });
    expect(out.stdout).toMatch(/close to your accent.*delete/i);
    for (const mode of ["light", "dark"]) expect(ratio(colorsOf(at, mode).negative, colorsOf(at, mode).accent)).toBeGreaterThan(1.4);
  });

  it("says when delete can't be solid red on a red page", () => {
    const at = app();
    const out = mine(at, { "--page": "#c1121f", "--text": "#ffffff", "--accent": "#ffffff" });
    expect(out.status).toBe(0);
    expect(out.stdout).toMatch(/delete button/i);
  });

  it("says how to keep the copy when the brand folder is gone", () => {
    const at = app();
    mine(at);
    add(at, "--brand", "./brand");
    fs.renameSync(path.join(at, "brand"), path.join(at, "moved"));
    const out = add(at);
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("was built from brand/");
    expect(out.stderr).toMatch(/keep the copy/i);
  });
});

describe("what the second review found", () => {
  it.each<[string, (doc: any) => void]>([
    ["a line height that is words", (d) => (d.type = { "line-height": { $type: "fontFamily", "14": { $value: "1 /*" } } })],
    ["a new line height that says it is a typeface", (d) => (d.type = { "line-height": { "99": { $type: "fontFamily", $value: "1 /*" } } })],
    ["a spring value", (d) => (d.$extensions["com.orrery"].motion = { spring: { open: { stiffness: "1 /*" } } })],
    ["a text color that says it is a number", (d) => (d.color = { text: { $type: "number", $value: "#111111" } })],
  ])("refuses %s in plain words", (_, edit) => {
    const at = edited("brand.tokens.json", edit);
    for (const m of ["light", "dark"]) {
      const doc = json(at, "brand/modes", `${m}.tokens.json`);
      if (_.startsWith("a text color")) (doc.color.text = { $type: "number", $value: "#111111" }), fs.writeFileSync(path.join(at, "brand/modes", `${m}.tokens.json`), JSON.stringify(doc));
    }
    const out = add(at, "--brand", "./brand");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("can't be built");
    expect(out.stderr).toMatch(/must be (a number|an srgb color)/);
    expect(fs.existsSync(path.join(at, "src/orrery"))).toBe(false);
  });

  it.each(["modes", "fonts"])("says plainly that %s is a file, not a folder", (name) => {
    const at = app();
    fs.mkdirSync(path.join(at, "brand"));
    fs.writeFileSync(path.join(at, "brand", name), "mine");
    fs.writeFileSync(path.join(at, "F.woff2"), "f");
    const out = mine(at, { "--font": "./F.woff2" });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain(`brand/${name} is a file, not a folder`);
    expect(out.stderr).not.toMatch(/ENOTDIR|EEXIST/);
    expect(read(at, "brand", name)).toBe("mine");
  });

  it("says modes is a file when building a brand, too", () => {
    const at = app();
    mine(at);
    fs.renameSync(path.join(at, "brand/modes"), path.join(at, "kept"));
    fs.writeFileSync(path.join(at, "brand/modes"), "mine");
    expect(add(at, "--brand", "./brand").stderr).toContain("brand/modes is a file, not a folder");
  });

  it("lists the --mine answers under --help", () => {
    const out = node(app(), "tokens/new-brand.mjs", ["--help"]);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("--mine [folder]");
    expect(out.stdout).toContain("--dark-accent");
    expect(out.stdout).toContain("--seed");
  });

  it("says both dark colors a dark page needs, in the README", () => {
    expect(read(repo, "kit/README.md")).toMatch(/unless you give both `--dark-page` and `--dark-text`/);
  });

  it("says to copy in a brand folder that is outside the app", () => {
    const other = app();
    mine(other);
    const at = app();
    const out = add(at, "--brand", path.relative(at, path.join(other, "brand")));
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("outside your app");
    expect(out.stderr).toMatch(/copy the folder into your app/i);
  });
});

const GROUNDS = ["page", "layer-1", "layer-2", "field", "floating"];
/** The edge a brand draws on its filled button: 1 or 0, the one value that turns it on or off. */
const edgeOf = (at: string) => {
  expect(add(at, "--brand", "./brand").stderr).toBe("");
  return Number(/--orrery-kit-accent-edge: (\d);/.exec(read(at, "src/orrery/brand/mine.system.css"))![1]);
};

describe("a brand color keeps its exact fill; rings and thin marks get a line color", () => {
  it.each([
    ["yellow", "#ffd400"],
    ["pink", "#ffc2d9"],
    ["lime", "#c6ff00"],
    ["white", "#ffffff"],
    ["navy", "#0b1f3a"],
    ["red", "#d01f1f"],
    ["black", "#000000"],
  ])("%s on a white page, light and dark", (name, accent) => {
    const at = app();
    const out = mine(at, { "--page": "#ffffff", "--accent": accent });
    expect(out.stderr).toBe("");
    // A color with no hue that all but disappears into a page gives way to the words color there.
    const turned = ({ white: "light", black: "dark" } as Record<string, string>)[name];
    const lines: string[] = [];
    for (const mode of ["light", "dark"]) {
      const c = colorsOf(at, mode);
      const fill = mode === turned ? c.text : accent;
      expect(c.accent).toBe(fill);
      expect(c.selected).toBe("{color.accent}");
      expect(c["selected-line"]).toBe("{color.accent-line}");
      expect(ratio(c["on-accent"], fill)).toBeGreaterThanOrEqual(4.5);
      const line = c["accent-line"] === "{color.accent}" ? fill : c["accent-line"];
      lines.push(c["accent-line"]);
      for (const g of GROUNDS)
        expect(ratio(line, c[g]), `${mode}: line ${line} on ${g} ${c[g]}`).toBeGreaterThanOrEqual(3);
      // A color that already reads is its own line: nothing is made up beside it.
      if (ratio(fill, c.page) >= 3 && ratio(fill, c["layer-2"]) >= 3 && ratio(fill, c.floating) >= 3)
        expect(c["accent-line"]).toBe("{color.accent}");
    }
    expect(edgeOf(at)).toBe(lines.every((l) => l === "{color.accent}") ? 0 : 1);
    expect(add(at, "--brand", "./brand").stderr).toBe("");
  });

  it("says what was given and what was worked out, mode by mode", () => {
    const at = app();
    const out = mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
    const line = colorsOf(at, "light")["accent-line"];
    expect(out.stdout).toMatch(/You gave: .*#ffd400/);
    expect(out.stdout).toMatch(new RegExp(`Light mode: your accent #ffd400 is \\d\\.\\d+:1 on the page.*${line}`));
    expect(out.stdout).toContain("accent-edge");
  });

  it("draws no edge for a color that reads, and says nothing about one", () => {
    const at = app();
    const out = mine(at);
    expect(colorsOf(at, "light")["accent-line"]).toBe("{color.accent}");
    expect(out.stdout).not.toMatch(/Light mode: your accent/);
  });

  it("keeps a navy navy in dark, with a lighter line", () => {
    const at = app();
    mine(at, { "--accent": "#0b1f3a" });
    const dark = colorsOf(at, "dark");
    expect(dark.accent).toBe("#0b1f3a");
    const [r, , b] = [1, 3, 5].map((i) => parseInt(dark["accent-line"].slice(i, i + 2), 16));
    expect(b - r).toBeGreaterThan(40);
    expect(ratio(dark["accent-line"], dark.page)).toBeGreaterThanOrEqual(3);
  });

  it("keeps a red page red in dark, deeper", () => {
    const at = app();
    expect(mine(at, { "--page": "#e8333f", "--text": "#140204", "--accent": "#ffffff" }).stderr).toBe("");
    const dark = colorsOf(at, "dark");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(dark.page.slice(i, i + 2), 16));
    expect(r - Math.max(g, b)).toBeGreaterThan(40);
    expect(ratio(dark.page, "#000000")).toBeLessThan(3);
    expect(dark.accent).toBe("#ffffff");
  });

  it("is refused when a person's own line color does not read, naming the line", () => {
    const at = edited(light, (d) => (d.color["accent-line"] = { $value: "#eeeeee" }));
    const out = add(at, "--brand", "./brand");
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("accent-line");
  });

  it("colors the chart's shades from the line, so a bar is seen", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
    for (const mode of ["light", "dark"]) {
      const c = colorsOf(at, mode);
      expect(ratio(c["scale-4"], c.page)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the colored block, for a person's own brand", () => {
  it("is built for a pale color, with the block's lines in its ink", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    const css = read(at, "src/orrery/brand/mine.system.css");
    const ink = /--orrery-ground-accent-accent: (#[0-9a-f]{6});/.exec(css)![1];
    expect(css).toContain(`--orrery-ground-accent-accent-line: ${ink};`);
    expect(css).toContain(`--orrery-ground-accent-selected-line: ${ink};`);
  });

  it("is left out, and said, where words on it can't be read", () => {
    const at = app();
    const out = mine(at, { "--page": "#c1121f", "--text": "#ffffff", "--accent": "#ffffff" });
    expect(out.status).toBe(0);
    expect(out.stdout).toMatch(/data-ground="accent".*off for this brand/);
    const added = add(at, "--brand", "./brand");
    expect(added.status).toBe(0);
    expect(added.stdout).toContain("off for this brand");
    expect(read(at, "src/orrery/brand/mine.system.css")).not.toContain("--orrery-ground-accent-page");
  });
});

describe("a color with no hue that disappears into a page", () => {
  it.each([
    ["black", "#111111", "dark", "--dark-accent"],
    ["white", "#ffffff", "light", "--light-accent"],
  ])("%s is the words color in %s, said with the flag that keeps it", (_, accent, mode, flag) => {
    const at = app();
    const out = mine(at, { "--page": "#ffffff", "--accent": accent });
    const c = colorsOf(at, mode);
    expect(c.accent).toBe(c.text);
    expect(c["on-accent"]).toBe(c.page);
    expect(out.stdout).toContain(`${flag} "${accent}"`);
    expect(out.stdout).toContain(c.text);

    const kept = app();
    const again = mine(kept, { "--page": "#ffffff", "--accent": accent, [flag]: accent });
    expect(again.stderr).toBe("");
    expect(colorsOf(kept, mode).accent).toBe(accent);
    expect(again.stdout).not.toContain(`${flag} "${accent}"`);
  });

  it("is kept on a dark page the person gave with it", () => {
    const at = app();
    const out = mine(at, { "--page": "#141414", "--text": "#eeeeee", "--accent": "#111111" });
    expect(out.stderr).toBe("");
    expect(colorsOf(at, "dark").accent).toBe("#111111");
  });

  it("leaves a color with a hue as it is", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#0b1f3a" });
    expect(colorsOf(at, "dark").accent).toBe("#0b1f3a");
  });
});

/** `from` moved toward `to`, as CSS color-mix(in srgb) draws it, to the 8 bits a screen holds. */
const blend = (from: string, to: string, share: number) =>
  "#" +
  [1, 3, 5]
    .map((i) => {
      const [a, b] = [from, to].map((h) => parseInt(h.slice(i, i + 2), 16));
      return Math.round(a + (b - a) * share).toString(16).padStart(2, "0");
    })
    .join("");

describe("words on a person's own color, at rest, under the pointer and pressed", () => {
  it("read in all three for 400 seeded accents on a light, a tinted and a dark page, both modes", async () => {
    const { colorsFor } = await import(path.join(repo, "tokens/lib/mine.mjs"));
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) % 256;
    const hex = () =>
      "#" + [next(), next(), next()].map((v) => v.toString(16).padStart(2, "0")).join("");
    const accents = ["#d01f1f", "#d13d5f", "#ffd400", "#0b1f3a", "#000000", "#ffffff"];
    while (accents.length < 406) accents.push(hex());
    const short: string[] = [];
    let away = 0;
    for (const [page, text] of [
      ["#ffffff", "#111111"],
      ["#f4f7f2", "#17261f"],
      ["#14171a", "#f2f4f5"],
      ["#c1121f", "#ffffff"],
    ])
      for (const accent of accents)
        for (const m of colorsFor({ page, text, accent })) {
          for (const role of ["accent", "negative"]) {
            const fill = m.color[role],
              words = m.color[`on-${role}`];
            const state = m.states[role] ?? words;
            if (m.states[role]) away++;
            for (const share of [0, 0.07, 0.12]) {
              const got = ratio(words, blend(fill, state, share));
              if (got < 4.5)
                short.push(`${page} ${accent} ${m.id} ${role} ${words} at ${share}: ${got.toFixed(2)}`);
            }
          }
          // A pressed toggle as most brands draw it: a tint of the selected color over the page, under the text color.
          const tint = blend(m.color.page, m.color.accent, 0.18);
          const held = m.states.toggle ?? m.color.text;
          for (const share of [0, 0.07, 0.12]) {
            const got = ratio(m.color.text, blend(tint, held, share));
            // A page whose words only just read can't be tinted at all: that is the rest state, not the press.
            if (ratio(m.color.text, tint) >= 4.5 && got < 4.5)
              short.push(`${page} ${accent} ${m.id} toggle at ${share}: ${got.toFixed(2)}`);
          }
        }
    expect(short.slice(0, 10)).toEqual([]);
    expect(away).toBeGreaterThan(0);
  }, 120_000);

  it("keeps the exact color and shades away only where no words color holds", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#d13d5f" });
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    const css = read(at, "src/orrery/brand/mine.system.css");
    expect(css).toMatch(/--orrery-accent-state: #(000000|ffffff);/);
    expect(read(at, "src/orrery/brand/mine.css")).toContain("--orrery-accent: #d13d5f;");
  });

  it("changes nothing for a copy of one of this repo's brands", () => {
    const at = app();
    fs.cpSync(path.join(repo, "tokens/brands/riot"), path.join(at, "brand"), { recursive: true });
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    expect(read(at, "src/orrery/brand/riot.system.css")).not.toMatch(
      /--orrery-(accent|negative|selected|toggle)-state:/,
    );
  });

  it("refuses a person's own words color under 4.5:1, even one that would pass 3:1", () => {
    // #777777 on the page's white is 4.48:1.
    const out = mine(app(), { "--accent": "#ffffff", "--on-accent": "#777777", "--page": "#14171a", "--text": "#f2f4f5" });
    expect(out.status).toBe(1);
    expect(out.stderr).toContain("words need 4.5:1");
    // Refused by the answer itself, with the flag to change, not later by the build.
    expect(out.stderr).toContain("Words that read on it: --on-accent");
  });
});

describe("an app that runs its own dark mode", () => {
  it("holds no dark rule of the system's in its brand files, and every dark value once", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#d13d5f", "--dark-accent": "#777777" });
    expect(add(at, "--brand", "./brand", "--dark", "app").stderr).toBe("");
    for (const f of ["mine.css", "mine.system.css"]) {
      const css = read(at, "src/orrery/brand", f);
      expect(css, f).not.toContain("prefers-color-scheme");
      expect(css.match(/^\.dark, \[data-theme="dark"\] \{/gm) ?? [], f).toHaveLength(1);
    }
  });
});

describe("a value worked out at each build", () => {
  const files = (at: string) =>
    ["brand/modes/light.tokens.json", "brand/modes/dark.tokens.json", "brand/brand.tokens.json"].map((f) => read(at, f));
  const change = (at: string, edit: (color: any) => void) => {
    for (const mode of ["light", "dark"]) {
      const file = path.join(at, `brand/modes/${mode}.tokens.json`);
      const doc = json(file);
      edit(doc.color);
      fs.writeFileSync(file, JSON.stringify(doc));
    }
  };
  const built = (at: string) => {
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    return read(at, "src/orrery/brand/mine.css") + read(at, "src/orrery/brand/mine.system.css");
  };

  it("leaves no old hex in the file to mislead", () => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
    for (const mode of ["light", "dark"]) {
      const color = json(at, `brand/modes/${mode}.tokens.json`).color;
      for (const role of ["accent-line", "on-negative", "scale-4"]) expect(color[role].$value, `${mode} ${role}`).toBeUndefined();
    }
  });

  it.each<[string, (color: any) => void]>([
    ["its $value", (c) => ["accent-line", "on-accent", "scale-4"].forEach((r) => delete c[r].$value)],
    ["the whole entry", (c) => ["accent-line", "on-accent", "scale-4"].forEach((r) => delete c[r])],
  ])("is worked out again when %s is deleted", (_, edit) => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
    const before = built(at);
    change(at, edit);
    // An entry put back comes last in its file, so the order of the lines may differ.
    expect(built(at).split("\n").sort()).toEqual(before.split("\n").sort());
  });

  it("writes nothing back into the person's files", () => {
    const at = app();
    mine(at);
    const before = files(at);
    built(at);
    expect(files(at)).toEqual(before);
  });

  it.each([
    ["a pale accent gains the edge", "#2f8f6f", "#ffd400", 1],
    ["an accent that reads loses it", "#ffd400", "#2f8f6f", 0],
  ])("%s", (_, from, to, edge) => {
    const at = app();
    mine(at, { "--page": "#ffffff", "--accent": from });
    change(at, (c) => (c.accent.$value = to));
    expect(built(at)).toContain(`--orrery-kit-accent-edge: ${edge};`);
  });
});

describe("a line color worked out for you follows the accent you change", () => {
  const rebuilt = (edit: (color: any) => void, over = { "--page": "#ffffff", "--accent": "#ffd400" }) => {
    const at = app();
    mine(at, over);
    for (const mode of ["light", "dark"]) {
      const file = path.join(at, `brand/modes/${mode}.tokens.json`);
      const doc = json(file);
      edit(doc.color);
      fs.writeFileSync(file, JSON.stringify(doc));
    }
    expect(add(at, "--brand", "./brand").stderr).toBe("");
    return read(at, "src/orrery/brand/mine.css");
  };

  it("derives the line, the chart shade and the words again when only the accent is edited", () => {
    const worked = colorsOf(
      (() => {
        const at = app();
        mine(at, { "--page": "#ffffff", "--accent": "#ffd400" });
        return at;
      })(),
      "light",
    );
    const css = rebuilt((c) => (c.accent.$value = "#0f6b52"));
    expect(css).not.toContain(worked["accent-line"]);
    expect(css).toContain("--orrery-accent-line: var(--orrery-accent);");
    expect(css).toContain("--orrery-scale-4: #0f6b52;");
    expect(css).toContain("--orrery-on-accent: #ffffff;");
  });

  it("leaves a line the person set", () => {
    const css = rebuilt((c) => {
      c.accent.$value = "#ffc2d9";
      c["accent-line"].$value = "#b64b76";
    }, { "--page": "#ffffff", "--accent": "#ffd400" });
    expect(css).toContain("--orrery-accent-line: #b64b76;");
  });
});

describe("a lost accent that the words keep in place", () => {
  it("says so and names --dark-accent", () => {
    const out = mine(app(), { "--page": "#ffffff", "--accent": "#000000", "--dark-on-accent": "#ffffff" });
    expect(out.stderr).toBe("");
    expect(out.stdout).toMatch(/Dark mode: your accent #000000 all but disappears.*--dark-accent/);
  });
});
