"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { CopyButton } from "../copy";
import { cx } from "../cx";

export type CodeBlockProps = Omit<
  ComponentProps<"div">,
  "className" | "children"
> & {
  /** The code, as plain text. Long lines scroll sideways; they never wrap. */
  children: string;
  /** The language id, such as tsx or bash. Sets the label and a language-<id> class on the <code> for a highlighter. */
  language?: string;
  /** The label over the code, in place of the one the language gives. */
  label?: string;
  className?: string;
};

// Labels in sentence case: a language's own name where it has one, else the id with a capital.
const NAMES: Record<string, string> = {
  bash: "Shell",
  sh: "Shell",
  shell: "Shell",
  zsh: "Shell",
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TSX",
  json: "JSON",
  css: "CSS",
  html: "HTML",
  py: "Python",
  python: "Python",
  sql: "SQL",
  md: "Markdown",
  markdown: "Markdown",
  yaml: "YAML",
  yml: "YAML",
  swift: "Swift",
  diff: "Diff",
  text: "Plain text",
};

const labelOf = (language?: string) => {
  if (!language) return "Code";
  const id = language.toLowerCase();
  return NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
};

/**
 * A block of code: the one place the kit sets mono. A label in the sans and a Copy button over the code, which
 * scrolls sideways when a line is longer than the block; then the code takes focus, so it scrolls from the
 * keyboard, and has a name. Colors are the brand's roles. Styles: kit.css (.orr-codeblock).
 *
 * ```tsx
 * <CodeBlock language="bash">npm install @orrery-ui/iris</CodeBlock>
 * ```
 */
export function CodeBlock({
  children,
  language,
  label,
  className,
  ...rest
}: CodeBlockProps) {
  const name = label ?? labelOf(language);
  // "Copy TSX code"; with neither a language nor a label, "Copy code".
  const what = label || language ? `${name} code` : "code";
  const pre = useRef<HTMLPreElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const el = pre.current;
    if (!el) return;
    const measure = () => setScrolls(el.scrollWidth > el.clientWidth);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    measure();
    return () => resize.disconnect();
  }, [children]);

  return (
    <div
      {...rest}
      data-language={language}
      className={cx("orr-codeblock", className)}
    >
      <div className="orr-codeblock__bar">
        <span className="orr-codeblock__label">{name}</span>
        <CopyButton label={`Copy ${what}`} text={children} />
      </div>
      <pre
        ref={pre}
        // A tab stop needs a role and a name; a group, since a page of code would be a page of landmarks.
        {...(scrolls && { tabIndex: 0, role: "group", "aria-label": what })}
        className="orr-codeblock__pre"
      >
        <code className={language ? `language-${language}` : undefined}>
          {children}
        </code>
      </pre>
    </div>
  );
}
