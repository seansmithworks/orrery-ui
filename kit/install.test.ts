// What scripts/add-kit.mjs puts in someone's app, and what it must never do there. How the app then looks, in a
// browser: scripts/first-install.mjs (a new app) and scripts/existing-app.mjs (one with Tailwind and shadcn/ui).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const SCRIPT = path.join(REPO, "scripts/add-kit.mjs");
const made: string[] = [];
/** A folder with a space in its name, holding these files. */
const folder = (files: Record<string, string> = {}) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "orrery first install ")));
  made.push(dir);
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  return dir;
};
const runIn = (cwd: string, ...args: string[]) =>
  execFileSync(process.execPath, [SCRIPT, "--no-install", ...args], { cwd, encoding: "utf8", stdio: "pipe" });
/** What it said as it failed. Fails when it didn't. */
const failIn = (cwd: string, ...args: string[]) => {
  const { status, stderr } = spawnSync(process.execPath, [SCRIPT, "--no-install", ...args], { cwd, encoding: "utf8" });
  expect(status).toBe(1);
  return stderr;
};
const tree = (dir: string) =>
  (fs.readdirSync(dir, { recursive: true }) as string[]).filter((f) => fs.lstatSync(path.join(dir, f)).isFile()).sort();
const read = (...at: string[]) => fs.readFileSync(path.join(...at), "utf8");
const bare = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");
const code = (f: string) => bare(read(f)).replace(/^\s*\/\/.*$/gm, "");
afterAll(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

const app = folder({ "src/main.tsx": "", "package.json": "{}" });
const copy = path.join(app, "src/orrery");
let said = "";
beforeAll(() => {
  said = runIn(app);
});
const files = () => tree(copy).map((f) => path.join(copy, f));
const css = () => files().filter((f) => f.endsWith(".css"));

describe("the copy", () => {
  it("has the parts, their examples and props, and what an agent reads, and none of this repo's tests", () => {
    const names = tree(copy);
    for (const f of ["kit/button/Button.tsx", "kit/button/Button.example.tsx", "kit/button/button.catalog.json", "AGENTS.md", "PARTS.md", "page.css"])
      expect(names).toContain(f);
    expect(names.filter((f) => /\.test|(^|\/)catalog\/|(^|\/)catalog\.json$|README/.test(f))).toEqual([]);
    expect(tree(app).filter((f) => !f.startsWith("src/orrery/"))).toEqual([".claude/skills/orrery/SKILL.md", "package.json", "src/main.tsx"]);
  });

  it("has every file it imports, and needs only React and UI SDK besides", () => {
    const missing: string[] = [];
    const packages = new Set<string>();
    for (const f of files().filter((f) => /\.(css|tsx?)$/.test(f))) {
      const from = f.endsWith(".css") ? /@import\s+"([^"]+)"/g : /^(?:import\s+|(?:import|export)\s[^;"=(]*?\sfrom\s+|\}\s+from\s+)"([^"]+)";/gm;
      for (const [, id] of code(f).replace(/`[^`]*`/g, "").matchAll(from)) {
        if (!id.startsWith(".")) {
          packages.add(id.split("/").slice(0, id.startsWith("@") ? 2 : 1).join("/"));
          continue;
        }
        const at = path.join(path.dirname(f), id);
        const found = ["", ".ts", ".tsx", "/index.ts"].some((end) => fs.existsSync(at + end) && fs.statSync(at + end).isFile());
        if (!found) missing.push(`${path.relative(app, f)}: ${id}`);
      }
    }
    expect(missing).toEqual([]);
    expect([...packages].filter((p) => !["react", "react-dom", "@ui-sdk/react"].includes(p))).toEqual([]);
  });

  it("type-checks under the strict settings a new Vite app starts with", () => {
    fs.symlinkSync(path.join(REPO, "node_modules"), path.join(app, "node_modules"));
    // Vite and Next both say what a stylesheet import is.
    fs.writeFileSync(path.join(app, "src/css.d.ts"), 'declare module "*.css";\n');
    fs.writeFileSync(
      path.join(app, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "es2023",
          lib: ["ES2023", "DOM", "DOM.Iterable"],
          module: "esnext",
          moduleResolution: "bundler",
          jsx: "react-jsx",
          types: [],
          strict: true,
          skipLibCheck: true,
          allowImportingTsExtensions: true,
          verbatimModuleSyntax: true,
          moduleDetection: "force",
          noEmit: true,
          noUnusedLocals: true,
          noUnusedParameters: true,
          erasableSyntaxOnly: true,
          noFallthroughCasesInSwitch: true,
        },
        include: ["src"],
      }),
    );
    const { stdout } = spawnSync(path.join(REPO, "node_modules/.bin/tsc"), ["-p", app], { encoding: "utf8" });
    expect(stdout).toBe("");
  });

  // npm pairs an older @ui-sdk/react with the newest @ui-sdk/core, and parts then throw as they render.
  it("pins both halves of UI SDK, in what it prints and in the guide", () => {
    const { packages } = JSON.parse(read(REPO, "package-lock.json"));
    for (const name of ["@ui-sdk/react", "@ui-sdk/core"]) {
      const exact = `${name}@${packages[`node_modules/${name}`].version}`;
      expect(said).toContain(exact);
      expect(read(REPO, "kit/README.md")).toContain(exact);
    }
  });
});

describe("nothing leaks out", () => {
  it("gives every variable it sets a name of its own", () => {
    const set = css().flatMap((f) => [...bare(read(f)).matchAll(/(?:^|[\s;{])(--[\w-]+)\s*:|@property\s+(--[\w-]+)/g)].map((m) => m[1] ?? m[2]));
    expect(set.length).toBeGreaterThan(300);
    expect(set.filter((name) => !/^--(orrery|orr)-/.test(name))).toEqual([]);
    // The two prefixes and Iris's own keep apart, so no rename lands on a name that was taken.
    expect(set.filter((name) => name.startsWith("--orrery-iris-"))).toEqual([]);
  });

  it("reads no variable that it doesn't set, in CSS or in a part", () => {
    const all = files().filter((f) => /\.(css|tsx?)$/.test(f)).map((f) => read(f));
    const set = new Set(all.flatMap((text) => [...text.matchAll(/["'\s;{](--[\w-]+)["']?\s*:|@property\s+(--[\w-]+)/g)].map((m) => m[1] ?? m[2])));
    // UI SDK writes these on the elements it places.
    const theirs = /^--(active-tab|anchor|available|keyboard|toast|transform|visual-viewport)-/;
    const unset = new Set(all.flatMap((text) => [...bare(text).matchAll(/var\(\s*(--[\w-]+)(\$\{)?\s*(,)?/g)].filter((m) => !m[2] && !m[3]).map((m) => m[1])).filter((name) => !set.has(name) && !theirs.test(name)));
    expect([...unset]).toEqual([]);
  });

  it("styles only its own elements: no plain tag, and no rule on the page outside page.css", () => {
    const loose: string[] = [];
    for (const f of css().filter((f) => !f.endsWith("/page.css")))
      for (const [, selector] of bare(read(f)).matchAll(/(?:^|[{};])\s*([^{};@]+)\{/g)) {
        const s = selector.replace(/\s+/g, " ").trim();
        if (/orr-|^&|^(from|to|[\d.]+%)/.test(s)) continue;
        if (/^:root|^\.dark, \[data-theme/.test(s)) continue;
        loose.push(`${path.relative(copy, f)}: ${s}`);
      }
    expect(loose).toEqual([]);
    // On :root it sets variables and nothing else.
    for (const f of css().filter((f) => !f.endsWith("/page.css")))
      for (const [, body] of bare(read(f)).matchAll(/:root(?![^{}]*\.orr-)[^{}]*\{([^{}]*)\}/g))
        expect(body.split(";").map((d) => d.trim()).filter((d) => d && !d.startsWith("--"))).toEqual([]);
  });

  it("keeps the app's own layer order, whichever stylesheet loads first", () => {
    const at = folder({ "src/app.css": '@layer theme, base, clerk, components, utilities;\n@import "tailwindcss";', "package.json": "{}" });
    runIn(at);
    expect(read(at, "src/orrery/layers.css")).toContain("@layer properties, theme, base, clerk, components, utilities;");
    expect(read(copy, "layers.css")).toContain("@layer properties, theme, base, components, utilities;");
  });

  it("asks for the brand's web fonts on the first line, the one place that works once files are joined", () => {
    const at = folder({ "src/main.tsx": "", "package.json": "{}" });
    runIn(at, "--brand", "launch");
    const copied = tree(path.join(at, "src/orrery")).filter((f) => f.endsWith(".css") && read(at, "src/orrery", f).includes("@import url("));
    expect(copied).toEqual(["orrery.css"]);
    expect(read(at, "src/orrery/orrery.css")).toMatch(/^@import url\("https:\/\/fonts\.googleapis\.com[^\n]*Plus\+Jakarta\+Sans/);
  });
});

describe("nothing leaks in", () => {
  it("names only classes the kit still has", () => {
    const kit = files().filter((f) => f.includes("/kit/") && /\.(css|tsx)$/.test(f)).map((f) => read(f)).join("\n");
    const named = new Set([...read(copy, "fit.css").matchAll(/\.(orr-[\w-]+)/g)].map(([, name]) => name));
    expect(named.size).toBeGreaterThan(10);
    expect([...named].filter((name) => !kit.includes(name))).toEqual([]);
  });

  it("has the defaults UI SDK gives its elements, word for word", async () => {
    const fit = path.join(REPO, "scripts/add-kit/fit.mjs");
    const { UI_SDK_DEFAULTS } = (await import(fit)) as { UI_SDK_DEFAULTS: [string, string[]][] };
    const core = path.join(REPO, "node_modules/@ui-sdk/core/dist");
    const popup = read(core, "foundation/popups/popup.js").match(/\[popover\]`\)\.join\(", "\)\}\) \{ (.*?) \} \}`/)![1];
    const toast = read(core, "components/toast/toast-dom.js").match(/:where\(\[data-slot="toast-region"\]\) \{ (.*?) \}/)![1];
    expect(UI_SDK_DEFAULTS.map(([, rules]) => rules.join("; "))).toEqual([popup, toast]);
  });
});

describe("dark mode", () => {
  const brand = (at: string) => read(at, "src/orrery/brand/orrery.css");
  it("follows the app's own switch when its CSS has one, and a light app stays light", () => {
    for (const own of [".dark { --background: black }", "body { color: #222 }"]) {
      const at = folder({ "src/app.css": own });
      runIn(at);
      expect(brand(at)).not.toContain("prefers-color-scheme");
      expect(brand(at)).toContain('.dark, [data-theme="dark"] {');
    }
  });

  it("follows the system when the app does, or has no CSS yet, and when told to", () => {
    const apps: Record<string, string>[] = [{ "src/app.css": "@media (prefers-color-scheme: dark) { a { color: red } }" }, { "src/x.css": "a { b: c }", "src/a.tsx": '<p className="dark:text-white" />' }, { "src/a.ts": "" }];
    for (const files of apps) {
      const at = folder(files);
      runIn(at);
      expect(brand(at)).toContain("prefers-color-scheme");
    }
    const at = folder({ "src/app.css": ".dark { color: red }" });
    runIn(at, "--dark", "system");
    expect(brand(at)).toContain("prefers-color-scheme");
  });
});

describe("the command", () => {
  it("refuses a brand with no name, and names the brands for one it hasn't got", () => {
    const at = folder({ "src/a.ts": "" });
    expect(failIn(at, "--brand")).toMatch(/--brand needs a value.*orrery/);
    expect(failIn(at, "--brand", "--force")).toMatch(/--brand needs a value/);
    expect(failIn(at, "--brand", "nope")).toMatch(/Brands: .*orrery/);
    expect(tree(at)).toEqual(["src/a.ts"]);
    runIn(at, "--brand", "launch");
    expect(read(at, "src/orrery/orrery.css")).toContain("./brand/launch.system.css");
  });

  it("refuses to copy into the app's own folder", () => {
    const at = folder({ "package.json": "{}", "packages/ui/package.json": "{}" });
    for (const target of ["", " ", ".", "..", at, "packages/ui"]) expect(failIn(at, target)).toMatch(/empty|app's own folder/);
    expect(tree(at)).toEqual(["package.json", "packages/ui/package.json"]);
  });

  it("follows no link out of the folder", () => {
    const out = folder({ "mine.txt": "mine" });
    const linked = folder({ "src/orrery/note.txt": "" });
    fs.symlinkSync(out, path.join(linked, "src/orrery/kit"));
    expect(failIn(linked)).toMatch(/is a link/);
    expect(failIn(linked, "--force")).toMatch(/is a link/);
    const dangling = folder({ "src/orrery/note.txt": "" });
    fs.symlinkSync(path.join(out, "new.css"), path.join(dangling, "src/orrery/orrery.css"));
    expect(failIn(dangling, "--force")).toMatch(/is a link/);
    const whole = folder({ "src/a.ts": "" });
    fs.symlinkSync(out, path.join(whole, "src/orrery"));
    expect(failIn(whole)).toMatch(/is a link/);
    expect(tree(out)).toEqual(["mine.txt"]);
  });

  it("puts everything back when it fails halfway", () => {
    // A file where a part's folder has to go: found only once a hundred others are written.
    const at = folder({ "src/orrery/kit/table": "mine", "src/orrery/orrery.css": "/* mine */", "package.json": "{}" });
    failIn(at, "--force");
    expect(tree(at)).toEqual(["package.json", "src/orrery/kit/table", "src/orrery/orrery.css"]);
    expect(fs.readdirSync(path.join(at, "src/orrery/kit"))).toEqual(["table"]);
    expect(read(at, "src/orrery/orrery.css")).toBe("/* mine */");
  });

  it("puts everything back when the install fails", () => {
    const at = folder({ "src/a.ts": "", "package.json": '{"name":"x"}', "package-lock.json": "{}" });
    const bin = folder({ npm: "#!/bin/sh\nexit 1\n" });
    fs.chmodSync(path.join(bin, "npm"), 0o755);
    const { status, stderr } = spawnSync(process.execPath, [SCRIPT], { cwd: at, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    expect(status).toBe(1);
    expect(stderr).toContain("the install failed");
    expect(tree(at)).toEqual(["package-lock.json", "package.json", "src/a.ts"]);
  });

  it("leaves a UI SDK the app already uses at the app's version, and says so", () => {
    const at = folder({ "src/a.ts": "", "package.json": '{"dependencies":{"@ui-sdk/react":"^9.0.0"}}' });
    const out = execFileSync(process.execPath, [SCRIPT], { cwd: at, encoding: "utf8" });
    expect(out).toContain("has @ui-sdk/react@^9.0.0 already, so nothing was installed");
    expect(read(at, "package.json")).toBe('{"dependencies":{"@ui-sdk/react":"^9.0.0"}}');
  });

  it("stops at files that are already there, unless told to overwrite them, and says which", () => {
    const at = folder({ "src/orrery/orrery.css": "/* mine */" });
    expect(failIn(at)).toMatch(/already in/);
    expect(read(at, "src/orrery/orrery.css")).toBe("/* mine */");
    expect(runIn(at, "--force")).toMatch(/Overwrote 1 files[^]*orrery\.css/);
    expect(read(at, "src/orrery/orrery.css")).toContain("kit/kit.css");
  });

  it("brings a copy up to date and leaves alone what the person changed", () => {
    const at = folder({ "src/a.ts": "" });
    runIn(at, "--brand", "launch");
    const file = (f: string) => path.join(at, "src/orrery", f);
    fs.writeFileSync(file("kit/button/button.css"), "/* mine */");
    fs.rmSync(file("kit/voice/Voice.tsx"));
    // A file this version of Orrery changed since: the copy has the old words, and the record says so.
    const record = JSON.parse(read(file("orrery.json")));
    const old = "/* an older one */";
    fs.writeFileSync(file("kit/card/card.css"), old);
    record.files["kit/card/card.css"] = record.files["kit/gone.css"] = execFileSync("shasum", ["-a", "256"], { input: old, encoding: "utf8" }).split(" ")[0];
    fs.writeFileSync(file("kit/gone.css"), old);
    fs.writeFileSync(file("orrery.json"), JSON.stringify(record));

    const status = runIn(at, "--status");
    expect(status).toMatch(/1 you changed:\s+kit\/button\/button\.css/);
    expect(status).toMatch(/1 you took out:\s+kit\/voice\/Voice\.tsx/);
    expect(read(file("kit/card/card.css"))).toBe(old);

    const update = runIn(at);
    expect(update).toMatch(/you changed them[^]*kit\/button\/button\.css/);
    expect(read(file("kit/button/button.css"))).toBe("/* mine */");
    expect(fs.existsSync(file("kit/voice/Voice.tsx"))).toBe(false);
    expect(read(file("kit/card/card.css"))).toContain(".orr-card");
    expect(fs.existsSync(file("kit/gone.css"))).toBe(false);
    expect(read(file("orrery.css"))).toContain("brand/launch.css");

    // Still the person's on the next run, and overwritten only when told to, by name.
    expect(runIn(at)).toContain("kit/button/button.css");
    expect(runIn(at, "--force")).toMatch(/Overwrote 1 files[^]*kit\/button\/button\.css/);
    expect(read(file("kit/button/button.css"))).toContain(".orr-button");
    expect(runIn(at, "--status")).toContain("as Orrery made it");
  });

  it("adds its section to the app's agent file and leaves every other word", () => {
    const at = folder({ "src/a.ts": "", "CLAUDE.md": "# My rules\n" });
    expect(runIn(at)).toContain("--agents");
    expect(read(at, "CLAUDE.md")).toBe("# My rules\n");
    runIn(at, "--agents");
    const once = read(at, "CLAUDE.md");
    expect(once).toMatch(/^# My rules\n\n<!-- orrery -->\n## Orrery[^]*src\/orrery\/AGENTS\.md[^]*<!-- \/orrery -->\n$/);
    fs.writeFileSync(path.join(at, "CLAUDE.md"), `${once}\nMore of mine.\n`);
    runIn(at, "--agents");
    expect(read(at, "CLAUDE.md")).toBe(`${once}\nMore of mine.\n`);
    expect(fs.existsSync(path.join(at, "AGENTS.md"))).toBe(false);
  });

  it("leaves a skill of the same name as it was", () => {
    const at = folder({ "src/a.ts": "", ".claude/skills/orrery/SKILL.md": "mine" });
    expect(runIn(at)).toContain("stays as it is");
    expect(read(at, ".claude/skills/orrery/SKILL.md")).toBe("mine");
  });
});

describe("the guides", () => {
  const index = code(path.join(REPO, "kit/index.ts"));
  const parts = Object.keys(JSON.parse(read(REPO, "kit/catalog.json")).components);
  // One way only, so a draft that adds a part doesn't have to touch the guide to pass.
  it("name no part that isn't there", () => {
    const rows = read(REPO, "kit/README.md").split("| --- | --- |")[1];
    const named = [...rows.matchAll(/`([A-Z]\w+)`/g)].map(([, name]) => name);
    expect(named.length).toBeGreaterThan(30);
    expect(named.filter((name) => !new RegExp(`\\b${name}\\b`).test(index))).toEqual([]);
    const agent = [...read(copy, "AGENTS.md").matchAll(/`<?([A-Z][a-z]\w+)(?:\.\w+)?(?: \/>)?`/g)].map(([, name]) => name);
    expect(agent.length).toBeGreaterThan(20);
    expect(agent.filter((name) => !parts.includes(name))).toEqual([]);
  });

  it("point only to files and variables that were copied, with nothing left to fill in", () => {
    const listed = read(copy, "PARTS.md");
    for (const name of parts) expect(listed).toContain(`## ${name}\n`);
    const guide = read(copy, "AGENTS.md");
    const named = [...`${guide}\n${listed}`.matchAll(/`((?:kit|brand)\/[\w./-]*)`/g)].map(([, f]) => f);
    expect(named.length).toBeGreaterThan(parts.length);
    expect(named.filter((f) => !fs.existsSync(path.join(copy, f)))).toEqual([]);
    const set = read(copy, "brand/orrery.css") + read(copy, "brand/orrery.system.css");
    for (const [, name] of `${guide}\n${listed}`.matchAll(/var\((--[\w-]+)\)/g)) expect(set).toContain(`${name}:`);
    for (const text of [guide, read(app, ".claude/skills/orrery/SKILL.md"), said]) expect(text).not.toContain("{{");
  });
});
