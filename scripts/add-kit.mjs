#!/usr/bin/env node
// Adds Orrery to a React app, or updates the copy that is there. Run it from the app's folder:
//   node <orrery-ui>/scripts/add-kit.mjs [folder] [--brand <name or folder>] [--dark system|app] [--layers <names>] [--agents] [--status] [--job <name>] [--force] [--no-install]
// It needs no install in this repo: the kit is source, the brand CSS is committed, and your own brand is built by plain Node. What it changes on the way: add-kit/fit.mjs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBrand } from "../tokens/lib/brand-folder.mjs";
import { FONTS, brandCss, fitCss, jobPage, kitCss, layerOrder, layersCss, misplaced, orreryCss, pageCss, partsMd, prefix, readApp, tokenNames } from "./add-kit/fit.mjs";
import { landing, placeIn, within } from "./add-kit/place.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const KIT = path.join(REPO, "kit");
const BRANDS = path.join(REPO, "tokens/generated/css");
const WORDS = path.join(REPO, "scripts/add-kit");
const JOBS = path.join(REPO, "jobs");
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

const filesIn = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith("."))
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join("/"));

/** Every kit file an app needs, relative to kit/. */
export const kitFiles = () => filesIn(KIT).filter((f) => !OWN.test(f));

/** The whole screens `--job` can add, each a folder of jobs/. */
export const jobNames = () =>
  fs.existsSync(JOBS)
    ? fs
        .readdirSync(JOBS, { withFileTypes: true })
        .filter((f) => f.isDirectory())
        .map((f) => f.name)
        .sort()
    : [];
/** A job's tests, specs and fixtures stay here too. */
const jobFiles = (job) => filesIn(path.join(JOBS, job)).filter((f) => !OWN.test(f) && !/\.(spec|fixture)\.|(^|\/)fixtures?[/.]/.test(f));
/** The packages a job's files import, beyond what the parts need. An app that uses useAiSdk has `ai` already, and no file imports it. */
const JOB_PACKAGES = { chat: ["markdown-to-jsx", "remend"] };
// Own names only: a job may be asked for by any word, "constructor" too.
const packagesOf = (job) => (Object.hasOwn(JOB_PACKAGES, job) ? JOB_PACKAGES[job] : []);

/** Can the app's own version of a job's package do the job? The tested major, and at least the tested version. A range
    counts by its lowest version, and one that doesn't say it, such as "latest", doesn't count. */
function canDo(has, tested) {
  const [, ...found] = /^[\^~=]?v?(\d+)\.(\d+)\.(\d+)$/.exec(has) ?? [];
  if (!found.length) return false;
  const [major, minor, patch] = found.map(Number);
  const needs = tested.split(".").map(Number);
  return major === needs[0] && (minor > needs[1] || (minor === needs[1] && patch >= needs[2]));
}

/** The job stylesheets a stylesheet imports, outside its comments: each import as written, and the file it names. */
const jobImports = (css) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@import\s+(?:url\(\s*)?["']?(?:\.\/)?(jobs\/[^"')\s;]+)[^;]*;/g)].map(([line, file]) => ({ line, file }));

/** Recorded jobs whose whole folder the person deleted. */
const deletedJobs = (folder, record) =>
  (record?.jobs ?? []).filter((job) => !fs.existsSync(path.join(folder, "jobs", job)) && Object.keys(record.files).some((f) => f.startsWith(`jobs/${job}/`)));

/** The version in node_modules, looked for from the app's folder up to its repo. */
function installedVersion(app, name) {
  for (const at of upwards(app)) {
    const manifest = path.join(at, "node_modules", name, "package.json");
    if (isFile(manifest)) return JSON.parse(read(manifest)).version;
  }
}

/** The exact versions this kit is built and tested on. UI SDK is a beta in two packages, and npm pairs an older react
    package with the newest core, which breaks parts at render, so both are pinned. */
export const pinned = (jobs = []) => {
  const { packages } = JSON.parse(read(path.join(REPO, "package-lock.json")));
  return ["@ui-sdk/react", "@ui-sdk/core", ...jobs.flatMap(packagesOf)].map((name) => `${name}@${packages[`node_modules/${name}`].version}`);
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
  // The source stays in the app: the same rule as for every write.
  placeIn(app, asked, app, "Nothing was copied", "copy the folder into your app, such as to ./brand, and name that");
  const source = path.relative(app, folder).split(path.sep).join("/") || ".";
  const built = buildBrand(folder, source);
  // What the file says about itself, so nobody edits the copy when the source is theirs.
  const css = built.css.replace(/^\/\*[^\n]*\*\/\n/, `/* Orrery tokens, brand ${built.name}, built from ${source.replaceAll("*/", "* /")}/. Edit it there and run add-kit again. */\n`);
  return { ...built, css, source };
}

/** How the app's folder names a file of Orrery's, ready to paste into a shell. Beside the app, as the README clones it, that
 * is a short way. From further off, or from outside the home folder, it starts there, written as ~: the guide is committed
 * with the app, and a way through /home or /Users would carry the person's name into it. */
export function commandPath(app, file, home) {
  const way = path.relative(app, file);
  const inHome = path.relative(home, file);
  const outside = path.relative(home, app).startsWith("..");
  const far = (outside || way.startsWith(`..${path.sep}..${path.sep}..`)) && !inHome.startsWith("..");
  return (far ? "~/" : "") + quoted((far ? inHome : way).split(path.sep).join("/"));
}

/** A path as a shell takes it, as one word. */
const quoted = (way) => (/^[\w./-]+$/.test(way) ? way : `"${way}"`);

/** Every file of the copy, by its path in the folder. `dir` is how the app's own files name that folder. */
function copyOf({ app, brand: built, dark, layers, dir, jobs }) {
  const brand = built.name;
  // The commands an agent runs from the app's folder, as this app reaches this copy of Orrery.
  const script = (name) => commandPath(app, path.join(fs.realpathSync(REPO), "scripts", name), fs.realpathSync(os.homedir()));
  const [check, add] = [script("check-app.mjs"), script("add-kit.mjs")];
  const names = tokenNames([built, ...brands().map(shipped)].flatMap((b) => [b.css, b.systemCss]));
  // Where the look is changed. The person's source and the copy built from it are both called brand, so both get a path.
  const copied = `${dir}/brand`;
  const edit = built.source
    ? `It is your own. Its source is the folder \`./${built.source}/\`, counted from your app's folder: edit a value there and run \`node <orrery-ui>/scripts/add-kit.mjs ${quoted(dir)}\` again, which rebuilds the copy. Don't edit \`${copied}/\`: it is what gets rebuilt.`
    : `It is one of Orrery's. To change to another, run \`node <orrery-ui>/scripts/add-kit.mjs ${quoted(dir)} --brand <name>\`. To make it your own, see below; editing \`${copied}/${brand}.css\` also works, for this copy only.`;
  const say = (file) => read(path.join(WORDS, file)).replaceAll("{{dir}}", dir).replaceAll("{{folder}}", quoted(dir)).replaceAll("{{brand}}", brand).replaceAll("{{check}}", check).replaceAll("{{add}}", add).replace("{{edit}}", () => edit);
  // In a guide, a command's flags, such as --page or --text, are not variables: commands stay as written.
  const words = (md) => md.split(/(```bash\n[^]*?```|`node [^`]*`)/).map((part, i) => (i % 2 ? part : prefix(part, names))).join("");
  const catalog = JSON.parse(read(path.join(KIT, "catalog.json")));
  const folders = new Map(
    kitFiles()
      .filter((f) => f.endsWith(".catalog.json"))
      .flatMap((f) => Object.keys(JSON.parse(read(path.join(KIT, f))).components).map((name) => [name, path.dirname(f)])),
  );
  const out = new Map();
  const fit = (at, f, text) => out.set(at, prefix(f.endsWith(".css") ? kitCss(f, text) : text, names));
  for (const f of kitFiles()) fit(`kit/${f}`, f, read(path.join(KIT, f)));
  // Beside kit/, as here, so a job's imports of the parts resolve as they are.
  for (const job of jobs) {
    for (const f of jobFiles(job)) fit(`jobs/${job}/${f}`, `jobs/${job}/${f}`, read(path.join(JOBS, job, f)));
    // A job's own page for the agent, scripts/add-kit/<job>.md, goes beside it and is kept up like its files.
    if (isFile(path.join(WORDS, `${job}.md`))) out.set(`jobs/${job}/${job}.md`, words(say(`${job}.md`)));
  }
  for (const [f, css] of [[`${brand}.css`, built.css], [`${brand}.system.css`, built.systemCss]]) out.set(`brand/${f}`, prefix(brandCss(css.replace(FONTS, ""), dark), names));
  for (const font of built.fonts) out.set(`brand/fonts/${font.name}`, fs.readFileSync(font.from));
  out.set("fit.css", fitCss);
  out.set("layers.css", layersCss(layerOrder(layers)));
  // Which job stylesheets it imports is known only once it is decided what stays on disk. This holds its place.
  const orrery = (sheets) => orreryCss(brand, (built.css.match(FONTS) ?? []).join(""), sheets);
  out.set("orrery.css", orrery([]));
  out.set("page.css", pageCss);
  out.set("index.ts", 'import "./orrery.css";\nexport * from "./kit";\n');
  out.set("AGENTS.md", words(say("guide.md")));
  out.set("PARTS.md", prefix(partsMd(catalog, (name) => folders.get(name)), names));
  out.set(SKILL, say("skill.md"));
  return { files: out, orrery, section: say("section.md").trimEnd() };
}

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

/** The files a run would write, from an Orrery that wrote no record: what that would do, and how to go on. */
const unrecorded = (dir, taken, added) =>
  `${dir} came from an Orrery that kept no record, so your edits can't be told from its older files.
An update replaces these ${taken.length} files:
${list(taken.slice(0, 20))}${taken.length > 20 ? `\n     and ${taken.length - 20} more` : ""}
and adds ${added}. Nothing was changed. With --force it goes ahead, and keeps what was there in ${dir}-before.
Two things to change after: the brand's variables have names of their own now (--accent is --orrery-accent), and the
page's background, text and font moved from orrery.css to page.css. Import that one if you want them.`;

/**
 * Copies the kit into `target`, or brings a copy up to date. A file the person changed or took out stays as they left
 * it, unless `force`. `then` runs last: if it throws, or anything else does, every file is put back.
 * `layers` is the app's layer order when it can't be read; `installed` is what the record says Orrery installed.
 */
export function addKit({ app = process.cwd(), target, brand, dark, layers, installed, job, blocked = {}, force = false, status = false, agents = false, then }) {
  if (!target?.trim()) throw new Error("the folder's name is empty. Name one, such as src/orrery");
  app = fs.realpathSync(app);
  const named = path.resolve(app, target);
  const dir = path.relative(app, named).split(path.sep).join("/") || ".";
  if (within(named, app) || isFile(path.join(named, "package.json"))) throw new Error(`${named} is an app's own folder. Name a new one inside it, such as src/orrery`);
  const given = placeIn(app, within(app, named) ? dir : target);
  if (within(given, app) || isFile(path.join(given, "package.json"))) throw new Error(`${named} is an app's own folder. Name a new one inside it, such as src/orrery`);

  // The skill is the one file outside the folder. A folder on the way that many apps share is no reason to stop.
  const place = (f) => (f === SKILL ? placeIn(app, f) : placeIn(app, `${dir}/${f}`, given));
  const recordFile = place(RECORD);
  const record = isFile(recordFile) ? JSON.parse(read(recordFile)) : null;
  const found = readApp(app, given);
  const available = jobNames();
  if (job !== undefined && !available.includes(job)) throw new Error(`there is no job "${job}". The jobs are: ${available.join(", ")}. Nothing was copied`);
  // A job stays once added, so a plain update renews it. One whose folder the person deleted goes; --force puts it back.
  const deleted = status || force ? [] : deletedJobs(given, record);
  const jobs = [...new Set([...(record?.jobs ?? []).filter((name) => !deleted.includes(name)), ...(job === undefined ? [] : [job])])].sort();
  const was = Object.fromEntries(Object.entries(record?.files ?? {}).filter(([f]) => !deleted.some((name) => f.startsWith(`jobs/${name}/`))));
  // One this Orrery doesn't have, or whose packages the app has moved on from, keeps its files as they are.
  const stays = jobs.filter((name) => !available.includes(name) || Object.hasOwn(blocked, name));
  const held = Object.keys(was).filter((f) => stays.some((name) => f.startsWith(`jobs/${name}/`)));
  // A recorded folder stays a folder, even one called what a brand of this repo is.
  if (!brand && record?.source && !fs.existsSync(path.resolve(app, record.source)))
    throw new Error(`${dir} was built from ${record.source}/, which isn't there any more. To keep the copy as it is, do nothing: it works without that folder.
To update it, put ${record.source}/ back and run this again, or pass --brand <name> for one of Orrery's, which replaces your brand's files in the copy.`);
  const asked = brand ?? (record?.source ? `./${record.source}` : record?.brand) ?? "orrery";
  dark ??= record?.dark ?? found.dark;
  layers ??= record?.layers;
  const built = brandOf(asked, app);
  if (!["system", "app"].includes(dark)) throw new Error(`--dark is "system" or "app", not "${dark}"`);
  if (!layers && !found.layers && !status)
    throw new Error(`Orrery has to take its place among your CSS layers, and their order can't be read from your files.
${found.why}, and run this again. Nothing was copied.
Or give the order yourself, lowest first: --layers "reset, theme, base, components, utilities"`);

  const { files, orrery, section } = copyOf({ app, brand: built, dark, layers: layers ?? found.layers ?? [], dir, jobs: jobs.filter((name) => !stays.includes(name)) });
  const report = { target: dir, brand: built.name, darkOnly: built.darkOnly, dark, update: Boolean(record), changed: [], missing: [], overwrote: [], left: [], notes: [], outside: [], section };
  report.held = stays.map((name) =>
    Object.hasOwn(blocked, name) ? `${blocked[name]}, so ${dir}/jobs/${name} wasn't renewed.` : `This Orrery has no job "${name}", so ${dir}/jobs/${name} stays as it is.`,
  );
  report.notes.push(...(built.notes ?? []));
  if (!layers) {
    for (const what of found.unread) report.notes.push(`${what}, which can't be read. If it sets CSS layers, give their order, lowest first: --layers "<names>"`);
    for (const { what, order } of found.web ?? []) report.notes.push(`${what}, which is on the web, so it wasn't read. If it sets CSS layers, put their names in this and run it again: --layers "${order}"`);
    const wrong = misplaced(found.layers ?? []);
    if (wrong) report.notes.push(wrong);
  }

  try {
    place(SKILL);
  } catch (error) {
    files.delete(SKILL);
    report.notes.push(`${SKILL} was left out: ${error.message.split(". Nothing")[0]}.`);
  }
  // A file that isn't part of this copy any more, such as another brand's, goes if it is as it came. If the person
  // changed it, it stays, and so does its line in the record: when it is part of the copy again it is still theirs.
  const gone = Object.keys(was).filter((f) => !files.has(f) && f !== SKILL && !held.includes(f) && isFile(place(f)));
  report.left = gone.filter((f) => hash(fs.readFileSync(place(f))) !== was[f]);
  const drop = gone.filter((f) => !report.left.includes(f));
  const plan = [];
  const onDisk = (f) => plan.some(([planned]) => planned === f) || (isFile(path.join(given, f)) && !drop.includes(f));
  // The job stylesheets that are Orrery's. The job's files come before orrery.css, so they are decided by then.
  const sheets = [...files.keys(), ...held].filter((f) => f.startsWith("jobs/") && f.endsWith(".css")).sort();
  for (let [f, text] of files) {
    if (f === "orrery.css") files.set(f, (text = orrery(sheets.filter(onDisk))));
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
  // orrery.css against what will be there. Ours is rewritten to match; in the person's, the lines to change are named.
  const sheet = place("orrery.css");
  const imports = isFile(sheet) ? jobImports(read(sheet)) : [];
  const missing = imports.filter(({ file }) => !onDisk(file));
  const written = plan.some(([f]) => f === "orrery.css");
  const taken = written && !status ? missing.map(({ file }) => file) : [];
  for (const name of deleted.filter((name) => name !== job)) {
    const out = taken.some((f) => f.startsWith(`jobs/${name}/`));
    report.held.push(`${dir}/jobs/${name} is gone, so the ${name} job was taken out of orrery.json${out ? " and its import out of orrery.css" : ""}.`);
  }
  for (const file of taken.filter((f) => !deleted.some((name) => f.startsWith(`jobs/${name}/`)))) report.held.push(`${dir}/orrery.css no longer imports ./${file}, which isn't there.`);
  if (!written) {
    for (const { line } of missing) report.held.push(`${dir}/orrery.css is yours, so it stays: take ${line} out of it.`);
    if (isFile(sheet))
      for (const f of sheets.filter((f) => onDisk(f) && !imports.some(({ file }) => file === f))) report.notes.push(`${dir}/orrery.css is yours, so it stays: add @import "./${f}"; to it.`);
  }
  const old = !record && isFile(path.join(given, "orrery.css")) && fs.existsSync(path.join(given, "kit"));
  if (status && !record) throw new Error(old ? unrecorded(dir, report.overwrote, files.size - report.overwrote.length) : `${named} has no ${RECORD}, so there is nothing to compare it with`);
  if (!force && report.overwrote.length)
    throw new Error(
      old
        ? unrecorded(dir, report.overwrote, plan.length - report.overwrote.length)
        : `${report.overwrote.length} of these files are already in ${named}, ${report.overwrote[0]} among them. Nothing was copied; pass --force to overwrite them`,
    );
  if (status) return report;
  const words = agents ? sectionFor(app, section, record?.section) : null;
  if (words?.note) report.notes.push(words.note);

  const disk = journal();
  try {
    if (old && report.overwrote.length) {
      let n = 1;
      while (fs.existsSync(`${given}-before${n > 1 ? `-${n}` : ""}`)) n++;
      report.kept = `${dir}-before${n > 1 ? `-${n}` : ""}`;
      // As .txt, so that no build reads them.
      for (const f of report.overwrote) disk.write(placeIn(app, `${report.kept}/${f}.txt`), fs.readFileSync(place(f)));
    }
    for (const [f, text] of plan) disk.write(place(f), text);
    for (const f of drop) disk.remove(place(f));
    if (words?.text) disk.write(words.file, words.text);
    report.outside = [report.kept && `${report.kept}/`, plan.some(([f]) => f === SKILL) && SKILL, words?.text && words.name].filter(Boolean);
    report.agents = words?.note ? null : words?.name;
    const all = [...[...files].map(([f, text]) => [f, hash(text)]), ...[...report.left, ...held].map((f) => [f, was[f]])];
    disk.write(recordFile, `${JSON.stringify({ brand: built.name, source: built.source, dark, layers, installed, jobs: jobs.length ? jobs : undefined, section: words && !words.note ? hash(section) : record?.section, from: commit(), files: Object.fromEntries(all) }, null, 2)}\n`);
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

/** The app's own agent file with the section in it: added at the end, or in place of the one Orrery wrote before. That
    one is known by its words, each marker on a line of its own. Markers around any other words are left as they are, with a note. */
function sectionFor(app, section, before) {
  const name = ["AGENTS.md", "CLAUDE.md"].find((f) => fs.lstatSync(path.join(app, f), { throwIfNoEntry: false })) ?? "AGENTS.md";
  const file = placeIn(app, name);
  const text = isFile(file) ? read(file) : "";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const block = [START, section, END].join("\n").replaceAll("\n", eol);
  const marks = [...text.matchAll(/^<!-- \/?orrery -->(?=\r?$)/gm)];
  const own = marks.flatMap((from, i) => {
    const to = marks[i + 1];
    if (from[0] !== START || to?.[0] !== END) return [];
    const words = text.slice(from.index + START.length, to.index).replaceAll("\r\n", "\n").replace(/^\n|\n$/g, "");
    return [before, hash(section)].includes(hash(words)) ? [[from.index, to.index + END.length]] : [];
  });
  if (marks.length && !own.length) {
    const line = text.slice(0, marks[0].index).split("\n").length;
    return { name, note: `${name} has Orrery's markers, from line ${line}, but not around the words Orrery wrote, so it stays as it is. For the new section, take out the marker lines and what is left of the old one, and run this again with --agents.` };
  }
  const next = own.length ? own.reduceRight((all, [from, to]) => all.slice(0, from) + block + all.slice(to), text) : `${text}${text ? (text.endsWith("\n") ? eol : eol + eol) : ""}${block}${eol}`;
  return { name, file, text: next === text ? null : next };
}

const LOCKS = { "pnpm-lock.yaml": ["pnpm", "add", "--save-exact"], "yarn.lock": ["yarn", "add", "--exact"], "bun.lock": ["bun", "add", "--exact"], "bun.lockb": ["bun", "add", "--exact"], "package-lock.json": ["npm", "install", "--save-exact"] };
/** The app's folder and those above, up to its repo. */
function* upwards(app) {
  for (let at = app; ; at = path.dirname(at)) {
    yield at;
    if (at === path.dirname(at) || fs.existsSync(path.join(at, ".git"))) return;
  }
}
/** The app's own installer, by its lockfile, here or in a folder above. */
function installer(app) {
  for (const at of upwards(app)) for (const [lock, command] of Object.entries(LOCKS)) if (fs.existsSync(path.join(at, lock))) return command;
  return LOCKS["package-lock.json"];
}
/** What an installer writes, as it is now, by how the app names it. */
const packageFiles = (app) =>
  new Map([...upwards(app)].flatMap((at) => ["package.json", ...Object.keys(LOCKS)].map((f) => path.join(at, f)).filter(isFile).map((f) => [path.relative(app, f), hash(fs.readFileSync(f))])));

const USAGE = `Adds Orrery to your React app, or updates the copy that is there. Run it from the app's folder:

  node <orrery-ui>/scripts/add-kit.mjs [folder] [options]

  folder           src/orrery when the app has a src folder, else orrery
  --brand <name>   ${brands().join(", ")} (default orrery),
                   or a folder in your app holding your own, such as ./brand (make one with tokens/new-brand.mjs --mine)
  --dark <who>     who picks dark mode: system, or app (class="dark" or data-theme="dark"). Read from your CSS when left out
  --layers <names> your CSS layers, lowest first, such as "reset, base, components, utilities". Read from your CSS when left out
  --job <name>     also copies a finished screen: ${jobNames().join(", ")}. Updates keep it
  --agents         also adds a short section to your AGENTS.md or CLAUDE.md
  --status         says which files of the copy you changed, and writes nothing
  --force          overwrites files you changed, and says which
  --no-install     leaves the packages for you to install
`;

const list = (files) => files.map((f) => `     ${f}`).join("\n");

/** Whole names only, without the parts after a dot: Orrery adds nothing inside them. */
function layerNames(value) {
  const names = [...new Set(value.split(",").map((name) => name.trim().split(".")[0]))];
  const bad = names.find((name) => !/^-?[a-z_][\w-]*$/i.test(name));
  if (bad !== undefined) throw new Error(`--layers takes names with commas between them, not "${bad}"`);
  return names;
}

function main(args) {
  const options = { force: false };
  let install = true;
  let target;
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].startsWith("--") ? args[i].split(/=(.*)/s) : [args[i]];
    if (flag === "--help" || flag === "-h") return console.log(USAGE);
    else if (["--force", "--status", "--agents"].includes(flag)) options[flag.slice(2)] = true;
    else if (flag === "--no-install") install = false;
    else if (["--brand", "--dark", "--layers", "--job"].includes(flag)) {
      const value = inline ?? args[++i];
      if (!value || value.startsWith("-")) throw new Error(`${flag} needs a value: ${{ "--brand": brands().join(", "), "--dark": "system or app", "--layers": "your CSS layers, lowest first", "--job": jobNames().join(", ") }[flag]}`);
      options[flag.slice(2)] = flag === "--layers" ? layerNames(value) : value;
    } else if (flag.startsWith("-")) throw new Error(`unknown option ${flag}\n\n${USAGE}`);
    else if (target !== undefined) throw new Error(`one folder only, not "${target}" and "${args[i]}"`);
    else target = args[i];
  }
  const app = process.cwd();
  target ??= fs.existsSync(path.join(app, "src")) ? "src/orrery" : "orrery";

  let packages = null;
  // Those of them this run installs.
  let adding = [];
  // Recorded jobs this run leaves alone, and why.
  const blocked = {};
  // A version of UI SDK that Orrery didn't put there is the app's, on every run: changing it could change its pages.
  let theirs = [];
  let installed = {};
  const packageFile = path.join(app, "package.json");
  if (isFile(packageFile)) {
    const { dependencies, devDependencies, optionalDependencies, peerDependencies } = JSON.parse(read(packageFile));
    const all = { ...peerDependencies, ...optionalDependencies, ...devDependencies, ...dependencies };
    const recordFile = path.resolve(app, target, RECORD);
    const record = isFile(recordFile) ? JSON.parse(read(recordFile)) : {};
    const mine = record.installed || {};
    const split = (p) => [p.slice(0, p.lastIndexOf("@")), p.slice(p.lastIndexOf("@") + 1)];
    const gone = options.force || options.status ? [] : deletedJobs(path.resolve(app, target), record);
    const jobs = [...new Set([...(record.jobs ?? []).filter((job) => !gone.includes(job)), options.job])];
    const jobFor = (name) => jobs.find((job) => packagesOf(job).includes(name));
    const own = (name) => Boolean(all[name]) && all[name] !== mine[name];
    packages = pinned(jobs)
      .filter((p) => all[split(p)[0]] !== split(p)[1])
      .filter((p) => {
        const [name, tested] = split(p);
        if (!jobFor(name) || !own(name)) return true;
        const has = installedVersion(app, name) ?? all[name];
        if (canDo(has, tested)) return false;
        if (options.status) return true;
        const job = jobFor(name);
        const needs = `${tested} or a later ${tested.split(".")[0]}`;
        // Only asking for the job stops the run: a plain update goes on, and leaves the job as it is.
        if (job !== options.job) {
          blocked[job] ??= `Your app has ${name} ${has}, and the ${job} job needs ${needs}`;
          return false;
        }
        throw new Error(`Your app has ${name} ${has}, and the ${job} job needs ${name} ${needs}. Nothing was copied.
Changing it may affect your app's own use of it. If that is fine, run "${[...installer(app), p].join(" ")}" and then this again.`);
      });
    theirs = packages.map((p) => split(p)[0]).filter((name) => !jobFor(name) && own(name)).map((name) => `${name}@${all[name]}`);
    // UI SDK is one pair, so one of the app's own leaves both; a job's packages go in whatever it has.
    adding = theirs.length ? packages.filter((p) => jobFor(split(p)[0])) : packages;
    installed = Object.fromEntries([...Object.entries(mine).filter(([name, version]) => all[name] === version), ...(install ? adding.map(split) : [])]);
  }
  const command = (names) => [...installer(app), ...names];
  // An installer writes too, so it gets the same rule. Here, since only it can be left to the person.
  const linked = install && adding.length && !options.status && ["package.json", "node_modules", ...Object.keys(LOCKS)].find((f) => !within(app, landing(path.join(app, f))));
  if (linked) throw new Error(`${linked} leads to ${landing(path.join(app, linked))}, which is outside your app, and an install would write there. Nothing was copied; put a real one there, or pass --no-install and install the packages yourself`);
  const before = packageFiles(app);
  const report = addKit({
    ...options,
    app,
    target,
    installed,
    blocked,
    then() {
      if (!install || !adding.length) return;
      const [tool, ...rest] = command(adding);
      console.log(`$ ${[tool, ...rest].join(" ")}`);
      try {
        execFileSync(tool, rest, { cwd: app, stdio: "inherit", shell: process.platform === "win32" });
      } catch {
        throw new Error("the install failed, so the copy was taken back out. Fix what it says above and run this again, or pass --no-install");
      }
    },
  });

  const { changed, missing, overwrote, left, notes } = report;
  // The page that shows the job, for the person or their agent to paste: nothing here writes it.
  const printPage = () => {
    const page = options.job && jobPage(fs.realpathSync(app), report.target, options.job);
    if (page) console.log(`\n${page}`);
  };
  if (options.status) {
    console.log(changed.length || missing.length || left.length ? `In ${report.target}:` : `${report.target} is as Orrery made it.`);
    if (changed.length) console.log(`   ${changed.length} you changed:\n${list(changed)}`);
    if (missing.length) console.log(`   ${missing.length} you took out:\n${list(missing)}`);
    if (left.length) console.log(`   ${left.length} you changed that are not part of this copy any more:\n${list(left)}`);
    for (const line of report.held) console.log(line);
    return;
  }
  console.log(`${report.update ? `Updated ${report.target}: ${report.written} files written` : `Copied ${report.written} files to ${report.target}`}, brand ${report.brand}.`);
  if (overwrote.length) console.log(`Overwrote ${overwrote.length} files that weren't as Orrery made them:\n${list(overwrote)}`);
  if (report.kept) console.log(`What was there is kept in ${report.kept}, each file with .txt after its name.`);
  if (!options.force && changed.length) console.log(`Left alone, because you changed them (--force overwrites them):\n${list(changed)}`);
  if (!options.force && missing.length) console.log(`Left out, because you took them out (--force puts them back):\n${list(missing)}`);
  if (left.length) console.log(`Not part of this copy any more, but you changed them, so they stay:\n${list(left)}`);
  for (const note of [...report.held, ...notes]) console.log(note);
  console.log(`Dark mode follows ${report.dark === "system" ? "the system" : 'your app: class="dark" or data-theme="dark"'} (--dark changes it).`);
  if (report.darkOnly) console.log(`${report.brand} is a dark brand: its parts are dark in light mode too.`);
  if (theirs.length) console.log(`\nYour app has ${theirs.join(" and ")} already, so ${adding.length ? "UI SDK" : "nothing"} was ${adding.length ? "not " : ""}installed. Orrery is tested on the versions below, and its parts may break on others.`);
  const toDo = install ? (packages ?? []).filter((p) => !adding.includes(p)) : (packages ?? []);
  if (toDo.length) console.log(`\nInstall what the parts run on, at exactly these versions:\n  ${command(toDo).join(" ")}`);
  const outside = [...[...packageFiles(app)].filter(([f, now]) => before.get(f) !== now).map(([f]) => f), ...report.outside];
  console.log(`\nOutside ${report.target} it changed${outside.length ? `:\n${list(outside)}` : " nothing."}`);
  if (report.update) return printPage();
  if (fs.readdirSync(process.cwd()).some((f) => /^(eslint\.config|\.eslintrc)/.test(f)))
    console.log(`Your app runs ESLint: add "${report.target}" to its ignores, as for any code you copy in. Its rules aren't the ones the kit is written to.`);
  console.log(`\nUse a part: import { Button } from the ${report.target} folder. The guide: ${report.target}/AGENTS.md`);
  console.log(
    report.agents
      ? `Added a section to ${report.agents}, for your coding agent.`
      : `Claude Code finds it by itself (${SKILL}). For other agents, run this again with --agents, or paste into AGENTS.md:\n\n${report.section}`,
  );
  printPage();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`add-kit: ${error.message}`);
    process.exit(1);
  }
}
