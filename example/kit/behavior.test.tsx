// @vitest-environment jsdom
// How the kit behaves, over every golden example (kit/**/*.example.tsx), every specimen block
// (example/kit/specimens) and one open popup of each kind, with no browser. A component added with an
// example is covered with no edit here.
//
//  - a control that hover shows is also there on touch, and on keyboard focus;
//  - under reduced motion nothing scales or moves, popups included;
//  - an offset prop adds to the kit's gap, on every popup that takes one;
//  - a component leaves no listener, observer or interval behind when it unmounts.
//
// jsdom applies the kit's real CSS, layers and custom properties included, but has no pointer and no media
// features, so the CSS is rewritten first: hover and reduced-motion queries are answered here, and :hover and
// :active become attributes a test sets. The same behavior in Chromium: example/kit/behavior.kit.spec.ts.
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  act,
  Fragment,
  StrictMode,
  useEffect,
  type ComponentType,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Dialog, Menu, Popover, Select, Tooltip } from "../../kit";
import catalog from "../../kit/catalog.json";

declare global {
  interface ImportMeta {
    glob<T>(pattern: string, options: { eager: true }): Record<string, T>;
  }
}

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// ---- What is rendered.

const examples = import.meta.glob<{ default: ComponentType }>(
  "../../kit/**/*.example.tsx",
  { eager: true },
);
type Specimen = ComponentType<{ panel: Record<string, string> }>;
const specimens = import.meta.glob<{ default: Specimen }>(
  "./specimens/*.specimen.tsx",
  { eager: true },
);
const PAGES: [string, () => ReactNode][] = [
  ...Object.entries(examples).map(
    ([file, { default: Example }]): [string, () => ReactNode] => [
      file.replace("../../", ""),
      () => <Example />,
    ],
  ),
  ...Object.entries(specimens).map(
    ([file, { default: Block }]): [string, () => ReactNode] => [
      file.replace("./", "example/kit/"),
      () => <Block panel={{ id: "test", brand: "orrery", theme: "light" }} />,
    ],
  ),
];

// Every popup, open. Keyed by the catalog part that takes the placement props, which it is given.
type Placement = Record<string, number | string>;
const POPUPS: Record<string, (props: Placement) => ReactNode> = {
  "Menu.Popup": (props) => (
    <Menu.Root defaultOpen>
      <Menu.Trigger>Actions</Menu.Trigger>
      <Menu.Popup {...props}>
        <Menu.Item value="rename">Rename</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  "Popover.Popup": (props) => (
    <Popover.Root defaultOpen>
      <Popover.Trigger>Share</Popover.Trigger>
      <Popover.Popup {...props}>
        <Popover.Title>Share this chart</Popover.Title>
      </Popover.Popup>
    </Popover.Root>
  ),
  "Select.Popup": (props) => (
    <Select.Root defaultOpen>
      <Select.Trigger aria-label="Orbit" />
      <Select.Popup {...props}>
        <Select.Item value="vesta">Vesta</Select.Item>
      </Select.Popup>
    </Select.Root>
  ),
  "Tooltip.Popup": (props) => (
    <Tooltip.Root defaultOpen>
      <Tooltip.Trigger>Export</Tooltip.Trigger>
      <Tooltip.Popup {...props}>Downloads the chart</Tooltip.Popup>
    </Tooltip.Root>
  ),
  "Dialog.Popup": () => (
    <Dialog.Root defaultOpen>
      <Dialog.Trigger>Rename</Dialog.Trigger>
      <Dialog.Popup>
        <Dialog.Title>Rename orbit</Dialog.Title>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog.Popup, narrow sheet": () => (
    <Dialog.Root defaultOpen>
      <Dialog.Trigger>Rename</Dialog.Trigger>
      <Dialog.Popup narrow="sheet">
        <Dialog.Title>Rename orbit</Dialog.Title>
      </Dialog.Popup>
    </Dialog.Root>
  ),
};

async function mount(node: ReactNode, Mode: typeof Fragment = StrictMode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<Mode>{node}</Mode>));
  // A popup is placed a frame after it opens.
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  return {
    host,
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

// ---- The kit's CSS, as one kind of person gets it.

type Conditions = { hover: boolean; reducedMotion: boolean };
const read = (file: string) =>
  readFileSync(path.join(import.meta.dirname, "../..", file), "utf8");
const inline = (file: string): string =>
  read(file).replace(/@import\s+"([^"]+)";/g, (_: string, f: string) =>
    inline(path.join(path.dirname(file), f)),
  );
const KIT_CSS = ["orrery.css", "orrery.system.css"]
  .map((f) => read(`tokens/generated/css/${f}`))
  .concat(inline("kit/kit.css"))
  .join("\n");

function answer(css: string, { hover, reducedMotion }: Conditions) {
  const yes = "(min-width: 0px)";
  const no = "(max-width: 0px)";
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\((any-)?hover(\s*:\s*(\w+))?\)/g, (_, _any, _v, v?: string) =>
      (v === "none") !== hover ? yes : no,
    )
    .replace(/\((any-)?pointer\s*:\s*(\w+)\)/g, (_, _any, v: string) =>
      (v === "fine") === hover ? yes : no,
    )
    .replace(
      /\(prefers-reduced-motion(\s*:\s*([\w-]+))?\)/g,
      (_, _v, v?: string) =>
        (v === "no-preference") !== reducedMotion ? yes : no,
    )
    .replace(/:(hover|active)\b/g, '[data-forced~="$1"]');
}

let sheet: HTMLStyleElement;
const apply = (conditions: Conditions, css = KIT_CSS) => {
  sheet.textContent = answer(css, conditions);
};

const all = () => [...document.body.querySelectorAll<HTMLElement>("*")];
function forced<T>(attrs: object, look: () => T) {
  const touched: [Element, string, string | null][] = [];
  for (const el of all())
    for (const [name, value] of Object.entries(attrs) as [
      string,
      string | null,
    ][]) {
      touched.push([el, name, el.getAttribute(name)]);
      if (value === null) el.removeAttribute(name);
      else el.setAttribute(name, value);
    }
  try {
    return look();
  } finally {
    for (const [el, name, was] of touched)
      if (was === null) el.removeAttribute(name);
      else el.setAttribute(name, was);
  }
}

const nameOf = (el: Element) =>
  `<${el.tagName.toLowerCase()} class="${el.getAttribute("class") ?? ""}"> "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;

// ---- Hover.

const CONTROLS =
  "a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex], [role=button], [role=link], [role=tab], " +
  "[role=switch], [role=checkbox], [role=radio], [role=menuitem], [role=option], [role=combobox], [role=slider]";

const ZERO_SCALE = /scale(?:X|Y|3d)?\(\s*0(?:\.0+)?\s*[,)]/;
/** Whether a person can see `el`: no ancestor removes, fades, clips or shrinks it away. */
function shown(el: Element) {
  if (getComputedStyle(el).visibility !== "visible") return false;
  let opacity = 1;
  for (let e: Element | null = el; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    opacity *= s.opacity === "" ? 1 : Number(s.opacity);
    if (
      s.display === "none" ||
      opacity < 0.2 ||
      ZERO_SCALE.test(s.transform) ||
      /^0( 0)?$/.test(s.scale) ||
      /inset\(\s*(50|100)%/.test(s.clipPath) ||
      (s.overflow !== "visible" &&
        [s.width, s.height, s.maxWidth, s.maxHeight].some((v) => v === "0px"))
    )
      return false;
  }
  return true;
}

/** Controls that hover shows and that touch, or keyboard focus, does not. */
async function hoverOnly(css?: string) {
  const out: string[] = [];
  const controls = () => [
    ...document.body.querySelectorAll<HTMLElement>(CONTROLS),
  ];
  apply({ hover: true, reducedMotion: false }, css);
  const onHover = forced({ "data-forced": "hover" }, () =>
    controls().filter(shown),
  );
  const revealed = onHover.filter((el) => !shown(el));
  for (const el of revealed) {
    if (el.matches(":disabled, [aria-disabled=true], [tabindex='-1']"))
      continue;
    el.focus();
    if (!shown(el)) out.push(`${nameOf(el)} is not shown on keyboard focus`);
    el.blur();
  }
  apply({ hover: false, reducedMotion: false }, css);
  for (const el of onHover)
    if (!shown(el)) out.push(`${nameOf(el)} is not shown on touch`);
  // A component can also show a control from its own pointer handlers.
  const before = new Set(controls().filter(shown));
  for (const el of all().filter((e) => /\borr-/.test(e.className?.toString()))) {
    if (!el.isConnected) continue;
    const fire = (types: string[]) =>
      act(async () => {
        for (const type of types)
          el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
      });
    await fire(["pointerover", "mouseover"]);
    for (const c of controls())
      if (!before.has(c) && shown(c)) {
        before.add(c);
        out.push(`${nameOf(c)} is drawn only once a pointer is over it`);
      }
    await fire(["pointerout", "mouseout"]);
  }
  return out;
}

// ---- Motion.

// A change to any of these is seen as movement or growth.
const MOVES =
  /^(all|transform|translate|scale|rotate|offset.*|top|right|bottom|left|inset.*|margin.*|(min-|max-)?(width|height|inline-size|block-size)|clip-path)$/;
const STILL =
  /^(none|auto|1|1 1|0px|0px 0px|0deg|scale\(1\)|rotate\(0deg\)|translate[XY]?\(0(px)?(, 0(px)?)?\))?$/;
const TRANSFORMS = ["transform", "translate", "scale", "rotate"] as const;
const seconds = (t: string) =>
  t.split(",").map((v) => parseFloat(v) * (/ms\s*$/.test(v) ? 0.001 : 1));

/** Everything that scales or moves under reduced motion, now and in each passing state. */
async function moves(css = KIT_CSS) {
  apply({ hover: true, reducedMotion: true }, css);
  const out = new Set<string>();
  const frames = new Map(
    [
      ...css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g),
    ].map((m) => [m[1], m[2]]),
  );
  const moving = (keyframes: string) =>
    [...keyframes.matchAll(/([\w-]+)\s*:/g)].some((m) => MOVES.test(m[1]));
  const looks = () =>
    all().flatMap((el) =>
      [null, "::before", "::after"].map((pseudo) => {
        const s = getComputedStyle(el, pseudo);
        const at = `${nameOf(el)}${pseudo ?? ""}`;
        const list = s.transitionProperty.split(",").map((p) => p.trim());
        const long = seconds(s.transitionDuration || "0s");
        list.forEach((p, i) => {
          if (MOVES.test(p) && long[i % long.length] > 0)
            out.add(`${at} transitions ${p}`);
        });
        if (seconds(s.animationDuration || "0s").some((d) => d > 0))
          for (const name of s.animationName.split(",").map((n) => n.trim()))
            if (moving(frames.get(name) ?? ""))
              out.add(`${at} runs the animation ${name}`);
        if (s.scrollBehavior === "smooth") out.add(`${at} scrolls smoothly`);
        return { at, still: TRANSFORMS.map((p) => s[p]) };
      }),
    );
  // At rest: a popup that has only just opened still carries its entering state.
  const settled = { "data-starting-style": null, "data-ending-style": null };
  const rest = forced(settled, looks);
  // The passing states: a popup entering or leaving, a control under the pointer or pressed.
  for (const [state, attrs] of Object.entries({
    entering: { "data-starting-style": "" },
    leaving: { "data-ending-style": "" },
    "hovered and pressed": { "data-forced": "hover active" },
  })) {
    const now = forced({ ...settled, ...attrs }, looks);
    now.forEach(({ at, still }, i) =>
      still.forEach((v, j) => {
        if (v !== rest[i].still[j] && !STILL.test(v))
          out.add(`${at} takes ${TRANSFORMS[j]}: ${v} while ${state}`);
      }),
    );
  }
  return [...out];
}

// ---- Listeners.

const WATCHED = [
  "ResizeObserver",
  "IntersectionObserver",
  "MutationObserver",
] as const;

/**
 * Counts what is added and removed on window and document, the observers left connected and the intervals left
 * running. Listeners pair up as the platform pairs them: same target, type, function and capture.
 */
function watch() {
  const live = new Map<string, number>();
  const count = (key: string, by: number) =>
    live.set(key, (live.get(key) ?? 0) + by);
  const undo: (() => void)[] = [];
  const ids = new Map<unknown, number>();
  const idOf = (fn: unknown) => ids.get(fn) ?? (ids.set(fn, ids.size), ids.size - 1);
  const held = new Set<string>();
  for (const [name, target] of [
    ["window", window],
    ["document", document],
    ["document.body", document.body],
    ["document.documentElement", document.documentElement],
  ] as [string, EventTarget][]) {
    const { addEventListener: add, removeEventListener: remove } = target;
    const own = ["addEventListener", "removeEventListener"].map(
      (name) =>
        [name, Object.getOwnPropertyDescriptor(target, name)] as const,
    );
    const key = (type: string, fn: unknown, o: unknown) =>
      `${name} ${type} ${idOf(fn)} ${typeof o === "object" && o ? !!(o as AddEventListenerOptions).capture : !!o}`;
    const drop = (k: string) => {
      if (held.delete(k)) count(`${k.split(" ").slice(0, 2).join(" ")} listener`, -1);
    };
    target.addEventListener = function (
      this: EventTarget,
      type: string,
      fn: EventListenerOrEventListenerObject | null,
      o?: boolean | AddEventListenerOptions,
    ) {
      add.call(target, type, fn, o);
      const k = key(type, fn, o);
      const options = typeof o === "object" ? o : undefined;
      if (!fn || options?.once || options?.signal?.aborted || held.has(k))
        return;
      held.add(k);
      count(`${name} ${type} listener`, 1);
      options?.signal?.addEventListener("abort", () => drop(k));
    };
    target.removeEventListener = function (
      this: EventTarget,
      type: string,
      fn: EventListenerOrEventListenerObject | null,
      o?: boolean | EventListenerOptions,
    ) {
      remove.call(target, type, fn, o);
      drop(key(type, fn, o));
    };
    undo.push(() => {
      for (const [name, was] of own)
        if (was) Object.defineProperty(target, name, was);
        else Reflect.deleteProperty(target, name);
    });
  }
  for (const name of WATCHED) {
    const Real = globalThis[name];
    class Counted {
      on = new Set<unknown>();
      observe(el: unknown) {
        if (!this.on.size) count(name, 1);
        this.on.add(el);
      }
      unobserve(el: unknown) {
        if (this.on.delete(el) && !this.on.size) count(name, -1);
      }
      disconnect() {
        if (this.on.size) count(name, -1);
        this.on.clear();
      }
      takeRecords() {
        return [];
      }
    }
    Object.assign(globalThis, { [name]: Counted });
    undo.push(() => Object.assign(globalThis, { [name]: Real }));
  }
  const { setInterval: start, clearInterval: stop } = globalThis;
  const running = new Set<unknown>();
  Object.assign(globalThis, {
    setInterval: (...args: Parameters<typeof start>) => {
      const id = start(...args);
      running.add(id);
      count("interval", 1);
      return id;
    },
    clearInterval: (id: Parameters<typeof stop>[0]) => {
      stop(id);
      if (running.delete(id)) count("interval", -1);
    },
  });
  undo.push(() =>
    Object.assign(globalThis, { setInterval: start, clearInterval: stop }),
  );
  return {
    snapshot: () => new Map(live),
    stop: () => undo.forEach((f) => f()),
  };
}

/**
 * What each mount leaves behind, popups open or not. The first two rounds warm up: React and UI SDK each keep a few
 * listeners of their own on the document, added once. A leak grows on every round, so only what the later rounds
 * add is reported. Not in StrictMode: there UI SDK's Tabs indicator observes again after its first teardown, which
 * is UI SDK's to fix and never runs in a production build.
 */
async function leaks(node: () => ReactNode) {
  const w = watch();
  try {
    const round = async () => {
      const m = await mount(node(), Fragment);
      for (const el of m.host.querySelectorAll<HTMLElement>(
        '[aria-haspopup]:not([aria-haspopup="false"])',
      ))
        await act(async () => el.click());
      await m.unmount();
      return w.snapshot();
    };
    await round();
    const before = await round();
    await round();
    const after = await round();
    return [...after]
      .map(([what, n]) => [what, n - (before.get(what) ?? 0)] as const)
      .filter(([, n]) => n >= 2)
      .map(([what, n]) => `${n / 2} ${what} left behind by each mount`);
  } finally {
    w.stop();
  }
}

// ---- The checks.

beforeAll(() => {
  sheet = document.createElement("style");
  document.head.append(sheet);
  document.documentElement.dataset.theme = "light";
  // jsdom has no layout, so it leaves these out; the kit and UI SDK only need them to exist.
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.getAnimations ??= () => [];
  for (const name of ["ResizeObserver", "IntersectionObserver"] as const)
    globalThis[name] ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as never;
});
afterAll(() => sheet.remove());

describe("a control that hover shows also shows on touch and on keyboard focus", () => {
  it.each(PAGES)("%s", async (_, node) => {
    const m = await mount(node());
    try {
      expect(await hoverOnly()).toEqual([]);
    } finally {
      await m.unmount();
    }
  });
});

/** The popups, and the app shell's drawer, which opens from its menu button. */
const OPEN: [string, () => ReactNode][] = Object.entries(POPUPS).map(
  ([part, popup]) => [`${part}, open`, () => popup({})],
);

describe("reduced motion: nothing scales or moves", () => {
  it.each([...PAGES, ...OPEN])("%s", async (_, node) => {
    const m = await mount(node());
    try {
      // The narrow screen's menu button is in the page at every width; pressing it opens the drawer.
      for (const b of m.host.querySelectorAll<HTMLElement>(".orr-shell__menu"))
        await act(async () => b.click());
      for (const c of ENTERS) if (document.querySelector(c)) entered.add(c);
      expect(await moves()).toEqual([]);
    } finally {
      await m.unmount();
    }
  });

  // Every element the CSS gives an entering state, so a new popup is not left out in silence.
  const ENTERS = new Set(
    [...KIT_CSS.matchAll(/([^{};]*)\[data-starting-style\]/g)].map(
      (r) => /(\.orr-[\w-]+)(?:\[[^\]]*\])*(?=:is\(\s*$|$)/.exec(r[1].trim())?.[1] ?? r[1],
    ),
  );
  const entered = new Set<string>();
  it("covers every element with an entering state", () => {
    expect(ENTERS.size).toBeGreaterThanOrEqual(6);
    expect([...ENTERS].filter((c) => !entered.has(c))).toEqual([]);
  });
});

describe("an offset adds to the kit's gap, as the catalog says", () => {
  const parts = Object.entries(catalog.components).flatMap(([name, entry]) =>
    Object.entries("parts" in entry ? entry.parts : {}).flatMap(
      ([part, { props }]) =>
        Object.keys(props.properties)
          .filter((prop) => /offset$/i.test(prop))
          .map((prop) => [`${name}.${part}`, prop] as const),
    ),
  );
  // jsdom gives every box no size at the origin, so where the popup lands is its gap to the trigger.
  const gap = async (part: string, props: Placement) => {
    const m = await mount(POPUPS[part](props));
    const popup = document.querySelector<HTMLElement>(".orr-floating")!;
    const { top, left } = popup.style;
    const side = popup.dataset.side!;
    const kit = parseFloat(
      getComputedStyle(
        m.host.querySelector("[class$=__positioner]")!,
      ).getPropertyValue(
        `--orr-${part.split(".")[0].toLowerCase()}-offset`,
      ),
    );
    await m.unmount();
    return {
      side,
      kit,
      gap: Math.abs(parseFloat(/top|bottom/.test(side) ? top : left)),
    };
  };

  it("has an open popup for each of them", () => {
    expect(parts.length).toBeGreaterThanOrEqual(4);
    expect(parts.filter(([part]) => !(part in POPUPS))).toEqual([]);
  });

  it.each(parts)("%s %s", async (part, prop) => {
    apply({ hover: true, reducedMotion: false });
    const { kit, gap: rest } = await gap(part, {});
    expect(kit).toBeGreaterThan(0);
    expect(rest).toBe(kit);
    for (const side of ["top", "bottom", "left", "right"])
      for (const extra of [0, 6, 20])
        expect(
          await gap(part, { side, [prop]: extra }),
          `${side}, ${prop}={${extra}}`,
        ).toEqual({ side, kit, gap: kit + extra });
  });
});

describe("a component leaves nothing behind when it unmounts", () => {
  it.each([...PAGES, ...OPEN])("%s", async (_, node) => {
    apply({ hover: true, reducedMotion: false });
    expect(await leaks(node)).toEqual([]);
  });
});

describe("the checks see a planted mistake of each kind", () => {
  const plant = (html: string) => {
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    return host;
  };

  it("a control shown on hover only", async () => {
    const host = plant('<p class="row">Mars <button class="x">Remove</button></p>');
    const rest = ".x { opacity: 0; }";
    const hover = "@media (hover: hover) { .row:hover .x { opacity: 1; } }";
    const focus = ".x:focus-visible { opacity: 1; }";
    const touch = "@media (hover: none) { .x { opacity: 1; } }";
    expect(await hoverOnly(rest + hover)).toHaveLength(2);
    expect(await hoverOnly(rest + hover + focus)).toEqual([
      expect.stringContaining("not shown on touch"),
    ]);
    expect(await hoverOnly(rest + hover + touch)).toEqual([
      expect.stringContaining("not shown on keyboard focus"),
    ]);
    expect(await hoverOnly(rest + hover + focus + touch)).toEqual([]);
    for (const [away, back] of [
      ["display: none", "display: inline-block"],
      ["visibility: hidden", "visibility: visible"],
      ["scale: 0", "scale: 1"],
      ["clip-path: inset(50%)", "clip-path: none"],
      ["width: 0; overflow: hidden", "width: auto"],
    ])
      expect(
        await hoverOnly(`.x { ${away} } .row:hover .x { ${back} }`),
        away,
      ).toHaveLength(2);
    // A control that fades back, and one that is hidden for everyone, are not this mistake.
    expect(
      await hoverOnly(".x { opacity: 0.6 } .row:hover .x { opacity: 1 }"),
    ).toEqual([]);
    expect(await hoverOnly(".x { display: none }")).toEqual([]);
    host.remove();
  });

  it("a control drawn by a pointer handler", async () => {
    const host = plant('<p class="orr-row">Mars</p>');
    host.firstElementChild!.addEventListener("mouseover", (e) => {
      (e.currentTarget as Element).innerHTML = "Mars <button>Remove</button>";
    });
    expect(await hoverOnly("")).toEqual([
      expect.stringContaining("drawn only once a pointer is over it"),
    ]);
    host.remove();
  });

  it("motion that reduced motion does not stop", async () => {
    const host = plant('<div class="p">Popup</div>');
    const no = "@media (prefers-reduced-motion: no-preference)";
    const enter = ".p[data-starting-style] { transform: scale(0.96); }";
    expect(await moves(enter)).toHaveLength(1);
    expect(await moves(`${no} { ${enter} }`)).toEqual([]);
    for (const css of [
      ".p { transition: opacity 1s, translate 1s; }",
      ".p { transition: 150ms; }",
      ".p[data-ending-style] { translate: 0 8px; }",
      ".p:active { scale: 0.97; }",
      ".p { animation: in 1s; } @keyframes in { from { opacity: 0; transform: translateY(8px); } }",
      ".p::after { content: ''; animation: in 1s infinite; } @keyframes in { to { rotate: 1turn; } }",
      ".p { scroll-behavior: smooth; }",
    ]) {
      expect(await moves(css), css).toHaveLength(1);
      expect(await moves(`${no} { ${css} }`), `${no} ${css}`).toEqual([]);
    }
    expect(
      await moves(
        ".p { transition: opacity 1s; } .p[data-starting-style] { opacity: 0; } .p:active { --s: 1; scale: var(--s); }",
      ),
    ).toEqual([]);
    host.remove();
  });

  it("an effect that does not clean up", async () => {
    const leaky = (effect: () => void | (() => void)) => () => {
      function Leaky() {
        useEffect(effect, []);
        return <p>Leaky</p>;
      }
      return <Leaky />;
    };
    const onResize = () => () => {};
    for (const effect of [
      () => window.addEventListener("resize", onResize()),
      () => document.addEventListener("keydown", onResize(), true),
      () => new ResizeObserver(() => {}).observe(document.body),
      () => void setInterval(() => {}, 1e6),
      // Removed with another function, or without the capture flag, a listener stays.
      () => {
        window.addEventListener("scroll", onResize(), true);
        return () => window.removeEventListener("scroll", onResize(), true);
      },
      () => {
        const fn = onResize();
        window.addEventListener("scroll", fn, true);
        return () => window.removeEventListener("scroll", fn);
      },
    ])
      expect(await leaks(leaky(effect)), String(effect)).toHaveLength(1);
    expect(
      await leaks(
        leaky(() => {
          const fn = onResize();
          const stop = new AbortController();
          const seen = new ResizeObserver(fn);
          seen.observe(document.body);
          window.addEventListener("resize", fn);
          document.addEventListener("click", fn, { signal: stop.signal });
          return () => {
            window.removeEventListener("resize", fn);
            stop.abort();
            seen.disconnect();
          };
        }),
      ),
    ).toEqual([]);
  });
});
