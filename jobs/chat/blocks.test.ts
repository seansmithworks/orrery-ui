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

it("cut at every character, it never throws, never shows code, and only ever adds", () => {
  for (const how of ["arriving", "cut", "whole"] as const) {
    let before = 0;
    for (let i = 0; i <= reply.length; i++) {
      const { words, parts } = splitReply(reply.slice(0, i), how);
      expect(words, `${how} ${i}`).not.toMatch(/```|\{|\}|orrery|"type"/);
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

it("only a fence at the start of a line opens one: words that mention it are words", () => {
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
  parse.mockRestore();
  // A bracket in a string isn't depth.
  expect(types(`${FENCE}{"type":"Text","text":"${"[".repeat(500)}\\"["}\n\`\`\``)).toEqual(["Text"]);
});

it("junk costs what its length does", () => {
  const n = 30_000;
  const junk = {
    "backticks, then a word": `${"`".repeat(n)}x`,
    "backticks with spaces": `${"` ".repeat(n)}!`,
    "spaces after a tick": `\`${" ".repeat(n)}!`,
    "backticks in a fence": `${FENCE}${"`".repeat(n)}x`,
    "a type with no end": `${FENCE}{"type":"${"a".repeat(n)}`,
    "lines that open": `${FENCE}${"{\n".repeat(n)}`,
    "lines that hold on": `${FENCE}[\n${"  1,\n".repeat(n)}`,
    "lines of nothing": `${FENCE}${"x\n".repeat(n)}`,
  };
  for (const [name, text] of Object.entries(junk)) {
    const start = performance.now();
    for (const how of ["arriving", "whole"] as const) splitReply(text, how);
    // A few milliseconds. When the cost grew with the square of the length, it was seconds.
    expect(performance.now() - start, name).toBeLessThan(1000);
  }
}, 120_000);
