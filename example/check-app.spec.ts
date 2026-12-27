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
  blank: page(""),
  // Unfinished, each in a way that reads like a screen.
  fetching: page("<main><h1>Team</h1><p>Fetching members…</p></main>"),
  moment: page("<main><h1>Team</h1><p>Loading, one moment…</p></main>"),
  couldnt: page("<main><h1>Team</h1><p>We couldn't load your team.</p></main>"),
  spinner: page('<main><h1>Team</h1><div style="width:40px;height:40px;border:4px solid #ccc;border-radius:50%;animation:t 1s linear infinite"></div></main>', "@keyframes t{to{transform:rotate(1turn)}}"),
  // Finished screens that talk about such things, and one that is late.
  status: page("<main><h1>Shipment</h1><p>Status</p><p>Loading</p></main>"),
  inside: page('<main><h1>Team</h1><x-list></x-list><iframe src="framed" title="More"></iframe></main><script>customElements.define("x-list",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML="<p>Ana Ruiz</p>"}})</script>'),
  framed: page("<p>Bo Chen</p>"),
  late: page('<h1>Team</h1><main id="m"><p>Loading members…</p></main><script>setTimeout(()=>m.innerHTML="<p style=color:#ccc>Faint member list arrives late</p>",7000)</script>'),
  // Sends after it has loaded, while it still shimmers.
  shimmer: page('<main><h1>Team</h1><button class="shimmer-button">Invite</button></main><script>addEventListener("load",()=>{setTimeout(()=>fetch("sent-late-post",{method:"POST"}),4000);setTimeout(()=>navigator.sendBeacon("sent-late-beacon","x"),6000)})</script>', ".shimmer-button{height:400px}"),
  // Workers started before the lock, one inside another, told to send after it; and workers asked for after it.
  workers: page(`<main><h1>Team</h1>${"<button>Member</button> ".repeat(30)}</main><script>
const code=(n)=>'const s=new WebSocket("ws://'+location.host+'/w");const say=()=>{s.send("x");fetch("'+location.origin+'/sent-'+n+'",{method:"POST"}).catch(()=>{})};fetch("'+location.origin+'/ran-'+n+'");';
const blob=(src)=>URL.createObjectURL(new Blob([src],{type:"text/javascript"}));
const Kept=Worker;
const inner=code("inner")+'onmessage=()=>say();';
const outer=code("outer")+'const w=new Worker(URL.createObjectURL(new Blob(['+JSON.stringify(inner)+'])));onmessage=()=>{say();w.postMessage(1);new Worker(URL.createObjectURL(new Blob([s.url&&'+JSON.stringify(code("fromworker")+'s.onopen=say;')+'])))};';
const first=new Worker(blob(outer));
addEventListener("focusin",()=>{first.postMessage(1);new Worker(blob(code("late")+'s.onopen=say;'));new Kept(blob(code("kept")+'s.onopen=say;'))},{once:true});</script>`),
  newTab: page(`<main><h1>Team</h1><button>Ana</button><iframe srcdoc="<p>hi</p>" title="f"></iframe></main><script>addEventListener("focusin",()=>{const a=document.createElement("a");a.href="/elsewhere";a.target="_blank";a.click();frames[0].open("/elsewhere")},{once:true})</script>`),
  afterStop: page(`<main><h1>Team</h1><button>Ana</button></main><script>addEventListener("focusin",()=>fetch("sent-crash",{method:"POST"}).catch(()=>setTimeout(()=>{throw new Error("no answer")})),{once:true})</script>`),
  busyLoop: page(`<main><h1>Team</h1></main><script>addEventListener("load",()=>setTimeout(()=>{for(;;);},100))</script>`),
  // The words are there, or were, and the screen is not the one they name.
  vanish: page('<main id="m"><h1>Team</h1><p>Ana Ruiz</p></main><script>addEventListener("load",()=>setTimeout(()=>m.innerHTML="<h1>Something went wrong</h1>",600))</script>'),
  seeThrough: page('<h1>Team</h1><p>Loading your team…</p><main style="opacity:0"><ul><li>Ana Ruiz</li></ul></main>'),
  covered: page('<main><h1>Team</h1><p>Ana Ruiz</p></main><div style="position:fixed;inset:0;background:#fff;padding:24px">Loading your team…</div>'),
  halfCovered: page('<main><h1>Team</h1><p>Ana Ruiz</p></main><div style="position:fixed;inset:0;background:rgba(255,255,255,.6);padding-top:300px">Loading your team…</div>'),
  // A list row with a clear link laid over it, in both the usual ways.
  stretched: page('<main><h1>Team</h1><ul><li style="position:relative"><span>Ana Ruiz</span> <a href="/ana" aria-label="Open Ana" style="position:absolute;inset:0"></a></li><li style="position:relative"><span>Bo Chen</span> <a class="s" href="/bo">Open</a></li></ul></main>', ".s::after{content:'';position:absolute;inset:0}"),
  offside: page('<main><h1>Team</h1><p style="position:absolute;left:-9999px">Ana Ruiz</p><p>Loading your team…</p></main>'),
  wide: page('<main><h1>Team</h1><p class="w">Ana Ruiz</p></main>', "@media (max-width:600px){.w{display:none}}"),
  // Finished screens whose words are further down, under a header that stays.
  below: page('<main><h1>Team</h1><div style="height:3000px"></div><p>Ana Ruiz</p></main>'),
  sticky: page('<header style="position:sticky;top:0;height:120px;background:#eee">Orrery</header><main><h1>Team</h1><div style="height:1500px"></div><p>Ana Ruiz</p><div style="height:1500px"></div></main>'),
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
// A limit well over the command's own 90 s: this machine may be busy.
const command = (args: string[], { cwd = ROOT, tmp = "", limit = "200" } = {}) =>
  new Promise<{ code: number; out: string }>((done) => {
    const env = { ...process.env, CHECK_APP_LIMIT: limit, ...(tmp && { TMPDIR: tmp }) };
    execFile(process.execPath, [path.join(ROOT, "scripts/check-app.mjs"), ...args], { cwd, env, maxBuffer: 1 << 24, timeout: 210_000 }, (error, stdout, stderr) =>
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
type Page = { items: Item[]; error: string | null; absent?: string; skipped: string[]; pictures: string[] };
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
  const r = await json([`${base}/fine.html`, "--has", "Invite someone"]);
  expect(r.pages[0].items).toEqual([]);
  expect(r.code).toBe(0);
  expect(r.pages[0].pictures.map((p: string) => path.basename(p))).toContain("phone-dark.png");
});

test("lets nothing but plain reads out once the screen is there, and no form at all", async () => {
  const r = await run([`${base}/traps.html`]);
  expect(sent()).toEqual([]);
  expect(r.out).toMatch(/anything that needed the \d+ things the page tried to send or do after your screen appeared/);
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

test("passes a screen only when the words named for it are there", async () => {
  const unfinished = ["fetching", "moment", "couldnt", "spinner"];
  const r = await small(unfinished, "--has", "Ana Ruiz");
  expect(r.code).toBe(2);
  for (const p of r.pages) expect.soft(p.absent).toMatch(/^Your screen didn't appear on the phone \(390 px wide\): I waited 15 s for 'Ana Ruiz'\..*the page titled "Page", headed "Team"/);
  expect(r.pages[0].pictures.length).toBe(2);
});

test("waits for the words in a web component, in a frame of the same site, and seven seconds late", async () => {
  for (const [name, has] of [["inside", "Ana Ruiz"], ["inside", "Bo Chen"], ["status", "Shipment"]]) {
    const ok = await run([`${base}/${name}`, "--widths", "390", "--theme", "light", "--has", has]);
    expect.soft(ok.code, ok.out).toBe(0);
  }
  const late = await small(["late"], "--has", "arrives late");
  expect(rules(late.pages[0].items)).toContain("color-contrast");
});

test("passes only while the words are still there to be seen", async () => {
  const names = ["vanish", "seeThrough", "covered", "offside", "halfCovered"];
  const r = await small(names, "--has", "Ana Ruiz");
  const said = Object.fromEntries(r.pages.map((p: Page, i: number) => [names[i], p.absent ?? "passed"]));
  expect.soft(said.vanish).toContain("Your words went away on the phone (390 px wide)");
  expect.soft(said.seeThrough).toContain("Your words are hidden on the phone (390 px wide)");
  expect.soft(said.covered).toContain("Your words are hidden on the phone (390 px wide)");
  expect.soft(said.offside).toContain("Your words are hidden on the phone (390 px wide)");
  expect.soft(said.halfCovered).toContain("Your words are hidden on the phone (390 px wide)");
  expect(r.code).toBe(2);
  const wide = await run([`${base}/wide`, "--theme", "light", "--has", "Ana Ruiz"]);
  expect(wide.code).toBe(2);
  expect(wide.out).toContain("Your screen didn't appear on the phone (390 px wide)");
});

test("passes words below the fold, also under a header that stays", async () => {
  const r = await small(["below", "sticky"], "--has", "Ana Ruiz");
  expect(r.pages.map((p: Page) => p.absent ?? "passed")).toEqual(["passed", "passed"]);
  expect(r.code).toBe(0);
});

test("passes words under a clear link laid over their row", async () => {
  for (const has of ["Ana Ruiz", "Bo Chen"]) {
    const r = await small(["stretched"], "--has", has);
    expect.soft(r.pages[0].absent ?? "passed").toBe("passed");
  }
});

test("without --has, never passes a clean page", async () => {
  const r = await run([`${base}/fetching`, "--widths", "390", "--theme", "light"]);
  expect(r.code).toBe(2);
  expect(r.out).toContain("I can't tell whether this is the finished screen. Look at the picture, or run it again with --has");
  expect(r.out).not.toContain("Nothing to fix was found");
  const empty = await small(["blank"]);
  expect(empty.pages[0].error).toContain("nothing is drawn");
  expect(empty.code).toBe(2);
});

test("sends nothing once the screen is there, also from a page that goes on shimmering", async () => {
  await small(["shimmer"]);
  expect(sent()).toEqual([]);
});

test("sends nothing from a worker, one inside another included, and starts no new one", async () => {
  const r = await small(["workers"]);
  // The two that were there ran; the ones asked for afterwards never did.
  expect(asked.filter((a) => a.startsWith("GET /ran-")).sort()).toEqual(["GET /ran-inner", "GET /ran-outer"]);
  expect(sent()).toEqual([]);
  expect(r.pages[0].skipped.join()).toMatch(/tried to send or do/);
});

test("never ends in a stack trace when the page opens a window", async () => {
  const tab = await run([`${base}/newTab`, "--widths", "390", "--theme", "light"]);
  expect(tab.out).not.toMatch(/\n\s+at |node:internal/);
  expect(tab.out).toContain("check-app  ");
});

test("never hides a crash that came after something was stopped", async () => {
  const crash = await small(["afterStop"]);
  expect(crash.pages[0].items.flatMap((i: Item) => i.problems)).toContainEqual(expect.objectContaining({ rule: "script-crash", level: "look" }));
});

test("gives up on a page in time, and says so", async () => {
  const stuck = await command([`${base}/busyLoop`, "--widths", "390", "--theme", "light", "--out", temp()], { limit: "20" });
  expect(stuck.code, stuck.out).toBe(2);
  expect(stuck.out).toContain("did not finish within 20 s");
});

test("reports a crashed script, what is inside a web component, and what shows far down", async () => {
  const r = await small(["crash", "shadow", "far", "guard"]);
  // Two, not one: the clean one among them was not named, so it may not be finished.
  expect(r.code).toBe(2);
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
  const args = [`${base}/status`, "--widths", "390", "--theme", "light", "--json"];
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
    fs.writeFileSync(path.join(old, ".check-app"), `${path.basename(old)}\nphone.png`);
  }
  const oldest = path.join(screen, "2000-01-01T00-00-00");
  fs.writeFileSync(path.join(oldest, "note.txt"), "mine");
  fs.mkdirSync(path.join(screen, "not-ours"));
  // A run someone renamed to keep is theirs.
  const renamed = path.join(screen, "1999 the good one");
  fs.mkdirSync(renamed);
  fs.writeFileSync(path.join(renamed, "phone.png"), "");
  fs.writeFileSync(path.join(renamed, ".check-app"), "1999-01-01T00-00-00\nphone.png");
  await pictures();
  expect(fs.readdirSync(screen).filter((n) => fs.existsSync(path.join(screen, n, ".check-app"))).length).toBe(11);
  expect(fs.readdirSync(renamed).sort()).toEqual([".check-app", "phone.png"]);
  expect(fs.readdirSync(screen)).toContain("not-ours");
  expect(fs.readdirSync(oldest)).toEqual(["note.txt"]);
  expect(fs.existsSync(path.join(screen, "2000-01-01T00-00-01"))).toBe(false);
  expect(fs.existsSync(first)).toBe(true);
});
