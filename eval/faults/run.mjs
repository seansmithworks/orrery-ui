#!/usr/bin/env node
// npm run eval:faults [-- --only <id,id>] [--layer <name>] [--jobs 4]                 static checks, no browser, copies in a temp folder
// npm run eval:faults -- --rendered [--shard 1/4]                                     browser checks, in place, needs a clean git tree
// npm run eval:faults -- --materialize <id> <dir>                                     one planted flaw's changed files, for a reviewer test
//
// Plants each flaw of eval/faults/flaws/ in a clean copy of this repo, rebuilds what an honest developer would rebuild, runs the checks
// that apply, and records which ones report something they did not report on the clean copy. Results: eval/faults/results/<mode>.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { HERE, LAYERS, REPO, apply, load, plan, problems } from './flaws.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i === -1 ? d : args[i + 1]; };
const RENDERED = args.includes('--rendered');
const NODE = process.execPath;
const PW = ['node_modules/.bin/playwright', 'test', '-c', 'example/playwright.config.ts', '--project=chromium'];

const touches = (files, ...prefixes) => files.some((f) => prefixes.some((p) => f.startsWith(p)));
const buildOf = (files) => /^eval\/faults\/builds\/([^/]+)\//.exec(files.find((f) => f.startsWith('eval/faults/builds/')) ?? '')?.[1];

// ---- The checks. `ci`: .github/workflows/checks.yml runs it on every pull request. `lock`: it reports that something changed, not that
// something is wrong, so it is reported beside the result and never counted as a catch. `slow`: skipped once another check has caught the flaw.
const repoWide = (files) => !buildOf(files);
export const STATIC = [
  { id: 'token gates', ci: true, cmd: [NODE, 'tokens/check.mjs'], when: repoWide },
  { id: 'kit source rules', ci: true, cmd: [NODE, 'tokens/rules/check-source.mjs', 'kit'], when: repoWide },
  { id: 'house source rules', ci: true, cmd: [NODE, 'tokens/rules/check-source.mjs', '--only', 'accent-use,mono-outside-code,eyebrow-label', 'artifact/snapshot', 'artifact/template.html', 'example/kit'], when: repoWide },
  { id: 'iris source rule', ci: true, cmd: [NODE, 'tokens/rules/check-source.mjs', '--only', 'literal-color', 'src/styles.module.css'], when: repoWide },
  { id: 'typecheck', ci: true, cmd: ['node_modules/.bin/tsc', '-p', 'tsconfig.types.json'], when: repoWide },
  { id: 'unit tests', ci: true, cmd: ['node_modules/.bin/vitest', 'run', '--reporter=dot'], when: repoWide },
  { id: 'catalog check', ci: true, cmd: [NODE, 'kit/catalog/check.mjs'], when: repoWide },
  { id: 'catalog tests', ci: true, cmd: [NODE, 'kit/catalog/test.mjs'], when: repoWide },
  { id: 'preview check', ci: true, cmd: [NODE, 'example/build-kit-preview.mjs', '--check'], when: repoWide },
  { id: 'preview tests', ci: true, cmd: [NODE, 'example/kit-preview.test.mjs'], when: repoWide },
  { id: 'css variable audit', ci: true, cmd: [NODE, 'scripts/audit-css-vars.mjs'], when: repoWide },
  { id: 'page head tests', ci: true, cmd: ['python3', '-I', 'artifact/check/test_head.py'], when: repoWide },
  // It reads kit/ only to run the source rules on it, which "kit source rules" already does, so a kit-only flaw skips it.
  { id: 'token and rule tests', ci: true, slow: true, cmd: [NODE, 'tokens/test.mjs'], when: (f) => repoWide(f) && !f.every((x) => x.startsWith('kit/') && !x.startsWith('kit/catalog/')) },
  { id: 'build', scores: 'static', when: (f) => !!buildOf(f) },
];
/** The kit spec files that exercise the kit folders an entry touches, by the class names those folders define. */
function specsFor(root, files) {
  const dir = path.join(root, 'example/kit');
  const folders = [...new Set(files.filter((f) => /^kit\/[^/]+\//.test(f)).map((f) => f.split('/')[1]))];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.kit.spec.ts')).filter((f) => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    return folders.some((d) => f === `${d}.kit.spec.ts` || new RegExp(`orr-${d}\\b|\\b${d}\\b`, 'i').test(text));
  }).map((f) => `example/kit/${f}`);
}
// The rendered suites load brand orrery and brand solar only (example/kit/scope.ts), so a flaw in another brand's folder is never drawn.
const drawn = (files) => touches(files, 'kit/', 'tokens/base/', 'tokens/brands/orrery/', 'tokens/brands/solar/');
export const BROWSER = [
  { id: 'kit browser tests', ci: true, cmd: (root, files) => [...PW, 'example/kit.spec.ts', ...specsFor(root, files)], when: drawn, retry: true },
  { id: 'kit text, ring and hit area', ci: true, cmd: () => [...PW, 'kit-text'], when: drawn, retry: true },
  { id: 'Iris role gates', ci: true, cmd: () => [...PW, 'role-bridge', 'role-fallbacks'], when: (f) => touches(f, 'tokens/base/', 'tokens/brands/orrery/'), retry: true },
  { id: 'kit look baseline', ci: true, lock: true, cmd: () => [...PW, 'kit-baseline', '--workers=1'], when: drawn },
  { id: 'build', scores: 'rendered', when: (f) => ['dashboard', 'settings', 'page'].includes(buildOf(f)) },
  { id: 'page checker tests', ci: true, cmd: () => [NODE, 'artifact/check/test.mjs'], when: (f) => touches(f, 'artifact/', 'tokens/base/', 'tokens/brands/orrery/') },
  { id: 'eval self-test', cmd: () => [NODE, 'eval/selftest.mjs'], when: (f) => touches(f, 'eval/lib', 'eval/lane2', 'gen/', 'tokens/rules/check-source.mjs', 'kit/catalog/') },
  { id: 'logo-off self-test', cmd: () => [NODE, 'eval/logo-off/selftest.mjs'], when: (f) => touches(f, 'eval/logo-off') },
  { id: 'gate-trace self-test', cmd: () => [NODE, 'eval/logo-off/trace-selftest.mjs'], when: (f) => touches(f, 'eval/logo-off') },
];

// ---- Running one command. A finding is an output line that looks like a failure; line numbers, timings and paths to the copy are
// dropped so a flawed run can be compared with the clean one.
const clean = (s, root) => s.replaceAll(root, '').replace(/\x1b\[[0-9;]*m/g, '').replace(/\b\d+(\.\d+)?m?s\b/g, '').replace(/:\d+(:\d+)?/g, '').trim();
const FAILISH = /FAIL|✘|×|✗|error|mismatch|violation|not ok|AssertionError|literal|expected|missing|stale|differs|fails|contrast|drift|not |must |use /i;
function exec(cmd, root, timeout) {
  return new Promise((resolve) => {
    const child = spawn(cmd[0].startsWith('node_modules/') ? path.join(root, cmd[0]) : cmd[0], cmd.slice(1), { cwd: root, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }, detached: true });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { out += '\nerror: timed out'; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, timeout);
    child.on('error', (e) => { clearTimeout(timer); resolve({ status: 127, out: `error: ${e.message}` }); });
    child.on('close', (status) => { clearTimeout(timer); resolve({ status: status ?? 1, out }); });
  });
}
async function runGate(gate, root, files) {
  if (gate.scores) {
    const r = await exec([NODE, 'eval/faults/score-build.mjs', gate.scores, buildOf(files)], root, 240000);
    const line = r.out.split('\n').find((l) => l.startsWith('SCORES '));
    if (!line) return { [gate.id]: { status: 1, findings: [`did not run: ${clean(r.out, root).split('\n').pop()}`], broke: true } };
    return Object.fromEntries(Object.entries(JSON.parse(line.slice(7))).map(([k, v]) => [k, { status: v.length ? 1 : 0, findings: v.map((x) => clean(x.replace(/^\d+ /, ''), root)) }]));
  }
  const cmd = typeof gate.cmd === 'function' ? gate.cmd(root, files) : gate.cmd;
  let r = await exec(cmd, root, 900000);
  // A browser test that fails once is run again alone; only one that fails twice counts, so a busy runner is not a catch.
  if (r.status !== 0 && gate.retry) r = await exec([...cmd, '--last-failed'], root, 900000);
  const lines = r.status === 0 ? [] : clean(r.out, root).split('\n').map((l) => l.trim()).filter((l) => l && FAILISH.test(l) && !/^(ok|✓)\b/.test(l));
  return { [gate.id]: { status: r.status, findings: [...new Set(lines)].slice(0, 12) } };
}

// ---- Rebuild what the change would make stale, as the repo's own instructions tell a developer to. A rebuild that fails is a catch.
async function rebuild(root, files) {
  const steps = [];
  if (touches(files, 'tokens/base/', 'tokens/brands/', 'tokens/bridges/')) {
    steps.push(['token build', [NODE, 'tokens/build.mjs']]);
    steps.push(['contract', null]);
  }
  if (touches(files, 'kit/')) steps.push(['catalog build', [NODE, 'kit/catalog/build.mjs']], ['preview build', [NODE, 'example/build-kit-preview.mjs']]);
  let locks = [];
  for (const [id, cmd] of steps) {
    if (id === 'contract') { // the Artifact snapshot is a second copy of the contract; someone who meant the change updates it too
      const a = path.join(root, 'tokens/generated/tokens.json'), b = path.join(root, 'artifact/snapshot/tokens.json');
      const sorted = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
      if (sorted(JSON.parse(fs.readFileSync(a, 'utf8'))) !== sorted(JSON.parse(fs.readFileSync(b, 'utf8')))) { fs.copyFileSync(a, b); locks.push('Artifact contract copy'); }
      continue;
    }
    const r = await exec(cmd, root, 120000);
    if (r.status !== 0) return { failed: { [id]: { status: r.status, findings: clean(r.out, root).split('\n').filter((l) => FAILISH.test(l)).slice(0, 8) } }, locks };
  }
  return { locks };
}

const SKIP = new Set(['node_modules', '.git', 'swift-snapshots', 'test-results', 'dist']);
function copyRepo() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-fault-')));
  fs.cpSync(REPO, root, { recursive: true, filter: (s) => { const rel = path.relative(REPO, s); return !SKIP.has(rel.split(path.sep)[0]) && !rel.startsWith(path.join('eval', 'results')) && !(/^(docs|design|example\/public)\//.test(rel) && /\.(mp4|webm|mov|gif|png|jpe?g|webp)$/.test(rel)) && !rel.startsWith(path.join('example', 'dist')); } });
  fs.mkdirSync(path.join(root, 'eval/results'), { recursive: true });
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'dir');
  // src/naming.test.ts asks git for the file list.
  for (const a of [['init', '-q'], ['add', '-A']]) spawnSync('git', a, { cwd: root });
  return root;
}

const newFindings = (now, base) => now.findings.filter((f) => !base?.findings.includes(f));
/** What the checks said about one planted entry, against the clean results. */
async function test(flaw, root, gates, base) {
  const files = apply(flaw, root);
  const built = await rebuild(root, files);
  const caught = [], locks = [...built.locks], ran = [], notes = [];
  const take = (id, r, gate) => {
    ran.push(id);
    const b = base[id];
    if (b?.down) { notes.push(`${id} fails on the clean repo, so it cannot catch anything`); return; }
    if (r.status === 0) return;
    const fresh = newFindings(r, b);
    if (b?.status && !fresh.length) return; // the same complaint it makes about the clean copy
    if (gate?.lock) locks.push(id);
    else caught.push({ check: id, ci: !!gate?.ci, says: (fresh.length ? fresh : r.findings).slice(0, 4) });
  };
  if (built.failed) for (const [id, r] of Object.entries(built.failed)) take(id, r, { ci: true });
  else {
    for (const gate of gates.filter((g) => g.when(files))) {
      if (gate.slow && caught.length && !args.includes('--every')) { notes.push(`${gate.id} skipped, already caught`); continue; }
      for (const [id, r] of Object.entries(await runGate(gate, root, files))) take(id, r, gate);
    }
  }
  return { id: flaw.id, layer: flaw.layer, kind: flaw.kind, title: flaw.title, files, ran, caught, locks, notes };
}

/** The clean copy's own result for every check, so a flaw is only credited with what is new. A command that fails clean is down. */
async function baseline(root, gates, flaws) {
  const base = {};
  const jobs = [];
  for (const gate of gates) {
    if (gate.scores) { for (const b of new Set(flaws.map((f) => buildOf([...plan(f, root).keys()])).filter((b) => b && gate.when([`eval/faults/builds/${b}/x`])))) jobs.push([gate, [`eval/faults/builds/${b}/x`], b]); }
    else if (flaws.some((f) => gate.when([...plan(f, root).keys()]))) jobs.push([gate, ['kit/', 'tokens/base/', 'artifact/', 'eval/lib', 'eval/logo-off'], null]);
  }
  const byBuild = {};
  const one = async ([gate, files, b]) => {
    const res = await runGate(gate.cmd && typeof gate.cmd === 'function' && gate.id === 'kit browser tests' ? { ...gate, cmd: () => [...PW, 'kit.spec'] } : gate, root, files);
    for (const [id, r] of Object.entries(res)) {
      if (b) (byBuild[b] ??= {})[id] = r;
      else base[id] = { ...r, down: r.status !== 0 };
      if (r.status !== 0) console.log(`clean copy: ${b ? `${b}: ` : ''}${id} reports ${r.findings.slice(0, 3).join(' | ')}`);
    }
  };
  if (RENDERED) for (const j of jobs) await one(j); // browser suites share one dev server port
  else await Promise.all(jobs.map(one));
  return { base, byBuild };
}

const baseFor = (all, flaw) => { const b = buildOf([...plan(flaw).keys()]); return b ? all.byBuild[b] : all.base; };
const line = (r) => `${r.kind === 'control' ? (r.caught.length ? 'FALSE ALARM' : 'quiet      ') : (r.caught.length ? 'caught     ' : r.locks.length ? 'lock only  ' : 'MISSED     ')} ${r.id}${r.caught.length ? `  <- ${r.caught.map((c) => c.check).join(', ')}` : ''}`;

async function main() {
  if (args.includes('--materialize')) {
    const [id, dir] = args.slice(args.indexOf('--materialize') + 1);
    const flaw = load().find((f) => f.id === id);
    if (!flaw || !dir) throw new Error('usage: --materialize <id> <dir>');
    const files = plan(flaw), host = buildOf([...files.keys()]);
    if (host) fs.cpSync(path.join(HERE, 'builds', host), dir, { recursive: true });
    for (const [f, text] of files) { const to = path.join(dir, host ? path.relative(`eval/faults/builds/${host}`, f) : f); if (text === null) fs.rmSync(to, { force: true }); else { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); } }
    console.log(`${id}: ${files.size} changed file(s) in ${dir}. The answer stays here: ${flaw.title}`);
    return;
  }
  const all = load();
  const bad = problems(all);
  if (bad.length) throw new Error(`the planted set no longer applies to this tree:\n${bad.join('\n')}`);
  const only = opt('only')?.split(','), layer = opt('layer');
  if (layer && !LAYERS.includes(layer)) throw new Error(`--layer is one of ${LAYERS.join(', ')}`);
  let set = all.filter((f) => (!only || only.includes(f.id)) && (!layer || f.layer === layer));
  const gates = RENDERED ? BROWSER : STATIC;
  if (RENDERED) set = set.filter((f) => { const files = [...plan(f).keys()]; return gates.some((g) => g.when(files)); });
  const [shard, shards] = (opt('shard', '1/1')).split('/').map(Number);
  set = set.filter((_, i) => i % shards === shard - 1);
  if (!set.length) { console.log('nothing to run'); return; }
  const t0 = Date.now(), results = [];
  let cleanBase;
  if (RENDERED) {
    const git = (...a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8' });
    if (git('status', '--porcelain').stdout.trim()) throw new Error('--rendered plants flaws in this checkout and puts it back with git, so it needs a clean tree: commit or use a fresh worktree');
    const needed = gates.filter((g) => set.some((f) => g.when([...plan(f).keys()])));
    cleanBase = await baseline(REPO, needed, set);
    for (const flaw of set) {
      try { results.push(await test(flaw, REPO, gates, baseFor(cleanBase, flaw))); } finally {
        git('checkout', '-q', '--', '.');
        git('clean', '-fdq', '--', 'tokens', 'kit', 'example', 'eval/faults', 'gen', 'artifact');
      }
      console.log(line(results.at(-1)));
    }
  } else {
    const jobs = Number(opt('jobs', Math.max(1, Math.min(8, os.availableParallelism()))));
    const root = copyRepo();
    try { cleanBase = await baseline(root, gates, set); } finally { fs.rmSync(root, { recursive: true, force: true }); }
    // Longest first, so the workers finish together.
    const queue = [...set].sort((a, b) => (a.layer === 'product') - (b.layer === 'product'));
    await Promise.all(Array.from({ length: jobs }, async () => {
      while (queue.length) {
        const flaw = queue.shift(), copy = copyRepo();
        try { const r = await test(flaw, copy, gates, baseFor(cleanBase, flaw)); results.push(r); console.log(line(r)); } finally { fs.rmSync(copy, { recursive: true, force: true }); }
      }
    }));
  }
  results.sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || (a.id < b.id ? -1 : 1));
  const down = Object.entries(cleanBase.base).filter(([, r]) => r.down).map(([id]) => id);
  const file = opt('out') ?? path.join(HERE, 'results', `${RENDERED ? `rendered${shards > 1 ? `-${shard}` : ''}` : 'static'}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A run of part of the set updates those entries and keeps the rest.
  const partial = (only || layer) && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).results.filter((r) => !results.some((x) => x.id === r.id)) : [];
  fs.writeFileSync(file, `${JSON.stringify({ mode: RENDERED ? 'rendered' : 'static', down, results: [...partial, ...results] }, null, 1)}\n`);
  const flaws = results.filter((r) => r.kind === 'flaw'), controls = results.filter((r) => r.kind === 'control');
  console.log(`\n${flaws.filter((r) => r.caught.length).length} of ${flaws.length} flaws caught, ${controls.filter((r) => r.caught.length).length} of ${controls.length} controls flagged${down.length ? `, down on the clean repo: ${down.join(', ')}` : ''} (${Math.round((Date.now() - t0) / 1000)}s) -> ${path.relative(process.cwd(), file)}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
