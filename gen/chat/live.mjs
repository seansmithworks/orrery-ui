// npm run chat:live [-- --model sonnet|opus|haiku] [--port 4960]
// Orrery's chat with a real model behind it, on this Mac only. It builds the page (gen/chat/page.tsx), serves it at one
// address and passes each question to the headless `claude` command, as gen/loop does: your own sign-in, no key, no
// tools, no settings and nothing saved. The model's text streams straight back.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { spawn } from 'node:child_process';
import { buildPrompt } from './prompt.mjs';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const HOST = '127.0.0.1';
const PORT = 4960;
const LIMIT = 200_000;
const TIMEOUT_MS = 2 * 60 * 1000;
const BIN = process.env.CLAUDE_BIN ?? path.join(os.homedir(), '.local/bin/claude');
const LEAN = ['-p', '--max-turns', '1', '--tools', '', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--no-session-persistence'];
// Without this the command puts the contents of any file a message names (@/path) in front of the model. A message is only
// ever text here: it comes from a person, a fact or a button the model drew.
const LITERAL = { CLAUDE_CODE_DISABLE_ATTACHMENTS: '1' };
/** The app the page shows (page.tsx). What is particular to it is said here, not in the rules. */
const APP = {
  app: 'Kitchen',
  about: 'It keeps what is on the shelf and how many days each thing has left, what was spent on food each week, and a few recipes. How the kitchen is doing means both the shelf and the spending. Food with days left is still good.',
};

/** Runs the command once. onText gets the words as they are written; done resolves when it has ended well. */
function ask({ bin, model, system, question, onText }) {
  const child = spawn(bin, [...LEAN, '--model', model, '--system-prompt', system], { cwd: os.tmpdir(), env: { ...process.env, ...LITERAL }, stdio: ['pipe', 'pipe', 'pipe'] });
  let last;
  const stop = () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    last ??= setTimeout(() => child.kill('SIGKILL'), 1000);
  };
  const timer = setTimeout(stop, TIMEOUT_MS);
  const done = new Promise((resolve, reject) => {
    let buffer = '';
    let said = '';
    let result;
    const read = (line) => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') onText(event.event.delta.text);
      if (event.type === 'result') result = event;
    };
    child.stdout.setEncoding('utf8').on('data', (piece) => {
      const lines = (buffer + piece).split('\n');
      buffer = lines.pop();
      lines.forEach(read);
    });
    child.stderr.setEncoding('utf8').on('data', (piece) => (said = (said + piece).slice(-2000)));
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      clearTimeout(last);
      read(buffer);
      if (code === 0 && result && !result.is_error) resolve();
      else reject(new Error(String(result?.result || said || `it ended with ${code ?? 'a signal'}`).trim().slice(0, 300)));
    });
    child.stdin.end(question);
  });
  return { done, stop };
}

/** What was sent, or nothing when it is too long, isn't JSON or never finished. */
const body = async (request) => {
  let text = '';
  try {
    for await (const piece of request.setEncoding('utf8')) if ((text += piece).length > LIMIT) return undefined;
    return JSON.parse(text);
  } catch { return undefined; }
};
const isTurn = (m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string';

/**
 * The server: `files` is the page, path to { type, body }, and POST /ask answers a question. Only a page it served
 * itself may ask: the address a request names must be this one (another name for this Mac would get past a browser's own
 * check), and so must the page it comes from.
 */
export function createLive({ files = {}, model = 'sonnet', bin = BIN, log = console.error } = {}) {
  const running = new Set();
  const server = http.createServer({ maxHeaderSize: LIMIT }, async (request, response) => {
    const refuse = (status, why) => response.writeHead(status, { 'content-type': 'text/plain' }).end(why);
    const { port } = server.address();
    const { host, origin } = request.headers;
    if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) return refuse(403, 'Wrong address.');
    if (!URL.canParse(request.url, `http://${host}`)) return refuse(404, 'Not here.');
    const { pathname, searchParams } = new URL(request.url, `http://${host}`);

    if (pathname !== '/ask') {
      const file = Object.hasOwn(files, pathname) ? files[pathname] : undefined;
      if (!file || request.method !== 'GET') return refuse(404, 'Not here.');
      return response.writeHead(200, { 'content-type': file.type, 'cache-control': 'no-store', 'x-frame-options': 'DENY' }).end(file.body);
    }
    if (origin !== `http://${host}`) return refuse(403, 'Only its own page may ask.');
    if (request.method !== 'POST' || request.headers['content-type'] !== 'application/json') return refuse(400, 'Send JSON.');
    const messages = (await body(request))?.messages;
    let facts;
    try { facts = JSON.parse(searchParams.get('facts')); } catch { /* refused below */ }
    if (!facts || !Array.isArray(messages) || !messages.every(isTurn) || messages.at(-1)?.role !== 'user') return refuse(400, 'Send the facts, and messages that end with a question.');

    // Stop, a closed page and a dropped connection all end here, and end the command with them.
    if (response.destroyed) return;
    const { system, user } = buildPrompt({ ...APP, facts, history: messages.slice(0, -1).map(({ role, content }) => ({ role, text: content })), ask: messages.at(-1).content });
    const run = ask({
      bin,
      model,
      system,
      question: user,
      onText: (text) => {
        if (!response.headersSent) response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        response.write(text);
      },
    });
    running.add(run);
    let left = false;
    response.on('close', () => {
      left = !response.writableFinished;
      run.stop();
    });
    try {
      await run.done;
      if (!response.headersSent) throw new Error('it said nothing');
      response.end();
    } catch (error) {
      if (left) return;
      log(`The claude command didn't answer: ${error.message}`);
      // Ended cleanly, half a reply would read as a whole one.
      if (response.headersSent) response.destroy();
      else refuse(502, 'No answer.');
    } finally {
      running.delete(run);
    }
  });
  server.on('close', () => running.forEach((run) => run.stop()));
  return server;
}

/** Listens on `port`, or on the next one that is free. Resolves to the address. */
export async function listen(server, port = PORT) {
  for (let at = port; ; at++) {
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(at, HOST, () => {
          server.off('error', reject);
          resolve();
        });
      });
      return `http://${HOST}:${server.address().port}`;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || at >= port + 50) throw error;
    }
  }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

/** The page, built in memory: nothing is written, and no dev server is left open to other pages. */
export async function buildPage(model) {
  const { build } = await import('vite');
  const { default: react } = await import('@vitejs/plugin-react');
  const { output } = await build({
    configFile: false,
    root: here,
    logLevel: 'error',
    plugins: [react()],
    define: { __MODEL__: JSON.stringify(model) },
    build: { write: false, chunkSizeWarningLimit: 10_000 },
  });
  const files = Object.fromEntries(output.map((f) => [`/${f.fileName}`, { type: TYPES[path.extname(f.fileName)] ?? 'application/octet-stream', body: f.type === 'chunk' ? f.code : f.source }]));
  return { ...files, '/': files['/index.html'] };
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
  const model = flag('model', 'sonnet');
  const port = Number(flag('port', PORT));
  if (!/^[a-z][\w.-]*$/i.test(model ?? '')) return stop('--model takes a name, such as sonnet, opus or haiku.');
  if (!Number.isInteger(port) || port < 1024 || port > 65000) return stop('--port takes a number from 1024 to 65000.');
  if (!fs.existsSync(BIN)) return stop(`The claude command isn't at ${BIN}. Set CLAUDE_BIN to where it is.`);
  const server = createLive({ files: await buildPage(model), model });
  console.log(await listen(server, port));
  const close = () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, close);
}
function stop(why) {
  console.error(why);
  process.exitCode = 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === url.fileURLToPath(import.meta.url)) await main();
