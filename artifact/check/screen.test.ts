// @vitest-environment jsdom
// The finished-screen checks (screen.js), each on a page with the mistake and on the nearest page without it. jsdom applies the CSS
// but lays nothing out, so a test gives the boxes it needs: data-box="left top width height" on an element, data-lines on a text.
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./screen.js";

type Finding = { check: string; selector: string; detail: string };
type Screen = ((doc: Document, o?: { phone?: boolean; artifact?: boolean }) => Finding[]) & {
  CHECKS: string[];
};
const { orreryScreen } = globalThis as unknown as { orreryScreen: Screen };

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height }) as DOMRect;
const boxOf = (el: Element) => {
  const [l, t, w, h] = (el.getAttribute("data-box") ?? "0 0 100 20").split(" ").map(Number);
  return rect(l, t, w, h);
};

beforeAll(() => {
  Element.prototype.getBoundingClientRect = function () {
    return boxOf(this);
  };
  Range.prototype.getClientRects = function () {
    const el = (this.startContainer.nodeType === 1 ? this.startContainer : this.startContainer.parentElement) as Element;
    const b = boxOf(el);
    const lines = Number(el.getAttribute("data-lines") ?? 1);
    // The words of a table cell are narrower than the cell and stand at its start; data-text="left width" puts them elsewhere.
    if (el.closest("table") && this.startContainer.nodeType === 3) {
      const [l, w] = (el.getAttribute("data-text") ?? `${b.left} ${Math.min(b.width, 7 * this.toString().trim().length)}`).split(" ").map(Number);
      return [rect(l, b.top, w, 20)] as unknown as DOMRectList;
    }
    // Elsewhere the words fill their box, unless data-text says where they stand.
    const text = el.getAttribute("data-text")?.split(" ").map(Number);
    if (text) return [rect(text[0], b.top, text[1], 20)] as unknown as DOMRectList;
    return Array.from({ length: lines }, (_, i) => rect(b.left, b.top + i * 20, b.width, 20)) as unknown as DOMRectList;
  };
});
afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});
afterAll(() => vi.restoreAllMocks());

const TOKENS = ":root { --positive: rgb(0, 128, 0); --negative: rgb(200, 0, 0); --caution: rgb(180, 120, 0); }";
function run(html: string, css = "", phone = false) {
  document.head.innerHTML = `<style>${TOKENS}${css}</style>`;
  document.body.innerHTML = html;
  return orreryScreen(document, { phone });
}
const checks = (found: Finding[]) => found.map((f) => f.check);

describe("sideways-scroll", () => {
  const phone = (html: string, css = "", scrollWidth = window.innerWidth) => {
    vi.spyOn(document.documentElement, "scrollWidth", "get").mockReturnValue(scrollWidth);
    return run(html, css, true);
  };
  const W = window.innerWidth;
  const wide = `data-box="0 0 ${W + 60} 20"`;
  it("the page scrolls sideways", () => {
    expect(phone(`<main><p ${wide}>A long line</p></main>`, "", W + 60)).toEqual([
      expect.objectContaining({ check: "sideways-scroll", selector: "body > main > p" }),
    ]);
  });
  it("content is cut off where the page hides its overflow", () => {
    expect(checks(phone(`<main ${`data-box="0 0 ${W} 900"`} style="overflow-x: hidden"><p ${wide}>A long line</p></main>`))).toEqual(["sideways-scroll"]);
  });
  it("silent: a scroller of its own, a small clipped picture, a panel parked off screen, a page that fits", () => {
    for (const html of [
      `<div style="overflow-x: auto"><table><tr><td ${wide}>1</td></tr></table></div>`,
      `<div style="overflow: hidden" data-box="0 0 200 20"><p ${wide}>A long line</p></div>`,
      `<nav data-box="${W + 10} 0 280 600"><a href="/x" data-box="${W + 20} 0 200 20">People</a></nav>`,
      `<p data-box="0 0 ${W} 20">A line</p>`,
      `<main data-box="0 0 ${W} 900" style="overflow-x: hidden"><img alt="" ${wide}></main>`,
      `<div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap" data-box="16 0 ${W - 32} 20"><a href="/x" ${wide}>A long line</a></div>`,
    ])
      expect(phone(html), html).toEqual([]);
  });
});

describe("squeezed-text", () => {
  const text = "Eleven of the 18 were back by lunch, which leaves seven to come before we close for the day.";
  it("running text on lines too short to read", () => {
    const found = run(`<p data-lines="9" data-box="0 0 96 180">${text}</p>`, "", true);
    expect(checks(found)).toEqual(["squeezed-text"]);
    expect(found[0].detail).toMatch(/9 lines of about 10 characters, in 96px/);
  });
  it("silent: a readable line, a short label that wraps, code, and a wide window", () => {
    expect(run(`<p data-lines="3">${text}</p>`, "", true)).toEqual([]);
    expect(run('<h2 data-lines="5">Overdue for more than two weeks</h2>', "", true)).toEqual([]);
    expect(run(`<h1 data-lines="9" data-box="0 0 343 700">${text}</h1>`, "", true)).toEqual([]); // a large headline
    expect(run(`<pre data-lines="9">${text}</pre>`, "", true)).toEqual([]);
    expect(run(`<p data-lines="9" data-box="0 0 96 180">${text}</p>`)).toEqual([]);
  });
});

describe("dead-link", () => {
  it.each(["", "#", "#!", "#calls", "javascript:void(0)", "https://", "#two%20words"])("href=%j goes nowhere", (href) => {
    expect(checks(run(`<h2 id="decisions">Calls</h2><a href="${href}">Back to your calls</a>`))).toEqual(["dead-link"]);
  });
  it.each(["#calls", "#top", "#/people", "#!people", "#:~:text=calls", "/people", "people.html#x", "https://example.com/#calls", "mailto:a@example.com", "#named", "#caf%C3%A9"])(
    "href=%j is left alone",
    (href) => {
      expect(run(`<h2 id="calls">Calls</h2><a name="named"></a><p id="café">x</p><a href="${href}">Go</a>`)).toEqual([]);
    },
  );
  it("a menu of views is left alone when it marks the current one, and a list of contents is not", () => {
    const nav = (current: string) => `<nav><a href="#home" ${current} style="font-weight: 600">Home</a><a href="#signals">Signals</a></nav>`;
    expect(run(nav('aria-current="page"'))).toEqual([]);
    expect(checks(run(nav("")))).toEqual(["dead-link", "dead-link"]);
    expect(checks(run(nav('aria-current="false"')))).toEqual(["dead-link", "dead-link"]);
  });
  it("a link to this page by its full address is held to the same", () => {
    const here = document.URL.split("#")[0];
    expect(checks(run(`<a href="${here}#gone">Go</a>`))).toEqual(["dead-link"]);
  });
});

describe("hidden-label", () => {
  it.each([
    ["a placeholder", '<input placeholder="Workspace name" value="Orbit Lab">'],
    ["aria-label", '<input aria-label="Workspace name" value="Orbit Lab">'],
    ["a hint below the field", '<div><input value="Orbit Lab"><p>Shown to everyone.</p></div>'],
    ["title", '<form><select title="Role"><option>Editor</option></select></form>'],
    ["a visually hidden label", '<label for="n" class="sr">Workspace name</label><input id="n">'],
    ["a label that is not displayed", '<label for="n" style="display: none">Workspace name</label><input id="n">'],
    ["a label with no text", '<label><input></label>'],
    ["aria-label on a switch", '<span role="switch" aria-label="Weekly summary"></span>'],
    ["aria-label on a textarea", '<form><textarea aria-label="Bio"></textarea><button>Save</button></form>'],
  ])("%s is not a label a person can see", (_, html) => {
    const sr = ".sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }";
    expect(checks(run(`<main>${html}</main>`, sr))).toEqual(["hidden-label"]);
  });
  it.each([
    ["label for", '<label for="n">Workspace name</label><input id="n">'],
    ["a wrapping label", "<label>Workspace name <input></label>"],
    ["aria-labelledby", '<h3 id="l">Role</h3><button role="combobox" aria-labelledby="l">Editor</button>'],
    ["text beside a switch that says its name", '<div><span>Weekly summary</span><span role="switch" aria-label="Weekly summary"></span></div>'],
    ["text beside a switch with no name at all, which axe reports", '<div><span>Weekly summary</span><button role="switch"></button></div>'],
    ["a search box", '<input type="search" aria-label="Search people">'],
    ["a filter box", '<input placeholder="Filter by name">'],
    ["a cell under a column header", '<table><tr><td><input type="checkbox" aria-label="Pick Mars"></td></tr></table>'],
    ["a toolbar", '<div role="toolbar"><select aria-label="Font"><option>Sans</option></select></div>'],
    ["a message box with its Send button", '<form><textarea aria-label="Message"></textarea><button aria-label="Send">x</button></form>'],
    ["a message box and its Send button in a plain box", '<div><div><textarea aria-label="Message"></textarea></div><div><button aria-label="Send">x</button></div></div>'],
    ["a search box named by what it looks through", '<input aria-label="Email or name" placeholder="Search by email">'],
    ["a checkbox beside the thing it is about", '<ul><li><input type="checkbox" aria-label="Mark Buy milk as done"> Buy milk</li></ul>'],
    ["a one-line message box", '<form><input aria-label="Message" placeholder="Message Mars"><button>Send</button></form>'],
    ["a code in several boxes under one title", '<fieldset><legend>Verification code</legend><input aria-label="Digit 1"><input aria-label="Digit 2"></fieldset>'],
    ["a range under one title", '<div role="group" aria-labelledby="d"><h3 id="d">Dates</h3><input aria-label="Start"><input aria-label="End"></div>'],
    ["a quantity between its buttons", '<div><button>-</button><input aria-label="Quantity" value="1"><button>+</button></div>'],
    ["a checkbox in a row that says more than its title", '<ul><li><input type="checkbox" aria-label="Mark Buy milk as done"> Buy milk <span>Dec 24</span><button>Delete</button></li></ul>'],
    ["a group of choices that are each labelled", '<div role="radiogroup" aria-label="Theme"><label><input type="radio"> Light</label><label><input type="radio"> Dark</label></div>'],
    ["the unit beside an amount", '<form><label for="b">Budget</label><div><input id="b"><select aria-label="Currency"><option>USD</option></select></div></form>'],
    ["a list that shows its own choice", '<select aria-label="Sort by"><option>Newest</option></select>'],
    ["a hidden field, a submit button", '<input type="hidden" name="t"><input type="submit" value="Save">'],
    ["a field in a closed panel", '<div style="display: none"><input aria-label="Name"></div>'],
  ])("silent: %s", (_, html) => {
    expect(run(`<main>${html}</main>`)).toEqual([]);
  });
});

describe("hover-only", () => {
  it("a title that is the only place to say something", () => {
    expect(checks(run('<table><tr><td title="Borrowed by Owen Lindqvist">Tile saw</td></tr></table>'))).toEqual(["hover-only"]);
    expect(checks(run('<a href="/t" title="Due Apr 7">Ladder</a>'))).toEqual(["hover-only"]);
  });
  it.each([
    ["the title repeats the text it shortens", '<td title="Post-hole digger, large">Post-hole digger, large</td>'],
    ["the page says it elsewhere", '<p title="Owen Lindqvist">Tile saw</p><p>Owen Lindqvist has it.</p>'],
    ["it names an icon button", '<button title="Refresh"><svg></svg></button>'],
    ["an abbreviation, a time, a frame", '<abbr title="World Health Organization">WHO</abbr><time title="2026-04-15T13:38">1:38 PM</time><iframe title="Map"></iframe>'],
  ])("silent: %s", (_, html) => {
    expect(run(html)).toEqual([]);
  });
  const row = '<li class="row">Tile saw <span class="who">Owen Lindqvist</span></li>';
  it("content CSS shows on hover alone, by any property, in any wrapper", () => {
    for (const [away, back] of [
      ["opacity: 0", "opacity: 1"],
      ["visibility: hidden", "visibility: visible"],
      ["display: none", "display: inline"],
      ["clip-path: inset(50%)", "clip-path: none"],
    ])
      for (const wrap of [(c: string) => c, (c: string) => `@layer x { @media (min-width: 0px) { ${c} } }`])
        expect(checks(run(row, wrap(`.who { ${away}; } .row:hover .who { ${back}; }`))), away).toEqual(["hover-only"]);
    expect(checks(run(row, ".who { opacity: 0; } .row { &:hover .who { opacity: 1; } }")), "nested").toEqual(["hover-only"]);
    const button = '<li class="row">Mars <button class="who" aria-label="Remove"><svg></svg></button></li>';
    expect(checks(run(button, ".who { opacity: 0; } .row:hover .who { opacity: 1; }"))).toEqual(["hover-only"]);
  });
  it("the state may sit on either side of a child or sibling sign", () => {
    for (const sign of [" > ", " + ", " ~ ", " "]) {
      const html = sign.trim() && sign !== " > " ? '<b class="row">Tile saw</b><span class="who">Owen Lindqvist</span>' : row;
      const hide = `.who { opacity: 0; } .row:hover${sign}.who { opacity: 1; }`;
      expect(checks(run(html, hide)), sign).toEqual(["hover-only"]);
      expect(run(html, `${hide} .row:focus-within${sign}.who { opacity: 1; }`), sign).toEqual([]);
    }
    expect(run(row, ".who { opacity: 0; } .row:hover .who { opacity: 1; } .row:focus-within > .who { opacity: 1; }")).toEqual([]);
  });
  it("silent: focus shows it too, it is a tooltip, it is decoration, or something else hides it", () => {
    const hide = ".who { opacity: 0; } .row:hover .who { opacity: 1; }";
    expect(run(row, `${hide} .row:focus-within .who { opacity: 1; }`)).toEqual([]);
    expect(run(row, hide.replace(".row:hover .who", ".row:hover .who, .who:focus-visible"))).toEqual([]);
    expect(run(row.replace("<span", '<span role="tooltip"'), hide)).toEqual([]);
    expect(run('<li class="row">Tile saw <span class="who"></span></li>', hide)).toEqual([]);
    expect(run(`<div style="display: none">${row}</div>`, hide)).toEqual([]);
    expect(run(row, ".who { opacity: 0.6; } .row:hover .who { opacity: 1; }")).toEqual([]);
    expect(run(row, ".who { display: none; } .row:hover .who { opacity: 1; }"), "hidden by another property").toEqual([]);
    expect(run(row, ".who { opacity: 0; } @media (max-width: 1px) { .row:hover .who { opacity: 1; } }"), "a rule that does not apply").toEqual([]);
  });
});

describe("status-dot", () => {
  const dot = (more = "") => `<span class="dot" data-box="0 0 8 8" ${more}></span>`;
  const css = ".dot { background: var(--negative); } .plain { background: rgb(9, 9, 9); }";
  it.each([
    ["alone in a cell", `<table><tr><td>Tile saw</td><td>${dot('role="img" aria-label="No reply"')}</td></tr></table>`],
    ["with no name at all, under a title that makes it the value", `<table><tr><th>Tool</th><th>Status</th></tr><tr><td>Tile saw</td><td>${dot()}</td></tr></table>`],
    ["with no name and no word in the row", `<table><tr><td>${dot()}</td><td>31</td></tr></table>`],
    ["named for a reader only, beside the row's name", `<ul><li>${dot('aria-label="Late"')} Tile saw</li></ul>`],
    ["its word visually hidden", `<ul><li>${dot()}<span style="display: none">Late</span> Tile saw</li></ul>`],
    ["the value of a titled column, before other words", `<table><thead><tr><th>Status</th><th>Tool</th></tr></thead><tbody><tr><td>${dot()}</td><td>Tile saw</td></tr></tbody></table>`],
    ["alone in a row of boxes", `<main><h1>Tools</h1><div><div>${dot()}</div></div></main>`],
    ["drawn as a circle", '<table><tr><td><svg data-box="0 0 8 8" aria-label="Late"><circle fill="var(--negative)" style="fill: var(--negative)"/></svg></td></tr></table>'],
  ])("%s", (_, html) => {
    expect(checks(run(html, css))).toEqual(["status-dot"]);
  });
  it.each([
    ["the word is beside it", `<table><tr><td>${dot()} No reply</td></tr></table>`],
    ["its name is the word beside it", `<p>${dot('aria-label="Late"')} Late by 3 days</p>`],
    ["the word is in the next box", `<div><div>${dot()}</div><span>Healthy</span></div>`],
    ["the word is in the next cell", `<table><tr><td>${dot()}</td><td>Healthy</td></tr></table>`],
    ["the word is in the cell before", `<table><tr><td>Healthy</td><td>${dot()}</td></tr></table>`],
    ["a key to a chart", `<table><thead><tr><th>Key</th><th>Series</th></tr></thead><tbody><tr><td>${dot()}</td><td>Gains</td></tr></tbody></table>`],
    ["the word is the term's value", `<dl><dt>${dot()}</dt><dd>Healthy 12</dd></dl>`],
    ["it is not in a status role", '<table><tr><td><span class="plain" data-box="0 0 8 8"></span></td></tr></table>'],
    ["it is a bar", '<table><tr><td><span class="dot" data-box="0 0 90 8"></span></td></tr></table>'],
    ["it is a sign", '<table><tr><td><svg data-box="0 0 16 16"><path d="M0 0" style="fill: var(--negative)"/></svg></td></tr></table>'],
  ])("silent: %s", (_, html) => {
    expect(run(html, css)).toEqual([]);
  });
});

describe("number-align", () => {
  const table = (head: string[], rows: string[][], cell = "", th = "") =>
    `<table><thead><tr>${head.map((h) => `<th ${th}>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td ${i ? cell : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const rows = [["Tile saw", "31"], ["Ladder", "8"], ["Sander", "1,204"]];
  const END = 'style="text-align: end"';
  const RIGHT = 'style="text-align: right"';
  it("numbers from the start of the column, and numbers in the middle of it", () => {
    expect(run(table(["Tool", "Loans"], rows))).toEqual([expect.objectContaining({ check: "number-align", detail: expect.stringMatching(/column "Loans"/) })]);
    expect(checks(run(table(["Tool", "Loans"], rows, 'style="text-align: center"')))).toEqual(["number-align"]);
  });
  it.each([
    ["money and signs", [["a", "$4.50"], ["b", "-$12.00"], ["c", "€1.200,50"]]],
    ["money with its sign after, and sizes", [["a", "4 €"], ["b", "1 204 €"], ["c", "12 MB"]]],
    ["percents, with a gap", [["a", "4%"], ["b", "12.5%"], ["c", "-"]]],
  ])("%s are numbers too", (_, r) => {
    expect(checks(run(table(["Tool", "Change"], r)))).toEqual(["number-align"]);
  });
  it("a header left behind by its numbers", () => {
    expect(run(table(["Tool", "Loans"], rows, END))).toEqual([expect.objectContaining({ detail: expect.stringMatching(/header "Loans"/) })]);
  });
  it.each([
    ["aligned to the end", table(["Tool", "Loans"], rows, END, END)],
    ["aligned right", table(["Tool", "Loans"], rows, RIGHT, RIGHT)],
    ["put at the end by a box inside the cell", table(["Tool", "Loans"], rows.map(([a, b]) => [a, `<div data-text="${100 - 7 * b.length} ${7 * b.length}">${b}</div>`]), "", END)],
    ["dates in digits", table(["Tool", "Due"], [["a", "3.4.2026"], ["b", "13.4.2026"]])],
    ["phone numbers", table(["Tool", "Owner"], [["a", "555 0134"], ["b", "+49 151 2345678"]])],
    ["places in a list", table(["Tool", ""], [["a", "9"], ["b", "10"], ["c", "11"]])],
    ["a sort mark after the title", table(["Tool", 'Loans <svg></svg>'], rows, END).replace("<th >Loans", '<th data-text="45 35">Loans')],
    ["seats and ports", table(["Seat", "Port"], [["4", "80"], ["31", "8080"]])],
    ["dates and times", table(["Tool", "Due"], [["a", "Apr 3"], ["b", "Apr 11"], ["c", "1:38 PM"]])],
    ["numbers that name a thing", table(["Tool", "Order no."], [["a", "31"], ["b", "1042"]])],
    ["numbers of one width", table(["Tool", "Copies"], [["a", "4"], ["b", "2"]])],
    ["words and numbers mixed", table(["Tool", "Left"], [["a", "31"], ["b", "8 of 12"]])],
    ["one row", table(["Tool", "Loans"], [["a", "31"]])],
  ])("silent: %s", (_, html) => {
    expect(run(html)).toEqual([]);
  });
});

describe("reduced-motion", () => {
  const reduced = (on: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduced-motion") ? on && !/no-preference/.test(q) : true }));
  const rise = "@keyframes rise { from { opacity: 0; transform: translateY(24px); } }";
  it("a section that still slides in", () => {
    reduced(true);
    expect(checks(run("<section>Loans</section>", `section { animation: rise 700ms both; } ${rise}`))).toEqual(["reduced-motion"]);
  });
  it("silent: a fade, an animation reduced motion switches off, and a person who did not ask", () => {
    reduced(true);
    expect(run("<section>Loans</section>", "section { animation: in 700ms; } @keyframes in { from { opacity: 0; } }")).toEqual([]);
    for (const none of ["0s", "0.01ms", "0.001s"]) expect(run("<section>Loans</section>", `section { animation: rise ${none}; } ${rise}`), none).toEqual([]);
    expect(checks(run("<section>Loans</section>", `section { animation: rise 80ms; } ${rise}`))).toEqual(["reduced-motion"]);
    // Moves for those who did not ask, and only fades for those who did.
    expect(run("<section>Loans</section>", `section { animation: rise 700ms; } @keyframes rise { from { opacity: 0; } } @media (prefers-reduced-motion: no-preference) { ${rise} }`)).toEqual([]);
    expect(run("<section>Loans</section>", "section { animation: in 700ms; } @keyframes in { from { opacity: 0; transform: translate(-50%, -50%); } to { transform: translate(-50%, -50%); } }")).toEqual([]);
    reduced(false);
    expect(run("<section>Loans</section>", `section { animation: rise 700ms; } ${rise}`)).toEqual([]);
  });
});

it("one mistake down a list is one finding with a count", () => {
  const found = run('<ul><li title="Owen">Saw</li><li title="Dana">Ladder</li></ul>');
  expect(found).toHaveLength(1);
  expect(found[0].detail).toMatch(/\(2 times\)$/);
});

// The page checker's own pages, as their browser test (test.mjs) expects them. No layout here, so only what needs none.
describe("status-swap", () => {
  it("a mark named or worded as one thing and drawn in the color of the other", () => {
    for (const html of [
      `<span data-tone="positive" style="color: var(--negative)">Coming today</span>`,
      `<span data-tone="negative" style="color: var(--positive)">No reply</span>`,
      `<span class="badge badge--success" style="background: var(--negative)">Shipped</span>`,
      `<span style="color: var(--positive)">Failed</span>`,
      `<table><tr><td>Invoice 12</td><td style="color: var(--negative)">Paid</td></tr></table>`,
      `<span style="color: var(--positive)">Payment failed</span>`,
      `<span class="badge badge--success" style="color: var(--positive)">Failed</span>`,
      `<span style="background: var(--negative)"><span>Delivered</span></span>`,
      `<span class="dot status-error" style="background: var(--positive)" data-box="0 0 8 8"></span>`,
    ])
      expect(checks(run(html)).filter((c) => c === "status-swap"), html).toEqual(["status-swap"]);
  });
  it("silent: the right color, a neutral one, words that go either way, a count, a name that only holds the word", () => {
    for (const html of [
      `<span data-tone="positive" style="color: var(--positive)">Coming today</span>`,
      `<span data-tone="negative">No reply</span>`,
      `<span style="color: var(--positive)">Down 12%</span>`,
      `<span style="color: var(--positive)">0 failed</span>`,
      `<span style="color: var(--positive)">No longer overdue</span>`,
      `<p class="error-free" style="color: var(--positive)">Clean run</p>`,
      `<span data-tone="positive" style="color: var(--caution)">Due soon</span>`,
      `<button style="color: var(--negative)">Clear completed</button>`,
      `<span style="color: var(--positive)">2 fewer overdue</span>`,
      `<span style="color: var(--positive)">Works offline</span>`,
      `<div class="delta negative" style="color: var(--positive)">-4% from last month</div>`,
      `<div class="delta negative" style="color: var(--positive)">Down 4% from last month</div>`,
      `<s style="color: var(--positive)">Unpaid</s>`,
      `<div data-type="error" class="data-[type=success]:bg-positive" style="background: var(--negative)">Could not save</div>`,
      `<span style="color: var(--negative)">12% complete</span>`,
      `<span style="color: var(--negative)">Tax paid</span>`,
      `<div><span>Churn</span><div class="delta negative" style="color: var(--positive)">-0.4%</div></div>`,
      `<button class="btn btn-ok" style="background: var(--negative)">Delete</button>`,
      `<div><span style="color: var(--positive)">0</span> <span style="color: var(--positive)">Overdue</span></div>`,
      `<pre><span class="error" style="color: var(--positive)">+ throw error</span></pre>`,
      `<span style="color: var(--positive)">Nothing overdue</span>`,
    ])
      expect(checks(run(html)), html).not.toContain("status-swap");
  });
  it("a part of the page with its own theme is judged, whatever stands before it", () => {
    document.head.innerHTML = `<style>.app { --positive: rgb(0, 128, 0); --negative: rgb(200, 0, 0) }</style>`;
    document.body.innerHTML = `<a href="/x">Skip</a><div class="app"><span style="color: var(--positive)">Failed</span></div>`;
    expect(checks(orreryScreen(document))).toEqual(["status-swap"]);
  });
  it("silent on a page without the status colors", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<span class="error" style="color: green">Failed</span>`;
    expect(orreryScreen(document)).toEqual([]);
  });
});

describe("number-clash", () => {
  const figure = (change: string, label = "Loans") => `<div><div>364</div><div>${label}</div><div><span>${change}</span><span>vs October</span></div></div>`;
  const table = `<table><thead><tr><th>Tool</th><th>Loans</th><th>Waiting</th></tr></thead><tbody><tr><td>Tile saw</td><td>12</td><td>1</td></tr><tr><td>Pressure washer</td><td>7</td><td>9</td></tr></tbody></table>`;
  const clash = (html: string) => checks(run(html)).filter((c) => c === "number-clash").length;
  it("a percent a hundred times off, either way", () => {
    expect(clash(`<p>November was good: 364 loans, up 3.7% on October.</p>${figure("+370%")}`)).toBe(1);
    expect(clash(`<p>November was good: 364 loans, up 3.7% on October.</p>${figure("+0.037%")}`)).toBe(1);
    // A rate, and how far it moved.
    expect(clash(`<p>The error rate fell 20% after the deploy this morning.</p><div><div>Error rate</div><div>0.2%</div></div>`)).toBe(0);
  });
  it("silent: the same percent, another subject, a whole hundred, two different figures", () => {
    for (const html of [
      `<p>November was good: 364 loans, up 3.7% on October.</p>${figure("+3.7%")}`,
      `<p>Our heating bill is 3.7% of what we spend each year.</p>${figure("+370%")}`,
      `<p>Late loans are 1% of all loans this month.</p>${figure("100%")}`,
      `<p>Loans rose by 12% since the summer ended.</p>${figure("+3.7%")}`,
    ])
      expect(clash(html), html).toBe(0);
  });
  it("a sentence and the table's cell give different counts, in words or digits", () => {
    expect(clash(`<p>One thing needs you, the pressure washer, with fourteen people waiting for a single machine.</p>${table}`)).toBe(1);
    expect(clash(`<p>The pressure washer now has 14 waiting for it.</p>${table}`)).toBe(1);
    expect(clash(`<p>The tile saw has twenty-two loans.</p>${table}`)).toBe(1);
  });
  it("silent: a number that is not a plain count under that name", () => {
    const orders = `<table><thead><tr><th>Region</th><th>Orders</th><th>Returns</th></tr></thead><tbody><tr><td>North</td><td>120</td><td>8</td></tr><tr><td>South</td><td>1,200</td><td>9</td></tr></tbody></table>`;
    const plans = `<table><thead><tr><th>Plan</th><th>Seats</th></tr></thead><tbody><tr><td>Team</td><td>20</td></tr><tr><td>Business</td><td>50</td></tr></tbody></table>`;
    for (const [p, t] of [
      ["North has 12% more orders and a new manager.", orders],
      ["North passes its 100th order this morning.", orders],
      ["North closes at 17:30, orders after that wait.", orders],
      ["In 2026 orders in the North come mostly by phone.", orders],
      ["North takes 100-130 orders when the weather holds.", orders],
      ["North has one hundred twenty orders this week.", orders],
      ["North has 9 new orders waiting for you.", orders],
      ["North has 14 orders waiting to ship.", orders],
      ["Your Team plan has 12 seats used.", plans],
      ["North refunded 2 orders and called both customers.", orders],
      ["North needs 2 returns and a new label.", orders],
      ["North completed 3 orders.", orders],
      ["Today, North has 14 orders and one driver.", orders],
      ["On mobile alone, North has 31 orders.", orders],
      ["You have 1,320 orders and North needs a driver.", orders],
      ["North has 14 ordinals and nothing else.", orders],
      ["North has 140 orders and a new manager.", `${orders}${orders.replace("120", "140")}`],
      ["North has a 30-day returns window for all.", orders],
      ["South has 1.2k orders and nine of them came back.", orders],
      ["Your Team plan has 4 seats left this month.", plans],
      ["Team costs $12 a seat each month.", plans],
    ])
      expect(clash(`<p>${p}</p>${t}`), p).toBe(0);
    expect(clash(`<p>North has 140 orders and a new manager.</p>${orders}`)).toBe(1);
    expect(clash(`<p>North has 40 open orders right now.</p>${orders.replace("Orders", "Open orders")}`)).toBe(1);
  });
  it("silent: the same count, another time, a part or a bound, no row or two rows named", () => {
    for (const p of [
      "One thing needs you, the pressure washer, with nine people waiting for a single machine.",
      "The pressure washer had 14 people waiting last month.",
      "The pressure washer has over 5 people waiting for it.",
      "The pressure washer costs 340 dollars, and nobody is waiting on that.",
      "Fourteen people are waiting for tools across the library today.",
      "The tile saw and the pressure washer have 10 people waiting between them.",
      "The pressure washer has 7 loans and nine people waiting.",
    ])
      expect(clash(`<p>${p}</p>${table}`), p).toBe(0);
  });
});

describe("arithmetic that does not add up", () => {
  const named = (title: string, head: string, ...rows: string[]) => `<section><h2>${title}</h2><table><thead><tr>${head.split("|").map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.split("|").map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`;
  const table = (head: string, ...rows: string[]) => named("Costs", head, ...rows);
  const sec = (title: string, body: string) => `<section><h2>${title}</h2>${body}</section>`;
  const dl = (...rows: string[]) => sec("Plan", `<dl>${rows.map((x) => x.split("|")).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`);
  const p = (text: string) => `<section><p>${text}</p></section>`;
  const row = (...x: string[]) => `<div style="display:flex">${x.map((y) => `<div>${y}</div>`).join("")}</div>`;
  const bar = '<progress max="10" value="4"></progress>';
  const off = (html: string) => run(html).filter((f) => /-off$/.test(f.check)).map((f) => `${f.check}: ${f.detail}`);
  const says = (cases: string[][], check: string) => {
    for (const [html, end] of cases) expect(off(html), html).toEqual([expect.stringMatching(new RegExp(`^${check}: .*${end.replace(/[.$()|]/g, "\\$&")}$`))]);
  };
  it("total-off: one column of money, alone under its heading, with a total above what its three rows or more come to", () =>
    says([
      [named("Trip budget", "What|Cost", "Train|£86.00", "Hostel|£132.00", "Museum passes|£45.00", "Altogether|£273.00"), "the rows above it come to £263"],
      [named("House, April", "Bill|Amount", "Rent|$1,450", "Water|$61", "Gas|$88", "Total|$1,699"), "the rows above it come to $1,599"],
      [dl("Rent|$1,200", "Power|$140", "Water|$60", "Total|$1,500"), "the rows above it come to $1,400"],
      [`<section><h2>Trip</h2><ul><li>Flights: $420</li><li>Hotel: $610</li><li>Car: $180</li><li>Total: $1,310</li></ul></section>`, "the rows above it come to $1,210"],
      [`<div class="card"><h3>Festival</h3><div><div><span>Passes</span><span>$240</span></div><div><span>Camping</span><span>$85</span></div><div><span>Parking</span><span>$30</span></div></div><div><strong>Total</strong><strong>$375</strong></div></div>`, "the rows above it come to $355"],
    ], "total-off"));
  it("total-off: a column of money or of days beside one of its kind that adds up", () =>
    says([
      [table("Item|An hour|Eight weeks", "Heat|$4.00|$128", "Lights|$1.50|$48", "Building fee|$4.00|$112", "Total|$9.50|$304"), "the rows above it come to $288"],
      [named("Grant", "Line|Year 1|Year 2", "Staff|$42,000|$44,000", "Travel|$3,500|$3,500", "Equipment|$8,200|$1,200", "Total|$53,700|$49,700"), "the rows above it come to $48,700"],
      [named("Visits", "Page|Mon|Tue|Wed", "Home|120|140|133", "Docs|80|92|77", "Blog|40|38|51", "Total|240|280|261"), "the rows above it come to 270"],
      [named("Medals", "Team|Gold|Silver|Total", "Norway|16|8|24", "Germany|12|10|22", "Canada|4|8|12", "Total|32|28|58"), "the rows above it come to 26"],
    ], "total-off"));
  it("total-off: a receipt from its subtotal to its total", () =>
    says([
      [table("Item|Amount", "Desk|$400.00", "Chair|$150.00", "Subtotal|$550.00", "Tax|$44.00", "Total|$604.00"), "the rows above it come to $594"],
      [named("Invoice 88", "Item|Qty|Price|Amount", "Chair|2|$60.00|$120.00", "Lamp|1|$45.00|$45.00", "Subtotal|||$165.00", "Tax (8%)|||$13.20", "Total|||$187.20"), "the rows above it come to $178.20"],
      [sec("Your cart", dl("Subtotal|$84.00", "Discount|-$10.00", "Shipping|$6.00", "Tax|$5.92", "Total|$88.92") + "<button>Pay now</button>"), "the rows above it come to $85.92"],
    ], "total-off"));
  it("left-off: more taken and left than there is", () =>
    says([
      [p("25 seats. 18 are taken, so you can invite 9 more."), "18 of 25 seats leaves 7, not 9"],
      [p("18 of 25 used, 9 left"), "18 of 25 leaves 7, not 9"],
      [p("Eleven of the 18 were back by 1:40 PM, which leaves nine to come before we close."), "11 of 18 leaves 7, not 9"],
      [p("Your plan includes 25 seats; 18 are in use and 9 are free."), "18 of 25 seats leaves 7, not 9"],
      [`<div style="display:flex"><span>18 of 25 seats used</span><span>9 left</span></div>`, "18 of 25 seats leaves 7, not 9"],
      [p("You've used 312 of 400 credits. 98 credits left this month."), "312 of 400 credits leaves 88, not 98"],
      [p("9 seats left (18 of 25 used)"), "18 of 25 seats leaves 7, not 9"],
      [p("18/25 seats used · 9 left"), "18 of 25 seats leaves 7, not 9"],
      [p("Six of the ten lockers are taken. Five are free."), "6 of 10 lockers leaves 4, not 5"],
      [p("You have used 40 of your 50 hours, with 15 hours remaining."), "40 of 50 hours leaves 10, not 15"],
      [`<div><div>Storage</div><div>7.4 GB of 15 GB used</div><progress max="15" value="7.4"></progress><div>9.6 GB left</div></div>`, "7.4 of 15 gb leaves 7.6, not 9.6"],
      [p("Twelve of twenty chairs are booked, leaving ten."), "12 of 20 chairs leaves 8, not 10"],
      [p("You've spent $180 of your $250 budget. $90 to go."), "$180 of $250 budget leaves $70, not $90"],
      [dl("Budget|$400", "Spent|$304", "Left|$106"), "$400 less $304 is $96"],
      [`<section><div><strong>25</strong><span>Seats</span></div><div><strong>18</strong><span>In use</span></div><div><strong>9</strong><span>Left</span></div></section>`, "25 less 18 is 7"],
      [table("Plan|Seats|Used|Left", "Team|20|12|8", "Pro|50|31|19", "Max|90|40|60"), "90 less 40 is 50"],
    ], "left-off"));
  it("share-off: a percent in brackets after its counts, and two halves over 100%", () =>
    says([
      [p("72% used, 38% left"), "72% used and 38% left come to 110%"],
      [p("9 of 12 answered (85%)"), "9 of 12 is 75%, not 85%"],
      [p("72 GB of 100 GB used (82%)"), "72 of 100 is 72%, not 82%"],
      [p("Goal reached: $4,500 of $6,000 (80%)"), "$4,500 of $6,000 is 75%, not 80%"],
    ], "share-off"));
  it("silent: a list or a table with a line of text beside it, which may say why, or a heading that names a part", () => {
    const wrong = "<dl><div><dt>Hall</dt><dd>$300</dd></div><div><dt>Band</dt><dd>$450</dd></div><div><dt>Food</dt><dd>$512</dd></div><div><dt>Total</dt><dd>$1,352</dd></div></dl>";
    expect(off(sec("Party", wrong))).toHaveLength(1);
    for (const html of [
      sec("Party", `${wrong}<p>The hall takes a cut of the bar.</p>`),
      sec("Party", `<p>Paid from the club's fund.</p>${wrong}`),
      sec("Party", `${wrong}<button>Show all</button>`),
      `${sec("Party", wrong)}<p>Two bills are still out.</p>`,
      sec("Biggest bills", wrong),
      sec("3 of 7 bills", wrong),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent: tables whose totals have a reason: discounts, tax, averages, rounding, a part of a list, rows counted twice, two units", () => {
    for (const html of [
      table("Item|Amount", "Desk|$400.00", "Chair|$150.00", "Subtotal|$550.00", "Discount (10%)|-$55.00", "Sales tax|$40.84", "Total|$535.84"),
      table("Item|Amount", "Desk|$400", "Chair|$150", "Member discount|$50", "Total|$500"),
      table("Item|Amount", "Desk|400.00", "Refund|(50.00)", "Total|350.00"),
      table("Item|Amount", "Desk|£100.00", "Chair|£20.00", "VAT (included)|£20.00", "Total|£120.00"),
      table("Region|Orders|Average order|Conversion", "North|120|$40.10|2.1%", "South|80|$61.00|3.4%", "Total|200|$48.46|2.5%"),
      table("Browser|Users|Share", "Chrome|1,204|61.2%", "Safari|640|32.5%", "Edge|123|6.3%", "Total|1,850|100%"),
      table("Region|Revenue", "North|$1.2k", "South|$3.4k", "West|$2.3k", "Total|$7.0k"),
      table("Page|Views", "/home|400", "/docs|300", "Total|1,900").replace("</table>", "</table><p>Showing 1-2 of 48</p>"),
      table("Page|Views", "/home|400", "/docs|300", "Total|1,900").replace("</table>", "</table><button>View all</button>"),
      table("Invoice|Status|Amount", "1041|Paid|$640", "1040|Void|$200", "1039|Paid|$100", "Total|&nbsp;|$740"),
      table("Label|Issues", "bug|12", "docs|9", "design|8", "Total|21"),
      table("Month|Balance", "Jan|$100", "Feb|$250", "Mar|$300", "Total|$300"),
      table("Item|Qty|Price", "Desk|2|$400", "Chair|4|$150", "Total||$1,400"),
      table("Item|Qty|Unit price|Amount", "Desk|2|$400|$800", "Chair|4|$150|$600", "Total|6||$1,400"),
      table("Item|Amount", "Revenue|$900", "of which online|$500", "Services|$100", "Total|$1,000"),
      table("Item|Amount", "Hardware|$550", "Desk|$400", "Chair|$150", "Software|$90", "Total|$640"),
      table("Item|Amount", "Rent|$900", "Power|—", "Total|$1,020"),
      table("Item|Amount", "Rent|$900", "Power|TBD", "Total|$1,020"),
      table("Player|Goals|Rating", "Ana|3|7.1", "Bo|2|6.8", "Total|5|7.0"),
      table("Team|Members", "Design|8", "Web|12", "Total|17"),
      table("Item|Quarter", "Rent|33.3%", "Food|33.3%", "Fun|33.3%", "Total|100%").replace("Quarter", "Share"),
      table("Date|Sent|Opened|Rate|Total", "Mon|100|40|40%|140"),
      table("Day|Start|End|Hours", "Mon|9:00|17:00|8", "Tue|9:00|16:30|7.5", "Total|||15.5"),
      table("Artikel|Preis", "Tisch|1.280,50 €", "Stuhl|300,00 €", "Total|1.580,50 €"),
      table("Plan|Seats|Used|Left", "Team|20|12|8", "Pro|50|31|19", "Max|90|40|50"),
      table("Plan|Price|Yearly total", "Team|$20|$192", "Pro|$50|$480", "Max|$90|$864"),
      table("Item|Hours|Rate|Total", "Design|10|$150|$1,500", "Build|20|$100|$2,000", "Rush fee (20% off)|5|$100|$400"),
      table("Item|Cost", "Total Wireless plan|$30", "Phone|$20"),
      table("Item|Amount", "A|$10.33", "B|$10.33", "C|$10.33", "Total|$31.00"),
      table("Item|Amount", "Rent|$900", "Food|$300", "Total|$1,200", "Paid|$500", "Balance due|$700"),
      table("Item|Budget|Actual|Difference", "Rent|$900|$950|-$50", "Food|$300|$250|$50", "Total|$1,200|$1,200|$0"),
      table("Status|Tickets", "Open|12", "Closed|36", "Overdue|5", "Total|48"),
      table("Expense|Q1|Q2|Total", "Rent|$900|$900|$1,800", "Food|$300|$350|$650", "Total|$1,200|$1,250|$2,450"),
      table("Item|Orders", "Rent|9", "Food|3", "Total|13").replace("</table>", "</table><p>Totals may not add up due to rounding.</p>"),
      table("Item|Amount", "Rent|$900", "Food|$300", "Total budget|$1,500"),
      table("Currency|Amount", "US|$900", "EU|€300", "Total|$1,230"),
      table("Sizes|Data", "Photos|3.2 GB", "Mail|400 MB", "Total|3.6 GB"),
      table("Line|FY", "Total revenue|$900", "Total costs|$600", "Total profit|$300"),
      table("Pay|Amount", "Gross pay|$3,000", "Tax|$400", "Pension|$100", "Total|$2,500"),
      table("Service|Response", "API|120 ms", "Web|300 ms", "Total|190 ms"),
      table("Service|Latest run", "API|12 min", "Web|30 min", "Total|21 min"),
      `<section><h2>Orders (48)</h2><table><tr><th>Order</th><th>Amount</th></tr><tr><td>A</td><td>$10</td></tr><tr><td>B</td><td>$20</td></tr><tr><td>Total</td><td>$900</td></tr></table></section>`,
      table("Item|Price|Total", "Lamp|$20|$40", "Rug|$75|$75", "Total||$115"),
      table("Name|Visits", "Ana|3", "Bo|&nbsp;", "Total|5"),
      `<table><tr><th>Item</th><th>Amount</th></tr><tr><th colspan="2">Fixed</th></tr><tr><td>Rent</td><td>$900</td></tr><tr><th colspan="2">Other</th></tr><tr><td>Food</td><td>$300</td></tr><tr><td>Total</td><td>$1,200</td></tr></table>`,
      `<table><tr><th>Area</th><th>Item</th><th>Amount</th></tr><tr><td rowspan="2">Home</td><td>Rent</td><td>$900</td></tr><tr><td>Power</td><td>$100</td></tr><tr><td>Out</td><td>Food</td><td>$300</td></tr><tr><td colspan="2">Total</td><td>$1,300</td></tr></table>`,
      table("Rep|Closed|Target", "Ana|12|10", "Bo|8|10", "Total|20|25"),
      table("Item|EUR", "Tisch|1.280", "Stuhl|300", "Total|1.580"),
      table("Lakh|Amount", "A|₹1,00,000", "B|₹50,000", "Total|₹1,50,000"),
      named("Invoice 1042", "Description|Qty|Unit price|Discount|Amount", "Team seats|12|$20.00|10%|$216.00", "Support|1|$99.00|—|$99.00", "Subtotal||||$315.00", "Tax (8.25%)||||$25.99", "Total||||$340.99", "Amount paid||||$100.00", "Balance due||||$240.99"),
      named("Usage this month", "Service|Included|Used|Overage", "Builds|6,000 min|7,200 min|$24.00", "Storage|100 GB|40 GB|$0.00", "Bandwidth|1 TB|1.2 TB|$20.00", "Total|||$44.00"),
      named("Payout", "Type|Amount", "Charges|$4,200.00", "Refunds|$150.00", "Stripe fees|$122.10", "Adjustments|$0.00", "Total payout|$3,927.90"),
      named("Payout", "Type|Count|Amount", "Charges|42|$4,200.00", "Refunds|3|-$150.00", "Fees||-$122.10", "Total|45|$3,927.90"),
      named("Aging", "Customer|Current|1-30|31-60|Total", "Acme|$100|$50|$0|$150", "Globex|$0|$200|$75|$275", "Total|$100|$250|$75|$425"),
      named("Rates", "Room|Nights|Rate|Total", "Queen|3|$120|$360", "King|2|$150|$300", "Suite|2|$200|$380", "Total|7||$1,040"),
      named("Plans", "Feature|Free|Pro|Total", "Seats|3|20|50", "Projects|1|10|100", "Guests|0|5|25"),
      named("Inventory", "Item|On hand|Reserved|Available", "Saw|12|3|9", "Drill|8|0|8", "Ladder|5|1|3"),
      named("Traffic by channel", "Channel|Sessions|Bounce rate|Avg. duration", "Direct|1,204|41%|2:14", "Search|3,310|38%|1:58", "Total|4,514|39%|2:03"),
      named("Survey", "Answer|People|Share", "Bus|40|50%", "Bike|32|40%", "Walk|24|30%", "Total answers|80|"),
      named("Balance sheet", "Line|2025", "Cash|$400", "Inventory|$250", "Total assets|$650", "Loans|$200", "Total liabilities|$200", "Equity|$450", "Total liabilities and equity|$650"),
      named("P&amp;L", "Line|Q1", "Revenue|$900", "Cost of goods|$300", "Gross profit|$600", "Rent|$100", "Wages|$250", "Total expenses|$350", "Net income|$250"),
      named("Nutrition", "Item|Calories|Fat", "Oats|150|3 g", "Milk|122|4.8 g", "Total|272|7.8 g"),
      named("Timesheet", "Day|In|Out|Break|Hours", "Mon|9:00|17:30|0:30|8:00", "Tue|8:45|17:00|0:45|7:30", "Total|||1:15|15:30"),
      named("Changes", "File|Added|Removed|Total", "a.js|12|3|15", "b.js|40|8|48", "c.js|7|7|14"),
      named("Standings", "Team|Played|Won|Drawn|Lost|Points", "Elm|10|7|2|1|23", "Oak|10|5|1|4|16"),
      named("Budget", "Category|Budget|Spent|Left", "Food|$400|$310|$90", "Fuel|$200|$225|-$25", "Fun|$100|$40|$60", "Total|$700|$575|$125"),
      named("Donations", "Fund|Raised|Goal", "Roof|$12.4k|$20k", "Food|$3.1k|$5k", "Total|$15.5k|$25k"),
      named("Votes", "Candidate|Votes|%", "Ana|1,204|48.2", "Bo|1,101|44.1", "Other|192|7.7", "Total|2,497|100"),
      named("Loans by tool", "Tool|Loans|Copies|Waiting", "Saw|12|3|1", "Washer|7|1|9", "Total|19|4|10"),
      named("Costs, in thousands", "Item|2025|2026", "Rent|12.4|13.1", "Pay|80.2|84.7", "Total|92.7|97.8"),
      named("Trips", "Leg|Miles|Time", "Home to Reno|218|3h 40m", "Reno to Elko|290|4h 5m", "Total|508|7h 45m"),
      named("Issues", "Team|Open|Closed|All", "Web|4|12|16", "iOS|3|9|12", "Total|7|21|28"),
      named("Recent payments", "Client|Amount", "A|$100", "B|$300", "Total|$4,120"),
      named("Ledger", "Account|Debit|Credit", "Cash|$500|", "Sales||$450", "Tax||$50", "Total|$500|$500"),
      named("Payslip", "Item|This period|Year to date", "Basic pay|£2,400.00|£28,800.00", "Overtime|£120.00|£900.00", "Income tax|£310.00|£3,700.00", "Total|£2,210.00|£26,000.00"),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent: data lists, order summaries and figures that are right, or are not a sum", () => {
    for (const html of [
      `<section><h2>Top pages</h2>${table("Page|Views", "/home|400", "/docs|300", "Total|1,900")}</section>`.replace("<h2>Costs</h2>", ""),
      dl("Price|$10", "Seats|12", "Total|$120"),
      dl("Monthly price|$20", "Yearly price|$192", "Total due today|$192"),
      dl("Members|15", "Open invites|3", "Seats in use|18 of 25", "Seats left|7"),
      dl("Loans|364", "New members|17", "Late returns|29", "Days open|11"),
      dl("Subtotal|$80.00", "Shipping|Free", "Tax|$6.40", "Total|$86.40"),
      dl("Was|$80", "Now|$60", "Total|$60"),
      dl("Fare|$210.00", "Taxes and fees|$48.20", "Seat|Included", "Total for 1 adult|$258.20"),
      dl("Seats|25", "Reserved|3", "Used|15", "Left|7"),
      dl("Storage used|7.2 GB of 10 GB", "Storage left|2.8 GB"),
      dl("Tasks done|11 of 18", "Days left|3"),
      dl("Order total|$120", "Paid|$50", "Balance|$70"),
      dl("Lamp x2|$20", "Rug|$75", "Total|$115"),
      dl("2 nights|$300", "Cleaning fee|$40", "Service fee|$42", "Total (USD)|$382"),
      dl("Invoice|1042", "Date|Mar 1", "Hosting|$20", "Email|$5", "Total|$25"),
      `<div style="display:flex"><span>Uptime</span><span>99.9%</span><span>29 of 30 days</span></div>`,
      `<div role="tablist"><button role="tab">All 60</button><button role="tab">Open 40</button><button role="tab">Closed 12</button><button role="tab">Draft 8</button></div>`,
      `<section><div><div style="font-size:48px">7</div><div>Open tickets</div></div><p>Eleven of the 18 were closed this week, most of them by Ana.</p></section>`,
      `<section><div><div style="font-size:48px">21</div><div>Due today</div><div>+3 since this morning</div></div><p>Eleven of the 18 were back by lunch, and three came in since.</p></section>`,
      `<section><p>We asked 18 people.</p><div><div style="font-size:48px">21</div><div>Answers</div></div><p>Eleven of the 18 were happy with the new hours at the desk.</p></section>`,
      `<section><div><div style="font-size:48px">18</div><div>Due today</div></div><p>Eleven of the 18 were back by lunch, which leaves seven to come.</p></section>`,
      `<section><div><div style="font-size:48px">21</div><div>Due today</div></div><p>Eleven of the 18 new ones were back by lunch, says the desk.</p></section>`,
      `<section><h2>Device breakdown</h2><ul><li><span>Phone</span><span>48%</span></li><li><span>Laptop</span><span>40%</span></li><li><span>Tablet</span><span>13%</span></li></ul></section>`,
      `<section><h2>Traffic breakdown</h2><ul><li><span>Direct</span><span>42%</span></li><li><span>Search</span><span>35%</span></li><li><span>Social</span><span>12%</span></li></ul></section>`,
      dl("Today|$120", "This week|$900", "This month|$3,400", "Total|$41,000"),
      dl("Open|4", "In review|3", "Total|12"),
      dl("Checking|$900", "Savings|$2,000", "Total balance|$2,900"),
      dl("Assets|$900", "Debts|$200", "Total|$700").replace("Debts", "Less debts"),
      `<ul><li>Ana: 3 of 5 done</li><li>Bo: 4 to go</li></ul>`,
      `<div style="display:flex"><div><div>Seats</div><div>18 of 25 used</div></div><div><div>Invites</div><div>9 left</div></div></div>`,
      `<div><span>4 of 10</span> <span>40%</span>${bar}</div>`,
      sec("Your order", `<ul><li><div><p>Wool socks</p><p>Size M, qty 2</p></div><p>$24.00</p></li><li><div><p>Hat</p><p>One size</p></div><p>$18.00</p></li></ul><dl><div><dt>Subtotal</dt><dd>$42.00</dd></div><div><dt>Shipping estimate</dt><dd>$5.00</dd></div><div><dt>Tax estimate</dt><dd>$3.76</dd></div><div><dt>Order total</dt><dd>$50.76</dd></div></dl>`),
      sec("Checkout", dl("Team plan|$240.00", "Prorated credit|$32.10", "Total due today|$207.90", "Next invoice|$240.00")),
      sec("Trip", dl("Flight|$420.00", "Hotel, 3 nights|$510.00", "You save|$60.00", "Trip total|$870.00")),
      sec("Health", dl("Sleep|7h 20m", "Deep|1h 10m", "REM|1h 45m", "Total|7h 20m")),
      sec("Repo", dl("Stars|1,204", "Forks|88", "Contributors|14", "Total downloads|48,210")),
      sec("Wallet", dl("Checking|$900.12", "Savings|$2,010.00", "Credit card|-$310.00", "Total|$2,600.12")),
      `<div class="stats">${row("<strong>48</strong><span>Total</span>", "<strong>12</strong><span>Active</span>", "<strong>4</strong><span>Late</span>")}</div>`,
      `<div class="stats">${row("<strong>12</strong><span>Active</span>", "<strong>4</strong><span>Late</span>", "<strong>48</strong><span>Total</span>")}</div>`,
      sec("Storage", dl("Photos|3.2 GB", "Mail|1.1 GB", "Files|2.4 GB", "Total used|6.7 GB", "Free|8.3 GB")),
      sec("Fuel", dl("Gas price|$4.20", "Gallons|10", "Total|$42.00")),
      sec("Loan", dl("Loan amount|$20,000", "Interest rate|6.5%", "Monthly payment|$391", "Total interest|$3,479", "Total cost|$23,479")),
      sec("Score", dl("Reading|28", "Math|31", "Writing|27", "Total|86")),
      sec("Tickets", dl("Adults (2)|$40", "Children (3)|$30", "Booking fee|$3.50", "Total|$73.50")),
      sec("Gift", dl("Subtotal|$80.00", "Gift card applied|$80.00", "Total|$0.00")),
      sec("Cart", dl("Items (3)|$96.00", "Bundle savings|$12.00", "Delivery|Free", "Tax|Calculated at next step", "Total|$84.00")),
      sec("Plan", `<ul><li>Hosting: $20</li><li>Backups: $5</li></ul><p>Total: $25 a month, or $240 a year if you pay up front.</p>`),
      sec("Uptime", `<ul><li><span>API</span><span>99.9%</span></li><li><span>Web</span><span>100%</span></li><li><span>Mail</span><span>98.2%</span></li></ul>`),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent: sentences that are right, or count something else", () => {
    for (const html of [
      p("25 seats. 18 are taken, so you can invite 7 more."),
      p("18 of 25 used, 7 left"),
      p("11 of 18 done, 3 days to go"),
      p("7.3 GB of 10 GB used, 2.8 GB free"),
      p("18 of 25 seats used, 3 held, 4 left"),
      p("Step 3 of 5, 4 minutes left"),
      p("Question 3 of 12, 25% to pass"),
      p("Day 3 of 5, 3 left"),
      p("12 of 40 stores, 25% more than last year"),
      p("12 of 40, up 25% on March"),
      p("1 of 3 done (33%)"),
      p("2 of 3 done, 66%"),
      p("12 of 40 done, 70% left"),
      p("Three of the five reviewers approved, and two are left to answer."),
      p("18 of 25 used last month, 9 left this month"),
      p("9 of 10 tests passed. Coverage 82%."),
      p("18 of 25 seats used, and 40 people on the waitlist have 9 left"),
      p("On 3/25 used 9 left"),
      p("Paid 40, unpaid 12, all invoices 52"),
      p("Read 40, starred 12, all 60"),
      p("You have 25 seats. If 18 are taken, you can invite 9 more."),
      p("About 18 of 25 used, 9 left"),
      p("3 of 12 invites accepted, 4 left the team"),
      p("20% off for 12 of 40 seats"),
      p("Room for 30. 12 tables are booked, 5 left."),
      p("24 of 25 used, one left"),
      p("Version 2 of 4, 50% rollout"),
      p("Rated 4.5 of 5 (90%)"),
      p("Battery 72%, 3 hours left"),
      p("Page 3 of 10, 7 left"),
      p("Sold 12 of 40 tickets. Two left the queue."),
      p("5 of 8 volunteers signed up. 3 to go."),
      p("18 of 25 used, 9 left on the waitlist"),
      p("3 of 12 homes sold, 4 available"),
      p("3 of 5 done, 1 left today"),
      p("3 of 5 done, 1 left to review"),
      p("18 of 25 rooms occupied, 4 available"),
      p("9 of 12 PRs reviewed, 2 open"),
      p("5 of 8 lessons done. Next lesson: 12 minutes left."),
      p("Built in 2024. 18 of 25 used, 7 left."),
      p("Two of the three rooms are booked and one is free."),
      p("You used 12 of 10 GB. 2 GB over."),
      p("10 of 12 passed, two failed, none left"),
      p("Save 25% when 12 of 40 seats are booked"),
      p("12 of 40 seats booked, 25% deposit paid"),
      p("3 of 4 courses, 82% average"),
      p("Answered 9 of 12, score 82%"),
      p("4 of 6 guests have replied: 3 yes, 1 no. 2 to come."),
      p("7.25 of 10 hours used, 2.75 hours left"),
      p("12 of 36 months paid, 24 left"),
      p("Chapter 12 of 40, 25%"),
      p("The 7:45 bus has 12 of 40 seats left; 28 are taken."),
      p("Sprint 3 of 5 done, 2 to go"),
      p("Your trial has 14 days. You have used 5, so 9 are left."),
      p("We sold 180 of 200 tickets, and 12 of the 20 left are standing room."),
      p("Eight of the ten seats are taken. Two people left the list."),
      p("You are using 4 of 5 projects. Upgrade to add 20 more."),
      p("18 of 25 seats used. Invite 3 more this week for a free month."),
      p("40 of 60 answers are in (67%), up from 32 of 60 (53%) on Monday."),
      p("Batch 3 of 8 finished, 4 minutes left"),
      p("Used 3 of 5 vacation weeks, 14 days left"),
      p("2 of 3 backups finished, 1 failed, 0 left"),
      p("Uploaded 12 of 40 photos, 2 minutes left"),
      p("12 of 40 (30%) said yes, and 10 of 40 (25%) said no."),
      p("You have 5 of 8 credits left, 3 used."),
      p("The room holds 40. 31 are booked and 5 are on hold, so 4 seats are left."),
      p("Win 3 of 5, 60% of the time"),
      p("5 of 12 modules done, 42%"),
      p("Series A: 4 of 6 played, 2 to go"),
      p("1 of 6 (17%)"),
      p("Fee is 3% of $40, $1.20"),
      p("Open 40, closed 12, all time 900"),
      p("Order 12 of 40, 30% off"),
      p("On 24 of 30 days, 80% of rooms were full."),
      p("Each pack of 12 has 4 left after 6 are used."),
      p("Half of the 40 seats are taken, 18 left for members."),
      p("Paid 40, unpaid 12, refunded 3, all 55"),
      p("Sold 30 of 50 early tickets. 100 tickets left at the door."),
      p("8.4 of 10 (84%)"),
      p("Mile 12 of 26, 14 to go"),
      p("Three of 12 hours booked, nine free"),
      p("Pick 3 of 5. 2 left."),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent: what a cold reader wrote as ordinary pages: deposits, bundles, nights, breaks, overlap, held seats, bytes", () => {
    const facts = (title: string, ...rows: string[]) => sec(title, `<dl>${rows.map((x) => x.split("|")).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`);
    const bullets = (title: string, ...rows: string[]) => sec(title, `<ul>${rows.map((x) => `<li style="display:flex">${x.split("|").map((y) => `<span>${y}</span>`).join("")}</li>`).join("")}</ul>`);
    const noted = (html: string, note: string) => html.replace("</section>", `<p>${note}</p></section>`);
    for (const html of [
      named("Quote","Item|Price before tax","Desk|$60.00","Chair|$40.00","Total incl. tax|$108.25"),
      facts("Order","Desk|£100.00","Lamp|£50.00","Total (incl. VAT)|£180.00"),
      facts("Your order","Desk|$600","Chair|$400","Total after member discount|$900"),
      facts("Camera kit","Camera|$500","Lens|$300","Bag|$50","Total|$749","You save|$101"),
      named("Camera kit","Item|Price","Camera|$500","Lens|$300","Bag|$50","Total|$749","You save|$101"),
      noted(facts("Booking","Venue|$2,000","Catering|$1,500","Total due today|$700"),"You pay a 20% deposit now and the rest on arrival."),
      named("Travel","Item|Amount","Flight|$420.00","Hotel|$310.00","Total|$730.00","Total in CAD|$1,000.10"),
      facts("Your stay","Room, 2 nights|$300.00","Taxes|$40.00","Resort fee, due at the hotel|$45.00","Total due now|$340.00"),
      named("Your stay","Item|Price","Nightly rate|$120","Cleaning fee|$40","Total for three nights|$400"),
      named("Your stay","Per night|Price","Room|$120","Breakfast|$15","Total for 2 nights|$270"),
      facts("Weekly costs","Rent|$250","Food|$90","Total for the year|$17,680"),
      named("Weekly costs","Item|Cost","Rent|$250","Food|$90","Total for 4 weeks|$1,360"),
      facts("Finance offer","Down payment|$4,000","Monthly payment|$391","Total cost|$27,460"),
      named("Lease or buy","Term|Lease|Buy","Down payment|$2,000|$5,000","Monthly payment|$300|$420","Months|36|60","Total cost|$12,800|$30,200"),
      named("Compare plans","Cost|Basic|Plus","Monthly fee|$10|$20","Setup fee|$50|$0","Total for the first year|$170|$240"),
      named("Quote","Service|Monthly price|Months","Hosting|$20|12","Support|$50|6","Total|$540|"),
      named("Quote","Item|Price|Boxes","Tiles|$30|4","Grout|$12|2","Total|$144|"),
      noted(facts("Dinner","Food|$90.00","Wine|$30.00","Total for you|$40.00"),"Split three ways."),
      noted(facts("Courier","Distance|$6.20","Weight|$1.10","Total|$9.00"),"The smallest charge is $9.00."),
      named("Budget","Category|Budget|Spent|Left","Food|$400|$310|$90","Fuel|$200|$225|$0","Fun|$100|$40|$60"),
      named("Quotas","Service|Included|Used|Remaining","Builds|6,000|7,200|0","Storage|100|40|60","Seats|25|18|7"),
      facts("Data plan","Included|10 GB","Used|12 GB","Remaining|0 GB"),
      named("Tuesday","Block|Time","Morning shift|4:00","Lunch|0:30","Afternoon shift|3:30","Total|7:30"),
      named("Pay stub","Item|Amount","Gross pay|$3,000.00","Federal tax|$410.00","401(k)|$150.00","Total|$2,440.00"),
      facts("Last night","Deep|1h 10m","Core|4h 25m","REM|1h 45m","Awake|0h 22m","Total|7h 20m"),
      named("Itinerary","Leg|Time","SFO to DEN|2h 30m","DEN to JFK|3h 45m","Total time|8h 05m"),
      noted(named("Staffing","Project|Engineers","Atlas|6","Beacon|4","Total|8"),"Two engineers work on both."),
      named("Shop this week","Metric|Value","Orders|48","New customers|31","Total sales|$4,212.00"),
      named("Sales","Metric|Jan|Feb|Total","Orders|10|12|22","Revenue|$100|$144|$244","Average order|$10|$12|$11.09"),
      named("Sales","Metric|Q1|Q2|Total","Visits|1,000|1,400|2,400","Orders|40|70|110","Refunds|2|3|5","Active customers|300|340|410"),
      facts("Course","Lessons|12","Quizzes|4","Total time|6 h"),
      facts("Program","Sessions|12","Participants|40","Total hours|96"),
      facts("Workout","Exercises|6","Sets|18","Total time|45 min"),
      facts("Project Elm","Tasks|24","Milestones|4","Total hours|120"),
      noted(named("Table","Team|Home points|Away points|Total","Elm|24|17|41","Oak|20|18|38","Ash*|19|12|21"),"* Ash had ten points taken away."),
      named("Quiz night","Team|Round 1|Round 2|Penalty|Total","Owls|40|42|0|82","Foxes|38|41|0|79","Bears|44|43|5|82"),
      noted(named("Series","Race|Points","Race 1|10","Race 2|8","Race 3|7","Race 4|3","Total|25"),"The worst race does not count."),
      named("Fat and sugars","Nutrient|Amount","Total fat|8 g","Saturated fat|1 g","Trans fat|0 g","Total sugars|12 g"),
      named("Inventory","Item|On hand|Reserved|Incoming|Available","Saw|12|3|0|9","Drill|8|2|0|6","Ladder|5|1|10|4"),
      facts("Cordless drill","On hand|40","Reserved|6","Damaged|2","In repair|3","Available|29"),
      facts("Ceramic mug","Price|$40","Sold|12","Left|8"),
      facts("Pottery class","Waitlist|5","Booked|20","Available|4"),
      facts("Print","Views|412","Sold|12","Left|3"),
      named("Stock","Item|In stock|Price","Saw|4|$30","Drill|2|$90","Total||$300"),
      noted(facts("Main disk","Capacity|100 GB","Used|80 GB","Available|15 GB"),"5 GB is kept back for the system."),
      sec("Storage","<p>212 GB of 256 GB used, 32 GB left</p><p>Trash holds 12 GB until Friday.</p>"),
      noted(facts("Card","Limit|$5,000","Spent|$1,200","Available|$3,500"),"$300 is pending."),
      sec("Seats","<p>18 of 25 seats used, 4 available</p><p>3 invites are waiting for an answer and hold a seat.</p>"),
      sec("Seats","<p>18 of 25 seats used, 6 left</p><p>One invite is pending and holds a seat.</p>"),
      p("18 of 25 seats used. Add 10 more seats."),
      sec("Members",`<p>18 of 25 seats used</p><button>Add 10 more seats</button>`),
      p("18 of 25 seats used. Invite 10 more to get a volume price."),
      p("5 of 8 tasks done, 2 left and one skipped."),
      sec("Upload",`<p>3 of 10 files uploaded (62%)</p><progress max="100" value="62"></progress>`),
      sec("Upload",`<div style="display:flex"><span>3 of 10 files</span><span>62%</span></div><progress max="100" value="62"></progress>`),
      sec("Course",`<p>3 of 8 modules done, 52% complete</p>`),
      `<div role="toolbar" style="display:flex"><span>1 / 3</span><span>100%</span></div>`,
      sec("Chance of rain",`<ul><li style="display:flex"><span>3/12</span><span>40%</span></li><li style="display:flex"><span>3/13</span><span>10%</span></li></ul>`),
      noted(named("How did you hear of us?","Answer|Responses","Friend|82","Search|64","Poster|31","Total|120"),"Tick all that apply."),
      noted(named("How did you hear of us?","Answer|Count","Friend|82","Search|64","Poster|31","Total answers|120"),"You could give several answers."),
      noted(bullets("Breakdown of answers","Bus|50%","Bike|40%","Walk|30%"),"Tick all that apply."),
      noted(named("Motion 4","Vote|Count","For|7","Against|3","Abstained|1","Total votes|10"),"Those who abstain do not vote."),
      named("Project Elm","Name|Role|Allocation","Ana|Design|50%","Bo|Build|40%","Cy|Test|30%"),
      bullets("Usage breakdown","CPU|45%","Memory|62%","Disk|12%"),
      named("VAT by country","Country|%","Germany|19","France|20","Spain|21","Italy|22","Sweden|25").replace(/<td>(19|20|21|22|25)</g,"<td>$1%<"),
      sec("Spending",`<table><tr><th>Category</th><th>Amount</th></tr><tr><td><b>Housing</b></td><td>$1,200</td></tr><tr><td><span style="padding-left:16px">Rent</span></td><td>$1,000</td></tr><tr><td><span style="padding-left:16px">Power</span></td><td>$200</td></tr><tr><td><b>Food</b></td><td>$300</td></tr><tr><td><span style="padding-left:16px">Groceries</span></td><td>$300</td></tr><tr><td>Total</td><td>$1,500</td></tr></table>`),
      sec("Spending",`<table><tr><th>Category</th><th>Amount</th></tr><tr><td><b>Housing</b></td><td>$1,200</td></tr><tr><td><span style="padding-left:16px">Rent</span></td><td>$1,000</td></tr><tr><td><b>Food</b></td><td>$300</td></tr><tr><td>Total</td><td>$1,500</td></tr></table>`),
      sec("Hiring",`<div><div style="font-size:48px">4</div><div>Open roles</div></div><p>Two of the seven were filled last week and one was withdrawn.</p>`),
      sec("Desk",`<div><div style="font-size:48px">30</div><div>Tools lent today</div></div><p>Nine of the 12 were back from last week by noon, says Ana.</p>`),
      sec("Mail",`<nav><a href="/a">All 60</a> <a href="/b">Read 40</a> <a href="/c">Unread 12</a></nav><p>8 are archived.</p>`),
      `<section dir="rtl" lang="ar"><h2>الفاتورة</h2><dl><div><dt>المجموع الفرعي</dt><dd>100</dd></div><div><dt>خصم</dt><dd>10</dd></div><div><dt>Total</dt><dd>90</dd></div></dl></section>`,
      named("Marathon","Split|Time","10 km|0:52","20 km|1:45","30 km|2:40","Total|3:49"),
      named("Team plan","Line|Value","Price|$12","Seats|10","Total|$120"),
      facts("Tickets","Adult (2)|$20","Child (3)|$10","Total|$70"),
      facts("Family membership","First adult|$49","Second adult|$39","Teen|$25","Total|$99"),
      sec("Apartment 4B", "<p>Each of you pays a third of the total.</p>" + `<dl><div><dt>Rent</dt><dd>$2,400</dd></div><div><dt>Internet</dt><dd>$60</dd></div><div><dt>Water</dt><dd>$45</dd></div><div><dt>Total</dt><dd>$835</dd></div></dl>`),
      named("Fall semester","Item|Amount","Tuition|$6,200","Housing|$3,100","Lab fee|$150","Total|$9,300"),
      named("Explanation of benefits","Service|Billed|Plan paid|You owe","Office visit|$220|$160|$30","Lab work|$140|$112|$0","X-ray|$310|$240|$45","Total|$670|$512|$75"),
      named("Short film","Department|Planned|Actual","Camera|$2,000|$2,150","Sound|$800|$760","Food|$600|$710","Total|$4,000|$3,620"),
      named("Volunteers","Site|Sat|Sun|Total","Pantry|12|9|17","Garden|8|8|11","Kitchen|6|4|8","Total|26|21|36"),
      p("212 of 240 spaces taken, 24 free. Four are blocked off for paving."),
      sec("My holds","<p>4 of 10 holds used</p><p>You can place 6 more.</p>"),
      p("Level 4 of 12 done, 20 lives left."),
      p("Row 40 of 96 done. 56 left."),
      noted(facts("Order","Subtotal|$60.00","Shipping|$5.00","Total|$55.00"),"1,000 points used for $10 off."),
      noted(facts("Order","Subtotal|$60.00","Shipping|$5.00","Tax|$4.95","Total|$65.00"),"Tax is charged when the order ships."),
      named("Costs by site, in whole dollars","Site|2024|2025","Elm|$1,204|$1,310","Oak|$980|$1,022","Ash|$455|$501","Total|$2,640|$2,832"),
      bullets("Dinner tab","Ana|$32.50","Bo|$28.00","Cy|$41.25","Tip|$18.00","Total|$119.75"),
      facts("Checkout","Subtotal|$90.00","Service fee|$6.75","Total|$103.50"),
      named("Bathroom","Work|Cost","Tiling|$1,840","Plumbing|$1,210","Paint|$385","Total|$3,800") .replace("</table>","</table><p>The total leaves room for surprises.</p>"),
      named("Tour dates","City|Capacity|Sold|Available","Reno|400|388|2","Boise|650|650|0","Provo|500|431|49"),
      named("Visitors","Page|Mon|Tue|Wed","Home|120|140|133","Docs|80|92|77","Blog|40|38|51","All visitors|170|198|190"),
      facts("Basket","Subtotal|€80.00","Shipping|€6.00","VAT (20%)|€14.33","Total|€86.00"),
      p("148 of 160 seats sold, 9 left. Three are kept for crew."),
      p("40 of 50 credits used, plus 12 from March, so 22 left."),
      sec("Quiz",`<div style="display:flex"><span>6 of 10 answered</span><span>12 min left</span></div>`),
      facts("Quote","Words|2,400","Rate|$0.12","Total|$288.00"),
      sec("Episodes",`<ul><li>Episode 4: 32:10</li><li>Episode 5: 41:02</li></ul><p>Total: 1:13:12</p>`),
      sec("Catering, 20 people", `<dl><div><dt>Lunch</dt><dd>$14</dd></div><div><dt>Drinks</dt><dd>$4</dd></div><div><dt>Cake</dt><dd>$5</dd></div><div><dt>Total</dt><dd>$460</dd></div></dl>`),
      facts("Order summary","Subtotal|£48.00","Delivery|£3.50","VAT|£8.58","Total|£51.50"),
      sec("Order summary",`<dl><div><dt>Subtotal</dt><dd>$20.00</dd></div><div><dt>Shipping</dt><dd>$4.00</dd></div><div><dt>Tip</dt><dd>$3.00</dd></div><div><dt>Total</dt><dd>$24.00</dd></div></dl><p>Your tip goes to the driver after delivery.</p>`),
      facts("Till","Subtotal|$12.47","Tax|$1.62","Total|$14.10"),
      named("Sales, $ thousands","Region|Q1|Q2","North|$1,204.4|$1,410.2","South|$980.3|$1,022.4","West|$612.4|$590.3","Total|$2,797.0|$3,023.0"),
      p("10 of 12 free rides used, 2 left, plus 3 from a friend."),
      p("$24,000 of $20,000 raised (120%)."),
      p("12 of 40 used (70% free)."),
      sec("Vacation days","<p>You brought 3 days from last year.</p><dl><div><dt>Total</dt><dd>25</dd></div><div><dt>Taken</dt><dd>10</dd></div><div><dt>Left</dt><dd>18</dd></div></dl>"),
      facts("Shelter","Beds|60","Taken|52","Available|6"),
      facts("June","Budget|$900","Spent|$1,020","Left|$0"),
      named("Studio week","Room|Mon|Tue|Wed","A|$120|$90|$120","B|$80|$80|$0","C|$60|$45|$60","Total|$260|$215|$200").replace("</table>","</table><small>A day is at least $200.</small>"),
      p("Your plan covers 10 projects. 6 are in use, so you can start 4 more."),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent, and quick, on odd trees and on two thousand rows", () => {
    for (const html of [
      "<table></table>",
      "<table><tr></tr><tr><td>Total</td></tr><tr></tr></table>",
      "<table><tr><td colspan=1000>Total: $4</td></tr><tr><td colspan=0>x</td><td rowspan=0>$4</td></tr><tr><td>Total</td><td>$9</td></tr></table>",
      "<dl><dt>Total</dt></dl><dl><dd>$4</dd><dt>Total</dt><dd>$9</dd><dd>$8</dd></dl>",
      "<span>Total</span> <span>$4</span>",
      p("0 of 0 used, 0 left (0%)"),
      `<h2>Payments</h2><ul>${Array.from({ length: 2000 }, (_, i) => `<li><span>Payment ${i}</span><span>${i} of ${i + 4}</span><span>$${i}.10</span></li>`).join("")}<li><span>Total</span><span>$9</span></li></ul>`,
    ])
      expect(off(html), html.slice(0, 200)).toEqual([]);
  }, 20000);
  it("silent: a doubt that hides a real mistake: a price list with no note of a discount, answers with one left out, facts not side by side", () => {
    for (const html of [
      table("Item|Qty|Price|Amount", "Desk|2|$400|$800", "Chair|4|$150|$600", "Lamp|3|$20|$80"),
      p("62 of 100 GB used (38 GB free, 72% full)"),
      p("38 replies: 25 yes, 9 no."),
    ])
      expect(off(html), html).toEqual([]);
  });
  it("silent: another language, code, a field, a table with a row put away", () => {
    const wrong = table("Item|Amount", "Rent|$900", "Food|$300", "Fuel|$48", "Total|$1,348");
    expect(off(wrong)).toHaveLength(1);
    document.documentElement.lang = "de";
    expect(off(wrong)).toEqual([]);
    document.documentElement.removeAttribute("lang");
    for (const html of [
      wrong.replace("<td>$300</td>", '<td><input value="$300"></td>'),
      wrong.replace("<tr><td>Food", '<tr style="display:none"><td>Extra</td><td>$100</td></tr><tr><td>Food'),
      "<pre>25 seats. 18 are taken, so you can invite 9 more.</pre>",
      "<blockquote>18 of 25 used, 9 left</blockquote>",
    ])
      expect(off(html), html).toEqual([]);
  });
});

describe("long-lines", () => {
  beforeEach(() => vi.stubGlobal("innerWidth", 1280));
  const text = "Deleting this workspace is permanent and cannot be reversed. It removes every project in it and ends access for every member, viewers, editors and admins alike, so save a copy of anything you want to keep first.";
  const p = (width: number, lines: number, tag = "p") => `<${tag} data-box="0 0 ${width} 40" data-lines="${lines}">${text}</${tag}>`;
  it("running text over a hundred characters to the line", () => {
    const [found] = run(p(1180, 2));
    expect(found).toMatchObject({ check: "long-lines", selector: "body > p" });
    expect(found.detail).toMatch(/^about 1\d\d characters on one line/);
  });
  it("silent: capped text, a short line however wide, code, a table cell, a phone", () => {
    expect(run(p(560, 3))).toEqual([]);
    expect(run(`<p data-box="0 0 1200 20">Counts update each time a tool is scanned.</p>`)).toEqual([]);
    expect(run(p(1180, 1, "pre"))).toEqual([]);
    expect(run(`<div data-box="0 0 560 200" data-lines="1">In short: <ul data-box="0 0 1180 200">${"<li>One of many short lines.</li>".repeat(9)}</ul></div>`)).toEqual([]);
    expect(run(`<table><tr><td>a</td><td>${p(1180, 1)}</td></tr></table>`)).toEqual([]);
    expect(run(p(1180, 1).replace(/>([^<]{40})([^<]{80})/, '>$1<a href="/x">$2</a>'))).toEqual([]);
    expect(run(p(1180, 1).replace("data-box", 'style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis" data-box'))).toEqual([]);
    expect(checks(run(p(1180, 1).replace(/>([^<]*)</, '><span data-box="0 0 1180 20">$1</span><')))).toEqual(["long-lines"]);
    vi.stubGlobal("innerWidth", 375);
    expect(checks(run(p(1180, 1), "", true))).not.toContain("long-lines");
  });
});

describe("tile-row", () => {
  const css = ".n { font-size: 24px } .l { font-size: 13px }";
  const tiles = (nums: string[], labels: string[], top = (_: number) => 0) =>
    `<div class="stats" data-box="0 0 900 80">${nums.map((n, i) => `<div data-box="${i * 200} ${top(i)} 180 80"><div class="n">${n}</div><div class="l">${labels[i % labels.length]}</div></div>`).join("")}</div>`;
  const L = ["Back so far", "Holds waiting", "Overdue tools", "Loans last week"];
  it("four numbers of one size with a label each, boxed or not", () => {
    expect(run(tiles(["11", "3", "6", "118"], L), css)).toEqual([expect.objectContaining({ check: "tile-row", selector: "body > div.stats" })]);
    expect(checks(run(tiles(["$1,200", "4.2%", "38", "12 ms", "9"], L), css))).toEqual(["tile-row"]);
  });
  it("silent: three of them, a grid that wraps, days in a row, a list whose number is no larger, cards with more to say", () => {
    for (const html of [
      tiles(["11", "3", "6"], L),
      tiles(["11", "3", "6", "118"], L, (i) => (i < 2 ? 0 : 100)),
      tiles(["14", "15", "16", "17", "18"], ["Mon", "Tue", "Wed", "Thu", "Fri"]),
      tiles(["11", "3", "6", "118"], L).replaceAll('class="n"', 'class="l"'),
      tiles(["$9", "$19", "$49", "$99"], ["Starter <button>Choose</button>"]),
      tiles(["29", "30", "31", "1", "2"], ["Mon", "Tue", "Wed", "Thu", "Fri"]),
      tiles(["02", "14", "33", "10"], ["Days", "Hours", "Minutes", "Seconds"]),
      tiles(["2019", "2021", "2024", "2026"], ["Founded", "First office", "Series A", "Profitable"]),
      tiles(["14", "15", "17", "16"], ["9 AM", "10 AM", "11 AM", "Noon"]),
      tiles(["11", "3", "6", "118"], L).replaceAll('<div data-box="', '<button data-box="').replaceAll("</div></div>", "</div></button>"),
      tiles(["12", "18", "9", "22"], ["Week 1", "Week 2", "Week 3", "Week 4"]),
    ])
      expect(checks(run(html, css)), html).not.toContain("tile-row");
  });
  it("a tile of two paragraphs, a duration or a rounded number among them", () => {
    const pair = (n: string, i: number) => `<div data-box="${i * 240} 0 220 90"><p class="l">${L[i]}</p><p class="n">${n}</p></div>`;
    expect(checks(run(`<div data-box="0 0 1000 90">${["12.4k", "10k+", "42%", "3m 24s"].map(pair).join("")}</div>`, css))).toEqual(["tile-row"]);
  });
});

describe("nested-cards", () => {
  const css = ".c { border: 1px solid rgb(200, 200, 200); padding: 16px }";
  const c = (inner: string, tag = "div") => `<${tag} class="c" data-box="0 0 300 120">${inner}</${tag}>`;
  it("several cards that hold cards, or a card in a card in a card", () => {
    expect(checks(run(`${c(c("One") + c("Two"))}${c(c("Three"))}`, css))).toEqual(["nested-cards"]);
    expect(checks(run(c(c(c("Deep"))), css))).toEqual(["nested-cards"]);
  });
  it("silent: cards side by side, one panel of cards, fields, notes, code and tables inside a card", () => {
    for (const html of [
      c("One") + c("Two") + c("Three"),
      c(c("One") + c("Two") + c("Three")),
      `${c(c("Note", "aside") + c("Code", "pre"))}${c(c("Quote", "blockquote") + `<button class="c" data-box="0 0 200 60">Go</button>`)}`,
      `${c(`<table class="c" data-box="0 0 280 90"><tr><td class="c">1</td></tr></table>`)}${c(`<label class="c" data-box="0 0 280 60"><input aria-label="Name"></label>`)}`,
    ])
      expect(checks(run(html, css)), html).not.toContain("nested-cards");
  });
  it("silent: lanes of a board, bands across the window, tinted grounds, a page's own frame", () => {
    const at = (l: number, w: number, inner: string, cls = "c") => `<div class="${cls}" data-box="${l} 0 ${w} 400">${inner}</div>`;
    const two = c("One") + c("Two");
    const tint = ".t { background: rgb(240, 240, 240); padding: 16px }";
    for (const html of [
      at(0, 300, two) + at(320, 300, two) + at(640, 300, two),
      at(0, window.innerWidth, two) + at(0, window.innerWidth, two),
      at(0, 600, two, "t") + at(0, 600, two, "t"),
      c(c(`<div class="t" data-box="0 0 200 90">Note</div>`), "main"),
      c(`<ul>${c("Ana, admin", "li")}${c("Bo, editor", "li")}</ul>`) + c(`<ul>${c("Cy", "li")}${c("Di", "li")}</ul>`),
      `<dialog open class="c" data-box="0 0 500 300">${c(c("Pro plan"))}</dialog>`,
      c(c(`<span><input type="radio"></span>Free`, "label") + c(`<span><input type="radio"></span>Pro`, "label")) + c(c(`<span><input type="radio"></span>Monthly`, "label")),
    ])
      expect(checks(run(html, css + tint)), html).not.toContain("nested-cards");
  });
});

describe("current-mark", () => {
  const nav = (style: string) => run(`<nav><a href="/a" aria-current="page">Home</a> <a href="/b">People</a> <a href="/c">Rooms</a></nav>`, `a { color: rgb(90, 95, 102); font-weight: 500; text-decoration: none } a[aria-current] { ${style} }`);
  it("the current item looks like the others, or differs by a shade of its text", () => {
    expect(nav("")).toEqual([expect.objectContaining({ check: "current-mark", detail: `"Home" is the current one, and looks like every other` })]);
    expect(nav("color: rgb(29, 29, 31)")[0].detail).toMatch(/only a shade of its text says so \(2\.\d:1/);
    expect(checks(run(`<div role="tablist"><button role="tab" aria-selected="true">Day</button><button role="tab" aria-selected="false">Week</button></div>`))).toEqual(["current-mark"]);
  });
  it("a style that draws nothing by itself is no mark: its place in the stack, a corner with nothing to shape", () => {
    for (const style of ["z-index: 1", "position: relative; z-index: 1", "border-radius: 8px", "position: relative; z-index: 1; border-radius: 8px",
      "isolation: isolate", "transform: translateZ(0)", "opacity: 0.999", "contain: layout", "box-shadow: 0 0 0 0 black",
      "box-shadow: 0 1px 2px transparent", "overflow: hidden", "position: sticky; top: 0px", "outline: 2px solid transparent", "will-change: transform"])
      expect(checks(nav(style)), style).toEqual(["current-mark"]);
  });
  it("the room a transparent border takes is no mark", () => {
    const link = (more: string, height: number) => `<a href="/x" ${more} data-box="0 0 80 ${height}">Rooms</a>`;
    expect(checks(run(`<nav>${link('aria-current="page"', 42)}${link("", 40)}${link("", 40)}</nav>`, "a { color: rgb(90, 95, 102) } a[aria-current] { border: 1px solid transparent }"))).toEqual(["current-mark"]);
  });
  it("silent: a corner on something painted, a place of its own", () => {
    for (const style of ["border-radius: 8px; background: rgb(230, 230, 230)", "border-radius: 8px; border: 1px solid black", "border-radius: 8px; box-shadow: 0 1px 2px black", "position: relative; top: 4px", "transform: translateY(2px)", "opacity: 0.6", "outline: 2px solid black", "padding-left: 12px"])
      expect(nav(style), style).toEqual([]);
  });
  it("silent: a fill, a weight, a line, a strong change of color, a bar that sits under it, a sign beside it, nothing current", () => {
    for (const style of ["background: rgb(230, 230, 230)", "font-weight: 600", "border-bottom: 2px solid", "box-shadow: inset 0 -1px 0 black", "text-decoration: underline", "color: rgb(0, 0, 0); background: none; --x: 1; font-weight: 700"])
      expect(nav(style), style).toEqual([]);
    expect(run(`<nav><a href="/a" aria-current="page" style="color: rgb(0, 0, 0)">Home</a><a href="/b" style="color: rgb(150, 150, 150)">People</a></nav>`)).toEqual([]);
    const tabs = (more: string) => run(`<div role="tablist"><button role="tab" aria-selected="true" data-box="0 0 80 40">Day${more.startsWith("<svg") ? more : ""}</button><button role="tab" aria-selected="false" data-box="80 0 80 40">Week</button>${more.startsWith("<svg") ? "" : more}</div>`);
    expect(tabs(`<span data-box="0 38 80 2"></span>`)).toEqual([]);
    expect(tabs(`<span style="clip-path: inset(0 80px 0 0)" data-box="0 38 160 2"></span>`)).toEqual([]);
    expect(checks(tabs(`<span data-box="0 38 160 2"></span>`))).toEqual(["current-mark"]);
    expect(tabs(`<svg><path d="M0 0"></path></svg>`)).toEqual([]);
    expect(run(`<nav><a href="/a">Home</a><a href="/b">People</a></nav>`)).toEqual([]);
  });
  it("silent: a mark on the box around the link, a rail beside it, an outline, a filled icon", () => {
    const ink = "a, button { color: rgb(90, 95, 102); text-decoration: none } a[aria-current] { color: rgb(60, 62, 66) } ";
    const row = (now: string, name: string, cls: string) => `<div class="${cls}"><a href="/${name}" ${now}>${name}</a><button aria-label="More">...</button></div>`;
    expect(run(`<nav>${row('aria-current="page"', "Home", "on")}${row("", "People", "")}</nav>`, `${ink}.on { background: rgb(230, 230, 230) }`)).toEqual([]);
    expect(checks(run(`<nav>${row('aria-current="page"', "Home", "")}${row("", "People", "")}</nav>`, ink))).toEqual(["current-mark"]);
    const side = `<nav data-box="0 0 200 120"><a href="/a" aria-current="page" data-box="8 0 190 40">Home</a><a href="/b" data-box="8 40 190 40">People</a><span data-box="0 4 3 32"></span></nav>`;
    expect(run(side, ink)).toEqual([]);
    expect(run(`<nav><a href="/a" aria-current="page">Home</a><a href="/b">People</a></nav>`, `${ink}[aria-current] { outline: 2px solid black }`)).toEqual([]);
    expect(run(`<nav><a href="/a" aria-current="page">\u2022 Home</a><a href="/b">People</a></nav>`, ink)).toEqual([]);
    const own = (d: string, name: string, now = "") => `<a href="/${name}" ${now}><svg>${d}</svg>${name}</a>`;
    expect(checks(run(`<nav>${own("<path></path>", "Home", 'aria-current="page"')}${own("<circle></circle><path></path>", "People")}</nav>`, ink))).toEqual(["current-mark"]);
    const tab = (now: boolean, name: string, x: number) => `<button role="tab" aria-selected="${now}" data-box="${x} 0 90 44">${name}</button>`;
    const strip = `<div role="tablist" data-box="0 0 300 48">${tab(true, "Day", 0)}${tab(false, "Week", 100)}</div>`;
    expect(checks(run(`<div>${strip}</div>`, ink))).toEqual(["current-mark"]);
    expect(run(`<div>${strip}<span data-box="0 46 90 2"></span></div>`, ink)).toEqual([]);
    for (const [now, rest] of [["0, 122, 255", "142, 142, 147"], ["234, 88, 12", "37, 99, 235"], ["147, 51, 234", "37, 99, 235"], ["20, 83, 45", "107, 114, 128"]])
      expect(run(`<div>${strip}</div>`, `button { color: rgb(${rest}) } [aria-selected="true"] { color: rgb(${now}) }`), now).toEqual([]);
    expect(checks(run(`<div>${strip}</div>`, `button { color: rgb(37, 99, 235) } [aria-selected="true"] { color: rgb(29, 78, 216) }`))).toEqual(["current-mark"]);
    expect(run(`<nav><ol><li><a href="/a">Tools</a></li><li><a href="/b" aria-current="page">Saw</a></li></ol></nav>`, ink)).toEqual([]);
    expect(run(`<nav><a href="/a" aria-current="page">Home</a><a href="/b">People</a><a href="/c">Rooms</a></nav>`, `a { color: rgb(20, 20, 20); text-decoration: underline; text-decoration-color: rgba(0, 0, 0, 0) } a[aria-current] { text-decoration-color: rgb(17, 17, 17) }`)).toEqual([]);
    for (const [rest, now] of [
      ["text-decoration: underline", "text-decoration-thickness: 3px"],
      ["", "text-transform: uppercase"],
      ["font-family: Arial", "font-family: Georgia"],
    ])
      expect(run(`<nav><a href="/a" aria-current="page">Home</a><a href="/b">People</a></nav>`, `a { color: rgb(20, 20, 20); ${rest} } a[aria-current] { ${now} }`), now).toEqual([]);
    expect(run(`<nav><a href="/a" aria-current="page"><svg><path></path></svg>Home</a><a href="/b"><svg><path></path></svg>People</a></nav>`, `${ink}[aria-current] svg { stroke-width: 3px }`)).toEqual([]);
    // One look-alike is no missing mark: a button as bold as the current page. Most of them alike is.
    const bold = `${ink}.b { font-weight: 600 }`;
    const link = (name: string, cls = "", now = "") => `<a href="/${name}" class="${cls}" ${now}>${name}</a>`;
    expect(run(`<nav>${link("Docs")}${link("Pricing", "b", 'aria-current="page"')}${link("Blog")}${link("Start", "b")}</nav>`, bold)).toEqual([]);
    expect(run(`<footer><nav>${link("Docs", "", 'aria-current="page"')}${link("Blog")}</nav></footer>`, ink)).toEqual([]);
    const icon = (fill: string) => `<svg><path style="fill: ${fill}" d="M0 0"></path></svg>`;
    expect(run(`<nav><a href="/a" aria-current="page">${icon("rgb(60, 62, 66)")}Home</a><a href="/b">${icon("none")}People</a></nav>`, ink)).toEqual([]);
  });
});

describe("current-mark: a choice whose chosen option looks like the rest", () => {
  const css = "button, li, label, [role=radio] { background: rgb(239, 239, 241); color: rgb(29, 29, 31) } .none { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }";
  const group = (names: string[], on: number, attr = "aria-pressed", role = "", tag = "button") =>
    `<div role="group" aria-label="Look">${names.map((n, i) => `<${tag} ${role && `role="${role}"`} ${attr}="${i === on}">${n}</${tag}>`).join("")}</div>`;
  const icon = (d: string) => `<svg data-box="0 0 16 16"><path d="${d}" style="fill: none; stroke: currentColor"></path></svg>`;
  const marks = (html: string, more = "") => run(html, css + more).filter((f) => f.check === "current-mark");
  it.each([
    ["pressed buttons", group(["Compact", "Cozy", "Roomy"], 1)],
    ["two of them", group(["Metric", "Imperial"], 0)],
    ["ranges of one wording", group(["Last 7 days", "Last 30 days", "Last 90 days"], 0)],
    ["a list of options", `<ul role="listbox">${["Berlin", "Lisbon", "Osaka"].map((n) => `<li role="option" aria-selected="${n === "Lisbon"}">${n}</li>`).join("")}</ul>`],
    ["a word only a screen reader gets", `<div role="group"><button aria-pressed="true">Day<span class="none">selected</span></button><button aria-pressed="false">Week</button><button aria-pressed="false">Month</button></div>`],
    ["two of a toolbar on, and none shown", `<div role="toolbar"><button aria-pressed="true">Bold</button><button aria-pressed="false">Italic</button><button aria-pressed="true">Strike</button><button aria-pressed="false">Code</button></div>`],
    ["radio buttons hidden behind their labels", `<fieldset><legend>Size</legend>${["Small", "Large", "Huge"].map((n, i) => `<label><input class="none" type="radio" name="size" ${i ? "" : "checked"}>${n}</label>`).join("")}</fieldset>`],
    ["a mailbox list", `<aside><ul>${["Inbox", "Drafts", "Spam"].map((n, i) => `<li><a href="/${n}" ${i ? "" : 'aria-current="page"'}>${n}</a></li>`).join("")}</ul></aside>`],
  ])("%s", (_, html) => {
    expect(marks(html)).toHaveLength(1);
  });
  it("a fill too faint to see is no mark, on a choice or in a menu, where the ground under it is painted", () => {
    const menu = '<nav><a href="/a" aria-current="page">Agenda</a><a href="/b">Budget</a><a href="/c">Minutes</a></nav>';
    const plain = ".plain, a { background: none; border: 0 solid; color: rgb(29, 29, 31); text-decoration: none }";
    for (const fill of ["rgb(247, 247, 248)", "rgba(0, 0, 0, 0.03)", "color(srgb 0.97 0.97 0.97)"])
      for (const html of [menu, group(["Day", "Week", "Month"], 1).replaceAll("<button", '<button class="plain"')]) {
        const more = `${plain} [aria-pressed="true"], [aria-current] { background: ${fill} !important }`;
        expect(marks(html, `body { background: rgb(255, 255, 255) } ${more}`)[0]?.detail, `${fill} ${html}`).toMatch(/1\.0\d:1, too faint to see/);
        // White glass over a photo: what lies under it is not known.
        for (const over of ["", "body { background: url(sea.jpg) }", "body { background: rgb(255, 255, 255) } nav, div { position: absolute }"]) expect(marks(html, `${over} ${more}`), over).toEqual([]);
      }
  });
  it("silent: a mark a person can see, however light", () => {
    const menu = '<nav><a href="/a" aria-current="page">Agenda</a><a href="/b">Budget</a><a href="/c">Minutes</a></nav>';
    for (const seen of ["background: rgb(239, 239, 241)", "background: rgb(239, 246, 255)", "background: rgb(244, 244, 245)", "background: rgb(247, 247, 248); font-weight: 600", "background: rgb(250, 250, 250); color: rgb(29, 29, 31)", "border-bottom: 1px solid rgba(0, 0, 0, 0.08)", "background: oklch(0.97 0 0)", "background-image: linear-gradient(red, blue)", "box-shadow: rgba(0, 0, 0, 0.05) 0px 1px 2px 0px"])
      expect(marks(menu, `a { color: rgb(90, 95, 102); text-decoration: none } nav a[aria-current] { color: ${/color: rgb\(29/.test(seen) ? "" : "rgb(90, 95, 102)"}; ${seen} }`), seen).toEqual([]);
    // A white segment in a gray track, and the ones beside it with no fill of their own.
    expect(marks(`<div role="group" style="background: rgb(239, 239, 241)">${["Day", "Week"].map((n, i) => `<button aria-pressed="${!i}" style="background: ${i ? "transparent" : "rgb(255, 255, 255)"}">${n}</button>`).join("")}</div>`)).toEqual([]);
  });
  it.each([
    ["a fill", group(["Day", "Week"], 0), '[aria-pressed="true"] { background: rgb(29, 29, 31); color: white }'],
    ["a check drawn only in the chosen one", `<ul role="listbox"><li role="option" aria-selected="true"><svg></svg>Osaka</li><li role="option" aria-selected="false">Lisbon</li></ul>`],
    ["a check kept invisible in the others", `<ul role="listbox"><li role="option" aria-selected="true"><svg></svg>Osaka</li><li role="option" aria-selected="false"><svg></svg>Lisbon</li></ul>`, '[aria-selected="false"] svg { visibility: hidden }'],
    ["a check faded out in the others", `<ul role="listbox"><li role="option" aria-selected="true"><svg></svg>Osaka</li><li role="option" aria-selected="false"><svg></svg>Lisbon</li></ul>`, '[aria-selected="false"] svg { opacity: 0 }'],
    ["a check drawn by ::after", group(["Day", "Week", "Month"], 0), '[aria-pressed="true"]::after { content: "\\2713" }'],
    ["a dot that grows", `<div role="radiogroup"><div role="radio" aria-checked="true">A<i data-box="0 0 8 8"></i></div><div role="radio" aria-checked="false">B<i data-box="0 0 0 0"></i></div></div>`],
    ["one button that is on, alone", '<div><button aria-pressed="true">Dark</button><button>Save</button></div>'],
    ["nothing chosen, and everything", group(["Day", "Week"], 5) + '<div role="group"><button aria-pressed="true">Bold</button><button aria-pressed="true">Italic</button></div>'],
    ["the others cannot be chosen", '<div role="group"><button aria-pressed="true">Day</button><button aria-pressed="false" disabled>Week</button></div>'],
    ["buttons the browser draws", '<fieldset><label><input type="radio" name="a" checked>Day</label><label><input type="radio" name="a">Week</label></fieldset>'],
    ["a card with the browser's own button in it", '<div role="radiogroup"><div role="radio" aria-checked="true"><input type="radio" checked aria-label="Free">Free</div><div role="radio" aria-checked="false"><input type="radio" aria-label="Team">Team</div></div>'],
    ["the word is the mark: follow", `<ul>${["Ana", "Bo", "Cy"].map((n) => `<li>${n} <button aria-pressed="${n === "Bo"}">${n === "Bo" ? "Following" : "Follow"}</button></li>`).join("")}</ul>`],
    ["the word is the mark: two rows", `<ul>${["Ana", "Bo"].map((n) => `<li>${n} <button aria-pressed="${n === "Bo"}">${n === "Bo" ? "Unmute" : "Mute"}</button></li>`).join("")}</ul>`],
    ["a word beside the name", `<div role="radiogroup"><div role="radio" aria-checked="true"><b>Team</b> <span>Your plan</span></div><div role="radio" aria-checked="false"><b>Free</b> <span>5 people</span></div></div>`],
    ["a word the others do not share", `<div role="group">${["Free", "Team", "Studio"].map((n, i) => `<button aria-pressed="${i === 1}"><b>${n}</b> <i>${i === 1 ? "Elegido" : "Elegir"}</i></button>`).join("")}</div>`],
    ["the drawing is the mark: a crossed-out microphone", `<div role="toolbar"><button aria-label="Unmute" aria-pressed="true">${icon("M1 1L9 9")}</button><button aria-label="Raise hand" aria-pressed="false">${icon("M0 2")}</button><button aria-label="Share screen" aria-pressed="false">${icon("M0 3")}</button></div>`],
    ["the drawing is the mark: a full circle among empty ones", `<div role="radiogroup">${["Day", "Week", "Month"].map((n, i) => `<div role="radio" aria-checked="${i === 1}">${icon(i === 1 ? "M4 4" : "M0 0")}${n}</div>`).join("")}</div>`],
    ["swatches, each its own color", `<div role="radiogroup">${["red", "teal", "gold"].map((n, i) => `<div role="radio" aria-label="${n}" aria-checked="${i === 1}" style="background: ${n}"></div>`).join("")}</div>`],
    ["the choice is named beside the group", `<div><p>Color: Navy</p><div role="radiogroup">${["Navy", "Sand", "Moss"].map((n, i) => `<div role="radio" aria-label="${n}" aria-checked="${i === 0}"></div>`).join("")}</div></div>`],
    ["the choice is named in the line it stands in", `<div>Sort by newest ${group(["Newest", "Oldest", "Price"], 0)}</div>`],
    ["four stars of five", `<div role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<div role="radio" aria-label="${n} stars" aria-checked="${n === 4}"><svg style="fill: ${n < 5 ? "gold" : "none"}"><path d="M0 0"></path></svg></div>`).join("")}</div>`],
    ["five stars of five", `<div role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<div role="radio" aria-label="${n} stars" aria-checked="${n === 5}"><svg style="fill: gold"><path d="M0 0"></path></svg></div>`).join("")}</div>`],
    ["a scale filled to its end", `<div role="radiogroup" aria-label="Pain">${[1, 2, 3, 4, 5].map((n) => `<div role="radio" aria-checked="${n === 5}">${n}</div>`).join("")}</div>`],
    ["a pill of its own behind the chosen one", `<div><div role="group" data-box="0 0 300 40"><i data-box="102 2 96 36"></i><button aria-pressed="false" data-box="0 0 100 40">Day</button><button aria-pressed="true" data-box="100 0 100 40">Week</button><button aria-pressed="false" data-box="200 0 100 40">Year</button></div></div>`],
    ["switches", `<ul>${["Mail", "Push"].map((n, i) => `<li>${n} <button role="switch" aria-checked="${!i}" aria-label="${n}"></button></li>`).join("")}</ul>`],
    ["a hidden group", `<div hidden>${group(["Day", "Week"], 0)}</div>`],
    ["two buttons at two ends of a page", '<header><p><button aria-pressed="true">Dark</button> <a href="/x">Help</a></p></header><section><button aria-pressed="false">Wrap lines</button></section>'],
    ["a clear change of the text color", group(["Day", "Week", "Month"], 1), 'button { color: rgb(110, 110, 115) } [aria-pressed="true"] { color: rgb(29, 29, 31) }'],
    ["a breadcrumb", '<ul class="breadcrumbs"><li><a href="/a">Tools</a></li><li><a href="/b">Saws</a></li><li><a href="/c" aria-current="page">Tile saw</a></li></ul>'],
    ["today in a calendar", `<table role="grid"><tr>${[1, 2, 3].map((n) => `<td role="gridcell" aria-current="${n === 2 ? "date" : "false"}">${n}</td>`).join("")}</tr></table>`],
  ])("silent: %s", (_, html, more = "") => {
    expect(marks(html, more)).toEqual([]);
  });
  it.each([
    ["a line drawn by the size of a background", "button { background: linear-gradient(red, red) no-repeat 0 100%; background-size: 0 2px } [aria-pressed=true] { background-size: 100% 2px }"],
    ["a pill drawn by ::before of the group", '[role=group]::before { content: ""; position: absolute; width: 50%; height: 100% }'],
    ["a line under it that grows", 'button::after { content: ""; display: block; width: 12px; height: 2px } [aria-pressed=true]::after { width: 60px }'],
    ["a heavier stroke", "[aria-pressed=true] { -webkit-text-stroke: 0.6px currentColor }"],
    ["a wider gap", "[aria-pressed=true] { margin-inline: 6px }"],
    ["a font of small capitals", "[aria-pressed=true] { font-variant: small-caps }"],
    ["a lift", "[aria-pressed=true] { translate: 0 -2px }"],
  ])("silent: any property may be the mark: %s", (_, more) => {
    expect(marks(group(["Day", "Week", "Month"], 1), more)).toEqual([]);
  });
  it.each([
    ["typed stars, filled up to the choice", `<div role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-label="${n} stars" aria-checked="${n === 4}">\u2605</button>`).join("")}</div>`],
    ["a scale of words, all of them painted at its end", group(["Mild", "Warm", "Hot"], 2)],
    ["a scale of words, painted up to the choice", group(["Mild", "Warm", "Hot", "Fire"], 2), "button:last-child { background: none }"],
    ["toggles whose thumb moves", ["Mail", "Push", "Text"].map((n, i) => `<button aria-label="${n}" aria-pressed="${!i}"><i style="position: absolute; left: ${i ? 2 : 22}px"></i></button>`).join("")],
    ["the open list of a button that names the choice", `<div><button>Osaka</button><ul role="listbox">${["Lisbon", "Osaka", "Rome"].map((n) => `<li role="option" aria-selected="${n === "Osaka"}">${n}</li>`).join("")}</ul></div>`],
    ["icons, each its own filled drawing", `<nav>${["Home", "Team", "Files"].map((n, i) => `<a href="/${n}" ${i ? "" : 'aria-current="page"'}><svg><path style="fill: currentColor" d="M${i} 0"></path></svg>${n}</a>`).join("")}</nav>`],
    ["the menu of a landing page", '<header><nav aria-label="Main"><a href="/product">Product</a><a href="/pricing">Pricing</a><a href="/blog">Blog</a></nav></header><h1>Pricing</h1>'],
    ["a line under the tabs drawn by the strip", '<div role="tablist" class="strip"><button role="tab" aria-selected="true">Day</button><button role="tab" aria-selected="false">Week</button></div>', '.strip::after { content: ""; position: absolute; width: 50px; height: 2px }'],
  ])("silent: %s", (_, html, more = "") => {
    expect(marks(html, more)).toEqual([]);
  });
});

describe("status-dot: rows told apart by a color", () => {
  const C: Record<string, string> = { g: "var(--positive)", r: "var(--negative)", a: "var(--caution)" };
  const css = "li { display: flex }";
  type Row = [string, string, string?];
  const mark = (c: string, style = "background") => `<span data-box="0 0 8 8" style="border-radius: 50%; ${style}: ${C[c] ?? c}"></span>`;
  const list = (rows: Row[], m = mark) => `<ul>${rows.map(([c, name, note]) => `<li>${m(c)}<span>${name}</span>${note ? `<span>${note}</span>` : ""}</li>`).join("")}</ul>`;
  const dots = (html: string, more = "") => run(html, css + more).filter((f) => f.check === "status-dot");
  const APPS: Row[] = [["g", "Calendar sync", "Adds bookings"], ["r", "Payroll export", "Sends hours each month"], ["a", "Door sensors", "Counts visitors"], ["g", "Label printer", "Prints shelf tags"]];
  const server = '<path d="M0 0h8v8"></path>';
  const NAMES: Row[] = [["g", "Harbor"], ["g", "Mill"], ["r", "Quay"], ["a", "Ferry"]];
  const under = (title: string, html: string) => `<section><h2>${title}</h2>${html}</section>`;
  const table = (more: (c: string, i: number) => string, head = "") => `<table><caption>Printer status</caption><tr><th></th><th>Printer</th>${head}</tr>${NAMES.map(([c, n], i) => `<tr><td>${mark(c)}</td><td>${n}</td>${more(c, i)}</tr>`).join("")}</table>`;
  it.each([
    ["under a title that says status", under("Service status", list(NAMES))],
    ["under the name of what is watched", under("Integrations", list(NAMES))],
    ["named by a label", list(NAMES).replace("<ul", '<ul aria-label="Site health"')],
    ["rows that are not a list, their marks called status", `<div>${NAMES.map(([c, n]) => `<div>${mark(c).replace("<span", '<span class="status-dot"')}<b>${n}</b></div>`).join("")}</div>`],
    ["a table, and a column that says where", table((_, i) => `<td>${i + 1}</td>`, "<th>Floor</th>")],
    ["one icon in three colors", under("Site status", list(NAMES, (c) => `<svg data-box="0 0 20 20" style="stroke: ${C[c]}; fill: none">${server}</svg>`))],
    ["a dot typed as a character", under("Site status", list(NAMES, (c) => `<span style="color: ${C[c]}">\u25cf</span>`))],
    ["a dot drawn by ::before", under("Site status", `<ul>${NAMES.map(([c, n]) => `<li class="${c}">${n}</li>`).join("")}</ul>`), `li::before { content: ""; width: 8px; height: 8px; background: var(--positive) } .r::before { background: var(--negative) } .a::before { background: var(--caution) }`],
    ["names that end in a number", under("Servers", list([["g", "mill-01"], ["g", "mill-02"], ["r", "mill-03"]]))],
    ["the same button in every row", under("Integrations", list(NAMES.map(([c, n]) => [c, n, `<button aria-label="Open ${n}">Open</button>`])))],
  ])("%s", (_, html, more = "") => {
    const found = dots(html, more);
    expect(found).toHaveLength(1);
    expect(found[0].detail).toMatch(/no row says what it means/);
  });
  it.each([
    ["no word that it is a status", list(NAMES)],
    ["categories", under("Projects", list(NAMES))],
    ["services of a salon", under("Services", list(NAMES))],
    ["what each does, which may be how it is", under("Integrations", list(APPS))],
    ["words on no list", under("Status", list([["g", "Lamp", "Out for delivery"], ["r", "Rug", "Held at customs"], ["g", "Mugs", "Left the depot"]]))],
    ["one row with a word more", under("Service status", list(NAMES).replace("Quay", "Quay</span><span>Looking into it"))],
    ["another column", table((c) => `<td>${c === "g" ? "31 pages" : "0 pages"}</td>`, "<th>Left</th>")],
    ["a name for a screen reader", under("Status", `<ul>${NAMES.map(([c, n]) => `<li>${mark(c)}<a href="/x" aria-label="${n}, ${c === "g" ? "fine" : "stopped"}">${n}</a></li>`).join("")}</ul>`)],
    ["a sentence about the odd one", `<p>Quay has been closed since noon.</p>${under("Site status", list(NAMES))}`],
    ["a key beside it", under("Site status", `${list(NAMES)}<p>${mark("g")} Fine ${mark("r")} Closed</p>`)],
    ["names that are the state", under("Status", list([["g", "Slack tide"], ["r", "All down"], ["g", "Spring tide"]]))],
  ])("silent: %s", (_, html) => {
    expect(dots(html)).toEqual([]);
  });
  it.each([
    ["the state in words", list([["g", "Calendar", "Connected"], ["r", "Payroll", "Stopped"], ["a", "Sensors", "Sign in again"], ["g", "Printer", "Connected"]])],
    ["words on no list, one for each color", list([["g", "Kalender", "L\u00e4uft"], ["r", "Lohn", "Steht"], ["g", "T\u00fcr", "L\u00e4uft"]])],
    ["words in a sentence", list([["g", "Calendar", "Synced 2 min ago"], ["r", "Payroll", "Cannot reach the bank"], ["g", "Printer", "Synced an hour ago"]])],
    ["a level", list([["r", "Fix the gate", "High"], ["g", "Oil the door", "Low"], ["r", "Call the bank", "High"]])],
    ["numbers the color follows", list([["g", "North", "12 ms"], ["r", "South", "410 ms"], ["g", "East", "31 ms"], ["a", "West", "120 ms"]])],
    ["amounts with a sign", list([["g", "Ana", "+$40"], ["r", "Bo", "-$12"], ["g", "Cy", "+$8"]])],
    ["a key to a chart", list([["g", "Returned"], ["a", "Kept longer"], ["r", "Never seen"]])],
    ["a legend beside the list", `<p><span>${mark("g")} Works</span><span>${mark("r")} Broken</span></p>${list(APPS)}`],
    ["a sentence that names the colors", `<p>Green sites answered this morning.</p>${list(APPS)}`],
    ["one color for all", list([["g", "Harbor"], ["g", "Mill"], ["g", "Quay"]])],
    ["categories, with a blue one", list([...APPS, ["rgb(37, 99, 235)", "Choir"]])],
    ["other drawings: a check and a cross", list(APPS, (c) => `<svg data-box="0 0 20 20" style="stroke: ${C[c]}"><path d="${c}"></path></svg>`)],
    ["another icon in the row that says it", list(APPS.map(([c, n]) => [c, n, `<svg data-box="0 0 16 16"><path d="${c}"></path></svg>`]))],
    ["presence on a picture", list([["g", "Ana"], ["a", "Bo"], ["g", "Cy"]], (c) => mark(c, "position: absolute; background"))],
    ["a column that says what the color is about", `<table><tr><th></th><th>Tool</th><th>Due</th></tr>${([["g", "Saw", "Jan 4"], ["r", "Drill", "Dec 2"], ["g", "Sander", "Jan 9"]] as Row[]).map(([c, n, d]) => `<tr><td>${mark(c)}</td><td>${n}</td><td>${d}</td></tr>`).join("")}</table>`],
    ["an agenda", list([["g", "9:00 Choir"], ["r", "11:30 Dentist"], ["g", "15:00 Review"]])],
    ["another button for the broken one", list([["g", "Calendar", "<button>Manage</button>"], ["r", "Payroll", "<button>Reconnect</button>"], ["g", "Printer", "<button>Manage</button>"]])],
    ["a word for a screen reader somewhere in the row", `<ul>${APPS.map(([c, n]) => `<li aria-label="${n}, ${c === "g" ? "working" : "stopped"}">${mark(c)}<span>${n}</span></li>`).join("")}</ul>`],
    ["one word each, and the same for one color", list([["g", "Mug", "Arrives Friday"], ["r", "Lamp", "Held at customs"], ["g", "Rug", "Arrives Monday"]])],
    ["grades", list([["g", "Maths", "A"], ["r", "Art", "F"], ["g", "Physics", "B+"]])],
    ["dates the color may be about", list([["g", "Fire check", "Renews Jan 4"], ["r", "Van lease", "Renews Dec 2"], ["g", "Insurance", "Renews May 1"]])],
    ["time left, in other units", list([["g", "Passport", "5 weeks"], ["r", "Visa", "3 days"], ["g", "Permit", "1 month"]])],
    ["labels of a kind", `<section><h2>Labels</h2>${list([["g", "Garden"], ["r", "Kitchen"], ["g", "Workshop"]])}</section>`],
    ["bars that grow", list([["g", "Rent", "40 of 100"], ["r", "Food", "98 of 100"], ["g", "Fun", "20 of 100"]], (c) => `<i data-box="0 0 120 8" style="background: ${C[c]}"></i>`)],
    ["two rows", list([["g", "Harbor"], ["r", "Quay"]])],
  ])("silent, under a status title too: %s", (_, html) => {
    expect(dots(html)).toEqual([]);
    expect(dots(under("Service status", html))).toEqual([]);
  });
});

describe("status-swap: a change, a budget, a target", () => {
  const G = "color: var(--positive)", R = "color: var(--negative)";
  const fig = (label: string, change: string, style: string, after = "vs October") => `<div><p>${label}</p><p>29</p><p><span style="${style}">${change}</span> <span>${after}</span></p></div>`;
  const swaps = (html: string) => run(html).filter((f) => f.check === "status-swap");
  it("a color set on one mark is not taken for the page's own", () => {
    const rise = (mark = "") => `<div><span>Revenue</span> <span>$10</span> <span style="color: var(--negative)${mark}">+4%</span></div>`;
    const own = "--negative: rgb(0, 0, 255)";
    expect(swaps(`<section>${rise(`; ${own}`)}</section><article style="${own}">${rise()}</article>`)).toHaveLength(1);
  });
  it.each([
    ["more late returns in green", fig("Late returns", "+8", G)],
    ["errors up", fig("Errors", "\u25b2 12%", G)],
    ["fewer complaints in red", fig("Complaints", "-3", R)],
    ["a longer wait", fig("Average wait time", "+4 min", G, "since last week")],
    ["a slower page at the 95th percentile", fig("Checkout response time, 95th percentile", "Up 18%", G)],
    ["churn", fig("Customer churn rate", "+0.4 pts", G)],
    ["the arrow is a drawing", fig("Refund requests", "<svg></svg>+12%", G)],
    ["on a filled chip", fig("Failed payments", "+2", "background: var(--positive)")],
    ["the label after the change", `<p><span style="${G}">+6</span> cancellations this month</p>`],
    ["said in words", `<p style="${G}">8 more late returns than October</p>`],
    ["the time to an answer", fig("Time to first reply", "+14 min", G)],
    ["a row of a table", `<table><tr><th>What</th><th>May</th><th>Change</th></tr><tr><td>Overdue invoices</td><td>12</td><td style="${G}">+5</td></tr></table>`],
    ["a column of a table", `<table><tr><th>Site</th><th>Downtime</th></tr><tr><td>Quay</td><td style="${G}">+14%</td></tr></table>`],
    ["a list of terms", `<dl><dt>Missed calls</dt><dd>41 <span style="${G}">+9</span></dd></dl>`],
    ["less revenue in green", fig("Revenue", "-4.2%", G)],
    ["more signups in red", fig("New signups", "+81", R)],
    ["a change in brackets", fig("Outages", "(+2)", G)],
    ["within budget in red", `<span style="background: var(--negative)">Within the budget</span>`],
    ["over the limit in green", `<span style="${G}">Over the limit</span>`],
    ["a missed target in green", `<b style="${G}">Target missed</b>`],
    ["a met goal in red", `<b style="${R}">Goal reached</b>`],
  ])("%s", (_, html) => {
    expect(swaps(html)).toHaveLength(1);
  });
  it.each([
    ["more late returns in red", fig("Late returns", "+8", R)],
    ["fewer late returns in green", fig("Late returns", "-8", G)],
    ["more revenue in green", fig("Revenue", "+4%", G)],
    ["in no status color", fig("Late returns", "+8", "color: rgb(90, 90, 90)")],
    ["in caution", fig("Response time", "+18%", "color: var(--caution)")],
    ["errors that were fixed", fig("Errors fixed", "+8", G)],
    ["calls returned", fig("Missed calls returned", "+8", G)],
    ["refunds avoided", fig("Refunds avoided", "+12%", G)],
    ["crash-free sessions", fig("Crash-free sessions", "+0.3%", G)],
    ["an improvement written with a plus", fig("Wait time", "+12%", G, "faster than October")],
    ["against a target", fig("Errors", "+3", G, "below target")],
    ["a name that goes either way", fig("Returns", "+8", G) + fig("Costs", "-8", R) + fig("Visits", "-8", G)],
    ["no change", fig("Errors", "+0", G)],
    ["no sign", fig("Errors", "8", G)],
    ["money that came back", `<ul><li><span>Refunds</span> <span style="${G}">+$40.00</span></li></ul>`],
    ["two figures in one box", `<div><p>Errors</p><p>Revenue</p><p><span style="${G}">+4%</span></p></div>`],
    ["two changes in one box", `<div><p>Late returns</p><span style="${R}">+8</span><p>On shelf</p><span style="${G}">+3</span></div>`],
    ["a diff", `<pre>errors <span style="${G}">+8</span></pre>`],
    ["a row about something else", `<table><tr><th>What</th><th>Change</th></tr><tr><td>Loans</td><td style="${G}">+5</td></tr></table>`],
    ["within budget in green", `<span style="${G}">Within budget</span>`],
    ["over budget in red", `<span style="${R}">Over budget by $40</span>`],
    ["sales over budget", `<div><p>Ticket sales</p><span style="${G}">Over budget</span></div>`],
    ["over quota, below the limit: either way", `<span style="${G}">Over quota</span><span style="${R}">Below the limit</span>`],
    ["over the target, which may be good", `<span style="${G}">Over target</span>`],
    ["a button that filters", `<button style="${R}">Within budget</button>`],
    ["a team called Sales", `<table><tr><th>Team</th><th>Change</th></tr><tr><td>Revenue</td><td style="${R}">+12%</td></tr></table>`],
    ["a title over another figure", `<section><h3>Revenue</h3><p>Cost per lead</p><p>$38 <span style="${G}">-8%</span></p></section>`],
    ["two levels of titles", `<table><thead><tr><th rowspan="2">Site</th><th colspan="2">Change</th></tr><tr><th>Errors</th><th>Revenue</th></tr></thead><tbody><tr><td>Quay</td><td style="${R}">+14%</td><td style="${G}">+3%</td></tr></tbody></table>`],
    ["what happened to them", `<div><p>Subscribers</p><p><span style="${R}">+31</span> cancelled this week</p></div>`],
    ["bugs under a title of what was mended", `<section><h2>Resolved this week</h2>${fig("Bugs", "+12", G)}</section>`],
    ["another unit", fig("New customers", "-3 days", G)],
    ["a quota, which may be a seller's", `<span style="${G}">Quota exceeded</span>`],
    ["words that only hold the word", `<p style="${R}">Within budget until the roof leaked</p>`],
  ])("silent: %s", (_, html) => {
    expect(swaps(html)).toEqual([]);
  });
  it("silent where a rise is red", () => {
    document.documentElement.lang = "ja";
    try {
      expect(swaps(fig("Revenue", "+4%", R))).toEqual([]);
    } finally {
      document.documentElement.removeAttribute("lang");
    }
  });
});

describe("tile-grid", () => {
  const css = ".n { font-size: 24px } .l { font-size: 13px }";
  const L = ["Orders today", "Refunds", "Revenue", "Loans last week", "Attendance", "Overdue tools", "New members"];
  const N = ["11", "3", "$212", "118", "21 of 22", "14", "4.2%"];
  const cell = (n: string, l: string, i: number, cols: number, more = "") => `<div data-box="${(i % cols) * 200} ${Math.floor(i / cols) * 100} 180 80"><p class="n">${n}</p><p class="l">${l}</p>${more}</div>`;
  const grid = (count: number, cols: number, nums = N, labels = L, more = "") => `<div class="stats" data-box="0 0 900 400">${Array.from({ length: count }, (_, i) => cell(nums[i % nums.length], labels[i % labels.length], i, cols, more)).join("")}</div>`;
  const tiles = (html: string, more = "", o = {}) => {
    document.head.innerHTML = `<style>${TOKENS}${css}${more}</style>`;
    document.body.innerHTML = html;
    return orreryScreen(document, o).map((f) => f.check).filter((c) => c.startsWith("tile"));
  };
  it("small numbers in a grid that wraps", () => {
    for (const [count, cols] of [[7, 3], [6, 3], [5, 2], [6, 2], [4, 3]]) expect(tiles(grid(count, cols)), `${count} in ${cols}`).toEqual(["tile-grid"]);
    const half = (from: number) => `<div>${[0, 1, 2].map((i) => cell(N[from + i], L[from + i], from + i, 3)).join("")}</div>`;
    expect(tiles(`<div>${half(0)}${half(3)}</div>`), "two rows of three").toEqual(["tile-grid"]);
    const odd = grid(6, 3, N, ["Boats out", "Moorings", "Sailors", "Knots", "Crews", "Buoys"]);
    expect(tiles(odd), "names that say nothing").toEqual([]);
    expect(tiles(`<section><h2>Key figures</h2>${odd}</section>`), "a title that says it").toEqual(["tile-grid"]);
    expect(tiles(odd.replaceAll("<div data-box", '<div class="orr-figure" data-box')), "the kit's own Figure").toEqual(["tile-grid"]);
  });
  it("silent: four in a square, three and three of other sizes, a column, prices, scores, days, pictures, cards to press", () => {
    for (const html of [
      grid(4, 2),
      grid(3, 2),
      grid(6, 1),
      `<div>${cell("364", "Loans", 0, 3).replace('"n"', '"n" style="font-size: 44px"')}${[1, 2, 3, 4].map((i) => cell(N[i], L[i], i, 3)).join("")}</div>`,
      `<section><h2>Prices</h2>${grid(6, 3, ["$9", "$19", "$29", "$49", "$99", "$199"], ["Mug", "Bowl", "Vase", "Lamp", "Rug", "Chair"])}</section>`,
      grid(6, 3, ["$9", "$19", "$49"], ["Mug"], '<img alt="">'),
      grid(6, 3, ["$9", "$19", "$49"], ["Starter"], "<button>Choose</button>"),
      `<section aria-label="Scoreboard">${grid(6, 3, N, ["Lions", "Bears", "Hawks"])}</section>`,
      grid(6, 3, ["3"], ["Lions"], '<p class="n">1</p><p class="l">Bears</p>'),
      grid(14, 7, ["24", "31", "28", "30", "26", "25", "27"], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]),
      grid(8, 4, ["1", "2", "3", "4", "5", "6", "7", "8"], ["Measure", "Cut", "Sand", "Glue", "Clamp", "Wait", "Paint", "Hang"]),
      grid(6, 3).replaceAll('class="n"', 'class="l"'),
      grid(6, 3, ["10", "4", "23", "7", "11", "2"], ["Ana Silva", "Bea Roth", "Cleo Park", "Dee Munro", "Eve Lund", "Fay Osei"]),
      grid(5, 3, ["38", "14", "5", "22", "49"], ["Geary", "Mission", "Fulton", "Fillmore", "Van Ness"]),
      grid(5, 3, ["$12", "$45", "$120", "$8", "$30"], ["Day pass", "Week pass", "Month pass", "Student day", "Family day"]),
      grid(5, 3, ["$189.20", "$870.10", "$61.44", "$94.02", "$248.50"], ["Apple", "Nvidia", "Shell", "Nike", "Tesla"], '<p class="l">Up 1.2% today</p>'),
      grid(5, 3, ["12", "48", "7", "31", "19"], ["Invoices", "Contracts", "Tax", "Receipts", "Letters"]),
    ])
      expect(tiles(html), html).toEqual([]);
  });
  it("on an Artifact page a row of them is one too, unless it is the tally strip", () => {
    const row = grid(5, 5);
    expect(tiles(row)).toEqual(["tile-row"]);
    expect(tiles(row, "", { artifact: true })).toEqual(["tile-grid"]);
    expect(tiles(row.replace('class="stats"', 'class="os-tally"'), "", { artifact: true })).toEqual([]);
    expect(tiles(grid(3, 3), "", { artifact: true })).toEqual([]);
    expect(tiles(grid(4, 4, ["$12", "$45", "$120", "$999"], ["Day pass", "Week pass", "Month pass", "Year pass"]), "", { artifact: true })).toEqual([]);
  });
  it("nothing throws on odd trees", () => {
    for (const html of ["<table><tr></tr><tr></tr></table>", "<table><thead><tr></tr></thead><tbody><tr></tr></tbody></table><p>North has 14 orders today, more or less.</p>"]) {
      run(html);
      const wrap = document.createElement("div"), cell = document.createElement("td");
      cell.textContent = "+8%";
      cell.setAttribute("style", "color: var(--positive)");
      wrap.append(cell);
      document.querySelector("tr")!.append(wrap);
      expect(() => orreryScreen(document)).not.toThrow();
    }
  });
});

describe("the page checker's fixtures", () => {
  const fixtures = path.join(import.meta.dirname, "fixtures");
  const load = (f: string) => {
    document.documentElement.innerHTML = fs.readFileSync(path.join(fixtures, f), "utf8").replace(/^[\s\S]*?<html[^>]*>/, "").replace(/<\/html>[\s\S]*$/, "");
    return checks(orreryScreen(document));
  };
  it.each(["kitchen-sink.html", "kitchen-sink-branded.html"])("%s is clean", (f) => {
    expect(load(f)).toEqual([]);
  });
  it.each([
    ["dead-link", "dead-link"],
    ["hidden-label", "hidden-label"],
    ["hover-only-title", "hover-only"],
    ["hover-only-css", "hover-only"],
  ])("mutations/%s.html has one finding", (f, check) => {
    expect(load(`mutations/${f}.html`)).toEqual([check]);
  });
  it("mutations/status-dot.html and reduced-motion.html, given a dot's box and a person who asked for less motion", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: !/no-preference|dark/.test(q) }));
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      return this.matches('[aria-label="No reply"]') ? rect(0, 0, 8, 8) : boxOf(this);
    };
    try {
      expect(load("mutations/status-dot.html")).toEqual(["status-dot"]);
      expect(load("mutations/reduced-motion.html")).toEqual(["reduced-motion"]);
      expect(load("kitchen-sink.html")).toEqual([]);
    } finally {
      Element.prototype.getBoundingClientRect = real;
    }
  });
});

describe("marks, rows and changes a product draws well", () => {
  const LOOKS = "body { color: #1d1d1f; background: #fff; font-size: 14px } a { color: inherit; text-decoration: none } button { background: transparent; border: 0; color: inherit; font: inherit } h2,h3 { font-size: 20px } ul { list-style: none } .up { color: var(--positive) } .down { color: var(--negative) } ";
  const li = (rows: string[], f: (t: string, i: number, y: number) => string) => rows.map((t, i) => `<li data-box="16 ${60 + i * 40} 400 40">${f(t, i, 60 + i * 40)}</li>`).join("");
  const SVC: [string, string][] = [["ok", "API"], ["bad", "Webhooks"], ["ok", "Dashboard"], ["ok", "Search"]];
  const svc = (mark: (c: string, y: number) => string) => li(SVC.map((s) => s.join("|")), (t, i, y) => { const [c, n] = t.split("|"); return `${mark(c, y)}<span data-box="40 ${y + 10} 200 20">${n}</span>`; });
  const dot = (c: string, y: number) => `<span class="dot ${c}" data-box="16 ${y + 16} 8 8"></span>`;
  const DOT = ".dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block } .ok { background-color: var(--positive) } .bad { background-color: var(--negative) } ";
  const opt = (a: string[], on: number, f: (t: string, i: number) => string, attr = 'role="radio" aria-checked') => a.map((t, i) => `<button ${attr}="${i === on}" data-box="${16 + i * 148} 16 140 40">${f(t, i)}</button>`).join("");
  const nums = (rows: [string, string, string?][]) => li(rows.map((r) => r.join("|")), (t, _, y) => { const [n, v, c] = t.split("|"); return `<span data-box="16 ${y} 200 20">${n}</span> <span class="${c ?? ""}" data-box="300 ${y} 80 20">${v}</span>`; });
  const radio = (x: number) => `<svg class="r" viewBox="0 0 16 16" data-box="${x} 28 16 16"><circle class="ring" cx="8" cy="8" r="7"/><circle class="in" cx="8" cy="8" r="3"/></svg>`;
  const boxed = (x: number) => `<svg class="r" viewBox="0 0 16 16" data-box="${x} 28 16 16"><rect class="sq" width="16" height="16" rx="3"/><path class="tick" d="M4 8l3 3 5-6"/></svg>`;
  it.each([
    ["radio svg, inner circle blue when on", `<div role="radiogroup" aria-label="Delivery">${opt(["Standard", "Express", "Pickup"], 1, (t, i) => radio(24 + i * 148) + t)}</div>`, LOOKS + ".ring { fill: #fff; stroke: #888 } .in { fill: #fff } [aria-checked=true] .in { fill: #0a66c2 }"],
    ["checkbox svg, tick by opacity", `<div role="group" aria-label="Toppings">${opt(["Olives", "Basil", "Onion"], 1, (t, i) => boxed(24 + i * 148) + t, 'role="checkbox" aria-checked')}</div>`, LOOKS + ".sq { fill: #fff; stroke: #888 } .tick { fill: none; stroke: #0a66c2; stroke-width: 2px; opacity: 0 } [aria-checked=true] .tick { opacity: 1 }"],
    ["checkbox svg, square filled when on", `<div role="group" aria-label="Toppings">${opt(["Olives", "Basil", "Onion"], 1, (t, i) => boxed(24 + i * 148) + t, 'role="checkbox" aria-checked')}</div>`, LOOKS + ".sq { fill: #fff; stroke: #888 } .tick { fill: none; stroke: #fff } [aria-checked=true] .sq { fill: #0a66c2; stroke: #0a66c2 }"],
    ["tab bar, icon path in the brand color", `<nav>${["Home", "Search", "Saved", "Profile"].map((t, i) => `<a href="/${t}" ${i ? "" : 'aria-current="page"'} data-box="${i * 90} 600 90 50"><svg data-box="${33 + i * 90} 606 24 24"><path d="M${i} 10l8-7 8 7v10H4z"/></svg><span data-box="${20 + i * 90} 632 50 14">${t}</span></a>`).join("")}</nav>`, LOOKS + "nav path { fill: #8e8e93 } nav [aria-current] path { fill: #007aff }"],
    ["same, one icon for all (folders)", `<nav>${["Taxes", "House", "School"].map((t, i) => `<a href="/${t}" ${i ? "" : 'aria-current="page"'} data-box="0 ${i * 36} 200 36"><svg data-box="8 ${10 + i * 36} 16 16"><path d="M1 3h5l2 2h7v9H1z"/></svg><span data-box="32 ${8 + i * 36} 150 20">${t}</span></a>`).join("")}</nav>`, LOOKS + "nav path { fill: #c7c7cc } nav [aria-current] path { fill: #007aff }"],
    ["hidden radio with drawn svg radio", `<fieldset><legend>Size</legend>${["Small", "Medium", "Large"].map((t, i) => `<label data-box="16 ${40 + i * 40} 200 40"><input type="radio" name="s" ${i === 1 ? "checked" : ""} style="opacity:0" data-box="16 ${50 + i * 40} 1 1"><svg data-box="16 ${50 + i * 40} 16 16"><circle class="ring" cx="8" cy="8" r="7"/><circle class="in" cx="8" cy="8" r="3"/></svg><span data-box="40 ${50 + i * 40} 100 20">${t}</span></label>`).join("")}</fieldset>`, LOOKS + ".ring { fill: #fff; stroke: #888 } .in { fill: #fff } input:checked + svg .in { fill: #0a66c2 }"],
    ["check kept in place, hidden", `<ul role="listbox" aria-label="Sort">${["Newest", "Oldest", "Price"].map((t, i) => `<li role="option" aria-selected="${i === 0}" data-box="16 ${40 + i * 36} 200 36"><svg style="visibility:${i ? "hidden" : "visible"}" data-box="20 ${50 + i * 36} 16 16"><path d="M2 8l4 4 8-8"/></svg><span data-box="44 ${46 + i * 36} 100 20">${t}</span></li>`).join("")}</ul>`, LOOKS],
    ["pill at left percent", `<div class="seg" data-box="16 16 300 40"><span class="pill" data-box="116 18 100 36"></span>${["Day", "Week", "Month"].map((t, i) => `<button aria-pressed="${i === 1}" data-box="${16 + i * 100} 16 100 40">${t}</button>`).join("")}</div>`, LOOKS + ".seg { background: #eee; position: relative } .pill { position: absolute; background: #fff }"],
    ["round and square marks", `<h2>Service status</h2><ul>${svc(dot)}</ul>`, LOOKS + DOT + ".bad { border-radius: 0 }"],
    ["mask icons: check and cross", `<h2>Integrations</h2><ul>${svc((c, y) => `<span class="icon ${c === "ok" ? "i-check" : "i-x"}" data-box="16 ${y + 12} 16 16"></span>`)}</ul>`, LOOKS + ".icon { display: inline-block; width: 16px; height: 16px; background-color: currentColor } .i-check { color: var(--positive); -webkit-mask-image: url(check.svg); mask-image: url(check.svg) } .i-x { color: var(--negative); -webkit-mask-image: url(x.svg); mask-image: url(x.svg) }"],
    ["key as a dl", `<h2>Service status</h2><ul>${svc(dot)}</ul><dl><dt>${dot("ok", 300)}</dt><dd>Operational</dd><dt>${dot("bad", 320)}</dt><dd>Outage</dd></dl>`, LOOKS + DOT],
    ["key with the dot in a box of its own", `<h2>Service status</h2><p class="key"><span><span class="w">${dot("ok", 20)}</span>Operational</span> <span><span class="w">${dot("bad", 20)}</span>Outage</span></p><ul>${svc(dot)}</ul>`, LOOKS + DOT],
    ["word written by css", `<h2>Service status</h2><ul>${svc(dot)}</ul>`, LOOKS + DOT + "li::after { content: 'Operational' } li:nth-child(2)::after { content: 'Outage' }"],
    ["servers, retry on the failed one", `<h2>Servers</h2><ul>${li(["Atlas", "Borealis", "Cygnus"], (t, i, y) => `${dot(i === 1 ? "bad" : "ok", y)}<span data-box="40 ${y + 10} 200 20">${t}</span>${i === 1 ? `<button data-box="300 ${y} 80 32">Restart</button>` : ""}`)}</ul>`, LOOKS + DOT],
    ["subscriber movement", `<h2>Subscribers in May</h2><ul>${nums([["Start of month", "1,204"], ["New subscribers", "+52", "up"], ["Cancellations", "\u221214", "down"], ["End of month", "1,242"]])}</ul>`, LOOKS],
    ["customer movement table", `<h2>Customer movement</h2><table><thead><tr><th></th><th>Change</th></tr></thead><tbody><tr><td>New customers</td><td><span class="up">+48</span></td></tr><tr><td>Churn</td><td><span class="down">\u221212</span></td></tr></tbody></table>`, LOOKS],
    ["class count after no-shows", `<h2>Tonight's class</h2><dl><dt>Booked</dt><dd>24</dd><dt>Walk-ins</dt><dd class="up">+2</dd><dt>No-shows</dt><dd class="down">\u22123</dd><dt>Attended</dt><dd>23</dd></dl>`, LOOKS],
    ["credit score factors", `<h2>What moves your score</h2><ul>${nums([["Long account history", "+35 points", "up"], ["Low card use", "+20 points", "up"], ["Late payments", "\u221240 points", "down"]])}</ul>`, LOOKS],
    ["sign-ups still needed", `<p data-box="16 16 500 20">You need <strong class="down">5 more sign-ups</strong> by Friday to run this class.</p>`, LOOKS],
    ["revenue down", `<div data-box="16 16 200 90"><div>Revenue</div><strong>$48k</strong><span class="down">\u25bc 3%</span></div>`, LOOKS],
    ["counts taken off, under months", `<h2>Customers</h2><table><tr><th></th><th>November</th><th>December</th><th>Share</th></tr><tr><td>Cancellations</td><td class="down">-9</td><td class="down">-12</td><td>2.9%</td></tr></table>`, LOOKS],
    ["more fixed than before", `<section><h2>Bugs fixed</h2><p>48</p><p><span class="up">12 more bugs than November</span></p></section>`, LOOKS],
  ])("silent: %s", (_, html, css) => {
    expect(checks(run(html, css))).toEqual([]);
  });
});

describe("sums a page explains", () => {
  const list = (title: string, ...rows: string[]) => `<section><h2>${title}</h2><dl>${rows.map((r) => r.split("|")).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></section>`;
  const cardOf = (title: string, ...rows: string[]) => `<div class="card"><h3>${title}</h3>${rows.map((r) => r.split("|")).map(([a, b]) => `<div class="row"><span>${a}</span><span>${b}</span></div>`).join("")}</div>`;
  it.each([
    "<p>12 MB of 15 GB used, 14.9 GB left</p>",
    "<p>12 MB of 15 GB used (1%)</p>",
    "<h3>Uploading photos</h3><p>3 of 5 (48%)</p>",
    "<p>4 of 5 quizzes passed (88%)</p>",
    "<p>60 of 80 gift cards sold, 45 unused.</p>",
    "<p>8 of 10 rooms booked, 4 free until 3 pm.</p>",
    "<p>25 of 28 beds occupied, 5 free before the weekend</p>",
    list("Licences", "Licences|50", "Assigned|30", "Unused|28"),
    "<div><p>9 GB of 10 GB used</p><p>6 GB left, including 5 GB bonus</p></div>",
    "<div><p>18 of 20 days used</p><p>5 days left</p><p>3 days carried over from 2025</p></div>",
    cardOf("Best sellers this week", "Mug|$4,120", "Kettle|$3,640", "Teapot|$2,215", "Total|$11,480"),
    list("Earnings", "Today|$120", "This week|$640", "This month|$2,480", "Total|$3,980"),
    "<table><thead><tr><th>Item</th><th>Qty</th><th>Price</th></tr></thead><tbody><tr><td>Mug</td><td>2</td><td>$14</td></tr><tr><td>Kettle</td><td>1</td><td>$62</td></tr><tr><td>Teapot</td><td>1</td><td>$48</td></tr><tr><td>Filters</td><td>2</td><td>$6</td></tr><tr><td>Shipping</td><td></td><td>$8</td></tr><tr><td>Total</td><td></td><td>$158</td></tr></tbody></table>",
  ])("silent: %s", (html) => {
    expect(checks(run(html)).filter((c) => /-off$/.test(c))).toEqual([]);
  });
});

// The same mistakes in the kit's own parts and in other markup. Values are the kit's: a card pads 24, a panel 8 and 12, a compact one 4 and 8, all with a line.
describe("layout in the kit's parts and in plain boxes", () => {
  const KIT =
    ".orr-card, .orr-panel, .orr-callout, .os-sheet, .os-inset, .b { border: 1px solid rgba(0, 0, 0, 0.08); border-radius: 10px } .orr-card { padding: 24px } .orr-panel { padding: 8px 12px } .orr-panel[data-density=compact] { padding: 4px 8px } .orr-callout, .os-inset { padding: 12px 16px } .os-sheet { padding: 40px } .os-callout { border: 1px solid transparent; border-radius: 10px; padding: 20px 24px; background: rgb(239, 239, 241) } .b { padding: 16px } .w { background: rgb(240, 240, 240); border-radius: 8px; padding: 16px } .n { font-size: 28px } .orr-figure__value { font-size: 22px } .l, .orr-figure__label { font-size: 14px } .c { text-align: center } .e { text-align: end } .hd { font-weight: 600 }";
  const on = (html: string, o = {}, css = "") => {
    document.head.innerHTML = `<style>${TOKENS}${KIT}${css}</style>`;
    document.body.innerHTML = html;
    return orreryScreen(document, o).map((f) => f.check).filter((c) => /^(number-|tile-|nested|box-)/.test(c));
  };
  const PAGE = { artifact: true };
  beforeEach(() => vi.stubGlobal("innerWidth", 1280));

  const table = (head: string[], rows: string[][], cls = "") =>
    `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i ? cls : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  // A table of boxes: columns 200 wide, letters 7. `side` is where the words of a cell stand.
  type Side = "start" | "center" | "end";
  const cell = (t: string, i: number, y: number, side: Side, more = "") => {
    const w = 7 * t.length, x = i * 200;
    return `<div ${more} data-box="${x} ${y} 200 20" data-text="${side === "start" || !i ? x : side === "end" ? x + 200 - w : x + 100 - w / 2} ${w}">${t}</div>`;
  };
  const boxes = (all: string[][], side: Side, flat = false, role = false) => {
    const rows = all.map((r, y) => r.map((t, i) => cell(t, i, y * 24, side, `${y ? "" : 'class="hd"'} ${role ? `role="${y ? "cell" : "columnheader"}"` : ""}`)).join(""));
    if (flat) return `<div style="display: grid; grid-template-columns: repeat(${all[0].length}, 1fr)">${rows.join("")}</div>`;
    return `<div ${role ? 'role="table"' : ""}>${rows.map((r) => `<div ${role ? 'role="row"' : ""} style="display: grid">${r}</div>`).join("")}</div>`;
  };
  const RENT = [["Unit", "Tenant", "Rent"], ["4B", "Osei", "$1,450"], ["2A", "Lund", "$980"], ["7C", "Park", "$12,100"]];

  it("number-center: amounts in the middle of a column on an Artifact page", () => {
    const costs = [["Heat", "$4.1"], ["Lights", "$1.15"], ["Hall", "$36"]];
    expect(on(table(["Bill", "Cost"], costs, "c"), PAGE)).toEqual(["number-center"]);
    expect(on(table(["District", "Letters"], [["North", "7"], ["East", "48"], ["South", "1,302"]], "c"), PAGE)).toEqual(["number-center"]);
    expect(on(boxes([["Bill", "Cost"], ...costs], "center"), PAGE)).toEqual(["number-center"]);
    expect(on(table(["Bill", "Cost"], costs, "c"))).toEqual(["number-align"]);
  });
  it("number-center is silent: start and end, two amounts, counts a digit apart, codes, words, a plan's facts, weights in two units", () => {
    for (const [head, rows, cls] of [
      ["Cost", ["$4.10", "$131.20", "$36.80"], ""],
      ["Cost", ["$4.10", "$131.20", "$36.80"], "e"],
      ["Cost", ["$7", "$1,300"], "c"],
      ["Votes", ["7", "10", "3"], "c"],
      ["Room", ["12", "1104", "9"], "c"],
      ["Night", ["$80", "On request", "$1,120"], "c"],
      ["Basic", ["5", "10 GB", "3"], "c"],
      ["Weight", ["174 g", "1.2 kg"], "c"],
      ["When", ["May 3", "June 14", "2027"], "c"],
      ["Year", ["1890", "2004", "1970"], "c"],
      ["Cost", ["$10-20", "$100-120", "$5"], "c"],
    ] as [string, string[], string][])
      expect(on(table(["Name", head], rows.map((x, i) => ["abcd"[i], x]), cls), PAGE), `${head} ${rows}`).toEqual([]);
  });

  it("number-align: a table made of boxes, in rows, in one grid, with roles", () => {
    for (const side of ["start", "center"] as Side[]) for (const [flat, role] of [[false, false], [true, false], [false, true]]) expect(on(boxes(RENT, side, flat, role)), `${side} ${flat} ${role}`).toEqual(["number-align"]);
    expect(on(boxes(RENT, "end")), "at the end").toEqual([]);
    expect(on(boxes(RENT, "start"), PAGE), "an Artifact page starts its numbers at the start").toEqual([]);
  });
  it("number-align: a total with a merged cell does not hide the column, titles in two tiers do", () => {
    const rows = '<tr><td>Oil</td><td>Ana</td><td>$48.00</td></tr><tr><td>Pads</td><td>Rui</td><td>$1,240.00</td></tr>';
    const total = '<tr><td colspan="2">All work</td><td>$1,288.00</td></tr>';
    expect(on(`<table><thead><tr><th>Work</th><th>By</th><th>Charge</th></tr></thead><tbody>${rows}${total}</tbody></table>`)).toEqual(["number-align"]);
    expect(on(`<table><thead><tr><th rowspan="2">Name</th><th colspan="2">Ticket</th></tr><tr><th>Seat</th><th>Row</th></tr></thead><tbody><tr><td>Ada</td><td>4</td><td>12</td></tr><tr><td>Bo</td><td>31</td><td>104</td></tr></tbody></table>`)).toEqual([]);
  });
  it.each([
    ["a month", table(["Mon", "Tue", "Wed"], [["1", "2", "3"], ["8", "9", "10"], ["15", "16", "17"]], "c")],
    ["a game card with no names", table(["B", "I", "N"], [["5", "16", "31"], ["12", "2", "44"], ["1", "29", "38"]], "c")],
    ["seats", `<table><tbody>${["1", "2", "10"].map((r) => `<tr><td>${r}A</td><td>${r}B</td></tr>`).join("")}</tbody></table>`],
    ["a size chart in even steps", table(["Size", "Chest"], [["S", "88"], ["M", "96"], ["L", "104"]], "c")],
    ["how many of each, first", table(["Qty", "Item"], [["2", "Soap"], ["10", "Rope"]])],
    ["a plan's facts", table(["Feature", "Basic"], [["Seats", "5"], ["Storage", "10 GB"], ["Projects", "100"]], "c")],
    ["rows stacked on a phone", `<style>tr, td { display: block }</style>${table(["Bill", "Cost"], [["Heat", "$4.10"], ["Light", "$131.20"]])}`],
    ["boxes: settings and their values", boxes([["Variable", "Value"], ["PORT", "8080"], ["TIMEOUT", "30"], ["RETRIES", "5"]], "start")],
    ["boxes: a price list with no titles", boxes([["Starter", "Free"], ["Team", "$8"], ["Studio", "$14"], ["Company", "$120"]], "start")],
    ["boxes: facts of one thing", boxes([["Seats", "25"], ["Storage", "120 GB"], ["Price", "$1,240"], ["Users", "7"]], "start")],
    ["boxes: desks", boxes([["Name", "Seat"], ["Ada", "4"], ["Bo", "118"], ["Cy", "31"]], "start")],
    ["boxes: two rows", boxes([["Lamp", "Price"], ["Desk", "$4"], ["Hall", "$600"]], "start")],
    ["a role on something empty", '<span role="grid"></span><span role="img" aria-label="Map"></span><div style="display: grid"></div>'],
  ])("number-align is silent: %s", (_, html) => {
    expect(on(html)).toEqual([]);
  });

  const figure = (n: string, l: string, x: number, y: number) => `<div class="orr-figure" data-size="s" data-box="${x} ${y} 290 60"><div class="orr-figure__value"><span>${n}</span></div><div class="orr-figure__label">${l}</div></div>`;
  const facts = [["11", "Days open"], ["21 of 22", "Shifts filled"], ["14", "Tools repaired"], ["$212", "Donations"]];
  it("tile-grid: four of the kit's own figures, however they wrap", () => {
    expect(on(`<div class="orr-grid">${facts.map(([n, l], i) => figure(n, l, (i % 2) * 310, Math.floor(i / 2) * 80)).join("")}</div>`)).toEqual(["tile-grid"]);
    expect(on(`<div><div>${figure("11", "Days open", 0, 0)}${figure("9", "Rooms", 310, 0)}</div><div>${figure("3", "Keys lost", 0, 80)}${figure("7", "Check-ins", 310, 80)}</div></div>`)).toEqual(["tile-grid"]);
    // One under another, and two under each of two titles, they are no strip.
    expect(on(`<div>${facts.map(([n, l], i) => figure(n, l, 0, i * 80)).join("")}</div>`)).toEqual([]);
    expect(on(`<div>${[0, 310].map((x) => `<section><h2>May</h2>${figure("11", "Days open", x, 40)}${figure("9", "Rooms", x, 120)}</section>`).join("")}</div>`)).toEqual([]);
  });
  const tile = (n: string, l: string, x: number, tag = "div") => `<${tag} data-box="${x} 0 180 80"><p class="n">${n}</p><p class="l">${l}</p></${tag}>`;
  const strip = (all: string[][], tag = "div", between = "") => all.map(([n, l], i) => tile(n, l, i * 200, tag)).join(between);
  const plain = [["41", "Hives"], ["6", "Swarms"], ["220", "Jars"], ["3", "Keepers"]];
  it("tile-row: with a rule between the tiles, and as a table of one row", () => {
    expect(on(`<div>${strip(plain, "div", '<hr data-box="190 0 1 80">')}</div>`)).toEqual(["tile-row"]);
    expect(on(`<table><tbody><tr>${strip(plain, "td")}</tr></tbody></table>`)).toEqual(["tile-row"]);
    expect(on(`<table><tbody><tr>${strip([["14", "Mon"], ["15", "Tue"], ["13", "Wed"], ["15", "Thu"]], "td")}</tr></tbody></table>`)).toEqual([]);
    expect(on(`<div>${["Oak", "Elm", "Ash", "Fir"].map((n, i) => `<div data-box="${i * 200} 0 180 90"><h3>${n}</h3><p>Sleeps two, dogs are welcome here</p><p class="n">$${90 + i * 15}</p></div>`).join("")}</div>`)).toEqual([]);
  });
  it("tile-grid on an Artifact page: a title that says it, not three kinds of number side by side", () => {
    const mixed = [["58", "Saturday loans"], ["21 min", "Saturday wait"], ["$304", "Extra cost"], ["16", "Extra shifts"]];
    expect(on(`<div>${strip(mixed)}</div>`, PAGE)).toEqual([]);
    for (const title of ["Quick stats", "Key figures"]) expect(on(`<section><h2>${title}</h2><div>${strip(plain)}</div></section>`, PAGE), title).toEqual(["tile-grid"]);
    for (const title of ["The cabin at a glance", "The school in numbers"]) expect(on(`<section><h2>${title}</h2><div>${strip(plain)}</div></section>`, PAGE), title).toEqual([]);
    for (const all of [plain, [["$12", "Mug"], ["$45", "Bowl"], ["$120", "Vase"], ["$9", "Spoon"]], [["$12", "Adult"], ["$8", "Child"], ["$6", "Senior"], ["50%", "Members"]], [["12 km", "Out"], ["9 km", "Back"], ["4", "Bridges"], ["2", "Huts"]]]) expect(on(`<div>${strip(all)}</div>`, PAGE), String(all)).toEqual([]);
  });

  const part = (cls: string, inner: string, h: number, w = 600, x = 0, tag = "div", more = "") => `<${tag} class="${cls}" ${more} data-box="${x} 0 ${w} ${h}">${inner}</${tag}>`;
  const line = (t: string, w = 500, x = 0) => part("orr-panel", t, 30, w, x, "div", 'data-density="compact"');
  const inner = (t: string, w = 550, x = 0, tag = "div") => part("orr-card", `<h3>${t}</h3><div data-box="${x} 0 ${w - 50} 30">${line("Priya and Wendell, 4:00 to 7:00 PM", w - 50, x)}</div>`, 120, w, x, tag);
  it("nested-cards: a card of cards that each hold a panel one line high", () => {
    expect(on(part("orr-card", inner("Thursday") + inner("Friday"), 300))).toEqual(["nested-cards"]);
    expect(on(part("orr-card", inner("Mon", 300, 0) + inner("Tue", 300, 320) + inner("Wed", 300, 640), 300, 1000)), "three across").toEqual(["nested-cards"]);
    expect(on(part("orr-card", inner("Mon"), 300, 1184)), "as wide as the page's column").toEqual(["nested-cards"]);
    expect(on(part("orr-card", `<ul>${inner("Order one", 550, 0, "li")}${inner("Order two", 550, 0, "li")}</ul>`, 300)), "in a list").toEqual(["nested-cards"]);
  });
  it("nested-cards: filled boxes with a title count when there are two of them, each with a box", () => {
    const well = (t: string, y: number, box = part("b", "The board looks at it in June", 60, 540)) => `<div class="w" data-box="0 ${y} 570 140"><h3>${t}</h3>${box}</div>`;
    expect(on(part("b", well("Heating", 0) + well("Roof", 160), 340))).toEqual(["nested-cards"]);
    expect(on(part("b", well("Heating", 0), 340)), "one of them").toEqual([]);
    expect(on(part("b", well("Heating", 0, "") + well("Roof", 160, ""), 340)), "no box inside").toEqual([]);
    expect(on(part("b", (well("Heating", 0) + well("Roof", 160)).replaceAll("h3", "p"), 340)), "messages").toEqual([]);
    expect(on(part("b", (well("Now", 0) + well("Next", 0)).replaceAll("570", "270"), 340)), "side by side").toEqual([]);
  });
  it.each([
    ["one inset", part("orr-card", line("Card ending in 4242, expires in May"), 120)],
    ["stacked cards with an inset each", ["A", "B", "C"].map((t) => inner(t)).join("")],
    ["a chip", part("orr-card", part("orr-card", `<span class="b" style="display: flex; border-radius: 999px" data-box="0 0 500 32">Ready for pick up at noon</span>`, 100, 550), 200)],
    ["a tag narrower than its card", part("orr-card", part("orr-card", line("The one most teams pick", 180), 100, 550), 200)],
    ["a line with a button", part("orr-card", part("orr-card", line("example.com, a link to share <button>Copy</button>", 500), 100, 550), 200)],
    ["a week with one thing a day", part("b", ["Mon", "Tue", "Wed"].map((d, i) => part("b", `<h3>${d}</h3>${part("b", "9:00 Standup with Ana and Bo", 60, 250)}`, 300, 290, i * 310)).join(""), 400, 1000)],
    ["an app's own frame", part("b", part("orr-card", line("Renews on the first of May"), 120, 1100), 760, 1200)],
    ["a list in a card in a card", part("orr-card", part("orr-card", `<ul>${part("b", "Turn the soil before the frost", 60, 500, 0, "li")}</ul>`, 100, 550), 200)],
    ["an accordion", part("orr-card", part("b", part("b", "On weekdays from nine to five", 60, 500), 100, 550, 0, "details", "open"), 200)],
  ])("nested-cards is silent: %s", (_, html) => {
    vi.stubGlobal("innerHeight", 800);
    expect(on(html)).toEqual([]);
  });

  it("box-in-box: an Artifact page's surfaces three deep", () => {
    const inset = part("os-inset", "<p>We judge the trial on the whole eight weeks.</p>", 46, 470);
    const sheet = (x: string) => part("os-sheet", x, 400);
    expect(on(sheet(part("os-callout", `<h3>Nobody comes</h3>${inset}`, 130, 518)), PAGE)).toEqual(["box-in-box"]);
    expect(on(part("b", part("b", part("b", "One more of the same", 60, 500), 100, 550), 200), PAGE)).toEqual(["box-in-box"]);
    for (const html of [
      sheet(inset),
      sheet(part("os-callout", "<p>Rain</p>", 60, 518)),
      part("os-callout", inset, 130, 518),
      part("os-decisions b", `<ol><li class="os-dec">${part("os-sheet", inset, 100, 520)}</li></ol>`, 400),
      `${part("orr-card", part("orr-card", "One", 60) + part("orr-card", "Two", 60), 200)}${part("orr-card", part("orr-card", "Three", 60), 200)}`,
    ])
      expect(on(html, PAGE), html).toEqual([]);
  });

  it("a long page costs no more than its length", () => {
    const many = (f: (i: number) => string) => Array.from({ length: 1500 }, (_, i) => f(i)).join("");
    const t = performance.now();
    on(`<div>${many((i) => `<div style="display: grid"><div>${i ? `Tool ${i}` : "Tool"}</div><div>${i ? (i * 7) % 1311 : "Loans"}</div></div>`)}</div>`);
    on(part("b", many((i) => part("b", `Card number ${i}`, 60)), 9000));
    expect(performance.now() - t).toBeLessThan(20000);
  });
});

describe("figures that contradict each other on one screen", () => {
  const table = (head: string, ...rows: string[]) => `<table><thead><tr>${head.split("|").map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.split("|").map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const sec = (title: string, body: string, text = "") => `<section><div><h2>${title}</h2>${text && `<p>${text}</p>`}</div><div>${body}</div></section>`;
  const two = (rows: string[], f: (a: string, b: string, c: string) => string) => rows.map((r) => r.split("|")).map(([a, b, c]) => f(a, b, c)).join("");
  const dl = (...rows: string[]) => `<dl>${two(rows, (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>`;
  // The kit's own row: a title, a line under it, and a count at the end.
  const rows = (...r: string[]) => `<ul aria-label="Records behind this answer">${two(r, (a, b, c) => `<li><a href="/x"><span><span>${a}</span>${b && `<span>${b}</span>`}</span><span><span>${c}</span></span></a></li>`)}</ul>`;
  const fig = (v: string, label: string, change = "", since = "") => `<div class="orr-figure"><div><data>${v}</data></div><div>${label}</div>${change && `<div><span><svg></svg>${change}</span><span>${since}</span></div>`}</div>`;
  const big = (v: string, label: string) => `<div><div style="font-size:28px">${v}</div><div style="font-size:12px">${label}</div></div>`;
  const page = (...x: string[]) => `<main>${x.join("")}</main>`;
  const p = (t: string) => `<p>${t}</p>`;
  const found = (html: string) => run(html).filter((f) => /-off$|^number-clash$/.test(f.check)).map((f) => `${f.check}: ${f.detail}`);
  const april = "April was strong: 512 orders, up 6.1% on March.";

  it.each([
    // The last row says that it is all of them.
    [sec("Trips by vehicle", table("Type|Trips", "Vans|64", "Bikes|38", "Trucks|21", "All types|131")), "total-off", "come to 123"],
    [sec("Repairs in March", table("Size|Repairs", "Small|22", "Medium|31", "Large|9", "All sizes|70"), "Medium took most of the bench."), "total-off", "come to 62"],
    [sec("Bookings by room", table("Room|Bookings", "Oak|18", "Elm|25", "Birch|14", "All three|63")), "total-off", "come to 57"],
    [sec("Calls by shift", table("Shift|Calls", "Morning|112", "Afternoon|96", "Night|41", "All shifts|239")), "total-off", "come to 249"],
    [sec("Hours by day", table("Day|Hours", "Monday|8", "Tuesday|7.5", "Wednesday|8", "Thursday|6", "Friday|7", "All days|34.5")), "total-off", "come to 36.5"],
    [sec("Invoices", table("Days late|Invoices", "1 to 30|24", "31 to 60|11", "61 or more|6", "Total|45")), "total-off", "come to 41"],
    [sec("How long people waited", dl("Under 5 minutes|41", "5 to 10 minutes|28", "More than 10 minutes|12", "All patients|88")), "total-off", "come to 81"],
    // A rate in the sentence that has its counts.
    [p("We invited 320 people and 96 replied, a 45% response rate."), "share-off", "96 of 320 is 30%, not 45%"],
    [p("118 of 240 customers answered, a 62% reply rate, up from last year."), "share-off", "is 49.2%, not 62%"],
    [p("Of the 64 applicants, 48 passed, a pass rate of 85%."), "share-off", "is 75%, not 85%"],
    [p("86 of 140 households voted, or 71%."), "share-off", "is 61.4%, not 71%"],
    [p("Turnout was 58%: 1,300 of 2,600 members voted."), "share-off", "is 50%, not 58%"],
    [sec("Survey", dl("Invited|400", "Answered|120", "Response rate|42%")), "share-off", "is 30%, not 42%"],
    [sec("Campaigns", table("Campaign|Sent|Opened|Open rate", "Spring|400|100|25%", "Summer|500|150|30%", "Autumn|800|160|20%", "Winter|600|240|52%")), "share-off", "240 of 600 is 40%, as the other rows count it"],
    [sec("Sources", table("Source|Visits|Share", "Search|500|50%", "Email|250|25%", "Social|150|28%", "Direct|100|10%")), "share-off", "150 of 1,000 is 15%, as the other rows count it"],
    // Less left than there is.
    [sec("Licenses", p("31 of your 40 licenses are in use. You can add 5 more people before you need a bigger plan.")), "left-off", "leaves 9, not 5"],
    [page(p("You have used 6 of your 10 seats. 2 seats left.")), "left-off", "leaves 4, not 2"],
    [sec("Licenses", dl("Total licenses|30", "In use|18", "Available|9")), "left-off", "30 less 18 is 12"],
    [p("Your team uses 14 of 25 seats. 13 seats left."), "left-off", "leaves 11, not 13"],
    // One name, two numbers.
    [page(p("Here is how the clinic did in June."), fig("46", "Missed visits", "+9", "vs May"), sec("Look closer", rows("Missed visits|Twelve are from new patients|38", "Rota|Two gaps next week|2 open"))), "number-clash", "say how the two differ"],
    [page(sec("At a glance", big("9", "Failed payments") + big("412", "Payments")), sec("More details", dl("Failed payments|12", "Payments|412"))), "number-clash", "say how the two differ"],
    [page(fig("27", "Loads due out today"), p("Nine of the 31 have left the yard, and the rest go before 6:00 PM.")), "number-clash", "the words under it count 31"],
    [page(p(april), fig("521", "Orders", "+6.1%", "vs March")), "number-clash", april],
    [page(p(april), fig("512", "Orders", "+9.4%", "vs March")), "number-clash", april],
    [page(big("14", "Overdue invoices"), p("There are 11 overdue invoices.")), "number-clash", 'beside it says "14"'],
  ].map(([html, check, end]) => ({ html, check, end })))("$check: $html", ({ html, check, end }) => {
    const [one, ...more] = found(html);
    expect(more).toEqual([]);
    expect(one).toMatch(new RegExp(`^${check}: `));
    expect(one).toContain(end.slice(-40));
  });

  it.each([
    // Overlap, a list that is cut off, rows that are not counts of one thing.
    sec("Trips by vehicle", table("Type|Trips", "Vans|64", "Bikes|38", "Trucks|21", "All types|123")),
    sec("Visits by country", table("Country|Visits", "United States|412", "Germany|188", "France|97", "All countries|1,204")),
    sec("Issues by label", table("Label|Issues", "Bug|40", "Design|22", "Docs|9", "All labels|58")),
    sec("Orders by category", table("Category|Orders", "Books|40", "Toys|30", "Games|22", "All categories|71")),
    sec("Visitors by day", table("Day|Visitors", "Mon|120", "Tue|130", "Wed|98", "All days|240")),
    sec("Appointments by type", table("Type|Appointments", "Checkup|40", "Cleaning|62", "Surgery|4", "All types|98")),
    sec("Trips by month", table("Month|Trips", "January|12", "February|14", "March|15", "All months|45")),
    sec("Longest shifts", table("Shift|Hours", "Harvest|14", "Storm|13", "Move|12", "All shifts|48")),
    sec("Five busiest", table("Kind|Rentals", "Kayak|41", "Canoe|30", "Board|22", "Bike|8", "Helmet|6", "All kinds|109")),
    sec("Rentals", table("Kind|Rentals", "Kayak|41", "Canoe|30", "Board|22", "Bike|8", "Helmet|6", "All kinds|109")),
    sec("Machine hours", table("Machine|Hours", "Lathe|22", "Mill|31", "Press|18", "All three|72")),
    sec("Fares", table("Size|Price", "Small|$4", "Medium|$6", "Large|$8", "All three|$15")),
    sec("Wait", table("Shift|Minutes", "Morning|12", "Noon|21", "Night|6", "All shifts|14")),
    sec("Jobs by status", table("Status|Jobs", "Done|40", "Running|3", "Failed|2", "All jobs|51")),
    sec("Loans by type", table("Type|Loans", "Power tools|47", "Garden|31", "Ladders|24", "All types|118"), "Hand tools are counted from May, so they are not shown."),
    sec("Wash loads", table("Kind|Jobs", "White|14", "Color|22", "Wool|4", "All kinds|46"), "Mixed loads go under neither color."),
    sec("Loans by type", table("Type|Loans", "Power tools|47", "Garden|31", "Ladders|24", "All types|118") + p("Hand tools are new.")),
    sec("Late returns", dl("1 to 3 days|10", "4 to 7 days|8", "More than a week|11", "All late returns|29")),
    sec("Late returns", dl("1 to 3 days|10", "8 to 14 days|8", "More than 14 days|11", "All late returns|33")),
    sec("Members by age", dl("Under 18|40", "18 to 34|122", "35 or more|80", "All members|260")),
    // The rate of something else, or with some left out.
    p("212 of 548 members answered, a 39% reply rate."),
    p("212 of 548 answered, a 40% reply rate."),
    p("212 of 548 members answered, a 46% reply rate among those we could reach."),
    p("We sent 548 emails and 212 were opened, an 8% click rate."),
    p("9 of 120 failed, a 92.5% pass rate."),
    p("We asked 548 members and 212 answered, a 12% rise on last year."),
    p("30 of 90 joined, a 50% sign-up rate, if you skip the no-shows."),
    `${p("300 of 900 opened it, a 38% open rate.")}${p("Bounced addresses are left out.")}`,
    p("Nine of 36 bids won, or 40% by value."),
    sec("Survey", dl("Invited|400", "Bounced|80", "Answered|120", "Response rate|38%")),
    sec("Shops", table("Shop|Visits|Sales|Conversion rate", "A|100|10|10%", "B|200|30|15%", "C|300|60|20%", "D|150|18|18%") + p("Shop D counts returning visitors once.")),
    sec("Clinics", table("Clinic|Booked|Came|Show-up rate", "A|40|36|90%", "B|50|40|80%", "C|20|14|70%", "All clinics|110|90|80%")),
    sec("Goals", table("Goal|Saved|Target|Share", "Car|$2,000|$8,000|25%", "Trip|$900|$1,800|50%", "Roof|$600|$6,000|10%", "Fund|$5,000|$4,000|100%")),
    "<dl><div>x</div><div></div><div><dd>5%</dd></div></dl>",
    // Seats that are held, broken, or not a program's.
    sec("Seats", p("14 of your 25 seats are in use and 3 are held for invites. You can invite 8 more people.")),
    sec("Seats", `${p("14 of your 25 seats are in use. You can invite 9 more people.")}<ul><li>Sam Ortiz, invite sent Monday</li></ul>`),
    page(p("12 of your 20 seats are used. 6 seats left."), dl("Editors|12", "Admins|2")),
    p("40 of 50 tickets sold, 8 left."),
    p("Row C: 8 of 12 seats used, 3 left, one broken."),
    p("Room 4 has 20 seats. 14 are used by the choir and 4 are free."),
    p("You have used 12 of your 25 vacation days. 8 days left to plan."),
    // The same name for another time, place or part.
    page(sec("Overview", big("140", "Open tickets")), sec("My queue", dl("Open tickets|120", "First reply|2 h"))),
    page(sec("Today", fig("34", "New orders")), sec("This week", dl("New orders|40"))),
    page(sec("Overview", fig("24", "Open repairs")), sec("Details", dl("Open repairs|21", "Repairs on hold|3"))),
    page(sec("Overview", fig("24", "Open repairs")), sec("Details", dl("Open repairs|21", "Last repair|May 2") + p("Bikes from the old shed."))),
    page(sec("Overview", fig("24", "Open repairs") + fig("9", "Late repairs")), sec("Details", dl("Open repairs|21", "Late repairs|7"))),
    page(sec("Overview", fig("24", "Open repairs")), sec("Details", `<div role="tablist"><button role="tab">Shed A</button><button role="tab">Shed B</button></div>${dl("Open repairs|21")}`)),
    page(sec("Overview", fig("24", "Open repairs")), `<section aria-label="Bikes"><h2>Details</h2>${dl("Open repairs|21")}</section>`),
    page(sec("Overview", fig("$18.40", "Unit cost")), sec("Details", dl("Unit cost|$18.42"))),
    page(sec("Overview", fig("46", "Missed visits")), sec("Details", rows("Missed visits|New patients|38", "Rota||2 open"))),
    page(`<aside>${dl("Unread mail|30")}</aside>`, big("41", "Unread mail")),
    page(p(april), fig("521", "Orders", "+6.1%", "vs last April")),
    page(p("April was strong: 512 orders, up 6% on March."), fig("512", "Orders", "+6.1%", "vs March")),
    page(p("Online we had 512 orders, up 6% on March."), fig("640", "Orders", "+6%", "vs March")),
    page(fig("18", "Tools due back today"), p("Six of the 12 members we called have a tool to bring.")),
    page(fig("90", "Runners signed up"), p("We sent 75 bibs by mail. Sixty of the 75 have arrived.")),
    page(big("14", "Overdue invoices"), p("There are 3 overdue invoices over 60 days late.")),
  ])("silent: %s", (html) => {
    expect(found(html)).toEqual([]);
  });
});

// Written by a second cold reader, and neighbours of what they found. A row is "name|value|good or bad"; "x" stands for a right page, silent.
describe("values that say their own state, lines to copy, two things side by side, a reason on the page", () => {
  const css =
    ".good { color: var(--positive) } .bad { color: var(--negative) } .c { border: 1px solid rgb(220, 220, 224); padding: 16px } .n { font-size: 28px } .l { font-size: 13px } .m { font-family: ui-monospace, Menlo, monospace } td, th { text-align: center }";
  const found = (html: string) => checks(run(html, css));
  const of = (check: string, html: string) => found(html).filter((c) => c === check).length;
  const list = (rows: string) => `<ul>${rows.split("; ").map((r) => r.split("|")).map(([a, b, c]) => `<li><span>${a}</span> <span class="${c}">${b}</span></li>`).join("")}</ul>`;
  const marks = (all: string) => `<ul>${all.split(", ").map((t, i) => `<li class="${i % 2 ? "bad" : "good"}">${t}</li>`).join("")}</ul>`;
  const p = (...t: string[]) => t.map((x) => `<p>${x}</p>`).join("");

  it.each([
    "Mill Lane|3-1|good; Old Forge|0-2|bad; Eastfield|2-0|good; Castle Park|1-4|bad; Harbour|2-1|good",
    "Kitchen|5 of 5|good; Bar|3 of 5|bad; Patio|4 of 4|good; Cellar|1 of 6|bad",
    "Birds|9/10|good; Trees|4/10|bad; Rocks|8/10|good; Stars|3/10|bad",
    "auth|12/12|good; billing|9/14|bad; search|8/8|good; mail|3/7|bad",
    "Ana|1h 5m|good; Bo|4h 20m|bad; Cy|0h 40m|good; Di|5h 10m|bad",
    "Ana|1 hr 5 min|good; Bo|4 hr 20 min|bad; Cy|1 hr 40 min|good; Di|6 hr 1 min|bad",
    "Ito|7:12|good; Kay|8:31|bad; Lam|7:20|good; Moe|8:44|bad; Ned|7:25|good",
    "Lions|24:11|good; Bears|9:22|bad; Hawks|19:12|good; Seals|7:30|bad",
    "Harbor Cafe|May 3|bad; Lind Bakery|June 12|good; Mill Shop|May 9|bad; Oak Dental|June 2|good",
    "api.example|12/04/2026|bad; www.example|03/19/2027|good; mail.example|12/11/2026|bad; cdn.example|05/02/2027|good",
    "Mill Lane|W 3-1|good; Old Forge|L 0-2|bad; Eastfield|W 2-0|good; Castle Park|L 1-4|bad",
  ])("color-alone is silent: %s", (rows) => {
    expect(of("color-alone", list(rows))).toBe(0);
  });
  it("color-alone is silent: a pressure and its limit, floors in red that say how far they are", () => {
    expect(of("color-alone", p("Your doctor asked you to stay under 135/85.") + list("Monday|118/76|good; Tuesday|142/91|bad; Wednesday|121/79|good; Thursday|146/94|bad; Friday|119/78|good"))).toBe(0);
    expect(of("color-alone", `<section>${p("Floors in red are behind.")}<ul>${["3 of 9", "8 of 8", "2 of 7", "9 of 9"].map((t, i) => `<li class="${i % 2 ? "" : "bad"}">${t}</li>`).join("")}</ul></section>`)).toBe(0);
  });
  it.each(["Bay 1, Bay 2, Bay 3, Bay 4, Bay 5", "Locker 11, Locker 12, Locker 13, Locker 14", "B4, B5, B6, B7", "May 3, May 10, May 17, May 24", "11/28, 12/5, 12/12, 12/19", "24/11, 1/12, 8/12, 15/12", "8:00, 8:20, 8:45, 9:10, 9:25", "1, 2, 3, 4, 5, 6"])("color-alone: %s", (all) => {
    expect(of("color-alone", marks(all))).toBe(1);
  });

  const deep = (line: string, more = "", height = 36) => `<div class="c" data-box="0 0 600 300"><div class="c" data-box="0 0 560 160"><h3>Connect</h3><div class="c ${more}" data-box="0 0 526 ${height}">${line}</div></div></div>`;
  it.each([
    ["https://tide.example.com/join/harbor-7f2a", ""],
    ["harbor-museum.tide.page/spring-2027/visit", ""],
    ["npm install @tide/sdk --save", "m"],
    ["pip install harbor-tools --upgrade", ""],
    ["select name from boats limit 5", "m"],
    ['<span class="m">npm create tide@latest my-shop</span>', ""],
    ["Harbor House Guest 5G", ""],
  ])("nested-cards is silent: a line to copy, %s", (line, more) => {
    expect(of("nested-cards", deep(line, more)), "one line").toBe(0);
    if (!/^Harbor/.test(line)) expect(of("nested-cards", deep(line, more, 60)), "a tall one").toBe(0);
  });
  it("nested-cards: a sentence in the innermost box, with an address or a code in it too", () => {
    for (const line of ["Save your recovery codes before you travel", "See harbor.example/visit for the opening hours", 'Give the code <span class="m">9F27</span> at the desk']) expect(of("nested-cards", deep(line)), line).toBe(1);
  });

  const cards = (...all: string[][]) => `<div>${all.map((c) => `<div>${p(...c)}</div>`).join("")}</div>`;
  it.each([
    cards(["2 left", "Spin", "18 of 20 booked"], ["6 left", "Boxing", "10 of 16 booked"]),
    cards(["Seats", "18 of 25 used"], ["40 left", "Exports"]),
    cards(["12 GB left", "Phone", "116 of 128 GB used"], ["200 GB left", "Laptop", "312 of 512 GB used"]),
    cards(["Level 1", "40 of 60 taken"], ["55 free", "Level 2"]),
    cards(["Bikes", "30 of 44 rented"], ["18 of 20 booked", "Vans"], ["25 left", "Scooters"]),
    `<div>${["Friday", "180 of 200 sold", "20 left", "Saturday", "120 of 200 sold", "80 left"].map((t) => `<div>${t}</div>`).join("")}</div>`,
    `<ul><li>Spin: 18 of 20 booked</li><li>6 left: Boxing</li></ul>`,
    `<section><p>120 of 200 tickets sold</p></section><section><p>95 left</p><p>Quiz night seats</p></section>`,
    `<div>${["Yoga", "7 left"].map((t, i) => `<a href="/x"><span>${i ? t : "9 of 10 booked"}</span> <b>${i ? "Dance" : t}</b></a>`).join("")}</div>`,
  ])("left-off is silent: %s", (html) => {
    expect(of("left-off", `<main>${html}</main>`)).toBe(0);
  });
  it("left-off: one card, in a list of them too, and with a link under it", () => {
    expect(of("left-off", cards(["Spin", "14 of 20 places taken", "8 left"]))).toBe(1);
    expect(of("left-off", cards(["Pool", "7 of 10 visits used", "5 left"], ["Sauna", "1 of 5 visits used", "4 left"]))).toBe(1);
    expect(of("left-off", '<div><p>12 of 16 desks booked</p><div><p>7 left</p><a href="/book">Book a desk</a></div></div>')).toBe(1);
  });

  it.each([
    p("We emailed 548 members and 212 answered, a 46% reply rate. 87 addresses no longer work."),
    p("Of 1,200 subscribers, 480 opened it, a 44% open rate.", "110 were sent back."),
    p("Turnout was 60%: 540 of 1,000 members voted.", "100 joined after the roll closed."),
    p("We emailed 500 people and 176 replied, a 44% reply rate. 60 mails were refused, and 40 people had left."),
    p("We asked 400 members and 140 answered, a 45% reply rate.", "40 more told us by phone."),
    p("We mailed 548 members and 212 answered, a 46% reply rate.", "461 letters got there."),
    p("We asked sixty people and eighteen answered, a 45% reply rate.", "Twenty never got the letter."),
    p("9 of 12 answered (90%).", "Two are away until May."),
  ])("share-off is silent, the page gives the reason: %s", (html) => {
    expect(of("share-off", html)).toBe(0);
  });
  it("share-off: another number on the page that explains nothing", () => {
    expect(of("share-off", p("We asked 548 members and 212 answered, a 46% reply rate.", "The next one goes out on June 12."))).toBe(1);
    expect(of("share-off", p("We invited 320 people and 96 replied, a 45% response rate.", "We ran 14 workshops and saw 1,204 visitors."))).toBe(1);
  });

  const tiles = (all: string, title = "") => `<section>${title && `<h2>${title}</h2>`}<div>${all.split("; ").map((x) => x.split("=")).map(([l, n], i) => `<div data-box="${(i % 3) * 200} ${Math.floor(i / 3) * 100} 180 80"><p class="n">${n}</p><p class="l">${l}</p></div>`).join("")}</div></section>`;
  it.each([
    ["Range=80 km; Weight=18 kg; Charge time=4 h; Gears=11; Load=120 kg; Hills=15%"],
    ["Distance=10.2 km; Time=52 min; Climb=120 m; Calories=640; Heart rate=151; Steps=9,810"],
    ["Rent=$1,450; Bedrooms=2; Baths=1; Square meters=64; Floor=3; Humidity=45%"],
    ["You get=$8,000; Rate=6.1%; Months=36; A month=$244; Fee=$0; Payments a year=12"],
    ["Limit=$5,000; Back=2%; Yearly fee=$95; Lounges=1,200; Foreign fee=0%"],
    ["Pupils=412; Teachers=28; Class size=22; Go on to college=81%; Fees=$0"],
    ["Length=4 m; Weight=22 kg; Load=140 kg; Hatches=2; Price=$890", "At a glance"],
  ])("tile-grid is silent, facts of one thing: %s", (all, title = "") => {
    expect(found(tiles(all, title))).toEqual([]);
  });
  it("tile-grid: three kinds of number with no title are left alone (a spec sheet has them too)", () => {
    expect(found(tiles("Loans=364; Late fees=$88; On time=94%; Tools out=57; Repairs=14"))).toEqual([]);
    expect(found(tiles("Seen=118; Paid in=$14,200; No-shows=6%; Wait=14 min; Calls=212"))).toEqual([]);
  });

  const heat = (paint: (v: number, row: number, i: number) => string, mark = (v: number, s: string) => `<td style="${s}">${v}</td>`) =>
    `<table><thead><tr><th></th><th>Early</th><th>Late</th><th>Night</th></tr></thead><tbody>${[["Mon", 112, 96, 4], ["Tue", 98, 101, 9], ["Wed", 7, 88, 12]].map(([d, ...v], k) => `<tr><th>${d}</th>${v.map((x, i) => mark(Number(x), paint(Number(x), k, i))).join("")}</tr>`).join("")}</tbody></table>`;
  it("number-align: a heat map is read by its color, a painted column, row or best value is not one", () => {
    const shade = (v: number) => `background: rgba(20, 60, 140, ${(v / 112).toFixed(2)})`;
    expect(of("number-align", heat(shade))).toBe(0);
    expect(of("number-align", heat((v) => `background: ${v < 20 ? "rgb(239, 246, 255)" : "rgb(147, 197, 253)"}`)), "two tones").toBe(0);
    expect(of("number-align", heat(shade, (v, s) => `<td><div style="${s}">${v}</div></td>`)), "painted inside the cell").toBe(0);
    for (const paint of [() => "", (_: number, __: number, i: number) => (i ? "" : "background: rgb(250, 250, 250)"), (_: number, row: number) => `background: rgb(${200 + row}, 240, 240)`, (v: number) => (v === 112 ? "background: rgb(200, 250, 200)" : v === 4 ? "background: rgb(250, 200, 200)" : "")])
      expect(of("number-align", heat(paint)), String(paint)).toBeGreaterThan(0);
  });

  const months = `<table><thead><tr><th>Branch</th><th>Orders</th></tr></thead><tbody><tr><td>North</td><td>412</td></tr><tr><td>Creek</td><td>318</td></tr></tbody></table>`;
  it.each([
    `<h1>Branches</h1><h2>November</h2>${months}<h2>Right now</h2><p>North has 31 orders and two drivers out sick.</p>`,
    `<h1>Branches</h1><h2>October</h2>${months}<h2>This week</h2><p>Creek has 290 orders and a new manager.</p>`,
    `<h1>Branches</h1><p>Creek has 290 orders and a new manager.</p>${months.replace("<thead>", "<caption>November 2026</caption><thead>")}`,
    `<h1>Branches</h1>${months}<p>North has three orders and a call with Halden on the list for the afternoon.</p>`,
    `<h1>Branches</h1>${months}<p>North has 31 orders and two drivers out sick.</p>`,
    `<section><div class="n">0.2%</div><div>Refund rate</div></section><p>About 20% of refunds are for lost parcels, and the rest are for damage.</p>`,
    `<section><div class="n">0.9%</div><div>Return rate</div></section><p>Wrong size is behind 90% of our returns.</p>`,
    `<section><div class="n">0.6%</div><div>Error rate</div></section><p>We page someone when the error rate is over 60% for an hour.</p>`,
  ])("number-clash is silent: %s", (html) => {
    expect(of("number-clash", `<main>${html}</main>`)).toBe(0);
  });
  it("number-clash: under the page's own title, a plain heading, and a rate said of something else", () => {
    expect(of("number-clash", `<h1>November</h1><h2>Summary</h2><p>North has 389 orders and leads the rest.</p><h2>By branch</h2>${months}`)).toBe(1);
    expect(of("number-clash", `<section><div class="n">0.2%</div><div>Refund rate</div></section><p>The refund rate is 20%, the lowest since May.</p>`)).toBe(1);
    expect(of("number-clash", `<section><div class="n">0.04%</div><div>Refunds</div></section><p>Buyers asked for refunds on 4% of orders in May.</p>`)).toBe(1);
  });

  const fig = (l: string, v: string) => `<div class="orr-figure"><div>${l}</div><div class="n">${v}</div></div>`;
  const desk = (...between: string[]) => `<main><h1>Front desk</h1>${fig("Overdue tools", "14")}${between.join("")}<ul><li><span>Overdue tools</span> <span>11</span></li><li><span>Holds waiting</span> <span>9</span></li></ul></main>`;
  it("number-clash: a figure and a list under the page's own title", () => {
    expect(of("number-clash", desk("<h2>Details</h2>"))).toBe(1);
    for (const between of [["<h2>Riverside</h2>"], ["<h2>Riverside</h2>", "<h3>Details</h3>"], ["<h2>Details</h2>", "<p>Riverside branch</p>"], ["<h2>Details</h2>", '<img alt="Mara Quill" src="m.jpg">'], []]) expect(of("number-clash", desk(...between)), between.join("")).toBe(0);
  });
});

describe("what a second cold review found on ordinary pages", () => {
  const checks = (html: string, options = {}) => { document.body.innerHTML = html; return orreryScreen(document, options).map((f) => f.check); };
  it("current-mark: topic links over a front page whose first part has the name of one", () => {
    const nav = `<nav aria-label="Topics"><ul>${["News", "Sport", "Culture", "Letters"].map((n) => `<li><a href="/${n}">${n}</a></li>`).join("")}</ul></nav>`;
    expect(checks(`<main>${nav}<h2>News</h2><p>The bridge opens in May.</p><h2>Sport</h2><p>Two wins at home.</p></main>`)).toEqual([]);
    expect(checks(`<main>${nav}<h2>News</h2><p>The bridge opens in May.</p></main>`)).toEqual(["current-mark"]);
    expect(checks(`<main><h1>Blue mug</h1><nav aria-label="Popular mugs"><a href="/1">Blue mug</a><a href="/2">Red mug</a><a href="/3">Tall mug</a></nav></main>`)).toEqual([]);
  });
  it("left-off: seats to buy are not seats left", () => {
    expect(checks(`<p>4 of 5 included seats used. You can add 10 more on this plan.</p>`)).toEqual([]);
    expect(checks(`<p>5 seats. 4 are in use, and you can buy 5 more.</p>`)).toEqual([]);
  });
});
