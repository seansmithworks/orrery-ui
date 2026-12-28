// `add-kit --job chat`: a finished screen, copied with the kit. The rest of the installer is in install.test.ts.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const made: string[] = [];
const put = (dir: string, files: Record<string, string>) => {
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  return dir;
};
const folder = (files: Record<string, string> = {}) => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "orrery job ")),
  );
  made.push(dir);
  return put(dir, files);
};
const tree = (dir: string) =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => fs.lstatSync(path.join(dir, f)).isFile())
    .sort();
const read = (...at: string[]) => fs.readFileSync(path.join(...at), "utf8");
afterAll(() =>
  made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })),
);

const run = (repo: string, cwd: string, args: string[], env = process.env) =>
  spawnSync(
    process.execPath,
    [path.join(repo, "scripts/add-kit.mjs"), ...args],
    { cwd, encoding: "utf8", env },
  );
const ok = (repo: string, cwd: string, ...args: string[]) => {
  const { status, stdout, stderr } = run(repo, cwd, ["--no-install", ...args]);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  return stdout;
};

/** Every file of the chat that an app gets. */
const FILES = [
  "Chat.tsx",
  "Markdown.tsx",
  "blocks.ts",
  "chat.css",
  "chat.md",
  "drawn.tsx",
  "source.ts",
  "standIn.ts",
  "textStream.ts",
  "useAiSdk.ts",
  "useReply.ts",
];
/** What a job may hold beside its tests that must stay here too; the real tests are there already. */
const STAYS = ["chat.spec.ts", "Chat.fixture.tsx", "fixtures/long.ts"];
const PACKAGES = ["markdown-to-jsx@9.12.0", "remend@1.5.3"];

/** This repo's installer over a jobs folder of the test's own: the real chat, which tests may edit, and a few decoys. */
let repo = "";
beforeAll(() => {
  repo = folder();
  fs.cpSync(
    path.join(REPO, "scripts/add-kit.mjs"),
    path.join(repo, "scripts/add-kit.mjs"),
  );
  fs.cpSync(
    path.join(REPO, "scripts/add-kit"),
    path.join(repo, "scripts/add-kit"),
    { recursive: true },
  );
  for (const f of ["kit", "tokens"])
    fs.symlinkSync(path.join(REPO, f), path.join(repo, f));
  for (const f of ["package.json", "package-lock.json"])
    fs.cpSync(path.join(REPO, f), path.join(repo, f));
  fs.cpSync(path.join(REPO, "jobs/chat"), path.join(repo, "jobs/chat"), {
    recursive: true,
  });
  put(
    path.join(repo, "jobs/chat"),
    Object.fromEntries(STAYS.map((f) => [f, "throw 1;\n"])),
  );
});

const vite = () =>
  folder({
    "package.json": '{"name":"x","dependencies":{"react":"19"}}',
    "src/main.tsx": "",
  });
const next = () =>
  folder({
    "package.json": '{"name":"x","dependencies":{"next":"16","react":"19"}}',
    "tsconfig.json":
      '{\n  // as create-next-app writes it\n  "compilerOptions": { "paths": { "@/*": ["./src/*"] } }\n}\n',
    "src/app/layout.tsx": "",
  });
/** The page it printed: from its first line of code to the closing brace. */
const page = (said: string) =>
  said.match(/^(?:"use client";\n)?import [^]*?^\}\n/m)![0];

/** Type-checks and builds the app with only the packages an app has after the install: no `ai`, nothing of this repo's own. */
function compiles(
  app: string,
  entry: string,
  paths?: Record<string, string[]>,
) {
  const modules = path.join(app, "node_modules");
  for (const name of [
    "react",
    "react-dom",
    "scheduler",
    "@types/react",
    "@types/react-dom",
    "@ui-sdk/react",
    "markdown-to-jsx",
    "remend",
  ]) {
    fs.mkdirSync(path.dirname(path.join(modules, name)), { recursive: true });
    fs.symlinkSync(
      path.join(REPO, "node_modules", name),
      path.join(modules, name),
    );
  }
  put(app, {
    "src/css.d.ts": 'declare module "*.css";\n',
    "tsconfig.check.json": JSON.stringify({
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
        paths,
      },
      include: ["src"],
    }),
  });
  const tsc = spawnSync(
    path.join(REPO, "node_modules/.bin/tsc"),
    ["-p", path.join(app, "tsconfig.check.json")],
    { encoding: "utf8" },
  );
  expect(tsc.stdout).toBe("");
  const alias = paths
    ? `resolve: { alias: { "@": ${JSON.stringify(path.join(app, "src"))} } },`
    : "";
  put(app, {
    "vite.check.mjs": `export default { root: ${JSON.stringify(app)}, logLevel: "error", ${alias} build: { write: false, lib: { entry: ${JSON.stringify(path.join(app, entry))}, formats: ["es"] }, rollupOptions: { external: [/^react/] } } };\n`,
  });
  const build = spawnSync(
    path.join(REPO, "node_modules/.bin/vite"),
    ["build", "--config", path.join(app, "vite.check.mjs")],
    { cwd: app, encoding: "utf8" },
  );
  expect(build.stderr).toBe("");
  expect(build.status).toBe(0);
}

describe("a fresh install", () => {
  let app = "";
  let said = "";
  beforeAll(() => {
    app = vite();
    said = ok(repo, app, "--job", "chat");
  });

  it("copies the job beside the kit, without its tests, specs or fixtures", () => {
    expect(tree(path.join(app, "src/orrery/jobs/chat"))).toEqual(
      FILES,
    );
  });

  it("fits the job's files as it fits the kit's: the brand's names, and the app's components layer", () => {
    const css = read(app, "src/orrery/jobs/chat/chat.css");
    expect(css).toContain("@layer components.orrery.kit");
    expect(css).toContain("var(--orrery-space-8)");
  });

  it("installs the repo's files as they are, apart from those two names", () => {
    for (const f of FILES.filter((f) => f !== "chat.md"))
      expect(
        read(app, "src/orrery/jobs/chat", f)
          .replaceAll("--orrery-", "--")
          .replaceAll("components.orrery.kit", "orrery.kit"),
        f,
      ).toBe(read(REPO, "jobs/chat", f));
  });

  it("keeps the job and its files in the record", () => {
    const record = JSON.parse(read(app, "src/orrery/orrery.json"));
    expect(record.jobs).toEqual(["chat"]);
    expect(Object.keys(record.files)).toContain("jobs/chat/useReply.ts");
  });

  it("asks for the job's packages at the versions this repo is tested on", () => {
    for (const exact of PACKAGES) expect(said).toContain(exact);
    const { devDependencies } = JSON.parse(read(REPO, "package.json"));
    for (const exact of PACKAGES) {
      const [name, version] = exact.split("@");
      expect(devDependencies[name]).toBe(version);
    }
  });

  it("prints the page with paths a Vite app can follow, and that page type-checks and builds without `ai`", () => {
    expect(said).toContain("src/ChatPage.tsx");
    const code = page(said);
    expect(code).not.toContain("use client");
    for (const from of [
      "orrery.css",
      "jobs/chat/Chat",
      "jobs/chat/standIn",
      "jobs/chat/useReply",
    ])
      expect(code).toContain(`"./orrery/${from}"`);
    expect(code).toContain("useReply(standIn)");
    put(app, {
      "src/ChatPage.tsx": code,
      "src/entry.ts":
        'export { default } from "./ChatPage";\nexport { useAiSdk } from "./orrery/jobs/chat/useAiSdk";\n',
    });
    compiles(app, "src/entry.ts");
  });

  it("prints paths through `@/` for a Next app that has it, and writes no page itself", () => {
    const at = next();
    const out = ok(repo, at, "--job=chat");
    expect(out).toContain("src/app/chat/page.tsx");
    const code = page(out);
    expect(code.startsWith('"use client";\n')).toBe(true);
    expect(code).toContain('from "@/orrery/jobs/chat/Chat"');
    expect(code).toContain('import "@/orrery/orrery.css";');
    expect(tree(at).filter((f) => !f.startsWith("src/orrery/"))).toEqual([
      ".claude/skills/orrery/SKILL.md",
      "package.json",
      "src/app/layout.tsx",
      "tsconfig.json",
    ]);
    put(at, { "src/app/chat/page.tsx": code });
    compiles(at, "src/app/chat/page.tsx", { "@/*": ["./src/*"] });
  });

  it("finds the way from a Next app with no alias, and from its pages folder", () => {
    const at = folder({
      "package.json": '{"dependencies":{"next":"16"}}',
      "pages/index.tsx": "",
    });
    const out = ok(repo, at, "--job", "chat");
    expect(out).toContain("pages/chat.tsx");
    expect(page(out)).toContain('from "../orrery/jobs/chat/Chat"');
  });
});

describe("the chat's guide", () => {
  let app = "";
  let said = "";
  beforeAll(() => {
    app = vite();
    said = ok(REPO, app, "--job", "chat", "--agents");
  });
  const copy = (f: string) => read(app, "src/orrery", f);

  it("is named in what the command prints and in the guide, and comes only with the job", () => {
    expect(said).toContain("src/orrery/jobs/chat/chat.md");
    expect(copy("AGENTS.md")).toContain("`src/orrery/jobs/chat/chat.md`");
    expect(copy("jobs/chat/chat.md")).not.toMatch(/\{\{\w+\}\}/);
    const plain = vite();
    ok(REPO, plain);
    expect(tree(plain).filter((f) => f.endsWith("chat.md"))).toEqual([]);
  });

  it("sends a chat to the command before anything sends it to the parts", () => {
    const guide = copy("AGENTS.md");
    expect(guide.indexOf("--job chat")).toBeGreaterThan(0);
    expect(guide.indexOf("--job chat")).toBeLessThan(guide.indexOf("PARTS.md"));
    expect(guide).toMatch(/^\| [^|\n]*chat[^|\n]*\|[^|\n]*--job chat/im);
    // The command as this app reaches this copy of Orrery.
    const [, script] = guide.match(/^node "?(.*?add-kit\.mjs)"? src\/orrery --job chat$/m) ?? [];
    expect(fs.existsSync(path.resolve(app, script.replace(/^~(?=\/)/, os.homedir())))).toBe(true);
    for (const text of [read(app, ".claude/skills/orrery/SKILL.md"), read(app, "AGENTS.md")]) {
      expect(text).toContain("AGENTS.md");
      const chat = text.indexOf("For a chat");
      expect(chat).toBeGreaterThan(0);
      if (text.includes("PARTS.md")) expect(chat).toBeLessThan(text.indexOf("PARTS.md"));
    }
  });

  // The two provider packages aren't Orrery's to depend on, so their one call each is declared here as their docs have it.
  // Everything else is checked against the installed types: `ai`, `@ai-sdk/react` and the job's own files.
  it("holds code that type-checks", () => {
    const blocks = [...copy("jobs/chat/chat.md").matchAll(/```tsx?\n([^]*?)```/g)].map((m) => m[1]);
    // The sign-out code, the two page lines, a Reply of your own, and the two new routes.
    expect(blocks.length).toBe(6);
    put(app, {
      ...Object.fromEntries(blocks.map((code, i) => [`src/doc/block${i}.tsx`, `${code.replaceAll("…/src/orrery", "../orrery")}export {};\n`])),
      "src/css.d.ts": 'declare module "*.css";\n',
      "src/providers.d.ts": `declare module "@ai-sdk/anthropic" {
  export function anthropic(id: string): import("ai").LanguageModel;
}
declare module "@anthropic-ai/sdk" {
  type Event = { type: "content_block_delta"; delta: { type: "text_delta"; text: string } | { type: "thinking_delta" } } | { type: "message_stop" };
  export default class Anthropic {
    messages: {
      stream(
        body: { model: string; max_tokens: number; system?: string; messages: { role: "user" | "assistant"; content: string }[] },
        options?: { signal?: AbortSignal },
      ): AsyncIterable<Event> & { abort(): void; finalMessage(): Promise<{ stop_reason: string | null }> };
    };
  }
}
`,
      "tsconfig.json": JSON.stringify({
        compilerOptions: { target: "es2023", lib: ["ES2023", "DOM", "DOM.Iterable"], module: "esnext", moduleResolution: "bundler", jsx: "react-jsx", types: [], strict: true, skipLibCheck: true, allowImportingTsExtensions: true, noEmit: true },
        include: ["src/doc", "src/css.d.ts", "src/providers.d.ts"],
      }),
    });
    fs.symlinkSync(path.join(REPO, "node_modules"), path.join(app, "node_modules"));
    expect(spawnSync(path.join(REPO, "node_modules/.bin/tsc"), ["-p", app], { encoding: "utf8" }).stdout).toBe("");
  });
});

describe("the job as it is in this repo", () => {
  it("copies every file of jobs/chat but its tests, and it type-checks and builds without `ai`", () => {
    const app = vite();
    ok(REPO, app, "--job", "chat");
    const wanted = tree(path.join(REPO, "jobs/chat")).filter(
      (f) =>
        !/\.(test|test-d|spec|fixture)\.|(^|\/)fixtures?[/.]|\.md$/.test(f),
    );
    expect(wanted).toContain("useReply.ts");
    // chat.md is the installer's, from scripts/add-kit, not the job folder's.
    expect(tree(path.join(app, "src/orrery/jobs/chat"))).toEqual([...wanted, "chat.md"].sort());
    put(app, {
      "src/entry.ts": wanted
        .filter((f) => /\.tsx?$/.test(f))
        .map(
          (f) =>
            `export * from "./orrery/jobs/chat/${f.replace(/\.tsx?$/, "")}";\n`,
        )
        .join(""),
    });
    compiles(app, "src/entry.ts");
  });
});

describe("an update", () => {
  it("renews the job's untouched files and keeps the edited one, and a plain update keeps the job", () => {
    const source = path.join(repo, "jobs/chat/standIn.ts");
    const css = path.join(repo, "jobs/chat/chat.css");
    const was = [read(source), read(css)];
    const app = vite();
    ok(repo, app, "--job", "chat");
    const at = (f: string) => path.join(app, "src/orrery/jobs/chat", f);
    fs.appendFileSync(at("chat.css"), "/* mine */\n");
    try {
      fs.appendFileSync(source, "// newer\n");
      fs.appendFileSync(css, "/* newer */\n");
      const said = ok(repo, app);
      expect(said).toContain(
        "Left alone, because you changed them (--force overwrites them):\n     jobs/chat/chat.css",
      );
      expect(said).not.toContain("not part of this copy");
      // The page is printed when the job is asked for, not on every update.
      expect(said).not.toContain("useReply");
      expect(said).toContain("remend@1.5.3");
      expect(read(at("standIn.ts"))).toContain("// newer");
      expect(read(at("chat.css"))).toContain("/* mine */");
      expect(read(at("chat.css"))).not.toContain("/* newer */");
      expect(JSON.parse(read(app, "src/orrery/orrery.json")).jobs).toEqual([
        "chat",
      ]);
    } finally {
      fs.writeFileSync(source, was[0]);
      fs.writeFileSync(css, was[1]);
    }
  });

  it("renews chat.md when untouched and keeps an edited one", () => {
    const source = path.join(repo, "scripts/add-kit/chat.md");
    const was = read(source);
    const [kept, renewed] = [vite(), vite()];
    const at = (app: string) => path.join(app, "src/orrery/jobs/chat/chat.md");
    ok(repo, kept, "--job", "chat");
    ok(repo, renewed, "--job", "chat");
    fs.appendFileSync(at(kept), "mine\n");
    try {
      fs.appendFileSync(source, "newer\n");
      expect(ok(repo, kept)).toContain("jobs/chat/chat.md");
      expect(read(at(kept))).toMatch(/mine\n$/);
      expect(read(at(kept))).not.toContain("newer");
      ok(repo, renewed);
      expect(read(at(renewed))).toMatch(/newer\n$/);
    } finally {
      fs.writeFileSync(source, was);
    }
  });

  it("adds the job to a copy that is there, and keeps it through an install that only needs its packages", () => {
    const app = vite();
    ok(repo, app);
    const said = ok(repo, app, "--job", "chat");
    expect(said).toContain("Updated src/orrery");
    expect(page(said)).toContain("useReply(standIn)");
    expect(tree(path.join(app, "src/orrery/jobs/chat"))).toContain("Chat.tsx");
  });
});

describe("what goes wrong", () => {
  /** An npm that writes down what it was asked and exits as told. */
  const npm = (code: number) => {
    const bin = folder({
      npm: `#!/bin/sh\necho "$@" > "$(dirname "$0")/asked"\nexit ${code}\n`,
    });
    fs.chmodSync(path.join(bin, "npm"), 0o755);
    return { bin, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } };
  };

  it("installs the job's packages with the rest, and takes it all back when the install fails", () => {
    const app = folder({
      "src/a.ts": "",
      "package.json": '{"name":"x"}',
      "package-lock.json": "{}",
    });
    const { bin, env } = npm(1);
    const { status, stderr } = run(repo, app, ["--job", "chat"], env);
    expect(status).toBe(1);
    expect(stderr).toContain("the install failed");
    for (const exact of PACKAGES) expect(read(bin, "asked")).toContain(exact);
    expect(tree(app)).toEqual([
      "package-lock.json",
      "package.json",
      "src/a.ts",
    ]);
    expect(fs.existsSync(path.join(app, "src/orrery"))).toBe(false);
  });

  it("puts an earlier copy back as it was when adding the job fails", () => {
    const app = folder({
      "src/a.ts": "",
      "package.json": '{"name":"x"}',
      "package-lock.json": "{}",
    });
    ok(repo, app);
    const snapshot = () => tree(app).map((f) => [f, read(app, f)]);
    const before = snapshot();
    expect(run(repo, app, ["--job", "chat"], npm(1).env).status).toBe(1);
    expect(snapshot()).toEqual(before);
    expect(fs.existsSync(path.join(app, "src/orrery/jobs"))).toBe(false);
  });

  it("puts everything back when the job's files can't be written", () => {
    const app = folder({ "src/orrery/jobs": "mine", "package.json": "{}" });
    expect(
      run(repo, app, ["--no-install", "--force", "--job", "chat"]).status,
    ).toBe(1);
    expect(tree(app)).toEqual(["package.json", "src/orrery/jobs"]);
    expect(fs.readdirSync(path.join(app, "src/orrery"))).toEqual(["jobs"]);
  });

  it.each([["voice"], ["../kit"]])(
    "names the jobs there are for one it hasn't got, and writes nothing: %s",
    (job) => {
      const app = vite();
      const { status, stderr } = run(repo, app, ["--job", job]);
      expect(status).toBe(1);
      expect(stderr).toBe(
        `add-kit: there is no job "${job}". The jobs are: chat. Nothing was copied\n`,
      );
      expect(tree(app)).toEqual(["package.json", "src/main.tsx"]);
    },
  );

  it("says which jobs there are when --job has no name", () => {
    expect(run(repo, vite(), ["--job"]).stderr).toBe(
      "add-kit: --job needs a value: chat\n",
    );
  });

  it("still takes a bare word for a folder", () => {
    const app = vite();
    expect(ok(repo, app, "chat")).toContain("files to chat,");
    expect(tree(app).some((f) => f.startsWith("chat/jobs/"))).toBe(false);
    expect(JSON.parse(read(app, "chat/orrery.json"))).not.toHaveProperty(
      "jobs",
    );
  });
});

/** An npm that writes down what it was asked. */
const listening = () => {
  const bin = folder({ npm: '#!/bin/sh\necho "$@" > "$(dirname "$0")/asked"\n' });
  fs.chmodSync(path.join(bin, "npm"), 0o755);
  return {
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    asked: () => (fs.existsSync(path.join(bin, "asked")) ? read(bin, "asked") : ""),
  };
};
/** An app that depends on these, and has these versions in node_modules. */
const having = (dependencies: Record<string, string>, modules: Record<string, string> = {}) =>
  folder({
    "src/a.ts": "",
    "package.json": JSON.stringify({ name: "x", dependencies }),
    "package-lock.json": "{}",
    ...Object.fromEntries(Object.entries(modules).map(([name, version]) => [`node_modules/${name}/package.json`, JSON.stringify({ name, version })])),
  });
const UI_SDK = ["@ui-sdk/react@", "@ui-sdk/core@"];

describe("a job package the app has already", () => {
  it.each([
    ["installed", { "markdown-to-jsx": "^7.7.0" }, { "markdown-to-jsx": "7.7.0" }, "markdown-to-jsx 7.7.0", "markdown-to-jsx@9.12.0"],
    ["declared only", { "markdown-to-jsx": "^7.7.0" }, {}, "markdown-to-jsx ^7.7.0", "markdown-to-jsx@9.12.0"],
    ["installed, older than tested", { "markdown-to-jsx": "^9.0.0" }, { "markdown-to-jsx": "9.11.0" }, "markdown-to-jsx 9.11.0", "markdown-to-jsx@9.12.0"],
    ["a later major", { remend: "^2.0.0" }, { remend: "2.0.0" }, "remend 2.0.0", "remend@1.5.3"],
    ["a range that says nothing", { remend: "latest" }, {}, "remend latest", "remend@1.5.3"],
  ])("stops before writing when it can't do the job: %s", (_, dependencies, modules, has, needs) => {
    const app = having(dependencies, modules as Record<string, string>);
    const before = tree(app);
    const npm = listening();
    const { status, stderr } = run(repo, app, ["--job", "chat"], npm.env);
    expect(status).toBe(1);
    expect(stderr).toContain(`Your app has ${has}, and the chat job needs ${needs.replace("@", " ")}`);
    expect(stderr).toContain("Changing it may affect your app's own use of it");
    expect(stderr).toContain("Nothing was copied");
    expect(npm.asked()).toBe("");
    expect(tree(app)).toEqual(before);
  });

  it.each([
    ["declared", { "markdown-to-jsx": "^9.12.0" }, {}],
    ["installed", { "markdown-to-jsx": "^9.0.0" }, { "markdown-to-jsx": "9.14.0" }],
  ])("leaves one that can, and installs what else is missing: %s", (_, dependencies, modules) => {
    const app = having(dependencies, modules as Record<string, string>);
    const npm = listening();
    const { status, stdout } = run(repo, app, ["--job", "chat"], npm.env);
    expect(status).toBe(0);
    for (const name of [...UI_SDK, "remend@1.5.3"]) expect(npm.asked()).toContain(name);
    expect(npm.asked()).not.toContain("markdown-to-jsx");
    expect(stdout).not.toContain("nothing was installed");
  });

  it("still installs the job's packages beside the app's own UI SDK", () => {
    const app = having({ "@ui-sdk/react": "0.0.1" });
    const npm = listening();
    const { status, stdout } = run(repo, app, ["--job", "chat"], npm.env);
    expect(status).toBe(0);
    for (const name of PACKAGES) expect(npm.asked()).toContain(name);
    expect(npm.asked()).not.toContain("@ui-sdk");
    expect(stdout).toContain("Your app has @ui-sdk/react@0.0.1 already, so UI SDK was not installed.");
  });

  it("asks nothing of it without the job", () => {
    const app = having({ "markdown-to-jsx": "^7.7.0" });
    const npm = listening();
    expect(run(repo, app, [], npm.env).status).toBe(0);
    for (const name of UI_SDK) expect(npm.asked()).toContain(name);
  });
});

describe("the job's stylesheet", () => {
  it("is loaded by the copy's own, after the kit's, only with the job", () => {
    const app = vite();
    ok(repo, app);
    expect(read(app, "src/orrery/orrery.css")).not.toContain("jobs/");
    ok(repo, app, "--job", "chat");
    expect(read(app, "src/orrery/orrery.css")).toContain('@import "./kit/kit.css";\n@import "./jobs/chat/chat.css";\n');
  });

  it("is asked for by name when the copy's orrery.css is the person's", () => {
    const app = vite();
    ok(repo, app);
    fs.appendFileSync(path.join(app, "src/orrery/orrery.css"), "/* mine */\n");
    expect(ok(repo, app, "--job", "chat")).toContain('add @import "./jobs/chat/chat.css"; to it');
  });
});

describe("the page's stylesheet", () => {
  const LINE = 'import "../orrery/orrery.css";';

  it("is left to _app in a Next pages folder", () => {
    const at = folder({ "package.json": '{"dependencies":{"next":"16"}}', "src/pages/index.tsx": "" });
    const said = ok(repo, at, "--job", "chat");
    expect(page(said)).not.toContain(".css");
    expect(said).toContain(`add this line to src/pages/_app.tsx:\n  ${LINE}`);
    expect(said).toContain("src/orrery/index.ts");
  });

  it.each([
    ["Next's root layout", { "package.json": '{"dependencies":{"next":"16"}}', "src/app/layout.tsx": 'import "../orrery/orrery.css";\n' }],
    ["_app", { "package.json": '{"dependencies":{"next":"16"}}', "pages/_app.jsx": 'import "../orrery/page.css";\n' }],
    ["the entry of a Vite app", { "package.json": "{}", "src/main.tsx": 'import "./orrery";\n' }],
    ["a global stylesheet", { "package.json": "{}", "src/index.css": '@import "./orrery/orrery.css";\n' }],
  ])("isn't asked for again when the app loads it everywhere: %s", (_, files) => {
    const said = ok(repo, folder(files), "--job", "chat");
    expect(page(said)).not.toContain(".css");
    expect(said).not.toContain("leave that line out");
    expect(said).not.toContain("add this line to");
  });

  it("is in the page otherwise, with a word on when to leave it out", () => {
    const said = ok(repo, vite(), "--job", "chat");
    expect(page(said)).toContain('import "./orrery/orrery.css";');
    expect(said).toContain("leave that line out");
  });
});

describe("a job name from nowhere", () => {
  it.each(["constructor", "toString", "__proto__"])("gets the same plain sentence: %s", (job) => {
    const app = vite();
    const { status, stderr } = run(repo, app, ["--no-install", "--job", job]);
    expect(status).toBe(1);
    expect(stderr).toBe(`add-kit: there is no job "${job}". The jobs are: chat. Nothing was copied\n`);
  });

  it("in the record blocks neither an update nor --status, and its files stay as they are", () => {
    const app = vite();
    ok(repo, app, "--job", "chat");
    const recordFile = path.join(app, "src/orrery/orrery.json");
    // As if a later Orrery had added a job this one doesn't have.
    const record = JSON.parse(read(recordFile));
    record.jobs.push("voice");
    const later = { "jobs/voice/Voice.tsx": "export {};\n", "jobs/voice/voice.css": "@layer components.orrery.kit {}\n" };
    put(path.join(app, "src/orrery"), later);
    for (const [f, text] of Object.entries(later)) record.files[f] = createHash("sha256").update(text).digest("hex");
    fs.writeFileSync(recordFile, JSON.stringify(record));
    const line = 'This Orrery has no job "voice", so src/orrery/jobs/voice stays as it is.';
    expect(ok(repo, app, "--status")).toContain(line);
    const said = ok(repo, app);
    expect(said).toContain(line);
    expect(said).not.toContain("not part of this copy");
    for (const [f, text] of Object.entries(later)) expect(read(app, "src/orrery", f)).toBe(text);
    expect(read(app, "src/orrery/orrery.css")).toContain('@import "./jobs/voice/voice.css";');
    const after = JSON.parse(read(recordFile));
    expect(after.jobs).toEqual(["chat", "voice"]);
    expect(Object.keys(after.files)).toContain("jobs/voice/Voice.tsx");
  });
});

describe("a job package the app moves on from", () => {
  it.each([
    ["a later major", "^10.0.0", "10.0.0"],
    ["an older release", "^9.0.0", "9.11.0"],
  ])("leaves the job's files and lets the rest update: %s", (_, declared, installed) => {
    const app = having({});
    ok(repo, app, "--job", "chat");
    const source = path.join(repo, "jobs/chat/standIn.ts");
    const was = read(source);
    // As if an earlier Orrery had written this kit file.
    const recordFile = path.join(app, "src/orrery/orrery.json");
    const record = JSON.parse(read(recordFile));
    put(app, { "src/orrery/kit/cx.ts": "// old\n" });
    record.files["kit/cx.ts"] = createHash("sha256").update("// old\n").digest("hex");
    fs.writeFileSync(recordFile, JSON.stringify(record));
    put(app, {
      "package.json": JSON.stringify({ name: "x", dependencies: { "markdown-to-jsx": declared } }),
      "node_modules/markdown-to-jsx/package.json": JSON.stringify({ version: installed }),
    });
    try {
      fs.appendFileSync(source, "// newer\n");
      const npm = listening();
      const { status, stdout, stderr } = run(repo, app, [], npm.env);
      expect(stderr).toBe("");
      expect(status).toBe(0);
      expect(stdout).toContain(`Your app has markdown-to-jsx ${installed}, and the chat job needs 9.12.0 or a later 9, so src/orrery/jobs/chat wasn't renewed.`);
      expect(npm.asked()).not.toContain("markdown-to-jsx");
      expect(read(app, "src/orrery/jobs/chat/standIn.ts")).toBe(was);
      expect(read(app, "src/orrery/kit/cx.ts")).not.toBe("// old\n");
      expect(read(app, "src/orrery/orrery.css")).toContain('@import "./jobs/chat/chat.css";');
      const after = JSON.parse(read(recordFile));
      expect(after.jobs).toEqual(["chat"]);
      expect(after.files["jobs/chat/standIn.ts"]).toBe(record.files["jobs/chat/standIn.ts"]);
      // Asked for by name, it still stops.
      expect(run(repo, app, ["--job", "chat"], npm.env).status).toBe(1);
    } finally {
      fs.writeFileSync(source, was);
    }
  });
});

describe("a job folder the person deleted", () => {
  const added = () => {
    const app = vite();
    ok(repo, app, "--job", "chat");
    fs.rmSync(path.join(app, "src/orrery/jobs/chat"), { recursive: true });
    return app;
  };
  const record = (app: string) => JSON.parse(read(app, "src/orrery/orrery.json"));
  const sheet = (app: string) => read(app, "src/orrery/orrery.css");

  it("takes the job out of the record and out of orrery.css, and says so", () => {
    const app = added();
    const said = ok(repo, app);
    expect(said).toContain("src/orrery/jobs/chat is gone, so the chat job was taken out of orrery.json and its import out of orrery.css.");
    expect(said).not.toContain("you took them out");
    expect(said).not.toContain("remend");
    expect(sheet(app)).not.toContain("jobs/");
    expect(record(app)).not.toHaveProperty("jobs");
    expect(Object.keys(record(app).files).filter((f) => f.startsWith("jobs/"))).toEqual([]);
    expect(fs.existsSync(path.join(app, "src/orrery/jobs/chat"))).toBe(false);
  });

  it("gets it back whole with --job, or with --force", () => {
    for (const args of [["--job", "chat"], ["--force"]]) {
      const app = added();
      ok(repo, app, ...args);
      expect(tree(path.join(app, "src/orrery/jobs/chat"))).toEqual(FILES);
      expect(sheet(app)).toContain("./jobs/chat/chat.css");
      expect(record(app).jobs).toEqual(["chat"]);
    }
  });

  it("asks for the line to be taken out of an orrery.css that is the person's", () => {
    const app = added();
    fs.appendFileSync(path.join(app, "src/orrery/orrery.css"), "/* mine */\n");
    const said = ok(repo, app);
    expect(said).toContain('take @import "./jobs/chat/chat.css"; out of it');
    expect(said).not.toContain("its import out of orrery.css");
  });

  it("is not a single file deleted, which stays taken out as before", () => {
    const app = vite();
    ok(repo, app, "--job", "chat");
    fs.rmSync(path.join(app, "src/orrery/jobs/chat/standIn.ts"));
    expect(ok(repo, app)).toContain("jobs/chat/standIn.ts");
    expect(record(app).jobs).toEqual(["chat"]);
    expect(sheet(app)).toContain("./jobs/chat/chat.css");
  });
});

describe("an import that may not load the stylesheet", () => {
  const next = '{"dependencies":{"next":"16"}}';
  const alias = '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}';

  it.each([
    ["only a type", "src/orrery", 'import type { ButtonProps } from "@/orrery";\n'],
    ["a name, which may be only a type", "src/orrery", 'import { type ButtonProps } from "@/orrery";\n'],
    ["another folder of the same name", "src/ui", 'import "@/components/ui";\n'],
    ["another folder's stylesheet", "src/ui", 'import "@/components/ui/orrery.css";\n'],
    ["a comment", "src/orrery", '/*\nimport "@/orrery/orrery.css";\n*/\n'],
  ])("leaves the line in the page: %s", (_, dir, layout) => {
    const at = folder({ "package.json": next, "tsconfig.json": alias, "src/app/layout.tsx": layout });
    const said = ok(repo, at, dir, "--job", "chat");
    expect(page(said)).toContain(`${dir.replace("src/", "@/")}/orrery.css";`);
    expect(said).toContain("leave that line out");
  });

  it("leaves it out when the alias leads to the copy's stylesheet", () => {
    const at = folder({ "package.json": next, "tsconfig.json": alias, "src/app/layout.tsx": 'import "@/orrery/orrery.css";\n' });
    expect(page(ok(repo, at, "--job", "chat"))).not.toContain(".css");
  });
});

describe("orrery.css and the job stylesheets that are there", () => {
  const IMPORT = '@import "./jobs/chat/chat.css";';
  const at = (app: string, f = "") => path.join(app, "src/orrery", f);
  const sheet = (app: string) => read(at(app, "orrery.css"));
  const added = () => {
    const app = vite();
    ok(repo, app, "--job", "chat");
    return app;
  };
  /** The copy's orrery.css as the person has it, with this where the job's import was. */
  const theirs = (app: string, line: string) => fs.writeFileSync(at(app, "orrery.css"), sheet(app).replace(IMPORT, line));

  it.each([
    ["single quotes", "@import './jobs/chat/chat.css';"],
    ["url() and quotes", '@import url("./jobs/chat/chat.css");'],
    ["url() bare", "@import url(./jobs/chat/chat.css);"],
    ["no ./", "@import 'jobs/chat/chat.css';"],
  ])("names the very line to take out of the person's, and doesn't say it was taken: %s", (_, line) => {
    const app = added();
    theirs(app, line);
    fs.rmSync(at(app, "jobs/chat"), { recursive: true });
    const said = ok(repo, app);
    expect(said).toContain(`take ${line} out of it`);
    expect(said).not.toContain("import out of orrery.css");
    expect(sheet(app)).toContain(line);
  });

  it.each([["single quotes", "@import './jobs/chat/chat.css';"], ["url()", '@import url("./jobs/chat/chat.css");']])(
    "asks for no import that is there already: %s",
    (_, line) => {
      const app = added();
      theirs(app, line);
      expect(ok(repo, app)).not.toContain("to it.");
    },
  );

  it("takes no notice of an import in a comment", () => {
    const app = added();
    theirs(app, `/* ${IMPORT} */`);
    expect(ok(repo, app)).toContain(`add ${IMPORT} to it`);
    fs.rmSync(at(app, "jobs/chat"), { recursive: true });
    expect(ok(repo, app)).not.toContain("out of it");
  });

  it("imports nothing that isn't there when only the person's own file is left in the job's folder", () => {
    const app = added();
    fs.rmSync(at(app, "jobs/chat"), { recursive: true });
    put(at(app), { "jobs/chat/mine.css": "a {}\n" });
    const said = ok(repo, app);
    expect(said).toContain("src/orrery/orrery.css no longer imports ./jobs/chat/chat.css, which isn't there.");
    expect(sheet(app)).not.toContain("jobs/");
    expect(read(at(app, "jobs/chat/mine.css"))).toBe("a {}\n");
    expect(JSON.parse(read(at(app, "orrery.json"))).jobs).toEqual(["chat"]);
    // Put back, it is imported again.
    ok(repo, app, "--force");
    expect(sheet(app)).toContain(IMPORT);
  });

  it("drops the import of a single stylesheet the person deleted", () => {
    const app = added();
    fs.rmSync(at(app, "jobs/chat/chat.css"));
    expect(ok(repo, app)).toContain("no longer imports ./jobs/chat/chat.css");
    expect(sheet(app)).not.toContain("jobs/");
  });

  it("imports nothing that isn't there with --force, a deleted folder and a package out of range", () => {
    const app = having({});
    ok(repo, app, "--job", "chat");
    fs.rmSync(at(app, "jobs/chat"), { recursive: true });
    put(app, { "package.json": '{"name":"x","dependencies":{"markdown-to-jsx":"^10.0.0"}}' });
    const npm = listening();
    const { status, stdout } = run(repo, app, ["--force"], npm.env);
    expect(status).toBe(0);
    expect(stdout).toContain("wasn't renewed");
    expect(stdout).toContain("no longer imports ./jobs/chat/chat.css");
    expect(sheet(app)).not.toContain("jobs/");
  });

  it("says nothing of it for --status, which changes nothing", () => {
    const app = added();
    fs.rmSync(at(app, "jobs/chat/chat.css"));
    expect(ok(repo, app, "--status")).not.toContain("imports");
    expect(sheet(app)).toContain(IMPORT);
  });
});

describe("showing the page", () => {
  it("says to where a file of its own isn't a route", () => {
    expect(ok(repo, vite(), "--job", "chat")).toContain(
      "src/ChatPage.tsx, and show <ChatPage /> where your app starts.",
    );
  });

  it("says nothing of it in Next, where the file is the route", () => {
    expect(ok(repo, next(), "--job", "chat")).not.toContain("show <ChatPage />");
  });
});
