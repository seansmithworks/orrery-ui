// Tests that checks.yml still runs the checks the registry stands on. Run by tokens/test.mjs.
// The real workflow is only asked for a clean answer. Every fault is planted in SEED below, a small workflow of its own, so a step or a job
// of checks.yml can be named, moved, split or reworded without a word changing here.
// No YAML parser is installed, so the reader below knows only the shapes a workflow in this repo takes, and a step it cannot follow does
// not count: a new way to write a step fails here and is added on purpose, never passed over.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './lib/source.mjs';
import { CHECKS } from './rules/check-source.mjs';

const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const ALWAYS = /^(?:\$\{\{\s*)?(?:always\(\)|!cancelled\(\)|success\(\)|!failure\(\))(?:\s*\}\})?$/;
// Flags that change what a run prints and nothing it checks. Any other extra word may narrow the run, so it does not match.
const REPORTING = /\s--(?:reporter(?:=|\s+)\S+|silent|color|no-color)(?=\s|$)/g;

/** The value of `key` at exactly `indent` spaces: its text, or the lines of its | or > block, or undefined. */
function valueOf(lines, key, indent) {
  const at = lines.findIndex((l) => l.startsWith(`${' '.repeat(indent)}${key}:`));
  if (at === -1) return undefined;
  const value = lines[at].slice(indent + key.length + 1).trim();
  if (!/^[|>][+-]?$/.test(value)) return value.replace(/^(['"])(.*)\1$/, '$2');
  const end = lines.findIndex((l, i) => i > at && l.trim() && l.search(/\S/) <= indent);
  return lines.slice(at + 1, end === -1 ? undefined : end).map((l) => l.trim()).join(value[0] === '>' ? ' ' : '\n');
}
/** Lines grouped under each line that matches `re`, itself included. */
function groups(lines, re) {
  const out = [];
  for (const l of lines) { if (re.test(l)) out.push([l]); else out.at(-1)?.push(l); }
  return out;
}
const runsAlways = (lines, indent) => {
  const when = valueOf(lines, 'if', indent), pass = valueOf(lines, 'continue-on-error', indent);
  return (when === undefined || ALWAYS.test(when)) && (pass === undefined || pass === 'false');
};
/** The commands of one shell script whose failure fails it, under GitHub's default `bash -e`. */
function failing(script) {
  const lines = script.replace(/\\\n/g, ' ').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '').trim()).filter(Boolean);
  if (lines.some((l) => /^(?:if|for|while|until|case|function|set \+)|\{$/.test(l))) return [];
  const stop = lines.findIndex((l) => /^exit\b/.test(l));
  const run = (stop === -1 ? lines : lines.slice(0, stop)).flatMap((l) => l.split(/\s*;\s*/)).filter(Boolean);
  return run.flatMap((statement, i) => {
    const or = statement.split(/\s*\|\|\s*/), last = or.pop();
    // The right side of || runs only when the left fails; the one left side known to is a test that a folder in the repo is missing.
    if (!or.every((l) => { const m = /^test ! -d (\S+)$/.exec(l); return m && fs.existsSync(path.join(REPO, m[1])); })) return [];
    // bash -e does not stop on a failure inside an && list, so only its last command counts, unless the list ends the script.
    const and = last.split(/\s*&&\s*/);
    return i === run.length - 1 ? and : and.slice(-1);
  });
}
/** The jobs of a workflow by name, each as its lines, comments and blank lines dropped. */
function jobsOf(yml) {
  const lines = yml.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l)).map((l) => l.replace(/^(\s*[\w-]+:)\s+#.*$/, '$1'));
  return new Map(groups(lines.slice(lines.indexOf('jobs:') + 1), /^ {2}[\w-]+:\s*$/).map((job) => [job[0].trim().slice(0, -1), job]));
}
/** Each step of a job as its lines, the leading dash replaced, so every key sits at 8 spaces. */
const stepsOf = (job) => groups(job, /^ {6}- /).filter((step) => /^ {6}- /.test(step[0])).map((step) => [step[0].replace('- ', '  '), ...step.slice(1)]);
/** Every command of a workflow whose failure fails it: [{ cmd, job }], an npm script replaced by what it runs. */
function gating(jobs, scripts) {
  const counts = (name) => {
    const job = jobs.get(name);
    return !!job && runsAlways(job, 4) && (valueOf(job, 'needs', 4) ?? '').split(/[[\],\s]+/).filter(Boolean).every(counts);
  };
  return [...jobs].filter(([name]) => counts(name)).flatMap(([, job]) => stepsOf(job).flatMap((keys) => {
    if (!runsAlways(keys, 8) || valueOf(keys, 'working-directory', 8) !== undefined || !/^(?:bash|sh)?$/.test(valueOf(keys, 'shell', 8) ?? '')) return [];
    return failing(valueOf(keys, 'run', 8) ?? '').map((cmd) => ({ cmd: expand(cmd, scripts), job }));
  }));
}
/** Every command any step mentions, whether or not it counts, so a message can say that a check is there and why it is not enough. */
const mentioned = (jobs, scripts) => [...jobs.values()].flatMap((job) => stepsOf(job).flatMap((keys) => (valueOf(keys, 'run', 8) ?? '')
  .split(/\n|&&?|\|\|?|;/).map((cmd) => ({ cmd: expand(cmd.trim().replace(/^!\s*/, ''), scripts), job }))));
function expand(cmd, scripts) {
  const bare = cmd.replace(/^(?:(?:CI|FORCE_COLOR|NO_COLOR)=\S*\s+)+/, '').replace(/^npx\s+/, '');
  const m = /^npm (?:run )?([\w:-]+)(?:\s+--(?=\s)(.*))?$/.exec(bare);
  return `${m && scripts[m[1]] ? `${scripts[m[1]]}${m[2] ?? ''}` : bare}`.replace(REPORTING, '').replace(/\s+/g, ' ').trim();
}

const COMMANDS = [
  'tsc -p tsconfig.types.json', 'vitest run', 'node kit/catalog/check.mjs', 'node kit/catalog/test.mjs', 'node tokens/check.mjs', 'node tokens/test.mjs',
  'node scripts/audit-css-vars.mjs', 'node artifact/check/test.mjs', 'python3 -I artifact/check/test_head.py',
];
// The Artifact style and the specimen predate the two type rules. A new source check is held to them unless it is named here.
const HELD = Object.keys(CHECKS).filter((id) => !['type-role-size', 'type-line-height-pair'].includes(id));
const PARTIAL = [
  { ids: HELD, paths: ['artifact/snapshot', 'artifact/template.html', 'example/kit'] },
  { ids: ['literal-color'], paths: ['src/styles.module.css'] },
];
const SPECS = ['role-fallbacks', 'kit-baseline', 'role-bridge', 'kit'];
const PLAYWRIGHT = 'playwright test -c example/playwright.config.ts ';

/** What a Playwright command does with one spec: null when it does not name it, '' when it runs it whole, else the words that may not. */
function specWords({ cmd, job }, spec) {
  if (!cmd.startsWith(PLAYWRIGHT)) return null;
  const args = cmd.slice(PLAYWRIGHT.length).replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, '<$1>').split(' ');
  if (!args.some((a) => path.basename(a, '.spec.ts') === spec)) return null;
  const shard = args.map((a) => /^--shard=(\S+)\/(\d+)$/.exec(a)).find(Boolean);
  // The value after a flag that is not known is part of what is not known.
  const strange = args.filter((a, i) => (a.startsWith('-') ? !/^--(?:project=chromium|workers=\d+|fully-parallel|shard=\S+)$/.test(a) : /^-[^=]*$/.test(args[i - 1] ?? '')));
  if (strange.length || !shard) return strange.join(' ');
  // A sharded spec is whole only when the matrix lists every shard.
  const listed = job.map((l) => /^\s+shard: \[(.*)\]$/.exec(l)?.[1].split(',').map((n) => n.trim()).join()).find(Boolean);
  const all = Array.from({ length: Number(shard[2]) }, (_, i) => i + 1).join();
  return shard[1] === '<matrix.shard>' && listed === all ? '' : `${shard[0]} without a matrix line shard: [${all.replaceAll(',', ', ')}]`;
}

/** What CI must run, and what it does not: one line per check that no step runs, or whose failure would not show. */
function ciGaps(yml, scripts, rules) {
  const jobs = jobsOf(yml), steps = gating(jobs, scripts), bad = [];
  // `words` says of a command: null when it is another one, '' when it is this check whole, else what in it may narrow the check.
  const need = (what, words, id = null) => {
    if (steps.some((s) => words(s) === '')) return;
    const near = steps.find((s) => words(s));
    // A source check left off a step's list is the ordinary case, so say where to add it.
    if (id && near && /^--only \S+$/.test(words(near))) bad.push(`checks.yml: ${what} does not run: add ${id} to the --only list in "${near.cmd}"`);
    else if (near) bad.push(`checks.yml: ${what} may not run whole: "${words(near)}" in "${near.cmd}" is not understood; drop it, or teach tokens/test-ci.mjs to read it`);
    else if (mentioned(jobs, scripts).some((s) => words(s) !== null)) bad.push(`checks.yml: ${what} runs only in a step that can be skipped, or whose failure does not fail the job`);
    else bad.push(`checks.yml: no step runs ${what}`);
  };
  const whole = (command) => ({ cmd }) => (cmd === command ? '' : cmd.startsWith(`${command} `) ? cmd.slice(command.length + 1) : null);
  for (const command of COMMANDS) need(command, whole(command));
  // tokens:build rewrites generated/ before tokens:check compares it, so only this step sees a stale commit.
  need('the look for a stale tokens/generated', whole('test -z "$(git status --porcelain -- tokens/generated)"'));
  const source = (where, ids) => ({ cmd }) => {
    const args = /^node tokens\/rules\/check-source\.mjs (.*)$/.exec(cmd)?.[1].split(' ');
    if (!args?.includes(where)) return null;
    const only = args.includes('--only') ? args[args.indexOf('--only') + 1] ?? '' : null;
    if (only !== null && !ids?.every((id) => only.split(',').includes(id))) return `--only ${only}`;
    return args.filter((a) => a.startsWith('--') && a !== '--only').join(' ');
  };
  need('every source rule on kit', source('kit', null));
  for (const { ids, paths } of PARTIAL) for (const p of paths) for (const id of ids) need(`${id} on ${p}`, source(p, [id]), id);
  const specs = new Map(rules.filter((r) => r.check?.ref?.endsWith('.spec.ts')).map((r) => [path.basename(r.check.ref, '.spec.ts'), r.id]));
  for (const spec of SPECS) if (!specs.has(spec)) specs.set(spec, null);
  for (const [spec, id] of specs) need(`${spec}.spec.ts${id ? `, the check of ${id},` : ''}`, (s) => specWords(s, spec));
  // The look lock compares nothing in update mode, so CI may not set it.
  if (/^[^#]*(?:UPDATE_KIT_BASELINE|KIT_BASELINE_BLOCKS)/m.test(yml)) bad.push('checks.yml: sets a kit-baseline update variable');
  return [...bad, ...triggerGaps(yml)];
}
/** Whether the workflow starts on every pull request. A list of types is fine when it holds the three GitHub starts on by default. */
function triggerGaps(yml) {
  const on = groups(yml.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l)), /^\S/).find((g) => /^(['"]?)on\1:/.test(g[0])) ?? [''];
  if (/\bpull_request\b(?!_)/.test(on[0])) return [];
  const event = groups(on.slice(1), /^ {2}\S/).find((g) => /^ {2}pull_request:\s*(?:#.*)?$/.test(g[0]));
  if (!event) return ['checks.yml: does not run on pull requests'];
  const all = (l) => { const types = /^\s+types: \[(.*)\]\s*(?:#.*)?$/.exec(l)?.[1].split(/\s*,\s*/); return ['opened', 'synchronize', 'reopened'].every((t) => types?.includes(t)); };
  const keys = event.slice(1).filter((l) => /^ {4}[^\s-]/.test(l) && !all(l)).map((l) => l.trim());
  return keys.map((k) => `checks.yml: may not run on every pull request: "${k}" under pull_request is not understood; drop it, or teach tokens/test-ci.mjs to read it`);
}

// ---- A workflow that runs everything, in as few words as that takes.
const SEED = `
name: seed
on:
  pull_request:
jobs:
  units:
    steps:
      - uses: actions/checkout@v4
      - run: npm test
      - run: npm run types
      - run: node kit/catalog/check.mjs
      - run: node kit/catalog/test.mjs
      - run: node tokens/check.mjs
      - run: node tokens/test.mjs
      - run: node scripts/audit-css-vars.mjs
      - run: node artifact/check/test.mjs
      - run: python3 -I artifact/check/test_head.py
      - run: test -z "$(git status --porcelain -- tokens/generated)"
      - run: npm run source -- kit
      - run: npm run source -- --only ${HELD.join(',')} artifact/snapshot artifact/template.html example/kit
      - run: npm run source -- --only literal-color src/styles.module.css
  screens:
    steps:
      - run: npm run spec -- role-fallbacks kit-baseline role-bridge --project=chromium
      - run: npx playwright test -c example/playwright.config.ts seen --project=chromium
  shards:
    strategy:
      matrix:
        shard: [1, 2, 3]
    steps:
      - run: npx playwright test -c example/playwright.config.ts kit.spec.ts --project=chromium --shard=\${{ matrix.shard }}/3
  sometimes:
    if: github.event_name == 'schedule'
    steps:
      - run: echo nightly
`;
const SCRIPTS = { test: 'vitest run', types: 'tsc -p tsconfig.types.json', source: 'node tokens/rules/check-source.mjs', spec: 'playwright test -c example/playwright.config.ts' };
const RULES = [{ id: 'seen-rule', check: { kind: 'test', ref: 'example/seen.spec.ts' } }, { id: 'no-check', check: null }];
const TEST = '      - run: npm test\n';
const NOT_RUN = 'checks.yml: no step runs vitest run';
const NOT_HELD = 'checks.yml: vitest run runs only in a step that can be skipped, or whose failure does not fail the job';

export function ciTests() {
  /** What SEED lacks once `from` is replaced by `to`. */
  const gaps = (from = '', to = '', scripts = SCRIPTS) => {
    const text = SEED.replace(from, () => to);
    if (from) assert.notEqual(text, SEED, `the seed ${from} is not in SEED`);
    return ciGaps(text, scripts, RULES);
  };
  const step = (...lines) => lines.map((l, i) => `      ${i ? '  ' : '- '}${l}\n`).join('');
  const block = (...lines) => step('run: |', ...lines.map((l) => `  ${l}`));

  return {
    'ci: every check the registry stands on runs as a step of checks.yml that can fail the job'() {
      const json = (f) => JSON.parse(read(f));
      assert.deepEqual(ciGaps(read('.github/workflows/checks.yml'), json('package.json').scripts, json('tokens/rules/rules.json')), []);
    },

    'ci: the same command written another way still counts: a reporter flag, a run block, npx, a quoted or folded line, a step that always runs'() {
      assert.deepEqual(gaps(), []);
      const same = [
        step('run: npm test -- --reporter=dot'),
        step('run: npx vitest run --reporter verbose'),
        step('run: "npm test"'),
        step('run: CI=1 npm test'),
        block('npm test'),
        block('echo "tests"', 'npm test # unit', 'echo done'),
        step('run: >-', '  npm test --', '  --reporter=dot'),
        step('name: unit tests', 'run: npm test'),
        step('name: unit tests', 'run: npm test -- --reporter=github-actions'),
        step('name: unit tests', 'if: always()', 'run: |', '  npm test', 'env:', '  FORCE_COLOR: 1'),
        step('run: echo first && npm test'),
      ];
      for (const s of same) assert.deepEqual(gaps(TEST, s), [], s);
    },

    'ci: a job may be renamed, given a name or a comment, split in two, or cut into more shards'() {
      assert.deepEqual(gaps('  units:\n', '  fast: # the quick ones\n    name: Fast checks\n'), []);
      assert.deepEqual(gaps(TEST, `${TEST}  more:\n    needs: units\n    steps:\n`), []);
      for (const list of ['[1, 2, 3, 4, 5, 6]', '[1,2,3,4,5,6]']) {
        const more = SEED.replace('[1, 2, 3]', list).replace('}}/3', '}}/6');
        assert.deepEqual(ciGaps(more, SCRIPTS, RULES), [], list);
        assert.deepEqual(ciGaps(more.replace('--shard=', '--fully-parallel --shard='), SCRIPTS, RULES), [], `${list}, test by test`);
      }
    },

    'ci: a step that is gone, skipped, swallowed or narrowed does not count, however it is written'() {
      for (const s of ['', '      # - run: npm test\n', block('# npm test', 'echo ok'), step('run: npx vitest list')]) assert.deepEqual(gaps(TEST, s), [NOT_RUN], s);
      const loose = [
        step('if: false', 'run: npm test'),
        step('run: npm test', 'if: ${{ false }}'),
        step("if: github.event_name == 'schedule'", 'run: npm test'),
        step('run: npm test', 'continue-on-error: true'),
        step('run: npm test || true'),
        step('run: npm test || echo failed'),
        step('run: npm test &'),
        step('run: "! npm test"'),
        step('run: true || npm test'),
        block('set +e', 'npm test'),
        block('npm test && echo ok', 'echo done'),
        block('if [ -n "$CI_FULL" ]; then', '  npm test', 'fi'),
        block('exit 0', 'npm test'),
        step('run: npm test', 'shell: bash {0}'),
        step('run: npm test', 'working-directory: example'),
      ];
      for (const s of loose) assert.deepEqual(gaps(TEST, s), [NOT_HELD], s);
      assert.equal(gaps(TEST, step('run: npm test | tee log')).length, 1);
    },

    'ci: a word the reader does not know is named, with the command it is in, and not called a missing step'() {
      const says = (what, words, cmd) => [`checks.yml: ${what} may not run whole: "${words}" in "${cmd}" is not understood; drop it, or teach tokens/test-ci.mjs to read it`];
      for (const w of ['--coverage', '--retry=1', 'src', '-t motion', '--passWithNoTests']) assert.deepEqual(gaps(TEST, step(`run: npm test -- ${w}`)), says('vitest run', w, `vitest run ${w}`), w);
      assert.deepEqual(gaps('', '', { ...SCRIPTS, test: 'vitest run src' }), says('vitest run', 'src', 'vitest run src'));
      const seen = 'playwright test -c example/playwright.config.ts seen --project=chromium';
      for (const w of ['--retries=1', '-g width', '--grep=width']) assert.deepEqual(gaps(seen, `${seen} ${w}`), says('seen.spec.ts, the check of seen-rule,', w, `${seen} ${w}`), w);
      assert.match(gaps('shard: [1, 2, 3]', 'shard: [1, 2]').join('\n'), /^checks\.yml: kit\.spec\.ts may not run whole: "--shard=\S+\/3 without a matrix line shard: \[1, 2, 3\]" in /);
      assert.match(gaps('source -- kit', 'source -- --only em-dash kit').join('\n'), /^checks\.yml: every source rule on kit may not run whole: "--only em-dash" in /);
      assert.match(gaps('source -- kit', 'source -- --brand solar kit').join('\n'), /^checks\.yml: every source rule on kit may not run whole: "--brand" in /);
      for (const id of HELD) assert.match(gaps(HELD.join(','), HELD.filter((x) => x !== id).join(',')).join('\n'), new RegExp(`^checks\\.yml: ${id} on artifact/snapshot does not run: add ${id} to the --only list in "`), id);
    },

    'ci: a job that is skipped, may fail, or waits for one that is skipped takes every one of its steps with it'() {
      for (const key of ['if: false', "if: github.ref == 'refs/heads/main'", 'continue-on-error: true', 'needs: sometimes', 'needs: [screens, sometimes]']) {
        const bad = gaps('  units:\n', `  units:\n    ${key}\n`);
        assert.ok(bad.includes(NOT_HELD) && bad.length > COMMANDS.length, `${key}: ${bad.join('\n')}`);
      }
    },

    'ci: each step that is dropped is missed, and so is a path dropped from one'() {
      const steps = SEED.split('\n').filter((l) => l.startsWith('      - run: ') && !l.includes('nightly'));
      for (const l of steps) assert.ok(gaps(`${l}\n`).length > 0, l);
      assert.deepEqual(gaps('artifact/template.html ').length, HELD.length);
      assert.deepEqual(gaps(TEST, `${TEST}        env:\n          UPDATE_KIT_BASELINE: 1\n`), ['checks.yml: sets a kit-baseline update variable']);
    },

    'ci: the workflow starts on every pull request, and a key that may leave some out is named'() {
      const on = (text) => gaps('on:\n  pull_request:\n', text);
      for (const text of [
        'on: pull_request\n', 'on: [push, pull_request]\n', 'on:\n  push:\n    branches: [main]\n  pull_request: # each one\n',
        'on:\n  pull_request:\n    types: [opened, synchronize, reopened, ready_for_review]\n',
      ]) assert.deepEqual(on(text), [], text);
      for (const text of ['', 'on: push\n', 'on:\n  push:\n', 'on: pull_request_target\n']) assert.deepEqual(on(text), ['checks.yml: does not run on pull requests'], text);
      for (const key of ['types: [opened]', "paths: ['kit/**']", 'paths-ignore: [docs]', 'branches: [main]']) {
        assert.deepEqual(on(`on:\n  pull_request:\n    ${key}\n`), [`checks.yml: may not run on every pull request: "${key}" under pull_request is not understood; drop it, or teach tokens/test-ci.mjs to read it`], key);
      }
    },

    'ci: npm test runs every unit test file in the repo'() {
      // The include list is read from vitest.config.ts, not asked of vitest.
      const include = /\binclude:\s*\[([^\]]*)\]/.exec(read('vitest.config.ts'))?.[1].replace(/\/\/.*$/gm, '') ?? '';
      const globs = [...include.matchAll(/["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
      assert.ok(globs.length > 0, 'vitest.config.ts has no test.include list to read');
      const runs = (f) => globs.some((g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*/g, (x) => (x === '*' ? '[^/]*' : '(?:[^/]+/)*'))}$`).test(f));
      const files = ['src', 'kit', 'example', 'gen', 'artifact', 'eval', 'tokens', 'scripts'].flatMap((d) => fs.readdirSync(path.join(REPO, d), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.test\.tsx?$/.test(f) && !/node_modules\/|^eval\/results\//.test(f)); // eval/results holds the copies of kit/ that a build is scored with
      assert.ok(files.length > 0);
      assert.deepEqual(files.filter((f) => !runs(f)), []);
      assert.ok(!runs('tokens/a.test.ts') || globs.some((g) => g.startsWith('tokens')), 'the reader above matches everything');
    },
  };
}
