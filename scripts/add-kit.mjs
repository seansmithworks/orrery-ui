#!/usr/bin/env node
// Adds Orrery to a React app, or updates the copy that is there. Run it from the app's folder:
//   node <orrery-ui>/scripts/add-kit.mjs [folder] [--brand <name or folder>] [--dark system|app] [--agents] [--status] [--force] [--no-install]
// It needs no install in this repo: the kit is source, the brand CSS is committed, and your own brand is built by plain Node. What it changes on the way: add-kit/fit.mjs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBrand } from "../tokens/lib/brand-folder.mjs";
import { FONTS, brandCss, fitCss, kitCss, layerOrder, layersCss, orreryCss, pageCss, partsMd, prefix, readApp, tokenNames } from "./add-kit/fit.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const KIT = path.join(REPO, "kit");
const BRANDS = path.join(REPO, "tokens/generated/css");
const WORDS = path.join(REPO, "scripts/add-kit");
const RECORD = "orrery.json";
const SKILL = ".claude/skills/orrery/SKILL.md";

// Tests and the machine catalog are this repo's own. Each part's catalog entry and golden example go along.
const OWN = /(^|\/)catalog\/|\.test(-d)?\.tsx?$|(^|\/)catalog\.json$|\.md$/;

const read = (f) => fs.readFileSync(f, "utf8");
const hash = (data) => createHash("sha256").update(data).digest("hex");
const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();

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
    .filter((f) => f.isFile() && !f.name.startsWith("."))
    .map((f) => path.relative(KIT, path.join(f.parentPath, f.name)).split(path.sep).join("/"))
    .filter((f) => !OWN.test(f));

/** The exact versions this kit is built and tested on. UI SDK is a beta in two packages, and npm pairs an older react
    package with the newest core, which breaks parts at render, so both are pinned. */
export const pinned = () => {
  const { packages } = JSON.parse(read(path.join(REPO, "package-lock.json")));
  return ["@ui-sdk/react", "@ui-sdk/core"].map((name) => `${name}@${packages[`node_modules/${name}`].version}`);
};

/** A brand of this repo, by name: its committed CSS. */
const shipped = (name) => {
  const css = read(path.join(BRANDS, `${name}.css`));
  // Dark in both modes? Then its parts are dark in a light app too.
  return { name, css, systemCss: read(path.join(BRANDS, `${name}.system.css`)), fonts: [], darkOnly: !css.includes("prefers-color-scheme") };
};

/**
 * The brand asked for: a name from this repo, or else a folder in the app holding the source of the person's own
 * (tokens/lib/brand-folder.mjs builds it). `source` is that folder as the app names it, and goes in the record.
 */
function brandOf(asked, app) {
  if (brands().includes(asked)) return shipped(asked);
  if (!asked.trim()) throw new Error("the brand's name is empty");
  const folder = path.resolve(app, asked);
  if (!/[\\/]|^\./.test(asked) && !fs.existsSync(folder)) throw new Error(`no brand "${asked}". Brands: ${brands().join(", ")}. Or name a folder holding your own, such as ./brand`);
  const source = path.relative(app, folder).split(path.sep).join("/") || ".";
  const built = buildBrand(folder, source);
  // What the file says about itself, so nobody edits the copy when the source is theirs.
  const css = built.css.replace(/^\/\*[^\n]*\*\/\n/, `/* Orrery tokens, brand ${built.name}, built from ${source}/. Edit it there and run add-kit again. */\n`);
  return { ...built, css, source };
}

/** Every file of the copy, by its path in the folder. `dir` is how the app's own files name that folder. */
function copyOf({ brand: built, dark, layers, dir }) {
  const brand = built.name;
  const names = tokenNames([built, ...brands().map(shipped)].flatMap((b) => [b.css, b.systemCss]));
  const say = (file) => read(path.join(WORDS, file)).replaceAll("{{dir}}", dir).replaceAll("{{brand}}", brand);
  // Where the look is changed. Put in after the names are prefixed: its command's flags, such as --page, are not variables.
  const edit = built.source
    ? `It is your own, and its source is \`${built.source}/\` in your app: edit a value there and run \`node <orrery-ui>/scripts/add-kit.mjs ${dir}\` again, which rebuilds it. Don't edit \`brand/\`.`
    : `It is one of Orrery's. To change to another, run \`node <orrery-ui>/scripts/add-kit.mjs ${dir} --brand <name>\`. To make it your own, see below; editing \`brand/${brand}.css\` also works, for this copy only.`;
  const catalog = JSON.parse(read(path.join(KIT, "catalog.json")));
  const folders = new Map(
    kitFiles()
      .filter((f) => f.endsWith(".catalog.json"))
      .flatMap((f) => Object.keys(JSON.parse(read(path.join(KIT, f))).components).map((name) => [name, path.dirname(f)])),
  );
  const out = new Map();
  for (const f of kitFiles()) {
    const text = read(path.join(KIT, f));
    out.set(`kit/${f}`, prefix(f.endsWith(".css") ? kitCss(f, text) : text, names));
  }
  for (const [f, css] of [[`${brand}.css`, built.css], [`${brand}.system.css`, built.systemCss]]) out.set(`brand/${f}`, prefix(brandCss(css.replace(FONTS, ""), dark), names));
  for (const font of built.fonts) out.set(`brand/fonts/${font.name}`, fs.readFileSync(font.from));
  out.set("fit.css", fitCss);
  out.set("layers.css", layersCss(layerOrder(layers)));
  out.set("orrery.css", orreryCss(brand, (built.css.match(FONTS) ?? []).join("")));
  out.set("page.css", pageCss);
  out.set("index.ts", 'import "./orrery.css";\nexport * from "./kit";\n');
  out.set("AGENTS.md", prefix(say("guide.md"), names).replace("{{edit}}", () => edit));
  out.set("PARTS.md", prefix(partsMd(catalog, (name) => folders.get(name)), names));
  out.set(SKILL, say("skill.md"));
  return { files: out, section: say("section.md").trimEnd() };
}

/** Is anything on the way from `root` to `file` a link? Writing there would write somewhere else. */
function linkOn(root, file) {
  let at = root;
  for (const step of ["", ...path.relative(root, file).split(path.sep)]) {
    at = path.join(at, step);
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return at;
  }
  return null;
}
const refuseLinks = (root, file) => {
  const link = linkOn(root, file);
  if (link) throw new Error(`${link} is a link to somewhere else. Nothing was copied; put a real folder or file there`);
};

/** Writes files so that all of it can be taken back. */
function journal() {
  const undo = [];
  return {
    write(file, text) {
      const made = fs.mkdirSync(path.dirname(file), { recursive: true });
      if (made) undo.push(() => fs.rmSync(made, { recursive: true, force: true }));
      const was = fs.existsSync(file) ? fs.readFileSync(file) : null;
      undo.push(() => (was === null ? fs.rmSync(file, { force: true }) : fs.writeFileSync(file, was)));
      fs.writeFileSync(file, text);
    },
    remove(file) {
      const was = fs.readFileSync(file);
      undo.push(() => fs.writeFileSync(file, was));
      fs.rmSync(file);
    },
    undo: () => undo.splice(0).reverse().forEach((step) => step()),
  };
}

/**
 * Copies the kit into `target`, or brings a copy up to date. A file the person changed or took out stays as they left
 * it, unless `force`. `then` runs last: if it throws, or anything else does, every file is put back.
 */
export function addKit({ app = process.cwd(), target, brand, dark, force = false, status = false, agents = false, then }) {
  if (!target?.trim()) throw new Error("the folder's name is empty. Name one, such as src/orrery");
  app = fs.realpathSync(app);
  const given = path.resolve(app, target);
  refuseLinks(given, given);
  const real = fs.existsSync(given) ? fs.realpathSync(given) : given;
  if (!path.relative(real, app).startsWith("..") || isFile(path.join(given, "package.json")))
    throw new Error(`${given} is an app's own folder. Name a new one inside it, such as src/orrery`);

  const recordFile = path.join(given, RECORD);
  refuseLinks(given, recordFile);
  const record = isFile(recordFile) ? JSON.parse(read(recordFile)) : null;
  if (status && !record) throw new Error(`${given} has no ${RECORD}, so there is nothing to compare it with`);
  const found = readApp(app, given);
  // A recorded folder stays a folder, even one called what a brand of this repo is.
  const asked = brand ?? (record?.source ? `./${record.source}` : record?.brand) ?? "orrery";
  dark ??= record?.dark ?? found.dark;
  const built = brandOf(asked, app);
  if (!["system", "app"].includes(dark)) throw new Error(`--dark is "system" or "app", not "${dark}"`);

  const dir = path.relative(app, given).split(path.sep).join("/");
  const { files, section } = copyOf({ brand: built, dark, layers: found.layers, dir });
  const was = record?.files ?? {};
  const report = { target: dir, brand: built.name, darkOnly: built.darkOnly, dark, update: Boolean(record), changed: [], missing: [], overwrote: [], left: [], notes: [], section };

  // The skill is the one file outside the folder, so it is never a reason to stop: a file that is there is the app's.
  const place = (f) => (f === SKILL ? path.join(app, f) : path.join(given, f));
  if (linkOn(app, place(SKILL))) {
    files.delete(SKILL);
    report.notes.push(`${SKILL} was left out: a folder on the way is a link.`);
  }
  const plan = [];
  for (const [f, text] of files) {
    if (f !== SKILL) refuseLinks(given, place(f));
    const now = isFile(place(f)) ? hash(fs.readFileSync(place(f))) : null;
    if (now === hash(text)) continue;
    if (now !== null && !was[f]) {
      if (f === SKILL) {
        report.notes.push(`${SKILL} was there already, so it stays as it is.`);
        continue;
      }
      report.overwrote.push(f);
    } else if (now === null ? was[f] : now !== was[f]) {
      (now === null ? report.missing : report.changed).push(f);
      if (!force) continue;
      if (now !== null) report.overwrote.push(f);
    }
    plan.push([f, text]);
  }
  if (!force && report.overwrote.length)
    throw new Error(`${report.overwrote.length} of these files are already in ${given}, ${report.overwrote[0]} among them. Nothing was copied; pass --force to overwrite them`);
  const gone = Object.keys(was).filter((f) => !files.has(f) && !f.includes("..") && isFile(place(f)));
  const drop = gone.filter((f) => !linkOn(given, place(f)) && hash(fs.readFileSync(place(f))) === was[f]);
  report.left = gone.filter((f) => !drop.includes(f));
  if (status) return report;

  const disk = journal();
  try {
    for (const [f, text] of plan) disk.write(place(f), text);
    for (const f of drop) disk.remove(place(f));
    const all = [...files].map(([f, text]) => [f, hash(text)]);
    disk.write(recordFile, `${JSON.stringify({ brand: built.name, source: built.source, dark, from: commit(), files: Object.fromEntries(all) }, null, 2)}\n`);
    if (agents) report.agents = writeSection(app, section, disk);
    then?.();
  } catch (error) {
    disk.undo();
    throw error;
  }
  report.written = plan.length;
  return report;
}

const commit = () => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};

const START = "<!-- orrery -->";
const END = "<!-- /orrery -->";

/** Adds the section to the app's own agent file, or renews it there. Every other word in the file stays. */
function writeSection(app, section, disk) {
  const name = ["AGENTS.md", "CLAUDE.md"].find((f) => fs.existsSync(path.join(app, f))) ?? "AGENTS.md";
  const file = path.join(app, name);
  if (fs.existsSync(file) && path.relative(app, fs.realpathSync(file)).startsWith("..")) throw new Error(`${file} is a link out of the app`);
  const text = fs.existsSync(file) ? read(file) : "";
  const block = `${START}\n${section}\n${END}`;
  const [from, to] = [text.indexOf(START), text.indexOf(END)];
  const next = from >= 0 && to > from ? text.slice(0, from) + block + text.slice(to + END.length) : `${text}${text ? (text.endsWith("\n") ? "\n" : "\n\n") : ""}${block}\n`;
  if (next !== text) disk.write(file, next);
  return name;
}

/** The app's own installer, by its lockfile, here or in a folder above. */
function installer(app) {
  const locks = { "pnpm-lock.yaml": ["pnpm", "add", "--save-exact"], "yarn.lock": ["yarn", "add", "--exact"], "bun.lock": ["bun", "add", "--exact"], "bun.lockb": ["bun", "add", "--exact"], "package-lock.json": ["npm", "install", "--save-exact"] };
  for (let at = app; ; at = path.dirname(at)) {
    for (const [lock, command] of Object.entries(locks)) if (fs.existsSync(path.join(at, lock))) return command;
    if (at === path.dirname(at) || fs.existsSync(path.join(at, ".git"))) return ["npm", "install", "--save-exact"];
  }
}

const USAGE = `Adds Orrery to your React app, or updates the copy that is there. Run it from the app's folder:

  node <orrery-ui>/scripts/add-kit.mjs [folder] [options]

  folder           src/orrery when the app has a src folder, else orrery
  --brand <name>   ${brands().join(", ")} (default orrery),
                   or a folder in your app holding your own, such as ./brand (make one with tokens/new-brand.mjs --mine)
  --dark <who>     who picks dark mode: system, or app (class="dark" or data-theme="dark"). Read from your CSS when left out
  --agents         also adds a short section to your AGENTS.md or CLAUDE.md
  --status         says which files of the copy you changed, and writes nothing
  --force          overwrites files you changed, and says which
  --no-install     leaves the two packages for you to install
`;

const list = (files) => files.map((f) => `     ${f}`).join("\n");

function main(args) {
  const options = { force: false };
  let install = true;
  let target;
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].startsWith("--") ? args[i].split(/=(.*)/s) : [args[i]];
    if (flag === "--help" || flag === "-h") return console.log(USAGE);
    else if (["--force", "--status", "--agents"].includes(flag)) options[flag.slice(2)] = true;
    else if (flag === "--no-install") install = false;
    else if (flag === "--brand" || flag === "--dark") {
      const value = inline ?? args[++i];
      if (!value || value.startsWith("-")) throw new Error(`${flag} needs a value: ${flag === "--brand" ? brands().join(", ") : "system or app"}`);
      options[flag.slice(2)] = value;
    } else if (flag.startsWith("-")) throw new Error(`unknown option ${flag}\n\n${USAGE}`);
    else if (target !== undefined) throw new Error(`one folder only, not "${target}" and "${args[i]}"`);
    else target = args[i];
  }
  const app = process.cwd();
  target ??= fs.existsSync(path.join(app, "src")) ? "src/orrery" : "orrery";

  let packages = null;
  // Another version of UI SDK that the app itself uses is the app's: changing it could change its pages.
  let theirs = [];
  const packageFile = path.join(app, "package.json");
  if (isFile(packageFile)) {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(read(packageFile));
    const all = { ...devDependencies, ...dependencies };
    const split = (p) => [p.slice(0, p.lastIndexOf("@")), p.slice(p.lastIndexOf("@") + 1)];
    packages = pinned().filter((p) => all[split(p)[0]] !== split(p)[1]);
    if (!isFile(path.join(app, target, RECORD))) theirs = packages.map((p) => split(p)[0]).filter((name) => all[name]).map((name) => `${name}@${all[name]}`);
    if (theirs.length) install = false;
  }
  const command = [...installer(app), ...(packages ?? [])];
  const report = addKit({
    ...options,
    app,
    target,
    then() {
      if (!install || !packages?.length) return;
      console.log(`$ ${command.join(" ")}`);
      try {
        execFileSync(command[0], command.slice(1), { cwd: app, stdio: "inherit", shell: process.platform === "win32" });
      } catch {
        throw new Error("the install failed, so the copy was taken back out. Fix what it says above and run this again, or pass --no-install");
      }
    },
  });

  const { changed, missing, overwrote, left, notes } = report;
  if (options.status) {
    console.log(changed.length || missing.length || left.length ? `In ${report.target}:` : `${report.target} is as Orrery made it.`);
    if (changed.length) console.log(`   ${changed.length} you changed:\n${list(changed)}`);
    if (missing.length) console.log(`   ${missing.length} you took out:\n${list(missing)}`);
    if (left.length) console.log(`   ${left.length} Orrery no longer has:\n${list(left)}`);
    return;
  }
  console.log(`${report.update ? `Updated ${report.target}: ${report.written} files written` : `Copied ${report.written} files to ${report.target}`}, brand ${report.brand}.`);
  if (overwrote.length) console.log(`Overwrote ${overwrote.length} files that weren't as Orrery made them:\n${list(overwrote)}`);
  if (!options.force && changed.length) console.log(`Left alone, because you changed them (--force overwrites them):\n${list(changed)}`);
  if (!options.force && missing.length) console.log(`Left out, because you took them out (--force puts them back):\n${list(missing)}`);
  if (left.length) console.log(`Orrery no longer has these, but you changed them, so they stay:\n${list(left)}`);
  for (const note of notes) console.log(note);
  console.log(`Dark mode follows ${report.dark === "system" ? "the system" : 'your app: class="dark" or data-theme="dark"'} (--dark changes it).`);
  if (report.darkOnly) console.log(`${report.brand} is a dark brand: its parts are dark in light mode too.`);
  if (report.update) return;
  if (theirs.length) console.log(`\nYour app has ${theirs.join(" and ")} already, so nothing was installed. Orrery is tested on the versions below, and its parts may break on others.`);
  if (packages?.length && !install) console.log(`\nInstall what the parts run on, at exactly these versions:\n  ${command.join(" ")}`);
  if (fs.readdirSync(process.cwd()).some((f) => /^(eslint\.config|\.eslintrc)/.test(f)))
    console.log(`Your app runs ESLint: add "${report.target}" to its ignores, as for any code you copy in. Its rules aren't the ones the kit is written to.`);
  console.log(`\nNothing else in your app changed. Use a part: import { Button } from the ${report.target} folder. The guide: ${report.target}/AGENTS.md`);
  console.log(
    report.agents
      ? `Added a section to ${report.agents}, for your coding agent.`
      : `Claude Code finds it by itself (${SKILL}). For other agents, run this again with --agents, or paste into AGENTS.md:\n\n${report.section}`,
  );
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`add-kit: ${error.message}`);
    process.exit(1);
  }
}
