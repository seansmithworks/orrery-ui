// @vitest-environment jsdom
// Every example, from the server's markup to a live page: React takes the markup over without drawing any of it again
// or warning, twice over in StrictMode, and the page it leaves has no axe violation. Color and size need a browser:
// example/kit.spec.ts and example/kit-text.spec.ts look at those.
import axe from "axe-core";
import { act, StrictMode, type ComponentType } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const examples = Object.entries(
  import.meta.glob<{ default: ComponentType }>("./*/*.example.tsx", {
    eager: true,
  }),
).map(([file, m]) => [file.split("/").pop()!, m.default] as const);

/** With no window and no document, as on a server: a part that asks for either gets the server's answer. */
function onServer<T>(run: () => T): T {
  vi.stubGlobal("window", undefined);
  vi.stubGlobal("document", undefined);
  try {
    return run();
  } finally {
    vi.unstubAllGlobals();
  }
}

let root: Root | undefined;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it.each(examples)("%s", async (_, Example) => {
  const page = (
    <StrictMode>
      <Example />
    </StrictMode>
  );
  host = document.createElement("div");
  host.innerHTML = onServer(() => renderToString(page));
  document.body.append(host);

  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const redrawn: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(host, page, {
      onRecoverableError: (error) => redrawn.push(error),
    });
  });
  expect(redrawn).toEqual([]);
  expect(said.mock.calls).toEqual([]);

  const { violations } = await axe.run(document.body, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`),
  ).toEqual([]);
});
