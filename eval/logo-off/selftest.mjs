#!/usr/bin/env node
// npm run eval:logo-off:selftest   No model spend. Runs the whole harness (mask, judge, score, scorecard) end to end on a
// tiny generated fixture with the stub judge, once clean and once with a judge whose first reply is never valid JSON. One
// lineup brand carries a signature.json (two moves: one claimed for both screens, one for the product screen only).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startImages } from './images.mjs';
import { readSignatures, runRound } from './run.mjs';
import { matchTask, parseReply, signatureTask } from './tasks.mjs';
import { REPO, readJson } from './common.mjs';
import { JUDGES, claudeModel, judgedPaths } from './judges.mjs';
import { execFileSync } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logo-off-selftest-'));
const screens = path.join(tmp, 'screens'), anchors = path.join(tmp, 'anchors');
const spaces = ['alpha', 'beta'];
const colours = { 'alpha-with': '#2a6', 'alpha-without': '#a26', 'beta-with': '#26a', 'beta-without': '#aa2', 'anchor-linear': '#555' };
let failures = 0;
const check = (name, fn) => { try { fn(); console.log(`  ok   ${name}`); } catch (e) { failures++; console.log(`  FAIL ${name}: ${e.message}`); } };

try {
  const img = await startImages();
  try {
    for (const [brand, c] of Object.entries(colours)) for (const kind of ['product', 'settings']) {
      const f = brand.startsWith('anchor-') ? path.join(anchors, `${brand}-${kind}.png`) : path.join(screens, kind === 'product' ? `${brand}.png` : `${brand}-settings.png`);
      await img.renderHtml(`<body style="margin:0;width:320px;height:200px;background:${c}"><b style="font:20px sans-serif">${brand} ${kind}</b></body>`, f, { width: 320, scale: 1 });
    }
  } finally { await img.close(); }
  const masks = path.join(tmp, 'masks.json');
  fs.writeFileSync(masks, JSON.stringify({ 'alpha-with.png': [{ x: 0, y: 0, w: 0.5, h: 0.2 }] }));
  const crops = path.join(tmp, 'crops.json');
  const names = Object.keys(colours).flatMap((b) => (b.startsWith('anchor-') ? [`${b}-product.png`, `${b}-settings.png`] : [`${b}.png`, `${b}-settings.png`]));
  fs.writeFileSync(crops, JSON.stringify(Object.fromEntries(names.map((n) => [n, { x: 0.1, y: 0.1, w: 0.5, h: 0.8 }]))));
  const example = readJson(path.join(REPO, 'tokens/checks/signature.example.json'));
  const sigFile = path.join(tmp, 'alpha-signature.json');
  fs.writeFileSync(sigFile, JSON.stringify({ ...example, moves: [example.moves[0], example.moves[2]] }));
  const signatures = path.join(tmp, 'signatures.json');
  fs.writeFileSync(signatures, JSON.stringify({ 'alpha-with': sigFile }));

  console.log('logo-off: parser');
  const t = matchTask(['a', 'b'], 's', () => '');
  check('rejects a reused Settings label', () => assert.throws(() => parseReply(t, '{"pairs":{"P1":"S1","P2":"S1"}}'), /more than once/));
  const st = signatureTask('alpha-with', example.moves.slice(0, 2), 's', () => '');
  check('signature: the prompt lists every move but not where it is claimed', () => { assert.match(st.prompt, /^m1\. Split-weight figures: /m); assert.match(st.prompt, /^m2\. Connection brackets: /m); assert.doesNotMatch(st.prompt, /\bboth\b|"where"/); });
  check('signature: rejects a missing move, an unknown move and a non-boolean', () => {
    assert.throws(() => parseReply(st, '{"moves":{"m1":{"product":true,"settings":true}}}'), /no answer for m2/);
    assert.throws(() => parseReply(st, '{"moves":{"m1":{"product":true,"settings":true},"m2":{"product":true,"settings":true},"m3":{"product":true,"settings":true}}}'), /unknown move id\(s\) m3/);
    assert.throws(() => parseReply(st, '{"moves":{"m1":{"product":"yes","settings":true},"m2":{"product":true,"settings":true}}}'), /m1\.product must be true or false/);
    assert.deepEqual(parseReply(st, '{"moves":{"m1":{"product":true,"settings":false},"m2":{"product":false,"settings":false}}}').moves.m1, { product: true, settings: false });
  });
  check('signature: a banned move in a mapped signature.json stops the round', () => {
    const bad = path.join(tmp, 'bad-signature.json'), map = path.join(tmp, 'bad-signatures.json');
    fs.writeFileSync(bad, JSON.stringify({ ...example, moves: [{ ...example.moves[0], what: 'An eyebrow over every heading.' }, example.moves[1]] }));
    fs.writeFileSync(map, JSON.stringify({ 'alpha-with': bad }));
    assert.throws(() => readSignatures(map, ['alpha-with']), /names a banned move \(eyebrow: "eyebrow"\)/);
    assert.throws(() => readSignatures(signatures, ['beta-with']), /names brands not in the lineup: alpha-with/);
    assert.deepEqual(readSignatures(path.join(tmp, 'absent.json'), ['alpha-with']), {});
  });
  check('reads JSON inside a code fence', () => assert.equal(Object.keys(parseReply(t, '```json\n{"pairs":{"P1":"S2","P2":"S1"}}\n```').pairs).length, 2));

  console.log('logo-off: Claude judge pin');
  const fake = path.join(tmp, 'fake-claude.mjs');
  fs.writeFileSync(fake, `#!/usr/bin/env node\nconsole.log(JSON.stringify({ type: 'result', result: process.argv.join(' '), total_cost_usd: 0, usage: {}, modelUsage: {} }));\n`);
  fs.chmodSync(fake, 0o755);
  process.env.CLAUDE_BIN = fake;
  for (const [env, want] of [[undefined, 'claude-opus-5-5'], ['claude-test-pin', 'claude-test-pin']]) {
    if (env) process.env.CLAUDE_MODEL = env; else delete process.env.CLAUDE_MODEL;
    const r = await JUDGES.claude({ images: [] }, 'x');
    check(`--model ${want} is passed and recorded`, () => { assert.match(r.text, new RegExp(`--model ${want}$`)); assert.equal(r.pinnedModel, want); });
  }
  delete process.env.CLAUDE_BIN; delete process.env.CLAUDE_MODEL;

  console.log('logo-off: CLI --masks');
  {
    const cli = (m, w) => execFileSync(process.execPath, [path.join(REPO, 'eval/logo-off/run.mjs'), '--round', 'cli', '--estimate', '--judges', 'stub', '--screens', screens, '--anchors', anchors, '--out', path.join(tmp, 'out-cli'), '--work', w, '--spaces', spaces.join(','), '--crops', crops, '--signatures', path.join(tmp, 'absent.json'), '--masks', m], { stdio: 'pipe' });
    const none = path.join(tmp, 'no-masks.json');
    fs.writeFileSync(none, '{}');
    cli(masks, path.join(tmp, 'work-cli-m')); cli(none, path.join(tmp, 'work-cli-n'));
    const read = (w) => fs.readFileSync(path.join(tmp, w, 'cli', 'masked', 'alpha-with-product.png'));
    check('--masks picks the mask file the masked screens use', () => assert.ok(!read('work-cli-m').equals(read('work-cli-n'))));
  }

  for (const mode of ['clean', 'flaky']) {
    console.log(`logo-off: end to end, stub judge (${mode})`);
    process.env.LOGO_OFF_STUB = mode;
    const out = path.join(tmp, `out-${mode}`), work = path.join(tmp, `work-${mode}`), card = path.join(tmp, `card-${mode}.png`);
    const { results: r } = await runRound({ round: 'st', judges: ['stub'], runs: 2, screens, anchors, out, work, spaces, masks, crops, signatures, scorecardPath: card });
    const j = r.judges.stub;
    check('every task answered', () => { assert.equal(j.matchRuns, 2); assert.equal(j.chromeRuns, 2); assert.equal(j.craftRuns, 4); assert.deepEqual(j.failed, []); });
    check('oracle scores 100% on both arms and anchors', () => { assert.equal(j.match.with.pct, 1); assert.equal(j.match.without.pct, 1); assert.equal(j.anchor.pct, 1); assert.equal(j.void, false); });
    check('chrome match scored apart', () => { assert.equal(j.chrome.with.pct, 1); assert.equal(r.pooled.chrome.anchor, 1); });
    check('craft counts the with arm', () => assert.equal(r.pooled.craft.overall, 1));
    check('signature: share of moves on both screens, and as claimed', () => {
      assert.equal(j.signature.runs, 2);
      const s = r.pooled.signature.byBrand['alpha-with'];
      assert.deepEqual([s.both.hit, s.both.n, s.both.pct], [2, 4, 0.5], 'the product-only move is not on both screens');
      assert.equal(s.asClaimed.pct, 1);
      assert.deepEqual(s.moves.map((m) => [m.where, m.product, m.settings, m.both]), [['both', 1, 1, 1], ['product', 1, 0, 0]]);
      assert.deepEqual(Object.keys(r.pooled.signature.byBrand), ['alpha-with']);
      assert.deepEqual(readJson(path.join(out, 'st', 'round.json')).signatures, ['alpha-with']);
    });
    check('confusion is diagonal', () => r.confusion.counts.forEach((row, i) => row.forEach((v, k) => assert.equal(v, i === k ? 2 : 0))));
    check('stable across runs', () => { assert.equal(j.stability.match, 1); assert.equal(j.stability.craft, 1); });
    check('judges saw only neutral image names, no arm or space', () => {
      assert.ok(judgedPaths.length > 0);
      for (const p of judgedPaths) {
        const rel = path.relative(os.tmpdir(), p).toLowerCase();
        for (const bad of ['with', 'without', ...spaces, ...Object.keys(colours)]) assert.ok(!rel.includes(bad), `${rel} contains "${bad}"`);
        assert.ok(!/\s/.test(rel), `${rel} contains a space`);
        assert.match(path.basename(p), /^(?:[AB]|[PS]\d+)\.png$/);
      }
      judgedPaths.length = 0;
    });
    check('Claude judge is pinned', () => { assert.equal(claudeModel(), process.env.CLAUDE_MODEL || 'claude-opus-5-5'); assert.equal(r.judges.stub.pinnedModel, null); assert.deepEqual(readJson(path.join(out, 'st', 'round.json')).pins, { claude: claudeModel() }); });
    check('retries recorded', () => assert.equal(j.retried.length, mode === 'flaky' ? 10 : 0));
    check('results.json and scorecard written', () => { assert.ok(readJson(path.join(out, 'st', 'results.json')).pooled); assert.ok(fs.statSync(card).size > 10000); });
    check('masked screens and square tiles written', () => {
      assert.ok(fs.existsSync(path.join(work, 'st', 'masked', 'alpha-with-product.png')));
      const t = fs.readFileSync(path.join(work, 'st', 'tiles', 'alpha-with-product.png'));
      assert.equal(t.readUInt32BE(16), t.readUInt32BE(20));
    });
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failures === 0 ? 'LOGO-OFF SELFTEST OK' : `LOGO-OFF SELFTEST FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
