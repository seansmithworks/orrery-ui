// @vitest-environment jsdom
// jsdom has no view transitions, so these cover the page without them. example/motion.spec.ts covers the dissolve.
import { useState } from "react";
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
