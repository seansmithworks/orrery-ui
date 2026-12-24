#!/usr/bin/env node
// Copies the kit into an app, ready to import: node <orrery-ui>/scripts/add-kit.mjs [targetDir] [--brand <name>] [--force]
// Run it from the app's folder. It needs no install in this repo: the kit is source and the brand CSS is committed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const KIT = path.join(REPO, "kit");
const BRANDS = path.join(REPO, "tokens/generated/css");

// Tests, golden examples and the machine catalog are this repo's own.
const OWN = /(^|\/)catalog\/|\.test(-d)?\.tsx?$|\.example\.tsx$|\.catalog\.json$|(^|\/)catalog\.json$|\.md$/;

/** Brands with both files the kit reads: the roles and the system scales. */
export const brands = () =>
  fs
    .readdirSync(BRANDS)
    .filter((f) => f.endsWith(".system.css"))
    .map((f) => f.replace(".system.css", ""));

/** Every kit file an app needs, relative to kit/. */
export const kitFiles = () =>
  fs
    .readdirSync(KIT, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => path.relative(KIT, path.join(f.parentPath, f.name)).split(path.sep).join("/"))
    .filter((f) => !OWN.test(f));

/** The exact versions this kit is built and tested on. UI SDK is a beta in two packages, and npm pairs an older react
    package with the newest core, which breaks parts at render, so both are pinned. */
export const pinned = () => {
  const { packages } = JSON.parse(fs.readFileSync(path.join(REPO, "package-lock.json"), "utf8"));
  return ["@ui-sdk/react", "@ui-sdk/core"].map((name) => `${name}@${packages[`node_modules/${name}`].version}`);
};

const styles = (brand) => `/* Orrery, brand ${brand}. Import this one file, once. */
@layer orrery-page;
@import "./brand/${brand}.css";
@import "./brand/${brand}.system.css";
@import "./kit/kit.css";

/* The page under the kit. In a layer, so any rule of your own wins. */
@layer orrery-page {
  body {
    margin: 0;
    background-color: var(--page);
    color: var(--text);
    font-family: var(--font-sans);
  }
}
`;

export function addKit({ target, brand = "orrery", force = false }) {
  if (!brands().includes(brand)) throw new Error(`no brand "${brand}". Brands: ${brands().join(", ")}`);
  const out = new Map(kitFiles().map((f) => [`kit/${f}`, fs.readFileSync(path.join(KIT, f))]));
  for (const f of [`${brand}.css`, `${brand}.system.css`]) out.set(`brand/${f}`, fs.readFileSync(path.join(BRANDS, f)));
  out.set("orrery.css", styles(brand));
  out.set("index.ts", 'export * from "./kit";\n');
  const taken = [...out.keys()].filter((f) => fs.existsSync(path.join(target, f)));
  if (taken.length && !force)
    throw new Error(`${taken.length} of these files are already in ${target}, ${taken[0]} among them. Nothing was copied; pass --force to overwrite them`);
  for (const [f, text] of out) {
    fs.mkdirSync(path.dirname(path.join(target, f)), { recursive: true });
    fs.writeFileSync(path.join(target, f), text);
  }
  return out.size;
}

const USAGE = `Copies the Orrery kit into your React app. Run it from the app's folder:

  node <orrery-ui>/scripts/add-kit.mjs [targetDir] [--brand <name>] [--force]

  targetDir  ./src/orrery when the app has a src folder, else ./orrery
  --brand    ${brands().join(", ")} (default orrery)
`;

function main(args) {
  if (args.includes("--help") || args.includes("-h")) return console.log(USAGE);
  const rest = [];
  const options = { force: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--force") options.force = true;
    else if (args[i] === "--brand") options.brand = args[++i];
    else if (args[i].startsWith("-")) throw new Error(`unknown option ${args[i]}\n\n${USAGE}`);
    else rest.push(args[i]);
  }
  const target = rest[0] ?? (fs.existsSync("src") ? "src/orrery" : "orrery");
  const count = addKit({ ...options, target });
  console.log(`Copied ${count} files to ${target}.

1. Install what the parts run on, at exactly these versions:
     npm install --save-exact ${pinned().join(" ")}
2. Import ${target}/orrery.css once, where your app starts.
3. Take out your template's own stylesheet (Vite: src/index.css and src/App.css, Next: app/globals.css), or its reset
   takes the kit's padding away.

Then: import { Button } from the ${target} folder. The parts and their props: kit/README.md in the orrery-ui repo.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`add-kit: ${error.message}`);
    process.exit(1);
  }
}
