import { test, expect } from "@playwright/test";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * check-app.spec.ts: the command an agent runs on a screen it made, run for real on three fixture pages served from
 * this computer. It runs the command as its own process, so the browser project here only hosts the test.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FIXTURES = path.join(ROOT, "scripts/check-app/fixtures");
let server: http.Server;
let base: string;
/** Every request the server got. */
let asked: string[] = [];

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    const file = path.join(FIXTURES, path.basename((req.url ?? "").split("?")[0]));
    if (!fs.existsSync(file) || !file.endsWith(".html")) return void res.writeHead(404).end("no");
    res.writeHead(200, { "content-type": "text/html" }).end(fs.readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(() => void server.close());
test.beforeEach(() => void (asked = []));
test.setTimeout(120_000);

const run = (args: string[]) =>
  new Promise<{ code: number; out: string }>((done) => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "check-app-spec-"));
    execFile(process.execPath, [path.join(ROOT, "scripts/check-app.mjs"), ...args, "--out", out], { maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code) : 0, out: stdout + stderr }),
    );
  });
const json = async (args: string[]) => {
  const r = await run([...args, "--json"]);
  return { code: r.code, ...JSON.parse(r.out) };
};

type Item = { level: string; name: string; marked: boolean; count: number; problems: { rule: string; level: string }[] };
const rules = (items: Item[]) => items.flatMap((i) => i.problems.map((p) => p.rule));

test("finds the faults that were planted, once each, and pictures them", async () => {
  const r = await json([`${base}/faults.html`]);
  expect(r.code).toBe(1);
  const items: Item[] = r.pages[0].items;
  for (const rule of ["color-contrast", "dead-link", "label", "no-focus", "sideways-scroll"]) expect(rules(items)).toContain(rule);
  const rows = items.filter((i) => i.name.includes("Remove"));
  expect(rows).toHaveLength(1);
  expect(rows[0].count).toBe(4);
  expect(items.filter((i) => i.name.includes("Save changes"))).toHaveLength(1);
  // A link nothing listens for is certainly dead; one a script listens for is a look.
  const level = (name: string) => items.find((i) => i.name.includes(name))?.level;
  expect([level("Read the plans"), level("Open help")]).toEqual(["fix", "look"]);
  // What has scrolled out of sight in its own box is listed, and no number points at the empty place.
  expect(items.find((i) => i.problems.some((p) => p.rule === "image-alt"))?.marked).toBe(false);
  // No dark look, so no dark pictures.
  const names = r.pages[0].pictures.map((p: string) => path.basename(p)).sort();
  expect(names).toEqual(["desktop-clean.png", "desktop.png", "phone-clean.png", "phone.png"]);
  for (const file of r.pages[0].pictures) expect(fs.statSync(file).size).toBeGreaterThan(5000);
});

test("finds nothing on a page that is fine, also in its dark look", async () => {
  const r = await json([`${base}/fine.html`]);
  expect(r.pages[0].items).toEqual([]);
  expect(r.code).toBe(0);
  expect(r.pages[0].pictures.map((p: string) => path.basename(p))).toContain("phone-dark.png");
});

test("reports a page that is not there as not checked", async () => {
  const r = await run([`${base}/gone.html`]);
  expect(r.code).toBe(2);
  expect(r.out).toContain("404");
});

test("clicks nothing and sends nothing by default", async () => {
  await run([`${base}/clicks.html`]);
  expect(asked.filter((a) => !/^GET \/(clicks\.html|favicon)/.test(a))).toEqual([]);
});

test("with --open, opens the disclosure and nothing else, and sends nothing", async () => {
  const r = await json([`${base}/clicks.html`, "--open"]);
  expect([...new Set(asked.filter((a) => a.includes("/clicked")))]).toEqual(["GET /clicked?more"]);
  expect(asked.filter((a) => !a.startsWith("GET "))).toEqual([]);
  expect(rules(r.pages[0].items)).toContain("color-contrast");
});

test("--open refuses an address that is not on this computer", async () => {
  const r = await run(["https://example.com/", "--open"]);
  expect(r.code).toBe(2);
  expect(r.out).toMatch(/only.*this computer/i);
});
