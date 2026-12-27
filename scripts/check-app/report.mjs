/**
 * What check-app makes of what it found: the plain words and the level for each problem, one entry per thing on screen,
 * the printed report, the exit code, where the numbers go on a picture, and the command line. No browser and no files.
 */

/** "Fix": certainly wrong. "Look at": a judgment. */
const LEVELS = { fix: "Fix", look: "Look at" };

/** A contrast this far under what is needed is one a person agrees with; nearer than that is a look. */
const CLEARLY_FAINT = 0.8;

const fix = (weight, what, change) => ({ level: "fix", weight, what, change });
const look = (weight, what, change) => ({ level: "look", weight, what, change });

/** screen.js and crowding.js write their detail for the Artifact page checker; "(3 times)" and color talk aside, it is plain. */
const said = (detail = "") => detail.replace(/ \(\d+ times\)$/, "");
/** A link's words are the entry's name already, and screen.js has none for a link drawn by its own boxes. */
const link = (detail) => said(detail).replace(/^"[^"]*" /, "It ");

const RULES = {
  "script-crash": (d) =>
    d.held
      ? look(59, "A script on this page crashed, and check-app may have caused it by holding back what the page tried to send.", `If it happens without check-app too, fix the error: "${d.message}".`)
      : fix(99, "A script on this page crashed, so parts of it may be missing or dead.", `Fix the error: "${d.message}".`),
  "error-viewport": () =>
    fix(95, "A real phone shows the whole page shrunk, with tiny words (the picture here can't show that).", 'Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the page\'s head.'),
  "sideways-scroll": (d) =>
    /^the page scrolls sideways/.test(d.detail)
      ? fix(100, "The page slides sideways.", `Make this fit the window (${said(d.detail).replace("the page scrolls sideways: ", "")}): let it wrap, shrink, or scroll inside its own box.`)
      : look(58, "Something is cut off at the right edge of the window.", `${said(d.detail)}. Let it wrap, or scroll inside its own box, unless the cut is meant.`),
  "color-contrast": (d) => {
    const change = `Make the text darker or the background lighter (or the reverse on a dark look): the contrast is ${d.ratio} to 1 and needs ${d.need} to 1.`;
    return d.ratio < d.need * CLEARLY_FAINT ? fix(85 + (d.need - d.ratio), "These words are hard to read against their background.", change) : look(45, "These words are a little faint against their background.", change);
  },
  label: () => fix(90, "A screen reader can't say what this field is for.", "Give the field a visible label, joined to it with <label for>."),
  "select-name": () => fix(90, "A screen reader can't say what this list is for.", "Give the list a visible label, joined to it with <label for>."),
  "button-name": () => fix(89, "This button has no name: a screen reader only says \"button\".", "Put words in the button, or give an icon button an aria-label that says what it does."),
  "input-button-name": () => fix(89, "This button has no name.", "Give it a value that says what it does."),
  "aria-command-name": () => fix(88, "This control has no name.", "Put words in it, or give it an aria-label."),
  "aria-toggle-field-name": () => fix(88, "This switch or checkbox has no name.", "Join a label to it, or give it an aria-label."),
  "aria-input-field-name": () => fix(88, "This control has no name.", "Join a label to it, or give it an aria-label."),
  "link-name": () => fix(87, "This link has no name: a screen reader only says \"link\".", "Put words in the link, or give an icon link an aria-label that says where it goes."),
  "image-alt": () => fix(62, "This picture has no description for someone who can't see it.", 'Add alt text that says what it shows, or alt="" if it is only decoration.'),
  "input-image-alt": () => fix(88, "This picture button has no name.", "Add alt text that says what pressing it does."),
  "svg-img-alt": () => look(40, "This drawing has no description.", "Give it a title or an aria-label, or hide it from screen readers if it is decoration."),
  "role-img-alt": () => look(40, "This picture has no description.", "Give it an aria-label, or hide it from screen readers if it is decoration."),
  "no-focus": (d) =>
    d.typing
      ? look(55, "Tabbing to this field shows nothing but a blinking cursor.", "Give it a visible ring or border change when it has focus (:focus-visible).")
      : fix(75, "Tabbing to this shows nothing, so a keyboard user can't tell where they are.", "Give it a visible focus ring (:focus-visible); don't remove the outline without putting something in its place."),
  "dead-link": (d) =>
    d.handled || /runs a script|nothing on the page has that id/.test(d.detail)
      ? look(50, "This link may not go anywhere.", `${link(d.detail)}. Point it at a real address, or make it a button if it does something on this page.`)
      : fix(68, "Clicking this link does nothing.", `${link(d.detail)}. Point it at a real address, or make it a button if it does something on this page.`),
  "meta-viewport": () => fix(64, "People can't zoom in on a phone.", "Take user-scalable=no and maximum-scale out of the viewport tag."),
  "document-title": () => fix(35, "The browser tab has no name.", "Give the page a <title>."),
  "html-has-lang": () => fix(30, "A screen reader may read the page in the wrong language.", 'Set the language on the page: <html lang="en">.'),
  "nested-interactive": () => look(48, "One control sits inside another, so keyboard and screen reader users may not reach the inner one.", "Put them side by side."),
  "target-size": () => look(38, "This is small and close to its neighbor, so it is easy to tap the wrong one.", "Make it at least 24 by 24 pixels, or give it more room."),
  "link-in-text-block": () => look(36, "A link in this text is told apart by its color alone.", "Underline it."),
  "scrollable-region-focusable": () => look(34, "This area scrolls, and someone with only a keyboard may not be able to scroll it.", 'Give it tabindex="0" and a name.'),
  "frame-title": () => look(30, "An embedded frame has no name.", "Give the iframe a title."),
  "autocomplete-valid": () => look(28, "The browser may not fill this field in for people.", "Use a standard autocomplete value."),
  "hidden-label": (d) => look(52, "Once you type, nothing says what this field is for.", `${said(d.detail)}. Put a label above it.`),
  "hover-only": (d) => look(46, "Something here shows only with a mouse: not on a phone, and not with a keyboard.", `${said(d.detail)}. Show it all the time, or on focus too.`),
  "status-dot": (d) => look(44, "Only a color says how this stands.", `${said(d.detail)}. Put a word beside it.`),
  "status-swap": (d) => look(43, "The color seems to say the opposite of the words.", said(d.detail)),
  "number-align": (d) => look(22, "Numbers in a column don't line up.", `${said(d.detail)}. Align the column to the right.`),
  "number-clash": (d) => look(63, "Two numbers for the same thing disagree.", said(d.detail)),
  "total-off": (d) => look(63, "A total doesn't add up.", said(d.detail)),
  "left-off": (d) => look(63, "The amount left over doesn't add up.", said(d.detail)),
  "share-off": (d) => look(63, "The shares don't add up.", said(d.detail)),
  "squeezed-text": (d) => look(57, "Text is squeezed into a very narrow column.", `${said(d.detail)}. Give it more width, or stack the columns on a phone.`),
  "long-lines": (d) => look(20, "Lines of text are very long and tiring to read.", `${said(d.detail)}. Limit the width of the text (about 70 characters).`),
  "current-mark": (d) => look(42, "It's hard to tell which one is selected.", `${said(d.detail)}. Mark it with a fill, a line or a bolder weight.`),
  "reduced-motion": (d) => {
    const name = /the animation (\S+) moves/.exec(d.detail)?.[1];
    return look(18, "This still moves for someone who asked their device for less motion.", `Turn off ${name ? `the "${name}" animation` : "the movement"}, or keep only a fade, inside @media (prefers-reduced-motion: reduce).`);
  },
  crowding: (d) => {
    const touching = /^(.*?) is (\d+)px from the control beside it/.exec(said(d.detail));
    const change = touching
      ? `${/^"(input|select|textarea|button|a|div|span)"$/.test(touching[1]) ? "This control" : touching[1]} and the control next to it have ${touching[2] === "0" ? "no space" : `only ${touching[2]}px`} between them. Put at least 8px there.`
      : `${said(d.detail)}. Add space between them.`;
    return look(41, "Things are packed so tight that they read as one.", change);
  },
};

const markup = (change) => () => look(25, "A screen reader is told something about this that doesn't fit, so it may read it wrongly or skip it.", change);
Object.assign(RULES, {
  "aria-allowed-attr": markup("Remove the aria attribute that this kind of element doesn't take."),
  "aria-prohibited-attr": markup("Remove the aria attribute that this kind of element doesn't take, or give the element a role that does."),
  "aria-required-attr": markup("Add the aria attribute that its role needs."),
  "aria-required-children": markup("Put the items its role expects inside it, or take the role off."),
  "aria-required-parent": markup("Put it inside the list, menu or tab row its role belongs to, or take the role off."),
  "aria-valid-attr-value": markup("Fix the aria attribute: its value names nothing."),
  "aria-hidden-focus": markup("Don't hide it from screen readers while the keyboard can still reach it."),
  list: markup("Put only list items directly inside the list."),
  listitem: markup("Put the list item inside a <ul> or <ol>."),
});

/** The level and words for a problem. A rule with no words of its own (another of axe's) is a look, in axe's words. */
export function explain(rule, data = {}) {
  return RULES[rule]?.({ detail: "", ...data }) ?? look(25, `${data.help || rule}.`, "Change the markup so that this is true; a screen reader trips on it otherwise.");
}

/** A problem that says more than another on the same thing: only the first is kept. */
const COVERS = { label: ["hidden-label"], "select-name": ["hidden-label"], "aria-input-field-name": ["hidden-label"] };

const WIDTH_ORDER = (a, b) => a.width - b.width;
const uniq = (list) => [...new Set(list)];

/**
 * Raw findings, one per problem per element per window, as entries for the report: one per thing on screen, with all of
 * its problems, and the same problems on alike things (ten rows) once with a count. Worst first, numbered from 1.
 * A raw finding is { rule, data, thing: { key, shape, kind, words, near, component, selector }, view, rect }.
 */
export function group(raws) {
  const things = new Map();
  for (const raw of raws) {
    let t = things.get(raw.thing.key);
    if (!t) things.set(raw.thing.key, (t = { ...raw.thing, problems: new Map(), rects: new Map(), views: new Map() }));
    const problem = { rule: raw.rule, ...explain(raw.rule, raw.data) };
    const had = t.problems.get(raw.rule);
    if (!had || (had.level === "look" && problem.level === "fix") || (had.level === problem.level && problem.weight > had.weight)) t.problems.set(raw.rule, problem);
    t.views.set(raw.view.id, raw.view);
    if (raw.rect) t.rects.set(raw.view.id, raw.rect);
  }
  const alike = new Map();
  for (const t of things.values()) {
    for (const [rule, covered] of Object.entries(COVERS)) if (t.problems.has(rule)) covered.forEach((r) => t.problems.delete(r));
    const key = `${t.shape}|${[...t.problems.keys()].sort().join()}`;
    alike.set(key, [...(alike.get(key) ?? []), t]);
  }
  const items = [...alike.values()].map((set) => {
    const first = set[0];
    const problems = [...first.problems.values()].sort((a, b) => (a.level === b.level ? b.weight - a.weight : a.level === "fix" ? -1 : 1));
    const views = set.flatMap((t) => [...t.views.values()]);
    const perView = {};
    const boxes = {};
    for (const t of set) {
      for (const id of t.views.keys()) perView[id] = (perView[id] ?? 0) + 1;
      for (const [id, rect] of t.rects) (boxes[id] ??= []).push(rect);
    }
    return {
      level: problems[0].level,
      weight: problems[0].weight,
      name: nameOf(first),
      count: Math.max(...Object.values(perView)),
      others: uniq(set.slice(1).map((t) => t.words).filter((w) => w && w !== first.words)),
      problems: problems.map(({ weight, ...p }) => p),
      component: first.component,
      selector: first.selector.length > 100 ? `…${first.selector.slice(-99)}` : first.selector,
      // Only ever seen with a menu or dialog open: which one.
      after: views.every((v) => v.after !== undefined) ? views[0].after : undefined,
      seen: {
        widths: uniq([...views].sort(WIDTH_ORDER).map((v) => v.name)),
        themes: uniq(views.map((v) => v.theme)).sort().reverse(),
      },
      boxes,
      top: Math.min(...set.flatMap((t) => [...t.rects.values()].map((r) => r.y)), Infinity),
    };
  });
  items.sort((a, b) => Number(b.level === "fix") - Number(a.level === "fix") || b.weight - a.weight || b.problems.length - a.problems.length || a.top - b.top);
  return items.map(({ weight, top, ...item }, i) => ({ n: i + 1, ...item }));
}

const short = (text, max = 40) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** '"Remove" button', 'a field near "Email"', 'the page'. */
function nameOf({ kind, words, near }) {
  if (kind === "page") return "The page";
  if (words) return `"${short(words)}" ${kind}`;
  if (near) return `A ${kind} with no words, near "${short(near, 30)}"`;
  return `A ${kind} with no words`;
}

const toFix = (page) => page.items.some((i) => i.level === "fix");
/** Clean, but nobody said which screen this should be. */
const unsure = (page) => page.unsure && !toFix(page);

/** 2: a page was not checked, or it is clean and may not be the finished screen. 1: something to fix. 0: nothing to fix on
 * the screen that was named. */
export function exitCode(pages) {
  if (pages.some((p) => p.error || p.absent || unsure(p))) return 2;
  return pages.some(toFix) ? 1 : 0;
}

const CHECKED = "readable contrast, names and labels, a visible focus ring when tabbing, sideways scrolling, links that go nowhere, crowding, and the standard accessibility rules";
const NOT_JUDGED = "whether it looks good, whether the words are true, or whether anything works when pressed";
const things = (n, after) => `${n} ${n === 1 ? "problem" : "problems"} ${after}`;

export function textReport(pages, { open = false } = {}) {
  const out = [];
  for (const page of pages) {
    out.push(`check-app  ${page.url}`, "");
    if (page.status === 404) out.push("The server answered 404 for this address.", "");
    if (page.absent) out.push(page.absent, "");
    if (page.error) {
      out.push(`Not checked: ${page.error}`, "");
      if (page.items.length) out.push("What was found before that:", "");
    }
    const fixes = page.items.filter((i) => i.level === "fix").length;
    const looks = page.items.length - fixes;
    if (!page.error && !page.absent) {
      // Clean, and nobody said which screen: the doubt comes first, never "nothing to fix".
      if (unsure(page)) {
        out.push("I can't tell whether this is the finished screen. Look at the picture, or run it again with --has \"words only your finished screen shows\".", "");
        if (looks) out.push(`${things(looks, "to look at")}.`, "");
      } else out.push(fixes ? `Found ${things(fixes, "to fix")}${looks ? ` and ${looks} to look at` : ""}.` : looks ? `Nothing to fix. ${things(looks, "to look at")}.` : "Nothing to fix was found.", "");
    }
    for (const item of page.items) {
      out.push(`${item.n}. ${LEVELS[item.level]}: ${item.name}${item.count > 1 ? ` (${item.count} like this)` : ""}`);
      for (const p of item.problems) out.push(`   You'd notice: ${p.what}`, `   Change: ${p.change}`);
      if (item.others?.length) out.push(`   Also on: ${item.others.slice(0, 4).map((w) => `"${short(w, 24)}"`).join(", ")}${item.others.length > 4 ? ", and more" : ""}`);
      const where = [item.component && `the ${item.component} component`, item.selector].filter(Boolean).join(", ");
      const themes = page.views.some((v) => v.theme === "dark") ? `; ${item.seen.themes.join(" and ")}` : "";
      if (where) out.push(`   Where: ${where}`);
      out.push(`   Seen on: ${item.seen.widths.join(" and ")}${themes}${item.after !== undefined ? `, after opening "${short(item.after, 30)}"` : ""}${item.marked === false && item.selector ? " (not marked on a picture)" : ""}`, "");
    }
    if (page.views.length && !page.absent) {
      const sizes = uniq([...page.views].sort(WIDTH_ORDER).map((v) => `${v.name} (${v.width})`)).join(" and ");
      const themes = uniq(page.views.map((v) => v.theme)).sort().reverse().join(" and ");
      // A page cut short says above what was not done: nothing here claims it was.
      if (!page.error) out.push(`Checked on ${sizes}, ${themes}: ${CHECKED}.`);
      out.push(`Not judged: ${NOT_JUDGED}.`);
      for (const note of page.skipped) out.push(`Not checked: ${note}`);
      if (!open) out.push("Menus and dialogs were not opened; add --open to check them (this computer's addresses only).");
    }
    if (page.pictures.length) out.push("", page.absent || page.unmarked ? "Pictures:" : "Pictures (the numbers match the list above):", ...page.pictures.map((p) => `  ${p}`));
    out.push("");
  }
  return out.join("\n").trimEnd();
}

/**
 * A place for each box's number: beside its box and on top of no other marked box or number, or else beside its box
 * wherever it stays on the picture. Never on top of its own box, unless the box fills the picture.
 */
export function placeBadges(boxes, size, canvas, words = []) {
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const placed = [];
  return boxes.map((b) => {
    const gap = 4;
    const [left, right, above, below] = [b.x - size - gap, b.x + b.width + gap, b.y - size - gap, b.y + b.height + gap];
    const mid = b.y + (b.height - size) / 2;
    const spots = [
      [left, mid], [left, b.y], [b.x, above], [right, mid], [b.x, below], [left, above], [right, above], [left, below], [right, below],
      [b.x + b.width - size, above], [b.x + b.width - size, below], [left - size, mid], [right + size, mid],
    ].map(([x, y]) => ({ x: Math.round(x), y: Math.round(y), width: size, height: size }));
    // In the picture's margin: further off, but never over words. Level with its box, or else as near to that as is free.
    const margins = Array.from({ length: 16 }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (size + 2)).flatMap((dy) =>
      [0, canvas.width - size].map((x) => ({ x, y: Math.round(mid + dy), width: size, height: size })),
    );
    spots.push(...margins);
    const inside = (s) => s.x >= 0 && s.y >= 0 && s.x + size <= canvas.width && s.y + size <= canvas.height;
    const free = (s) => inside(s) && !placed.some((p) => hit(s, p)) && !words.some((w) => hit(s, w));
    const spot =
      spots.find((s) => free(s) && !boxes.some((o) => hit(s, o))) ??
      spots.find((s) => free(s) && !hit(s, b)) ??
      // A crowded margin: numbers may then overlap each other, which hides less than covering what the page says.
      { x: 0, y: Math.round(Math.max(0, Math.min(canvas.height - size, mid))), width: size, height: size };
    placed.push(spot);
    return { x: spot.x, y: spot.y };
  });
}

/** Whether an address is this computer's own. */
export function isLocalAddress(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return false;
  }
  return /^https?:$/.test(url.protocol) && /^(localhost|127(\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0|.+\.localhost)$/.test(url.hostname);
}

export const USAGE = "usage: node check-app.mjs <address> [<address> ...] [--out <folder>] [--json] [--widths 390,1280] [--theme light|dark|both] [--open] [--has \"words only the finished screen shows\"]";

export function parseArgs(argv) {
  const args = { targets: [], json: false, widths: [390, 1280], theme: "auto", open: false, has: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => (argv[i + 1] === undefined || argv[i + 1].startsWith("--") ? null : argv[++i]);
    if (a === "--json") args.json = true;
    else if (a === "--open") args.open = true;
    else if (a === "--help") return { help: `${USAGE}\n\nExit 0: nothing to fix on the screen --has names. 1: something to fix. 2: not checked, or clean without --has.` };
    else if (a === "--out") {
      if (!(args.out = value())) return { error: `--out needs a folder\n${USAGE}` };
    } else if (a === "--has") {
      if (!(args.has = value())?.trim()) return { error: `--has needs the words\n${USAGE}` };
    } else if (a === "--theme") {
      args.theme = value();
      if (!["light", "dark", "both"].includes(args.theme)) return { error: `--theme takes light, dark or both\n${USAGE}` };
    } else if (a === "--widths") {
      const widths = (value() ?? "").split(",").map(Number);
      if (!widths.length || widths.some((w) => !Number.isInteger(w) || w < 200 || w > 4000)) return { error: `--widths takes numbers such as 390,1280\n${USAGE}` };
      args.widths = [...new Set(widths)];
    } else if (a.startsWith("-")) return { error: `unknown option ${a}\n${USAGE}` };
    else args.targets.push(a);
  }
  if (!args.targets.length) return { error: USAGE };
  return args;
}
