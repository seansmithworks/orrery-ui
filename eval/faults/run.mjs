#!/usr/bin/env node
// npm run eval:faults [-- --only <id,id>] [--layer <name>] [--jobs 4]                 static checks, no browser, copies in a temp folder
// npm run eval:faults -- --rendered [--shard 1/4] [--skip-caught <dir>]                browser checks, in place, needs a clean git tree
// npm run eval:faults -- --swift                                                      the Swift package's tests, in place, on a Mac
// npm run eval:faults -- --materialize <id> <dir>                                     one planted flaw's changed files, for a reviewer test
//
// Plants each flaw of eval/faults/flaws/ in a clean copy of this repo, rebuilds what an honest developer would rebuild, runs the checks
// that apply, and records which ones report something they did not report on the clean copy. Results: eval/faults/results/<mode>.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { HERE, LAYERS, REPO, apply, load, plan, problems, setHash } from './flaws.mjs';

const args = process.argv.slice(2);
const ACCIDENTS = fs.existsSync(path.join(HERE, 'accidents.json')) ? JSON.parse(fs.readFileSync(path.join(HERE, 'accidents.json'), 'utf8')) : {};
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i === -1 ? d : args[i + 1]; };
const MODE = args.includes('--rendered') ? 'rendered' : args.includes('--swift') ? 'swift' : 'static';
const IN_PLACE = MODE !== 'static';
const NODE = process.execPath;
const PW = ['node_modules/.bin/playwright', 'test', '-c', 'example/playwright.config.ts', '--project=chromium'];
const MIN = 60000;
// What the results are results of. On a pull request GitHub checks out a merge commit, so the branch's own commit comes from the workflow.
const COMMIT = process.env.FAULTS_COMMIT ?? spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).stdout.trim();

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
/**
 * The kit specs to run: all of them for a token or brand change (their fixtures load every brand), and for a component change the ones that
 * name the folders it touches. kit.spec.ts and its panel-wide axe scan run every time.
 */
function specsFor(root, files) {
  if (touches(files, 'tokens/')) return ['kit.spec'];
  const dir = path.join(root, 'example/kit');
  const folders = [...new Set(files.filter((f) => /^kit\/[^/]+\//.test(f)).map((f) => f.split('/')[1]))];
  return ['example/kit.spec.ts', ...fs.readdirSync(dir).filter((f) => f.endsWith('.kit.spec.ts')).filter((f) => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    return folders.some((d) => f === `${d}.kit.spec.ts` || new RegExp(`orr-${d}\\b|\\b${d}\\b`, 'i').test(text));
  }).map((f) => `example/kit/${f}`)];
}
const look = (files) => touches(files, 'kit/', 'tokens/base/', 'tokens/brands/');
export const BROWSER = [
  { id: 'kit text, ring and hit area', ci: true, pw: () => ['kit-text'], when: look },
  { id: 'Iris role gates', ci: true, pw: () => ['role-bridge', 'role-fallbacks'], when: (f) => touches(f, 'tokens/base/', 'tokens/brands/orrery/') },
  { id: 'kit look baseline', ci: true, lock: true, pw: () => ['kit-baseline', '--workers=1'], when: look },
  { id: 'kit browser tests', ci: true, slow: true, pw: (root, files) => [...specsFor(root, files), '--workers=3', '--max-failures=5'], when: look },
  { id: 'build', scores: 'rendered', when: (f) => ['dashboard', 'settings', 'page'].includes(buildOf(f)) },
  { id: 'page checker tests', ci: true, cmd: [NODE, 'artifact/check/test.mjs'], when: (f) => touches(f, 'artifact/', 'tokens/base/', 'tokens/brands/orrery/') },
  { id: 'eval self-test', cmd: [NODE, 'eval/selftest.mjs'], when: (f) => touches(f, 'eval/lib', 'eval/lane2', 'gen/', 'tokens/rules/check-source.mjs', 'kit/catalog/') },
  { id: 'logo-off self-test', cmd: [NODE, 'eval/logo-off/selftest.mjs'], when: (f) => touches(f, 'eval/logo-off') },
  { id: 'gate-trace self-test', cmd: [NODE, 'eval/logo-off/trace-selftest.mjs'], when: (f) => touches(f, 'eval/logo-off') },
];
// checks.yml runs the Swift job on any change under tokens/ or swift/.
export const SWIFT = [{ id: 'Swift tests', ci: true, cmd: ['swift', 'test'], when: (f) => touches(f, 'tokens/', 'swift/') }];
const GATES = { static: STATIC, rendered: BROWSER, swift: SWIFT };

// ---- Running one command. A finding is an output line that looks like a failure; line numbers, timings and paths to the copy are
// dropped so a flawed run can be compared with the clean one.
const clean = (s, root) => s.replaceAll(root, '').replace(/\x1b\[[0-9;]*m/g, '').replace(/\b\d+(\.\d+)?m?s\b/g, '').replace(/:\d+(:\d+)?/g, '').trim();
const FAILISH = /FAIL|✘|×|✗|error|below|under|over|signature|hit target|needs |mismatch|violation|not ok|AssertionError|literal|expected|missing|stale|differs|fails|contrast|drift|not |must |use /i;
// Lines that say failure words without being a finding: passes, progress dots, Node's and React's own warnings.
const NOISE = /^(ok\b|✓|·|\(Use `node|An update to )/;
function exec(cmd, root, timeout) {
  return new Promise((resolve) => {
    const child = spawn(cmd[0].startsWith('node_modules/') ? path.join(root, cmd[0]) : cmd[0], cmd.slice(1), { cwd: root, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }, detached: true });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    let broke = null;
    const timer = setTimeout(() => { broke = `timed out after ${Math.round(timeout / MIN)} min`; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, timeout);
    child.on('error', (e) => { clearTimeout(timer); resolve({ status: 1, out, broke: e.message }); });
    child.on('close', (status, signal) => { clearTimeout(timer); resolve({ status: status ?? 1, out, broke: broke ?? (signal ? `killed by ${signal}` : null) }); });
  });
}
const findingsOf = (out, root) => [...new Set(clean(out, root).split('\n').map((l) => l.trim()).filter((l) => l && FAILISH.test(l) && !NOISE.test(l)))].slice(0, 12);
let port = 4900;
const slug = (id) => id.replace(/\W+/g, '-');
/**
 * Runs one check: { "<check>": { status, findings, broke? } }. `broke` means the check itself did not finish (a crash, a timeout, a busy
 * port): that is neither a catch nor a miss, and the report refuses to add up while one is left. A failure is run a second time.
 */
async function runGate(gate, root, files, { lastFailed = false } = {}) {
  if (gate.scores) {
    const once = async () => {
      const r = await exec([NODE, 'eval/faults/score-build.mjs', gate.scores, buildOf(files)], root, 6 * MIN);
      const l = r.out.split('\n').find((x) => x.startsWith('SCORES '));
      if (!l) return { [gate.id]: { status: 1, findings: [], broke: r.broke ?? `did not finish: ${clean(r.out, root).split('\n').pop()}` } };
      return Object.fromEntries(Object.entries(JSON.parse(l.slice(7))).map(([k, v]) => [k, { status: v.length ? 1 : 0, findings: v.map((x) => clean(x.replace(/^\d+ /, ''), root)) }]));
    };
    const a = await once();
    if (!IN_PLACE || Object.values(a).every((x) => x.status === 0)) return a;
    const b = await once(); // only what both runs report counts
    return Object.fromEntries(Object.entries(b).map(([k, x]) => { const both = x.findings.filter((f) => a[k]?.findings.includes(f)); return [k, x.broke ? x : { status: both.length ? 1 : 0, findings: both }]; }));
  }
  if (gate.pw) {
    // A port of its own per run, so a server left behind by a killed run cannot answer for the next one.
    const run = async (...more) => { process.env.PW_PORT = String(port++); return exec([...PW, ...gate.pw(root, files), `--output=test-results/${slug(gate.id)}`, ...more], root, 45 * MIN); };
    let r = await run(...(lastFailed ? ['--last-failed'] : []));
    if (r.status !== 0 && !r.broke && !lastFailed) r = await run('--last-failed');
    const ran = /\b\d+ (passed|failed)\b/.test(r.out);
    return { [gate.id]: { status: r.status, findings: r.status ? findingsOf(r.out, root) : [], broke: r.broke ?? (r.status && !ran ? `no test ran: ${findingsOf(r.out, root)[0] ?? 'no output'}` : null) } };
  }
  let r = await exec(gate.cmd, root, 15 * MIN);
  if (r.status !== 0 && !r.broke) r = await exec(gate.cmd, root, 15 * MIN);
  return { [gate.id]: { status: r.status, findings: r.status ? findingsOf(r.out, root) : [], broke: r.broke } };
}

// ---- Rebuild what the change would make stale, as the repo's own instructions tell a developer to. A rebuild that fails is a catch.
async function rebuild(root, files) {
  const steps = [];
  if (touches(files, 'tokens/base/', 'tokens/brands/', 'tokens/bridges/')) {
    steps.push(['token build', [NODE, 'tokens/build.mjs']]);
    steps.push(['contract', null]);
  }
  if (touches(files, 'kit/')) steps.push(['catalog build', [NODE, 'kit/catalog/build.mjs']], ['preview build', [NODE, 'example/build-kit-preview.mjs']]);
  const locks = [], failed = {};
  for (const [id, cmd] of steps) {
    if (id === 'contract') { // the Artifact snapshot is a second copy of the contract; someone who meant the change updates it too
      const a = path.join(root, 'tokens/generated/tokens.json'), b = path.join(root, 'artifact/snapshot/tokens.json');
      const sorted = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
      if (sorted(JSON.parse(fs.readFileSync(a, 'utf8'))) !== sorted(JSON.parse(fs.readFileSync(b, 'utf8')))) {
        fs.copyFileSync(a, b);
        locks.push('Artifact contract copy');
        // The page checker's test pages carry the contract's CSS, so its README has them rebuilt too. Unbuilt, they fail on good changes as well.
        const at = 'artifact/check/fixtures';
        steps.push(...[['build-kitchen-sink.py'], ['build-kitchen-sink.py', '--brand', `${at}/brands/test.tokens.json`, '--out', 'kitchen-sink-branded.html'], ['build-mutations.py']]
          .map(([f, ...more]) => ['page fixtures build', ['python3', '-I', `${at}/${f}`, ...more]]));
      }
      continue;
    }
    const r = await exec(cmd, root, 120000);
    if (r.status !== 0) {
      failed[id] = { status: r.status, findings: findingsOf(r.out, root), broke: r.broke };
      if (id === 'token build') return { failed, locks, stop: true }; // it writes nothing, so there is nothing further to check
    }
  }
  return { failed, locks };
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
/** What the checks said about one planted entry, against the clean results. `restore` puts an in-place checkout back. */
async function test(flaw, root, gates, base, restore) {
  const files = apply(flaw, root);
  const built = await rebuild(root, files);
  const caught = [], locks = [...built.locks], ran = [], notes = [], broken = [], suspects = [];
  const take = (id, r, gate) => {
    ran.push(id);
    const b = base[id];
    if (r.broke) { broken.push(`${id}: ${r.broke}`); return; }
    if (r.status === 0) return;
    if (b?.down) { notes.push(`${id} fails on the clean repo, so it cannot catch anything`); return; }
    const fresh = newFindings(r, b);
    if (b?.status && !fresh.length) return; // the same complaint it makes about the clean copy
    if (gate?.lock) locks.push(id);
    else {
      caught.push({ check: id, ci: !!gate?.ci, says: (fresh.length ? fresh : r.findings).slice(0, 4) });
      if (gate?.pw) suspects.push(gate);
    }
  };
  for (const [id, r] of Object.entries(built.failed)) take(id, r, { ci: true });
  if (!built.stop) for (const gate of gates.filter((g) => g.when(files))) {
    // A rebuild that failed is not enough to skip the slow check: it can reject a change without seeing what is wrong with it.
    if (gate.slow && caught.some((c) => !(c.check in built.failed)) && !args.includes('--every')) { notes.push(`${gate.id} skipped, already caught`); continue; }
    for (const [id, r] of Object.entries(await runGate(gate, root, files))) take(id, r, gate);
  }
  restore?.();
  // The browser tests that failed twice on the flaw must pass on the clean tree, or the flaw is not why they fail.
  for (const gate of suspects) {
    const [r] = Object.values(await runGate(gate, root, files, { lastFailed: true }));
    if (r.status !== 0) { caught.splice(caught.findIndex((c) => c.check === gate.id), 1); (r.broke ? broken : notes).push(`${gate.id}: ${r.broke ?? 'the same tests fail on the clean tree'}`); }
  }
  return { id: flaw.id, layer: flaw.layer, kind: flaw.kind, title: flaw.title, files, ran, caught, locks, notes, broken };
}

/** The clean copy's own result for every check, so a flaw is only credited with what is new. A command that fails clean is down. */
async function baseline(root, gates, flaws) {
  const base = {};
  const jobs = [];
  for (const gate of gates) {
    if (gate.pw) continue; // checked per failure instead, on the restored tree
    if (gate.scores) { for (const b of new Set(flaws.map((f) => buildOf([...plan(f, root).keys()])).filter((b) => b && gate.when([`eval/faults/builds/${b}/x`])))) jobs.push([gate, [`eval/faults/builds/${b}/x`], b]); }
    else if (flaws.some((f) => gate.when([...plan(f, root).keys()]))) jobs.push([gate, [], null]);
  }
  const byBuild = {};
  const one = async ([gate, files, b]) => {
    const res = await runGate(gate, root, files);
    for (const [id, r] of Object.entries(res)) {
      if (b) (byBuild[b] ??= {})[id] = r;
      else base[id] = { ...r, down: r.status !== 0 };
      if (r.broke) throw new Error(`${id} did not finish on the clean repo: ${r.broke}`);
      if (r.status !== 0) console.log(`clean copy: ${b ? `${b}: ` : ''}${id} reports ${r.findings.slice(0, 3).join(' | ')}`);
    }
  };
  if (IN_PLACE) for (const j of jobs) await one(j);
  else await Promise.all(jobs.map(one));
  return { base, byBuild };
}

const baseFor = (all, flaw) => { const b = buildOf([...plan(flaw).keys()]); return b ? all.byBuild[b] : all.base; };
const line = (r) => `${r.broken.length ? `BROKEN (${r.broken.join('; ')}) ` : ''}${r.kind === 'control' ? (r.caught.length ? 'FALSE ALARM' : 'quiet      ') : (r.caught.length ? 'caught     ' : r.locks.length ? 'lock only  ' : 'MISSED     ')} ${r.id}${r.caught.length ? `  <- ${r.caught.map((c) => c.check).join(', ')}` : ''}`;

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
  const gates = GATES[MODE];
  if (IN_PLACE) set = set.filter((f) => { const files = [...plan(f).keys()]; return gates.some((g) => g.when(files)); });
  // Another mode's results, so the slow browser checks are not spent on a flaw that is already caught.
  const seen = opt('skip-caught');
  const skip = seen ? new Set(fs.readdirSync(seen).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(fs.readFileSync(path.join(seen, f), 'utf8')).results).filter((r) => r.kind === 'flaw' && r.caught.some((c) => !ACCIDENTS[r.id]?.[c.check] && c.check !== 'preview build')).map((r) => r.id)) : new Set();
  if (seen) console.log(`${set.filter((f) => skip.has(f.id)).length} already caught elsewhere, skipped`);
  set = set.filter((f) => !skip.has(f.id));
  const expected = set.map((f) => f.id);
  const [shard, shards] = (opt('shard', '1/1')).split('/').map(Number);
  set = set.filter((_, i) => i % shards === shard - 1);
  if (!set.length) { console.log('nothing to run'); return; }
  const t0 = Date.now(), results = [];
  let cleanBase;
  if (IN_PLACE) {
    const git = (...a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8' });
    const dirty = () => git('status', '--porcelain').stdout.trim();
    if (dirty()) throw new Error(`--${MODE} plants flaws in this checkout and puts it back with git, so it needs a clean tree: commit, or use a separate git worktree. Do not edit files here while it runs`);
    const restore = () => {
      git('checkout', '-q', '--', '.');
      git('clean', '-fdq', '--', 'tokens', 'kit', 'example', 'eval', 'gen', 'artifact');
      if (dirty()) throw new Error(`could not put the checkout back:\n${dirty()}`);
    };
    for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { restore(); process.exit(130); });
    cleanBase = await baseline(REPO, gates.filter((g) => set.some((f) => g.when([...plan(f).keys()]))), set);
    for (const flaw of set) {
      try { results.push(await test(flaw, REPO, gates, baseFor(cleanBase, flaw), restore)); } finally { restore(); }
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
  const file = opt('out') ?? path.join(HERE, 'results', `${MODE}${shards > 1 ? `-${shard}` : ''}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A run of part of the set updates those entries and keeps the rest, if the rest came from this commit.
  const earlierRun = (only || layer) && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  const before = earlierRun?.commit === COMMIT && earlierRun.set === setHash() ? earlierRun : { results: [], expected: [] };
  const partial = before.results.filter((r) => !results.some((x) => x.id === r.id)), earlier = before.expected;
  fs.writeFileSync(file, `${JSON.stringify({ mode: MODE, commit: COMMIT, set: setHash(), expected: [...new Set([...earlier, ...expected])], skipped: [...skip], down, results: [...partial, ...results] }, null, 1)}\n`);
  const flaws = results.filter((r) => r.kind === 'flaw'), controls = results.filter((r) => r.kind === 'control');
  console.log(`\n${flaws.filter((r) => r.caught.length).length} of ${flaws.length} flaws caught, ${controls.filter((r) => r.caught.length).length} of ${controls.length} controls flagged${down.length ? `, down on the clean repo: ${down.join(', ')}` : ''} (${Math.round((Date.now() - t0) / 1000)}s) -> ${path.relative(process.cwd(), file)}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
