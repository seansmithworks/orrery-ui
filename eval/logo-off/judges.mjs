// Judges. Each takes a task ({prompt, images: [{label, path}]}) and returns {text, costUsd, tokens, model}.
// The harness owns validation and the single retry (ask() below); a judge only makes one call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { parseReply } from './tasks.mjs';

const TIMEOUT_MS = 6 * 60 * 1000;

function run(bin, args, { input, cwd } = {}) {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { cwd, env: process.env, stdio: [input == null ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }); });
    if (input != null) child.stdin.end(input);
  });
}

// Claude: headless `claude -p` with context loading stripped (no tools, settings, MCP, slash commands or session file),
// one turn. Images go inline as base64 content blocks over stream-json, so the model needs no Read tool.
// Subscription auth, no API key. Default model.
// The Claude judge is pinned with --model so a round cannot drift onto another default; override with CLAUDE_MODEL.
export const CLAUDE_MODEL_DEFAULT = 'claude-opus-5-5';
export const claudeModel = () => process.env.CLAUDE_MODEL || CLAUDE_MODEL_DEFAULT;
const CLAUDE_FLAGS = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--max-turns', '1', '--tools', '',
  '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--no-session-persistence',
  '--system-prompt', 'You are a careful visual design judge. You output only what is asked.'];

async function claude(task, prompt) {
  const content = [];
  for (const im of task.images) {
    content.push({ type: 'text', text: `Image ${im.label}:` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(im.path).toString('base64') } });
  }
  content.push({ type: 'text', text: prompt });
  const msg = JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n';
  const { code, out, err } = await run(process.env.CLAUDE_BIN ?? 'claude', [...CLAUDE_FLAGS, '--model', claudeModel()], { input: msg, cwd: os.tmpdir() });
  const last = out.trim().split('\n').reverse().map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((r) => r?.type === 'result');
  if (!last) throw new Error(`claude exit ${code}: ${(err || out).slice(0, 400)}`);
  if (last.is_error) throw new Error(`claude error: ${String(last.result).slice(0, 400)}`);
  return { text: last.result, costUsd: last.total_cost_usd ?? 0, tokens: last.usage, model: Object.keys(last.modelUsage ?? {}).join(',') || claudeModel(), pinnedModel: claudeModel() };
}

// GPT: `codex exec` on the ChatGPT plan login, read-only sandbox, ephemeral, images attached with -i. The image order is
// stated in the prompt because codex attaches files without captions.
async function codex(task, prompt) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logo-off-codex-'));
  const last = path.join(dir, 'last.txt');
  const order = `The ${task.images.length} attached images are, in order: ${task.images.map((i) => i.label).join(', ')}. Do not run any commands; answer from the images.\n\n`;
  const args = ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-c', `model_reasoning_effort="${process.env.CODEX_EFFORT ?? 'medium'}"`, '-o', last,
    ...task.images.flatMap((i) => ['-i', i.path]), '--', order + prompt];
  try {
    const { code, out, err } = await run(process.env.CODEX_BIN ?? 'codex', args, { input: '', cwd: dir });
    const log = `${out}\n${err}`;
    if (!fs.existsSync(last)) throw new Error(`codex exit ${code}: ${log.slice(-400)}`);
    const tokens = Number((/tokens used\s*\n\s*([\d,]+)/.exec(log)?.[1] ?? '0').replace(/,/g, ''));
    const model = /^model: (.+)$/m.exec(log)?.[1] ?? 'codex';
    return { text: fs.readFileSync(last, 'utf8'), costUsd: 0, tokens: { total: tokens }, model };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Gemini: REST generateContent with inline images. Enabled only when GEMINI_API_KEY and GEMINI_MODEL are set.
// Not yet exercised against the live API (no key as of round w0).
async function gemini(task, prompt) {
  const parts = task.images.flatMap((im) => [{ text: `Image ${im.label}:` }, { inline_data: { mime_type: 'image/png', data: fs.readFileSync(im.path).toString('base64') } }]);
  parts.push({ text: prompt });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL}:generateContent`;
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body: JSON.stringify({ contents: [{ role: 'user', parts }] }) });
  const j = await res.json();
  if (!res.ok) throw new Error(`gemini ${res.status}: ${JSON.stringify(j).slice(0, 400)}`);
  return { text: j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '', costUsd: null, tokens: j.usageMetadata, model: process.env.GEMINI_MODEL };
}

// Stub, for the harness test only: answers from task.truth (never sent to a real judge); on a signature task, it says each move
// is present exactly where the brand claims it. LOGO_OFF_STUB=flaky makes the
// first reply of every task unparseable, to exercise the retry.
async function stub(task, prompt, attempt) {
  if (process.env.LOGO_OFF_STUB === 'flaky' && attempt === 0) return { text: 'not json', costUsd: 0, tokens: {}, model: 'stub' };
  const text = task.kind === 'match'
    ? JSON.stringify({ pairs: task.truth, note: 'stub oracle' })
    : task.kind === 'signature'
      ? JSON.stringify({ moves: Object.fromEntries(task.moves.map((m) => [m.id, { product: m.where !== 'settings', settings: m.where !== 'product' }])), note: 'stub follows the claims' })
      : JSON.stringify({ better: (task.truth.A.endsWith('-with') ? 'A' : 'B') === 'A' ? (process.env.LOGO_OFF_STUB === 'against' ? 'B' : 'A') : (process.env.LOGO_OFF_STUB === 'against' ? 'A' : 'B'), reason: 'stub prefers the with arm (LOGO_OFF_STUB=against: the without arm)' });
  return { text, costUsd: 0, tokens: {}, model: 'stub' };
}

export const JUDGES = { claude, gpt: codex, gemini, stub };

/** Which judges run by default: Claude and GPT, plus Gemini once its key is present. */
export function defaultJudges() {
  return ['claude', 'gpt', ...(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL ? ['gemini'] : [])];
}

export const JUDGE_PINS = () => ({ claude: claudeModel() });

/** Every image path handed to a judge, for the selftest to inspect. Cleared by the caller. */
export const judgedPaths = [];

/**
 * Copies a task's images to a fresh folder under neutral names (the label: A.png, B.png, P1.png, S1.png), so no filename or
 * folder reveals an arm or a space. The label-to-brand mapping stays in the task and the saved record, never in a path.
 */
function neutralTask(task) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `lo-${crypto.randomBytes(6).toString('hex')}-`));
  const images = task.images.map((im) => {
    const dest = path.join(dir, `${im.label}.png`);
    fs.copyFileSync(im.path, dest);
    return { label: im.label, path: dest };
  });
  judgedPaths.push(...images.map((i) => i.path));
  return { dir, task: { ...task, images } };
}

/** One judged task: call, validate, retry once with the validation error on a bad reply. */
export async function ask(judge, task) {
  const attempts = [];
  const neutral = neutralTask(task);
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const prompt = attempt === 0 ? task.prompt : `${task.prompt}\n\nYour previous reply was invalid (${attempts.at(-1).error}). Reply with only the JSON.`;
      let r;
      try { r = await JUDGES[judge](neutral.task, prompt, attempt); } catch (e) { attempts.push({ error: e.message }); continue; }
      const rec = { text: r.text, costUsd: r.costUsd, tokens: r.tokens, model: r.model, pinnedModel: r.pinnedModel };
      try {
        const answer = parseReply(task, r.text);
        attempts.push(rec);
        return { ok: true, answer, attempts };
      } catch (e) {
        attempts.push({ ...rec, error: e.message });
      }
    }
    return { ok: false, answer: null, attempts };
  } finally {
    fs.rmSync(neutral.dir, { recursive: true, force: true });
  }
}
