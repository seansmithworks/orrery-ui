// What scripts/add-kit.mjs puts in someone's app, and what it must never do there. How the app then looks, in a
// browser: scripts/first-install.mjs (a new app) and scripts/existing-app.mjs (one with Tailwind and shadcn/ui).
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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

  /** The selectors of a stylesheet that could reach something the app drew. */
  const reaching = (text: string) => {
    const loose: string[] = [];
    for (const [, selector] of bare(text).matchAll(/(?:^|[{};])\s*([^{};@]+)\{/g)) {
      const s = selector.replace(/\s+/g, " ").trim();
      if (/orr-|^&|^(from|to|[\d.]+%)/.test(s)) continue;
      if (/^:root|^\.dark, \[data-theme/.test(s)) continue;
      // The element that asks to be a block of the accent, and nothing in it or beside it: the app sets this attribute itself.
      if (s === '[data-ground="accent"]' || s === ':where([data-ground="accent"])') continue;
      loose.push(s);
    }
    return loose;
  };

  it("styles only its own elements: no plain tag, and no rule on the page outside page.css", () => {
    const loose = css().filter((f) => !f.endsWith("/page.css")).flatMap((f) => reaching(read(f)).map((s) => `${path.relative(copy, f)}: ${s}`));
    expect(loose).toEqual([]);
    // On :root it sets variables and nothing else.
    for (const f of css().filter((f) => !f.endsWith("/page.css")))
      for (const [, body] of bare(read(f)).matchAll(/:root(?![^{}]*\.orr-)[^{}]*\{([^{}]*)\}/g))
        expect(body.split(";").map((d) => d.trim()).filter((d) => d && !d.startsWith("--"))).toEqual([]);
  });

  it.each(['[data-ground="accent"] ~ p', '[data-ground="accent"] button', ':where([data-ground="accent"]) + *', '[data-ground="accent"] *', '[data-ground="accent"], p'])(
    "sees a rule that reaches past the block: %s",
    (selector) => expect(reaching(`@layer x {\n  ${selector} {\n    margin: 0;\n  }\n}`)).toEqual([selector]),
  );

  // Each app's order is what a browser gives it: by first mention, imports read where they stand.
  const order = (at: string) => read(at, "src/orrery/layers.css").match(/@layer (.*);/)![1].split(", ");
  const TAILWIND = "properties, theme, base, components, utilities";
  const tailwind = { "node_modules/tailwindcss/package.json": '{"exports":{".":{"style":"./index.css"},"./*":"./*"}}', "node_modules/tailwindcss/index.css": "@layer theme, base, components, utilities;\n@layer theme { :root { --a: 1 } }" };
  const main = (text: string) => ({ "index.html": '<script type="module" src="/src/main.tsx"></script>', "src/main.tsx": text });
  const known: [string, Record<string, string>, string][] = [
    ["nothing said", { "src/a.css": "a { color: red }" }, TAILWIND],
    ["one line with every name", { "src/app.css": '@layer theme, base, clerk, components, utilities;\n@import "tailwindcss";' }, "properties, theme, base, clerk, components, utilities"],
    ["one name on a line", { "src/app.css": '@layer reset;\n@import "./reset.css" layer(reset);\n@import "tailwindcss";', "src/reset.css": "button { padding: 0 }" }, "properties, reset, theme, base, components, utilities"],
    ["a name only on an import", { ...tailwind, "src/app.css": '@import url("reset.css") layer(reset) screen;\n@import "tailwindcss" prefix(tw) source(none);', "src/reset.css": "" }, "properties, reset, theme, base, components, utilities"],
    ["a name only on a block", { "src/app.css": '@layer reset { * { margin: 0 } }\n@import "tailwindcss";' }, "properties, reset, theme, base, components, utilities"],
    ["names inside names", { "src/app.css": '@import "tailwindcss";\n@layer components.a, components.b;\n@layer components { @layer c { a { b: c } } }' }, TAILWIND],
    ["a layer in a file that is imported", { "src/app.css": '@import "./one.css";\n@import "tailwindcss";', "src/one.css": '@import "./deep/two.css" layer(vendor);\n@layer mine;', "src/deep/two.css": "@layer inside { a { b: c } }" }, "properties, vendor, mine, theme, base, components, utilities"],
    ["a layer in a package's stylesheet, asked for from code", { ...tailwind, "index.html": '<script type="module" src="/src/main.tsx"></script>', "src/main.tsx": 'import "ui/styles.css";\nimport "./app.css";', "src/app.css": '@import "tailwindcss";', "node_modules/ui/styles.css": "@layer ui { a { b: c } }" }, "properties, ui, theme, base, components, utilities"],
    ["two stylesheets, in the order the code asks for them", { "index.html": '<script type="module" src="/src/main.tsx"></script>', "tsconfig.json": '{ /* a comment */ "compilerOptions": { "paths": { "@/*": ["./src/*"], } } }', "src/main.tsx": 'import "./z.css"\nimport { App } from "@/App"', "src/App.tsx": 'import "./a.css";\nexport const App = 1;', "src/a.css": "@layer components { a { b: c } }", "src/z.css": '@import "tailwindcss";' }, TAILWIND],
    ["Next's root layout before a page", { "src/app/layout.tsx": 'import "./globals.css";', "src/app/page.tsx": 'import "./page.css";', "src/app/globals.css": '@layer reset; @import "tailwindcss";', "src/app/page.css": "@layer components, page;" }, "properties, reset, theme, base, components, utilities, page"],
    ["a stylesheet named by tsconfig's baseUrl, in the config it extends", { ...main('import "styles/first.css";\nimport "shell/App";'), "tsconfig.json": '{ "extends": "./config/base" }', "config/base.json": '{ "compilerOptions": { "baseUrl": "../src" } }', "src/styles/first.css": "@layer mine;", "src/shell/App.tsx": 'import "./app.css";', "src/shell/app.css": '@import "tailwindcss";' }, "properties, mine, theme, base, components, utilities"],
    ["a path in a config that tsconfig refers to", { ...main('import "~x/first.css";\nimport "./app.css";'), "tsconfig.json": '{ "references": [{ "path": "./tsconfig.web.json" }] }', "tsconfig.web.json": '{ "compilerOptions": { "paths": { "~x/*": ["./src/styles/*"] } } }', "src/styles/first.css": "@layer mine;", "src/app.css": '@import "tailwindcss";' }, "properties, mine, theme, base, components, utilities"],
    ["a condition that comes too late to matter", { "src/app.css": '@import "tailwindcss";\n@supports (display: grid) { @layer base, late; }' }, `${TAILWIND}, late`],
    ["words that only look like layers", { "src/app.css": '/* @layer no, never; */ a::before { content: "@layer not, this;" }\n@layer reset, base;' }, "properties, reset, theme, base, components, utilities"],
    ["an unnamed layer that comes last anyway", { "src/app.css": '@import "tailwindcss";\n@layer { a { b: c } }' }, TAILWIND],
  ];
  it.each(known)("keeps the app's own layer order, whichever stylesheet loads first: %s", (_, files, expected) => {
    const at = folder({ "package.json": "{}", ...files });
    if (!fs.existsSync(path.join(at, "src"))) fs.mkdirSync(path.join(at, "src"));
    runIn(at);
    expect(order(at).join(", ")).toBe(expected);
  });

  const unknown: [string, Record<string, string>, RegExp][] = [
    ["two stylesheets that disagree, and nothing says which loads first", { "src/a.css": "@layer one, two;", "src/b.css": "@layer two, one;" }, /src\/a\.css and src\/b\.css/],
    ["an unnamed layer under named ones", { "src/app.css": '@import "./reset.css" layer;\n@import "tailwindcss";', "src/reset.css": "" }, /src\/app\.css has a layer with no name/],
    ["a layer that is there only at some widths", { "src/app.css": "@media (min-width: 40em) { @layer wide { a { b: c } } }\n@layer reset;" }, /src\/app\.css sets the layer "wide" only when @media/],
    ["a layer that is there only in some browsers", { "src/app.css": '@supports (display: nope) { @layer utilities; }\n@import "tailwindcss";' }, /src\/app\.css sets the layer "utilities" only when @supports \(display: nope\)/],
    ["an import that only some browsers follow", { "src/app.css": '@import "./old.css" layer(old) supports(not (selector(:has(a)) and (display: nope)));\n@layer reset;', "src/old.css": "" }, /src\/app\.css sets the layer "old" only when @supports \(not/],
    ["layers in a file that only some browsers import", { "src/app.css": '@import "./old.css" supports(display:nope) screen;\n@layer reset;', "src/old.css": "@layer old;" }, /src\/old\.css sets the layer "old" only when @supports/],
    ["a name set in the bundler's own settings, on the way to layers", { ...main('import "lib/first";\nimport "./app.css";'), "src/lib/first.ts": 'import "./first.css";', "src/lib/first.css": "@layer utilities;", "src/app.css": '@import "tailwindcss";' }, /src\/main\.tsx asks for "lib\/first"/],
    ["a stylesheet that can't be found, before layers", { ...main('import "$x/first.css";\nimport "./app.css";'), "src/app.css": '@import "tailwindcss";' }, /src\/main\.tsx asks for "\$x\/first\.css"/],
    ["an import that can't be read, before layers", { "src/a.css": '@import "./gone.css";\n@import "tailwindcss";' }, /src\/a\.css asks for "\.\/gone\.css"/],
  ];
  it.each(unknown)("copies nothing and says what to do when the order can't be known: %s", (_, files, why) => {
    const at = folder({ "package.json": "{}", ...files });
    const before = tree(at);
    const said = failIn(at);
    expect(said).toMatch(why);
    expect(said).toMatch(/Nothing was copied[^]*--layers/);
    expect(tree(at)).toEqual(before);
    runIn(at, "--layers", "one, two");
    expect(order(at).join(", ")).toBe("properties, one, two, theme, base, components, utilities");
    // The answer is kept, so an update doesn't ask again.
    runIn(at);
    expect(order(at).slice(1, 3)).toEqual(["one", "two"]);
  });

  it("says so when it can't read a stylesheet that may set layers, and when the app's order puts the kit in the wrong place", () => {
    const missing = folder({ "package.json": "{}", "src/a.css": '@import url("https://fonts.googleapis.com/css2?family=X");\n@import "tailwindcss";\n@import "not-installed/x.css";' });
    const said = runIn(missing);
    expect(said).toMatch(/src\/a\.css asks for "not-installed\/x\.css", which can't be read[^]*--layers/);
    expect(said).not.toContain("googleapis");
    // Code it can't find, where the app's stylesheets have one order whatever that code does.
    const code = folder({ "package.json": '{ "dependencies": { "react": "19" } }', ...main('import fs from "node:fs";\nimport React from "react";\nimport "virtual:pwa";\nimport logo from "$x/logo.svg";\nimport "$x/App";\nimport "./app.css";'), "src/app.css": '@import "tailwindcss";', "src/other.css": "a { b: c }" });
    const told = runIn(code);
    expect(told.match(/^.*, which can't be read/gm)).toEqual(['src/main.tsx asks for "$x/App", which can\'t be read']);
    // A stylesheet only a page that loads later asks for.
    const lazy = folder({ "package.json": "{}", ...main('import "./app.css";\nimport("./Page");'), "src/app.css": '@import "tailwindcss";', "src/Page.tsx": 'import "$x/page.css";' });
    expect(runIn(lazy)).toContain('src/Page.tsx asks for "$x/page.css", which can\'t be read');
    const late = folder({ "package.json": "{}", "src/a.css": "@layer reset, utilities;" });
    expect(runIn(late)).toMatch(/no "components" layer before "utilities"/);
    expect(order(late).join(", ")).toBe("properties, reset, theme, base, components, utilities");
  });

  it("goes ahead past a stylesheet from the web, names it, and gives the line to use if it sets layers", () => {
    const pretendard = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css";
    const icons = "//cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css";
    const after = "properties, theme, base, components, utilities, vendor";
    for (const [text, address, expected] of [
      [`@import url("${pretendard}");\n@import "tailwindcss";`, pretendard, "properties, vendor, theme, base, components, utilities"],
      [`@layer reset;\n@import "${icons}" screen;\n@import "tailwindcss";`, icons, "properties, reset, vendor, theme, base, components, utilities"],
      [`@import "tailwindcss";\n@import url(${pretendard});`, pretendard, after],
    ]) {
      const at = folder({ "package.json": "{}", "src/a.css": text });
      const said = runIn(at);
      expect(order(at).join(", ")).toBe(expected.replace(/(, )?vendor/, ""));
      expect(said).toContain(`src/a.css asks for "${address}", which is on the web, so it wasn't read`);
      // The line as it is printed, with the names filled in.
      const layers = said.match(/--layers "([^"]*<its layers>[^"]*)"/)?.[1].replace("<its layers>", "vendor") ?? "";
      runIn(at, "--layers", layers);
      expect(order(at).join(", ")).toBe(expected);
    }
  });

  it("brings no animation whose name an app may have", () => {
    const names = css().flatMap((f) => [...bare(read(f)).matchAll(/@(?:keyframes|counter-style|font-palette-values)\s+([\w-]+)/g)].map((m) => m[1]));
    expect(names.length).toBeGreaterThan(1);
    expect(names.filter((name) => !/^-{0,2}orr-/.test(name))).toEqual([]);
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

  it("refuses a brand file with a second dark block for the system, which an app's own switch can't run", async () => {
    const fit = path.join(REPO, "scripts/add-kit/fit.mjs");
    const { brandCss } = (await import(fit)) as { brandCss: (css: string, dark: string) => string };
    const block = "@media (prefers-color-scheme: dark) {\n  :root {\n    --page: #000;\n  }\n}\n";
    expect(brandCss(block, "app")).not.toContain("prefers-color-scheme");
    expect(() => brandCss(block + block, "app")).toThrow("a second dark block");
    expect(brandCss(block + block, "system")).toContain("prefers-color-scheme");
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

  it("follows no link out of the app, whichever file it is for, and names the way out", () => {
    const out = folder({ "mine.txt": "mine" });
    const link = (files: Record<string, string>, to: string, from: string) => {
      const at = folder({ "package.json": "{}", ...files });
      fs.symlinkSync(to, path.join(at, from));
      return at;
    };
    const ways: [string, string[]][] = [
      [link({ "src/orrery/note.txt": "" }, out, "src/orrery/kit"), ["--force"]],
      [link({ "src/orrery/note.txt": "" }, path.join(out, "new.css"), "src/orrery/orrery.css"), ["--force"]],
      [link({ "src/a.ts": "" }, out, "src/orrery"), []],
      [link({}, out, "src"), []],
      [link({}, path.join(out, "not-there"), "src"), ["src/orrery"]],
      [link({ "src/a.ts": "" }, path.join(out, "AGENTS.md"), "AGENTS.md"), ["--agents"]],
      [link({ "src/a.ts": "" }, path.join(out, "mine.txt"), "CLAUDE.md"), ["--agents"]],
      [folder({ "package.json": "{}" }), ["../elsewhere/orrery"]],
    ];
    for (const [at, args] of ways) {
      const before = tree(at);
      expect(failIn(at, ...args)).toMatch(/is outside your app[^]*Nothing was copied/);
      expect(tree(at)).toEqual(before);
    }
    expect(tree(out)).toEqual(["mine.txt"]);
    expect(read(out, "mine.txt")).toBe("mine");
    // A folder many people link to one place. The copy doesn't need it, so that is no reason to stop.
    const shared = link({ "src/a.ts": "" }, out, ".claude");
    expect(runIn(shared)).toMatch(/SKILL\.md was left out[^]*outside your app/);
    expect(tree(out)).toEqual(["mine.txt"]);
  });

  it("follows a link that stays in the app, but never to the app's other files", () => {
    const at = folder({ "package.json": "{}", "web/src/a.ts": "" });
    fs.symlinkSync("web/src", path.join(at, "src"));
    runIn(at);
    expect(fs.existsSync(path.join(at, "web/src/orrery/index.ts"))).toBe(true);
    const inner = folder({ "package.json": "{}", "src/lib/button/Button.tsx": "mine", "src/orrery/note.txt": "" });
    fs.symlinkSync("../lib", path.join(inner, "src/orrery/kit"));
    expect(failIn(inner, "--force")).toMatch(/outside src\/orrery/);
    expect(read(inner, "src/lib/button/Button.tsx")).toBe("mine");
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

  /** An npm that does what the real one does to package.json, and writes down what it was asked. */
  const npm = () => {
    const bin = folder({ npm: `#!/usr/bin/env node
const fs = require("fs");
const json = JSON.parse(fs.readFileSync("package.json", "utf8"));
for (const p of process.argv.slice(2).filter((a) => a.startsWith("@"))) (json.dependencies ??= {})[p.slice(0, p.lastIndexOf("@"))] = p.slice(p.lastIndexOf("@") + 1);
fs.writeFileSync("package.json", JSON.stringify(json));
fs.writeFileSync("package-lock.json", JSON.stringify(json));
` });
    fs.chmodSync(path.join(bin, "npm"), 0o755);
    return (at: string, ...args: string[]) => execFileSync(process.execPath, [SCRIPT, ...args], { cwd: at, encoding: "utf8", stdio: "pipe", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  };
  const versions = (at: string) => JSON.parse(read(at, "package.json")).dependencies;

  it("leaves a UI SDK the app already uses at the app's version, on every run, and says so", () => {
    const run = npm();
    const theirs = '{"dependencies":{"@ui-sdk/react":"^9.0.0"}}';
    const at = folder({ "src/a.ts": "", "package.json": theirs });
    for (let i = 0; i < 3; i++) {
      expect(run(at)).toContain("has @ui-sdk/react@^9.0.0 already, so nothing was installed");
      expect(read(at, "package.json")).toBe(theirs);
    }
  });

  it("brings the UI SDK it installed up to date, and leaves one the person changed since", () => {
    const run = npm();
    const at = folder({ "src/a.ts": "", "package.json": "{}" });
    run(at);
    const now = versions(at);
    expect(Object.keys(now)).toEqual(["@ui-sdk/react", "@ui-sdk/core"]);
    // As if Orrery had put an older one in, and moved on since.
    const older = { "@ui-sdk/react": "0.0.1", "@ui-sdk/core": "0.0.1" };
    const record = JSON.parse(read(at, "src/orrery/orrery.json"));
    record.installed = older;
    fs.writeFileSync(path.join(at, "src/orrery/orrery.json"), JSON.stringify(record));
    fs.writeFileSync(path.join(at, "package.json"), JSON.stringify({ dependencies: older }));
    run(at);
    expect(versions(at)).toEqual(now);
    fs.writeFileSync(path.join(at, "package.json"), JSON.stringify({ dependencies: { ...now, "@ui-sdk/react": "7.7.7" } }));
    expect(run(at)).toContain("has @ui-sdk/react@7.7.7 already");
    expect(versions(at)["@ui-sdk/react"]).toBe("7.7.7");
  });

  it("still knows which UI SDK it installed when the folder is given by its whole path", () => {
    const run = npm();
    const at = folder({ "src/a.ts": "", "package.json": "{}" });
    const whole = path.join(at, "src/orrery");
    run(at, whole);
    const now = versions(at);
    const older = { "@ui-sdk/react": "0.0.1", "@ui-sdk/core": "0.0.1" };
    const record = JSON.parse(read(whole, "orrery.json"));
    expect(record.installed).toEqual(now);
    fs.writeFileSync(path.join(whole, "orrery.json"), JSON.stringify({ ...record, installed: older }));
    fs.writeFileSync(path.join(at, "package.json"), JSON.stringify({ dependencies: older }));
    expect(run(at, whole)).not.toContain("already, so nothing was installed");
    expect(versions(at)).toEqual(now);
    expect(JSON.parse(read(whole, "orrery.json")).installed).toEqual(now);
  });

  it("runs no installer that would write outside the app through a link", () => {
    const run = npm();
    for (const f of ["package.json", "package-lock.json", "node_modules"]) {
      const out = folder({ "package.json": "{}", "package-lock.json": "{}", "node_modules/mine.txt": "" });
      const at = folder({ "src/a.ts": "", ...(f === "package.json" ? {} : { "package.json": "{}" }) });
      fs.symlinkSync(path.join(out, f), path.join(at, f));
      const before = tree(at);
      let said = "";
      try {
        run(at);
      } catch (error) {
        said = (error as { stderr: string }).stderr;
      }
      expect(said).toMatch(/is outside your app[^]*Nothing was copied[^]*--no-install/);
      expect(tree(at)).toEqual(before);
      expect(read(out, "package.json") + read(out, "package-lock.json")).toBe("{}{}");
      // The copy itself writes nothing there.
      runIn(at);
      expect(read(out, "package.json")).toBe("{}");
    }
  });

  it("lists every file it changed outside its folder, and no other", () => {
    const run = npm();
    const at = folder({ "src/a.ts": "", "package.json": "{}", "CLAUDE.md": "# Mine\n" });
    const said = run(at, "--agents");
    expect(said).toMatch(/Outside src\/orrery it changed:\n {5}package\.json\n {5}package-lock\.json\n {5}\.claude\/skills\/orrery\/SKILL\.md\n {5}CLAUDE\.md\n/);
    expect(run(at)).toContain("Outside src/orrery it changed nothing");
    expect(said + run(at)).not.toContain("Nothing else in your app changed");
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

  it("replaces only the section it wrote, and leaves markers around anything else, with the rest brought up to date", () => {
    const START = "<!-- orrery -->", END = "<!-- /orrery -->";
    const at = folder({ "src/a.ts": "", "package.json": "{}" });
    const file = path.join(at, "CLAUDE.md");
    // Its markers named in a sentence are words like any others.
    const mine = `# Mine\n\nThe ${START} line starts it.\nKeep this.\nThe ${END} line ends it.\n`;
    fs.writeFileSync(file, mine);
    for (let i = 0; i < 3; i++) runIn(at, "--agents");
    expect(read(file).startsWith(mine)).toBe(true);
    expect(read(file).split("## Orrery").length).toBe(2);
    // An older section of its own is renewed in place, between the person's words, in a file with Windows line ends too.
    const record = path.join(at, "src/orrery/orrery.json");
    const old = "## Orrery\n\nOlder words.";
    fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(read(record)), section: createHash("sha256").update(old).digest("hex") }));
    fs.writeFileSync(file, `Before.\n\n${START}\n${old}\n${END}\n\nAfter.\n`.replaceAll("\n", "\r\n"));
    runIn(at, "--agents");
    expect(read(file)).toMatch(/^Before\.\r\n\r\n<!-- orrery -->\r\n## Orrery[^]*AGENTS\.md[^]*<!-- \/orrery -->\r\n\r\nAfter\.\r\n$/);
    expect(read(file)).not.toContain("Older words");
    const section = read(file).match(/## Orrery[^]*?(?=\r\n<!-- \/)/)![0].replaceAll("\r\n", "\n");
    // A lone marker, one end missing, words of the person's inside, the ends the wrong way round.
    for (const words of [`${START}\nmine\n`, `mine\n${END}\n`, `${START}\nmine\n${START}\n${section}\n`, `${START}\n${section}\nand mine\n${END}\n`, `${END}\nmine\n${START}\n`]) {
      fs.writeFileSync(file, words);
      fs.rmSync(path.join(at, "src/orrery/kit/kit.css"));
      const known = JSON.parse(read(record));
      delete known.files["kit/kit.css"];
      fs.writeFileSync(record, JSON.stringify({ ...known, section: "as it was" }));
      const said = runIn(at, "--agents");
      expect(said).toMatch(/CLAUDE\.md has Orrery's markers, from line \d+[^]*stays as it is[^]*changed nothing/);
      expect(said).not.toContain("Added a section");
      expect(read(file)).toBe(words);
      // The rest is done, and the section it once wrote is still known.
      expect(fs.existsSync(path.join(at, "src/orrery/kit/kit.css"))).toBe(true);
      expect(JSON.parse(read(record)).section).toBe("as it was");
    }
    // A stray marker above a whole section of its own: only the section is its to touch.
    fs.writeFileSync(file, `${START}\nmine\n\n${START}\n${section}\n${END}\n`);
    runIn(at, "--agents");
    expect(read(file)).toBe(`${START}\nmine\n\n${START}\n${section}\n${END}\n`);
  });

  it("keeps a brand file the person edited, through another brand and back", () => {
    const at = folder({ "src/a.ts": "", "package.json": "{}" });
    runIn(at);
    const mine = `${read(at, "src/orrery/brand/orrery.css")}/* mine */\n`;
    fs.writeFileSync(path.join(at, "src/orrery/brand/orrery.css"), mine);
    for (const brand of ["launch", "solar", "orrery", "launch", "orrery"]) {
      expect(runIn(at, "--brand", brand)).toContain("brand/orrery.css");
      expect(read(at, "src/orrery/brand/orrery.css")).toBe(mine);
      expect(read(at, "src/orrery/orrery.css")).toContain(`./brand/${brand}.css`);
    }
    expect(fs.readdirSync(path.join(at, "src/orrery/brand")).sort()).toEqual(["orrery.css", "orrery.system.css"]);
    expect(runIn(at, "--status")).toMatch(/1 you changed:\s+brand\/orrery\.css/);
  });

  it("says what an update does to a copy from before there were records, and keeps what it replaces", () => {
    const old = { "src/orrery/index.ts": 'export * from "./kit";\n', "src/orrery/orrery.css": '@layer orrery-page;\n@import "./brand/orrery.css";', "src/orrery/kit/button/button.css": "/* mine */", "src/orrery/kit/notes.md": "mine" };
    const at = folder({ "package.json": "{}", ...old });
    const said = failIn(at);
    expect(said).toMatch(/kept no record[^]*3 files[^]*kit\/button\/button\.css[^]*Nothing was changed[^]*--force/);
    expect(said).toMatch(/--orrery-accent[^]*page\.css/);
    expect(failIn(at, "--status")).toContain("kept no record");
    for (const [f, text] of Object.entries(old)) expect(read(at, f)).toBe(text);
    expect(runIn(at, "--force")).toMatch(/kit\/button\/button\.css[^]*kept in src\/orrery-before[^]*it changed:[^]*src\/orrery-before\//);
    expect(read(at, "src/orrery-before/kit/button/button.css.txt")).toBe("/* mine */");
    expect(read(at, "src/orrery/kit/notes.md")).toBe("mine");
    expect(read(at, "src/orrery/kit/button/button.css")).toContain(".orr-button");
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
    // The guide's own example makes one more.
    const made = [...read(copy, "AGENTS.md").matchAll(/export function (\w+)/g)].map(([, name]) => name);
    expect(agent.filter((name) => !parts.includes(name) && !made.includes(name))).toEqual([]);
  });

  it("send records with facts to compare to a Table, and people to a RowList", () => {
    const row = (what: string) => read(copy, "AGENTS.md").split("\n").find((l) => l.startsWith("|") && l.includes(what)) ?? "";
    expect(row("API keys")).toMatch(/^\| [^|]*three or more facts[^|]*invoices, deployments[^|]*\| `Table` with `narrow="list"`[^|]*`kit\/table\/KeyList\.example\.tsx`/);
    expect(row("members, devices")).toMatch(/one or two facts[^|]*\| `RowList`[^|]*`kit\/datalist\/MemberList\.example\.tsx`/);
    const part = (name: string) => read(copy, "PARTS.md").split(`## ${name}\n`)[1].split("\n## ")[0];
    expect(part("Table")).toMatch(/- Use: [^\n]*three or more facts[^\n]*KeyList\.example\.tsx/);
    expect(part("RowList")).toMatch(/- Not: [^\n]*[Tt]hree or more facts[^\n]*Use Table\./);
  });

  it("say where a page's <main> comes from, and how to set a key", () => {
    const guide = read(copy, "AGENTS.md");
    expect(guide).toMatch(/one `<main>`[^\n]*`<Page render=\{<main \/>\}>`[^\n]*`AppShell`/);
    expect(guide).toMatch(/key[^\n]*`<code>`/);
  });

  it("shows how to put the toasts in a layout that runs on the server", () => {
    const block = read(copy, "AGENTS.md").match(/```tsx\n([^]*?)```/)?.[1] ?? "";
    expect(block).toMatch(/^"use client";\n[^]*Toast\.Region/);
  });

  it("give the check command as the app's folder reaches it", () => {
    const [, to] = read(copy, "AGENTS.md").match(/^node "?(.*?check-app\.mjs)"? http/m) ?? [];
    expect(fs.existsSync(path.resolve(app, to.replace(/^~(?=\/)/, os.homedir())))).toBe(true);
    // A path that climbs further than a sibling folder starts at the home folder, without saying whose it is.
    // With Orrery outside the home folder there is no name to keep out, and the way may be a long one.
    if (!path.relative(fs.realpathSync(os.homedir()), fs.realpathSync(REPO)).startsWith("..")) expect(to).not.toMatch(/^\.\.\/\.\.\/\.\./);
    expect(read(copy, "AGENTS.md")).not.toContain(os.homedir());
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
