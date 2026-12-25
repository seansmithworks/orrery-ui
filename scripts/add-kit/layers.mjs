// The order an app's cascade layers have before Orrery is added, worked out as a browser does it: a layer takes its place
// the first time it is mentioned, on any line, block or import, with imports read where they stand. Only a layer's first
// name counts here, since Orrery adds nothing between the layers inside another.
//
// Which stylesheet comes first is read from the code: from the app's entry file, imports are followed in order. What
// nothing reaches that way loads at some other time. When that leaves the order open, this says why and names no order.
// Not seen: stylesheets that a package's own JavaScript asks for.
import fs from "node:fs";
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
const PARENS = "\\((?:[^()]|\\([^()]*\\))*\\)";
/** Words after an import that say nothing about a window: @supports, and Tailwind's own. */
const ASIDE = new RegExp(`\\b(?:supports|prefix|source|theme)${PARENS}|\\bimportant\\b`, "gi");
const ALWAYS = /^(?:(?:only\s+)?screen|all)?$/i;
/** They serve fonts, and no layers. */
const FONTS = /^(https?:)?\/\/(fonts\.googleapis\.com|fonts\.bunny\.net|use\.typekit\.net|api\.fontshare\.com|rsms\.me)\//;
const TAILWIND = "@layer theme, base, components, utilities;";

/** The app's layers, lowest first; or `why` they can't be known. `unread` holds stylesheets that couldn't be opened. */
export function layersOf(app, files, copy) {
  const read = (f) => fs.readFileSync(f, "utf8");
  const shown = (f) => path.relative(app, f).split(path.sep).join("/");
  const ours = (f) => f === copy || f.startsWith(copy + path.sep);
  const unread = [];

  const aliases = ["tsconfig.json", "tsconfig.app.json", "jsconfig.json"].flatMap((f) => {
    const { baseUrl = ".", paths = {} } = json(path.join(app, f)).compilerOptions ?? {};
    return Object.entries(paths).flatMap(([from, to]) => to.map((t) => [from, path.resolve(app, baseUrl, t)]));
  });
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
    spec = spec.replace(/[?#].*$/, "").replace(/^~(?=[^/])/, "");
    const dir = path.dirname(from);
    if (spec.startsWith("/")) return open(path.join(app, spec), css) ?? open(path.join(app, "public", spec), css);
    if (spec.startsWith(".")) return open(path.resolve(dir, spec), css);
    for (const [alias, to] of aliases) {
      const [head, tail] = alias.split("*");
      if (tail === undefined ? spec !== alias : !(spec.startsWith(head) && spec.endsWith(tail))) continue;
      const at = open(tail === undefined ? to : to.replace("*", spec.slice(head.length, spec.length - tail.length)), css);
      if (at) return at;
    }
    return (inCss && open(path.resolve(dir, spec), css)) || (css && inPackage(spec, dir)) || open(path.join(app, spec), css);
  };

  let unnamed = 0;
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
        const rest = link[3].replace(ASIDE, " ");
        if (/\breference\b/.test(rest) || spec.startsWith("sass:")) return;
        const named = rest.match(new RegExp(`(?:^|\\s)layer(${PARENS})?(?=\\s|$)`, "i"));
        const media = rest.replace(named?.[0] ?? "", " ").trim();
        const then = ALWAYS.test(media) ? now : `@media ${media}`;
        if (named) return named[1]?.slice(1, -1).trim() ? add(first(named[1].slice(1, -1)), then) : none();
        if (FONTS.test(spec)) return;
        const at = /^(https?:)?\/\//.test(spec) ? null : find(spec, file, true, true);
        if (at && (ours(at) || above.includes(at))) return;
        if (at) mention(seen, at, read(at), then, [...above, at]);
        else if (spec === "tailwindcss") mention(seen, file, TAILWIND, then);
        else if (!spec.startsWith("tailwindcss/")) unread.push(`${shown(file)} asks for "${spec}"`);
        return;
      }
      if (!body) return;
      const media = head.match(/^@media\b([\s\S]*)$/i);
      const then = media && !ALWAYS.test(media[1].trim()) ? `@media ${media[1].trim()}` : now;
      for (const node of body) walk(node, then);
    }
    return seen;
  }

  // The stylesheets, in the order the entry file reaches them.
  const code = files.filter((f) => CODE.test(f));
  const reached = [];
  const styles = (f) => [...read(f).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const sheet = (f) => ({ file: f, text: CSS.test(f) ? read(f) : styles(f) });
  const visited = new Set();
  let lost = false;
  const follow = (file) => {
    if (visited.has(file) || ours(file)) return;
    visited.add(file);
    if (CSS.test(file)) return reached.push(file);
    const text = read(file);
    const html = file.endsWith(".html");
    const specs = html
      ? [...text.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(?:link\b(?=[^>]*stylesheet)[^>]*\shref|script\b[^>]*\ssrc)=["']([^"']+)["']/gi)].map((m) => m[1])
      : [...bare(text, "code").matchAll(/(?<![\w$.])(?:import|export)(?!\s+type\s)\s*(?:[\w$\s{},*]*?\bfrom\s*)?(["'])([^"'\n]+)\1/g)].map((m) => m[2]);
    for (const spec of specs) {
      if (/^(https?:)?\/\//.test(spec)) continue;
      const css = CSS.test(spec.replace(/[?#].*$/, ""));
      const at = find(spec, file, css, false);
      if (at) {
        if (css || (CODE.test(at) && !at.includes(`${path.sep}node_modules${path.sep}`))) follow(at);
      } else if (css) unread.push(`${shown(file)} asks for "${spec}"`);
      // A package's code is its own. Any other name leads to a file of the app's that this can't find.
      else if (/^([.~#/]|@\/)/.test(spec) && !/\.(?![cm]?[jt]sx?$)\w+([?#].*)?$/.test(spec)) lost = true;
    }
    // A component's own <style> comes with it.
    if (/<style/i.test(text)) reached.push(file);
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
  if (lost) reached.length = 0;
  const rest = [...new Set([...named, ...files.filter((f) => CSS.test(f) && !inside.has(f)), ...code.filter((f) => /<style/i.test(read(f)))])].filter((f) => !reached.includes(f) && !ours(f));

  const start = new Map();
  for (const f of reached) {
    const { file, text } = sheet(f);
    mention(start, file, text, "", [file]);
  }
  const later = rest.map((f) => {
    const seen = mention(new Map([...start].map(([name, at]) => [name, { ...at }])), f, sheet(f).text, "", [f]);
    return { file: f, seen, added: [...seen.keys()].slice(start.size) };
  });

  const problem = (seen) => {
    const names = [...seen.keys()];
    for (const [i, name] of names.slice(0, -1).entries()) {
      const { file, when } = seen.get(name);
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
        return unknown(`${shown(a.file)} and ${shown(b.file)} each set layers, and nothing says which of them loads first`);
  const layers = [...new Set([...start.keys(), ...adds.flatMap((l) => l.added)])].filter((n) => !n.startsWith("("));
  return { layers, unread: [...new Set(says)] };
}
