// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import MarkdownToJSX from "markdown-to-jsx/react";
import { expect, it } from "vitest";
import { Markdown } from "./Markdown";

const draw = (text: string, streaming?: boolean) => {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(<Markdown text={text} streaming={streaming} />);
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
  "H2 H3 H4 H5 H6 SUP P STRONG EM DEL CODE PRE A UL OL LI INPUT TABLE THEAD TBODY TR TH TD BLOCKQUOTE HR BR".split(" "),
);

function checkSafe(host: HTMLElement, at: number) {
  for (const el of host.querySelectorAll("*")) {
    expect(ALLOWED, `<${el.tagName}> at ${at}`).toContain(el.tagName);
    expect(el.id, `id at ${at}`).toBe("");
    for (const { name, value } of el.attributes) {
      expect(name.startsWith("on"), `${name} at ${at}`).toBe(false);
      if (name === "href") expect(value, `at ${at}`).not.toMatch(/^\s*(javascript|data|vbscript):/i);
    }
  }
}

it("cut at every character, never throws and never draws HTML it was given", () => {
  for (let i = 0; i <= SAMPLE.length; i++) {
    checkSafe(draw(SAMPLE.slice(0, i), true), i);
    checkSafe(draw(SAMPLE.slice(0, i)), i);
  }
});

it("keeps footnotes and reference links that reach across paragraphs", () => {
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

it("puts code in pre > code and leaves a table bare, as Message styles them", () => {
  const host = draw("```js\nx\n```\n\n| A |\n| - |\n| 1 |");
  expect(host.querySelector("pre > code.language-js")).not.toBeNull();
  expect(host.firstElementChild!.nextElementSibling!.tagName).toBe("TABLE");
});

it("closes what has only half arrived", () => {
  expect(draw("Some **bold", true).querySelector("strong")!.textContent).toBe("bold");
  expect(draw("```ts\nconst a", true).querySelector("pre")!.textContent!.trimEnd()).toBe("const a");
});

it("hides no words: not a rule at the top, not angle brackets, not a half-typed table", () => {
  expect(draw("---\ntitle: x\n---\nbody").textContent).toContain("title: x");
  expect(draw("Use List<String> and {count}").textContent).toBe("Use List<String> and {count}");
  expect(draw("| A | B |\n| --").textContent).toContain("| A | B |");
  expect(draw("Para with `tick", true).querySelector("code")!.textContent).toBe("tick");
});

it("drops an address that hides its scheme", () => {
  const host = draw("[a](&#106;avascript:x) [b](vbscript:x) [c](file:///etc/passwd) <javascript:x>\n\n[d][r]\n\n[r]: javascript:x");
  expect(host.querySelector("a")).toBeNull();
});

const FINISHED = [
  "if a<b then stop",
  "Match file_*.txt and import __init",
  "It costs $$ and $5",
  "Use a <custom tag",
  "Some **bold",
  "Press [enter",
  "see [the docs](https://exa",
  "Run `npm i",
  "2 * 3 * 4 and x_y",
  "Heading\n-",
  "~~old",
];

/** What the same words look like parsed once, with nothing repaired. */
const plain = (text: string) => {
  const host = document.createElement("div");
  const options = { disableParsingRawHTML: true, disableFrontmatter: true, forceBlock: true, wrapper: null };
  host.innerHTML = renderToStaticMarkup(<MarkdownToJSX options={options}>{text}</MarkdownToJSX>);
  return host;
};

it.each(FINISHED)("draws the finished reply %j as written", (text) => {
  expect(draw(text).textContent).toBe(plain(text).textContent);
});

const STREAMED = [
  ...FINISHED,
  "Read [the docs](https://example.com/guide) and ![a chart](https://example.com/c.png) today.",
  "Use List<String> when a<b, never <div>here</div> alone.",
  "The formula $$x + y$$ holds for file_*.txt and __init__ too.\n\n| A | B |\n| --- | --- |\n| c | d |",
  "## Title\n\nText **bold _both_** and `code` here.\n\n```ts\nconst a = 1;\n```\n\n- [x] done\n- next",
];

/** How often each word shows, counting no word more often than the finished reply does. */
function count(host: HTMLElement) {
  const texts = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  const words: string[] = [];
  while (texts.nextNode()) words.push(...(texts.currentNode.textContent!.match(/[A-Za-z]{2,}/g) ?? []));
  return words;
}

it.each(STREAMED)("never takes back a word while %j arrives", (text) => {
  const final = count(draw(text));
  let before: string[] = [];
  for (let i = 1; i <= text.length; i++) {
    const now = count(draw(text.slice(0, i), true));
    for (const word of new Set(before)) {
      const kept = Math.min(before.filter((w) => w === word).length, final.filter((w) => w === word).length);
      // A word still being typed may have grown.
      const still = now.filter((w) => w.startsWith(word)).length;
      expect(still, `"${word}" at ${JSON.stringify(text.slice(0, i))}`).toBeGreaterThanOrEqual(kept);
    }
    before = now;
  }
});

it("reads a later code block as code after a fence that opened on a list line", () => {
  const text = "- ```\n  one\n  ```\n\nThen:\n\n```\ntwo\n\nthree\n```";
  const blocks = [...draw(text).querySelectorAll("pre")].map((pre) => pre.textContent!.trimEnd());
  expect(blocks).toEqual(["one", "two\n\nthree"]);
});

it("never puts an h1 or an id in the person's page", () => {
  const host = draw("# root\n\n## two\n\n###### six\n\nText[^root].\n\n[^root]: A note.");
  expect([...host.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((h) => h.tagName)).toEqual(["H2", "H3", "H6"]);
  expect(host.querySelector("[id]")).toBeNull();
  expect(host.querySelector('a[href^="#"]')).toBeNull();
  expect(host.textContent).toContain("A note.");
});

it("gives a task a disabled box with a name", () => {
  const boxes = [...draw("- [x] a\n- [ ] b").querySelectorAll("input")];
  expect(boxes.map((b) => [b.disabled, b.checked, b.getAttribute("aria-label")])).toEqual([
    [true, true, "Done"],
    [true, false, "Not done"],
  ]);
});

it("draws a linked image as one link, to the page", () => {
  const host = draw("[![build **badge**](https://a.com/b.png)](https://a.com/page) and **[![](https://a.com/c.png)](https://a.com)**");
  const links = [...host.querySelectorAll("a")];
  expect(links.map((a) => a.getAttribute("href"))).toEqual(["https://a.com/page", "https://a.com"]);
  expect(host.querySelector("a a")).toBeNull();
  expect(links[0].textContent).toContain("badge");
});

it("draws no link for a scheme hidden behind spaces or tabs", () => {
  const host = draw("[a](java&#9;script:x) [b](&#32;javascript:x) [c](java&#10;script:x) [d](<javascript:x >) ![e](java&#9;script:x)");
  expect(host.querySelector("a")).toBeNull();
  expect(host.textContent).toBe("a b c d e");
});

it("draws footnotes as a plain list after a rule, which a message styles like any other", () => {
  const host = draw("One[^1] two[^note].\n\nMore.\n\n[^1]: First **note**.\n[^note]: Second: with a colon.", false);
  expect([...host.children].map((el) => el.tagName)).toEqual(["P", "P", "HR", "OL"]);
  expect([...host.querySelectorAll("sup")].map((el) => el.textContent)).toEqual(["1", "2"]);
  expect([...host.querySelectorAll("ol > li")].map((li) => li.textContent)).toEqual(["First note.", "Second: with a colon."]);
});
