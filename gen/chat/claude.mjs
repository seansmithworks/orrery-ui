// One headless `claude -p` call with context loading stripped, the lean way of gen/loop/run.mjs. No API key.
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const TIMEOUT_MS = 5 * 60 * 1000;
const LEAN = ['-p', '--max-turns', '1', '--tools', '', '--output-format', 'json', '--strict-mcp-config', '--disable-slash-commands', '--setting-sources', '', '--no-session-persistence'];

export function claudeCall(model) {
  const bin = process.env.CLAUDE_BIN ?? path.join(os.homedir(), '.local/bin/claude');
  return ({ system, user }) => new Promise((resolve, reject) => {
    const t0 = Date.now();
    const child = spawn(bin, [...LEAN, '--model', model, '--system-prompt', system], { cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      let r;
      // No output is quoted in an error: it can hold the reply to a hidden question.
      try { r = JSON.parse(out); } catch { return reject(new Error(`claude exit ${code}: ${err.slice(0, 300)}`)); }
      if (Array.isArray(r)) r = r.findLast((x) => x?.type === 'result');
      if (!r || r.is_error) return reject(new Error(`claude error: ${r?.subtype ?? 'no result'} ${err.slice(0, 300)}`));
      resolve({ text: r.result, costUsd: r.total_cost_usd, ms: Date.now() - t0 });
    });
    child.stdin.end(user);
  });
}
