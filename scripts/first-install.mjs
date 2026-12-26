#!/usr/bin/env node
// Follows kit/README.md in a brand-new app, then opens it: node scripts/first-install.mjs vite|next|html [--no-browser]
// The app is made in a temp folder from the framework's own latest template, so nothing here helps it along.
// It uses every part's golden example, and fails on a build error, a console error, a part that draws nothing, or dark mode off.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { ADD_KIT, REPO, answers, serve, testApp } from "./lib/test-app.mjs";

const [kind, flag] = process.argv.slice(2);
if (!["vite", "next", "html"].includes(kind)) {
  console.error("usage: node scripts/first-install.mjs vite|next|html [--no-browser]");
  process.exit(1);
}

const guide = fs.readFileSync(path.join(REPO, "kit/README.md"), "utf8");
const block = (lang) => guide.match(new RegExp("```" + lang + "\\n([\\s\\S]*?)```"))[1];
const { app, home, run, write, edit, remove } = testApp(kind);

/** Every part's golden example, from the copy itself, on one page. `orrery` is the way to the copy from that page. */
const page = (orrery) => {
  // The one picture an example shows, which is this repo's.
  const picture = "media/orrery-iris-portrait.jpg";
  fs.mkdirSync(path.join(app, "public/media"), { recursive: true });
  fs.copyFileSync(path.join(REPO, "example/public", picture), path.join(app, "public", picture));
  const copy = fs.existsSync(path.join(app, "src")) ? "src/orrery" : "orrery";
  const names = fs.globSync("kit/*/*.example.tsx", { cwd: path.join(app, copy) }).sort().map((f) => f.replace(".tsx", ""));
  return `"use client";\n${names.map((n, i) => `import E${i} from "${orrery}/${n}";`).join("\n")}\nexport default function All() {\n  return <main>${names
    .map((n, i) => `<section data-part="${n}"><E${i} /></section>`)
    .join("")}</main>;\n}\n`;
};

const PORT = 4870 + ["vite", "next", "html"].indexOf(kind);
const base = `http://localhost:${PORT}`;
const TYPES = { ".html": "text/html", ".css": "text/css" };
const html = (href) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Plain</title></head><body>${block("html").replace('href="orrery/', `href="${href}/`)}</body></html>`;
let start;
let urls = ["/"];
if (kind === "vite") {
  run("npm", ["create", "vite@latest", "app", "--", "--template", "react-ts", "--no-interactive"], home);
  run("npm", ["install", "--no-audit", "--no-fund"]);
  run(process.execPath, [ADD_KIT]);
  edit("src/main.tsx", /import ['"]\.\/index\.css['"]/, 'import "./orrery/page.css"');
  write("src/App.tsx", block("tsx"));
  run("npm", ["run", "build"]);
  write("src/App.tsx", page("./orrery"));
  run("npm", ["run", "build"]);
  start = () => serve("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], app, base);
} else if (kind === "next") {
  run("npx", ["--yes", "create-next-app@latest", "app", "--ts", "--app", "--no-eslint", "--no-tailwind", "--use-npm", "--yes"], home);
  run(process.execPath, [ADD_KIT]);
  const src = fs.existsSync(path.join(app, "src")) ? "src/" : "";
  edit(`${src}app/layout.tsx`, /import ['"]\.\/globals\.css['"]/, 'import "../orrery/page.css"');
  write(`${src}app/page.tsx`, block("tsx").replace('"./orrery"', '"../orrery"'));
  write(`${src}app/all/page.tsx`, page("../../orrery"));
  // The copy's own guide on toasts, in a layout that exports metadata.
  const layout = `${src}app/layout.tsx`;
  if (!/export const metadata/.test(fs.readFileSync(path.join(app, layout), "utf8"))) throw new Error(`the next template changed: ${layout} exports no metadata`);
  const toasts = fs.readFileSync(path.join(app, `${src}orrery/AGENTS.md`), "utf8").match(/```tsx\n([\s\S]*?)```/)[1];
  write(`${src}app/toasts.tsx`, toasts.replace(/"…\/[^"]*"/, '"../orrery"'));
  edit(layout, /^/, 'import { Toasts } from "./toasts";\n');
  edit(layout, /\{children\}/, "{children}<Toasts />");
  // A page of the app's own that raises one.
  write(`${src}app/toast/page.tsx`, '"use client";\nimport { Button, Toast } from "../../orrery";\nexport default function Page() {\n  return <Button onClick={() => Toast.show("Message archived")}>Archive</Button>;\n}\n');
  run("npm", ["run", "build"]);
  start = () => serve("npx", ["next", "start", "-p", String(PORT)], app, base);
  urls = ["/", "/all", "/toast"];
} else {
  // A plain folder, then one with a src, where the copy goes there.
  fs.mkdirSync(app);
  run(process.execPath, [ADD_KIT]);
  write("index.html", html("orrery"));
  fs.mkdirSync(path.join(app, "src"));
  run(process.execPath, [ADD_KIT]);
  write("src.html", html("src/orrery"));
  urls = ["/", "/src.html"];
  start = async () => {
    const server = http
      .createServer((req, res) => {
        const file = path.join(app, req.url === "/" ? "index.html" : path.normalize(new URL(req.url, "http://x").pathname));
        if (!fs.existsSync(file)) return res.writeHead(404).end();
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "text/plain" }).end(fs.readFileSync(file));
      })
      .listen(PORT);
    await answers(base);
    return () => server.close();
  };
}

if (flag === "--no-browser") {
  console.log(`${kind}: installed and built in ${app}`);
  process.exit(0);
}
const stop = await start();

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
  if (kind === "next" && !(await tab.locator('[data-slot="toast-region"]').count())) wrong.push(`${url}: no toast region`);
  if (url === "/toast") {
    // Drawn, and on top: a press at its center lands in it.
    await tab.getByRole("button", { name: "Archive" }).click();
    const words = tab.locator('[data-slot="toast-region"]').getByText("Message archived", { exact: true });
    const shown = await words.waitFor({ timeout: 5000 }).then(() => tab.waitForTimeout(600)).then(
      () =>
        words.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return Boolean(el.closest('[data-slot="toast-region"]').contains(document.elementFromPoint(x + width / 2, y + height / 2)));
        }),
      () => false,
    );
    console.log(`${url}: the toast ${shown ? "appears" : "does not appear"}`);
    if (!shown) wrong.push(`${url}: no toast appeared after a press`);
    if (process.env.PICTURE) await tab.screenshot({ path: process.env.PICTURE });
  }
  await tab.close();
}
await browser.close();
stop();
if (wrong.length) {
  console.error(`\nA first install in ${kind} is broken:\n- ${wrong.join("\n- ")}`);
  process.exit(1);
}
remove();
console.log(`${kind}: a first install works`);
process.exit(0);
