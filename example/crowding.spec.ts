// artifact/check/crowding.js in a real browser. crowding.test.ts gives jsdom its boxes; what is hidden or wrapped is the
// browser's own answer (checkVisibility, display: contents), so those cases are here.
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const SCRIPTS = ["screen.js", "crowding.js"].map((f) => fileURLToPath(new URL(`../artifact/check/${f}`, import.meta.url)));
const CSS = `<style>body{margin:40px;background:#fff;font:16px/20px sans-serif}.c{border:1px solid #ccc;border-radius:12px;padding:8px;width:400px}
button,input{border:1px solid #888;border-radius:8px;height:44px;box-sizing:border-box;margin:0}p,h3,label{margin:0}</style>`;

const button = (text: string, style = "width:80px") => `<button style="${style}">${text}</button>`;
const contents = (html: string) => `<div style="display:contents">${html}</div>`;
const card = (heading: string) => `<div class=c>${heading}<div class=c style="width:364px">Body text here</div></div>`;
const pair = `<div>${button("Save")}${button("Cancel")}</div>`;
const silent: Record<string, string> = {
  "a title in a plain wrapper over an inner card": card(`<div><h3>Order</h3></div>`),
  "a title in a display: contents wrapper over an inner card": card(contents(`<h3>Order</h3>`)),
  "a joined pair in a display: contents wrapper": `<div style="overflow:hidden;border-radius:20px;width:160px;display:flex">${contents(["Cut", "Copy"].map((t) => button(t, "width:80px;border-radius:0")).join(""))}</div>`,
  "three keys, each in a display: contents wrapper": `<div style="display:flex">${["1", "2", "3"].map((t) => contents(button(t, "width:44px"))).join("")}</div>`,
  "buttons in a hidden display: contents wrapper": `<div style="display:contents;visibility:hidden">${pair}</div>`,
};
const flagged: Record<string, string> = {
  "touching buttons": pair,
  "touching buttons in a display: contents wrapper": contents(pair),
  "touching buttons, each in its own wrapper": `<div>${contents(button("Save"))}${contents(button("Cancel"))}</div>`,
};

for (const [expected, cases] of [[[], silent], [["crowding"], flagged]] as const)
  for (const [name, html] of Object.entries(cases))
    test(`${expected.length ? "flagged" : "silent"}: ${name}`, async ({ page }) => {
      await page.setContent(`<!doctype html>${CSS}${html}`);
      for (const path of SCRIPTS) await page.addScriptTag({ path });
      const found = await page.evaluate(() => (globalThis as unknown as { orreryCrowding: (d: Document) => { check: string; detail: string }[] }).orreryCrowding(document));
      expect(found.map((f) => f.check), JSON.stringify(found)).toEqual(expected);
    });
