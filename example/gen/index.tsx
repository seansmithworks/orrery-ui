// Draws one gen/examples tree with gen/render.tsx. ?tree= picks the tree (default valid-answer), ?brand= the brand's
// generated token CSS on :root (its prefers-color-scheme block dropped so data-theme alone picks the mode), ?theme= the mode.
// ?tree=@post waits for window.drawTree(tree), so a script can draw a tree that is not bundled.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../kit/kit.css";
import "./index.css";
import { renderTree } from "../../gen/render";

declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string,
      options: { eager: true; query?: string; import?: string },
    ): Record<string, T>;
  }
}

const CSS = import.meta.glob<string>("../../tokens/generated/css/*.css", {
  eager: true,
  query: "?raw",
  import: "default",
});
const TREES = new Map(
  Object.entries(
    import.meta.glob<unknown>("../../gen/examples/*.json", { eager: true, import: "default" }),
  ).map(([file, tree]) => [file.replace(/^.*\//, "").replace(/\.json$/, ""), tree]),
);

const q = new URLSearchParams(location.search);
const brand = q.get("brand") ?? "orrery";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const name = q.get("tree") ?? "valid-answer";
const style = document.createElement("style");
style.textContent = [`${brand}.css`, `${brand}.system.css`]
  .map((f) => CSS[`../../tokens/generated/css/${f}`] ?? "")
  .map((c) => c.replace(/@media \(prefers-color-scheme: [a-z]+\) \{[\s\S]*?\n\}\n/g, ""))
  .join("\n");
document.head.prepend(style);
document.documentElement.dataset.brand = brand;
document.documentElement.dataset.theme = theme;

const root = createRoot(document.getElementById("root")!);
const draw = (tree: unknown) => {
  const result = renderTree(tree, { onAction: (a) => console.info("action", a) });
  root.render(
    <StrictMode>
      <main className="gen-column">
        {result.ok ? (
          result.element
        ) : (
          <ul className="gen-errors">
            {result.errors.map((e, i) => (
              <li key={i}>
                {e.rule} {e.path}: {e.message}
              </li>
            ))}
          </ul>
        )}
      </main>
    </StrictMode>,
  );
  return result.ok;
};

if (name === "@post") {
  // ?tree=@post waits for a tree handed in as data: window.drawTree(tree). It is still checked before anything is drawn.
  (window as unknown as { drawTree: typeof draw }).drawTree = draw;
  document.documentElement.dataset.ready = "post";
} else {
  const tree = TREES.get(name);
  if (tree) draw(tree);
  else
    root.render(
      <main className="gen-column">
        <ul className="gen-errors">
          <li>load $: No tree named "{name}" in gen/examples.</li>
        </ul>
      </main>,
    );
}
