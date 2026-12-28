import { expect, it, vi } from "vitest";
import { splitReply } from "./blocks";

const LIST = '{"type":"RowList.Root","children":[{"type":"RowList.Row","props":{"title":"Spinach","trailing":"1 day"}}]}';
const CHART = '{"type":"BarChart","props":{"data":[{"week":"Dec 21","dollars":163}],"x":"week","y":"dollars","summary":"Highest at $163"}}';
const BUTTON = '{"type":"Button","action":"send:What can I cook?","children":["What can I cook?"]}';
const FENCE = "```orrery\n";
const reply = `Use the **spinach** first. It has \`1 day\` left.\n\n${FENCE}${LIST}\n${CHART}\n${BUTTON}\n\`\`\``;
const types = (text: string, how?: Parameters<typeof splitReply>[1]) =>
  splitReply(text, how).parts.map(({ node }) => (node as { type?: string } | undefined)?.type);

it("the words, then each line of the fence", () => {
  const { words, parts, coming } = splitReply(reply);
  expect(words).toBe("Use the **spinach** first. It has `1 day` left.");
  expect(parts.map((p) => p.node)).toEqual([LIST, CHART, BUTTON].map((l) => JSON.parse(l)));
  expect(coming).toBeUndefined();
});

it("no fence is only words, exactly as written", () => {
  for (const text of ["You have 1.2 kg.", "Run it:\n\n```ts\nconst a = 1;\n```\n\nThen rest.\n", "a `b` c\r\nd", ""])
    expect(splitReply(text)).toEqual({ words: text, parts: [], coming: undefined });
});

it("at every character, it never throws, never shows code before its end, and only ever adds", () => {
  for (const how of ["arriving", "cut", "whole"] as const) {
    let before = 0;
    for (let i = 0; i <= reply.length; i++) {
      const { words, parts } = splitReply(reply.slice(0, i), how);
      // One that says it is whole and has no fence yet is its words, to the last backtick.
      if (how === "whole" && i < reply.indexOf(FENCE) + FENCE.length - 1) expect(words).toBe(reply.slice(0, i));
      else expect(words, `${how} ${i}`).not.toMatch(/```|\{|\}|orrery|"type"/);
      expect(reply.startsWith(words), `${how} ${i}`).toBe(true);
      const good = parts.filter((p) => p.node !== undefined).length;
      expect(good).toBeGreaterThanOrEqual(before);
      before = good;
      // Only a reply that says it is whole can have a bad part here: a line it never finished.
      if (how !== "whole") expect(good).toBe(parts.length);
    }
    expect(before).toBe(3);
  }
});

it("draws a line when it ends, not before", () => {
  const start = `Here.\n\n${FENCE}${LIST}`;
  expect(types(start, "arriving")).toEqual([]);
  expect(types(`${start}\n`, "arriving")).toEqual(["RowList.Root"]);
  // Cut off there, a line that happens to be complete is kept.
  expect(types(start, "cut")).toEqual(["RowList.Root"]);
});

it("says what is on its way, once the line has named it", () => {
  const coming = (rest: string) => splitReply(`Here.\n\n${FENCE}${rest}`, "arriving").coming;
  expect(coming("")).toBeUndefined();
  expect(coming('{"type":"RowLi')).toBeUndefined();
  expect(coming('{"type":"RowList.Root","chil')).toBe("a list");
  expect(coming('{"type":"Table.Root"')).toBe("a table");
  expect(coming('{"type":"BarChart"')).toBe("a chart");
  expect(coming('{"type":"Steps.Root"')).toBe("the steps");
  // A box says what is in it.
  expect(coming('{"type":"Section","props":{"title":"Spending"},"children":[')).toBeUndefined();
  expect(coming('{"type":"Section","children":[{"type":"LineChart","props"')).toBe("a chart");
  expect(coming(`${LIST}\n`)).toBeUndefined();
});

it("a bad line drops alone", () => {
  for (const bad of ['{"type":"Text","children":["a"', "not json", '{"type":,}', "]}"]) {
    const { parts } = splitReply(`Hi.\n${FENCE}${LIST}\n${bad}\n${BUTTON}\n\`\`\``);
    expect(parts.map((p) => (p.node === undefined ? "bad" : "ok")), bad).toEqual(["ok", "bad", "ok"]);
  }
});

it("a whole tree is unwrapped, on one line or many, and so are a list of parts and a part over many lines", () => {
  const tree = { brand: "orrery", root: JSON.parse(LIST) };
  const both = [JSON.parse(LIST), JSON.parse(CHART)];
  const fenced = (body: string) => splitReply(`Hi.\n\n${FENCE}${body}\n\`\`\``).parts.map((p) => p.node);
  expect(fenced(JSON.stringify(tree))).toEqual([tree.root]);
  expect(fenced(JSON.stringify(tree, null, 2))).toEqual([tree.root]);
  expect(fenced(JSON.stringify(both))).toEqual(both);
  expect(fenced(JSON.stringify(both, null, 2))).toEqual(both);
  expect(fenced(both.map((b) => JSON.stringify(b, null, 2)).join("\n"))).toEqual(both);
});

it("other code stays in the words, an orrery fence inside it too", () => {
  const text = "Write it like this:\n\n````md\n```orrery\n{}\n```\n````\n\nThat is all.";
  expect(splitReply(text)).toEqual({ words: text, parts: [], coming: undefined });
});

it("bends to a fence written loosely", () => {
  for (const text of [
    `Hi.\n\`\`\`Orrery\r\n${LIST}\r\n\`\`\`\r\n`,
    `Hi.\n\n  \`\`\`json orrery\n${LIST}\n  \`\`\``,
    `Hi.\n\n\`\`\`orrery ${LIST}\`\`\``,
    `Hi.\n\n${FENCE}${LIST}`,
  ]) {
    expect(types(text), text).toEqual(["RowList.Root"]);
    expect(splitReply(text).words.trim(), text).toBe("Hi.");
  }
});

it("words after the fence are kept, and a second fence is read", () => {
  const { words, parts } = splitReply(`One.\n\n${FENCE}${LIST}\n\`\`\`\n\nTwo.\n\n${FENCE}${BUTTON}\n\`\`\`\n\nThree.`);
  expect(words).toBe("One.\n\nTwo.\n\nThree.");
  expect(parts).toHaveLength(2);
});

it("nothing but a fence leaves no words", () => {
  expect(splitReply(`${FENCE}${LIST}\n\`\`\``)).toMatchObject({ words: "", parts: [{ line: LIST }] });
  expect(splitReply(`${FENCE}\`\`\``)).toEqual({ words: "", parts: [], coming: undefined });
});

it("words that mention a fence inside a sentence are words", () => {
  const text = "Start it with ```orrery and end it with ```.\n\nThen `1.2 kg` of rice.";
  for (const how of ["arriving", "cut", "whole"] as const) expect(splitReply(text, how)).toEqual({ words: text, parts: [], coming: undefined });
  expect(splitReply(`${text}\n\n${FENCE}${LIST}\n\`\`\``)).toMatchObject({ words: text, parts: [{ line: LIST }] });
});

it("a line too deep or too long to read drops alone, unread", () => {
  const parse = vi.spyOn(JSON, "parse");
  const nested = (n: number) => `${"[".repeat(n)}${"]".repeat(n)}`;
  const deep = `{"type":"Text","children":${nested(100_000)}}`;
  for (const bad of [nested(100_000), "[".repeat(100_000), deep, `{"type":"Text","text":"${"a".repeat(200_000)}"}`]) {
    parse.mockClear();
    const { parts, words } = splitReply(`Hi.\n\n${FENCE}${LIST}\n${bad}\n${BUTTON}\n\`\`\``);
    expect(words).toBe("Hi.");
    expect(parts.map((p) => p.node !== undefined)).toEqual([true, false, true]);
    expect(Math.max(...parse.mock.calls.map(([text]) => text.length))).toBeLessThan(60_000);
  }
  // Short enough to read, and still too deep.
  parse.mockClear();
  expect(splitReply(`${FENCE}${nested(1000)}\n\`\`\``).parts.map((p) => p.node)).toEqual([undefined]);
  expect(parse).not.toHaveBeenCalled();
  parse.mockRestore();
  // A bracket in a string isn't depth.
  expect(types(`${FENCE}{"type":"Text","text":"${"[".repeat(500)}\\"["}\n\`\`\``)).toEqual(["Text"]);
});

it("junk costs what its length does", () => {
  const junk: Record<string, (n: number) => string> = {
    "backticks, then a word": (n) => `${"`".repeat(n)}x`,
    "words, then backticks": (n) => `Hi ${"`".repeat(n)}x`,
    "backticks with spaces": (n) => `${"` ".repeat(n)}!`,
    "spaces after a tick": (n) => `\`${" ".repeat(n)}!`,
    "backticks in a fence": (n) => `${FENCE}${"`".repeat(n)}x`,
    "mentions": (n) => "a ```orrery ".repeat(n / 8),
    "mentions over blank lines": (n) => "a ```orrery\n\n\n\n".repeat(n / 8),
    "a mention, then blank lines": (n) => `a \`\`\`orrery${"\n".repeat(n)}`,
    "mentions with a part": (n) => "a ```orrery {".repeat(n / 8),
    "mentions with a part, then backticks": (n) => `${"a ```orrery {".repeat(n / 16)}${"`".repeat(n)}`,
    "mentions with a string, then backticks": (n) => `${'a ```orrery {"'.repeat(n / 16)}${"`".repeat(n)}`,
    "a type with no end": (n) => `${FENCE}{"type":"${"a".repeat(n)}`,
    "lines that open": (n) => `${FENCE}${"{\n".repeat(n)}`,
    "lines that hold on": (n) => `${FENCE}[\n${"  1,\n".repeat(n)}`,
    "lines of nothing": (n) => `${FENCE}${"x\n".repeat(n)}`,
  };
  // The best of five, so a busy machine doesn't count. Under a millisecond is noise.
  const cost = (text: string) =>
    Math.max(
      1,
      Math.min(
        ...Array.from({ length: 5 }, () => {
          const start = performance.now();
          for (const how of ["arriving", "cut", "whole"] as const) splitReply(text, how);
          return performance.now() - start;
        }),
      ),
    );
  // Eight times the length: about 8 times the work, and 64 if it grew with the square.
  for (const [name, of] of Object.entries(junk)) expect(cost(of(16_000)) / cost(of(2_000)), name).toBeLessThan(24);
}, 120_000);

it("draws a fence that starts on the line of the words, and never shows a backtick of it", () => {
  const starts = [
    ["Here it is. ", FENCE],
    ["Here it is. ", "```orrery "],
    ["Here it is.", "````json orrery  "],
    ["Use `1 day` or ```npm test```. ", "```orrery "],
    ["The mark is ```orrery, like this: ", FENCE],
    ["", "```orrery "],
    ["One.\n\nTwo: ", "```orrery\r\n"],
    ...["\n\n", "\n\n\n\n", "\n  \n", "\n \t\n\n", "\r\n\r\n", "\r\n\r\n  \r\n"].map((blank) => ["Here it is. ", `\`\`\`orrery${blank}`]),
  ];
  for (const [before, opens] of starts) {
    const text = `${before}${opens}${LIST}\n${BUTTON}\n\`\`\`\nThat is all.`;
    for (const how of ["arriving", "cut", "whole"] as const) {
      expect(types(text, how), text).toEqual(["RowList.Root", "Button"]);
      expect(splitReply(text, how).words, text).toBe([before.trim(), "That is all."].filter(Boolean).join("\n\n"));
    }
    const end = text.lastIndexOf("```") + 3;
    for (const how of ["arriving", "cut"] as const)
      for (let i = 0; i <= end; i++) {
        const { words } = splitReply(text.slice(0, i), how);
        // Stopped right there, its ticks close the code the mention opened.
        if (how === "cut" && words.endsWith("like this: ```")) continue;
        // Only what is before the fence is ever shown, whatever the split.
        expect(before.startsWith(words), `${how} ${i}: ${words}`).toBe(true);
        if (i >= before.length) expect(words.trim(), `${how} ${i}`).toBe(before.trim());
      }
  }
});

it("a finished reply keeps every backtick, and a stopped one those that close code", () => {
  for (const text of ["Run it with ```npm test```", "Run `npm test`", "Two: ``a`` and ``b``", "Press `", "It ends in ```", "```", "So: ```or"])
    expect(splitReply(text), text).toEqual({ words: text, parts: [], coming: undefined });
  for (const text of ["Run it with ```npm test```", "Run `npm test`", "Two: ``a`` and ``b``"]) expect(splitReply(text, "cut").words).toBe(text);
});

it("a line that ends in a mention is words, unless a part starts under it", () => {
  for (const after of ["", "\n", "\n\n", "\n  \n\n", "\r\n\r\n", "\nIt goes first.", "\n \n\nIt goes first.", "\r\n\r\nIt goes first.", "\n\nIt goes first.\n\nThen the rest."]) {
    const text = `The mark is \`\`\`orrery${after}`;
    expect(splitReply(text), text).toEqual({ words: text, parts: [], coming: undefined });
    if (after.trim()) expect(splitReply(text, "arriving").words, text).toBe(text);
  }
  // Shown in full inside a sentence, it is an example, whatever it holds.
  for (const part of ['{"type":"Text"}', '{"text":"```"}']) {
    const example = `Write \`\`\`orrery ${part}\`\`\` to draw.\n\nThat is all.`;
    expect(splitReply(example)).toEqual({ words: example, parts: [], coming: undefined });
  }
  // A fence on its own line draws a part with backticks in its text.
  const code = '{"type":"Text","text":"Run ```npm test``` first"}';
  expect(splitReply(`Hi.\n${FENCE}${code}\n\`\`\``)).toMatchObject({ words: "Hi.", parts: [{ line: code, node: JSON.parse(code) }] });
});
