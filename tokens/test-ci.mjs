// Tests that checks.yml still runs the checks the registry stands on. Run by tokens/test.mjs.
// No YAML parser is installed, so the reader below knows only the shapes a workflow in this repo takes, and a step it cannot follow does
// not count: a new way to write a step fails here and is added on purpose, never passed over.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, TOKENS } from './lib/source.mjs';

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
/** Every command of a workflow whose failure fails it: [{ cmd, job }], an npm script replaced by what it runs. */
function gating(yml, scripts) {
  const lines = yml.split('\n').filter((l) => l.trim() && !/^\s*#/.test(l));
  const from = lines.indexOf('jobs:');
  const jobs = new Map(groups(lines.slice(from + 1), /^ {2}[\w-]+:\s*$/).map((job) => [job[0].trim().slice(0, -1), job]));
  const counts = (name) => {
    const job = jobs.get(name);
    return !!job && runsAlways(job, 4) && (valueOf(job, 'needs', 4) ?? '').split(/[[\],\s]+/).filter(Boolean).every(counts);
  };
  return [...jobs].filter(([name]) => counts(name)).flatMap(([, job]) => groups(job, /^ {6}- /).flatMap((step) => {
    if (!/^ {6}- /.test(step[0])) return [];
    const keys = [step[0].replace('- ', '  '), ...step.slice(1)];
    if (!runsAlways(keys, 8) || valueOf(keys, 'working-directory', 8) !== undefined || !/^(?:bash|sh)?$/.test(valueOf(keys, 'shell', 8) ?? '')) return [];
    return failing(valueOf(keys, 'run', 8) ?? '').map((cmd) => ({ cmd: expand(cmd, scripts), job }));
  }));
}
function expand(cmd, scripts) {
  const bare = cmd.replace(/^(?:(?:CI|FORCE_COLOR|NO_COLOR)=\S*\s+)+/, '').replace(/^npx\s+/, '');
  const m = /^npm (?:run )?([\w:-]+)(?:\s+--(?=\s)(.*))?$/.exec(bare);
  return `${m && scripts[m[1]] ? `${scripts[m[1]]}${m[2] ?? ''}` : bare}`.replace(REPORTING, '').replace(/\s+/g, ' ').trim();
}

/** What CI must run, and what it does not: one line per check that no step runs, or whose failure would not show. */
function ciGaps(yml, scripts, rules) {
  const steps = gating(yml, scripts), bad = [];
  const need = (what, ok) => { if (!steps.some(ok)) bad.push(`checks.yml: no step runs ${what} so that its failure fails the job`); };
  for (const cmd of ['tsc -p tsconfig.types.json', 'vitest run', 'node kit/catalog/check.mjs', 'node kit/catalog/test.mjs', 'node tokens/check.mjs', 'node tokens/test.mjs', 'node scripts/audit-css-vars.mjs', 'node artifact/check/test.mjs', 'python3 -I artifact/check/test_head.py']) need(cmd, (s) => s.cmd === cmd);
  // tokens:build rewrites generated/ before tokens:check compares it, so only this step sees a stale commit.
  need('the look for a stale tokens/generated', (s) => s.cmd === 'test -z "$(git status --porcelain -- tokens/generated)"');
  const read = (s) => /^node tokens\/rules\/check-source\.mjs (.*)$/.exec(s.cmd)?.[1].split(' ') ?? [];
  need('every source rule on kit', (s) => read(s).includes('kit') && !read(s).some((a) => a.startsWith('--')));
  for (const [ids, where] of [['accent-use,mono-outside-code,eyebrow-label', ['artifact/snapshot', 'artifact/template.html', 'example/kit']], ['literal-color', ['src/styles.module.css']]]) {
    for (const p of where) for (const id of ids.split(',')) need(`${id} on ${p}`, (s) => read(s).includes(p) && !read(s).includes('--brand') && (!read(s).includes('--only') || read(s)[read(s).indexOf('--only') + 1].split(',').includes(id)));
  }
  const specs = new Map(rules.filter((r) => r.check?.ref?.endsWith('.spec.ts')).map((r) => [path.basename(r.check.ref, '.spec.ts'), r.id]));
  for (const spec of ['role-fallbacks', 'kit-baseline', 'role-bridge', 'kit']) if (!specs.has(spec)) specs.set(spec, null);
  for (const [spec, id] of specs) {
    need(`${spec}.spec.ts${id ? `, the check of ${id},` : ''} whole`, ({ cmd, job }) => {
      const m = /^playwright test -c example\/playwright\.config\.ts (.*)$/.exec(cmd.replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, '<$1>'));
      if (!m) return false;
      const args = m[1].split(' '), shard = args.map((a) => /^--shard=(\S+)\/(\d+)$/.exec(a)).find(Boolean);
      if (!args.some((a) => path.basename(a, '.spec.ts') === spec) || !args.every((a) => !a.startsWith('-') || /^--(?:project=chromium|workers=\d+|shard=\S+)$/.test(a))) return false;
      // A sharded spec is whole only when the matrix lists every shard.
      return !shard || (shard[1] === '<matrix.shard>' && job.some((l) => l.trim() === `shard: [${Array.from({ length: Number(shard[2]) }, (_, i) => i + 1).join(', ')}]`));
    });
  }
  // The look lock compares nothing in update mode, so CI may not set it.
  if (/^[^#]*(?:UPDATE_KIT_BASELINE|KIT_BASELINE_BLOCKS)/m.test(yml)) bad.push('checks.yml: sets a kit-baseline update variable');
  const on = groups(yml.split('\n'), /^\S/).find((g) => g[0].startsWith('on:')) ?? [];
  if (!on.some((l) => /^ {2}pull_request:\s*$/.test(l)) || on.some((l) => /^\s+(?:paths|paths-ignore|types):/.test(l))) bad.push('checks.yml: does not run on every pull request');
  return bad;
}

export function ciTests() {
  const yml = read('.github/workflows/checks.yml'), scripts = JSON.parse(read('package.json')).scripts, rules = JSON.parse(fs.readFileSync(path.join(TOKENS, 'rules/rules.json'), 'utf8'));
  const gaps = (from, to, s = scripts) => {
    const text = yml.replace(from, () => to);
    if (from) assert.notEqual(text, yml, `the seed ${from} is not in checks.yml`);
    return ciGaps(text, s, rules);
  };
  const TEST = '      - run: npm test\n';
  return {
    'ci: every check the registry stands on runs as a step of checks.yml that can fail the job'() {
      assert.deepEqual(gaps('', ''), []);
    },

    'ci: the same command written another way still counts: a reporter flag, a run block, npx, a quoted or folded line, a step that always runs'() {
      for (const step of [
        '      - run: npm test -- --reporter=dot\n', '      - run: npx vitest run --reporter verbose\n', '      - run: "npm test"\n', '      - run: CI=1 npm test\n',
        '      - run: |\n          npm test\n', '      - run: |\n          echo "tests"\n          npm test # unit\n          echo done\n', '      - run: >-\n          npm test --\n          --reporter=dot\n',
        '      - name: unit tests\n        run: npm test\n', '      - name: unit tests\n        if: always()\n        run: |\n          npm test\n        env:\n          FORCE_COLOR: 1\n', '      - run: npm run typecheck && npm test\n',
      ]) assert.deepEqual(gaps(TEST, step), [], step);
    },

    'ci: a step that is skipped, swallowed or narrowed does not count, however it is written'() {
      const lost = ['checks.yml: no step runs vitest run so that its failure fails the job'];
      for (const step of [
        '', '      # - run: npm test\n', '      - if: false\n        run: npm test\n', '      - run: npm test\n        if: ${{ false }}\n', "      - if: github.event_name == 'schedule'\n        run: npm test\n",
        '      - run: npm test\n        continue-on-error: true\n', '      - run: npm test || true\n', '      - run: npm test || echo failed\n', '      - run: npm test | tee log\n', '      - run: npm test &\n', '      - run: "! npm test"\n', '      - run: true || npm test\n',
        '      - run: |\n          set +e\n          npm test\n', '      - run: |\n          npm test && echo ok\n          echo done\n', '      - run: |\n          if [ -n "$CI_FULL" ]; then\n            npm test\n          fi\n', '      - run: |\n          exit 0\n          npm test\n', '      - run: |\n          # npm test\n          echo ok\n',
        '      - run: npm test\n        shell: bash {0}\n', '      - run: npm test\n        working-directory: example\n',
        '      - run: npm test -- src\n', '      - run: npm test -- -t motion\n', '      - run: npm test -- --passWithNoTests\n', '      - run: npx vitest list\n',
      ]) assert.deepEqual(gaps(TEST, step), lost, step);
      assert.deepEqual(gaps('', '', { ...scripts, test: 'vitest run src' }), lost);
      // A job that is skipped, that may fail, or that waits for one that is skipped takes its steps with it.
      for (const key of ['if: false', "if: github.ref == 'refs/heads/main'", 'continue-on-error: true', 'needs: swift', 'needs: [swift-changes, swift]']) assert.deepEqual(gaps('  checks:\n', `  checks:\n    ${key}\n`).slice(0, 2), ['checks.yml: no step runs tsc -p tsconfig.types.json so that its failure fails the job', ...lost], key);
      for (const [from, to] of [['rules:check -- kit', 'rules:check -- --only em-dash kit'], ['rules:check -- kit', 'rules:check -- --brand solar kit'], ['accent-use,mono', 'mono'], ['artifact/template.html ', ''], ['shard: [1, 2, 3, 4]', 'shard: [1, 2, 3]'], ['kit-text --project', 'kit-text -g width --project'], [/ +- run: test -z .*\n/, ''], ['  pull_request:\n', ''], ['  pull_request:\n', "  pull_request:\n    paths: ['kit/**']\n"], ['npm run test:kit-baseline\n', 'npm run test:kit-baseline\n        env:\n          UPDATE_KIT_BASELINE: 1\n']]) assert.ok(gaps(from, to).length > 0, `${from} -> ${to}`);
    },

    'ci: npm test runs every unit test file in the repo'() {
      const list = spawnSync(process.execPath, [path.join(REPO, 'node_modules/vitest/vitest.mjs'), 'list', '--filesOnly'], { cwd: REPO, encoding: 'utf8' });
      assert.equal(list.status, 0, list.stderr);
      const files = ['src', 'kit', 'example', 'gen', 'artifact', 'eval', 'tokens', 'scripts'].flatMap((d) => fs.readdirSync(path.join(REPO, d), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.test\.tsx?$/.test(f) && !f.includes('node_modules/'));
      assert.ok(files.length > 0);
      assert.deepEqual(files.filter((f) => !list.stdout.split('\n').includes(f)), []);
    },
  };
}
