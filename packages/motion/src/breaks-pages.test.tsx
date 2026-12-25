// @vitest-environment jsdom
// Ways people broke Count, MoveShared, PageChange, MoveRoot and the glide under them, one test for each.
import {
  Activity,
  StrictMode,
  Suspense,
  use,
  useState,
  type ReactNode,
} from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { ROW, stage } from "../test/stage.ts";

let at: Awaited<ReturnType<typeof stage>>;
let move: typeof import("./index.ts");
let renderToString: typeof import("react-dom/server").renderToString;
let hydrateRoot: typeof import("react-dom/client").hydrateRoot;
beforeAll(async () => {
  at = await stage();
  move = await import("./index.ts");
  ({ renderToString } = await import("react-dom/server"));
  ({ hydrateRoot } = await import("react-dom/client"));
}, 60_000);
beforeEach(() => at.setReduced(false));
afterEach(async () => {
  await at.clear();
  vi.restoreAllMocks();
});

const drawn = (host: Element) =>
  host.querySelector(".orr-count__shown")!.textContent!;
const read = (host: Element) =>
  host.querySelector(".orr-count__final")!.textContent!;
const number = (text: string) => Number(text.replace(/[^\d.-]/g, ""));

/** The number alone, as a Figure draws it. */
function Total({ value, format }: import("./Count.tsx").CountProps) {
  const now = move.useCount(value, format);
  return (
    <span className="orr-count__shown">
      {new Intl.NumberFormat("en-US", now.format).format(now.value)}
    </span>
  );
}

// Count

it("hidden mid-count and shown again, it is at its total", async () => {
  const page = (mode: "visible" | "hidden", value: number) => (
    <Activity mode={mode}>
      <move.Count value={value} />
    </Activity>
  );
  const { host, render } = await at.mount(page("visible", 0));
  await render(page("visible", 5000));
  await at.run(48);
  await render(page("hidden", 5000));
  await at.run(500);
  await render(page("visible", 5000));
  await at.run(800);
  expect(drawn(host)).toBe("5,000");
});

it("a total of minus zero has no minus sign", async () => {
  const usd = { style: "currency", currency: "USD" } as const;
  const { host, render } = await at.mount(<move.Count value={-0} />);
  expect([read(host), drawn(host)]).toEqual(["0", "0"]);
  await render(<move.Count value={-0} format={usd} />);
  expect([read(host), drawn(host)]).toEqual(["$0.00", "$0.00"]);
  const total = await at.mount(<Total value={12} />);
  await total.render(<Total value={-0} />);
  await at.run(800);
  expect(drawn(total.host)).toBe("0");
});

it.each([
  [{ maximumFractionDigits: 0 }, -0.2, "0"],
  [{ style: "percent" }, -0.002, "0%"],
  [
    { style: "currency", currency: "USD", currencySign: "accounting" },
    -0.002,
    "$0.00",
  ],
  // Still a negative number: it keeps its sign.
  [{ maximumSignificantDigits: 1 }, -0.2, "-0.2"],
  // The app's own choice of signs stands.
  [{ maximumFractionDigits: 0, signDisplay: "always" }, -0.2, "+0"],
  [{ maximumFractionDigits: 0, signDisplay: "always" }, -3, "-3"],
  [{ maximumFractionDigits: 0, signDisplay: "exceptZero" }, -0.2, "0"],
  [{ maximumFractionDigits: 0, signDisplay: "never" }, -3, "3"],
] as [Intl.NumberFormatOptions, number, string][])(
  "a total that rounds to zero has no minus sign (%o, %d)",
  async (format, value, words) => {
    const { host, render } = await at.mount(
      <move.Count value={5} format={format} />,
    );
    await render(<move.Count value={value} format={format} />);
    await at.run(800);
    expect([read(host), drawn(host)]).toEqual([words, words]);
    const total = await at.mount(<Total value={value} format={format} />);
    expect(drawn(total.host)).toBe(words);
  },
);

it("a browser at the kit's floor, which does not know every way to show a sign, still draws the number", async () => {
  const { NumberFormat } = Intl;
  vi.spyOn(Intl, "NumberFormat").mockImplementation(function (locale, options) {
    if ((options?.signDisplay as string) === "negative")
      throw new RangeError("signDisplay");
    return new NumberFormat(locale, options);
  });
  const whole = { maximumFractionDigits: 0 };
  const { host, render } = await at.mount(
    <move.Count value={12} format={whole} />,
  );
  expect([read(host), drawn(host)]).toEqual(["12", "12"]);
  await render(<move.Count value={-0.2} format={whole} />);
  await at.run(800);
  expect([read(host), drawn(host)]).toEqual(["0", "0"]);
  const total = await at.mount(<Total value={-0.2} format={whole} />);
  expect(drawn(total.host)).toBe("0");
});

it("on a spring that bounces, a total that has been reached stays", async () => {
  const page = (value: number) => (
    <move.MoveRoot
      roles={{ count: { spring: "iris-close", reduced: "instant" } }}
    >
      <Total value={value} />
    </move.MoveRoot>
  );
  const { host, render } = await at.mount(page(0));
  await render(page(1e6));
  const seen: number[] = [];
  await at.run(1200, () => seen.push(number(drawn(host))));
  expect(new Set(seen.slice(seen.indexOf(1e6)))).toEqual(new Set([1e6]));
});

it.each([
  [NaN, 5],
  [5, NaN],
  [Infinity, 5],
  [5, -Infinity],
  [-1e21, 1e21],
  [0, Number.MAX_VALUE],
  [0, 1e-9],
])(
  "from %s to %s it never draws a number that is neither",
  async (from, to) => {
    const { host, render } = await at.mount(<Total value={from} />);
    await render(<Total value={to} />);
    const text = (n: number) => new Intl.NumberFormat("en-US").format(n);
    const seen: string[] = [];
    await at.run(800, () => seen.push(drawn(host)));
    if (text(to) !== "NaN") expect(seen).not.toContain("NaN");
    expect(seen.at(-1)).toBe(text(to));
  },
);

it("turned into not-a-number mid-count, it stops counting", async () => {
  const { host, render } = await at.mount(<move.Count value={0} />);
  await render(<move.Count value={5000} />);
  await at.run(48);
  await render(<move.Count value={NaN} />);
  await at.run(100, () => expect(drawn(host)).toBe("NaN"));
  await render(<move.Count value={7} />);
  await at.run(100, () => expect(drawn(host)).toBe("7"));
});

it("a long hidden tab: the first frame back is the total", async () => {
  const { host, render } = await at.mount(<move.Count value={0} />);
  await render(<move.Count value={5000} />);
  await at.run(32);
  await at.act(() => at.clock.tick(60_000));
  await at.run(16);
  expect(drawn(host)).toBe("5,000");
});

// The glide

it("sent somewhere else from its own last frame, it never says it arrived", async () => {
  const glide = move.createGlide(0);
  const arrived: string[] = [];
  let sent = false;
  glide.value.on("change", (now) => {
    if (now !== 100 || sent) return;
    sent = true;
    glide.go(0, "fade", { onRest: () => arrived.push("second") });
  });
  glide.go(100, "fade", { onRest: () => arrived.push("first") });
  await at.run(230);
  expect(sent).toBe(true);
  expect(arrived).toEqual([]);
  await at.run(400);
  expect(arrived).toEqual(["second"]);
  expect(glide.value.get()).toBe(0);
  glide.stop();
  glide.stop();
});

// MoveShared

const ship = () => document.querySelector<HTMLElement>(".orr-move-shared")!;
const top = () => ship().getBoundingClientRect().top;
function Berths({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <ul>
      <li>{children[0]}</li>
      <li />
      <li />
      <li>{children[1]}</li>
    </ul>
  );
}

it("arriving with no height yet (a picture still loading), it still flies", async () => {
  const page = (first: boolean) => (
    <Berths>
      {first && <move.MoveShared id="ship">Tern</move.MoveShared>}
      {!first && (
        <move.MoveShared id="ship" className="empty">
          <img alt="" />
        </move.MoveShared>
      )}
    </Berths>
  );
  const { render } = await at.mount(page(true));
  const real = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const box = real.call(this);
      return this.classList.contains("empty")
        ? new DOMRect(box.x, box.y, box.width, 0)
        : box;
    },
  );
  await render(page(false));
  // A scale nobody can draw would make the browser drop the whole transform, and the flight with it.
  await at.run(16);
  expect(top()).toBeLessThan(ROW * 2);
  await at.run(64, () => expect(ship().style.transform).not.toMatch(/scale/));
  await at.run(800);
  expect(top()).toBe(ROW * 3);
});

it("from a copy that is not drawn (hidden by CSS), it is simply in its place", async () => {
  const page = (first: boolean) => (
    <Berths>
      {first && (
        <move.MoveShared id="ship" className="gone">
          Tern
        </move.MoveShared>
      )}
      {!first && <move.MoveShared id="ship">Tern</move.MoveShared>}
    </Berths>
  );
  const { render } = await at.mount(page(true));
  const real = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return this.classList.contains("gone")
        ? new DOMRect(0, 0, 0, 0)
        : real.call(this);
    },
  );
  await render(page(false));
  await at.run(300, () => {
    expect(top()).toBe(ROW * 3);
    expect(ship().style.transform).not.toMatch(/scale/);
  });
});

it("covered by a Suspense fallback and shown again, everything is in its place", async () => {
  let done = () => {};
  const wait = new Promise<void>((resolve) => (done = resolve));
  let ready = false;
  function Slow() {
    if (!ready) use(wait);
    return null;
  }
  const page = (first: boolean, slow = false) => (
    <Suspense fallback="Loading">
      <move.Count value={first ? 0 : 5000} />
      <Berths>
        {first && <move.MoveShared id="ship">Tern</move.MoveShared>}
        {!first && <move.MoveShared id="ship">Tern</move.MoveShared>}
      </Berths>
      {slow && <Slow />}
    </Suspense>
  );
  const { host, render } = await at.mount(page(true));
  await render(page(false));
  await at.run(48);
  await render(page(false, true));
  expect(host.textContent).toContain("Loading");
  await at.run(48);
  ready = true;
  await at.act(async () => done());
  await at.run(1000);
  expect(host.textContent).not.toContain("Loading");
  expect(top()).toBe(ROW * 3);
  expect(ship().style.zIndex).toBe("");
  expect(drawn(host)).toBe("5,000");
});

it("a place that changes which object it shows gives that object's place to the next one", async () => {
  // A list, and a detail view with a Next button: the same element goes from one ship to the other.
  const page = (open: string | null) => (
    <Berths>
      {open === null && <move.MoveShared id="gull">Gull</move.MoveShared>}
      {open !== null && <move.MoveShared id={open}>{open}</move.MoveShared>}
    </Berths>
  );
  const { render } = await at.mount(page("tern"));
  await render(page("gull"));
  await render(page(null));
  const seen: number[] = [top()];
  await at.run(100, () => seen.push(top()));
  expect(seen[1]).toBeGreaterThan(ROW * 2);
});

it("hidden after it landed and shown again, it is still", async () => {
  const page = (first: boolean, mode: "visible" | "hidden" = "visible") => (
    <Berths>
      {first && <move.MoveShared id="ship">Tern</move.MoveShared>}
      <Activity mode={mode}>
        {!first && <move.MoveShared id="ship">Tern</move.MoveShared>}
      </Activity>
    </Berths>
  );
  const { render } = await at.mount(page(true));
  await render(page(false));
  await at.run(64);
  // Turned round twice, so that it arrives with speed.
  await render(page(true));
  await at.run(64);
  await render(page(false));
  await at.run(1000);
  expect(top()).toBe(ROW * 3);
  await render(page(false, "hidden"));
  await at.run(100);
  await render(page(false, "visible"));
  await at.run(400, () => expect(top()).toBe(ROW * 3));
  expect(ship().style.zIndex).toBe("");
});

it.each([
  [false, false],
  [true, false],
  [false, true],
  [true, true],
])(
  "hidden mid-flight and shown again, it ends whole in its place (reduced: %s, then %s)",
  async (reduced, later) => {
    await at.setReduced(reduced);
    const page = (first: boolean, mode: "visible" | "hidden" = "visible") => (
      <Berths>
        {first && <move.MoveShared id="ship">Tern</move.MoveShared>}
        <Activity mode={mode}>
          {!first && <move.MoveShared id="ship">Tern</move.MoveShared>}
        </Activity>
      </Berths>
    );
    const { render } = await at.mount(page(true));
    await render(page(false));
    await at.run(64);
    await render(page(false, "hidden"));
    await at.run(100);
    await at.setReduced(later);
    await render(page(false, "visible"));
    await at.run(1000);
    expect(top()).toBe(ROW * 3);
    expect(ship().style.opacity).toBe("1");
    expect(ship().style.zIndex).toBe("");
  },
);

it("two copies with the same id: the one left still works when either goes", async () => {
  const page = (copies: string, last = false) => (
    <Berths>
      {[...copies].map((key) => (
        <move.MoveShared id="ship" key={key}>
          Tern
        </move.MoveShared>
      ))}
      {last && <move.MoveShared id="ship">Tern</move.MoveShared>}
    </Berths>
  );
  const { render } = await at.mount(page("ab"));
  await render(page("a"));
  await render(page("", true));
  await at.run(16);
  expect(top()).toBeLessThan(ROW * 3);
  await at.run(800);
  expect(top()).toBe(ROW * 3);
});

it("removed mid-flight, it asks for no more frames", async () => {
  const page = (first: boolean) => (
    <Berths>
      {first && <move.MoveShared id="ship">Tern</move.MoveShared>}
      {!first && <move.MoveShared id="ship">Tern</move.MoveShared>}
    </Berths>
  );
  const { render, unmount } = await at.mount(page(true));
  await render(page(false));
  await at.run(48);
  await unmount();
  await at.run(48);
  const asked = at.framesAsked();
  await at.run(200);
  expect(at.framesAsked()).toBe(asked);
  expect(at.reduceListeners()).toBe(0);
});

// PageChange

it("inside a page, an object still flies when the root was drawn again", async () => {
  let open: (second: boolean) => void;
  // The roles written inline, as most people would: a new object every time.
  function App() {
    const [second, setSecond] = useState(false);
    open = setSecond;
    return (
      <move.MoveRoot roles={{}}>
        <move.PageChange id="harbor">
          <Berths>
            {!second && <move.MoveShared id="ship">Tern</move.MoveShared>}
            {second && <move.MoveShared id="ship">Tern</move.MoveShared>}
          </Berths>
        </move.PageChange>
      </move.MoveRoot>
    );
  }
  await at.mount(<App />);
  await at.act(async () => open(true));
  await at.run(16);
  expect(top()).toBeLessThan(ROW * 2);
  await at.run(800);
  expect(top()).toBe(ROW * 3);
});

type Shot = { types: string[] };
/** A browser with view transitions, as far as React needs one. */
function dissolves(how: "runs" | "throws" | "skipped") {
  const shots: Shot[] = [];
  const doc = document as unknown as Record<string, unknown>;
  doc.fonts = { status: "loaded", ready: Promise.resolve() };
  const skip = vi.fn();
  const element = Element.prototype as unknown as Record<string, unknown>;
  element.animate = () => ({ cancel() {} });
  doc.startViewTransition = (options: {
    update: () => unknown;
    types: string[] | null;
  }) => {
    if (how === "throws") throw new Error("no");
    shots.push({ types: options.types ?? [] });
    const updated = Promise.resolve().then(options.update);
    const ready =
      how === "skipped"
        ? updated.then(() => {
            throw new DOMException(
              "View transition was skipped because document visibility state is hidden.",
              "InvalidStateError",
            );
          })
        : updated;
    const finished = updated.then(() => new Promise((r) => setTimeout(r, 200)));
    const transition = {
      ready,
      finished: finished.finally(() => {
        doc.activeViewTransition = null;
      }),
      updateCallbackDone: updated,
      skipTransition: skip,
      types: new Set(options.types),
    };
    doc.activeViewTransition = transition;
    return transition;
  };
  return {
    shots,
    skip,
    end() {
      delete element.animate;
      delete doc.fonts;
      delete doc.startViewTransition;
      delete doc.activeViewTransition;
    },
  };
}

let go: (page: string) => void;
function Pages() {
  const [page, setPage] = useState("list");
  go = (next) => move.changePage(() => setPage(next));
  return (
    <move.PageChange id={page}>
      <button id={page}>{page}</button>
    </move.PageChange>
  );
}

it.each(["runs", "throws", "skipped"] as const)(
  "the page changes and takes its focus with it when the dissolve %s (skipped: a hidden tab)",
  async (how) => {
    const browser = dissolves(how);
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await at.mount(<Pages />);
      document.getElementById("list")!.focus();
      await at.act(async () => go("detail"));
      await at.run(400);
      expect(document.getElementById("detail")).not.toBeNull();
      expect(document.getElementById("list")).toBeNull();
      expect(document.activeElement!.className).toContain("orr-page-change");
      // And again at once, twice.
      await at.act(async () => go("third"));
      await at.act(async () => go("fourth"));
      await at.run(1200);
      expect(document.getElementById("fourth")).not.toBeNull();
      expect(document.querySelectorAll(".orr-page-change").length).toBe(1);
    } finally {
      browser.end();
    }
  },
);

it("a key press during a dissolve ends it, and the next page is told to be still", async () => {
  const browser = dissolves("runs");
  try {
    await at.mount(<Pages />);
    await at.act(async () => go("detail"));
    await at.run(48);
    expect(browser.skip).not.toHaveBeenCalled();
    await at.key(window, "Enter");
    await at.act(async () => go("third"));
    expect(browser.skip).toHaveBeenCalledTimes(1);
    await at.run(400);
    expect(browser.shots.map((shot) => shot.types)).toEqual([
      ["orr-page"],
      ["orr-page-still"],
    ]);
    expect(document.getElementById("third")).not.toBeNull();
  } finally {
    browser.end();
  }
});

it("removed during a dissolve, it leaves nothing behind", async () => {
  const browser = dissolves("runs");
  try {
    const { unmount } = await at.mount(<Pages />);
    await at.act(async () => go("detail"));
    await at.run(48);
    await unmount();
    await at.run(400);
    expect(document.querySelector(".orr-page-change")).toBeNull();
    expect(
      document.documentElement.style.getPropertyValue("--orr-page-from"),
    ).toBe("");
  } finally {
    browser.end();
  }
});

it("a key press that leads nowhere does not still the next change", async () => {
  const browser = dissolves("runs");
  try {
    await at.mount(<Pages />);
    await at.key(window, "Enter");
    await at.act(async () => go("list"));
    await at.run(400);
    await at.pointer("pointerdown", window, {});
    await at.act(async () => go("detail"));
    await at.run(400);
    expect(browser.shots.at(-1)!.types).toEqual(["orr-page"]);
  } finally {
    browser.end();
  }
});

it("an update that throws leaves the page as it was, and the next change works", async () => {
  const seen = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener("error", seen);
  vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await at.mount(<Pages />);
    await at.act(async () =>
      move.changePage(() => {
        throw new Error("no");
      }),
    );
    expect(document.getElementById("list")).not.toBeNull();
    await at.act(async () => go("detail"));
    expect(document.getElementById("detail")).not.toBeNull();
  } finally {
    window.removeEventListener("error", seen);
  }
});

// MoveRoot

it("a job given as undefined keeps its own spring", async () => {
  const page = (value: number) => (
    <move.MoveRoot roles={{ count: undefined }}>
      <move.Count value={value} />
    </move.MoveRoot>
  );
  const { host, render } = await at.mount(page(0));
  await render(page(500));
  await at.run(800);
  expect(drawn(host)).toBe("500");
});

const everything = () => (
  <move.MoveRoot>
    <move.PageChange id="list">
      <p>
        <move.Count value={1284.5} />
      </p>
      <move.MoveShared id="ship">Tern</move.MoveShared>
    </move.PageChange>
  </move.MoveRoot>
);

it.each([false, true])(
  "drawn on the server first, it is taken over without a complaint (reduced: %s)",
  async (reduced) => {
    await at.setReduced(reduced);
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = renderToString(<StrictMode>{everything()}</StrictMode>);
    const complaints = vi.spyOn(console, "error");
    const recovered = vi.fn();
    const root = await at.act(async () =>
      hydrateRoot(host, <StrictMode>{everything()}</StrictMode>, {
        onRecoverableError: recovered,
      }),
    );
    expect(recovered).not.toHaveBeenCalled();
    expect(complaints).not.toHaveBeenCalled();
    expect(ship().style.opacity).toBe("1");
    await at.act(async () => root.unmount());
    host.remove();
  },
);

it.each(["missing", "old"])(
  "with matchMedia %s, a number still counts",
  async (how) => {
    vi.stubGlobal(
      "matchMedia",
      how === "missing"
        ? undefined
        : () => ({
            matches: false,
            addListener: () => {},
            removeListener: () => {},
          }),
    );
    try {
      const { host, render, unmount } = await at.mount(
        <move.Count value={0} />,
      );
      await render(<move.Count value={900} />);
      await at.run(800);
      expect(drawn(host)).toBe("900");
      await unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

it("reduced motion turned on mid-count still ends on the total", async () => {
  const { host, render } = await at.mount(<move.Count value={0} />);
  await render(<move.Count value={5000} />);
  await at.run(48);
  await at.setReduced(true);
  await at.run(800);
  expect(drawn(host)).toBe("5,000");
  await render(<move.Count value={60} />);
  expect(drawn(host)).toBe("60");
});

// What the fixes above could have broken.

it.each(["1200", 1200n])(
  "a total that is not quite a number (%o) is drawn as it is",
  async (value) => {
    const { host } = await at.mount(
      <move.Count value={value as unknown as number} />,
    );
    expect([read(host), drawn(host)]).toEqual(["1,200", "1,200"]);
  },
);

it("no roles at all, given as null, is the same as none", async () => {
  const { host } = await at.mount(
    <move.MoveRoot roles={null as unknown as undefined}>
      <move.Count value={5} />
    </move.MoveRoot>,
  );
  expect(drawn(host)).toBe("5");
});
