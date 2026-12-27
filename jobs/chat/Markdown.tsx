/**
 * A reply's markdown. Raw HTML stays text, javascript: and data: links are dropped, images are links (so a reply
 * can't load an outside address), headings start at h2 and nothing gets an id.
 *
 * While streaming, a mark that is really text (__init, a file pattern with stars) can look like formatting until the reply finishes.
 *
 * Tables and code are plain <table> and <pre><code>: Message's body styles them and makes wide ones scroll.
 *
 * markdown-to-jsx, not react-markdown: with remend it is 39 kB gzipped against 62 kB.
 */
import { Children, cloneElement, createElement, isValidElement, memo, type ComponentProps, type ReactNode } from "react";
import MarkdownToJSX, { RuleType, type MarkdownToJSX as Types } from "markdown-to-jsx/react";
import remend, { type RemendOptions } from "remend";

/** Footnotes come as a footer of "label: words" divs. A rule and a numbered list are what a message already styles. */
function Footnotes({ children }: ComponentProps<"footer">) {
  return (
    <>
      <hr />
      <ol>
        {Children.map(children, (note) => {
          if (!isValidElement<{ children?: ReactNode }>(note)) return null;
          return <li>{Children.toArray(note.props.children).slice(1)}</li>;
        })}
      </ol>
    </>
  );
}

/** A reference's number is its place in that list. */
const numbered = (refs: object, label: string) =>
  Object.keys(refs)
    .filter((key) => key.startsWith("^"))
    .indexOf(`^${label}`) + 1;

/** While words arrive, half-typed marks are closed. The repairs that take text away again are off. */
const REPAIRS: RemendOptions = { htmlTags: false, katex: false, linkMode: "text-only" };

/** The address, if it is one to link to: no scheme, or a safe one. The parser has percent-encoded any spaces and tabs. */
const address = (url: unknown) =>
  typeof url === "string" && url && !/^(?!(https?|mailto|tel):)[^/?#]*:/i.test(url) ? url : undefined;

/** New tab for another site. */
function outside(href: string) {
  return /^(https?:)?\/\//i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

const link = (href: string, title: string | undefined, children: ReactNode) => (
  <a href={href} title={title} {...outside(href)}>
    {children}
  </a>
);

function Image({ src, alt, title }: ComponentProps<"img">) {
  const href = address(src);
  return href ? link(href, title, alt || href) : <>{alt}</>;
}

/** An image inside a link is only its words there: the one link goes where the reply pointed it. */
function unlinked(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement<{ alt?: string; children?: ReactNode }>(child)) return child;
    if (child.type === Image) return child.props.alt || "image";
    return child.props.children === undefined ? child : cloneElement(child, undefined, unlinked(child.props.children));
  });
}

/** One level down, so a reply never adds an h1 to the page; no id, so it can't claim one of the page's. */
const heading =
  (level: number) =>
  ({ id: _, ...props }: ComponentProps<"h1">) =>
    createElement(`h${Math.min(level + 1, 6)}`, props);

const OPTIONS: Types.Options = {
  disableParsingRawHTML: true,
  // Otherwise a reply that opens with a rule is read as hidden front matter.
  disableFrontmatter: true,
  forceBlock: true,
  wrapper: null,
  // A footnote's number, not a link: there is no id for it to go to.
  renderRule: (next, node, _renderChildren, state) =>
    node.type === RuleType.footnoteReference ? (
      <sup key={state.key}>{numbered(state.refs ?? {}, node.text) || node.text}</sup>
    ) : (
      next()
    ),
  overrides: {
    h1: heading(1),
    h2: heading(2),
    h3: heading(3),
    h4: heading(4),
    h5: heading(5),
    h6: heading(6),
    footer: Footnotes,
    a: ({ href, title, children }: ComponentProps<"a">) => {
      const safe = address(href);
      return safe ? link(safe, title, unlinked(children)) : <>{children}</>;
    },
    img: Image,
    input: (props: ComponentProps<"input">) => (
      <input {...props} disabled aria-label={props.checked ? "Done" : "Not done"} />
    ),
  },
};

/** `streaming` while the words are still arriving. A finished reply is drawn exactly as written. */
export const Markdown = memo(function Markdown({ text, streaming }: { text: string; streaming?: boolean }) {
  return <MarkdownToJSX options={OPTIONS}>{streaming ? remend(text, REPAIRS) : text}</MarkdownToJSX>;
});
