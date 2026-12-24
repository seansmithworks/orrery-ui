// @vitest-environment jsdom
// The two checks in crowding.js, each on a page with the mistake and on the nearest page without it. As in screen.test.ts, a test gives
// the boxes jsdom cannot lay out: data-box="left top width height".
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import "./screen.js";
import "./crowding.js";

type Finding = { check: string; selector: string; detail: string };
const { orreryCrowding } = globalThis as unknown as { orreryCrowding: ((doc: Document) => Finding[]) & { CHECKS: string[] } };

const boxOf = (el: Element) => {
  const [left, top, width, height] = (el.getAttribute("data-box") ?? "0 0 0 0").split(" ").map(Number);
  return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height } as DOMRect;
};
beforeAll(() => {
  Element.prototype.getBoundingClientRect = function () {
    return boxOf(this);
  };
  Range.prototype.getClientRects = function () {
    return [boxOf((this.startContainer.nodeType === 1 ? this.startContainer : this.startContainer.parentElement) as Element)] as unknown as DOMRectList;
  };
});
afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});
afterAll(() => vi.restoreAllMocks());

const CSS = `body { background-color: rgb(255, 255, 255) }
  .line { border: 1px solid rgb(200, 200, 200) } .fill { background-color: rgb(240, 240, 240) } .lift { box-shadow: rgba(0, 0, 0, 0.2) 0px 2px 8px 0px }
  .ring { box-shadow: rgb(0, 0, 0) 0px 0px 0px 1px } .none { box-shadow: rgba(0, 0, 0, 0) 0px 0px 0px 0px } .round { border-radius: 12px } .bare { border: 0; background-color: transparent }`;
const run = (html: string) => {
  document.head.innerHTML = `<style>${CSS}</style>`;
  document.body.innerHTML = html;
  return orreryCrowding(document);
};
const checks = (html: string) => run(html).map((f) => f.check);
const card = (inner: string, cls = "line", at = "40 40 400 200", tag = "div") => `<${tag} class="${cls}" data-box="${at}">${inner}</${tag}>`;
const p = (text = "Three plain lines of text", at = "60 60 300 20") => `<p data-box="${at}">${text}</p>`;

describe("needless-layer", () => {
  it("a frame whose only content is another frame", () => {
    expect(run(card(card(p(), "line", "56 56 368 168")))).toEqual([expect.objectContaining({ check: "needless-layer", detail: "a frame whose only content is another frame: keep one" })]);
    expect(checks(card(`<div data-box="56 56 368 168">${card(p(), "fill", "56 56 368 168")}</div>`))).toEqual(["needless-layer"]);
    expect(checks(card(`<table class="line" data-box="56 56 368 168"><tr><td data-box="60 60 80 20">1</td></tr></table>`))).toEqual(["needless-layer"]);
  });
  it("silent: something else in the frame, room of its own, two frames, a picture, a board that scrolls, one frame", () => {
    for (const html of [
      card(`<h3 data-box="56 56 200 20">Order</h3>${card(p(), "line", "56 90 368 134")}`),
      card(card(p(), "line", "56 56 368 60")),
      card(card(p(), "line", "56 56 176 168") + card(p(), "line", "248 56 176 168")),
      card(card(`<img alt="Map" data-box="56 56 368 168">`, "line", "56 56 368 168")),
      `<div class="line" style="overflow-y: auto" data-box="40 40 400 200">${card(p(), "line", "56 56 368 168")}</div>`,
      card(p()),
      card(`<table class="fill" data-box="41 41 398 198"><tr><td data-box="60 60 80 20">1</td></tr></table>`),
      card(`<button class="line" data-box="56 56 368 168">Go</button>`),
      card(card(p(), "none", "56 56 368 168")),
    ])
      expect(run(html), html).toEqual([]);
  });
  const pick = (words: string, at: string) => `<label class="line" style="display: flex" data-box="${at}"><input type="checkbox" data-box="60 60 20 20"><span data-box="90 60 200 20">${words}</span></label>`;
  it("a frame round one tick box", () => {
    expect(run(pick("I agree to the terms", "40 40 400 44"))[0]).toMatchObject({ check: "needless-layer", detail: expect.stringContaining("I agree to the terms") });
  });
  it("silent: a set of choices, a tick box with no frame, a form in a frame", () => {
    expect(run(pick("Free", "40 40 400 44") + pick("Pro", "40 100 400 44"))).toEqual([]);
    expect(run(`<label style="display: flex" data-box="40 40 400 44"><input type="checkbox" data-box="60 60 20 20"> I agree</label>`)).toEqual([]);
    expect(run(card(`<label data-box="60 60 300 20"><input type="checkbox" data-box="60 60 20 20"> I agree</label><button class="line" data-box="60 100 100 40">Join</button>`))).toEqual([]);
  });
  it("silent: choices in a list, a lone radio, a row of settings with one switch", () => {
    const li = (words: string, y: number) => `<li>${pick(words, `40 ${y} 400 44`)}</li>`;
    expect(run(`<ul>${li("Email", 40)}${li("Text", 100)}</ul>`)).toEqual([]);
    expect(run(pick("Free", "40 40 400 44").replace("checkbox", "radio"))).toEqual([]);
    expect(run(card(`${p("Plan: Pro")}<label data-box="60 90 300 20"><input type="checkbox" data-box="60 90 20 20"> Renew</label>`))).toEqual([]);
  });
  it("one edge drawn as a fill, a line and a shadow", () => {
    expect(run(card(p(), "line fill lift"))).toEqual([expect.objectContaining({ check: "needless-layer", detail: expect.stringContaining("drawn three times") })]);
  });
  it("silent: any two of the three, and what floats over the page", () => {
    for (const cls of ["line fill", "line lift", "fill lift", "fill ring", "line fill none"]) expect(run(card(p(), cls)), cls).toEqual([]);
    expect(run(`<div role="dialog" class="line fill lift" data-box="40 40 400 200">${p()}</div>`)).toEqual([]);
    for (const position of ["fixed", "absolute", "sticky"]) expect(run(`<div style="position: ${position}" data-box="40 40 400 200">${card(p(), "line fill lift")}</div>`), position).toEqual([]);
    expect(run(card(p(), "fill lift", "40 40 400 200").replace("class=", `style="border: 1px solid rgb(240, 240, 240)" class=`))).toEqual([]);
  });
});

describe("crowding", () => {
  const button = (text: string, at: string, more = "") => `<button class="line round" data-box="${at}" ${more}>${text}</button>`;
  const input = (id: string, at: string) => `<input id="${id}" class="line round" data-box="${at}">`;
  it("two drawn controls that nearly touch", () => {
    expect(run(input("mail", "40 40 400 44") + button("Continue", "340 84 100 44"))[0]).toMatchObject({ check: "crowding", detail: expect.stringContaining(`"Continue" is 0px`) });
    expect(checks(button("Save", "40 40 80 40") + button("Cancel", "122 40 80 40"))).toEqual(["crowding"]);
    const black = `style="border: 0; background-color: rgb(0, 0, 0)"`;
    expect(checks(button("Save", "40 40 80 40", black) + button("Cancel", "122 40 90 40", black))).toEqual(["crowding"]);
  });
  it("silent: a gap, a joined pair, a group, a button inside its field, only the corners near, a popup over the page", () => {
    for (const html of [
      button("Save", "40 40 80 40") + button("Cancel", "128 40 80 40"),
      button("Copy", "40 40 80 40", `style="border-top-right-radius: 0"`) + button("More", "120 40 40 40", `style="border-top-left-radius: 0"`),
      `<div style="overflow: hidden; border-radius: 20px" data-box="40 40 160 40">${["Cut", "Copy"].map((t, i) => button(t, `${40 + 80 * i} 40 ${80 + i} 40`, `style="border-radius: 0"`)).join("")}</div>`,
      [1, 2, 3, 4].map((n) => button(String(n), `${42 * n} 40 40 40`)).join(""),
      [1, 2].map((n) => `<a href="/${n}" class="fill round" data-box="${103 * n} 40 100 ${90 + n}"><img alt="Sea" data-box="${103 * n} 40 100 90"></a>`).join(""),
      `<div style="position: fixed" data-box="0 0 600 400">${button("Open", "40 40 80 40")}<div style="position: absolute" data-box="40 80 200 100">${button("Rename", "40 80 200 40")}</div></div>`,
      `<div role="group">${button("Day", "40 40 80 40")}${button("Week", "120 40 80 40")}</div>`,
      input("q", "40 40 400 44") + button("Go", "392 44 44 36"),
      button("One", "40 40 80 40") + button("Two", "121 81 80 40"),
      button("Open", "40 40 80 40") + `<div role="menu" data-box="40 80 200 100">${button("Rename", "40 80 200 40")}</div>`,
      `<button class="bare" data-box="40 40 80 40">Back</button><button class="bare" data-box="120 40 80 40">Next</button>`,
    ])
      expect(run(html), html).toEqual([]);
  });
  const form = (above: number, below: number) => `${input("a", "40 40 400 44")}<label for="b" data-box="40 ${84 + above} 60 20">Email</label>${input("b", `40 ${104 + above + below} 400 44`)}`;
  it("a label nearer to the field above than to its own", () => {
    expect(run(form(8, 12))).toEqual([expect.objectContaining({ check: "crowding", detail: expect.stringContaining(`"Email" is 8px under the field above and 12px over its own`) })]);
    expect(checks(form(8, 8))).toEqual(["crowding"]);
  });
  it("a label round its own field", () => {
    expect(checks(`${input("a", "40 40 400 44")}<label data-box="40 92 400 80"><span data-box="40 92 60 20">Email</span>${input("b", "40 124 400 44")}</label>`)).toEqual(["crowding"]);
  });
  it("silent: a hint between a label and its field, a field on the page behind a dialog", () => {
    const hint = `<div>${input("a", "40 40 400 44")}<label for="b" data-box="40 108 60 20">Email</label><p data-box="40 132 300 20">We only write about your order.</p>${input("b", "40 158 400 44")}</div>`;
    expect(run(hint)).toEqual([]);
    expect(run(`${input("a", "40 40 400 44")}<div role="dialog" data-box="40 80 400 200"><label for="b" data-box="40 90 60 20">Email</label>${input("b", "40 124 400 44")}</div>`)).toEqual([]);
  });
  it("silent: a label nearer to its own field, beside it, or in another column", () => {
    expect(run(form(20, 6))).toEqual([]);
    expect(run(`${input("a", "200 40 240 44")}<label for="b" data-box="40 92 60 20">Email</label>${input("b", "200 90 240 44")}`)).toEqual([]);
    expect(run(`${input("a", "500 40 200 44")}<label for="b" data-box="40 92 60 20">Email</label>${input("b", "40 124 240 44")}`)).toEqual([]);
  });
  it("a rounded card run into both sides of a wide window", () => {
    const wide = (cls: string, l = 0) => card(p(), cls, `${l} 0 ${window.innerWidth - 2 * l} 200`);
    expect(run(wide("line round"))).toEqual([expect.objectContaining({ check: "crowding", detail: expect.stringContaining("give the page a margin") })]);
    expect(run(wide("line"))).toEqual([]);
    expect(run(wide("line round", 24))).toEqual([]);
  });
  it("does work in step with the page: four times the rows, about four times the steps up the tree", () => {
    // Counted, not timed, so a busy machine says the same. Every pair the check sets side by side walks up from both.
    const steps = (rows: number) => {
      const many = Array.from({ length: rows }, (_, i) => `<div class="line" data-box="40 ${i * 60} 400 50"><label><input type="checkbox"> Row ${i}</label></div>${button("Go", `460 ${i * 60} ${80 + (i % 7)} 40`)}`).join("");
      const up = vi.spyOn(Node.prototype, "parentElement", "get");
      expect(run(many)).toEqual([]);
      const n = up.mock.calls.length;
      up.mockRestore();
      return n;
    };
    const [few, four] = [steps(100), steps(400)];
    expect(four / few).toBeLessThan(6);
  }, 120_000);
  it("says which checks it runs", () => expect(orreryCrowding.CHECKS).toEqual(["crowding", "needless-layer"]));
});
