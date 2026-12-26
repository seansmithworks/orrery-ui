import { test, expect } from "@playwright/test";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * check-app.spec.ts: the command an agent runs on a screen it made, run for real on pages served from this computer. It
 * runs the command as its own process, so the browser project here only hosts the test.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FIXTURES = path.join(ROOT, "scripts/check-app/fixtures");
let server: http.Server;
let base: string;
/** Every request and socket message the server got. */
let asked: string[] = [];

const page = (body: string, css = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#fff;color:#111}button,input{font:inherit;padding:8px 12px}${css}</style></head><body>${body}</body></html>`;
const bars = '<div class="bar"></div>'.repeat(8);
const BAR = ".bar{height:20px;background:#eee;margin:12px;border-radius:6px}";
const words = Array.from({ length: 70 }, () => "team").join(" ");
const PAGES: Record<string, string> = {
  // Not the screen, or in doubt.
  blank: page(""),
  overlay: page('<vite-error-overlay></vite-error-overlay><h1>Team</h1>'),
  loading: page("<h1>Team</h1><p>Loading members…</p>"),
  busy: page(`<h1>Team</h1><main aria-busy="true">${bars}</main>`, BAR),
  skeleton: page(`<h1>Team</h1><main>${bars}</main>`, BAR),
  gate: page('<main><h1>Sign in</h1><form><label>Email <input type="email"></label><label>Password <input type="password"></label><button>Sign in</button></form></main>'),
  please: page('<main><p>Please sign in to continue.</p></main>'),
  magic: page('<main><h1>Welcome back</h1><label>Email <input type="email"></label><button>Email me a link</button></main>'),
  appError: page("<main><h2>Application error: a client-side exception has occurred (see the browser console for more information).</h2></main>"),
  went: page(`<main><h1>Something went wrong</h1><p>${words}</p><button>Try again</button></main>`),
  json: page("<main><h1>Orders</h1><p>Error: Failed to fetch</p></main>"),
  made404: page('<main><h1>Page not found</h1><p>We moved things around.</p><p><a href="/account">Back to your account</a></p></main>'),
  // Good screens that talk about such things.
  account: page('<main><h1>Account</h1><h2>Sign-in and security</h2><label>New password <input type="password"></label> <button>Update password</button></main>'),
  logs: page("<main><h1>Recent events</h1><ul><li>Deploy finished</li><li>Internal server error on /api/pay, fixed</li></ul></main>"),
  // Loads late, and is then a screen.
  late: page('<h1>Team</h1><main id="m"><p>Loading members…</p></main><script>setTimeout(()=>m.innerHTML="<p style=color:#ccc>Faint member list arrives late</p>",5000)</script>'),
  crash: page("<main><h1>Dashboard</h1><p>Three projects.</p></main><script>null.map()</script>"),
  shadow: page(
    `<main><h1>Team</h1><x-card></x-card></main><script>customElements.define("x-card",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML='<p style="color:#ccc">Very faint words inside a component</p><input><button style="border:0;width:40px;height:40px"></button><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="50" height="50">'}})</script>`,
  ),
  many: page(`<main><h1>Many</h1>${Array.from({ length: 80 }, (_, i) => `<button class="${i >= 32 && i < 40 ? "n" : ""}">Item ${i}</button>`).join(" ")}</main>`, ".n:focus{outline:none}"),
  far: page(
    '<main><h1>Story</h1><div style="height:6000px">Scroll</div><section id="s" style="opacity:0"><p style="color:#ccc">Faint text shown on scroll</p></section></main><script>new IntersectionObserver((e)=>e[0].isIntersecting&&(s.style.opacity=1)).observe(s)</script>',
  ),
  photo: page(
    '<main><div style="height:220px;background:linear-gradient(90deg,#7fb4e6,#f4f7fb);padding:40px"><h1 style="color:#fff">Summer in the mountains</h1><p style="color:#fff">Book before the end of June.</p></div><input aria-label="Search" placeholder="Search your projects"></main>',
  ),
  guard: page('<main><h1>Menu</h1><span data-base-ui-focus-guard tabindex="0" aria-hidden="true" style="clip-path:inset(50%);overflow:hidden;white-space:nowrap;border:0;padding:0;width:1px;height:1px;margin:-1px;position:fixed;top:0;left:0"></span><p>Nothing else.</p></main>'),
};

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    const name = path.basename((req.url ?? "").split("?")[0]);
    const port = (server.address() as { port: number }).port;
    // To an address that reaches this server but is not one of this computer's own names.
    if (name === "away") return void res.writeHead(302, { location: `http://[::ffff:127.0.0.1]:${port}/clicks.html` }).end();
    const file = path.join(FIXTURES, name);
    const body = PAGES[name] ?? (name.endsWith(".html") && fs.existsSync(file) ? fs.readFileSync(file) : null);
    if (body === null) return void res.writeHead(404).end("no");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(body);
  });
  server.on("upgrade", (req, socket) => {
    const accept = crypto.createHash("sha1").update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.on("data", (data) => (data[0] & 15) === 1 && asked.push("SOCKET message"));
    socket.on("error", () => {});
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(() => void server.close());
test.beforeEach(() => void (asked = []));
test.setTimeout(240_000);

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "check-app-spec-"));
const command = (args: string[], { cwd = ROOT, tmp = "" } = {}) =>
  new Promise<{ code: number; out: string }>((done) => {
    const env = tmp ? { ...process.env, TMPDIR: tmp } : process.env;
    execFile(process.execPath, [path.join(ROOT, "scripts/check-app.mjs"), ...args], { cwd, env, maxBuffer: 1 << 24 }, (error, stdout, stderr) =>
      done({ code: error ? Number(error.code) : 0, out: stdout + stderr }),
    );
  });
const run = (args: string[]) => command([...args, "--out", temp()]);
const json = async (args: string[]) => {
  const r = await run([...args, "--json"]);
  return { code: r.code, ...JSON.parse(r.out) };
};
/** One drawing each, on a phone: enough for what a page is, and several addresses in one run. */
const small = (names: string[], ...more: string[]) => json([...names.map((n) => `${base}/${n}`), "--widths", "390", "--theme", "light", ...more]);

type Item = { level: string; name: string; marked: boolean; count: number; problems: { rule: string; level: string }[] };
type Page = { items: Item[]; error: string | null; doubt: string | null; skipped: string[]; pictures: string[] };
const rules = (items: Item[]) => items.flatMap((i) => i.problems.map((p) => p.rule));
const sent = () => asked.filter((a) => !/^GET /.test(a) || /sent-get-form/.test(a));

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

test("lets nothing but plain reads out once the page has loaded, and no form at all", async () => {
  const r = await run([`${base}/traps.html`]);
  expect(sent()).toEqual([]);
  expect(r.out).toMatch(/anything that needed the \d+ things the page tried to send/);
});

test("with --open, presses only what opens something, and sends nothing, then or on leaving", async () => {
  const r = await json([`${base}/clicks.html`, "--open"]);
  expect([...new Set(asked.filter((a) => a.includes("/clicked")))]).toEqual(["GET /clicked?more"]);
  expect(sent()).toEqual([]);
  // A read by a script can act too, once something has been pressed.
  expect(asked.filter((a) => a.includes("get-after-press"))).toEqual([]);
  expect(rules(r.pages[0].items)).toContain("color-contrast");
  expect(r.pages[0].skipped.join()).toMatch(/tried to send or do/);
});

test("--open presses nothing on an address off this computer, even one reached by a redirect", async () => {
  const refused = await run(["https://example.com/", "--open"]);
  expect(refused.code).toBe(2);
  expect(refused.out).toMatch(/only.*this computer/i);
  const r = await small(["away"], "--open");
  expect(asked.filter((a) => a.includes("/clicked"))).toEqual([]);
  expect(r.pages[0].skipped.join()).toContain("led off this computer");
});

test("passes no page that may not be the screen, and says why before anything else", async () => {
  const names = ["blank", "overlay", "loading", "busy", "skeleton", "gate", "please", "magic", "appError", "went", "json", "made404", "gone"];
  const r = await small(names);
  expect(r.code).toBe(2);
  const why = Object.fromEntries(r.pages.map((p: Page, i: number) => [names[i], p.error ?? p.doubt ?? "passed"]));
  const expected: Record<string, RegExp> = {
    blank: /nothing is drawn/, overlay: /dev server shows an error/, loading: /still loading.*Loading members/, busy: /still loading.*busy/,
    skeleton: /still loading.*placeholder/, gate: /sign in/, please: /sign in/, magic: /sign in/, appError: /error screen/,
    went: /error screen/, json: /error screen/, made404: /error screen/, gone: /404/,
  };
  for (const name of names) expect.soft(why[name], name).toMatch(expected[name]);
  const text = await run([`${base}/gate`, "--widths", "390"]);
  expect(text.out).toContain("Not passed:");
  expect(text.out).toContain("--anyway");
});

test("takes the screen as yours with --anyway, and leaves good screens alone without it", async () => {
  const mine = await small(["gate", "made404", "gone", "loading"], "--anyway");
  expect(mine.code).not.toBe(2);
  expect(mine.pages.map((p: Page) => p.doubt)).toEqual([null, null, null, null]);
  expect(mine.pages[0].skipped.join()).toContain("--anyway");
  const good = await small(["account", "logs", "late"]);
  expect(good.pages.map((p: Page) => p.error ?? p.doubt)).toEqual([null, null, null]);
  expect(rules(good.pages[2].items)).toContain("color-contrast");
});

test("reports a crashed script, what is inside a web component, and what shows far down", async () => {
  const r = await small(["crash", "shadow", "far", "guard"]);
  expect(r.code).toBe(1);
  const [crash, shadow, far, guard] = r.pages as Page[];
  expect(rules(crash.items)).toContain("script-crash");
  for (const rule of ["color-contrast", "label", "button-name", "image-alt"]) expect.soft(rules(shadow.items)).toContain(rule);
  expect(shadow.items.filter((i) => !i.marked)).toEqual([]);
  expect(rules(far.items)).toContain("color-contrast");
  expect(guard.items).toEqual([]);
});

test("says what it did not judge, and where a long check stopped", async () => {
  const many = await json([`${base}/many`, "--widths", "1280", "--theme", "light"]);
  expect(rules(many.pages[0].items)).toContain("no-focus");
  expect(many.pages[0].skipped.join()).toContain("only the first 60 of 80 things");
  const photo = await small(["photo"]);
  expect(photo.pages[0].skipped.join(" | ")).toMatch(/contrast of \d+ pieces? of text over a picture/);
  expect(photo.pages[0].skipped.join(" | ")).toContain("hint text in 1 empty field ");
});

test("keeps each run's pictures, apart for two apps on one address, and clears only its own old ones", async () => {
  const tmp = temp();
  const args = [`${base}/account`, "--widths", "390", "--theme", "light", "--json"];
  const pictures = async (cwd = ROOT): Promise<string> => JSON.parse((await command(args, { cwd, tmp })).out).pages[0].pictures[0];
  const first = await pictures();
  const second = await pictures();
  expect(path.dirname(second)).not.toBe(path.dirname(first));
  expect(fs.existsSync(first)).toBe(true);
  const otherApp = await pictures(temp());
  expect(path.dirname(path.dirname(otherApp))).not.toBe(path.dirname(path.dirname(first)));
  // Ten runs are kept. Older ones of ours go; a file someone else put there stays, and so does its folder.
  const screen = path.dirname(path.dirname(first));
  for (let i = 0; i < 12; i++) {
    const old = path.join(screen, `2000-01-01T00-00-${String(i).padStart(2, "0")}`);
    fs.mkdirSync(old);
    fs.writeFileSync(path.join(old, "phone.png"), "");
    fs.writeFileSync(path.join(old, ".check-app"), "phone.png");
  }
  const oldest = path.join(screen, "2000-01-01T00-00-00");
  fs.writeFileSync(path.join(oldest, "note.txt"), "mine");
  fs.mkdirSync(path.join(screen, "not-ours"));
  await pictures();
  expect(fs.readdirSync(screen).filter((n) => fs.existsSync(path.join(screen, n, ".check-app"))).length).toBe(10);
  expect(fs.readdirSync(screen)).toContain("not-ours");
  expect(fs.readdirSync(oldest)).toEqual(["note.txt"]);
  expect(fs.existsSync(path.join(screen, "2000-01-01T00-00-01"))).toBe(false);
  expect(fs.existsSync(first)).toBe(true);
});
