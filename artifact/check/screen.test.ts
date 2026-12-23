// @vitest-environment jsdom
// The finished-screen checks (screen.js), each on a page with the mistake and on the nearest page without it. jsdom applies the CSS
// but lays nothing out, so a test gives the boxes it needs: data-box="left top width height" on an element, data-lines on a text.
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./screen.js";

type Finding = { check: string; selector: string; detail: string };
type Screen = ((doc: Document, o?: { phone?: boolean }) => Finding[]) & {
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
