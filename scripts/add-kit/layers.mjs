// The order an app's cascade layers have before Orrery is added, worked out as a browser does it: a layer takes its place
// the first time it is mentioned, on any line, block or import, with imports read where they stand. Only a layer's first
// name counts here, since Orrery adds nothing between the layers inside another.
//
// Which stylesheet comes first is read from the code: from the app's entry file, imports are followed in order. What
// nothing reaches that way loads at some other time. When that leaves the order open, this says why and names no order.
// The same goes for an import that can't be followed and stands before layers it could change the order of.
// Not seen: stylesheets that a package's own JavaScript asks for.
import fs from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";

const STRING = `"(?:\\\\[\\s\\S]|[^"\\\\])*"|'(?:\\\\[\\s\\S]|[^'\\\\])*'`;
const URL_ = `url\\(\\s*[^"')\\s][^)]*\\)`;
const TOKEN = new RegExp(`${STRING}|${URL_}|\\\\[\\s\\S]|[{};]`, "g");
const BLOCK = `/\\*[\\s\\S]*?\\*/`;
const COMMENTS = {
  css: new RegExp(`${STRING}|${URL_}|${BLOCK}`, "g"),
  scss: new RegExp(`${STRING}|${URL_}|${BLOCK}|//[^\\n]*`, "g"),
  code: new RegExp(`${STRING}|\`(?:\\\\[\\s\\S]|[^\`\\\\])*\`|${BLOCK}|//[^\\n]*`, "g"),
};
/** The text without its comments; what looks like one inside a string stays. */
const bare = (text, kind) => text.replace(COMMENTS[kind], (m) => (/^\/[*/]/.test(m) ? " " : m));
const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();
const json = (f) => {
  try {
    return JSON.parse(bare(fs.readFileSync(f, "utf8"), "code").replace(/,(\s*[}\]])/g, "$1"));
  } catch {
    return {};
  }
};

/** A stylesheet as statements: `head`, and `body` when it has a block. */
function parse(text) {
  const root = [];
  const open = [root];
  let from = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (!["{", "}", ";"].includes(m[0])) continue;
    const head = text.slice(from, m.index).trim();
    from = m.index + 1;
    if (m[0] === "{") {
      const node = { head, body: [] };
      open.at(-1).push(node);
      open.push(node.body);
      continue;
    }
    if (head) open.at(-1).push({ head });
    if (m[0] === "}" && open.length > 1) open.pop();
  }
  const rest = text.slice(from).trim();
  if (rest) root.push({ head: rest });
  return root;
}

const CSS = /\.s?css$/;
const CODE = /\.([cm]?[jt]sx?|html|vue|svelte|astro)$/;
const IMPORT = new RegExp(`^@(?:import|use|forward)\\s+(?:url\\(\\s*(${STRING}|[^)]*?)\\s*\\)|(${STRING}))([\\s\\S]*)$`, "i");
/** A pair of parentheses, with pairs inside it, as deep as conditions go. */
const PARENS = Array.from({ length: 6 }).reduce((inner) => `\\((?:[^()]|${inner})*\\)`, "\\([^()]*\\)");
const SUPPORTS = new RegExp(`\\bsupports(${PARENS})`, "i");
/** Tailwind's own words after an import. */
const ASIDE = new RegExp(`\\b(?:prefix|source|theme)${PARENS}|\\bimportant\\b`, "gi");
const ALWAYS = /^(?:(?:only\s+)?screen|all)?$/i;
/** They serve fonts, and no layers. */
const FONTS = /^(https?:)?\/\/(fonts\.googleapis\.com|fonts\.bunny\.net|use\.typekit\.net|api\.fontshare\.com|rsms\.me)\//;
/** What code imports that holds no code and no styles. */
const ASSET = /\.(svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|eot|mp[34]|webm|ogg|wav|pdf|json5?|ya?ml|txt|csv|md|wasm|glsl|graphql|gql)$/i;
const IMPORTS = /(?<![\w$.])(?:import|export)(?!\s+type\s)\s*(?:[\w$\s{},*]*?\bfrom\s*)?(["'])([^"'\n]+)\1/g;
/** The same, and those that load later. */
const LATER = /(?<![\w$.])(?:(?:import|export)(?!\s+type\s)\s*(?:[\w$\s{},*]*?\bfrom\s*)?|(?:import|require)\s*\(\s*)(["'])([^"'\n]+)\1/g;
const TAILWIND = "@layer theme, base, components, utilities;";

/** The app's layers, lowest first; or `why` they can't be known. `unread` holds stylesheets that couldn't be opened, and
    `web` those on the web, which are never fetched and are taken to set no layers: each with the order if it does. */
export function layersOf(app, files, copy) {
  const read = (f) => fs.readFileSync(f, "utf8");
  const shown = (f) => path.relative(app, f).split(path.sep).join("/");
  const ours = (f) => f === copy || f.startsWith(copy + path.sep);
  const unread = [];
  /** What asks for each, and the layers that come before it. */
  const web = new Map();

  /** `baseUrl` and `paths` as whole paths, for a config, what it extends, and what it refers to. */
  const configs = [];
  const config = (f, seen = []) => {
    f = [f, `${f}.json`, path.join(f, "tsconfig.json")].find(isFile);
    if (!f || seen.includes(f)) return {};
    const dir = path.dirname(f);
    const { compilerOptions: { baseUrl, paths } = {}, extends: from = [], references = [] } = json(f);
    const near = (to) => typeof to === "string" && to.startsWith(".");
    const up = Object.assign({}, ...[from].flat().filter(near).map((to) => config(path.resolve(dir, to), [...seen, f])));
    const base = baseUrl === undefined ? up.base : path.resolve(dir, baseUrl);
    const own = paths && Object.entries(paths).flatMap(([name, to]) => to.map((t) => [name, path.resolve(base ?? dir, t)]));
    const all = { base, aliases: own ?? up.aliases };
    if (!seen.length || seen.at(-1) === "refers") configs.push(all);
    for (const { path: to } of references) if (typeof to === "string") config(path.resolve(dir, to), [...seen, f, "refers"]);
    return all;
  };
  for (const f of ["tsconfig.json", "tsconfig.app.json", "jsconfig.json"]) config(path.join(app, f));
  const aliases = configs.flatMap((c) => c.aliases ?? []);
  const bases = [...new Set(configs.map((c) => c.base).filter(Boolean))];
  const endings = (css) =>
    css ? ["", ".css", ".scss", "/index.css", "/index.scss"] : ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".vue", ".svelte", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];
  const open = (at, css) => {
    const partial = path.join(path.dirname(at), `_${path.basename(at)}`);
    const all = endings(css).map((e) => at + e);
    if (css) all.push(partial, `${partial}.scss`);
    else if (/\.[cm]?js$/.test(at)) all.push(at.replace(/js$/, "ts"), at.replace(/js$/, "tsx"));
    return all.find(isFile) ?? null;
  };
  /** A package's file, by its `exports` or `style`, looked up from this folder and those above. */
  const inPackage = (spec, from) => {
    const [name, ...steps] = spec.split(/(?<=^@[^/]+\/[^/]+)\/|(?<=^[^@/][^/]*)\//);
    const sub = steps.join("/");
    const pick = (e) => (typeof e === "string" ? e : e && typeof e === "object" ? pick(e.style ?? e.import ?? e.default) : undefined);
    for (let dir = from; ; dir = path.dirname(dir)) {
      const at = path.join(dir, "node_modules", name);
      if (fs.existsSync(at)) {
        const { exports = {}, style } = json(path.join(at, "package.json"));
        const named = pick(typeof exports === "object" && exports[sub ? `./${sub}` : "."]) ?? (sub ? sub : (style ?? "index.css"));
        return open(path.join(at, named), true) ?? open(path.join(at, sub), true);
      }
      if (dir === path.dirname(dir)) return null;
    }
  };
  /** The file a name means, from a stylesheet or from code. */
  const find = (spec, from, css, inCss) => {
    spec = spec.replace(/[?#].*$/, "");
    const dir = path.dirname(from);
    if (spec.startsWith("/")) return open(path.join(app, spec), css) ?? open(path.join(app, "public", spec), css);
    if (spec.startsWith(".")) return open(path.resolve(dir, spec), css);
    for (const [alias, to] of aliases) {
      const [head, tail] = alias.split("*");
      if (tail === undefined ? spec !== alias : !(spec.startsWith(head) && spec.endsWith(tail))) continue;
      const at = open(tail === undefined ? to : to.replace("*", spec.slice(head.length, spec.length - tail.length)), css);
      if (at) return at;
    }
    spec = spec.replace(/^~(?=[^/])/, "");
    if (inCss && open(path.resolve(dir, spec), css)) return open(path.resolve(dir, spec), css);
    for (const base of bases) if (open(path.join(base, spec), css)) return open(path.join(base, spec), css);
    return (css && inPackage(spec, dir)) || open(path.join(app, spec), css);
  };
  /** Is this name in code a package's? One that is there, or that the app says it needs. */
  const isPackage = (spec, from) => {
    if (isBuiltin(spec) || /^[\w-]+:/.test(spec)) return true;
    const name = spec.match(/^(?:@[a-z\d][\w.-]*\/)?[a-z\d][\w.-]*/i)?.[0];
    if (!name) return false;
    for (let dir = path.dirname(from); ; dir = path.dirname(dir)) {
      if (fs.existsSync(path.join(dir, "node_modules", name))) return true;
      const { dependencies, devDependencies, peerDependencies, optionalDependencies } = json(path.join(dir, "package.json"));
      if (name in { ...dependencies, ...devDependencies, ...peerDependencies, ...optionalDependencies }) return true;
      if (dir === path.dirname(dir)) return false;
    }
  };

  let unnamed = 0;
  /** A stylesheet that can't be read keeps a place of its own: it could mention any layer there. */
  const gap = (seen, file, spec, when = "") => {
    unread.push(`${shown(file)} asks for "${spec}"`);
    return seen.set(`(unread ${++unnamed})`, { file, when, at: seen.size, spec });
  };
  /** Adds what a stylesheet mentions to `seen`: name -> { file, when }, in order. */
  function mention(seen, file, text, when = "", above = []) {
    const add = (name, at = when) => {
      const was = seen.get(name);
      if (!was) return seen.set(name, { file, when: at, at: seen.size });
      // Certain now, and nothing has come after it, so its place is certain too.
      if (!at && was.at === seen.size - 1) was.when = "";
    };
    const first = (name) => name.trim().split(".")[0];
    const none = () => add(`(no name ${++unnamed})`);
    for (const { head, body } of parse(bare(text, file.endsWith(".scss") ? "scss" : "css"))) walk({ head, body }, when);
    function walk({ head, body }, now) {
      const layer = head.match(/^@layer\b([\s\S]*)$/i);
      if (layer) {
        const names = layer[1].split(",").map(first).filter(Boolean);
        if (names.length) names.forEach((name) => add(name, now));
        else if (body) none();
        return;
      }
      const link = !body && head.match(IMPORT);
      if (link) {
        const spec = (link[1] ?? link[2]).replace(/^["']|["']$/g, "");
        const supports = link[3].match(SUPPORTS);
        const rest = link[3].replace(SUPPORTS, " ").replace(ASIDE, " ");
        if (/\breference\b/.test(rest) || spec.startsWith("sass:")) return;
        const named = rest.match(new RegExp(`(?:^|\\s)layer(${PARENS})?(?=\\s|$)`, "i"));
        const media = rest.replace(named?.[0] ?? "", " ").trim();
        const then = supports ? `@supports ${supports[1]}` : ALWAYS.test(media) ? now : `@media ${media}`;
        if (named) return named[1]?.slice(1, -1).trim() ? add(first(named[1].slice(1, -1)), then) : none();
        if (FONTS.test(spec)) return;
        if (/^(https?:)?\/\//.test(spec)) {
          const what = `${shown(file)} asks for "${spec}"`;
          if (!web.has(what)) web.set(what, [...seen.keys()]);
          return;
        }
        const at = find(spec, file, true, true);
        if (at && (ours(at) || above.includes(at))) return;
        if (at) mention(seen, at, read(at), then, [...above, at]);
        else if (spec === "tailwindcss") mention(seen, file, TAILWIND, then);
        else if (!spec.startsWith("tailwindcss/")) gap(seen, file, spec, then);
        return;
      }
      if (!body) return;
      const rule = head.match(/^@(media|supports)\b([\s\S]*)$/i);
      const then = rule && !(/media/i.test(rule[1]) && ALWAYS.test(rule[2].trim())) ? `@${rule[1].toLowerCase()} ${rule[2].trim()}` : now;
      for (const node of body) walk(node, then);
    }
    return seen;
  }

  // The stylesheets, in the order the entry file reaches them. One with a `spec` is a name that can't be found.
  const code = files.filter((f) => CODE.test(f));
  const reached = [];
  const styles = (f) => [...read(f).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const sheet = (f) => ({ file: f, text: CSS.test(f) ? read(f) : styles(f) });
  const visited = new Set();
  /** The first import of the app's own code that can't be found, and how many stylesheets are sure to come before it. */
  let lost = null;
  const follow = (file) => {
    if (visited.has(file) || ours(file)) return;
    visited.add(file);
    if (CSS.test(file)) return reached.push({ file });
    const text = read(file);
    const html = file.endsWith(".html");
    const specs = html
      ? [...text.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(?:link\b(?=[^>]*stylesheet)[^>]*\shref|script\b[^>]*\ssrc)=["']([^"']+)["']/gi)].map((m) => m[1])
      : [...bare(text, "code").matchAll(IMPORTS)].map((m) => m[2]);
    for (const spec of specs) {
      if (/^(https?:)?\/\//.test(spec)) continue;
      const name = spec.replace(/[?#].*$/, "");
      const css = CSS.test(name);
      const at = find(spec, file, css, false);
      if (at) {
        if (css || (CODE.test(at) && !at.includes(`${path.sep}node_modules${path.sep}`))) follow(at);
      } else if (css) reached.push({ file, spec });
      // A package's code is its own. Any other name leads to a file of the app's that this can't find.
      else if (!ASSET.test(name) && !isPackage(spec, file)) {
        lost ??= { says: `${shown(file)} asks for "${spec}"`, after: reached.length };
        unread.push(`${shown(file)} asks for "${spec}"`);
      }
    }
    // A component's own <style> comes with it.
    if (/<style/i.test(text)) reached.push({ file });
  };
  const entry = [
    "index.html",
    ...["", "src/"].flatMap((s) => ["app/layout", "app/root", "routes/__root", "pages/_app", "main", "index"].map((f) => s + f)),
  ]
    .map((f) => open(path.join(app, f), false))
    .find((f) => f && !f.endsWith(".css"));
  if (entry) follow(entry);

  // The rest: named in code somewhere, or in the app and brought in by no other stylesheet.
  const inside = new Set();
  for (const f of files.filter((f) => CSS.test(f)))
    for (const { head } of parse(bare(read(f), f.endsWith(".scss") ? "scss" : "css"))) {
      const link = head.match(IMPORT);
      const at = link && find((link[1] ?? link[2]).replace(/^["']|["']$/g, ""), f, true, true);
      if (at) inside.add(at);
    }
  const named = code.flatMap((f) => [...bare(read(f), "code").matchAll(/["'`]([^"'`\n]+\.s?css(?:\?[^"'`\n]*)?)["'`]/g)].map((m) => find(m[1], f, true, false)).filter(Boolean));
  // What comes after an import that can't be followed may have been loaded by it already.
  const unsure = lost ? reached.splice(lost.after) : [];
  const rest = [...new Set([...named, ...files.filter((f) => CSS.test(f) && !inside.has(f)), ...code.filter((f) => /<style/i.test(read(f)))])].filter((f) => !reached.some((r) => r.file === f && !r.spec) && !ours(f));
  // Names of stylesheets that can't be found, in code the entry file doesn't reach at once.
  const asked = code
    .filter((f) => !ours(f))
    .flatMap((f) => [...bare(read(f), "code").matchAll(LATER)].map((m) => ({ file: f, spec: m[2] })))
    .filter(({ file, spec }) => CSS.test(spec.replace(/[?#].*$/, "")) && !/^(https?:)?\/\//.test(spec) && !find(spec, file, true, false))
    .concat(unsure.filter((r) => r.spec))
    .filter((a, i, all) => ![...reached, ...all.slice(0, i)].some((r) => r.file === a.file && r.spec === a.spec));

  const start = new Map();
  const load = (seen, { file, spec }) => (spec ? gap(seen, file, spec) : mention(seen, file, sheet(file).text, "", [file]));
  for (const one of reached) load(start, one);
  const later = [...rest.map((file) => ({ file })), ...asked].map((one) => {
    const seen = load(new Map([...start].map(([name, at]) => [name, { ...at }])), one);
    return { file: one.file, seen, added: [...seen.keys()].slice(start.size) };
  });

  const problem = (seen) => {
    const names = [...seen.keys()];
    for (const [i, name] of names.slice(0, -1).entries()) {
      const { file, when, spec } = seen.get(name);
      if (spec && names.slice(i + 1).some((n) => !n.startsWith("("))) return `${shown(file)} asks for "${spec}", which can't be read, before other layers, so it could change their order. Put a file there that can be read`;
      if (name.startsWith("(") && names.slice(i + 1).some((n) => !n.startsWith("("))) return `${shown(file)} has a layer with no name before others, and a layer with no name can't be put in its place. Give it a name`;
      if (when) return `${shown(file)} sets the layer "${name}" only when ${when} is true, before others, so its place changes. Name it once outside that rule`;
    }
  };
  const says = [...unread];
  const unknown = (why) => ({ layers: null, why, unread: says });
  for (const seen of [start, ...later.map((l) => l.seen)]) {
    const why = problem(seen);
    if (why) return unknown(why);
  }
  const adds = later.filter((l) => l.added.length);
  const joined = (a, b) => [...new Set([...a, ...b])].join();
  for (const [i, a] of adds.entries())
    for (const b of adds.slice(i + 1))
      if (joined(a.added, b.added) !== joined(b.added, a.added) && ![...a.added, ...b.added].every((n) => n.startsWith("(")))
        return unknown(
          [a, b].map((l) => [...l.seen.values()].find((v) => v.spec)).filter(Boolean).map((v) => `${shown(v.file)} asks for "${v.spec}", which can't be read. `).join("") +
            (lost ? `${lost.says}, which can't be found, so what it loads isn't known. ` : "") +
            `${shown(a.file)} and ${shown(b.file)} can each set layers, and nothing says which of them loads first. ${lost ? 'Add that name to "paths" in your tsconfig.json' : "Import both from one file"}`,
        );
  const layers = [...new Set([...start.keys(), ...adds.flatMap((l) => l.added)])].filter((n) => !n.startsWith("("));
  const withIts = (before) => {
    const at = Math.max(-1, ...before.map((n) => layers.indexOf(n))) + 1;
    return [...layers.slice(0, at), "<its layers>", ...layers.slice(at)].join(", ");
  };
  return { layers, unread: [...new Set(says)], web: [...web].map(([what, before]) => ({ what, order: withIts(before) })) };
}
