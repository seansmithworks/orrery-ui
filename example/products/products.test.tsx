// @vitest-environment jsdom
// The example products in use: what a press leads to, and where focus lands after it.
import { act, StrictMode, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Cotterpin from "./cotterpin/App";
import { SMALL_TALK } from "./cotterpin/data";
import Germane from "./germane/App";
import { LOTS, record } from "./germane/data";
import PlainCotterpin from "./plain/cotterpin/App";
import PlainGermane from "./plain/germane/App";
import Skerrow from "./skerrow/App";

// React's act() needs this flag outside a test renderer.
(
  globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  // What jsdom lacks: no media feature matches, nothing scrolls, resizes or animates.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal("scrollTo", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView ??= () => {};
  // Chromium returns a promise from an element's scrollTo; an effect that hands it to React as a cleanup empties the page.
  (Element.prototype as { scrollTo: unknown }).scrollTo = () => Promise.resolve();
  Element.prototype.getAnimations ??= () => [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 20)));
const draw = async (App: ComponentType) => {
  // Strict, as example/products/main.tsx draws them: every effect's cleanup runs once at the start.
  await act(async () => root.render(<StrictMode><App /></StrictMode>));
  await settle();
};
const textOf = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
/** The first button, link or radio whose name starts with these words. The last dialog comes first: it is on top. */
const control = (name: string) => {
  const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1);
  const found = [...(dialog?.querySelectorAll("button") ?? []), ...document.querySelectorAll<HTMLElement>("button, a[href], input")].find((el) =>
    textOf(el).startsWith(name),
  );
  if (!found) throw new Error(`No control named ${name}`);
  return found;
};
const press = async (name: string) => {
  const el = control(name);
  await act(async () => {
    el.focus();
    el.click();
  });
  await settle();
};
const field = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent!.trim().startsWith(label));
  const input = found?.control ?? found?.querySelector("input");
  if (!(input instanceof HTMLInputElement)) throw new Error(`No field labelled ${label}`);
  return input;
};
const type = async (label: string, value: string) => {
  const input = field(label);
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
    input.blur();
  });
  await settle();
};

describe("Skerrow", () => {
  it("opens the crossings from a pass with no booking", async () => {
    await draw(Skerrow);
    await press("Pass");
    await press("See tonight's crossings");
    expect(host.querySelector("h1")!.textContent).toBe("Haldness to Sandrøy");
  });

  it("changes the booked cabin on the booked ship and day, whatever was looked at since", async () => {
    await draw(Skerrow);
    await press("Fri 25");
    await press("21:30");
    await press("Cabin E");
    await press("Book cabin E");
    await press("Book for");
    expect(host.textContent).toContain("Friday 25 December");

    await press("Crossings");
    await press("Sat 26");
    await press("22:15");
    expect(host.textContent).toContain("Fulmar, D deck");

    await press("Pass");
    await press("Change cabin");
    expect(host.textContent).toContain("Kittiwake, D deck");
    expect(host.querySelector<HTMLInputElement>('input[name="cabin"]:checked')!.value).toBe("E");

    await press("Crossings");
    expect(control("Fri 25").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Germane", () => {
  const lot = LOTS.find((l) => l.id === "V-2091")!;

  it("keeps what each corrected number said, and only that one", () => {
    const counted = record(lot, 12, 2);
    expect(counted.counts.at(-1)).toMatchObject({ normal: 12, abnormal: 2 });
    const bad = record(counted, 12, 3).counts.at(-1)!;
    expect([bad.was, bad.wasAbnormal]).toEqual([undefined, 2]);
    const good = record(counted, 14, 2).counts.at(-1)!;
    expect([good.was, good.wasAbnormal]).toEqual([12, undefined]);
    const both = record(record(counted, 12, 3), 14, 3).counts.at(-1)!;
    expect([both.was, both.wasAbnormal]).toEqual([12, 2]);
  });

  it("strikes the old abnormal count beside the new one", async () => {
    await draw(Germane);
    await press("Count tray");
    await type("Normal seedlings today", "2");
    await type("Abnormal today", "1");
    await press("Save count");
    await press("Correct count");
    await type("Abnormal today", "3");
    await press("Save count");
    const cells = [...host.querySelectorAll('table[aria-label="Counts so far"] tbody tr:last-child td')];
    expect(cells.map((c) => c.querySelector("s")?.textContent)).toEqual([undefined, undefined, "1", undefined]);
    expect(cells[2]!.textContent).toBe("1 3");
  });

  it("puts focus on the page when the last tray takes the header's button with it", async () => {
    await draw(Germane);
    for (let left = LOTS.length; left > 0 && host.querySelector("h1")!.textContent !== "Every tray is counted"; left--) {
      await press("Count next tray");
      await type("Normal seedlings today", "1");
      await press("Save count");
      expect(document.activeElement, "focus never drops to the body").not.toBe(document.body);
    }
    expect(host.querySelector("h1")!.textContent).toBe("Every tray is counted");
    expect(document.activeElement).toBe(host.querySelector(".gm-page"));
  });

  it("gives focus back to the button that opened the count when it is still there", async () => {
    await draw(Germane);
    const opener = control("Count tray");
    await press("Count tray");
    await press("Cancel");
    expect(document.activeElement).toBe(opener);
  });
});

describe("Germane without Orrery", () => {
  it("strikes the old abnormal count beside the new one", async () => {
    // jsdom draws a dialog but cannot open one.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    await draw(PlainGermane);
    await press("Count next tray");
    await type("Normal seedlings today", "2");
    await type("Abnormal today", "1");
    await press("Save");
    await press("Correct");
    await type("Abnormal today", "3");
    await press("Save");
    const cells = [...host.querySelectorAll(".gm-counts tbody tr:not(.gm-ahead)")].at(-1)!.querySelectorAll("td");
    expect([...cells].map((c) => c.querySelector("del")?.textContent)).toEqual([undefined, "1", undefined]);
    expect(cells[1]!.textContent).toBe("corrected from 1 to 3");
  });
});

describe.each([
  ["Cotterpin", Cotterpin],
  ["Cotterpin without Orrery", PlainCotterpin],
])("%s", (_, App) => {
  it("draws, and is still there after Start over", async () => {
    await draw(App);
    expect(host.textContent).toContain("How far past 12 is it?");
    await press("Start over");
    expect(host.textContent).toContain("How far past 12 is it?");
  });
});

describe("Cotterpin", () => {
  const stillness = (matches: boolean) =>
    vi.stubGlobal("matchMedia", () => ({ matches, addEventListener() {}, removeEventListener() {} }));
  const lastMessage = () => [...host.querySelectorAll('[role="log"] article')].at(-1)!;

  it("takes the keyboard to the reply that follows an answer and Start the repair", async () => {
    stillness(true);
    await draw(Cotterpin);
    for (const [name, next] of [
      ["About 1/16 inch", "11 or more"],
      ["11 or more", "Start the repair"],
      ["Start the repair", "0 of 5 done"],
    ]) {
      await press(name!);
      expect(document.activeElement).toBe(lastMessage());
      expect(lastMessage().textContent).toContain(next);
    }
  });

  it("keeps the keyboard on Start over", async () => {
    await draw(Cotterpin);
    await press("Start over");
    expect(document.activeElement).toBe(control("Start over"));
  });

  it("draws the answer that was picked, not one the pointer was over", async () => {
    stillness(true);
    await draw(Cotterpin);
    const drawing = () => host.querySelector('section[aria-labelledby="ruler-title"] svg')!.outerHTML;
    const other = control("1/8 inch or more");
    await act(async () => other.focus());
    const eighth = drawing();
    // The picked button goes away while it still has the pointer and the focus, so neither leaves it.
    await act(async () => control("Less than 1/16 inch").click());
    await settle();
    expect(drawing()).not.toBe(eighth);
  });

  it("copies the words a stopped reply shows, and no more", async () => {
    const copied: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (t: string) => void copied.push(t) } });
    await draw(Cotterpin);
    const box = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "squeaky brakes");
      box.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
    await act(async () => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    await act(() => new Promise<void>((done) => setTimeout(done, 200)));
    await press("Stop");
    const shown = lastMessage().querySelector("p")!.textContent!;
    expect(shown).not.toBe("");
    expect(SMALL_TALK[0]!.reply).not.toBe(shown);
    await act(async () => [...lastMessage().querySelectorAll("button")].find((b) => textOf(b) === "Copy")!.click());
    expect(copied).toEqual([shown]);
  });

  const PUNCTURE = SMALL_TALK.find((t) => t.reply.startsWith("Run a thumb"))!;
  const replyTo = (text: string) => SMALL_TALK.find((t) => t.match.test(text));

  it.each(["flat", "I got a flat tire", "two flats", "my tyres are bald", "it is punctured", "puncture", "a new inner tube", "innertube", "tubeless"])(
    "answers a puncture question: %s",
    (text) => expect(replyTo(text)).toBe(PUNCTURE),
  );
  it.each(["the entire chain slips", "I am tired of this", "a retired racer", "it is inflated"])(
    "does not take another word for one: %s",
    (text) => expect(replyTo(text)).not.toBe(PUNCTURE),
  );
});
