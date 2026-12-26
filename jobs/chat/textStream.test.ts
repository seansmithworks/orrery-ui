import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { textStream } from "./textStream";

afterEach(() => vi.unstubAllGlobals());

const signal = () => new AbortController().signal;
const turns = [{ role: "user" as const, text: "Hi" }];
async function read(reply: AsyncIterable<string>) {
  const out: string[] = [];
  for await (const piece of reply) out.push(piece);
  return out;
}
const answers = (response: Response) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const bytes = (...chunks: number[][]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(new Uint8Array(chunk));
      c.close();
    },
  });

it("posts the turns as JSON and yields the text", async () => {
  const fetch = answers(new Response("Hello"));
  const reply = textStream("/api/chat", { headers: { authorization: "Bearer t" }, credentials: "include" });
  expect((await read(reply(turns, { signal: signal() }))).join("")).toBe("Hello");
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("/api/chat");
  expect(init.method).toBe("POST");
  expect(init.credentials).toBe("include");
  expect(JSON.parse(init.body as string)).toEqual({ messages: [{ role: "user", content: "Hi" }] });
  const headers = new Headers(init.headers);
  expect(headers.get("content-type")).toBe("application/json");
  expect(headers.get("authorization")).toBe("Bearer t");
});

it("keeps a letter that is split across two chunks whole", async () => {
  const [a, b, c, d] = [...new TextEncoder().encode("🚀")];
  answers(new Response(bytes([a], [b, c], [d])));
  expect(await read(textStream("/x")(turns, { signal: signal() }))).toEqual(["🚀"]);
});

it("throws on an answer that is not OK", async () => {
  answers(new Response("secret trace", { status: 500 }));
  await expect(read(textStream("/x")(turns, { signal: signal() }))).rejects.toThrow("500");
});

it("throws when there is no body", async () => {
  answers(new Response(null));
  await expect(read(textStream("/x")(turns, { signal: signal() }))).rejects.toThrow("no body");
});

// A wrong answer with status 200 must not read as a finished reply.
it.each(["text/html; charset=utf-8", "application/json", "application/problem+json", "text/event-stream"])(
  "throws on %s, and says what arrived",
  async (type) => {
    answers(new Response("<p>Sign in</p>", { headers: { "content-type": type } }));
    await expect(read(textStream("/x")(turns, { signal: signal() }))).rejects.toThrow(
      new RegExp(`${type.split(";")[0].replace("+", "\\+")}.*text/plain.*useAiSdk`),
    );
  },
);

it("takes an answer with no content type", async () => {
  answers(new Response(bytes([72, 105])));
  expect(await read(textStream("/x")(turns, { signal: signal() }))).toEqual(["Hi"]);
});

it.each(["the app's", "ours"])("aborts on %s signal when both are given", async (which) => {
  const app = new AbortController();
  const ours = new AbortController();
  const fetch = answers(new Response("x"));
  await read(textStream("/x", { signal: app.signal })(turns, { signal: ours.signal }));
  (which === "ours" ? ours : app).abort();
  expect(fetch.mock.calls[0][1].signal!.aborted).toBe(true);
});

/** A real server, for what only a real connection shows. */
async function served(run: (url: string) => Promise<void>, finish: "drop" | "hold") {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/plain" });
    response.write("Half", () => {
      if (finish === "drop") setTimeout(() => response.socket!.destroy(), 20);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

it("throws when the connection drops, rather than ending quietly", async () => {
  await served(async (url) => {
    const got: string[] = [];
    await expect(
      (async () => {
        for await (const piece of textStream(url)(turns, { signal: signal() })) got.push(piece);
      })(),
    ).rejects.toThrow();
    expect(got.join("")).toBe("Half");
  }, "drop");
});

it("throws when aborted", async () => {
  await served(async (url) => {
    const controller = new AbortController();
    await expect(
      (async () => {
        for await (const _ of textStream(url)(turns, { signal: controller.signal })) controller.abort();
      })(),
    ).rejects.toThrow(/abort/i);
  }, "hold");
});
