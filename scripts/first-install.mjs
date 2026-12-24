#!/usr/bin/env node
// Follows kit/README.md in a brand-new app, then opens it: node scripts/first-install.mjs vite|next|html [--no-browser]
// The app is made in a temp folder from the framework's own latest template, so nothing here helps it along.
// It uses every part's golden example, and fails on a build error, a console error, a part that draws nothing, or dark mode off.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const [kind, flag] = process.argv.slice(2);
if (!["vite", "next", "html"].includes(kind)) {
  console.error("usage: node scripts/first-install.mjs vite|next|html [--no-browser]");
  process.exit(1);
}

const guide = fs.readFileSync(path.join(REPO, "kit/README.md"), "utf8");
const block = (lang) => guide.match(new RegExp("```" + lang + "\\n([\\s\\S]*?)```"))[1];
const install = block("bash").split("\n").find((line) => line.startsWith("npm install"));

const home = fs.mkdtempSync(path.join(os.tmpdir(), `orrery-${kind}-`));
const app = path.join(home, "app");
const sh = (command, cwd) => {
  console.log(`$ ${command}`);
  execFileSync("sh", ["-c", command], { cwd, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, CI: "1", NEXT_TELEMETRY_DISABLED: "1" } });
};
const edit = (file, from, to) => {
  const text = fs.readFileSync(path.join(app, file), "utf8");
  if (!from.test(text)) throw new Error(`the ${kind} template changed: ${file} has no ${from}. Update kit/README.md too`);
  fs.writeFileSync(path.join(app, file), text.replace(from, to));
};
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
  fs.writeFileSync(path.join(app, file), text);
};

/** Every part's golden example, pointed at the copy, on one page. */
const examples = (dir, orrery) => {
  // The one picture an example shows, which is this repo's.
  const picture = "media/orrery-iris-portrait.jpg";
  fs.mkdirSync(path.join(app, "public/media"), { recursive: true });
  fs.copyFileSync(path.join(REPO, "example/public", picture), path.join(app, "public", picture));
  const names = [];
  for (const file of fs.globSync("kit/*/*.example.tsx", { cwd: REPO }).sort()) {
    const name = path.basename(file, ".tsx");
    names.push(name);
    write(
      `${dir}/${name}.tsx`,
      fs
        .readFileSync(path.join(REPO, file), "utf8")
        .replace(/from "\.\.\/((?:[a-z-]+\/)?index|[^"]+)"/g, (_, id) => `from "${orrery}${id.endsWith("index") ? "" : `/kit/${id}`}"`),
    );
  }
  return names;
};
const page = (names, dir) =>
  `"use client";\n${names.map((n, i) => `import E${i} from "${dir}/${n}";`).join("\n")}\nexport default function All() {\n  return <main>${names
    .map((n, i) => `<section data-part="${n}"><E${i} /></section>`)
    .join("")}</main>;\n}\n`;

const PORT = 4870 + ["vite", "next", "html"].indexOf(kind);
let serve;
let urls = ["/"];
if (kind === "vite") {
  sh("npm create vite@latest app -- --template react-ts --no-interactive", home);
  sh("npm install --no-audit --no-fund", app);
  sh(`node ${path.join(REPO, "scripts/add-kit.mjs")}`, app);
  sh(install, app);
  edit("src/main.tsx", /import ['"]\.\/index\.css['"]/, 'import "./orrery/orrery.css"');
  write("src/App.tsx", block("tsx"));
  sh("npm run build", app);
  write("src/App.tsx", page(examples("src/examples", "../orrery"), "./examples"));
  sh("npm run build", app);
  serve = ["npx", ["vite", "preview", "--port", String(PORT), "--strictPort"]];
} else if (kind === "next") {
  sh("npx --yes create-next-app@latest app --ts --app --no-eslint --no-tailwind --use-npm --yes", home);
  sh(`node ${path.join(REPO, "scripts/add-kit.mjs")}`, app);
  sh(install, app);
  const src = fs.existsSync(path.join(app, "src")) ? "src/" : "";
  edit(`${src}app/layout.tsx`, /import ['"]\.\/globals\.css['"]/, 'import "../orrery/orrery.css"');
  write(`${src}app/page.tsx`, block("tsx").replace('"./orrery"', '"../orrery"'));
  write(`${src}app/all/page.tsx`, page(examples(`${src}examples`, "../orrery"), "../../examples"));
  sh("npm run build", app);
  serve = ["npx", ["next", "start", "-p", String(PORT)]];
  urls = ["/", "/all"];
} else {
  fs.mkdirSync(app);
  sh(`node ${path.join(REPO, "scripts/add-kit.mjs")}`, app);
  write("index.html", `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Plain</title></head><body>${block("html")}</body></html>`);
}

if (flag === "--no-browser") {
  console.log(`${kind}: installed and built in ${app}`);
  process.exit(0);
}

const TYPES = { ".html": "text/html", ".css": "text/css" };
const child = serve
  ? spawn(serve[0], serve[1], { cwd: app, stdio: "ignore", detached: true })
  : http
      .createServer((req, res) => {
        const file = path.join(app, req.url === "/" ? "index.html" : path.normalize(new URL(req.url, "http://x").pathname));
        if (!fs.existsSync(file)) return res.writeHead(404).end();
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "text/plain" }).end(fs.readFileSync(file));
      })
      .listen(PORT);
const stop = () => (serve ? process.kill(-child.pid) : child.close());

const base = `http://localhost:${PORT}`;
for (let i = 0; ; i++) {
  if (await fetch(base).then((r) => r.ok, () => false)) break;
  if (i > 60) throw new Error("the app never answered");
  await new Promise((r) => setTimeout(r, 500));
}

const { chromium } = await import("@playwright/test");
const browser = await chromium.launch();
const wrong = [];
const look = () => {
  const button = document.querySelector(".orr-button:not([data-icon])");
  const style = button && getComputedStyle(button);
  return {
    page: getComputedStyle(document.body).backgroundColor,
    text: getComputedStyle(document.body).color,
    padding: style ? parseFloat(style.paddingInlineStart) : 0,
    height: button?.getBoundingClientRect().height ?? 0,
  };
};
for (const url of urls) {
  const tab = await browser.newPage({ colorScheme: "light" });
  // The browser asks for an icon of its own accord; a missing one is the app's, not the kit's.
  tab.on("console", (m) => m.type() === "error" && !m.location().url.endsWith("/favicon.ico") && wrong.push(`${url} console: ${m.text().slice(0, 400)} ${m.location().url}`));
  tab.on("pageerror", (e) => wrong.push(`${url} threw: ${e.message.slice(0, 400)}`));
  await tab.goto(base + url, { waitUntil: "networkidle" });
  const light = await tab.evaluate(look);
  if (!(light.padding > 0 && light.height >= 24)) wrong.push(`${url}: a button has no kit styles: ${JSON.stringify(light)}`);
  const empty = await tab.evaluate(() =>
    [...document.querySelectorAll("[data-part]")].filter((s) => s.getBoundingClientRect().height < 1).map((s) => s.dataset.part),
  );
  if (empty.length) wrong.push(`${url}: drew nothing: ${empty.join(", ")}`);
  await tab.emulateMedia({ colorScheme: "dark" });
  const dark = await tab.evaluate(look);
  if (dark.page === light.page || dark.text === light.text) wrong.push(`${url}: a dark system changed nothing: ${JSON.stringify(dark)}`);
  await tab.evaluate(() => (document.documentElement.dataset.theme = "light"));
  const chosen = await tab.evaluate(look);
  if (chosen.page !== light.page) wrong.push(`${url}: data-theme="light" lost to a dark system: ${JSON.stringify(chosen)}`);
  console.log(`${url}: light ${light.page}, dark ${dark.page}, button padding ${light.padding}px, ${await tab.locator("[data-part]").count()} examples`);
  await tab.close();
}
await browser.close();
stop();
if (wrong.length) {
  console.error(`\nA first install in ${kind} is broken:\n- ${wrong.join("\n- ")}`);
  process.exit(1);
}
fs.rmSync(home, { recursive: true, force: true });
console.log(`${kind}: a first install works`);
process.exit(0);
