// node gen/loop/run.mjs [--out <dir>] [--model sonnet|haiku|opus] [--only <id>[,<id>]]
// For each prompt in prompts.json: model -> tree -> checkTree -> up to 2 repair rounds. Writes <out>/results.json, trees/<id>.json, summary.md.
// The model call is the headless claude CLI with context loading stripped (a bare `claude -p` loads ~500k tokens a call). No API key.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import url from 'node:url';
import { spawn } from 'node:child_process';
import { checkTree, loadCatalog } from '../check.mjs';
import { buildSystem } from './system.mjs';
import { runPrompt, pool, summarise } from './loop.mjs';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const TIMEOUT_MS = 5 * 60 * 1000;
const CONCURRENCY = 4;
const BIN = process.env.CLAUDE_BIN ?? path.join(os.homedir(), '.local/bin/claude');

const LEAN = ['-p', '--max-turns', '1', '--tools', '', '--output-format', 'json', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--no-session-persistence'];

/** One lean `claude -p` call: the user message on stdin, the instructions as the system prompt. */
export function claudeCall(model) {
  return ({ system, user }) => new Promise((resolve, reject) => {
    const t0 = Date.now();
    const child = spawn(BIN, [...LEAN, '--model', model, '--system-prompt', system], { cwd: os.tmpdir(), env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      let r;
      try { r = JSON.parse(out); } catch { return reject(new Error(`claude exit ${code}: ${(err || out).slice(0, 300)}`)); }
      if (Array.isArray(r)) r = [...r].reverse().find((x) => x?.type === 'result');
      if (!r || r.is_error) return reject(new Error(`claude error: ${String(r?.result ?? err).slice(0, 300)}`));
      resolve({ text: r.result, tokens: r.usage ? { in: r.usage.input_tokens, out: r.usage.output_tokens, cacheRead: r.usage.cache_read_input_tokens, cacheWrite: r.usage.cache_creation_input_tokens } : undefined, costUsd: r.total_cost_usd, ms: Date.now() - t0 });
    });
    child.stdin.end(user);
  });
}

export function table(results, summary, model) {
  const rows = results.map((r) => `| ${r.id} | ${r.attempts} | ${r.validFirstTime ? 'yes' : 'no'} | ${r.validAfterRepair ? 'yes' : 'no'} | ${r.valid ? 'valid' : 'never valid'} | ${r.rulesPerAttempt.map((a) => a.join('+') || 'ok').join(' > ')} | ${Math.round(r.ms / 1000)}s |`);
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).join(', ') || 'none';
  return `# Generative loop, model ${model}

| prompts | valid first time | valid after repair | never valid | model calls |
| --- | --- | --- | --- | --- |
| ${summary.prompts} | ${summary.validFirstTime} | ${summary.validAfterRepair} | ${summary.neverValid} | ${summary.modelCalls} |

Rules hit on the first attempt: ${top(summary.firstAttemptRules)}
Rules hit on any attempt: ${top(summary.allAttemptRules)}

| id | attempts | first time | after repair | final | rules per attempt | time |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}
`;
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
  const model = flag('model', 'sonnet');
  const out = path.resolve(flag('out', path.join(os.tmpdir(), `gen-loop-${model}`)));
  const only = flag('only')?.split(',');
  const prompts = JSON.parse(fs.readFileSync(path.join(here, 'prompts.json'), 'utf8')).filter((p) => !only || only.includes(p.id));
  if (!prompts.length) { console.error('no prompt matches --only'); process.exit(2); }
  const catalog = loadCatalog();
  const system = buildSystem(catalog, JSON.parse(fs.readFileSync(path.join(here, '../examples/valid-answer.json'), 'utf8')));
  fs.mkdirSync(path.join(out, 'trees'), { recursive: true });
  const callModel = claudeCall(model);
  const results = await pool(prompts, CONCURRENCY, async (p) => {
    const r = await runPrompt(p, { callModel, checkTree, catalog, system });
    console.error(`${p.id}: ${r.valid ? (r.validFirstTime ? 'valid' : 'repaired') : 'never valid'} in ${r.attempts}`);
    if (r.tree) fs.writeFileSync(path.join(out, 'trees', `${p.id}.json`), JSON.stringify(r.tree, null, 2));
    return r;
  });
  const summary = summarise(results);
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ model, summary, results }, null, 2));
  fs.writeFileSync(path.join(out, 'summary.md'), table(results, summary, model));
  console.log(table(results, summary, model));
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) main();
