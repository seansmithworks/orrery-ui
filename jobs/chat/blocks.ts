/**
 * A reply that can hold drawn parts: words, then a code fence marked `orrery` with one part a line, each a JSON node
 * { type, props, children } of the kit's catalog. This splits one, whole or still arriving. It reads JSON and nothing
 * else: whether a part is a good one is for whoever draws it.
 *
 * A line is a part once it has ended, so each is drawn whole, and a bad one drops alone. A reply that bends the format
 * is still read: a whole tree ({ root }) is unwrapped, a list of parts is each of them, and a part may run over lines.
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

const OPENS = /^(.*?)`{3,}[ \t]*(?:json[ \t]+)?orrery\b[ \t]*(.*)$/i;
const CODE = /^ {0,3}(`{3,}|~{3,})/;
/** A line that ends in backticks closes the fence: a JSON line can't end in one. */
const CLOSES = /^(.*?)`{3,}[ \t]*$/;

/** The last line of the words, without what may be the start of a fence. */
function withoutHalfAFence(line: string) {
  const half = /(`+|~+)[ \t]*([a-z \t]*)$/i.exec(line);
  if (!half) return line;
  const [, ticks, said] = half;
  const before = line.slice(0, half.index);
  const word = said.trim().toLowerCase();
  const could =
    ticks.length < 3 ? !before.trim() && !word : ["orrery", "json orrery"].some((name) => name.startsWith(word));
  return could ? before : line;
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

/** Reads the lines of a fence. What it holds is the start of a part that isn't JSON yet. */
function reader(parts: ReplyPart[]) {
  let held = "";
  const drop = () => {
    if (held.trim()) parts.push({ line: held });
    held = "";
  };
  return {
    line(line: string) {
      if (!line.trim()) return;
      const alone = parse(line);
      // A line at the edge that is a part, or starts one, ends what came before it.
      if (/^[{[]/.test(line) && (isNode(alone) || /^[{[]\s*("|\{|$)/.test(line))) drop();
      const whole = held ? parse(`${held}\n${line}`) : alone;
      if (isNode(whole)) {
        parts.push(...partsOf(held ? `${held}\n${line}` : line, whole));
        held = "";
      } else held += held ? `\n${line}` : line;
    },
    held: () => held,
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
      const opens = code === undefined && OPENS.exec(raw.replace(/\r$/, ""));
      if (!opens) {
        words.at(-1)!.push(last && code === undefined ? withoutHalfAFence(raw) : raw);
        const mark = CODE.exec(raw)?.[1];
        if (code === undefined) code = mark;
        else if (mark?.startsWith(code) && !raw.trim().slice(mark.length)) code = undefined;
        return;
      }
      words.at(-1)!.push(opens[1]);
      words.push([]);
      inside = true;
      raw = opens[2];
    }
    const closes = CLOSES.exec(raw.replace(/\r$/, ""));
    const line = closes ? closes[1] : raw;
    if (closes) inside = false;
    // The start of the closing fence says nothing yet.
    const rest = last && !closes ? line.replace(/`+$/, "") : line;
    if (last && !closes && how === "arriving") {
      const types = `${fence.held()}\n${rest}`.matchAll(/"type"\s*:\s*"(\w+)[.\w]*"/g);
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
