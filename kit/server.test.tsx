// @vitest-environment node
// Every example renders on a server, where there is no window and no document. kit/hydrate.test.tsx is the other half.
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";

const examples = Object.entries(
  import.meta.glob<{ default: ComponentType }>("./*/*.example.tsx", {
    eager: true,
  }),
).map(([file, m]) => [file.split("/").pop()!, m.default] as const);

it("finds the examples", () => {
  expect(examples.length).toBeGreaterThan(35);
});

// A whole page (a catalog's "pages") and a screen in the app's frame have the one <main>; a part has none of its own.
it.each([
  ["MemberList.example.tsx", 1],
  ["KeyList.example.tsx", 1],
  ["AppShell.example.tsx", 1],
  ["Layout.example.tsx", 0],
])("%s has %i <main>", (file, count) => {
  const Example = examples.find(([name]) => name === file)?.[1];
  expect(Example, file).toBeDefined();
  const html = renderToString(Example ? <Example /> : null);
  expect(html.match(/<main\b/g) ?? []).toHaveLength(count);
});

it.each(examples)("%s renders with no window", (_, Example) => {
  expect(typeof window).toBe("undefined");
  expect(renderToString(<Example />)).toContain("orr-");
});
