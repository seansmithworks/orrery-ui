// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import MarkdownToJSX from "markdown-to-jsx/react";
import { describe, expect, it, vi } from "vitest";
import { Markdown } from "./Markdown";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The real one, counted. */
vi.mock("markdown-to-jsx/react", async (original) => {
  const real = await original<typeof import("markdown-to-jsx/react")>();
  return { ...real, default: vi.fn(real.default) };
});

const draw = (text: string) => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<Markdown text={text} />);
  return host;
};

const SAMPLE = `# Heading

A paragraph with **bold**, _italic_, ~~struck~~, \`code\`, a [link](https://example.com/a?b=1) and ![a chart](https://example.com/c.png).

- one
- two

  still two

- [x] done

1. first

2. second

\`\`\`ts
const a = "<b>";

const b = 2;
\`\`\`

| A | B |
| --- | --- |
| 1 | <img src=x onerror=alert(1)> |

> quoted
> more

<script>alert(1)</script>

<div class="x">
block
</div>

[bad](javascript:alert(1)) <javascript:alert(2)> ![d](data:image/png;base64,AAAA) https://example.org

***

The end.`;

const ALLOWED = new Set(
  "H1 H2 H3 H4 H5 H6 P STRONG EM DEL CODE PRE A UL OL LI INPUT TABLE THEAD TBODY TR TH TD DIV BLOCKQUOTE HR BR".split(" "),
);

function checkSafe(host: HTMLElement, at: number) {
  for (const el of host.querySelectorAll("*")) {
    expect(ALLOWED, `<${el.tagName}> at ${at}`).toContain(el.tagName);
    if (el.tagName === "DIV") expect(el.className, `at ${at}`).toBe("orr-chat-table");
    for (const { name, value } of el.attributes) {
      expect(name.startsWith("on"), `${name} at ${at}`).toBe(false);
      if (name === "href") expect(value, `at ${at}`).not.toMatch(/^\s*(javascript|data|vbscript):/i);
    }
  }
}

it("cut at every character, never throws and never draws HTML it was given", () => {
  for (let i = 0; i <= SAMPLE.length; i++) checkSafe(draw(SAMPLE.slice(0, i)), i);
});

it("drawn block by block, matches the whole text drawn at once", () => {
  // A link definition reaches across blocks, so adding one (it draws nothing) makes the text go in as one piece.
  const whole = (text: string) => draw(`${text}\n\n[unused]: /unused`).innerHTML;
  const lists = "Intro.\n\n- a\n\n- b\n\n  more of b\n\nBetween.\n\n3. c\n\n4. d\n\n    code\n\n    more code\n\nEnd.";
  for (const text of [SAMPLE, lists, essay()]) expect(draw(text).innerHTML).toBe(whole(text));
});

it("keeps footnotes and reference links that reach across blocks", () => {
  const host = draw("Text[^1] and [ref].\n\nMore.\n\n[ref]: https://example.com\n\n[^1]: A note.");
  expect(host.querySelector('a[href="https://example.com"]')).not.toBeNull();
  expect(host.textContent).toContain("A note.");
});

it("keeps raw HTML as text", () => {
  const host = draw("Hello <b>there</b>\n\n<script>alert(1)</script>");
  expect(host.querySelector("b, script")).toBeNull();
  expect(host.textContent).toContain("<b>there</b>");
  expect(host.textContent).toContain("<script>alert(1)</script>");
});

it("drops javascript: and data: links and keeps their words", () => {
  const host = draw("[one](javascript:alert(1)) [two](data:text/html,x) [three](JaVaScRiPt:x)");
  expect(host.querySelector("a")).toBeNull();
  expect(host.textContent).toBe("one two three");
});

it("draws an image as a link, so a reply can't load an outside address", () => {
  const host = draw("![a chart](https://example.com/c.png) ![](https://example.com/d.png) ![gone](data:image/png;base64,A)");
  expect(host.querySelector("img")).toBeNull();
  const links = [...host.querySelectorAll("a")];
  expect(links.map((a) => [a.getAttribute("href"), a.textContent])).toEqual([
    ["https://example.com/c.png", "a chart"],
    ["https://example.com/d.png", "https://example.com/d.png"],
  ]);
  expect(links[0].target).toBe("_blank");
  expect(host.textContent).toContain("gone");
});

it("opens links to other sites in a new tab, and others here", () => {
  const host = draw("[a](https://example.com) [b](//example.com) [c](/settings) [d](#top) [e](mailto:a@example.com)");
  const links = [...host.querySelectorAll("a")].map((a) => [a.getAttribute("target"), a.getAttribute("rel")]);
  const out = ["_blank", "noopener noreferrer"];
  const here = [null, null];
  expect(links).toEqual([out, out, here, here, here]);
});

it("puts code in pre > code and a table in a div that can scroll", () => {
  const host = draw("```js\nx\n```\n\n| A |\n| - |\n| 1 |");
  expect(host.querySelector("pre > code.language-js")).not.toBeNull();
  expect(host.querySelector("div.orr-chat-table > table")).not.toBeNull();
});

it("closes what has only half arrived", () => {
  expect(draw("Some **bold").querySelector("strong")!.textContent).toBe("bold");
  expect(draw("```ts\nconst a").querySelector("pre")!.textContent!.trimEnd()).toBe("const a");
});

it("hides no words: not a rule at the top, not angle brackets, not a half-typed table", () => {
  expect(draw("---\ntitle: x\n---\nbody").textContent).toContain("title: x");
  expect(draw("Use List<String> and {count}").textContent).toBe("Use List<String> and {count}");
  expect(draw("| A | B |\n| --").textContent).toContain("| A | B |");
  expect(draw("Para with `tick").querySelector("code")!.textContent).toBe("tick");
});

it("drops an address that hides its scheme", () => {
  const host = draw("[a](&#106;avascript:x) [b](vbscript:x) [c](file:///etc/passwd) <javascript:x>\n\n[d][r]\n\n[r]: javascript:x");
  expect(host.querySelector("a")).toBeNull();
});

/** 5,000 words: headings, paragraphs, lists, code and tables. */
function essay() {
  const words = (n: number) => Array.from({ length: n }, (_, i) => ["the", "reply", "keeps", "going", "**here**"][i % 5]).join(" ");
  const parts: string[] = [];
  let count = 0;
  for (let i = 0; count < 5000; i++) {
    const part = [
      `## Section ${i}`,
      `Paragraph ${i}. ${words(80)}`,
      `- ${words(12)}\n- ${words(12)}`,
      "```js\nconst a = 1;\n\nconst b = 2;\n```",
      "| A | B |\n| --- | --- |\n| 1 | 2 |",
    ][i % 5];
    parts.push(part);
    count += part.split(/\s+/).length;
  }
  return parts.join("\n\n");
}

describe("a long reply", () => {
  it("does not draw a finished paragraph again", () => {
    const text = essay();
    const host = document.createElement("div");
    const root = createRoot(host);
    const parse = vi.mocked(MarkdownToJSX);
    parse.mockClear();
    const started = performance.now();
    const pieces = 1000;
    for (let piece = 1; piece <= pieces; piece++) {
      act(() => root.render(<Markdown text={text.slice(0, Math.round((text.length * piece) / pieces))} />));
    }
    const took = performance.now() - started;
    const drawn = parse.mock.calls.map(([props]) => String(props.children));
    const characters = drawn.reduce((sum, block) => sum + block.length, 0);
    const blocks = text.split(/\n\n(?!const)/).length;
    console.log(
      `${text.split(/\s+/).length} words, ${blocks} blocks, ${pieces} pieces: ${drawn.length} blocks drawn, ` +
        `${characters} characters parsed (${(characters / text.length).toFixed(1)}x the text), ${Math.round(took)} ms`,
    );
    expect(drawn.length).toBeLessThan(pieces + blocks * 2);
    // Each finished paragraph was parsed with its full text once, however long the reply went on.
    const paragraphs = text.split("\n\n").filter((part) => part.startsWith("Paragraph"));
    expect(paragraphs.length).toBeGreaterThan(20);
    for (const paragraph of paragraphs) {
      expect(drawn.filter((block) => block.startsWith(paragraph))).toHaveLength(1);
    }
    expect(characters).toBeLessThan(text.length * 100);
    act(() => root.unmount());
  });
});
