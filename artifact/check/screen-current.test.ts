// @vitest-environment jsdom
// What is open or chosen and cannot be seen (current-mark), and texts told apart by a color alone (color-alone): the broken forms, and the
// ordinary snippets nearest to them, in other trades and markup. Many of the ordinary ones were flagged by an earlier version of the rules.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import "./screen.js";

type Finding = { check: string; selector: string; detail: string };
type Snippet = [name: string, html: string, css?: string];
const { orreryScreen } = globalThis as unknown as { orreryScreen: (doc: Document) => Finding[] };
const PAGE = "body { background: rgb(255, 255, 255); color: rgb(29, 29, 31) } :root { --positive: rgb(0, 128, 0); --negative: rgb(200, 0, 0); --caution: rgb(180, 120, 0) }";

const real = Element.prototype.getBoundingClientRect;
beforeAll(() => {
  // jsdom lays nothing out: data-box="left top width height", as in screen.test.ts.
  Element.prototype.getBoundingClientRect = function () {
    const [l, t, w, h] = (this.getAttribute("data-box") ?? "0 0 100 20").split(" ").map(Number);
    return { left: l, top: t, width: w, height: h, x: l, y: t, right: l + w, bottom: t + h } as DOMRect;
  };
  Range.prototype.getClientRects = () => [{ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }] as unknown as DOMRectList;
});
afterAll(() => {
  Element.prototype.getBoundingClientRect = real;
});
const found = ([, html, css = ""]: Snippet) => {
  document.head.innerHTML = `<style>${PAGE}${css}</style>`;
  document.title = /<title>(.*?)<\/title>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = html.replace(/<title>.*?<\/title>/, "");
  return orreryScreen(document).filter((f) => /^(current-mark|color-alone)$/.test(f.check));
};

const broken1 = ((): Snippet[] => {
  const nav = (items: string[], attrs = "", href = (n: string) => "/" + n.toLowerCase().replace(/ /g, "-")) => `<nav ${attrs}>${items.map((n) => `<a href="${href(n)}">${n}</a>`).join("")}</nav>`;
  const ink = "a, button { color: rgb(90,95,102); text-decoration: none } ";
  const pos = "color: var(--positive)";
  const neg = "color: var(--negative)";
  return [
    ["clinic sidebar, h1 exact", `<aside>${nav(["Appointments", "Patients", "Prescriptions", "Invoices"])}</aside><main><h1>Prescriptions</h1><p>12 to sign.</p></main>`, ink],
    ["shop admin, links in list, h1 'Your orders'", `<main><nav aria-label="Account"><ul><li><a href="/o">Orders</a></li><li><a href="/a">Addresses</a></li><li><a href="/w">Wishlist</a></li></ul></nav><h1>Your orders</h1></main>`, ink],
    ["settings suffix", `<main><nav aria-label="Settings"><a href="/s/n">Notifications</a><a href="/s/k">API keys</a><a href="/s/b">Billing</a></nav><h1>Billing settings</h1></main>`, ink],
    ["class says active, not styled", `<main><nav><a class="tab" href="/a">Fleet</a><a class="tab active" href="/b">Drivers</a><a class="tab" href="/c">Routes</a></nav><h1>Harbor Freight</h1></main>`, ink],
    ["data-active buttons", `<main><div role="group" aria-label="View"><button data-active="false">Board</button><button data-active="true">Timeline</button><button data-active="false">Table</button></div></main>`, ink],
    ["tabs, no aria-selected, panel shows", `<main><div role="tablist"><button role="tab" id="t1" aria-controls="p1">Notes</button><button role="tab" id="t2" aria-controls="p2">Files</button></div><div role="tabpanel" id="p1" hidden>x</div><div role="tabpanel" id="p2" aria-labelledby="t2">Three files.</div></main>`, ink],
    ["segment in hours: numbers, faint", `<div role="radiogroup" class="seg">${[2, 3, 5].map((n) => `<input class="none" type="radio" name="g" id="g${n}" ${n === 3 ? "checked" : ""}><label for="g${n}">${n}</label>`).join("")}</div>`, `.none{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)} .seg{background:rgb(240,240,242)} label{background:transparent;color:rgb(30,30,30)} input:checked + label{background:rgb(246,246,248)}`],
    ["sizes S M L pressed, no look", `<div role="group" aria-label="Size"><button aria-pressed="false">S</button><button aria-pressed="true">M</button><button aria-pressed="false">L</button></div>`, ink],
    ["segment faint fill and a shade of text", `<div class="seg" role="radiogroup" aria-label="Billing"><button role="radio" aria-checked="true">Yearly</button><button role="radio" aria-checked="false">Monthly</button></div>`, `body{background:rgb(255,255,255)} .seg{background:rgb(248,249,250)} button{background:transparent;color:rgb(55,65,81)} [aria-checked=true]{background:rgb(255,255,255);color:rgb(17,24,39)}`],
    ["segment faint fill plus invisible border", `<div class="seg" role="radiogroup" aria-label="Units"><button role="radio" aria-checked="true">Metric</button><button role="radio" aria-checked="false">Imperial</button></div>`, `body{background:rgb(255,255,255)} .seg{background:rgb(255,255,255)} button{background:transparent;border:1px solid transparent;color:rgb(17,24,39)} [aria-checked=true]{background:rgb(250,250,250);border-color:rgb(247,247,247)}`],
    ["segment faint fill plus a shadow of nothing", `<div class="seg" role="radiogroup" aria-label="Units"><button role="radio" aria-checked="true">Metric</button><button role="radio" aria-checked="false">Imperial</button></div>`, `body{background:rgb(255,255,255)} .seg{background:rgb(255,255,255)} button{background:transparent;color:rgb(17,24,39)} [aria-checked=true]{background:rgb(250,250,250);box-shadow:0 1px 2px rgba(0,0,0,0.01)}`],
    ["stepper with nothing marked", `<ol><li>Cart</li><li aria-current="step">Delivery</li><li>Payment</li></ol>`, ink],
    ["list, one of these is on screen", `<section><h2>Past surveys</h2><p>You are viewing one of these surveys.</p><ul>${["Spring", "Summer", "Autumn"].map((n, i) => `<li><a href="/${n}"><span>${n}</span><span>${120 + i * 7} answers</span></a></li>`).join("")}</ul></section>`, ink],
    ["the current one is highlighted, it is not", `<section><h2>Shifts</h2><p>Your current shift is highlighted.</p><ul>${["Early", "Late", "Night"].map((n) => `<li>${n}</li>`).join("")}</ul></section>`, ink],
    ["title tag names it", `<title>Inventory | Bramble Farm</title><main><nav aria-label="Workspace"><a href="/f">Fields</a><a href="/i">Inventory</a><a href="/c">Crew</a></nav><h1>Bramble Farm</h1></main>`, ink],
    ["names in red have not signed", `<section><h2>Trip to the coast</h2><p>Names in red have not returned their slip.</p><ul>${["Ada", "Ben", "Cho", "Dov", "Eli"].map((n, i) => `<li><span style="${i % 2 ? neg : ""}">${n}</span></li>`).join("")}</ul></section>`],
    ["red means late, chips by fill", `<section><p>Red means the parcel is late.</p><div>${["PX-201", "PX-202", "PX-203", "PX-204"].map((n, i) => `<span class="chip" style="background: ${i === 1 || i === 3 ? "rgb(254, 202, 202)" : "rgb(229, 231, 235)"}">${n}</span>`).join("")}</div></section>`],
    ["rooms in a table by legend", `<section><h2>Rooms</h2><p>Rooms shown in red are closed for repair.</p><table><tr><th>Room</th><th>Floor</th></tr>${[["Oak", 1], ["Elm", 1], ["Ash", 2], ["Fir", 2]].map(([n, f], i) => `<tr><td style="color: ${i % 2 ? "rgb(220,38,38)" : "rgb(20,20,20)"}">${n}</td><td>${f}</td></tr>`).join("")}</table></section>`],
    ["dates good and bad, no legend", `<section><h2>Bin collection</h2><ul>${["March 3", "March 10", "March 17", "March 24", "March 31"].map((n, i) => `<li style="${i === 1 || i === 3 ? neg : pos}">${n}</li>`).join("")}</ul></section>`],
    ["times good and bad", `<section><h2>Tuesday at the barber</h2><div>${["9:00", "9:30", "10:00", "10:30", "11:00", "11:30"].map((n, i) => `<button style="${[1, 2, 4].includes(i) ? neg : pos}">${n}</button>`).join("")}</div></section>`],
    ["calendar cells by fill", `<table><caption>June</caption>${[1, 8, 15].map((d) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<td style="background: var(--${(d * 3 + k * k) % 5 < 2 ? "negative" : "positive"})">${d + k}</td>`).join("")}</tr>`).join("")}</table>`],
    ["green sessions have space", `<section><p>Sessions in green still have places.</p><ul>${["Clay", "Print", "Dye", "Weave"].map((n, i) => `<li><b style="${i === 2 || i === 0 ? pos : ""}">${n}</b></li>`).join("")}</ul></section>`],
    ["amber is waiting; S2", `<div><p>Amber: waiting for parts. Everything else is ready.</p><ul>${["Van 3", "Van 4", "Van 7", "Van 9"].map((n, i) => `<li><span style="${i === 2 || i === 0 ? "color: rgb(180,83,9)" : ""}">${n}</span></li>`).join("")}</ul></div>`],
    ["marked in red", `<div><ul>${["Mon 2", "Tue 3", "Wed 4", "Thu 5", "Fri 6"].map((n, i) => `<li><span style="${i === 1 || i === 3 ? "color: #dc2626" : ""}">${n}</span></li>`).join("")}</ul><p>Closed days are marked in red.</p></div>`],
    ["table of amounts by color", `<table><tr><th>Stall</th><th>Result</th></tr>${[["Bread", "412"], ["Honey", "396"], ["Cheese", "388"], ["Plants", "120"], ["Books", "240"]].map(([n, v], i) => `<tr><td>${n}</td><td style="text-align:right;${i % 2 ? pos : neg}">${v}</td></tr>`).join("")}</table>`],
    ["tabs by class, heading below", `<main><h1>Riverside Pool</h1><div class="tabs"><button>Lanes</button><button>Lessons</button><button>Parties</button></div><h2>Lessons</h2><p>Six groups this term.</p></main>`, ink],
  ];
})();

const broken2 = ((): Snippet[] => {
  const q = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const R = "color: var(--negative)";
  const G = "color: var(--positive)";
  const L = (n: string[], c = "") => n.map((x) => `<a class="${c}" href="/${x.toLowerCase()}">${x}</a>`).join("");
  return [
    ["nav with icons, same style", `<aside><nav>${["Bookings", "Guests", "Rates"].map((n, i) => `<a href="/${i}"><svg><path d="M${i}" style="fill:none;stroke:currentColor"></path></svg>${n}</a>`).join("")}</nav></aside><main><h1>Rates</h1></main>`, q],
    ["tabs as links under title", `<main><h1>Oak Street clinic</h1><nav aria-label="Clinic">${L(["Overview", "Staff", "Hours"])}</nav><h2>Staff</h2><p>Six nurses.</p></main>`, q],
    ["aria-selected but only 1% shade", `<div role="tablist"><button role="tab" aria-selected="true">Staff</button><button role="tab" aria-selected="false">Hours</button></div>`, q + "[aria-selected=true]{color:rgb(70,80,94)}"],
    ["list outside nav, current, faint", `<ul>${["Ana", "Bo", "Cy"].map((n, i) => `<li><a ${i ? "" : 'aria-current="true"'} href="/${n}">${n}</a></li>`).join("")}</ul>`, q + "[aria-current]{background:rgb(251,251,252)}"],
    ["selected plan is highlighted, cards", `<section><h2>Plans</h2><p>Your current plan is highlighted below.</p><div class="plans"><div><h3>Free</h3></div><div><h3>Team</h3></div><div><h3>Studio</h3></div></div></section>`, q],
    ["red dates are full", `<section><p>Red dates are full.</p><div><span>Mar 1</span><span style="${R}">Mar 8</span><span>Mar 15</span><span style="${R}">Mar 22</span></div></section>`],
    ["If a name is red", `<section><p>If a name is red, that person still owes for the bus.</p><ul>${["Ivo", "Kay", "Lin", "Moe"].map((n, i) => `<li style="${i % 2 ? R : ""}">${n}</li>`).join("")}</ul></section>`],
    ["green ones, red ones", `<section><p>The green ones are ready to collect, the red ones are not.</p><ul>${["Kiln 1", "Kiln 2", "Kiln 3"].map((n, i) => `<li style="${i === 1 ? R : G}">${n}</li>`).join("")}</ul></section>`],
    ["key: green = in, red = out", `<section><p>Green = in, red = out</p><ul>${["Ivo", "Kay", "Lin", "Moe"].map((n, i) => `<li style="${i % 2 ? R : G}">${n}</li>`).join("")}</ul></section>`],
    ["we show the missing ones in red", `<section><p>We show missing keys in red.</p><ul>${["Shed", "Gate", "Office", "Van"].map((n, i) => `<li style="${i % 2 ? R : ""}">${n}</li>`).join("")}</ul></section>`],
    ["low stock in red, number column", `<section><p>Items in red are out of stock.</p><table><tr><th>Item</th><th>Shelf</th></tr>${[["Rope", "B2"], ["Tarp", "A1"], ["Hook", "B2"], ["Peg", "A1"], ["Mat", "C3"], ["Axe", "C3"]].map(([a, b], i) => `<tr><td><a href="/${a}" style="${[0, 3, 4].includes(i) ? R : ""}">${a}</a></td><td>${b}</td></tr>`).join("")}</table></section>`],
    ["tides, no legend, tds", `<table><tr><th>Day</th><th>Ferry</th></tr>${[["Mon", "7:10"], ["Tue", "7:40"], ["Wed", "8:05"], ["Thu", "8:30"], ["Fri", "9:00"]].map(([d, t], i) => `<tr><td>${d}</td><td style="${i % 2 ? R : G}">${t}</td></tr>`).join("")}</table>`],
    ["due dates colored in table with names", `<table><tr><th>Tool</th><th>Due</th></tr>${[["Drill", "Dec 9"], ["Saw", "Dec 2"], ["Sander", "Dec 4"], ["Ladder", "Dec 11"], ["Level", "Dec 3"]].map(([d, t], i) => `<tr><td>${d}</td><td style="${i % 2 ? R : G}">${t}</td></tr>`).join("")}</table>`],
    ["codes in green or red no legend", `<ul>${["A-10", "A-11", "A-12", "A-13", "A-14"].map((n, i) => `<li style="${i % 2 ? R : G}">${n}</li>`).join("")}</ul>`],
    ["month grid, red days booked, legend", `<section><p>Days in red are booked.</p><table>${[1, 8, 15, 22].map((d) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<td style="${(d * 2 + k * k) % 5 < 2 ? R : ""}">${d + k}</td>`).join("")}</tr>`).join("")}</table></section>`],
    ["legend after, em dash", `<section><ul>${["Boat 1", "Boat 2", "Boat 3", "Boat 4"].map((n, i) => `<li style="${i % 2 ? R : ""}">${n}</li>`).join("")}</ul><p>Red — not safe to take out</p></section>`],
    ["legend with items as chips in different markup", `<section><p>Dates in red still need a driver.</p><p><span>Jan 3</span> <span class="r">Jan 10</span> <span>Jan 17</span> <span class="r">Jan 24</span></p></section>`, ".r{color:rgb(200,0,0)}"],
  ];
})();

const broken3 = ((): Snippet[] => {
  const R = "color: var(--negative)";
  const G = "color: var(--positive)";
  const U = (n: string[], f: (i: number) => string) => `<ul>${n.map((x, i) => `<li style="${f(i)}">${x}</li>`).join("")}</ul>`;
  return [
    ["green is free, red is taken", `<div><p>Green is free, red is taken.</p>${U(["Desk 1", "Desk 2", "Desk 3", "Desk 4"], (i) => (i % 2 ? R : G))}</div>`],
    ["dates marked red", `<div><p>Dates marked red still need a cook.</p>${U(["July 4", "July 11", "July 18", "July 25"], (i) => ([1, 3].includes(i) ? R : ""))}</div>`],
    ["names in red owe", `<div>${U(["Ana Ruiz", "Bo Lind", "Cy Marsh"], (i) => (i === 1 ? R : ""))}<p>Members shown in red have not paid.</p></div>`],
    ["bays, no legend", U(["Bay 1", "Bay 2", "Bay 3", "Bay 4", "Bay 5", "Bay 6"], (i) => ([1, 2, 4].includes(i) ? R : G))],
  ];
})();

const ordinary1 = ((): Snippet[] => {
  const ink = "a, button { color: rgb(90,95,102); text-decoration: none } ";
  const pos = "color: var(--positive)";
  const neg = "color: var(--negative)";
  const links = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/ /g, "-")}">${x}</a>`).join("");
  const li = (n: string[], f: (i: number) => string = () => "") => n.map((x, i) => `<li style="${f(i)}">${x}</li>`).join("");
  return [
    ["landing header", `<header><nav>${links(["Product", "Pricing", "Docs"])}</nav></header><main><h1>Pricing</h1></main>`, ink],
    ["landing top nav no header", `<nav>${links(["Product", "Pricing", "Docs"])}</nav><main><h1>Pricing</h1></main>`, ink],
    ["footer", `<main><h1>About</h1></main><footer><nav>${links(["About", "Jobs", "Press"])}</nav></footer>`, ink],
    ["breadcrumb plain nav with slashes", `<main><nav><a href="/">Home</a> / <a href="/t">Tools</a> / <a href="/t/s">Saws</a></nav><h1>Saws</h1></main>`, ink],
    ["breadcrumb by css", `<main><nav>${links(["Home", "Tools", "Saws"])}</nav><h1>Saws</h1></main>`, ink + `nav a + a::before { content: "›" }`],
    ["sidebar marked by fill, aria forgotten", `<aside><nav><a href="/a">Inbox</a><a href="/b" class="on">Reports</a><a href="/c">Team</a></nav></aside><main><h1>Reports</h1></main>`, ink + ".on { background: rgb(230,230,230) }"],
    ["sidebar page not in it", `<aside><nav>${links(["Inbox", "Reports", "Team"])}</nav></aside><main><h1>Invoice 1042</h1></main>`, ink],
    ["on this page", `<main><nav aria-label="On this page"><a href="#install">Install</a><a href="#use">Use</a><a href="#faq">FAQ</a></nav><h1>Install</h1><h2 id="install">Install</h2><h2 id="use">Use</h2><h2 id="faq">FAQ</h2></main>`, ink],
    ["related guides", `<main><h1>Returns policy</h1><nav aria-label="Related">${links(["Shipping", "Refunds", "Warranty"])}</nav></main>`, ink],
    ["hub", `<main><h1>Account settings</h1><nav aria-label="Settings">${links(["Profile", "Security", "Notifications"])}</nav></main>`, ink],
    ["prev next", `<main><h1>Day two</h1><nav><a href="/1">Day one</a><a href="/3">Day three</a></nav></main>`, ink],
    ["tabs fine underline", `<div role="tablist"><button role="tab" aria-selected="true">Day</button><button role="tab" aria-selected="false">Week</button></div>`, "[aria-selected=true]{border-bottom:2px solid black}"],
    ["gray segment with white and shadow", `<div class="s" role="radiogroup"><button role="radio" aria-checked="true">Day</button><button role="radio" aria-checked="false">Week</button></div>`, "body{background:#fff}.s{background:rgb(244,244,245)}button{background:transparent;color:rgb(82,82,91)}[aria-checked=true]{background:rgb(255,255,255);color:rgb(24,24,27);box-shadow:0 1px 2px rgba(0,0,0,0.05)}"],
    ["gray segment white no shadow", `<div class="s" role="radiogroup"><button role="radio" aria-checked="true">Day</button><button role="radio" aria-checked="false">Week</button></div>`, "body{background:#fff}.s{background:rgb(238,238,240)}button{background:transparent;color:rgb(20,20,20)}[aria-checked=true]{background:rgb(255,255,255)}"],
    ["segment by weight", `<div role="radiogroup"><button role="radio" aria-checked="true">Day</button><button role="radio" aria-checked="false">Week</button></div>`, "button{font-weight:400}[aria-checked=true]{font-weight:600}"],
    ["text muted to ink choice", `<div role="radiogroup"><button role="radio" aria-checked="true">Day</button><button role="radio" aria-checked="false">Week</button></div>`, "button{color:rgb(113,113,122)}[aria-checked=true]{color:rgb(24,24,27)}"],
    ["text gray-600 to 900 choice", `<div role="radiogroup"><button role="radio" aria-checked="true">Day</button><button role="radio" aria-checked="false">Week</button></div>`, "button{color:rgb(75,85,99)}[aria-checked=true]{color:rgb(17,24,39)}"],
    ["rating out of 5 numerals", `<div role="radiogroup" aria-label="Score">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${n === 3}" style="background:${n <= 3 ? "gold" : "white"}">${n}</button>`).join("")}</div>`],
    ["stepper with done ticks", `<ol><li>✓ Cart</li><li aria-current="step"><b>Delivery</b></li><li>Payment</li></ol>`],
    ["stepper said above", `<p>Step 2 of 3: Delivery</p><ol><li>Cart</li><li aria-current="step">Delivery</li><li>Payment</li></ol>`],
    ["showing one of these, row marked", `<section><p>You are viewing one of these.</p><ul><li style="background:rgb(230,230,230)">Spring</li><li>Summer</li><li>Autumn</li></ul></section>`],
    ["showing one, word in the row", `<section><p>You are viewing one of these.</p><ul><li>Spring <em>Open</em></li><li>Summer</li><li>Autumn</li></ul></section>`],
    ["current is highlighted, and is", `<section><p>The current week is highlighted.</p><ul><li>Week 1</li><li style="font-weight:700">Week 2</li><li>Week 3</li></ul></section>`],
    ["changes are highlighted in the diff", `<section><p>Changes are highlighted.</p><ul>${li(["Name", "Email", "Phone"])}</ul></section>`],
    ["choose one of these", `<section><p>Choose one of these to continue.</p><ul>${["Card", "Bank", "Cash"].map((n) => `<li><button>${n}</button></li>`).join("")}</ul></section>`],
    ["required in red with star", `<form><p>Fields in red are required.</p><ul><li style="${neg}">Name *</li><li>Phone</li><li style="${neg}">Email *</li><li>Fax</li></ul></form>`],
    ["red list with words", `<section><p>Dates in red are full.</p><ul>${["April 4", "April 11", "April 18", "April 25"].map((n, i) => `<li style="${i % 2 ? neg : ""}">${n} ${i % 2 ? "Full" : "Open"}</li>`).join("")}</ul></section>`],
    ["red list with title", `<section><p>Dates in red are full.</p><ul>${["April 4", "April 11", "April 18", "April 25"].map((n, i) => `<li style="${i % 2 ? neg : ""}" title="${n}, ${i % 2 ? "Full" : "Open"}">${n}</li>`).join("")}</ul></section>`],
    ["red list struck too", `<section><p>Dates in red are full.</p><ul>${["April 4", "April 11", "April 18", "April 25"].map((n, i) => `<li style="${i % 2 ? neg + ";text-decoration:line-through" : ""}">${n}</li>`).join("")}</ul></section>`],
    ["red list hidden word", `<section><p>Names in red have not replied.</p><ul>${["Ada", "Ben", "Cho", "Dov"].map((n, i) => `<li><span style="${i % 2 ? neg : ""}">${n}</span><span class="none">${i % 2 ? "no reply" : "replied"}</span></li>`).join("")}</ul></section>`, ".none{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}"],
    ["press the red button", `<section><p>Press the red button to stop the belt.</p><ul>${li(["Belt one", "Belt two", "Belt three"], (i) => (i === 1 ? neg : ""))}</ul></section>`],
    ["paint colors", `<section><p>The bike comes in red, green and blue.</p><ul>${["Red", "Green", "Blue"].map((n) => `<li style="color:${n}">${n}</li>`).join("")}</ul></section>`],
    ["status words colored", `<ul>${["Paid", "Failed", "Paid", "Paid"].map((n) => `<li style="${n === "Paid" ? pos : neg}">${n}</li>`).join("")}</ul>`],
    ["amounts with signs", `<ul>${["+12", "-4", "+9", "-30"].map((n) => `<li style="${n[0] === "+" ? pos : neg}">${n}</li>`).join("")}</ul>`],
    ["ping by threshold", `<ul>${["12 ms", "410 ms", "31 ms", "520 ms", "18 ms"].map((n) => `<li style="${parseInt(n) < 100 ? pos : neg}">${n}</li>`).join("")}</ul>`],
    ["scores by threshold in a table", `<table><tr><th>Pupil</th><th>Score</th></tr>${[["Ada", 82], ["Ben", 41], ["Cho", 77], ["Dov", 38], ["Eli", 90]].map(([n, v]) => `<tr><td>${n}</td><td style="${v > 50 ? pos : neg}">${v}</td></tr>`).join("")}</table>`],
    ["temperature band", `<ul>${["36.6", "39.1", "36.9", "34.2", "37.0"].map((n) => `<li style="${n > 36 && n < 38 ? pos : neg}">${n}</li>`).join("")}</ul>`],
    ["due dates past in red", `<ul>${["Dec 2", "Dec 9", "Jan 4", "Jan 11"].map((n, i) => `<li style="${i < 2 ? neg : pos}">${n}</li>`).join("")}</ul>`],
    ["actual vs target", `<table><tr><th>Team</th><th>Actual</th><th>Target</th></tr>${[["A", 94, 90], ["B", 88, 95], ["C", 70, 60], ["D", 91, 99], ["E", 62, 60]].map(([n, a, t]) => `<tr><td>${n}</td><td style="${a >= t ? pos : neg}">${a}</td><td>${t}</td></tr>`).join("")}</table>`],
    ["lab results with range", `<table><tr><th>Test</th><th>Value</th><th>Range</th></tr>${[["Iron", 14, "10 to 30"], ["Zinc", 5, "8 to 12"], ["B12", 300, "200 to 900"], ["Folate", 2, "4 to 20"]].map(([n, a, t], i) => `<tr><td>${n}</td><td style="${i % 2 ? neg : pos}">${a}</td><td>${t}</td></tr>`).join("")}</table>`],
    ["times with icons", `<ul>${["9:00", "9:30", "10:00", "10:30"].map((n, i) => `<li style="${i % 2 ? neg : pos}"><svg><path d="${i % 2 ? "M1 1" : "M2 2"}"></path></svg>${n}</li>`).join("")}</ul>`],
    ["slots taken are disabled", `<div>${["9:00", "9:30", "10:00", "10:30"].map((n, i) => `<button ${i % 2 ? "disabled" : ""} style="${i % 2 ? neg : pos}">${n}</button>`).join("")}</div>`],
    ["slots with aria label", `<div>${["9:00", "9:30", "10:00", "10:30"].map((n, i) => `<button aria-label="${n}, ${i % 2 ? "taken" : "free"}" style="${i % 2 ? neg : pos}">${n}</button>`).join("")}</div>`],
    ["blue categories", `<ul>${li(["April 4", "April 11", "April 18", "April 25"], (i) => (i % 2 ? "color:rgb(37,99,235)" : ""))}</ul>`],
    ["sundays in red calendar", `<table>${[1, 8, 15].map((d) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<td style="${k === 6 ? neg : ""}">${d + k}</td>`).join("")}</tr>`).join("")}</table>`],
    ["active users list", `<ul><li class="active">Ana</li><li>Ben</li><li>Cho</li></ul>`],
    ["quick actions and a heading", `<main><div class="actions"><button>Export</button><button>Share</button><button>History</button></div><h2>History</h2></main>`, ink],
    ["class active with a rail drawn", `<main><nav style="position:relative" data-box="0 0 200 90"><a data-box="8 0 180 30" href="/a">Fleet</a><a data-box="8 30 180 30" class="active" href="/b">Drivers</a><a data-box="8 60 180 30" href="/c">Routes</a><i data-box="0 32 3 26"></i></nav></main>`, ink],
    ["tablist inside a loading panel", `<div role="tablist"><button role="tab">Day</button><button role="tab">Week</button></div>`, ink],
    ["pagination", `<main><h1>Orders</h1><nav aria-label="Pages"><a href="?p=1">1</a><a href="?p=2" aria-current="page" style="font-weight:700">2</a><a href="?p=3">3</a></nav></main>`],
    ["language names", `<main><h1>English</h1><ul><li><a href="/en">English</a></li><li><a href="/fr">Français</a></li><li><a href="/de">Deutsch</a></li></ul></main>`, ink],
  ];
})();

const ordinary2 = ((): Snippet[] => {
  const link = "a { color: rgb(37,99,235); text-decoration: underline } ";
  const quiet = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const A = (names: string[], pre = "/") => names.map((x) => `<a href="${pre}${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const LI = (names: string[], st: (i: number) => string = () => "") => names.map((x, i) => `<li style="${st(i)}">${x}</li>`).join("");
  return [
    ["recipe page: tags with one like the title", `<main><h1>Soup</h1><p>Forty soups.</p><aside><h2>Kinds of dish</h2><nav aria-label="Kinds of dish">${A(["Bread", "Salad", "Stew", "Cake"])}</nav></aside></main>`, link],
    ["account hub, cards", `<main><h1>Your account</h1><nav aria-label="Your account"><ul><li><a href="/orders">Orders</a></li><li><a href="/addresses">Addresses</a></li><li><a href="/payments">Payments</a></li></ul></nav></main>`, link],
    ["sidebar, current is plain text", `<aside><nav><ul><li><a href="/a">Beds</a></li><li><strong>Wards</strong></li><li><a href="/c">Staff</a></li><li><a href="/d">Rota</a></li></ul></nav></aside><main><h1>Wards</h1></main>`, quiet],
    ["newspaper sections in header", `<header role="banner"><nav aria-label="Sections">${A(["World", "Sport", "Science"])}</nav></header><main><h1>Sport</h1></main>`, quiet],
    ["trip pages with a count badge on current", `<main><nav><a href="/t">Trips</a><a href="/s">Saved <b>3</b></a><a href="/p">Points</a></nav><h1>Saved</h1></main>`, quiet],
    ["category page: See also", `<main><h1>Lamps</h1><aside><h2>See also</h2><nav>${A(["Shades", "Bulbs", "Lamps", "Cables"])}</nav></aside></main>`, link],
    ["sidebar with a pill behind current", `<aside><nav style="position:relative" data-box="0 0 220 120"><span data-box="4 42 212 36" style="background:rgb(238,240,244);position:absolute"></span><a data-box="8 4 200 32" href="/a">Runs</a><a data-box="8 44 200 32" href="/b">Models</a><a data-box="8 84 200 32" href="/c">Keys</a></nav></aside><main><h1>Models</h1></main>`, quiet],
    ["tabs, data-state active, white pill", `<div role="tablist" class="tl"><button role="tab" data-state="active">Plan</button><button role="tab" data-state="inactive">Usage</button></div>`, quiet + ".tl{background:rgb(241,241,243)} [data-state=active]{background:white;color:rgb(17,24,39)}"],
    ["segmented buttons that jump", `<div class="segments"><button>Zoom in</button><button>Zoom out</button><button>Fit</button></div><h2>Floor plan</h2>`, quiet],
    ["order tracking with step heading", `<h2>On its way</h2><ol><li>Packed</li><li aria-current="step">On its way</li><li>Delivered</li></ol>`],
    ["size buttons, chosen inverted", `<div role="radiogroup" aria-label="Size">${["XS", "S", "M", "L"].map((n) => `<button role="radio" aria-checked="${n === "M"}">${n}</button>`).join("")}</div>`, quiet + "[aria-checked=true]{background:rgb(29,29,31);color:white}"],
    ["guests picker, chosen by ring", `<div role="radiogroup" aria-label="Guests">${[1, 2, 3, 4].map((n) => `<button role="radio" aria-checked="${n === 2}">${n}</button>`).join("")}</div>`, quiet + "[aria-checked=true]{outline:2px solid rgb(29,29,31)}"],
    ["pain 0 to 10, value beside", `<p>Pain now: 4</p><div role="radiogroup" aria-label="Pain">${[2, 3, 4, 5, 6].map((n) => `<button role="radio" aria-checked="${n === 4}">${n}</button>`).join("")}</div>`, quiet],
    ["chips pale blue", `<div role="group"><button aria-pressed="true">Quiet</button><button aria-pressed="false">Window</button></div>`, quiet + "[aria-pressed=true]{background:rgb(239,246,255);color:rgb(29,78,216)}"],
    ["tabs in dark, soft gray", `<div class="d" role="tablist"><button role="tab" aria-selected="true">Logs</button><button role="tab" aria-selected="false">Env</button></div>`, "body{background:rgb(9,9,11)} .d{background:rgb(39,39,42)} button{background:transparent;color:rgb(161,161,170)} [aria-selected=true]{background:rgb(9,9,11);color:rgb(250,250,250)}"],
    ["option highlighted light gray", `<ul role="listbox"><li role="option" aria-selected="true">Rome</li><li role="option" aria-selected="false">Oslo</li><li role="option" aria-selected="false">Bern</li></ul>`, "ul{background:white}[aria-selected=true]{background:rgb(243,244,246)}"],
    ["you are looking at one, choice said", `<section><h2>Statements</h2><p>You are looking at March.</p><ul>${LI(["January", "February", "March"])}</ul></section>`],
    ["default is marked with a star", `<section><p>The default printer is marked with a star.</p><ul>${LI(["Desk ★", "Hall", "Attic"])}</ul></section>`],
    ["today is highlighted, by ring", `<section><p>Today is highlighted.</p><ul><li>Mon</li><li style="outline:2px solid black">Tue</li><li>Wed</li></ul></section>`],
    ["your seat is outlined on the map", `<section><p>Your current seat is outlined.</p><svg><rect></rect></svg><ul>${LI(["Aisle", "Window", "Exit row"])}</ul></section>`],
    ["traffic light plan with headings", `<section><p>Green means go ahead.</p><h3 style="${G}">Paint</h3><p>Start on Monday.</p><h3 style="${R}">Roof</h3><p>Wait for the survey.</p></section>`],
    ["links in blue, some done", `<section><p>Words in blue are links.</p><ul><li><a href="/a" style="color:rgb(37,99,235);text-decoration:underline">Tides</a></li><li>Moon</li><li>Wind</li></ul></section>`],
    ["bank statement with minus", `<table><tr><th>Date</th><th>Shop</th><th>Amount</th></tr>${[["May 1", "Baker", "-4.20"], ["May 2", "Pay", "+900.00"], ["May 3", "Bus", "-2.10"], ["May 4", "Refund", "+14.00"]].map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td style="${r[2][0] === "+" ? G : R}">${r[2]}</td></tr>`).join("")}</table>`],
    ["bank statement in and out columns", `<table><tr><th>Shop</th><th>In</th><th>Out</th></tr>${[["Baker", "", "4.20"], ["Pay", "900.00", ""], ["Bus", "", "2.10"], ["Refund", "14.00", ""]].map((r) => `<tr><td>${r[0]}</td><td style="${G}">${r[1]}</td><td style="${R}">${r[2]}</td></tr>`).join("")}</table>`],
    ["changelog added and removed", `<ul>${LI(["Added export", "Removed fax", "Added search", "Removed pager"], (i) => (i % 2 ? R : G))}</ul>`],
    ["blood pressure by limit", `<table><tr><th>Day</th><th>Upper</th></tr>${[["Mon", 118], ["Tue", 151], ["Wed", 121], ["Thu", 148], ["Fri", 119]].map(([d, v]) => `<tr><td>${d}</td><td style="${v > 140 ? R : G}">${v}</td></tr>`).join("")}</table>`],
    ["home and away goals", `<table><tr><th>Match</th><th>For</th><th>Against</th></tr>${[["Reds", 3, 1], ["Blues", 0, 2], ["Whites", 2, 2], ["Greens", 1, 4]].map(([a, b, c]) => `<tr><td>${a}</td><td style="${b > c ? G : R}">${b}</td><td>${c}</td></tr>`).join("")}</table>`],
    ["attendance with absent word in sr", `<ul>${["Ada", "Ben", "Cyd", "Dee"].map((n, i) => `<li style="${i % 2 ? R : G}">${n}<span class="none"> ${i % 2 ? "absent" : "present"}</span></li>`).join("")}</ul>`, ".none{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}"],
    ["names in red, cross drawn by css", `<section><p>Names in red have left.</p><ul>${["Ada", "Ben", "Cyd", "Dee"].map((n, i) => `<li class="${i % 2 ? "x" : ""}">${n}</li>`).join("")}</ul></section>`, `.x{${"color: rgb(200,0,0)"}} .x::after{content:" (left)"}`],
    ["dates in red are holidays, name beside", `<section><p>Dates in red are bank holidays.</p><table>${[["May 1", "Labour Day", 1], ["May 4", "", 0], ["May 5", "", 0], ["May 8", "Victory Day", 1]].map(([d, n, r]) => `<tr><td style="${r ? "color:rgb(200,0,0)" : ""}">${d}</td><td>${n}</td></tr>`).join("")}</table></section>`],
    ["rows in amber are waiting, status column", `<section><p>Rows in amber are waiting.</p><table><tr><th>Job</th><th>State</th></tr>${[["Gate", "Waiting"], ["Roof", "Done"], ["Pump", "Waiting"], ["Wall", "Done"]].map(([a, b]) => `<tr style="background:${b === "Done" ? "white" : "rgb(254,243,199)"}"><td>${a}</td><td>${b}</td></tr>`).join("")}</table></section>`],
    ["overdue in red, sorted by date", `<section><p>Dates in red are overdue.</p><ul>${LI(["June 1", "June 3", "June 9", "June 20"], (i) => (i < 2 ? R : ""))}</ul></section>`],
    ["budget lines, over in red, two numbers", `<section><p>Amounts in red are over budget.</p><table><tr><th>Item</th><th>Spent</th><th>Budget</th></tr>${[["Food", 40, 50], ["Rent", 90, 80], ["Bus", 10, 20], ["Fun", 33, 30]].map(([a, b, c]) => `<tr><td>${a}</td><td style="${b > c ? R : ""}">${b}</td><td>${c}</td></tr>`).join("")}</table></section>`],
    ["color swatches as product options", `<section><p>Shoes in red are on sale.</p><ul>${["Red", "Navy", "Olive"].map((n) => `<li><button aria-label="${n}" style="background:${n}"></button> ${n}</li>`).join("")}</ul></section>`],
    ["seat map with key and letters", `<section><p>Seats in red are taken.</p><div>${["1A", "1B", "1C", "1D"].map((n, i) => `<button ${i % 2 ? "disabled" : ""} style="${i % 2 ? "background:rgb(254,202,202)" : ""}">${n}</button>`).join("")}</div></section>`],
  ];
})();

const ordinary3 = ((): Snippet[] => {
  const q = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(37,99,235); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</table>`;
  return [
    ["sidebar sub items only under the open one", `<aside><nav><ul><li><a href="/a">Crops</a></li><li><a href="/b">Fields</a><ul><li><a href="/b/1">North field</a></li><li><a href="/b/2">South field</a></li></ul></li><li><a href="/c">Barns</a></li></ul></nav></aside><main><h1>Fields</h1></main>`, q],
    ["title with site first", `<title>Bramble Farm | Home</title><main><nav>${L(["Bramble Farm", "Shop", "Visit"])}</nav><h1>Open day</h1></main>`, u],
    ["accordion active header", `<div class="acc"><button class="active" aria-expanded="true">Care</button><p>Wash cold.</p><button aria-expanded="false">Fit</button><button aria-expanded="false">Returns</button></div>`, q],
    ["row of buttons, active is the spinner", `<div><button data-state="closed">File</button><button data-state="closed">Edit</button></div>`, q],
    ["tabs in a code doc: npm yarn", `<div class="tabs"><button class="active">npm</button><button>yarn</button></div>`, q + ".active{color:rgb(17,24,39);font-weight:500;border-bottom:2px solid}"],
    ["segment white with hairline ring in pale track", `<div class="s" role="radiogroup"><button role="radio" aria-checked="true">Mine</button><button role="radio" aria-checked="false">All</button></div>`, ".s{background:rgb(249,250,251)}button{background:transparent;color:rgb(55,65,81)}[aria-checked=true]{background:white;box-shadow:0 0 0 1px rgba(0,0,0,0.08)}"],
    ["you are watching one of the best", `<section><p>You are watching one of the oldest looms.</p>${U(["Warp", "Weft", "Heddle"])}</section>`],
    ["selected winner in words", `<section><p>The selected entry is highlighted.</p>${U(["Harbor at noon", "Winner: The mill", "Two geese"])}</section>`],
    ["your current plan, button differs", `<section><p>Your current plan is highlighted.</p><ul>${["Free", "Team", "Studio"].map((n, i) => `<li>${n} <button>${i === 1 ? "Manage" : "Choose"}</button></li>`).join("")}</ul></section>`],
    ["one of these is shown at random", `<section><p>One of these is shown at random to each visitor.</p>${U(["Blue banner", "Short banner", "No banner"])}</section>`],
    ["flag colors", `<section><p>Red means stop swimming. Yellow means swim with care.</p>${U(["Red flag", "Yellow flag", "No flag"], (i) => ["color:rgb(200,0,0)", "color:rgb(180,120,0)", ""][i])}</section>`],
    ["tracked changes", `<section><p>Text in red is new.</p>${U(["We open at nine.", "<ins style='color:rgb(200,0,0)'>We close at six.</ins>", "Dogs are welcome."])}</section>`],
    ["red date also bold", `<section><p>Dates in red are booked.</p>${U(["May 1", "May 8", "May 15", "May 22"], (i) => (i % 2 ? R + ";font-weight:700" : ""))}</section>`],
    ["red names with a lock icon", `<section><p>Rooms in red are locked.</p><ul>${["Oak", "Elm", "Ash", "Fir"].map((n, i) => `<li style="${i % 2 ? R : ""}">${i % 2 ? "<svg><path d='M1'></path></svg>" : ""}${n}</li>`).join("")}</ul></section>`],
    ["low numbers in red", `<section><p>Counts in red are below ten.</p>${T(["Part", "Count"], [["Bolt", "4"], ["Nut", "40"], ["Pin", "7"], ["Cap", "22"]], (i, k) => (k && i % 2 === 0 ? R : ""))}</section>`],
    ["low stock names, count beside", `<section><p>Parts in red are running low.</p>${T(["Part", "Count"], [["Bolt", "4"], ["Nut", "40"], ["Pin", "7"], ["Cap", "22"]], (i, k) => (!k && i % 2 === 0 ? R : ""))}</section>`],
    ["late trains, minutes beside", `${T(["Train", "Time", "Delay"], [["Oxford", "9:04", "0 min"], ["Bath", "9:12", "14 min"], ["York", "9:15", "0 min"], ["Hull", "9:31", "8 min"], ["Ely", "9:40", "0 min"]], (i, k) => (k === 1 ? (i % 2 ? R : G) : ""))}`],
    ["planned and real times", `${T(["Stop", "Planned", "Real"], [["Oxford", "9:04", "9:04"], ["Bath", "9:12", "9:20"], ["York", "9:15", "9:15"], ["Hull", "9:31", "9:44"]], (i, k) => (k === 2 ? (i % 2 ? R : G) : ""))}`],
    ["shift swaps, person column blank", `<section><p>Shifts in red need someone.</p>${T(["Shift", "Who"], [["Mon early", "Ana"], ["Mon late", ""], ["Tue early", "Bo"], ["Tue late", ""]], (i, k) => (!k && i % 2 ? R : ""))}</section>`],
    ["shift swaps, person column says nobody", `<section><p>Shifts in red need someone.</p>${T(["Shift", "Who"], [["Mon early", "Ana"], ["Mon late", "Nobody"], ["Tue early", "Bo"], ["Tue late", "Nobody"]], (i, k) => (!k && i % 2 ? R : ""))}</section>`],
    ["yes and no answers", `${T(["Question", "Answer"], [["Fed?", "Yes"], ["Bitten?", "No"], ["Chipped?", "Yes"], ["Insured?", "No"]], (i, k) => (k ? (i % 2 ? R : G) : ""))}`],
    ["net per month in brackets", `${U(["$410", "($96)", "$388", "($120)", "$30"], (i) => (i % 2 ? R : G))}`],
    ["weekday header with Sunday red", `<table><tr>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<td style="${d === "Sun" ? R : ""}">${d}</td>`).join("")}</tr><tr>${[1, 2, 3, 4, 5, 6, 7].map((d) => `<td style="${d === 7 ? R : ""}">${d}</td>`).join("")}</tr></table>`],
    ["holiday dates in red with names in a list", `<section><p>Days in red are holidays.</p><ul><li><b style="${R}">May 1</b> Labour Day</li><li><b>May 2</b> Early shift</li><li><b>May 3</b> Late shift</li><li><b style="${R}">May 8</b> Victory Day</li></ul></section>`],
    ["poker hands", `<ul>${["K♥", "Q♠", "J♦", "10♣"].map((n, i) => `<li style="color:${i % 2 ? "rgb(20,20,20)" : "rgb(200,0,0)"}">${n}</li>`).join("")}</ul>`],
    ["swim lanes, open in green, closed crossed", `<section><p>Lanes in green are open.</p>${U(["Lane 1", "Lane 2", "Lane 3", "Lane 4"], (i) => (i % 2 ? "text-decoration:line-through" : G))}</section>`],
    ["versions, latest in green", `${U(["v2.4", "v2.3", "v2.2", "v1.9"], (i) => (i ? "" : G))}`],
  ];
})();

const ordinary4 = ((): Snippet[] => {
  const q = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(37,99,235); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</table>`;
  return [
    ["help article, popular topics", `<main><h1>Refunds</h1><p>How they work.</p><nav aria-label="Popular topics">${L(["Refunds for trips", "Vouchers", "Seats"])}</nav></main>`, u],
    ["sidebar, current item disabled look", `<aside><nav>${["Boats", "Parts", "Crew"].map((n, i) => `<a href="/${n}" ${i === 1 ? 'aria-disabled="true" style="opacity:0.5"' : ""}>${n}</a>`).join("")}</nav></aside><main><h1>Parts</h1></main>`, q],
    ["episode page lists seasons", `<main><h1>Season two</h1><nav aria-label="Seasons"><a href="/1">Season one</a><a href="/2" class="on"><b>Season two</b></a><a href="/3">Season three</a></nav></main>`, u],
    ["tag buttons, active set in ink", `<div class="tags"><button class="tag">Oak</button><button class="tag tag--active">Pine</button><button class="tag">Birch</button></div>`, q + ".tag{border:1px solid rgb(209,213,219)}.tag--active{border-color:rgb(17,24,39);color:rgb(17,24,39)}"],
    ["tabs where panel heading differs", `<div class="tabs"><button>Dine in</button><button>Take out</button></div><h3>Dinner</h3>`, q],
    ["tablist by roving tabindex, look applied", `<div role="tablist"><button role="tab" tabindex="0" aria-controls="a" style="font-weight:600">Raw</button><button role="tab" tabindex="-1" aria-controls="b">Table</button></div><div id="a" role="tabpanel">x</div><div id="b" role="tabpanel" hidden>y</div>`, q],
    ["all panels open (print view)", `<div role="tablist"><button role="tab" aria-controls="a">Raw</button><button role="tab" aria-controls="b">Table</button></div><div id="a" role="tabpanel">x</div><div id="b" role="tabpanel">y</div>`, q],
    ["steps, current first and title says so", `<h1>Read</h1><ol>${["Read", "Sign", "Send"].map((n, i) => `<li ${i === 0 ? 'aria-current="step"' : ""}>${n}</li>`).join("")}</ol>`],
    ["hidden radios with a soft green", `<fieldset><legend>Milk</legend>${["Oat", "Cow", "None"].map((n, i) => `<input class="none" id="m${i}" type="radio" name="m" ${i ? "" : "checked"}><label for="m${i}">${n}</label>`).join("")}</fieldset>`, ".none{position:absolute;opacity:0}input:checked+label{background:rgb(240,253,244)}"],
    ["party size numbers with soft gray fill", `<div role="radiogroup">${[1, 2, 3, 4].map((n) => `<button role="radio" aria-checked="${n === 2}">${n}</button>`).join("")}</div>`, q + "[aria-checked=true]{background:rgb(238,240,243)}"],
    ["text slate 500 to slate 800", `<div role="tablist"><button role="tab" aria-selected="true">Rain</button><button role="tab" aria-selected="false">Wind</button></div>`, "button{color:rgb(100,116,139);background:transparent}[aria-selected=true]{color:rgb(15,23,42)}"],
    ["one of the oldest", `<section><p>This page is one of the most read.</p>${U(["Tides", "Moons", "Winds"])}</section>`],
    ["the current price is shown in bold", `<section><p>The current price is shown in bold.</p><p>Was $40, now <b>$32</b></p></section>`],
    ["what changed is outlined", `<section><p>Every open door is marked.</p>${U(["North", "South", "East"])}</section>`],
    ["litmus", `<section><p>Red means acid and blue means base.</p>${T(["Liquid", "Paper", "pH"], [["Lemon", "Red", "2"], ["Soap", "Blue", "9"], ["Vinegar", "Red", "3"]])}</section>`],
    ["cable colors", `<section><p>The green wire is earth.</p>${U(["Live", "Neutral", "Earth"], (i) => (i === 2 ? "color:rgb(21,128,61)" : ""))}</section>`],
    ["leaf color", `<section><h2>When to pick</h2><p>Red is ripe.</p>${U(["June", "July", "August"])}</section>`],
    ["edited lines, red and struck", `<section><p>Lines in red were cut.</p>${U(["One", "<s style='color:rgb(200,0,0)'>Two</s>", "Three"])}</section>`],
    ["team shirts", `<section><p>Players in red are on the home side.</p>${T(["Player", "Side"], [["Ito", "Home"], ["Kay", "Away"], ["Lam", "Home"], ["Moe", "Away"]], (i, k) => (!k && i % 2 === 0 ? "color:rgb(200,0,0)" : ""))}</section>`],
    ["bins, days repeat", `<section><p>Red is for glass.</p>${T(["Day", "Bin"], [["Mon", "Glass"], ["Tue", "Paper"], ["Wed", "Glass"]], (i, k) => (k && i !== 1 ? "color:rgb(200,0,0)" : ""))}</section>`],
    ["pass marks", T(["Paper", "Mark"], [["Maths", "71"], ["Art", "38"], ["Latin", "66"], ["Music", "29"], ["Drama", "80"]], (i, k) => (k ? (i % 2 ? R : G) : ""))],
    ["credit and debit labels", U(["Credit 40", "Debit 12", "Credit 9", "Debit 80"], (i) => (i % 2 ? R : G))],
    ["times with taken struck", `<div>${["8:00", "8:20", "8:40", "9:00", "9:20"].map((n, i) => `<button style="${i % 2 ? R + ";text-decoration:line-through" : G}">${n}</button>`).join("")}</div>`],
    ["times under two headings", `<section><h3>Free</h3>${U(["8:00", "8:40", "9:20"], () => G)}<h3>Taken</h3>${U(["8:20", "9:00", "9:40"], () => R)}</section>`],
    ["sorted by free then taken", U(["Bay 1", "Bay 4", "Bay 6", "Bay 2", "Bay 3"], (i) => (i > 2 ? R : G))],
    ["heat map numbers", `<table>${[[1, 9, 2], [8, 1, 9], [2, 7, 1]].map((r) => `<tr>${r.map((v) => `<td style="background:var(--${v > 5 ? "negative" : "positive"})">${v}</td>`).join("")}</tr>`).join("")}</table>`],
    ["bus lines with their own colors", `<ul>${["Line 1", "Line 2", "Line 3", "Line 4"].map((n, i) => `<li><b style="background:${["rgb(200,0,0)", "rgb(0,100,200)", "rgb(0,128,0)", "rgb(150,90,0)"][i]};color:white">${n}</b></li>`).join("")}</ul>`],
    ["vocabulary: gender colors with article", `<section><p>Words in blue are masculine.</p>${U(["der Hund", "die Katze", "der Baum", "die Maus"], (i) => (i % 2 ? "" : "color:rgb(37,99,235)"))}</section>`],
    ["syntax words", `<pre><span style="${R}">if</span> <span>x</span> <span style="${G}">"a"</span> <span>y</span></pre>`],
  ];
})();

const ordinary5 = ((): Snippet[] => {
  const q = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const D = "color: rgb(200,0,0)";
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</table>`;
  return [
    ["parking garage: spaces left by level", T(["Level", "Free"], [["P1", "0"], ["P2", "41"], ["P3", "0"], ["P4", "88"], ["P5", "12"]], (i, k) => (k ? (i === 0 || i === 2 ? R : G) : ""))],
    ["hotel nights with prices, cheap green dear red", `<table>${[["Fri 4", "$90"], ["Sat 5", "$160"], ["Sun 6", "$84"], ["Mon 7", "$71"], ["Tue 8", "$149"]].map(([d, p], i) => `<tr><td>${d}</td><td style="${i === 1 || i === 4 ? R : G}">${p}</td></tr>`).join("")}</table>`],
    ["ages with limits", U(["Age 12", "Age 31", "Age 9", "Age 44", "Age 15"], (i) => (i % 2 ? G : R))],
    ["uv index band", U(["2", "9", "3", "11", "1", "8"], (i) => (i % 2 ? R : G))],
    ["room code with status chip", `<ul>${["A-1", "A-2", "A-3", "A-4"].map((n, i) => `<li><span style="${i % 2 ? R : G}">${n}</span> <span>${i % 2 ? "Busy" : "Free"}</span></li>`).join("")}</ul>`],
    ["bank holidays, only one red date", U(["May 1", "May 2", "May 3", "May 4"], (i) => (i ? "" : D))],
    ["due dates, soonest red then black", `<section><p>Tasks</p>${U(["May 1", "May 2", "May 30", "June 4"], (i) => (i < 2 ? R : ""))}</section>`],
    ["legend, aria-label on item", `<section><p>Red means closed.</p><ul>${["Pool", "Gym", "Sauna", "Bar"].map((n, i) => `<li aria-label="${n}, ${i % 2 ? "closed" : "open"}" style="${i % 2 ? D : ""}">${n}</li>`).join("")}</ul></section>`],
    ["legend, opening hours beside show it", `<section><p>Shops in red are closed today.</p>${T(["Shop", "Hours"], [["Mill", "9 to 5"], ["Quay", "Closed"], ["Fort", "9 to 6"], ["Pier", "Closed until May"]], (i, k) => (!k && i % 2 ? D : ""))}</section>`],
    ["legend, note beside", `<section><p>Shops in red are closed today.</p>${T(["Shop", "Note"], [["Mill", ""], ["Quay", "Back on Friday"], ["Fort", ""], ["Pier", "Roof repair"]], (i, k) => (!k && i % 2 ? D : ""))}</section>`],
    ["legend, italics too", `<section><p>Names in red are guests.</p>${U(["Ada", "Ben", "Cy", "Dee"], (i) => (i % 2 ? D + ";font-style:italic" : ""))}</section>`],
    ["groups by headings in legend section", `<section><p>Teams in green are through.</p><h3>Through</h3>${U(["Lea", "Exe"], () => G)}<h3>Out</h3>${U(["Wye", "Dee"], () => "")}</section>`],
    ["ranking by order", `<section><p>Teams in green go up.</p><ol>${["Lea", "Exe", "Wye", "Dee"].map((n, i) => `<li style="${i < 2 ? G : ""}">${n} <span>${40 - i * 5} pts</span></li>`).join("")}</ol></section>`],
    ["wizard buttons, back and next", `<div class="tabs-footer"><button>Back</button><button>Next</button></div><h2>Next</h2>`, q],
    ["active tab by ::after line", `<div class="tabs"><button class="active">Lyrics</button><button>Credits</button></div>`, q + ".active::after{content:'';display:block;height:2px;background:rgb(20,20,20)}"],
    ["one active filter named near", `<div><p>Showing: Sent</p><div><button>All</button><button class="active">Sent</button><button>Draft</button></div></div>`, q],
    ["segment in dark, zinc 800 on zinc 900", `<div class="s" role="radiogroup"><button role="radio" aria-checked="true">Hot</button><button role="radio" aria-checked="false">New</button></div>`, "body{background:rgb(9,9,11)}.s{background:rgb(24,24,27)}button{background:transparent;color:rgb(161,161,170)}[aria-checked=true]{background:rgb(39,39,42);color:rgb(250,250,250)}"],
    ["pill with gray 50 and medium weight", `<nav><a href="/a" aria-current="page">Hot</a><a href="/b">New</a><a href="/c">Top</a></nav>`, "a{color:rgb(75,85,99);font-weight:400;text-decoration:none}a[aria-current]{background:rgb(249,250,251);color:rgb(17,24,39);font-weight:500}"],
    ["pill with gray 50 and ink text", `<nav><a href="/a" aria-current="page">Hot</a><a href="/b">New</a><a href="/c">Top</a></nav>`, "a{color:rgb(75,85,99);text-decoration:none}a[aria-current]{background:rgb(249,250,251);color:rgb(17,24,39)}"],
    ["steps with aria, disc colors", `<ol>${["Scan", "Weigh", "Pay"].map((n, i) => `<li ${i === 1 ? 'aria-current="step"' : ""}><span data-box="0 0 12 12" style="background:${i < 2 ? "rgb(20,20,20)" : "rgb(220,220,224)"};border-radius:6px"></span>${n}</li>`).join("")}</ol>`],
    ["you are listening to one of these, and a bar shows", `<section><p>You are listening to one of these.</p><ul><li>Reel</li><li>Jig <progress value="3" max="9"></progress></li><li>Air</li></ul></section>`],
    ["you are viewing one of 12 shown elsewhere", `<section><p>You are viewing one of 12 photos.</p>${U(["Lens: 35 mm", "Taken in May", "By Ona"])}</section>`],
    ["the open door is marked on site", `<section><p>The open door is marked.</p>${U(["Bring boots", "Bring gloves", "Ring the bell"])}</section>`],
    ["guests over capacity", T(["Room", "Guests", "Beds"], [["Oak", "4", "4"], ["Elm", "5", "4"], ["Ash", "2", "2"], ["Fir", "3", "2"]], (i, k) => (k === 1 ? (i % 2 ? R : G) : ""))],
    ["water readings with the safe limit in text", `<section><p>Anything over 5 is unsafe.</p>${U(["4.1", "6.2", "3.8", "7.7", "2.0"], (i) => (i % 2 ? R : G))}</section>`],
  ];
})();

const ordinary6 = ((): Snippet[] => {
  const q = "a, button { color: rgb(82,82,91); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(29,78,216); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const D = "color: rgb(185,28,28)";
  const V = "color: rgb(21,128,61)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const Q = (n: string[], on: number) => `<div role="radiogroup">${n.map((x, i) => `<button role="radio" aria-checked="${i === on}">${x}</button>`).join("")}</div>`;
  return [
    ["ferry times, cancelled in words", U(["7:10", "7:40 cancelled", "8:10", "8:40 cancelled", "9:10"], (i) => (i % 2 ? R : G))],
    ["blood sugar with meal beside", T(["Meal", "Reading"], [["Breakfast", "5.1"], ["Lunch", "8.9"], ["Dinner", "5.8"], ["Late", "9.4"]], (i, k) => (k ? (i % 2 ? R : G) : ""))],
    ["matrix of percent, heat", `<table>${[["12%", "80%"], ["75%", "9%"], ["20%", "91%"]].map((r) => `<tr>${r.map((v) => `<td style="${parseInt(v) > 50 ? G : R}">${v}</td>`).join("")}</tr>`).join("")}</table>`],
    ["exam dates, two groups by color of house", U(["June 1", "June 2", "June 3", "June 4"], (i) => ["color:rgb(29,78,216)", "color:rgb(126,34,206)"][i % 2])],
    ["seats left, sold out in red with 0", T(["Date", "Left"], [["May 3", "0"], ["May 4", "14"], ["May 5", "0"], ["May 6", "9"]], (i, k) => (k ? (i % 2 ? G : R) : ""))],
    ["dates and seats left, date colored", T(["Date", "Left"], [["May 3", "0"], ["May 4", "14"], ["May 5", "0"], ["May 6", "9"]], (i, k) => (k ? "" : i % 2 ? G : R))],
    ["loan dates with returned word", T(["Out", "Back"], [["May 3", "May 9"], ["May 4", "Not yet"], ["May 5", "May 6"], ["May 6", "Not yet"]], (i, k) => (k ? "" : i % 2 ? R : G))],
    ["lottery balls", U(["4", "19", "23", "31", "40"], (i) => `background:rgb(${40 * i},90,${200 - 30 * i});color:white`)],
    ["diff stat", `<ul>${["12", "4", "30", "9"].map((n, i) => `<li><span style="${G}">+${n}</span> <span style="${R}">\u2212${i}</span></li>`).join("")}</ul>`],
    ["legend: red means hot, tap signs say", `<section><p>Red means hot.</p>${U(["Hot tap", "Cold tap", "Drinking tap"], (i) => (i ? "" : D))}</section>`],
    ["legend: green rows are paid, check in a cell", `<section><p>Rows in green are paid.</p>${T(["Bill", "Paid"], [["Gas", "✓"], ["Water", ""], ["Rent", "✓"], ["Phone", ""]], (i, k) => (!k && i % 2 === 0 ? V : ""))}</section>`],
    ["legend: checkbox in each row", `<section><p>Items in green are packed.</p><ul>${["Tent", "Stove", "Rope", "Map"].map((n, i) => `<li><input type="checkbox" ${i % 2 ? "checked" : ""} aria-label="${n}"><span style="${i % 2 ? V : ""}">${n}</span></li>`).join("")}</ul></section>`],
    ["legend: overdue books, dates beside", `<section><p>Books in red are overdue.</p>${T(["Book", "Due"], [["Dune", "May 1"], ["Emma", "June 9"], ["Ulysses", "May 3"], ["Middlemarch", "June 2"]], (i, k) => (!k && i % 2 === 0 ? D : ""))}</section>`],
    ["legend: prices in green are members only, tag", `<section><p>Prices in green are for members.</p>${T(["Cut", "Price"], [["Trim", "$20 members"], ["Wash", "$12"], ["Color", "$60 members"], ["Shave", "$18"]], (i, k) => (k && i % 2 === 0 ? V : ""))}</section>`],
    ["days in red are Sundays", `<section><p>Dates in red are Sundays.</p>${U(["Sun, May 3", "Mon, May 4", "Tue, May 5", "Sun, May 10"], (i) => (i % 3 ? "" : D))}</section>`],
    ["heart rate zones", `<section><p>Red is zone five.</p>${U(["Zone 1", "Zone 2", "Zone 3", "Zone 4", "Zone 5"], (i) => `color:${["rgb(110,110,115)", "rgb(29,78,216)", "rgb(21,128,61)", "rgb(180,83,9)", "rgb(185,28,28)"][i]}`)}</section>`],
    ["club page, current in caps", `<main><h1>Fixtures</h1><nav aria-label="Club"><a href="/n">News</a><a href="/f" style="text-transform:uppercase">Fixtures</a><a href="/t">Table</a></nav></main>`, q],
    ["club page, current with a tint on li", `<main><h1>Fixtures</h1><nav aria-label="Club"><ul><li><a href="/n">News</a></li><li style="background:rgb(236,253,245)"><a href="/f">Fixtures</a></li><li><a href="/t">Table</a></li></ul></nav></main>`, q],
    ["sidebar with only two links", `<aside><nav>${L(["Berths", "Tides"])}</nav></aside><main><h1>Tides</h1></main>`, q],
    ["nav, current one has no link and same look by tag", `<main><h1>Tides</h1><nav><a href="/b">Berths</a><b>Tides</b><a href="/f">Fuel</a><a href="/c">Crew</a></nav></main>`, q],
    ["cookbook: chapter nav with h2 of the dish", `<main><h1>Cookbook</h1><nav aria-label="Chapters">${L(["Bread", "Soup", "Fish"])}</nav><h2>Dish of the day</h2><h3>Soup</h3></main>`, u],
    ["bootstrap tabs", `<ul class="nav nav-tabs"><li class="nav-item"><a class="nav-link active" href="/a">Home</a></li><li class="nav-item"><a class="nav-link" href="/b">Profile</a></li></ul>`, q + ".nav-link{border:1px solid transparent}.nav-link.active{border-color:rgb(222,226,230);background:white;color:rgb(73,80,87)}"],
    ["radix tabs", `<div role="tablist" class="rt"><button role="tab" aria-selected="true" data-state="active">Account</button><button role="tab" aria-selected="false" data-state="inactive">Password</button></div>`, q + ".rt{background:rgb(244,244,245)}[data-state=active]{background:rgb(255,255,255);color:rgb(9,9,11);box-shadow:rgba(0,0,0,0.1) 0 1px 3px}"],
    ["segment: chosen drops its fill, others gray", Q(["Rent", "Buy"], 0), "button{color:rgb(20,20,20);background:rgb(232,232,237)}[aria-checked=true]{background:transparent}"],
    ["hour picker, chosen in larger type", Q(["1", "2", "4"], 1), q + "[aria-checked=true]{font-size:20px}"],
    ["font picker each in own face", `<div role="radiogroup">${["Serif", "Sans", "Mono"].map((n, i) => `<button role="radio" aria-checked="${i === 0}" style="font-family:${n}">${n}</button>`).join("")}</div>`, q],
    ["your current level is highlighted, bar beside", `<section><p>Your current level is highlighted.</p><ul style="position:relative"><li>Bronze</li><li>Silver</li><li>Gold</li><li aria-hidden="true" style="position:absolute;background:rgb(254,240,138)" data-box="0 20 100 20"></li></ul></section>`],
    ["one of these is selected each week", `<section><p>One of these is selected each week.</p>${U(["Ana", "Bo", "Cy"])}</section>`],
    ["one of the two is shown, sentence names it", `<section><p>One of the two maps is shown: the old harbor.</p>${U(["Old harbor", "New harbor"])}</section>`],
    ["steps, all done", `<ol><li>✓ Boil</li><li>✓ Simmer</li><li aria-current="step">✓ Rest</li></ol>`],
  ];
})();

const ordinary7 = ((): Snippet[] => {
  const q = "a, button { color: rgb(82,82,91); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(29,78,216); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const D = "color: rgb(185,28,28)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const Q = (n: string[], on: number) => `<div role="radiogroup">${n.map((x, i) => `<button role="radio" aria-checked="${i === on}">${x}</button>`).join("")}</div>`;
  const S = (p: string, h: string) => `<section><p>${p}</p>${h}</section>`;
  return [
    ["warehouse bays with goods in next cell", T(["Bay", "Holds"], [["Bay 1", ""], ["Bay 2", "Rope"], ["Bay 3", ""], ["Bay 4", "Tar"], ["Bay 5", ""]], (i, k) => (k ? "" : i % 2 ? R : G))],
    ["tables in a café with party names", T(["Table", "Party"], [["Table 1", "Free"], ["Table 2", "Ruiz, 4"], ["Table 3", "Free"], ["Table 4", "Lind, 2"], ["Table 5", "Free"]], (i, k) => (k ? "" : i % 2 ? R : G))],
    ["dose times, hidden text", `<ul>${["8:00", "12:00", "16:00", "20:00", "22:00"].map((n, i) => `<li style="${i % 2 ? R : G}">${n} <span class="h">${i % 2 ? "missed" : "taken"}</span></li>`).join("")}</ul>`, ".h{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}"],
    ["dose times as details", `<ul>${["8:00", "12:00", "16:00", "20:00", "22:00"].map((n, i) => `<li><details><summary style="${i % 2 ? R : G}">${n}</summary>${i % 2 ? "Missed" : "Taken"}</details></li>`).join("")}</ul>`],
    ["dates that open a page, colored links", `<ul>${["May 1", "May 8", "May 15", "May 22", "May 29"].map((n, i) => `<li><a href="/${i}" aria-describedby="d${i % 2}" style="${i % 2 ? R : G}">${n}</a></li>`).join("")}</ul><p id="d0">Has places</p><p id="d1">Is full</p>`],
    ["temperatures day and night", T(["Day", "High", "Low"], [["Mon", "21", "11"], ["Tue", "19", "9"], ["Wed", "24", "13"], ["Thu", "18", "8"]], (i, k) => (k === 1 ? R : k === 2 ? G : ""))],
    ["order book rows, bids then asks", U(["101.2", "101.1", "101.0", "100.9", "100.8", "100.7"], (i) => (i < 3 ? R : G))],
    ["laps against best, with delta", T(["Lap", "Time", "Gap"], [["1", "1:32", "+0.4"], ["2", "1:31", "-0.2"], ["3", "1:33", "+0.9"], ["4", "1:30", "-0.8"]], (i, k) => (k === 1 ? (i % 2 ? G : R) : ""))],
    ["legend, struck by css class", S("Seats in red are gone.", `<div>${["A1", "A2", "A3", "A4"].map((n, i) => `<span class="${i % 2 ? "x" : "o"}">${n}</span>`).join("")}</div>`), `.x{${D};text-decoration:line-through}`],
    ["legend, dashed border", S("Seats in red are gone.", U(["A1", "A2", "A3", "A4"], (i) => (i % 2 ? D + ";border:1px dashed" : "border:1px solid")))],
    ["legend, brackets", S("Shoots in red are off.", U(["Dawn", "(Noon)", "Dusk", "(Night)"], (i) => (i % 2 ? D : "")))],
    ["legend, hint in title attr of the child", S("Shoots in red are off.", `<ul>${["Dawn", "Noon", "Dusk", "Night"].map((n, i) => `<li><span title="${i % 2 ? "Off" : "On"}" style="${i % 2 ? D : ""}">${n}</span></li>`).join("")}</ul>`)],
    ["legend: failing stores, one share column", S("Stores in red are under target.", T(["Store", "Of target"], [["Lea", "110%"], ["Exe", "71%"], ["Wye", "104%"], ["Dee", "88%"]], (i, k) => (!k && i % 2 ? D : "")))],
    ["button help", S("Red means recording.", `<div><button style="${D}">Stop</button><button>Pause</button><button>Save</button></div>`), "button{background:transparent}"],
    ["band page: records", `<main><h1>The Lathes</h1><nav aria-label="Records">${L(["First Cut", "Lathes", "Swarf"])}</nav></main>`, u + "nav a:nth-child(2){font-style:italic}"],
    ["settings page, ink only, no aria", `<main><nav aria-label="Settings"><a href="/a">Profile</a><a href="/b" class="here">Alerts</a><a href="/c">Plan</a></nav><h1>Alerts</h1></main>`, q + ".here{color:rgb(24,24,27)}"],
    ["tablist, panel of the first, first underlined with no aria", `<div role="tablist"><button role="tab" aria-controls="x1" style="text-decoration:underline">Hot</button><button role="tab" aria-controls="x2">New</button></div><div id="x1">Hot stuff</div><div id="x2" hidden></div>`, q],
    ["button group of actions, one is current user", `<div><button class="user current">Ana <small>you</small></button><button class="user">Bo</button><button class="user">Cy</button></div>`, q],
    ["chosen by shadow alone, tailwind", Q(["Slow", "Fast"], 1), q + "[aria-checked=true]{box-shadow:0 1px 2px 0 rgba(0,0,0,0.05)}"],
    ["chosen by a gradient", Q(["Slow", "Fast"], 1), q + "[aria-checked=true]{background-image:linear-gradient(white,gray)}"],
    ["steps, current heavier disc by css counter", `<ol class="s"><li>Load</li><li aria-current="step">Check</li><li>Send</li></ol>`, ".s li::before{content:'';width:8px;height:8px;background:rgb(200,200,205)}.s li[aria-current]::before{background:rgb(24,24,27)}"],
    ["steps, current said in the heading over it", `<section><h3>Now: Check</h3><ol><li>Load</li><li aria-current="step">Check</li><li>Send</li></ol></section>`],
    ["the current rate is highlighted on the graph", S("The current rate is highlighted on the graph.", U(["2020", "2021", "2022"]))],
    ["watching one of these streams, live word", S("You are watching one of these streams.", U(["Harbor cam", "Nest cam, live", "Mill cam"]))],
    ["plan names, your current plan is marked", S("Your current plan is marked.", U(["Free", "<b>Team</b>", "Studio"]))],
  ];
})();

const ordinary8 = ((): Snippet[] => {
  const q = "a, button { color: rgb(75,85,99); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(37,99,235); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const D = "color: rgb(190,18,60)";
  const V = "color: rgb(21,128,61)";
  const O = "color: rgb(180,83,9)";
  const B = "color: rgb(37,99,235)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const Q = (n, on, a = "aria-checked", r = "radio") => `<div role="group" aria-label="Pick">${n.map((x, i) => `<button role="${r}" ${a}="${i === on}">${x}</button>`).join("")}</div>`;
  const S = (p: string, h: string) => `<section><p>${p}</p>${h}</section>`;
  return [
    ["orchard rows with sugar reading", S("Rows in green are ready to pick.", T(["Row", "Sugar"], [["Row 1", "9"], ["Row 2", "14"], ["Row 3", "8"], ["Row 4", "15"]], (i, k) => (!k && i % 2 ? V : "")))],
    ["kennel doors, dog names say taken", S("Kennels in red are taken.", T(["Kennel", "Dog"], [["Kennel 1", ""], ["Kennel 2", "Rex"], ["Kennel 3", ""], ["Kennel 4", "Ida"]], (i, k) => (!k && i % 2 ? D : "")))],
    ["exhibits by floor, red is upper floor and says it", S("Rooms in red are upstairs.", T(["Room", "Floor"], [["Room 4", "Ground"], ["Room 12", "First"], ["Room 6", "Ground"], ["Room 14", "First"]], (i, k) => (!k && i % 2 ? D : "")))],
    ["tides in two columns", S("Times in blue are high water.", T(["High", "Low"], [["4:10", "10:20"], ["16:40", "22:55"], ["5:02", "11:10"]], (i, k) => (k ? "" : B)))],
    ["episodes in green are free, Free tag", S("Episodes in green are free.", `<ul>${["Episode 1", "Episode 2", "Episode 3"].map((n, i) => `<li><span style="${i % 2 ? "" : V}">${n}</span>${i % 2 ? "" : " <small>Free</small>"}</li>`).join("")}</ul>`)],
    ["words in red are misspelled, wavy line", S("Words in red are misspelled.", U(["harbor", "recieve", "tide", "seperate"], (i) => (i % 2 ? D + ";text-decoration:underline wavy" : "")))],
    ["sentence about ink in a print guide", S("Print the cover in red.", U(["Cover", "Spine", "Back"], (i) => (i ? "" : D)))],
    ["amber warnings on doses over the limit", S("Doses in amber are above the limit.", U(["10 mg", "45 mg", "12 mg", "50 mg"], (i) => (i % 2 ? O : "")))],
    ["times sorted, past ones red", U(["8:00", "9:00", "10:00", "11:00", "12:00"], (i) => (i < 2 ? R : G))],
    ["spreadsheet of zeros and ones", `<table>${[[1, 0, 1], [0, 1, 1], [1, 1, 0]].map((r) => `<tr>${r.map((v) => `<td style="${v ? G : R}">${v}</td>`).join("")}</tr>`).join("")}</table>`],
    ["golf card under and over par", T(["Hole", "Par", "Score"], [["1", "4", "3"], ["2", "3", "5"], ["3", "5", "4"], ["4", "4", "6"]], (i, k) => (k === 2 ? (i % 2 ? R : G) : ""))],
    ["golf card, relative with sign", T(["Hole", "Score"], [["One", "-1"], ["Two", "+2"], ["Three", "-1"], ["Four", "+2"]], (i, k) => (k ? (i % 2 ? R : G) : ""))],
    ["bank: class current means the account kind", `<main><h1>Accounts</h1><ul><li class="account current">Everyday</li><li class="account savings">Rainy day</li><li class="account savings">Boat</li></ul></main>`],
    ["magazine: more from this section, includes no self", `<main><article><h1>The last lathe</h1></article><nav aria-label="More from Craft">${L(["The first loom", "A kiln for two", "Salt glaze"])}</nav></main>`, u],
    ["api docs: methods list and method page with code style", `<aside><nav><ul><li><a href="/get">get</a></li><li><a href="/put" class="here"><code>put</code></a></li><li><a href="/del">del</a></li></ul></nav></aside><main><h1>put</h1></main>`, q],
    ["tabs, router active class drawn as text color", `<nav><a class="router-link-active" href="/a">Map</a><a href="/b">List</a><a href="/c">Saved</a></nav>`, q + ".router-link-active{color:rgb(5,150,105)}"],
    ["tabs, home and current both router active", `<main><nav><a class="active" href="/">Home</a><a class="active" href="/b" style="font-weight:600">List</a><a href="/c">Saved</a></nav></main>`, q],
    ["tabs in a card, active by overlay bar div", `<div class="tabs" data-box="0 0 200 40"><button class="active" data-box="0 0 100 40">Fees</button><button data-box="100 0 100 40">Terms</button><div data-box="0 38 100 2" style="background:rgb(37,99,235)"></div></div>`, q],
    ["years picker with result line", `<p>Paying over 3 years</p>${Q(["1", "2", "3"], 2)}<p>Years: 3</p>`, q],
    ["grid of days, today aria-current date ring", `<div role="grid">${[1, 2, 3].map((n) => `<button ${n === 2 ? 'aria-current="date" style="outline:1px solid"' : ""}>${n}</button>`).join("")}</div>`, q],
    ["steps with time stamps", `<ol><li>Picked 9:04</li><li aria-current="step">Packed 9:20</li><li>Sent</li></ol>`],
    ["your current stop is highlighted on a map image", S("Your current stop is highlighted.", `<img alt="Line map" src="m.png">${U(["Mill", "Quay", "Fort"])}`)],
    ["you are looking at one of the four, five rows", S("You are looking at one of the four.", U(["North", "South", "East", "West", "All"]))],
    ["you are reading one of these to a child", S("If you are reading one of these to a child, go slowly.", U(["Dune", "Emma", "Ulysses"]))],
  ];
})();

const ordinary9 = ((): Snippet[] => {
  const q = "a, button { color: rgb(71,85,105); text-decoration: none; background: transparent } ";
  const u = "a { color: rgb(2,132,199); text-decoration: underline } ";
  const G = "color: var(--positive)";
  const R = "color: var(--negative)";
  const D = "color: rgb(220,38,38)";
  const V = "color: rgb(22,163,74)";
  const O = "color: rgb(217,119,6)";
  const L = (n: string[]) => n.map((x) => `<a href="/${x.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">${x}</a>`).join("");
  const U = (n: string[], s: (i: number, k: number) => string = () => "") => `<ul>${n.map((x, i) => `<li style="${s(i, 0)}">${x}</li>`).join("")}</ul>`;
  const T = (h: string[], rows: string[][], s: (i: number, k: number) => string = () => "") => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr>${r.map((c, k) => `<td style="${s(i, k)}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const Q = (n: string[], on: number, role = "radio") => `<div role="${role === "tab" ? "tablist" : "radiogroup"}">${n.map((x, i) => `<button role="${role}" ${role === "tab" ? "aria-selected" : "aria-checked"}="${i === on}">${x}</button>`).join("")}</div>`;
  const S = (p: string, h: string) => `<section><p>${p}</p>${h}</section>`;
  return [
    ["subscriptions, renews or ends", T(["Plan", "Date"], [["Music", "Renews May 2"], ["News", "Ends May 9"], ["Gym", "Renews June 1"], ["Cloud", "Ends June 3"]], (i, k) => (k ? (i % 2 ? R : G) : ""))],
    ["server latency list", U(["api 41 ms", "auth 390 ms", "mail 52 ms", "search 610 ms"], (i) => (i % 2 ? R : G))],
    ["reactor levels with units, band", U(["7.1 pH", "9.4 pH", "7.0 pH", "4.2 pH", "7.3 pH"], (i) => (i % 2 ? R : G))],
    ["flight board", T(["Flight", "Time", "Remarks"], [["TP 12", "9:05", "Boarding"], ["LH 40", "9:20", "Canceled"], ["BA 7", "9:30", "Go to gate"], ["IB 91", "9:35", "Canceled"]], (i, k) => (k ? (i % 2 ? R : G) : ""))],
    ["parcel codes with arrows icons", `<ul>${["PK-1", "PK-2", "PK-3", "PK-4", "PK-5"].map((n, i) => `<li style="${i % 2 ? R : G}">${n} ${i % 2 ? "←" : "→"}</li>`).join("")}</ul>`],
    ["avatars with initials in many colors", `<ul>${["AR", "BL", "CM", "DP"].map((n, i) => `<li><span style="background:${["rgb(220,38,38)", "rgb(22,163,74)", "rgb(2,132,199)", "rgb(217,119,6)"][i]};color:white">${n}</span></li>`).join("")}</ul>`],
    ["legend: amber means unsure, question mark shown", S("Names in amber are unsure.", U(["Ada", "Ben ?", "Cy", "Dee ?"], (i) => (i % 2 ? O : "")))],
    ["legend: green text is new, New tag", S("Rows in green are new.", `<ul>${["Fern", "Moss", "Reed", "Sedge"].map((n, i) => `<li style="${i % 2 ? V : ""}">${n}${i % 2 ? " <em>New</em>" : ""}</li>`).join("")}</ul>`)],
    ["legend: red needs action, both have buttons", S("Accounts in red need action.", `<ul>${["Fern", "Moss", "Reed", "Sedge"].map((n, i) => `<li><span style="${i % 2 ? D : ""}">${n}</span><button>${i % 2 ? "Fix" : "View"}</button></li>`).join("")}</ul>`)],
    ["sentence about a red line on a chart", S("The red line is last year.", `<svg><path></path></svg>${U(["Jan", "Feb", "Mar"])}`)],
    ["color of the year", S("Green is back this spring.", U(["Coats", "Hats", "Bags"], (i) => (i === 1 ? V : "")))],
    ["traffic report", S("Red is stopped, amber is slow.", T(["Road", "Now"], [["A1", "Stopped"], ["B2", "Slow"], ["C3", "Clear"]], (i, k) => (k ? [D, O, ""][i] : "")))],
    ["compare plans with ticks and crosses", T(["", "Free", "Team"], [["Export", "✗", "✓"], ["Roles", "✗", "✓"], ["Chat", "✓", "✓"]], (i, k) => (k === 1 ? (i < 2 ? R : G) : k === 2 ? G : ""))],
    ["app sidebar, detail page under deals", `<aside><nav aria-label="App">${L(["Inbox", "Deals", "People"])}</nav></aside><main><p>Deals</p><h1>Alder mill roof</h1></main>`, q],
    ["store: h2 is a featured department", `<main><h1>Garden</h1><nav aria-label="Garden">${L(["Tools", "Seeds", "Pots"])}</nav><p>Free delivery this week.</p><h2>Seeds</h2><p>Sow now.</p></main>`, u],
    ["course: modules list, this one bold by strong", `<main><h1>Module two</h1><nav aria-label="Modules"><ul><li><a href="/1">Module one</a></li><li><a href="/2"><strong>Module two</strong></a></li><li><a href="/3">Module three</a></li></ul></nav></main>`, u + "strong{font-weight:700}"],
    ["tabs over chart, state by ink from slate 400", Q(["1D", "1W", "1M"], 1, "tab"), "button{color:rgb(148,163,184);background:transparent}[aria-selected=true]{color:rgb(15,23,42)}"],
    ["chart range as pills with pale fill", Q(["1D", "1W", "1M"], 1), "button{color:rgb(71,85,105);background:transparent}[aria-checked=true]{background:rgb(241,245,249);color:rgb(15,23,42)}"],
    ["range pills, dark, pale fill", Q(["1D", "1W", "1M"], 1), "body{background:rgb(2,6,23)}button{color:rgb(148,163,184);background:transparent}[aria-checked=true]{background:rgb(30,41,59);color:rgb(248,250,252)}"],
    ["emoji reactions pressed", `<div>${["👍 3", "🎉 1", "👀 2"].map((n, i) => `<button aria-pressed="${i === 0}">${n}</button>`).join("")}</div>`, q + "[aria-pressed=true]{background:rgb(224,242,254)}"],
    ["checkout steps, native list, done and next by tone", `<ol><li style="color:rgb(148,163,184)">Cart</li><li aria-current="step" style="color:rgb(15,23,42)">Post</li><li style="color:rgb(148,163,184)">Pay</li></ol>`],
    ["Your current address is marked with a pin", S("Your current address is marked with a pin.", U(["Mill Lane", "📍 Quay Road", "Fort Hill"]))],
    ["reading one of these, link text says continue", S("You are reading one of these books.", `<ul>${["Dune", "Emma", "Ulysses"].map((n, i) => `<li>${n} <a href="/${n}">${i === 1 ? "Continue" : "Start"}</a></li>`).join("")}</ul>`), u],
    ["reading two books, page numbers", S("You are reading one of these books.", `<ul>${["Dune", "Emma", "Ulysses"].map((n, i) => `<li>${n} <span>${["0%", "41%", "0%"][i]}</span></li>`).join("")}</ul>`)],
    ["segments of customers table", `<div class="customer-segments"><a href="/n">New</a><a href="/l">Loyal</a><a href="/s">Sleeping</a></div><h2>All customers</h2>`, u],
    ["buttons data-active boolean, ring", `<div><button data-active="true">Pen</button><button data-active="false">Brush</button></div>`, q + '[data-active="true"]{outline:2px solid rgb(2,132,199)}'],
  ];
})();

describe("current-mark and color-alone, in other hands", () => {
  it("the rule between two rows is no mark, and hides none", () => {
    const rows = (names: string[], style = (_: number) => "") => `<ul>${names.map((n, i) => `<li style="${style(i)}">${n}</li>`).join("")}</ul>`;
    const dates = `<section><p>Dates in red are full.</p>${rows(["May 1", "May 8", "May 15", "May 22", "May 29"], (i) => (i % 2 ? "color: var(--negative)" : ""))}</section>`;
    expect(found(["", dates, "li { border-bottom: 1px solid rgb(220, 220, 220) } li:last-child { border: 0; padding: 0 }"])).toHaveLength(1);
    const months = `<section><p>You are viewing one of these.</p>${rows(["May", "June", "July"])}</section>`;
    expect(found(["", months, "li + li { border-top: 1px solid rgb(220, 220, 220) }"])).toHaveLength(1);
    expect(found(["", months, "li:first-child { border-top: 2px solid }"])).toEqual([]);
  });
  it.each([...broken1, ...broken2, ...broken3])("%s", (...snippet) => {
    expect(found(snippet)).toHaveLength(1);
  });
  it.each([...ordinary1, ...ordinary2, ...ordinary3, ...ordinary4, ...ordinary5, ...ordinary6, ...ordinary7, ...ordinary8, ...ordinary9])("silent: %s", (...snippet) => {
    expect(found(snippet)).toEqual([]);
  });
});
