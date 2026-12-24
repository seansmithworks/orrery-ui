// @vitest-environment jsdom
// The roles, names and states of the parts with no behavior of their own beyond a press: Steps, Gauge, DataList,
// RowList, NavList, TabBar, Section, PageHeader, Panel, Callout, Figure.
import { act, createRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Callout,
  Chip,
  DataList,
  Figure,
  Gauge,
  NavList,
  PageHeader,
  Panel,
  RowList,
  Section,
  Sidebar,
  Steps,
  TabBar,
} from "./index";

// React's act() needs this flag outside a test renderer.
(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (ui: ReactNode) => act(() => root.render(ui));
const $ = <E extends HTMLElement = HTMLElement>(selector: string) =>
  host.querySelector<E>(selector)!;
/** One attribute of every element a selector matches, in order; null where it is absent. */
const attrs = (selector: string, name: string) =>
  [...host.querySelectorAll(selector)].map((el) => el.getAttribute(name));
/** The words a screen reader is given: everything but what is hidden from it. */
const said = (el: Element) => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll("[aria-hidden=true]").forEach((h) => h.remove());
  return copy.textContent;
};

describe("Steps", () => {
  it("is still a list where a list drawn with no markers stops being one (Safari)", () => {
    draw(
      <Steps.Root aria-label="Setup">
        <Steps.Step>Name it</Steps.Step>
      </Steps.Root>,
    );
    expect(attrs("ol", "role")).toEqual(["list"]);
  });

  it("marks the step to do now, and says Done in words after a finished one", () => {
    draw(
      <Steps.Root doneLabel="Finished">
        <Steps.Step status="done">Name it</Steps.Step>
        <Steps.Step status="current">Invite people</Steps.Step>
        <Steps.Step>Send</Steps.Step>
      </Steps.Root>,
    );
    expect(attrs("li", "aria-current")).toEqual([null, "step", null]);
    expect([...host.querySelectorAll("li")].map(said)).toEqual([
      "Name itFinished",
      "Invite people",
      "Send",
    ]);
  });

  it("is a checkbox the step names when the reader ticks it, and keeps focus as it turns", () => {
    function One() {
      const [done, setDone] = useState(false);
      return (
        <Steps.Root>
          <Steps.Step status={done ? "done" : "current"} onDoneChange={setDone}>
            Water it
          </Steps.Step>
        </Steps.Root>
      );
    }
    draw(<One />);
    const box = $<HTMLInputElement>("input");
    expect(said(box.labels![0])).toBe("Water it");
    for (const checked of [true, false]) {
      act(() => {
        box.focus();
        box.click();
      });
      expect($<HTMLInputElement>("input").checked).toBe(checked);
      expect(document.activeElement).toBe(box);
      // The box says it is ticked; Done in words would say it twice.
      expect(said($("li"))).toBe("Water it");
    }
  });
});

describe("Gauge", () => {
  it("is a meter that says its amount in words and what the mark means", () => {
    draw(
      <Gauge
        label="Used"
        value={412}
        max={500}
        valueText="412 of 500 GB"
        mark={450}
        markLabel="Backups stop at 450 GB"
      />,
    );
    expect(
      ["valuemin", "valuenow", "valuemax", "valuetext"].map((a) =>
        $("[role=meter]").getAttribute(`aria-${a}`),
      ),
    ).toEqual(["0", "412", "500", "412 of 500 GB, Backups stop at 450 GB"]);
  });

  it("counts what is being added, and never past its own scale", () => {
    const now = () =>
      ["valuenow", "valuetext"].map((a) =>
        $("[role=meter]").getAttribute(`aria-${a}`),
      );
    draw(<Gauge label="Used" value={40} adding={20} />);
    expect(now()).toEqual(["60", "60"]);
    draw(<Gauge label="Used" value={90} adding={20} />);
    expect(now()).toEqual(["100", "110"]);
  });
});

describe("DataList and RowList", () => {
  it("pairs each term with its value", () => {
    draw(
      <DataList.Root>
        <DataList.Item label="Plan" value="Team" />
      </DataList.Root>,
    );
    expect($("dl > div > dt").textContent).toBe("Plan");
    expect($("dl > div > dt + dd").textContent).toBe("Team");
  });

  it("is still a list in Safari, and a row is one link, one button or neither", () => {
    const onClick = vi.fn();
    draw(
      <RowList.Root aria-label="Payments">
        <RowList.Row title="Northwind" href="#1042" current />
        <RowList.Row title="Kiln" onClick={onClick} />
        <RowList.Row title="Harbor" />
      </RowList.Root>,
    );
    expect(attrs("ul", "role")).toEqual(["list"]);
    expect(
      [...host.querySelectorAll("li > *")].map((el) => el.tagName),
    ).toEqual(["A", "BUTTON", "DIV"]);
    expect(attrs("li > *", "aria-current")).toEqual(["true", null, null]);
    act(() => $("button").click());
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("NavList", () => {
  const items = (
    <>
      <NavList.Item href="#home" count={3}>
        Home
      </NavList.Item>
      <NavList.Group label="Reports">
        <NavList.Item href="#weekly" current>
          Weekly
        </NavList.Item>
      </NavList.Group>
    </>
  );
  /** List items with no list around them: a screen reader says neither the list nor how long it is. */
  const strays = () =>
    [...host.querySelectorAll("li")].filter(
      (li) => !li.parentElement!.matches("ul, ol"),
    );

  it("puts a list item only inside a list, in a Section or straight in the nav", () => {
    draw(<NavList.Root aria-label="Main">{items}</NavList.Root>);
    expect(strays()).toEqual([]);
    expect($("nav > .orr-navlist__entry > a").textContent).toBe("Home3");
    expect($("nav > .orr-navlist__group > ul > li > a").textContent).toBe(
      "Weekly",
    );
    draw(
      <NavList.Root aria-label="Main">
        <NavList.Section title="Workspace">{items}</NavList.Section>
      </NavList.Root>,
    );
    expect(strays()).toEqual([]);
    expect(host.querySelectorAll("li")).toHaveLength(3);
    const list = $("ul");
    expect(
      document.getElementById(list.getAttribute("aria-labelledby")!)
        ?.textContent,
    ).toBe("Workspace");
  });

  it("keeps a caller's own list in the Root a list", () => {
    draw(
      <NavList.Root aria-label="Main">
        <ul>{items}</ul>
        <NavList.Item href="#help">Help</NavList.Item>
      </NavList.Root>,
    );
    expect(strays()).toEqual([]);
    expect(
      [...$("nav > ul").children].map((el) => el.tagName.toLowerCase()),
    ).toEqual(["li", "li"]);
    expect($("nav > div > a").textContent).toBe("Help");
  });

  it("opens the group that holds the current page, and its button says and does open and closed", () => {
    draw(<NavList.Root aria-label="Main">{items}</NavList.Root>);
    const button = $("button");
    const list = document.getElementById(
      button.getAttribute("aria-controls")!,
    )!;
    expect(attrs("[aria-current]", "aria-current")).toEqual(["page"]);
    for (const open of [true, false, true]) {
      expect(button.getAttribute("aria-expanded")).toBe(String(open));
      expect(list.hidden).toBe(!open);
      act(() => {
        button.focus();
        button.click();
      });
      expect(document.activeElement).toBe(button);
    }
  });

  it("is the only landmark a Sidebar holds", () => {
    draw(
      <Sidebar header="Orbit desk" footer="Ada">
        <NavList.Root aria-label="Main">{items}</NavList.Root>
      </Sidebar>,
    );
    expect(attrs("nav, aside, header, footer", "aria-label")).toEqual(["Main"]);
  });
});

describe("TabBar", () => {
  it("is a nav of links, not tabs: one is the page, and the label alone names each", () => {
    draw(
      <TabBar.Root aria-label="Main">
        <TabBar.Item href="#home" current icon="H">
          Home
        </TabBar.Item>
        <TabBar.Item href="#pay" icon="P">
          Pay
        </TabBar.Item>
      </TabBar.Root>,
    );
    expect(attrs("nav", "aria-label")).toEqual(["Main"]);
    expect(attrs("nav > ul > li > a", "aria-current")).toEqual(["page", null]);
    expect([...host.querySelectorAll("a")].map(said)).toEqual(["Home", "Pay"]);
    expect(host.querySelector("[role=tab], [role=tablist]")).toBeNull();
  });
});

describe("the page's own parts", () => {
  it("Section is named by its heading, at the level it is given", () => {
    draw(
      <Section title="Recent signals" level={3}>
        Quiet.
      </Section>,
    );
    const id = $("section").getAttribute("aria-labelledby")!;
    expect(document.getElementById(id)).toBe($("h3"));
    expect($("h3").textContent).toBe("Recent signals");
  });

  it("PageHeader holds the one h1 and a named breadcrumb, and no empty nav", () => {
    draw(<PageHeader title="Overview" breadcrumb={<ol />} />);
    expect(host.querySelectorAll("h1")).toHaveLength(1);
    expect(attrs("nav", "aria-label")).toEqual(["Breadcrumb"]);
    draw(<PageHeader title="Overview" />);
    expect(host.querySelector("nav")).toBeNull();
  });

  it("Panel says nothing of its own and takes the element and name it is given", () => {
    draw(<Panel>Altitude</Panel>);
    expect(
      ["role", "tabindex"].map((a) => $(".orr-panel").getAttribute(a)),
    ).toEqual([null, null]);
    draw(
      <Panel render={<aside />} aria-label="Orbit 7">
        Altitude
      </Panel>,
    );
    expect($("aside.orr-panel").getAttribute("aria-label")).toBe("Orbit 7");
  });

  it("Callout interrupts no one until the page asks it to", () => {
    draw(<Callout tone="negative">Sync failed.</Callout>);
    expect(attrs(".orr-callout", "role")).toEqual([null]);
    draw(
      <Callout tone="negative" role="alert">
        Sync failed.
      </Callout>,
    );
    expect(attrs(".orr-callout", "role")).toEqual(["alert"]);
  });

  it("Figure says a change with its sign, not by its arrow or color", () => {
    draw(<Figure value={92} label="Orders" change={-0.12} />);
    // Any arrow is decoration.
    expect(attrs("svg:not([aria-hidden=true])", "class")).toEqual([]);
    expect(said($(".orr-figure__change"))).toBe("-12%");
  });
});

describe("what a caller passes is kept", () => {
  it("attaches a removable Chip's stable ref once, not on every render", () => {
    const seen: string[] = [];
    const ref = (el: HTMLSpanElement | null) => {
      seen.push(el ? "attached" : "let go");
    };
    for (const name of ["Mars", "Venus", "Titan"])
      draw(
        <Chip ref={ref} onRemove={() => {}}>
          {name}
        </Chip>,
      );
    expect(seen).toEqual(["attached"]);
    draw(null);
    expect(seen).toEqual(["attached", "let go"]);
  });

  it("gives a removable Chip's ref its element", () => {
    const chip = createRef<HTMLElement>();
    draw(
      <Chip ref={chip as never} onRemove={() => {}}>
        Overdue
      </Chip>,
    );
    expect(chip.current).toBe($(".orr-chip"));
  });

  it("lets a Section's own aria-label name it", () => {
    draw(<Section title="Signals" aria-label="Signals this week" />);
    expect($("section").hasAttribute("aria-labelledby")).toBe(false);
  });
});
