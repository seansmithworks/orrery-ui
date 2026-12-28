/**
 * A reply that can hold drawn parts: words, then a code fence marked `orrery` with one part a line, each a JSON node
 * { type, props, children } of the kit's catalog. This splits one, whole or still arriving. It reads JSON and nothing
 * else: whether a part is a good one is for whoever draws it.
 *
 * A line is a part once it has ended, so each is drawn whole, and a bad one drops alone. A reply that bends the format
 * is still read: a whole tree ({ root }) is unwrapped, a list of parts is each of them, and a part may run over lines.
 *
 * What a model sends can be anything, and it is split again with every word that arrives: each pattern here reads a
 * line once, and no JSON is parsed before its brackets are known to close.
 */

export type ReplyPart = {
  /** As it was written. The same for as long as the part is there. */
  line: string;
  /** What it says; left out when it isn't JSON. */
  node?: unknown;
};

export type ReplyBlocks = {
  /** Markdown, without the fence. */
  words: string;
  parts: ReplyPart[];
  /** The part being written, for "Adding ...", once its line has said what it is. */
  coming?: string;
};

/** What a person would call each part. A part that only holds others isn't here: it goes by what is in it. */
const CALLED: Record<string, string> = {
  RowList: "a list",
  DataList: "a list",
  Table: "a table",
  Steps: "the steps",
  BarChart: "a chart",
  LineChart: "a chart",
  Figure: "a number",
  Callout: "a note",
  Button: "a button",
};

/** At the start of a line, with or without its first part. */
const OPENS = /^ {0,3}`{3,}[ \t]*(?:json[ \t]+)?orrery\b[ \t]*(.*)$/i;
/** Anywhere in a line. */
const MARKS = /(^|[^`])`{3,}[ \t]*(?:json[ \t]+)?orrery\b[ \t]*/gi;
const STARTS = /^\s*[{[]/;
const CODE = /^ {0,3}(`{3,}|~{3,})/;
/** What may be the start of a fence, at the end of the last line so far. */
const HALF = /(^|[^`])(`+)([a-z \t]*)$/i;

/** A part longer than this, or with brackets nested deeper, is a bad one. Safari can't hold what is nested for long. */
const LONGEST = 50_000;
const DEEPEST = 100;

/** The line up to the backticks that end it. */
function beforeTicks(line: string) {
  let end = line.length;
  while (line[end - 1] === "`") end--;
  return line.slice(0, end);
}

/** Backticks before the end of a line close its fence there, unless they are in a string. */
function closesInside(line: string) {
  const at = beforeTicks(line).indexOf("```");
  return at >= 0 && opened(line.slice(0, at)) !== undefined;
}

/**
 * A fence that starts after words on their line: those words, and what follows its mark. Its first part comes next, here
 * or on the next line that isn't blank; without one, or with the fence closed inside the sentence, it is only a mention.
 * While there is no such line yet, a reply that isn't whole holds the mark back.
 */
function opensAfterWords(line: string, below: () => string | undefined, whole: boolean) {
  for (const mark of line.matchAll(MARKS)) {
    const rest = line.slice(mark.index + mark[0].length);
    if (rest ? STARTS.test(rest) && !closesInside(rest) : STARTS.test(below() ?? (whole ? "" : "{"))) return { before: line.slice(0, mark.index + mark[1].length), rest };
  }
  return undefined;
}

/** The last line of the words, without what may be the start of a fence. A reply that was cut keeps ticks that close code. */
function withoutHalfAFence(line: string, cut: boolean) {
  const half = HALF.exec(line);
  if (!half) return line;
  const [, before, ticks, said] = half;
  const could = ticks.length < 3 ? !said : ["orrery", "json orrery"].some((name) => name.startsWith(said.trim().toLowerCase()));
  const closes = cut && !said.trim() && line.match(/`+/g)!.filter((run) => run.length === ticks.length).length % 2 === 0;
  return could && !closes ? line.slice(0, half.index + before.length) : line;
}

const isNode = (value: unknown) => typeof value === "object" && value !== null;
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The parts of one value: a tree is its root, a list is each of its items. */
function partsOf(line: string, value: unknown): ReplyPart[] {
  if (Array.isArray(value)) return value.map((node) => ({ line: JSON.stringify(node), node }));
  const { root } = value as { root?: unknown };
  return [{ line, node: isNode(root) ? root : value }];
}

/** How many brackets a line leaves open, or nothing when it can't be JSON whatever comes after it. */
function opened(line: string, before = 0) {
  if (line.length > LONGEST) return undefined;
  let depth = before;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") {
      if (++depth > DEEPEST) return undefined;
    } else if ((c === "}" || c === "]") && --depth < 0) return undefined;
  }
  return quoted ? undefined : depth;
}

/** Reads the lines of a fence. What it holds is the start of a part that isn't JSON yet, or junk. */
function reader(parts: ReplyPart[]) {
  let held: string[] = [];
  let length = 0;
  /** The brackets open so far; nothing once it is junk. */
  let open: number | undefined = 0;
  const clear = () => {
    held = [];
    length = 0;
    open = 0;
  };
  const drop = () => {
    if (held.length) parts.push({ line: held.join("\n") });
    clear();
  };
  return {
    line(line: string) {
      if (!line.trim()) return;
      const alone = opened(line) === 0 ? parse(line) : undefined;
      // A line at the edge that is a part, or starts one, ends what came before it.
      if (/^[{[]/.test(line) && (isNode(alone) || /^[{[]\s*("|\{|$)/.test(line))) drop();
      if (!held.length && isNode(alone)) {
        parts.push(...partsOf(line, alone));
        return;
      }
      held.push(line);
      length += line.length + 1;
      if (open !== undefined) open = length > LONGEST ? undefined : opened(line, open);
      if (open !== 0) return;
      // Its brackets have closed, so it is a part now or never.
      const text = held.join("\n");
      const whole = parse(text);
      if (isNode(whole)) {
        parts.push(...partsOf(text, whole));
        clear();
      } else open = undefined;
    },
    held: () => held.join("\n"),
    drop,
  };
}

/**
 * `arriving` while more is on its way, `cut` for a reply that was stopped or broke off: what it was in the middle of
 * is left out without a word. In a `whole` one, a line that never finished is a bad part.
 */
export function splitReply(text: string, how: "arriving" | "cut" | "whole" = "whole"): ReplyBlocks {
  const parts: ReplyPart[] = [];
  /** The words before, between and after the fences. */
  const words: string[][] = [[]];
  const fence = reader(parts);
  let inside = false;
  let code: string | undefined;
  let coming: string | undefined;

  const lines = text.split("\n");
  lines.forEach((raw, i) => {
    const last = i === lines.length - 1;
    if (!inside) {
      const line = raw.replace(/\r$/, "");
      const below = () => {
        let next = i + 1;
        while (next < lines.length && !lines[next].trim()) next++;
        return lines[next];
      };
      const alone = OPENS.exec(line);
      const opens = code !== undefined ? undefined : alone ? { before: "", rest: alone[1] } : opensAfterWords(line, below, how === "whole");
      if (!opens) {
        words.at(-1)!.push(last && code === undefined && how !== "whole" ? withoutHalfAFence(raw, how === "cut") : raw);
        const mark = CODE.exec(raw)?.[1];
        if (code === undefined) code = mark;
        else if (mark?.startsWith(code) && !raw.trim().slice(mark.length)) code = undefined;
        return;
      }
      words.at(-1)!.push(opens.before);
      words.push([]);
      inside = true;
      raw = opens.rest;
    }
    // A line that ends in backticks closes the fence: a JSON line can't end in one.
    const line = raw.trimEnd();
    const text = beforeTicks(line);
    const closes = line.length - text.length >= 3;
    if (closes) inside = false;
    // The start of the closing fence says nothing yet.
    const rest = last || closes ? text : line;
    if (last && !closes && how === "arriving") {
      const types = `${fence.held()}\n${rest}`.matchAll(/"type"\s*:\s*"(\w+)(?:\.\w+)?"/g);
      coming = [...types].map(([, name]) => CALLED[name]).find(Boolean);
      return;
    }
    fence.line(rest);
    if (closes) fence.drop();
  });
  if (inside && how === "whole") fence.drop();

  if (words.length === 1) return { words: words[0].join("\n"), parts, coming };
  return {
    words: words
      .map((some) => some.join("\n").trim())
      .filter(Boolean)
      .join("\n\n"),
    parts,
    coming,
  };
}
