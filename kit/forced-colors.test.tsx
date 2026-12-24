// @vitest-environment jsdom
// What the kit still says in forced colors (Windows high contrast). jsdom applies the kit's real CSS but has no such
// mode, so the query is answered yes and `look` repaints as a browser does: a system color is kept, a transparent
// background stays, every other color becomes the system's, unless the part says forced-color-adjust: none.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  BarChart,
  Button,
  Checkbox,
  Chip,
  Field,
  Gauge,
  IconButton,
  Input,
  Menu,
  Message,
  NavList,
  Radio,
  RowList,
  Select,
  Steps,
  Switch,
  TabBar,
  Table,
  Tabs,
  Toolbar,
} from "./index";

(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** The system colors the kit uses, each as a color jsdom can tell apart. */
const SYSTEM: Record<string, string> = {
  HighlightText: "rgb(1, 2, 3)",
  Highlight: "rgb(4, 5, 6)",
  CanvasText: "rgb(7, 8, 9)",
  Canvas: "rgb(10, 11, 12)",
  GrayText: "rgb(13, 14, 15)",
};
const SOURCE = import.meta.glob<string>(
  ["./**/*.css", "../tokens/generated/css/orrery{,.system}.css"],
  { query: "?raw", import: "default", eager: true },
);
/** The kit's stylesheet with its imports in place; no import nests in another. */
const KIT = SOURCE["./kit.css"].replace(
  /@import\s+"([^"]+)";/g,
  (_, file: string) => SOURCE[file],
);
const YES = "(min-width: 0px)";
const CSS = [
  SOURCE["../tokens/generated/css/orrery.css"],
  SOURCE["../tokens/generated/css/orrery.system.css"],
  // This brand draws no bubble; another does.
  ":root { --kit-message-bubble: 1; }",
  KIT,
]
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\((forced-colors: active|hover: hover)\)/g, YES)
  .replace(/:hover\b/g, "[data-hover]")
  .replace(/:focus-visible\b/g, "[data-focus]")
  .replace(
    /\b(Highlight|Canvas|Gray)(Text)?\b/g,
    (name) => SYSTEM[name] ?? name,
  );

let host: HTMLDivElement;
let root: Root;
let sheet: HTMLStyleElement;
beforeEach(() => {
  for (const name of ["ResizeObserver", "IntersectionObserver"] as const)
    globalThis[name] ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as never;
  Element.prototype.getAnimations ??= () => [];
  sheet = document.createElement("style");
  sheet.textContent = CSS;
  document.head.append(sheet);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  sheet.remove();
});
async function draw(ui: ReactNode) {
  await act(async () => root.render(ui));
  // A popup is placed a frame after it opens.
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
}

/** A computed color as a system color's name, "clear", or as it is when it is the brand's. */
function name(color: string) {
  const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
  if (color === "transparent" || a === 0) return "clear";
  const rgb = /^color\(/.test(color)
    ? [r, g, b].map((v) => Math.round(v * 255))
    : [r, g, b];
  const same = `rgb(${rgb.join(", ")})`;
  return Object.keys(SYSTEM).find((k) => SYSTEM[k] === same) ?? color;
}
/** What a browser paints for an element. */
function look(selector: string, nth = 0, pseudo?: string) {
  const el = document.querySelectorAll(selector)[nth];
  expect(el, `${selector}, ${nth}`).toBeTruthy();
  const s = getComputedStyle(el, pseudo);
  const own = s.getPropertyValue("forced-color-adjust") === "none";
  const paint = (prop: string, forced: string) => {
    const raw = s.getPropertyValue(prop);
    if (own || Object.values(SYSTEM).includes(raw)) return name(raw);
    return forced === "Canvas" && name(raw) === "clear" ? "clear" : forced;
  };
  const line = (side: string) =>
    ["none", "hidden", ""].includes(s.getPropertyValue(`${side}-style`)) ||
    parseFloat(s.getPropertyValue(`${side}-width`)) === 0
      ? "none"
      : `${s.getPropertyValue(`${side}-width`)} ${paint(`${side}-color`, "CanvasText")}`;
  return {
    fill: paint("background-color", "Canvas"),
    text: paint("color", "CanvasText"),
    edge: line("border-top"),
    end: line("border-right"),
    outline: line("outline"),
  };
}
const CHOSEN = { fill: "Highlight", text: "HighlightText" };

it("keeps the chosen one apart from its neighbor", async () => {
  await draw(
    <>
      <IconButton aria-label="Grid" pressed>
        <svg />
      </IconButton>
      <IconButton aria-label="Trails" pressed={false}>
        <svg />
      </IconButton>
      <Chip selected onSelectedChange={() => {}}>
        Ringed
      </Chip>
      <Chip selected={false} onSelectedChange={() => {}}>
        Moons
      </Chip>
      <NavList.Root aria-label="Main">
        <NavList.Item href="#a" current>
          Overview
        </NavList.Item>
        <NavList.Item href="#b">Signals</NavList.Item>
      </NavList.Root>
      <TabBar.Root aria-label="Main">
        <TabBar.Item href="#a" icon={<svg />} current>
          Home
        </TabBar.Item>
        <TabBar.Item href="#b" icon={<svg />}>
          Search
        </TabBar.Item>
      </TabBar.Root>
      <RowList.Root aria-label="Payments">
        <RowList.Row
          href="#a"
          title="Kiln"
          secondary="1041"
          trailing="Late"
          tone="negative"
          current
        />
        <RowList.Row href="#b" title="Harbor" />
      </RowList.Root>
      <Table.Root>
        <Table.Body>
          <Table.Row selected>
            <Table.Cell>Vesta</Table.Cell>
          </Table.Row>
          <Table.Row>
            <Table.Cell>Ceres</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table.Root>
    </>,
  );
  for (const part of [
    ".orr-button",
    ".orr-chip",
    ".orr-navlist__item",
    ".orr-tabbar__icon",
    ".orr-row__main",
  ]) {
    expect(look(part), part).toMatchObject(CHOSEN);
    expect(look(part, 1).fill, part).not.toBe("Highlight");
  }
  // Words inside the fill read its text color, whatever their tone.
  for (const word of ["trailing", "secondary"])
    expect(look(`.orr-row__${word}`).text).toBe("HighlightText");
  expect(look(".orr-table__row").outline).toMatch(/ Highlight$/);
  expect(look(".orr-table__row", 1).outline).toBe("none");
});

it("keeps a control that is on apart from one that is off, disabled too", async () => {
  const set = (disabled: boolean) => (
    <>
      <Checkbox aria-label="Grid" checked disabled={disabled} />
      <Checkbox aria-label="Trails" checked={false} disabled={disabled} />
      <Radio.Group aria-label="Orbit" value="a" disabled={disabled}>
        <Radio.Item value="a">Vesta</Radio.Item>
        <Radio.Item value="b">Ceres</Radio.Item>
      </Radio.Group>
      <Switch aria-label="Grid" checked disabled={disabled} />
      <Switch aria-label="Trails" checked={false} disabled={disabled} />
    </>
  );
  for (const [disabled, on, mark, off] of [
    [false, "Highlight", "HighlightText", "CanvasText"],
    [true, "GrayText", "Canvas", "GrayText"],
  ] as const) {
    await draw(set(disabled));
    for (const part of [".orr-checkbox", ".orr-radio", ".orr-switch"]) {
      expect(look(part).fill, `${part}, ${disabled}`).toBe(on);
      expect(look(part, 1).fill, `${part}, ${disabled}`).toBe("Canvas");
    }
    expect(look(".orr-checkbox").text).toBe(mark);
    expect(look(".orr-radio__indicator").fill).toBe(mark);
    expect(look(".orr-switch__thumb").fill).toBe(mark);
    expect(look(".orr-switch__thumb", 1).fill).toBe(off);
    expect(look(".orr-radio-option").text).toBe(
      disabled ? "GrayText" : "CanvasText",
    );
  }
  await draw(set(false));
  for (const el of document.querySelectorAll(".orr-switch"))
    el.setAttribute("data-hover", "");
  expect(look(".orr-switch").fill).toBe("Highlight");
  expect(look(".orr-switch__thumb", 1).fill).toBe("CanvasText");
});

it("keeps the highlighted item of a list, and says a disabled one is", async () => {
  await draw(
    <>
      <Menu.Root defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item value="a" data-highlighted="">
            Rename
          </Menu.Item>
          <Menu.Item value="b" tone="negative" data-highlighted="">
            Delete
          </Menu.Item>
          <Menu.Item value="c" disabled data-highlighted="">
            Export
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item value="d">Share</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
      <Select.Root defaultOpen>
        <Select.Trigger aria-label="Orbit" />
        <Select.Popup>
          <Select.Item value="a" data-highlighted="">
            Vesta
          </Select.Item>
          <Select.Item value="b">Ceres</Select.Item>
        </Select.Popup>
      </Select.Root>
    </>,
  );
  expect(look(".orr-menu__popup").edge).toBe("1px CanvasText");
  expect(look(".orr-menu__item")).toMatchObject(CHOSEN);
  expect(look(".orr-menu__item", 1)).toMatchObject(CHOSEN);
  expect(look(".orr-menu__item", 2)).toMatchObject({
    text: "GrayText",
    outline: "1px GrayText",
  });
  expect(look(".orr-menu__item", 3).fill).toBe("clear");
  expect(look(".orr-menu__separator").fill).toBe("CanvasText");
  expect(look(".orr-select__item")).toMatchObject(CHOSEN);
  expect(look(".orr-select__item", 1).fill).toBe("clear");
});

it("keeps how far a gauge, a chart and a list of steps have come", async () => {
  await draw(
    <>
      <Gauge
        aria-label="Tread"
        value={40}
        adding={20}
        mark={80}
        tone="caution"
      />
      <Gauge aria-label="Seats" value={80} adding={40} />
      <BarChart data={[1, 2]} y={(v) => v} highlight={1} summary="Rose to 2" />
      <Steps.Root>
        <Steps.Step status="done">Name it</Steps.Step>
        <Steps.Step status="current">Invite</Steps.Step>
        <Steps.Step>Launch</Steps.Step>
      </Steps.Root>
    </>,
  );
  const gauge = ["track", "fill", "adding", "mark"].map(
    (part) => look(`.orr-gauge__${part}`).fill,
  );
  expect(gauge).toEqual(["Canvas", "Highlight", "GrayText", "CanvasText"]);
  expect(look(".orr-gauge__adding", 1).fill).toBe("CanvasText");
  const bars = [...document.querySelectorAll(".orr-chart__bar")];
  expect(
    bars.map((b) => name(getComputedStyle(b).getPropertyValue("fill"))),
  ).toEqual(["CanvasText", "Highlight"]);
  expect(look(".orr-steps__marker")).toMatchObject(CHOSEN);
  expect(look(".orr-steps__marker", 1).edge).toBe("2px Highlight");
  expect(look(".orr-steps__marker", 2).edge).toBe("1px CanvasText");
});

it("keeps a toolbar's items on, hovered and disabled apart", async () => {
  const item = (label: string, pressed: boolean, more = {}) => (
    <Toolbar.Item
      {...more}
      render={
        <IconButton aria-label={label} variant="quiet" pressed={pressed}>
          <svg />
        </IconButton>
      }
    />
  );
  await draw(
    <Toolbar.Root aria-label="Formatting">
      {item("Off", false)}
      {item("Off, hovered", false, { "data-hover": "" })}
      {item("On", true)}
      {item("On, hovered", true, { "data-hover": "" })}
      {item("Off, disabled", false, { disabled: true })}
      {item("On, disabled", true, { disabled: true })}
    </Toolbar.Root>,
  );
  const at = (label: string) => look(`[aria-label="${label}"]`);
  expect(at("Off").fill).not.toBe("Highlight");
  expect(at("Off").outline).toBe("none");
  expect(at("Off, hovered").outline).toBe("1px CanvasText");
  expect(at("On")).toMatchObject({ ...CHOSEN, outline: "none" });
  expect(at("On, hovered").outline).toBe("1px CanvasText");
  expect(at("Off, disabled")).toMatchObject({
    text: "GrayText",
    outline: "none",
  });
  expect(at("On, disabled")).toMatchObject({
    text: "GrayText",
    outline: "1px GrayText",
  });
  expect(at("On, disabled").fill).not.toBe("Highlight");
});

it("shows the ring on a focused toolbar item in every state, and each state's own mark without it", async () => {
  const states: [string, string, string, object][] = [
    // state, its mark, its mark under the pointer, its props
    ["off", "none", "1px CanvasText", { "aria-pressed": false }],
    ["on", "none", "1px CanvasText", { "aria-pressed": true }],
    ["disabled", "none", "none", { "aria-pressed": false, disabled: true }],
    [
      "on, disabled",
      "1px GrayText",
      "1px GrayText",
      { "aria-pressed": true, disabled: true },
    ],
    [
      "open",
      "3px Highlight",
      "3px Highlight",
      { "aria-haspopup": "menu", "aria-expanded": true },
    ],
  ];
  for (const [state, rest, hovered, props] of states)
    for (const hover of [false, true])
      for (const focus of [false, true]) {
        await draw(
          <Toolbar.Root aria-label="Formatting">
            <Toolbar.Item
              variant="quiet"
              focusableWhenDisabled
              {...props}
              {...(hover && { "data-hover": "" })}
              {...(focus && { "data-focus": "" })}
            >
              Bold
            </Toolbar.Item>
          </Toolbar.Root>,
        );
        const at = `${state}${hover ? ", hovered" : ""}${focus ? ", focused" : ""}`;
        const mark = hover ? hovered : rest;
        expect(look(".orr-toolbar__item").outline, at).toBe(
          focus ? "2px CanvasText" : mark,
        );
      }
});

it("draws an edge as an edge, and room as room", async () => {
  await draw(
    <>
      <Button variant="primary">Save</Button>
      <Button loading>Saving</Button>
      <Field.Root>
        <Field.Label>Name</Field.Label>
        <Input size="s" />
      </Field.Root>
      <Toolbar.Root aria-label="Orbit">
        <Toolbar.Item variant="quiet">Pause</Toolbar.Item>
        <Toolbar.Separator />
        <Toolbar.Item variant="quiet" disabled>
          Reset
        </Toolbar.Item>
        <Toolbar.Item>Share</Toolbar.Item>
        {/* Not an item: a popup opened from the bar mounts its buttons in it like this. */}
        <Button variant="quiet">Done</Button>
      </Toolbar.Root>
      <Tabs.Root defaultValue="a">
        <Tabs.List aria-label="Orbit">
          <Tabs.Tab value="a">Moons</Tabs.Tab>
          <Tabs.Tab value="b" disabled>
            Rings
          </Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>
      <Message role="user">Where is Vesta?</Message>
      <Message role="assistant" status="streaming">
        Behind the sun
      </Message>
    </>,
  );
  expect(look(".orr-button").edge).toBe("1px CanvasText");
  expect(look(".orr-button__spinner")).toMatchObject({
    edge: "2px CanvasText",
    end: "2px Canvas",
  });
  expect(look(".orr-input")).toMatchObject({
    edge: "1px CanvasText",
    end: "1px CanvasText",
  });
  // Room in a toolbar's own items, an edge on a button that only sits inside it.
  for (const nth of [0, 1, 2])
    expect(look(".orr-toolbar__item", nth).edge).toMatch(
      /^(none|\d+px Canvas)$/,
    );
  expect(look(".orr-toolbar .orr-button:not(.orr-toolbar__item)").edge).toBe(
    "1px CanvasText",
  );
  expect(look(".orr-toolbar__separator").fill).toBe("CanvasText");
  expect(look(".orr-tabs__indicator").fill).toBe("Highlight");
  expect(look(".orr-tabs__tab", 1).text).toBe("GrayText");
  expect(look(".orr-message__body").outline).toBe("1px CanvasText");
  expect(look(".orr-message__body", 1).outline).toBe("none");
  expect(look(".orr-message__body", 1, "::after").fill).toBe("CanvasText");
});
