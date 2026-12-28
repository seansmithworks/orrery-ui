// node gen/chat/run.mjs --prompt <module.mjs> [--model sonnet|haiku|opus] [--runs 3] [--out <dir>] [--only <id>[,<id>]]
// Asks every question N times, four calls at a time, and writes <out>/replies.json for score.mjs, with the hidden
// questions' replies apart in <out>/hidden/replies.json.
// The prompt module exports buildPrompt({ app, about, facts, history, ask }) returning { system, user }.
// history is [{ role: 'user' | 'assistant', text }], possibly empty.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { claudeCall } from './claude.mjs';
import { loadSet, factsFor, hiddenPath } from './score.mjs';

const CONCURRENCY = 4;

export async function runSet({ set, buildPrompt, call, runs = 3, only, log = () => {} }) {
  const questions = set.questions.filter((q) => !only || only.includes(q.id));
  const tasks = Array.from({ length: runs }, (_, k) => questions.map((q) => ({ q, run: k + 1 }))).flat();
  const out = new Array(tasks.length);
  let next = 0;
  let failing = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < tasks.length && failing < CONCURRENCY) {
      const n = next++;
      const { q, run } = tasks[n];
      try {
        const prompt = await buildPrompt({ app: q.app, about: set.apps[q.app].about, facts: factsFor(set, q), history: q.history ?? [], ask: q.ask });
        const r = await call(prompt);
        out[n] = { id: q.id, run, text: r.text, ms: r.ms, costUsd: r.costUsd };
        failing = 0;
      } catch (e) {
        out[n] = { id: q.id, run, error: e.message };
        failing++;
      }
      // For a hidden question the id alone: an error can quote what came back.
      log(`${q.id} #${run}: ${out[n].error ? `FAILED${q.hidden ? '' : ` ${out[n].error}`}` : 'done'}`);
    }
  }));
  return { replies: out.filter(Boolean), aborted: failing >= CONCURRENCY };
}

/** Writes the replies, the hidden questions' ones apart. Returns the file to hand to score.mjs. */
export function writeReplies(set, replies, out) {
  const hidden = new Set(set.questions.filter((q) => q.hidden).map((q) => q.id));
  const file = path.join(out, 'replies.json');
  for (const [to, list] of [[file, replies.filter((r) => !hidden.has(r.id))], [hiddenPath(file), replies.filter((r) => hidden.has(r.id))]]) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, JSON.stringify(list, null, 2));
  }
  return file;
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
  const file = flag('prompt');
  const runs = Number(flag('runs', '3'));
  if (!file || !Number.isInteger(runs) || runs < 1) { console.error('usage: node gen/chat/run.mjs --prompt <module.mjs> [--model m] [--runs 3] [--out dir] [--only ids]'); process.exit(2); }
  const { buildPrompt } = await import(url.pathToFileURL(path.resolve(file)).href);
  if (typeof buildPrompt !== 'function') { console.error(`${file} does not export buildPrompt`); process.exit(2); }
  const model = flag('model', 'sonnet');
  const out = path.resolve(flag('out', path.join(os.tmpdir(), `gen-chat-${model}`)));
  const only = flag('only')?.split(',');
  const set = loadSet(flag('questions'));
  const { replies, aborted } = await runSet({ set, buildPrompt, call: claudeCall(model), runs, only, log: (s) => console.error(s) });
  if (!replies.length) { console.error('no question matches --only'); process.exit(2); }
  console.log(writeReplies(set, replies, out));
  if (aborted) { console.error('stopped early: four calls in a row failed'); process.exit(3); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) await main();
