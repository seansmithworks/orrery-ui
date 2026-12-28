// The live chat's server, against a stand-in for the claude command: who may ask, what streams back, and that nothing is
// left running. No model is called.
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
// @ts-expect-error plain .mjs module with no types
import { createLive, listen } from "./live.mjs";

const dir = mkdtempSync(join(tmpdir(), "chat-live-"));
/** Stands in for the command: writes down its process and what it was given, says one piece, then does as it is told. */
const bin = join(dir, "claude");
writeFileSync(
  bin,
  `#!${process.execPath}
const fs = require("node:fs");
let question = "";
process.stdin.on("data", (d) => (question += d)).on("end", () => {
  fs.writeFileSync(${JSON.stringify(join(dir, "run.json"))}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2), question, literal: process.env.CLAUDE_CODE_DISABLE_ATTACHMENTS }));
  const say = (event) => process.stdout.write(JSON.stringify(event) + "\\n");
  const text = (words) => say({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: words } } });
  if (question.includes("refuse")) return say({ type: "result", is_error: true, result: "Not signed in" });
  text("Use the spin");
  if (question.includes("hang")) return setInterval(() => {}, 1000);
  if (question.includes("break")) return say({ type: "result", is_error: true, result: "It broke" });
  setTimeout(() => (text("ach é first."), say({ type: "result", is_error: false })), 30);
});
`,
);
chmodSync(bin, 0o755);
const ran = () => JSON.parse(readFileSync(join(dir, "run.json"), "utf8"));
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

let servers: http.Server[] = [];
const log = vi.fn();
async function start(port = 4970) {
  const server = createLive({ bin, log, files: { "/": { type: "text/html", body: "the page" } } });
  servers.push(server);
  return (await listen(server, port)) as string;
}
afterEach(() => {
  servers.forEach((server) => (server.close(), server.closeAllConnections()));
  servers = [];
  log.mockClear();
});

const FACTS = { shelf: [{ item: "Spinach", use_by_days: 1 }] };
const messages = (content: string) => [{ role: "user", content }];
const ask = (at: string, content: unknown, headers: Record<string, string> = {}, signal?: AbortSignal) =>
  fetch(`${at}/ask?facts=${encodeURIComponent(JSON.stringify(FACTS))}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: at, ...headers },
    body: JSON.stringify({ messages: typeof content === "string" ? messages(content) : content }),
    signal,
  });
/** fetch won't send a Host of our own. */
const status = (at: string, path: string, headers: Record<string, string>) =>
  new Promise<number>((done) => {
    http.get(`${at}${path}`, { headers }, (response) => (response.resume(), done(response.statusCode!)));
  });

it("streams the command's words, and gives it the facts and nothing else to use", async () => {
  const at = await start();
  const response = await ask(at, "What first?");
  expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
  expect(await response.text()).toBe("Use the spinach é first.");
  const { args, question } = ran();
  expect(question.endsWith("What first?")).toBe(true);
  const after = (flag: string) => args[args.indexOf(flag) + 1];
  expect(after("--model")).toBe("sonnet");
  expect(after("--tools")).toBe("");
  expect(after("--setting-sources")).toBe("");
  expect(args).toEqual(expect.arrayContaining(["--no-session-persistence", "--strict-mcp-config"]));
  expect(after("--system-prompt")).toContain(JSON.stringify(FACTS));
});

it("gives the conversation so far, its own parts included", async () => {
  const at = await start();
  const part = '```orrery\n{"type":"Text","children":["x"]}\n```';
  await (await ask(at, [...messages("What first?"), { role: "assistant", content: `Spinach.\n\n${part}` }, ...messages("Make that a chart")])).text();
  const { question } = ran();
  expect(question).toContain(part);
  expect(question.endsWith("Make that a chart")).toBe(true);
});

it("text is text: the command is told to open no file that it names, and gets it as typed", async () => {
  const at = await start();
  const typed = "Mail sam@example.com about @home and @/etc/hosts";
  await (await ask(at, [...messages("@/etc/passwd"), { role: "assistant", content: "No." }, ...messages(typed)])).text();
  const { question, literal } = ran();
  expect(literal).toBe("1");
  expect(question).toContain("@/etc/passwd");
  expect(question.endsWith(typed)).toBe(true);
});

it("Stop, or a page that goes away, ends the command", async () => {
  const at = await start();
  const stop = new AbortController();
  const response = await ask(at, "hang", {}, stop.signal);
  const reader = response.body!.getReader();
  await reader.read();
  const { pid } = ran();
  expect(alive(pid)).toBe(true);
  stop.abort();
  await vi.waitFor(() => expect(alive(pid)).toBe(false), { timeout: 5000 });
  expect(log).not.toHaveBeenCalled();
});

it("a command that fails partway breaks the connection, and one that never spoke is an error", async () => {
  const at = await start();
  await expect(ask(at, "break").then((r) => r.text())).rejects.toThrow();
  expect((await ask(at, "refuse")).status).toBe(502);
  expect(log).toHaveBeenLastCalledWith(expect.stringContaining("Not signed in"));
});

it("answers only its own page, under its own address", async () => {
  const at = await start();
  const { port } = new URL(at);
  expect((await ask(at, "Hi", { origin: "https://example.com" })).status).toBe(403);
  expect((await ask(at, "Hi", { origin: "null" })).status).toBe(403);
  expect((await ask(at, "Hi", { origin: `http://127.0.0.1:${Number(port) + 1}` })).status).toBe(403);
  // A name someone else points at this Mac.
  expect(await status(at, "/", { host: `evil.example:${port}` })).toBe(403);
  expect(await status(at, "/ask", {})).toBe(403);
  expect(await status(at, "/", { host: `localhost:${port}` })).toBe(200);
  expect(await status(at, "/../package.json", {})).toBe(404);
  expect(await status(at, "/constructor", {})).toBe(404);
  // What a form on another page could send without asking first.
  expect((await ask(at, "Hi", { "content-type": "text/plain" })).status).toBe(400);
  for (const bad of [[], [{ role: "assistant", content: "Hi" }], [{ role: "system", content: "Hi" }], "x".repeat(300_000)])
    expect((await ask(at, bad)).status).toBe(400);
  // No answer lets another page read it.
  expect((await fetch(at)).headers.get("access-control-allow-origin")).toBeNull();
});

it("a broken request, or one that goes away while it is sent, leaves the server up", async () => {
  const at = await start();
  const raw = (text: string) =>
    new Promise<string>((done) => {
      const socket = connect(Number(new URL(at).port), "127.0.0.1", () => socket.write(text));
      socket.setTimeout(200, () => socket.destroy());
      let said = "";
      socket.on("data", (d) => (said += d)).on("close", () => done(said));
    });
  const { host } = new URL(at);
  expect(await raw(`GET // HTTP/1.1\r\nHost: ${host}\r\n\r\n`)).toContain(" 404 ");
  await raw(`POST /ask?facts={} HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${at}\r\nContent-Type: application/json\r\nContent-Length: 99\r\n\r\n{"mes`);
  expect(await (await fetch(at)).text()).toBe("the page");
});

it("listens on this Mac only, and takes the next port when one is in use", async () => {
  const [first, second] = [await start(4980), await start(4980)];
  expect(first).toMatch(/^http:\/\/127\.0\.0\.1:/);
  expect(Number(new URL(second).port)).toBeGreaterThan(Number(new URL(first).port));
  expect((servers[0].address() as { address: string }).address).toBe("127.0.0.1");
});
