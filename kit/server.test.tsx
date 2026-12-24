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

it.each(examples)("%s renders with no window", (_, Example) => {
  expect(typeof window).toBe("undefined");
  expect(renderToString(<Example />)).toContain("orr-");
});
