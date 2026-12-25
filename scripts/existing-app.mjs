#!/usr/bin/env node
// Adds Orrery to an app that already exists, and proves the app didn't change: node scripts/existing-app.mjs next|vite [--pictures <folder>] [--from <app>] [--keep]
// The app is shadcn/ui's own latest template (Tailwind v4) with a few pages of its own (scripts/existing-app/).
//   1. Every page it had is the same to the pixel, light, dark, on a phone and wide, with motion and under the mouse,
//      whichever stylesheet loads first; so are its elements' computed styles, and its animations by name.
//   2. The new page shows the app's parts as they were, and Orrery's as in Orrery's own repo, popups included.
//   3. Every part's example has the computed styles it has in this repo, also under an app's harshest resets.
//   4. A utility class on a part wins.
//   5. The first of these again with a brand that brings a web font, and the font loads.
// The Vite app also has a reset in a layer of its own, declared by one name. The Next app is as shadcn makes it.
// ADD_KIT=<path to another add-kit.mjs> tests that one instead. The templates are the latest, so one can move under this.
import fs from "node:fs";
import path from "node:path";
import { ADD_KIT, REPO, serve, testApp } from "./lib/test-app.mjs";

const args = process.argv.slice(2);
const kind = args.shift();
const option = (name) => (args.includes(name) ? path.resolve(args[args.indexOf(name) + 1]) : null);
const pictures = option("--pictures");
/** A fresh template from an earlier run, to save making another. */
const from = option("--from");
if (!["next", "vite"].includes(kind)) {
  console.error("usage: node scripts/existing-app.mjs next|vite [--pictures <folder>] [--from <app>] [--keep]");
  process.exit(1);
}

const PORT = Number(process.env.PW_PORT ?? 4873) + 1;
const FIXTURES = path.join(REPO, "scripts/existing-app");
const { home, app, run, write, edit, remove } = testApp(kind);
const wrong = [];
/** The app before Orrery: its pictures, and how its elements move. */
let before;
let beforeMoves;
const at = (...steps) => path.join(app, ...steps);

/** The pages the app had, and the ways each is looked at. */
const OLD = { settings: "Settings", dialog: "ShadDialog", menu: "ShadMenu", theirs: "Theirs" };
const LOOKS = {
  light: { width: 1100 },
  dark: { width: 1100, dark: true },
  phone: { width: 390 },
  "light app on a dark system": { width: 1100, system: "dark" },
  "with motion": { width: 1100, motion: true },
  wide: { width: 1440, only: "settings" },
  "a button under the mouse": { width: 1100, motion: true, hover: true, only: "settings" },
};
const PAGES = Object.keys(OLD).flatMap((name) => Object.keys(LOOKS).filter((look) => (LOOKS[look].only ?? name) === name).map((look) => [name, look]));

if (from) fs.cpSync(from, app, { recursive: true, verbatimSymlinks: true });
else {
  run("npx", ["--yes", "shadcn@latest", "init", "--template", kind, "--name", "app", "--yes", "--defaults", "--no-monorepo"], home);
  run("npx", ["--yes", "shadcn@latest", "add", "--yes", "badge", "button", "card", "checkbox", "dialog", "dropdown-menu", "input", "label", "table"]);
}

const src = fs.existsSync(at("src")) ? "src/" : "";
const css = ["src/index.css", "src/app/globals.css", "app/globals.css"].find((f) => fs.existsSync(at(f)));
const entry = kind === "next" ? `${src}app/layout.tsx` : "src/main.tsx";
const screens = `${src}screens`;
const orrery = `${src}orrery`;
fs.appendFileSync(at(css), fs.readFileSync(path.join(FIXTURES, "app.css")));
if (kind === "vite") {
  write("src/reset.css", "button, input { padding: 0; background: transparent }\nh1, p { margin: 0 }\n");
  fs.writeFileSync(at(css), `@layer reset;\n@import "./reset.css" layer(reset);\n${fs.readFileSync(at(css), "utf8")}`);
}

const screen = (name) =>
  write(`${screens}/${name}.tsx`, fs.readFileSync(path.join(FIXTURES, `${name}.tsx`), "utf8").replaceAll('"ORRERY"', '"../orrery"'));
const routes = {};
/** Gives a screen its own address. */
function route(name, file) {
  routes[name] = file;
  if (kind === "next") write(`${src}app/${name}/page.tsx`, `import Screen from "${"../".repeat(2)}screens/${file}";\n\nexport default function Page() {\n  return <Screen />;\n}\n`);
  else
    write(
      "src/App.tsx",
      `import { lazy, Suspense } from "react";\n\nconst routes: Record<string, ReturnType<typeof lazy>> = {\n${Object.entries(routes)
        .map(([n, f]) => `  "/${n}": lazy(() => import("./screens/${f}")),`)
        .join("\n")}\n};\n\nexport default function App() {\n  const Screen = routes[location.pathname];\n  return <Suspense>{Screen && <Screen />}</Suspense>;\n}\n\nexport { App };\n`,
    );
}
for (const [name, file] of Object.entries(OLD)) {
  screen(file);
  route(name, file);
}

const { chromium } = await import("@playwright/test");
const browser = await chromium.launch();
const base = `http://localhost:${PORT}`;

async function open(url, { width = 1100, dark = false, system = "light", motion = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: system, reducedMotion: motion ? "no-preference" : "reduce" });
  const tab = await context.newPage();
  tab.on("console", (m) => m.type() === "error" && !m.location().url.endsWith("/favicon.ico") && wrong.push(`${url} console: ${m.text().slice(0, 300)}`));
  tab.on("pageerror", (e) => wrong.push(`${url} threw: ${e.message.slice(0, 300)}`));
  // shadcn's template keeps the choice here; without one of its own, the class is set by hand below.
  await tab.addInitScript((theme) => localStorage.setItem("theme", theme), dark ? "dark" : "light");
  await tab.goto(url, { waitUntil: "networkidle" });
  await tab.evaluate((on) => {
    document.documentElement.classList.toggle("dark", on);
    document.documentElement.classList.toggle("light", !on);
    document.documentElement.style.colorScheme = on ? "dark" : "light";
  }, dark);
  await tab.evaluate(() => document.fonts.ready);
  // The switch between light and dark can fade.
  await tab.waitForTimeout(400);
  return tab;
}
const PICTURE = { animations: "disabled", caret: "hide" };
const keepPicture = (name, png) => {
  if (!pictures) return;
  fs.mkdirSync(pictures, { recursive: true });
  fs.writeFileSync(path.join(pictures, `${kind}-${name.replaceAll(/[^a-z0-9]+/gi, "-")}.png`), png);
};

/** How many pixels differ. Two sizes differ in every pixel. */
async function differs(a, b) {
  if (a.equals(b)) return 0;
  const tab = await browser.newPage();
  const count = await tab.evaluate(
    async (pair) => {
      const [x, y] = await Promise.all(
        pair.map(async (data) => {
          const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height);
        }),
      );
      if (x.width !== y.width || x.height !== y.height) return Math.max(x.data.length, y.data.length) / 4;
      let n = 0;
      for (let i = 0; i < x.data.length; i += 4) if (x.data[i] !== y.data[i] || x.data[i + 1] !== y.data[i + 1] || x.data[i + 2] !== y.data[i + 2]) n++;
      return n;
    },
    [a.toString("base64"), b.toString("base64")],
  );
  await tab.close();
  return count;
}

async function build(then) {
  run("npm", ["run", "build"]);
  const stop = await serve(at("node_modules/.bin", kind), kind === "next" ? ["start", "-p", String(PORT)] : ["preview", "--port", String(PORT), "--strictPort", "--host", "localhost"], app, base);
  try {
    return await then();
  } finally {
    stop();
  }
}

async function oldPage(name, look) {
  const tab = await open(`${base}/${name}`, LOOKS[look]);
  if (LOOKS[look].hover) {
    await tab.locator("main button").first().hover();
    await tab.waitForTimeout(400);
  }
  const png = await tab.screenshot({ ...PICTURE, fullPage: true });
  await tab.context().close();
  return png;
}
/** What the app looks like before Orrery: two loads that agree. A busy machine can catch a dialog with the corners it had
    while it opened, and one such picture would make every later one look changed. */
async function steady(name, look) {
  const seen = [];
  while (seen.length < 6) {
    const png = await oldPage(name, look);
    if (seen.some((other) => other.equals(png))) return png;
    seen.push(png);
  }
  throw new Error(`${name}, ${look}: six loads of the untouched page gave six pictures, so there is nothing to compare with`);
}
async function oldPages(when, picture = oldPage) {
  const shots = new Map();
  for (const [name, look] of PAGES) {
    const png = await picture(name, look);
    shots.set(`${name}, ${look}`, png);
    keepPicture(`${when} ${name} ${look}`, png);
  }
  return shots;
}
/** What a picture can't show: how the app's own elements move, and which of two animations with one name counts. */
async function oldMoves() {
  const tab = await open(`${base}/settings`, { motion: true });
  const moves = await tab.evaluate(() => {
    const all = {};
    for (const [i, el] of [...document.querySelectorAll("html, body, body *")].entries()) {
      const cs = getComputedStyle(el);
      for (const p of cs) if (/^(animation|transition|will-change|scroll-|overscroll|cursor|view-transition|color-scheme|accent-color|caret-color)/.test(p)) all[`${i} ${el.localName} ${p}`] = cs.getPropertyValue(p);
    }
    const rulesOf = (sheet) => {
      try {
        return sheet.cssRules;
      } catch {
        // A font service's, from elsewhere: the browser keeps its rules to itself.
        return [];
      }
    };
    const walk = (rules) => {
      for (const rule of rules) {
        if (rule instanceof CSSKeyframesRule) all[`@keyframes ${rule.name}`] = rule.cssText;
        else if (rule.styleSheet) walk(rulesOf(rule.styleSheet));
        else if (rule.cssRules) walk(rule.cssRules);
      }
    };
    for (const sheet of document.styleSheets) walk(rulesOf(sheet));
    return all;
  });
  await tab.context().close();
  return moves;
}
/** Everything the app had, against how it was. */
async function unchanged(order) {
  const now = await oldPages(order);
  let changed = 0;
  for (const [name, png] of before) {
    let n = await differs(png, now.get(name));
    // The same can happen to a picture after. That goes away when it is taken again; something Orrery changed does not.
    for (let again = 0; n && again < 4; again++) {
      const [page, look] = name.split(/, (.*)/);
      console.log(`${name}: ${n} pixels off, taken again`);
      n = await differs(png, await oldPage(page, look));
    }
    if (n) {
      changed++;
      wrong.push(`${order}: the page the app had (${name}) changed in ${n} pixels`);
    }
  }
  const moves = await oldMoves();
  const moved = Object.keys(beforeMoves).filter((key) => moves[key] !== beforeMoves[key]);
  for (const key of moved.slice(0, 20)) wrong.push(`${order}: ${key} is ${String(moves[key]).slice(0, 200)}, not ${beforeMoves[key].slice(0, 200)}`);
  console.log(`old pages: ${before.size - changed} of ${before.size} pictures are the same to the pixel; ${moved.length} of ${Object.keys(beforeMoves).length} motion styles and animations differ`);
}

/** Every property of every element a part draws, by example. Left out: sizes and places, which follow the words around them, and what a
    part takes from the page on purpose (how lines wrap in a paragraph of the app's, and a phone's own touches). */
const PLACES = /^(width|height|(min-|max-)?(inline|block)-size|top|right|bottom|left|inset.*|perspective-origin|transform-origin|grid-template-(columns|rows)|d|text-size-adjust|text-wrap-style|-webkit-(locale|tap-highlight-color))$/;
/** Parts that take the color and the type around them, so they have the app's here. */
const FOLLOWS = ".orr-icon, .orr-icon *, .orr-sparkline, .orr-sparkline *, .orr-stack, .orr-grid, .orr-split, .orr-split__main, .orr-split__side";
const styles = (tab) =>
  tab.evaluate(
    ([skip, follows]) => {
      const places = new RegExp(skip);
      const read = (el, pseudo) => {
        const cs = getComputedStyle(el, pseudo);
        const own = {};
        // The color and style of a line that isn't drawn say nothing.
        const undrawn = (p) => /^outline-(color|width)$/.test(p) ? cs.outlineStyle === "none" : /^border-.*-(color|style)$/.test(p) && cs.getPropertyValue(p.replace(/(color|style)$/, "width")) === "0px";
        // Nor does the type of a rule, which has no words.
        const wordless = (p) => el.localName === "hr" && /^(font|line-height|letter-spacing)/.test(p);
        for (const p of cs) if (!places.test(p) && !wordless(p) && !p.startsWith("--") && !undrawn(p)) own[p] = cs.getPropertyValue(p);
        return own;
      };
      const all = {};
      for (const box of document.querySelectorAll("[data-part]"))
        all[box.dataset.part] = [...box.querySelectorAll('[class^="orr-"], [class*=" orr-"], .orr-prose *, .orr-pageheader__breadcrumb *, .orr-message__body *, .orr-card__header *, .orr-card__body > p, [class^="orr-"] > :is(span, time, data, svg):not([class])')].filter((el) => !el.matches(follows)).flatMap((el) => {
          const name = `${el.localName}.${(el.getAttribute("class") ?? "").split(" ")[0]}`;
          return [
            [name, read(el)],
            ...["::before", "::after", "::placeholder"].filter((p) => p === "::placeholder" ? el.matches("input, textarea") : getComputedStyle(el, p).content !== "none").map((p) => [name + p, read(el, p)]),
          ];
        });
      return all;
    },
    [PLACES.source, FOLLOWS],
  );

/** Orrery's parts by themselves: a card, and each thing that opens, over it. */
const OPENS = {
  dialog: ["Rename", ".orr-dialog"],
  menu: ["Actions", ".orr-menu__popup"],
  select: ["Body", ".orr-select__popup"],
  popover: ["About", ".orr-popover"],
  tooltip: ["Hint", ".orr-tooltip"],
  toast: ["Archive", ".orr-toast"],
};
async function ours(url, look) {
  const shots = new Map();
  const tab = await open(url, look);
  // What shows through a part, or behind its round corners, is the page: a plain gray here, in both.
  const PLAIN = "html, body { background: #777 !important; }";
  const plain = await tab.addStyleTag({ content: PLAIN });
  for (const shot of ["card", "row"]) shots.set(shot, await tab.locator(`[data-shot="${shot}"]`).screenshot(PICTURE));
  await plain.evaluate((el) => el.remove());
  for (const [name, [label, popup]] of Object.entries(OPENS)) {
    const trigger = tab.locator('[data-shot="row"]').getByLabel(label, { exact: true }).or(tab.locator('[data-shot="row"]').getByRole("button", { name: label, exact: true })).first();
    if (name === "tooltip") await trigger.hover();
    else await trigger.click();
    const box = tab.locator(popup).first();
    await box.waitFor();
    await tab.waitForTimeout(400);
    if (name === "dialog") shots.page = await tab.screenshot(PICTURE);
    const alone = await tab.addStyleTag({
      content: `${PLAIN} body *, ::backdrop { visibility: hidden !important; } ${popup}, ${popup} * { visibility: visible !important; }`,
    });
    shots.set(name, await box.screenshot(PICTURE));
    await alone.evaluate((el) => el.remove());
    if (name === "tooltip") await tab.mouse.move(0, 0);
    else if (name !== "toast") await tab.keyboard.press("Escape");
    await box.waitFor({ state: name === "toast" ? "visible" : "hidden" });
  }
  await tab.context().close();
  return shots;
}

/** Orrery as this repo draws it: its own kit, its own token files, on a page with nothing else. */
async function reference() {
  const { build } = await import("vite");
  const root = path.join(home, "reference");
  fs.mkdirSync(root, { recursive: true });
  const own = (file) => JSON.stringify(path.join(REPO, file));
  const examples = fs.globSync("kit/*/*.example.tsx", { cwd: REPO }).sort();
  const page = (file, body) => {
    fs.writeFileSync(path.join(root, `${file}.html`), `<!doctype html><html lang="en"><body><div id="root"></div><script type="module" src="./${file}.tsx"></script></body></html>`);
    fs.writeFileSync(
      path.join(root, `${file}.tsx`),
      `import ${own("tokens/generated/css/orrery.css")};\nimport ${own("tokens/generated/css/orrery.system.css")};\nimport ${own("kit/kit.css")};\nimport "./page.css";\nimport { createRoot } from "react-dom/client";\n${body}\ncreateRoot(document.getElementById("root")!).render(<Screen />);\n`,
    );
  };
  fs.writeFileSync(path.join(root, "page.css"), "body { margin: 0; background-color: var(--page); color: var(--text); font-family: var(--font-sans); }");
  fs.writeFileSync(path.join(root, "Ours.tsx"), fs.readFileSync(path.join(FIXTURES, "Ours.tsx"), "utf8").replace('"ORRERY"', own("kit/index.ts")));
  page("alone", 'import Ours from "./Ours";\nconst Screen = () => <main style={{ display: "grid", gap: 24, width: 900, padding: 24, boxSizing: "border-box" }}><Ours /></main>;');
  page("parts", parts(examples.map((f) => own(f)), examples));
  await build({
    root,
    base: "./",
    configFile: false,
    logLevel: "error",
    publicDir: path.join(REPO, "example/public"),
    resolve: { alias: { react: path.join(REPO, "node_modules/react"), "react-dom": path.join(REPO, "node_modules/react-dom") } },
    build: { rollupOptions: { input: ["alone", "parts"].map((f) => path.join(root, `${f}.html`)) } },
  });
  return path.join(root, "dist");
}
/** Every golden example on one page. */
const parts = (from, files) =>
  `${from.map((f, i) => `import E${i} from ${f};`).join("\n")}\nconst Screen = () => <main style={{ width: 1000 }}>${files
    .map((f, i) => `<section data-part="${path.basename(f, ".example.tsx")}"><E${i} /></section>`)
    .join("")}</main>;`;

/** What the harshest apps do to plain tags, in no layer. */
const RESETS = `*, *::before, *::after { margin: 0; padding: 0; border: 0; box-sizing: border-box; font: inherit; color: inherit; letter-spacing: 0.1em; }
button, input, textarea, select { background: none; border-radius: 0; text-transform: uppercase; }
a { color: red; text-decoration: none; } ul, ol { list-style: none; } h1, h2, h3, p, li { line-height: 3; } svg, img { display: block; }`;

function sameStyles(mine, theirs, where) {
  const seen = new Map();
  for (const [part, elements] of Object.entries(theirs)) {
    const got = mine[part] ?? [];
    if (got.length !== elements.length) seen.set(`${part}: ${got.length} elements, not ${elements.length}`, 1);
    elements.forEach(([name, props], i) => {
      if (got[i]?.[0] !== name) return;
      for (const [p, value] of Object.entries(props))
        if (p in got[i][1] && got[i][1][p] !== value) {
          const line = `${part} ${name} ${p}: ${got[i][1][p]}, not ${value}`;
          seen.set(line, (seen.get(line) ?? 0) + 1);
        }
    });
  }
  for (const line of [...seen.keys()].slice(0, 400)) wrong.push(`${where}: ${line}`);
  return seen.size;
}

try {
  console.log("\nThe app as it was");
  await build(async () => {
    before = await oldPages("untouched", steady);
    beforeMoves = await oldMoves();
  });

  console.log("\nOrrery added");
  run(process.execPath, [ADD_KIT]);
  const { dependencies } = JSON.parse(fs.readFileSync(at("package.json"), "utf8"));
  if (!dependencies["@ui-sdk/react"]) run("npm", ["install", "--save-exact", "@ui-sdk/react@0.1.0-beta.7", "@ui-sdk/core@0.1.0-beta.7"]);
  screen("Ours");
  screen("Beside");
  route("beside", "Beside");
  const examples = fs.globSync("kit/*/*.example.tsx", { cwd: at(orrery) }).sort();
  if (examples.length) {
    write(`${screens}/Parts.tsx`, `"use client";\n${parts(examples.map((f) => `"../orrery/${f.replace(".tsx", "")}"`), examples)}\nexport default Screen;\n`);
    route("parts", "Parts");
    fs.cpSync(path.join(REPO, "example/public/media/orrery-iris-portrait.jpg"), at("public/media/orrery-iris-portrait.jpg"));
  } else wrong.push("the copy has no examples in it");

  const own = await reference();
  const file = (name) => `http://localhost:${PORT + 1}/${name}.html`;
  const stopOwn = await serve(process.execPath, [path.join(REPO, "node_modules/vite/bin/vite.js"), "preview", "--outDir", own, "--port", String(PORT + 1), "--strictPort", "--host", "localhost"], home, file("alone"));
  const asOwn = await ours(file("alone"));
  const asOwnDark = await ours(file("alone"), { system: "dark" });
  let tab = await open(file("parts"));
  const ownStyles = await styles(tab);
  await tab.context().close();
  stopOwn();

  // The same app with Orrery's stylesheet after its own, then before it: layers are ordered by what loads first.
  const own_css = kind === "next" ? /import ["']\.\/globals\.css["'];?/ : /import ["']\.\/index\.css["'];?/;
  const theirsLine = fs.readFileSync(at(entry), "utf8").match(own_css)[0].replace(/;$/, "");
  const oursLine = `import "${kind === "next" ? "../orrery" : "./orrery"}/orrery.css"`;
  let last = own_css;
  for (const [order, lines] of [
    ["Orrery last", [theirsLine, oursLine]],
    ["Orrery first", [oursLine, theirsLine]],
  ]) {
    console.log(`\n${order}: Orrery's stylesheet loads ${order === "Orrery last" ? "after" : "before"} the app's`);
    edit(entry, last, lines.join("\n"));
    last = new RegExp(lines.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\n"));
    await build(async () => {
      await unchanged(order);

      for (const [look, reference] of [
        [{}, asOwn],
        [{ dark: true }, asOwnDark],
        [{ system: "dark" }, asOwn],
      ]) {
        const as = look.dark ? "dark" : look.system ? "light app, dark system" : "light";
        let shots;
        try {
          shots = await ours(`${base}/beside`, look);
        } catch (error) {
          wrong.push(`${order}, ${as}: Orrery's parts can't be used: ${error.message.split("\n")[0]}`);
          continue;
        }
        keepPicture(`${order} beside ${as}`, shots.page);
        let same = 0;
        for (const [name, png] of reference) {
          const n = await differs(png, shots.get(name));
          if (n) {
            wrong.push(`${order}, ${as}: Orrery's ${name} is ${n} pixels off its own look`);
            keepPicture(`off ${order} ${as} ${name}`, shots.get(name));
            keepPicture(`own ${as} ${name}`, png);
          } else same++;
        }
        console.log(`beside, ${as}: ${same} of ${reference.size} of Orrery's parts and popups are the same to the pixel`);
      }

      const [alone, next] = [await open(`${base}/theirs`), await open(`${base}/beside`)];
      // On its old page, put where it stands on the new one: text is drawn a little differently at another height.
      const spot = await next.locator('[data-shot="shad"]').boundingBox();
      await alone.evaluate(({ x, y, width }) => (document.querySelector('[data-shot="shad"]').style.cssText = `position: absolute; left: ${x}px; top: ${y}px; width: ${width}px`), spot);
      const n = await differs(await alone.locator('[data-shot="shad"]').screenshot(PICTURE), await next.locator('[data-shot="shad"]').screenshot(PICTURE));
      if (n) wrong.push(`${order}: the app's card next to Orrery's is ${n} pixels off`);
      const wide = await next.locator("[data-wide]").evaluate((el) => [getComputedStyle(el).paddingInlineStart, getComputedStyle(el).borderTopLeftRadius].join(" "));
      if (wide !== "48px 0px") wrong.push(`${order}: px-12 and rounded-none on a Button gave ${wide}`);
      console.log(`the app's card beside them: ${n} pixels differ; px-12 rounded-none on a Button: ${wide}`);
      await alone.context().close();
      await next.context().close();

      if (!examples.length) return;
      for (const harsh of [false, true]) {
        tab = await open(`${base}/parts`);
        if (harsh)
          await tab.evaluate((text) => {
            const style = Object.assign(document.createElement("style"), { textContent: text });
            document.head.append(style);
          }, RESETS);
        const n = sameStyles(await styles(tab), ownStyles, `${order}${harsh ? ", harsh resets" : ""}`);
        console.log(`every part's example${harsh ? " under harsh resets" : ""}: ${n} computed styles differ`);
        await tab.context().close();
      }
    });
  }

  // Orrery's stylesheet is first now, which is the harder place. launch brings its font from elsewhere.
  console.log("\nAnother brand, with a web font");
  run(process.execPath, [ADD_KIT, "--brand", "launch"]);
  await build(async () => {
    await unchanged("launch");
    const tab = await open(`${base}/beside`);
    const font = await tab.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")).find((f) => getComputedStyle(document.querySelector(".orr-button")).fontFamily.replaceAll('"', "").startsWith(f)));
    if (!font) wrong.push("launch: the brand's web font did not load");
    console.log(`the brand's font: ${font}`);
    await tab.context().close();
  });
} catch (error) {
  wrong.push(error.stack);
} finally {
  await browser.close();
}
if (!args.includes("--keep")) remove();
else console.log(`kept in ${home}`);
if (wrong.length) {
  console.error(`\nAdding Orrery to an existing ${kind} app breaks something:\n- ${wrong.slice(0, 100).join("\n- ")}${wrong.length > 100 ? `\nand ${wrong.length - 100} more` : ""}`);
  process.exit(1);
}
console.log(`\n${kind}: Orrery fits an app that already exists`);
process.exit(0);
