// artifact/check/crowding.js in a real browser. crowding.test.ts gives jsdom its boxes; what is hidden, wrapped or clipped is the
// browser's own answer (checkVisibility, display: contents, scrolling), so those cases are here.
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const SCRIPTS = ["screen.js", "crowding.js"].map((f) => fileURLToPath(new URL(`../artifact/check/${f}`, import.meta.url)));
const CSS = `<style>body{margin:40px;background:#fff;font:16px/20px sans-serif}.c{border:1px solid #ccc;border-radius:12px;padding:8px;width:400px}
button,input{border:1px solid #888;border-radius:8px;height:44px;box-sizing:border-box;margin:0}p,h3,label{margin:0}</style>`;

const button = (text: string, style = "width:80px") => `<button style="${style}">${text}</button>`;
const contents = (html: string) => `<div style="display:contents">${html}</div>`;
const card = (heading: string) => `<div class=c>${heading}<div class=c style="width:364px">Body text here</div></div>`;
const pair = `<div>${button("Save")}${button("Cancel")}</div>`;
const list = (overflow: string, inner: string) => `<div style="height:100px;overflow:${overflow};width:300px">${inner}</div>`;
const block = "display:block;width:120px";
/** A list with a row out of sight under it, and a button where that row would be. */
const under = (overflow: string) => `${list(overflow, `<div style="height:104px"></div>${button("Hidden row", block)}`)}<div style="height:50px"></div>${button("Save", block)}`;

const above = `<input style="display:block;width:300px">`;
const label = (style = "margin-bottom:12px") => `<label for=b style="display:block;${style}">Email</label>`;
const field = `<input id=b style="display:block;width:300px">`;
const square = (text: string, style = "") => button(text, `width:80px;border-radius:0;${style}`);
const flex = (inner: string, gap = 0) => `<div style="display:flex;align-items:flex-start;gap:${gap}px">${inner}</div>`;

const silent: Record<string, string> = {
  "a title in a plain wrapper over an inner card": card(`<div><h3>Order</h3></div>`),
  "a title in a display: contents wrapper over an inner card": card(contents(`<h3>Order</h3>`)),
  "a joined pair in a display: contents wrapper": `<div style="overflow:hidden;border-radius:20px;width:160px;display:flex">${contents(["Cut", "Copy"].map((t) => button(t, "width:80px;border-radius:0")).join(""))}</div>`,
  "three keys, each in a display: contents wrapper": `<div style="display:flex">${["1", "2", "3"].map((t) => contents(button(t, "width:44px"))).join("")}</div>`,
  "buttons in a hidden display: contents wrapper": `<div style="display:contents;visibility:hidden">${pair}</div>`,
  "a row scrolled out of a list": under("auto"),
  "a row clipped out by overflow: hidden": under("hidden"),
  "touching buttons clipped out of sight together": list("hidden", `<div style="height:120px"></div>${pair}`),
  "a field scrolled out of a list above a label": `${list("auto", `<div style="height:104px"></div><input style="display:block;width:300px">`)}<div style="height:52px"></div><label for=b style="display:block;margin-bottom:30px">Email</label><input id=b style="display:block;width:300px">`,
  "a label and its field in a panel shut to a few pixels": `${above}<div style="max-height:4px;overflow:hidden;padding-top:6px">${label()}${field}</div>`,
  "a label scrolled fully out of its box": `${above}<div style="margin-top:60px;height:30px;overflow:hidden">${label("margin-top:-30px")}</div><div style="height:10px"></div>${field}`,
  "a label whose own field is cut away": `${above}${label("margin:8px 0 12px")}<div style="height:10px;overflow:hidden"><div style="height:30px"></div>${field}</div>`,
  "a label under the edge of the scroller it shares with its field": `${above}<div id=s style="margin-top:40px;height:80px;overflow:auto"><div style="height:8px"></div>${label()}${field}<div style="height:200px"></div></div><script>document.getElementById("s").scrollTop=40</script>`,
  "a square pair drawn flush": flex(square("Cut") + square("Copy")),
  "buttons clipped to nothing by clip-path": `<div style="clip-path:circle(0)">${pair}</div>`,
};
const flagged: Record<string, string> = {
  "touching buttons": pair,
  "touching buttons in a display: contents wrapper": contents(pair),
  "touching buttons, each in its own wrapper": `<div>${contents(button("Save"))}${contents(button("Cancel"))}</div>`,
  "touching buttons below the fold of one scroller": list("auto", `<div style="height:120px"></div>${pair}`),
  "touching buttons in a scroller inside a clipping frame": `<div style="height:100px;overflow:hidden">${list("auto", `<div style="height:120px"></div>${pair}`)}</div>`,
  "a row in view in a list, touching the button under it": `${list("auto", `<div style="height:56px"></div>${button("Last row", block)}`)}${button("Save", block)}`,
  "square buttons a hair apart": flex(square("Cut") + square("Copy"), 2),
  "square buttons flush but of two heights": flex(square("Cut") + square("Copy", "height:32px")),
  "a label nearer to the field above, all in view": `${above}${label("margin:8px 0 12px")}${field}`,
};

for (const [expected, cases] of [[[], silent], [["crowding"], flagged]] as const)
  for (const [name, html] of Object.entries(cases))
    test(`${expected.length ? "flagged" : "silent"}: ${name}`, async ({ page }) => {
      await page.setContent(`<!doctype html>${CSS}${html}`);
      for (const path of SCRIPTS) await page.addScriptTag({ path });
      const found = await page.evaluate(() => (globalThis as unknown as { orreryCrowding: (d: Document) => { check: string; detail: string }[] }).orreryCrowding(document));
      expect(found.map((f) => f.check), JSON.stringify(found)).toEqual(expected);
    });
