// A stranger's first install: scripts/add-kit.mjs copies the kit into an app that has nothing else of this repo.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const SCRIPT = path.join(REPO, "scripts/add-kit.mjs");
const app = fs.mkdtempSync(path.join(os.tmpdir(), "orrery-first-install-"));
const run = (...args: string[]) =>
  execFileSync(process.execPath, [SCRIPT, ...args], { cwd: app, encoding: "utf8", stdio: "pipe" });

const files = () =>
  (fs.readdirSync(path.join(app, "src/orrery"), { recursive: true }) as string[])
    .map((f) => path.join(app, "src/orrery", f))
    .filter((f) => fs.statSync(f).isFile());
const read = (f: string) => fs.readFileSync(f, "utf8");
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

let said = "";
beforeAll(() => {
  fs.mkdirSync(path.join(app, "src"));
  said = run();
});
afterAll(() => fs.rmSync(app, { recursive: true, force: true }));

describe("add-kit, in an empty app", () => {
  it("copies the parts and leaves this repo's tests, examples and catalog behind", () => {
    const names = files().map((f) => path.relative(app, f));
    expect(names).toContain(path.join("src/orrery/kit/button/Button.tsx"));
    expect(names.filter((f) => /\.test|\.example|catalog|\.md$/.test(f))).toEqual([]);
  });

  it("copies every file the copy imports, and needs only React and UI SDK besides", () => {
    const missing: string[] = [];
    const packages = new Set<string>();
    for (const f of files()) {
      const css = f.endsWith(".css");
      const from = css ? /@import\s+"([^"]+)"/g : /(?:from|import)\s*\(?\s*"([^"]+)"/g;
      for (const [, id] of code(f).matchAll(from)) {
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
    let errors = "";
    try {
      execFileSync(path.join(REPO, "node_modules/.bin/tsc"), ["-p", app], { encoding: "utf8", stdio: "pipe" });
    } catch (error) {
      errors = (error as { stdout: string }).stdout;
    }
    expect(errors).toBe("");
  });

  // npm pairs an older @ui-sdk/react with the newest @ui-sdk/core, and parts then throw as they render.
  it("pins both halves of UI SDK, in what it prints and in the guide", () => {
    const { packages } = JSON.parse(read(path.join(REPO, "package-lock.json")));
    const guide = read(path.join(REPO, "kit/README.md"));
    for (const name of ["@ui-sdk/react", "@ui-sdk/core"]) {
      const exact = `${name}@${packages[`node_modules/${name}`].version}`;
      expect(said).toContain(exact);
      expect(guide).toContain(exact);
    }
  });

  it("keeps files that are already there, unless told to overwrite them", () => {
    const mine = path.join(app, "src/orrery/orrery.css");
    fs.writeFileSync(mine, "/* mine */");
    expect(() => run()).toThrow(/already in/);
    expect(read(mine)).toBe("/* mine */");
    run("--force");
    expect(read(mine)).toContain("kit/kit.css");
  });

  it("copies another brand, and names the brands when it has no such one", () => {
    run("src/other", "--brand", "launch");
    expect(read(path.join(app, "src/other/orrery.css"))).toContain("./brand/launch.system.css");
    expect(() => run("src/none", "--brand", "nope")).toThrow(/Brands: .*orrery/);
  });
});

describe("the guide", () => {
  // One way only, so a draft that adds a part doesn't have to touch the guide to pass.
  it("names no part that isn't there", () => {
    const index = code(path.join(REPO, "kit/index.ts"));
    const rows = read(path.join(REPO, "kit/README.md")).split("| --- | --- |")[1];
    const named = [...rows.matchAll(/`([A-Z]\w+)`/g)].map(([, name]) => name);
    expect(named.length).toBeGreaterThan(30);
    expect(named.filter((name) => !new RegExp(`\\b${name}\\b`).test(index))).toEqual([]);
  });
});
