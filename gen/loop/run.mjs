// node gen/loop/run.mjs [--out <dir>] [--model sonnet|haiku|opus] [--only <id>[,<id>]] [--prompts <file>] [--runs N] [--example default|none]
// For each prompt in the prompt file (default prompts.json), N times: model -> tree -> checkTree -> up to 2 repair rounds. Writes <out>/results.json, trees/<id>.json, summary.md.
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
  const rows = results.map((r) => `| ${r.id}${r.sample ? ` #${r.sample}` : ''} | ${r.kind ?? ''} | ${r.attempts} | ${r.infra ? 'infra' : r.validFirstTime ? 'yes' : 'no'} | ${r.validAfterRepair ? 'yes' : 'no'} | ${r.infra ? 'infra' : r.valid ? 'valid' : 'never valid'} | ${r.rulesPerAttempt.map((a) => a.join('+') || 'ok').join(' > ')} | ${r.stats ? `${r.stats.nodes}n d${r.stats.depth}${r.stats.trivial ? ' trivial' : ''}` : ''} | ${Math.round(r.ms / 1000)}s |`);
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).join(', ') || 'none';
  const kinds = Object.entries(summary.byKind).map(([k, b]) => `| ${k} | ${b.scored} | ${b.validFirstTime} | ${b.validAfterRepair} | ${b.neverValid} | ${b.infra} |`);
  const pp = summary.perPrompt.map((p) => `${p.id} ${p.firstTime}/${p.scored}${p.infra ? ` (+${p.infra} infra)` : ''}`).join(', ');
  return `# Generative loop, model ${model}

Rates use scored samples (${summary.scored} of ${summary.samples}); infra samples are left out of them.

| prompts | samples | scored | valid first time | valid after repair | never valid | infra | model calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ${summary.prompts} | ${summary.samples} | ${summary.scored} | ${summary.validFirstTime} (${summary.validFirstTimeRate}%) | ${summary.validAfterRepair} | ${summary.neverValid} (${summary.neverValidRate}%) | ${summary.infra} | ${summary.modelCalls} |

Prompts valid first time in all / some / none of their scored samples: ${summary.promptsFirstTime.all} / ${summary.promptsFirstTime.some} / ${summary.promptsFirstTime.none}
Prompts valid in the end in all / some / none: ${summary.promptsFinalValid.all} / ${summary.promptsFinalValid.some} / ${summary.promptsFinalValid.none}

Per prompt, valid first time k/N: ${pp}

| kind | scored | first time | after repair | never valid | infra |
| --- | --- | --- | --- | --- | --- |
${kinds.join('\n')}

Rules hit on the first attempt: ${top(summary.firstAttemptRules)}
Rules hit on any attempt: ${top(summary.allAttemptRules)}
Component types in final trees: ${top(summary.typeHistogram)}
Trivial trees: ${summary.trivialTrees} of ${summary.treesWithStats}

| sample | kind | attempts | first time | after repair | final | rules per attempt | shape | time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}
`;
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
  const model = flag('model', 'sonnet');
  const out = path.resolve(flag('out', path.join(os.tmpdir(), `gen-loop-${model}`)));
  const only = flag('only')?.split(',');
  const runs = Number(flag('runs', '1'));
  if (!Number.isInteger(runs) || runs < 1) { console.error('--runs must be a whole number of 1 or more'); process.exit(2); }
  const exampleMode = flag('example', 'default');
  if (!['default', 'none'].includes(exampleMode)) { console.error('--example must be default or none'); process.exit(2); }
  const promptFile = path.resolve(flag('prompts', path.join(here, 'prompts.json')));
  const prompts = JSON.parse(fs.readFileSync(promptFile, 'utf8')).filter((p) => !only || only.includes(p.id));
  if (!prompts.length) { console.error('no prompt matches --only'); process.exit(2); }
  const catalog = loadCatalog();
  const example = exampleMode === 'none' ? null : JSON.parse(fs.readFileSync(path.join(here, 'example.json'), 'utf8'));
  const system = buildSystem(catalog, example);
  fs.mkdirSync(path.join(out, 'trees'), { recursive: true });
  fs.mkdirSync(path.join(out, 'samples'), { recursive: true });
  const callModel = claudeCall(model);
  const tasks = Array.from({ length: runs }, (_, k) => prompts.map((p) => ({ p, sample: k + 1 }))).flat();
  let infraStreak = 0;
  let aborted = false;
  const done = await pool(tasks, CONCURRENCY, async ({ p, sample }) => {
    if (aborted) return null;
    const r = { ...(await runPrompt(p, { callModel, checkTree, catalog, system })), sample };
    infraStreak = r.infra ? infraStreak + 1 : 0;
    if (infraStreak >= 4) aborted = true;
    console.error(`${p.id} #${sample}: ${r.infra ? `INFRA (${r.infraError})` : r.valid ? (r.validFirstTime ? 'valid' : 'repaired') : 'never valid'} in ${r.attempts}`);
    if (r.tree) fs.writeFileSync(sample === 1 ? path.join(out, 'trees', `${p.id}.json`) : path.join(out, 'samples', `${p.id}.s${sample}.json`), JSON.stringify(r.tree, null, 2));
    return r;
  });
  const results = done.filter(Boolean);
  const summary = summarise(results);
  const meta = { model, example: exampleMode, runs, promptFile: path.basename(promptFile), aborted };
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ ...meta, summary, results }, null, 2));
  fs.writeFileSync(path.join(out, 'summary.md'), table(results, summary, model));
  console.log(table(results, summary, model));
  if (aborted) { console.error('stopped early: 4 infrastructure failures in a row'); process.exit(3); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) main();
