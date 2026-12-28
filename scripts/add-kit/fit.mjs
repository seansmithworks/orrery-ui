// What changes in a file on its way from this repo into someone's app, so that nothing leaks out and nothing leaks in.
//
// Out: the brand's variables sit on :root, where popups drawn at the end of the page can read them, but each one is
// renamed --orrery-<name>, so --accent or --font-sans stays the app's. Nothing styles a bare tag or paints the page.
// In: the kit lives inside Tailwind's own `components` layer and fences its elements off from the app's resets.
// This repo's own files keep their short names: only the copy is rewritten.
import fs from "node:fs";
import path from "node:path";
import { layersOf } from "./layers.mjs";

export const PREFIX = "--orrery-";

/** Every element the kit draws. A part's own class always comes first or after a space. */
const PART = '[class^="orr-"], [class*=" orr-"]';
/** The places a part styles plain tags, its own or ones you hand it: a paragraph in Prose, a heading in Card.Header. */
const WORDS = ":is(.orr-prose, .orr-voice-caption, .orr-voice-caption__problem, .orr-message__body, .orr-message__error, .orr-pageheader__breadcrumb, .orr-card__header, .orr-card__body, .orr-navlist)";
/** Parts that only place or follow what is around them: they keep the color and the type they sit in. */
const FOLLOWS = ":is(.orr-icon, .orr-icon *, .orr-sparkline, .orr-sparkline *, .orr-stack, .orr-grid, .orr-split, .orr-split__main, .orr-split__side)";
const OWNER = `:is(${PART}):not(${FOLLOWS})`;
const KIT = `:is(${PART}, :is(${PART}) > :is(span, time, data, svg):not([class]), :is(${PART}) > svg:not([class]) *, ${WORDS} code[class^="language-"], ${WORDS} > :not([class]), ${WORDS} > :not([class]) :not([class]))`;
/** Their width, height, fill and stroke can come from attributes, which \`all: revert\` would take away. */
const DRAWN = ":is(svg, svg *, img, video, canvas)";

/** The brand variables by name, without the dashes, from every brand: a brand may hold one the others don't. */
export function tokenNames(files) {
  // The state inks are written only for a person's own brand, and the kit reads them in every copy.
  const names = new Set(["color-scheme", "accent-state", "negative-state", "selected-state", "toggle-state"]);
  for (const css of files) for (const [, name] of css.matchAll(/^\s*--([a-z0-9-]+):/gm)) names.add(name);
  return names;
}

/** Renames the brand's variables wherever they are written: CSS, a style prop, a comment, `--space-${gap}`. */
export const prefix = (text, names) =>
  text.replace(/(?<![\w-])--([a-z][a-z0-9-]*)/g, (all, name) =>
    names.has(name) || (name.endsWith("-") && [...names].some((n) => n.startsWith(name))) ? PREFIX + name : all,
  );

const swap = (text, from, to, what) => {
  if (!text.includes(from)) throw new Error(`the kit changed: ${what} is not where scripts/add-kit/fit.mjs expects it`);
  return text.replaceAll(from, to);
};

/** A brand file. `dark` says who picks dark mode: "system", or "app", by a dark class or data-theme="dark". */
export function brandCss(css, dark) {
  // On :root, color-scheme would restyle the app's own scrollbars and inputs. As a variable, only the parts read it.
  css = css.replace(/(?<![\w-])color-scheme:/g, "--color-scheme:");
  if (dark === "system") return css;
  const app = '.dark, [data-theme="dark"]';
  const fitted = css
    .replace(/@media \(prefers-color-scheme: dark\) \{\n[\s\S]*?\n\}\n/, "")
    .replace("--color-scheme: light dark;", "--color-scheme: light;")
    .replace(/^:root\[data-theme="dark"\] \{/m, `${app} {`)
    // A variable that points at another is worked out where it is set, so a dark part of a page sets them all again.
    .replace(/^( *):root \{/gm, `$1:root, ${app} {`);
  // Only the first dark block is rewritten: a second would follow the system in an app that doesn't.
  if (fitted.includes("@media (prefers-color-scheme: dark)"))
    throw new Error("a brand file holds a second dark block for the system, which an app's own dark mode can't run");
  return fitted;
}

/** Matches everything, and weighs six tag names: over any rule about plain tags, under a single class. */
const OVER_TAGS = ":not(o r r e r y)";

/** What UI SDK gives the elements it draws (popups/popup.js, toast/toast-dom.js). install.test.ts reads them there too. */
export const UI_SDK_DEFAULTS = [
  ["[popover]", ["inset: auto", "width: auto", "height: auto", "max-width: none", "max-height: none", "margin: 0", "padding: 0", "border: 0", "overflow: visible", "color: inherit", "background: none"]],
  ['[data-slot="toast-region"]', ["position: fixed", "z-index: 2147483000", "display: flex", "flex-direction: column", "max-width: 100vw"]],
];

const BARE = [":where(h1, h2, h3, h4, h5, h6, .orr-dialog__title)", ":where(p, li)", ":where(table, time, data)"];

/** A kit CSS file: into the app's components layer, and off the app's plain tags. */
export function kitCss(file, css) {
  if (file === "kit.css")
    css = css.replace(/^[\s\S]*?@layer ui-sdk, orrery\.kit;\n/, "/* Every part's CSS, over the brand's variables. orrery.css loads it and says how it sits with yours. */\n");
  if (file === "text.css") for (const bare of BARE) css = swap(css, bare, `${bare}:where(${KIT})`, bare);
  return css.replaceAll("orrery.kit", "components.orrery.kit");
}

const LAYERS = ["properties", "theme", "base", "components", "utilities"];

/** The app's own layers as they are, and each of Tailwind's that it lacks where Tailwind has it. */
export const layerOrder = (theirs = []) => {
  const all = [...theirs];
  for (const [i, name] of [...LAYERS.entries()].reverse()) {
    if (all.includes(name)) continue;
    const next = LAYERS.slice(i + 1).find((l) => all.includes(l));
    all.splice(name === "properties" ? 0 : next ? all.indexOf(next) : all.length, 0, name);
  }
  return all.join(", ");
};

/** What is wrong for the kit in an order that is the app's to keep, if anything. */
export function misplaced(theirs = []) {
  const [base, components, utilities] = ["base", "components", "utilities"].map((l) => theirs.indexOf(l));
  if (utilities >= 0 && !(components >= 0 && components < utilities))
    return 'Your stylesheets have no "components" layer before "utilities". Orrery\'s parts sit in "components", so where your CSS loads first they win over your utilities. Name it there: @layer base, components, utilities;';
  if (components >= 0 && components < base)
    return 'Your stylesheets name the "components" layer before "base". Orrery\'s parts sit in "components", so your base styles win over them. Name them the other way round: @layer base, components, utilities;';
}

/** A file of its own, loaded first: a bundler that splits a stylesheet into chunks may put a file's own words after
    everything it imports. */
export const layersCss = (order) => `/* The order the layers go in, whichever file loads first. orrery.css says the rule. */
@layer ${order};
@layer components.orrery.reset, components.orrery.kit;
`;

/** A brand's web fonts. Only the very top of a stylesheet may ask for another one, so a bundler that joins the files drops
    this line anywhere lower, and the brand shows in a fallback font. */
export const FONTS = /^@import url\([^)]*\);\n/gm;

export const orreryCss = (brand, fonts = "", sheets = []) => `${fonts}/* Orrery, brand ${brand}. The one stylesheet: index.ts imports it, so you don't have to.

   How it shares a page with your CSS. The kit sits in Tailwind's components layer, so
     your resets and base styles  <  the kit  <  your utilities  <  your own classes
   whichever stylesheet loads first. A utility or one class of yours on a part wins; a rule about plain tags, such as
   * { padding: 0 } or button { border: 0 }, never reaches a part. Every variable here starts with ${PREFIX} (the brand's,
   yours to use) or --orr- (a part's own). Nothing here styles your page: page.css does, if you want it. */
@import "./layers.css";
@import "./fit.css";
@import "./brand/${brand}.css";
@import "./brand/${brand}.system.css";
@import "./kit/kit.css";
${sheets.map((f) => `@import "./${f}";\n`).join("")}`;

export const pageCss = `/* For an app that is all Orrery: orrery.css, and the page itself in the brand. Import it once, where the app starts.
   Leave it out of an app that has its own look. */
@import "./orrery.css";

@layer base.orrery {
  :root {
    color-scheme: var(--orrery-color-scheme);
  }
  body {
    margin: 0;
    background-color: var(--orrery-page);
    color: var(--orrery-text);
    font-family: var(--orrery-font-sans);
  }
  h1, h2, h3, h4, h5, h6 {
    text-wrap-style: balance;
  }
  p, li {
    text-wrap-style: pretty;
  }
  table, time, data {
    font-variant-numeric: tabular-nums;
  }
}
`;

export const fitCss = `/* Keeps the app's resets off the parts. orrery.css says the rule. */

@layer components.orrery.reset {
  /* A part starts from the browser's own defaults, not from the app's resets. */
  :where(${KIT}):where(:not(${DRAWN})) {
    all: revert;
  }
  :where(${KIT}):where(${DRAWN}) {
    display: revert;
    max-width: revert;
    margin: revert;
    padding: revert;
    border: revert;
    vertical-align: revert;
    box-sizing: revert;
    outline: revert;
  }
  :where(${KIT}) {
    &::before,
    &::after,
    &::placeholder,
    &::backdrop {
      all: revert;
    }
  }

  /* What a part takes from the page around it in an all-Orrery app, set on the outermost part. The browser sets its own
     on a control, as it does there. */
  :where(${OWNER}):where(:not(${OWNER} *)) {
    color-scheme: var(--orrery-color-scheme);
    tab-size: 8;
    -webkit-font-smoothing: auto;
    -moz-osx-font-smoothing: auto;
  }
  :where(${OWNER}):where(:not(${OWNER} *, button, input, select, textarea, hr)) {
    color: var(--orrery-text);
    font: medium var(--orrery-font-sans);
    letter-spacing: normal;
    text-align: start;
    text-transform: none;
  }

  /* UI SDK's own defaults for the elements it draws, under the kit. The rule below takes them out of the layer UI SDK
     puts them in, which comes last in an app that has its layers in order: over the kit, and over your utilities. */
  ${UI_SDK_DEFAULTS.map(([selector, rules]) => `:where(${PART}):where(${selector}) {\n    ${rules.join(";\n    ")};\n  }`).join("\n  ")}
}
@layer ui-sdk {
  ${PART.replaceAll(", ", ",\n  ")} {
    all: revert-layer;
  }
}

/* Your rules about plain tags that sit in no layer would beat every layer. This beats them and sends a part back to its
   layers. It weighs less than one class, so a class of yours still wins. */
:where(${KIT})${OVER_TAGS} {
  &,
  &::before,
  &::after,
  &::placeholder {
    all: revert-layer;
  }
}
`;

/** The parts by what they are for, from the catalog: one line each, with where to look next. */
export function partsMd(catalog, folderOf) {
  const line = (s) => (typeof s === "string" ? s : `${s.text} Use ${s.instead}.`);
  return `# Orrery's parts\n\nEach part's folder holds \`<part>.catalog.json\` (every prop, its values, and what you owe for accessibility) and \`<Part>.example.tsx\` (a small real task to copy from).\n\n${Object.entries(
    catalog.components,
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([name, c]) =>
        `## ${name}\n\`kit/${folderOf(name)}/\` ${c.description}\n${(c.useWhen ?? []).map((u) => `- Use: ${line(u)}\n`).join("")}${(c.avoidWhen ?? []).map((u) => `- Not: ${line(u)}\n`).join("")}`,
    )
    .join("\n")}`;
}

/** tsconfig's `paths` that end in /*, from these files: each alias without its ending, and the folder it means. */
function aliases(app, configs) {
  return configs.flatMap((config) => {
    const file = path.join(app, config);
    if (!fs.existsSync(file)) return [];
    // Without its comments and trailing commas; a string that looks like either stays.
    const json = fs.readFileSync(file, "utf8").replace(/("(?:\\.|[^"\\])*")|\/\/.*|\/\*[\s\S]*?\*\/|,(?=\s*[}\]])/g, "$1");
    let options;
    try {
      options = JSON.parse(json).compilerOptions;
    } catch {
      return [];
    }
    return Object.entries(options?.paths ?? {}).flatMap(([alias, [to]]) =>
      alias.endsWith("/*") && to?.endsWith("/*") ? [[alias.slice(0, -2), path.resolve(app, options.baseUrl ?? ".", to.slice(0, -2))]] : [],
    );
  });
}

/** How a page in `from`, a folder of the app, names a file of the copy. Next reads tsconfig's paths by itself, so their
    alias is used there; any other bundler may not, and a relative path works everywhere. */
function importer(app, dir, from, next) {
  for (const [alias, to] of next ? aliases(app, ["tsconfig.json", "jsconfig.json"]) : []) {
    const way = path.relative(to, path.resolve(app, dir)).split(path.sep).join("/");
    if (!way.startsWith("..")) return (file) => [alias, way, file].filter(Boolean).join("/");
  }
  const way = path.relative(path.resolve(app, from), path.resolve(app, dir)).split(path.sep).join("/");
  return (file) => `${way.startsWith("..") ? "" : "./"}${way ? `${way}/` : ""}${file}`;
}

/** Does a file the whole app loads bring in the copy's stylesheet already? An entry file of `router`'s, or a global
    stylesheet. Only an import for its effect counts, and only one whose path leads to the copy: a named import may be
    of types alone, and another folder may have the same name. When unsure, no: the line twice does no harm. */
function loadedEverywhere(app, dir, router) {
  const entries = { app: ["app/layout"], pages: ["pages/_app"], none: ["main", "index", "app/root", "routes/__root"] }[router];
  const styles = ["index", "app", "globals", "style", "styles", "app/globals", "styles/globals"];
  const files = ["", "src/"].flatMap((src) => [
    ...entries.flatMap((f) => ["tsx", "ts", "jsx", "js"].map((end) => `${src}${f}.${end}`)),
    ...styles.map((f) => `${src}${f}.css`),
  ]);
  const copy = path.resolve(app, dir);
  const sheets = ["orrery.css", "page.css"].map((f) => path.join(copy, f));
  const index = path.join(copy, "index.ts");
  // The folder's own index.ts loads it too, unless that line was taken out.
  if (fs.existsSync(index) && /^import "\.\/orrery\.css";/m.test(fs.readFileSync(index, "utf8"))) sheets.push(copy, path.join(copy, "index"), index);
  const known = aliases(app, ["tsconfig.json", "tsconfig.app.json", "jsconfig.json"]);
  return files.some((f) => {
    const file = path.join(app, f);
    if (!fs.existsSync(file)) return false;
    const css = f.endsWith(".css");
    const text = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const imports = css ? /(?:^|[;}])\s*@import\s+(?:url\(\s*)?["']?([^"'()\s;]+)/gm : /(?:^|;)\s*import\s*["']([^"'\n]+)["']/gm;
    return [...text.matchAll(imports)].some(([, spec]) => {
      const alias = known.find(([name]) => spec.startsWith(`${name}/`));
      // In CSS a bare path is beside the file; in code it is a package's.
      const at = alias ? path.join(alias[1], spec.slice(alias[0].length)) : css || spec.startsWith(".") ? path.resolve(path.dirname(file), spec) : null;
      return sheets.includes(at);
    });
  });
}

/** What `--job` prints once the job is in: the one page the person owns, with this app's import paths. */
export function jobPage(app, dir, job) {
  if (job !== "chat") return;
  const has = (f) => fs.existsSync(path.join(app, f));
  const manifest = has("package.json") ? JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")) : {};
  const next = Boolean(manifest.dependencies?.next ?? manifest.devDependencies?.next);
  const routes = next && ["src/app", "app", "src/pages", "pages"].find(has);
  const router = routes ? (routes.endsWith("app") ? "app" : "pages") : "none";
  const file = routes ? `${routes}/${router === "app" ? "chat/page.tsx" : "chat.tsx"}` : `${has("src") ? "src/" : ""}ChatPage.tsx`;
  const from = importer(app, dir, path.posix.dirname(file), next);
  const styled = loadedEverywhere(app, dir, router);
  const sheet = `import "${from("orrery.css")}";`;
  const after = [];
  // Next's pages folder takes a global stylesheet in _app and nowhere else.
  if (!styled && router === "pages") {
    const found = ["tsx", "ts", "jsx", "js"].map((end) => `${routes}/_app.${end}`).find(has);
    after.push(`Next's pages folder takes a stylesheet only in _app, so add this line to ${found ?? `${routes}/_app.tsx`}:
  ${sheet}${found ? "" : "\nThere is no _app yet: make one that renders <Component {...pageProps} />."}
If you import parts from ${dir} too, take the first line out of ${dir}/index.ts, for the same reason.`);
  }
  if (!styled && router !== "pages") after.push("If your app already loads orrery.css or page.css everywhere, leave that line out.");
  return `For the chat, paste this into a new file, such as ${file}${routes ? "" : ", and show <ChatPage /> where your app starts"}. Then write its title and suggestions for your app:

${next && router !== "pages" ? '"use client";\n' : ""}${styled || router === "pages" ? "" : `${sheet}\n`}import { Chat } from "${from("jobs/chat/Chat")}";
import { standIn } from "${from("jobs/chat/standIn")}";
import { useReply } from "${from("jobs/chat/useReply")}";

export default function ChatPage() {
  const source = useReply(standIn);
  return (
    <div style={{ height: "100dvh" }}>
      <Chat
        source={source}
        title="Ask us anything"
        suggestions={["What can you do?", "How do I get started?", "Show me an example"]}
        note="Sample reply. No model is connected yet."
      />
    </div>
  );
}

${after.map((line) => `${line}\n`).join("")}The chat fills its box: under a header, give the box the height that is left.
For a real model, replace standIn with textStream("/api/chat") from ${from("jobs/chat/textStream")}, or use useAiSdk
from ${from("jobs/chat/useAiSdk")} with the AI SDK, on the lines chat.md gives. Then take the note out.
${dir}/jobs/chat/chat.md has both routes, where the chat fits and what it can't do yet. Read it, not the part folders.`;
}

/** The app's own files that say something about its look. A copy of Orrery, this one or another, is not the app's. */
const walk = (dir, skip, found = []) => {
  if (fs.existsSync(path.join(dir, "orrery.json"))) return found;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, f.name);
    if (f.name.startsWith(".") || ["node_modules", "dist", "build", "out", "coverage"].includes(f.name) || at === skip) continue;
    if (f.isDirectory()) walk(at, skip, found);
    else if (f.isFile() && /\.(css|scss|[cm]?[jt]sx?|html|vue|svelte|astro)$/.test(f.name)) found.push(at);
  }
  return found;
};

/** What the app already does that the copy has to go along with: who picks dark mode, and its layers (layers.mjs). */
export function readApp(app, target) {
  const files = walk(app, target);
  const read = (f) => fs.readFileSync(f, "utf8");
  const all = files
    .filter((f) => /\.s?css$/.test(f))
    .map((f) => read(f).replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  let dark = "app";
  if (/\.dark\b|data-theme/.test(all)) dark = "app";
  else if (!all.trim() || /prefers-color-scheme|light-dark\(|color-scheme:\s*(light dark|dark light)/.test(all)) dark = "system";
  else if (files.some((f) => /sx$|html$|vue$|svelte$|astro$/.test(f) && /[\s"'\`]dark:[\w[-]/.test(read(f)))) dark = "system";
  return { dark, ...layersOf(app, files, target) };
}
