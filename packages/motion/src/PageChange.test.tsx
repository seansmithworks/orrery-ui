// @vitest-environment jsdom
// jsdom has no view transitions, so these cover the page without them. example/motion.spec.ts covers the dissolve.
import { lazy, Suspense, useState, type ReactNode } from "react";
import { afterEach, beforeAll, expect, it } from "vitest";
import { stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
}, 60_000);
afterEach(() => at.clear());

let go: (page: string) => void;
function App() {
  const [page, setPage] = useState("list");
  go = (next) => move.changePage(() => setPage(next));
  return (
    <move.MoveRoot>
      <button id="outside">Outside</button>
      <move.PageChange id={page}>
        <button id={page}>{page}</button>
        <move.MoveShared id="ship">Tern</move.MoveShared>
      </move.PageChange>
    </move.MoveRoot>
  );
}

it("without view transitions the page still changes, and focus goes with it", async () => {
  await at.mount(<App />);
  document.getElementById("list")!.focus();
  await at.act(async () => go("detail"));
  expect(document.getElementById("list")).toBeNull();
  expect(document.getElementById("detail")).not.toBeNull();
  expect(document.activeElement!.className).toContain("orr-page-change");
});

it("focus outside the page stays where it is", async () => {
  await at.mount(<App />);
  document.getElementById("outside")!.focus();
  await at.act(async () => go("detail"));
  expect(document.activeElement!.id).toBe("outside");
});

it("an object with the same id on the next page does not fly there", async () => {
  await at.mount(<App />);
  await at.act(async () => go("detail"));
  await at.run(64, () =>
    expect(
      document.querySelector<HTMLElement>(".orr-move-shared")!.style.transform,
    ).toMatch(/^(none)?$/),
  );
});

it.each(["mouse", "key"])(
  "the old page and its focus stay until the next page has loaded (by %s)",
  async (how) => {
    let load: () => void = () => {};
    const Detail = lazy(
      () =>
        new Promise<{ default: () => ReactNode }>((done) => {
          load = () =>
            done({ default: () => <button id="detail">Back</button> });
        }),
    );
    function Pages() {
      const [page, setPage] = useState("list");
      return (
        <Suspense fallback={<p id="loading">Loading</p>}>
          <move.PageChange id={page}>
            {page === "list" ? (
              <button
                id="list"
                onClick={() => move.changePage(() => setPage("detail"))}
              >
                Open
              </button>
            ) : (
              <Detail />
            )}
          </move.PageChange>
        </Suspense>
      );
    }
    await at.mount(<Pages />);
    const open = document.getElementById("list")!;
    open.focus();
    await (how === "key" ? at.enter(open) : at.click(open));
    await at.run(100);
    expect(document.getElementById("loading")).toBeNull();
    expect(open.isConnected).toBe(true);
    expect(document.activeElement).toBe(open);
    await at.act(async () => load());
    await at.run(100);
    expect(document.getElementById("detail")).not.toBeNull();
    expect(document.activeElement!.className).toContain("orr-page-change");
  },
);
