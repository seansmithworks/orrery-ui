/**
 * A reply's markdown, safe to draw while it is still arriving. Raw HTML stays text, javascript: and data: links are
 * dropped, and images are links, so a reply can't load an outside address.
 *
 * To make wide things scroll: a code block is <pre><code>, and a table is <div class="orr-chat-table"><table>.
 */
import { memo, type ComponentProps } from "react";
import MarkdownToJSX, { type MarkdownToJSX as Types } from "markdown-to-jsx/react";
import remend from "remend";

/** An address with a scheme must be one of these. Spaces and tabs are taken out first, as browsers ignore them in a scheme. */
const allowed = (url: unknown): url is string =>
  typeof url === "string" && url !== "" && !/^(?!(https?|mailto|tel):)[^/?#]*:/i.test(url.replace(/[\u0000-\u0020]/g, ""));

/** New tab for another site. */
function outside(href: string) {
  return /^(https?:)?\/\//i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

const OPTIONS: Types.Options = {
  disableParsingRawHTML: true,
  // Otherwise a reply that opens with a rule is read as hidden front matter.
  disableFrontmatter: true,
  forceBlock: true,
  wrapper: null,
  overrides: {
    a: ({ href, children, ...props }: ComponentProps<"a">) =>
      allowed(href) ? (
        <a {...props} href={href} {...outside(href)}>
          {children}
        </a>
      ) : (
        <>{children}</>
      ),
    img: ({ src, alt, title }: ComponentProps<"img">) =>
      allowed(src) ? (
        <a href={src} title={title} {...outside(src)}>
          {alt || src}
        </a>
      ) : (
        <>{alt}</>
      ),
    table: (props: ComponentProps<"table">) => (
      <div className="orr-chat-table">
        <table {...props} />
      </div>
    ),
    input: (props: ComponentProps<"input">) => <input {...props} aria-label={props.checked ? "Done" : "Not done"} />,
  },
};

const ITEM = /^ {0,3}([-*+]|\d{1,9}[.)])(\s|$)/;

/**
 * The text cut where a blank line surely ends a block, so finished blocks are not parsed again. Not inside a code
 * fence, not before an indented line, and not before a list item when there is a list above for it to belong to.
 */
function blocks(text: string): string[] {
  // Footnotes and reference links reach across the whole reply.
  if (/^ {0,3}\[[^\]\n]+\]:/m.test(text)) return [text];
  const out: string[] = [];
  let block: string[] = [];
  let fence = "";
  let blank = false;
  let list = false;
  for (const line of text.split("\n")) {
    if (!fence && blank && /^\S/.test(line) && !(list && ITEM.test(line))) {
      out.push(block.join("\n").trimEnd());
      block = [];
      list = false;
    }
    list ||= !fence && ITEM.test(line);
    block.push(line);
    blank = !line.trim();
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (!mark) continue;
    if (!fence) fence = mark;
    else if (mark.startsWith(fence) && !line.trim().slice(mark.length)) fence = "";
  }
  out.push(block.join("\n"));
  return out;
}

const Block = memo(function Block({ text }: { text: string }) {
  return <MarkdownToJSX options={OPTIONS}>{text}</MarkdownToJSX>;
});

export function Markdown({ text }: { text: string }) {
  const all = blocks(text);
  // Only the last block can still be arriving.
  all[all.length - 1] = remend(all[all.length - 1].trimEnd());
  return (
    <>
      {all.map((block, i) => (
        <Block key={i} text={block} />
      ))}
    </>
  );
}
