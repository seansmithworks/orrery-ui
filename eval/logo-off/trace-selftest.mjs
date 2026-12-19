#!/usr/bin/env node
// npm run eval:trace:selftest   No model spend. Records four gates of one screen, scores the three gate pairs with the stub judge
// (prefers the later gate; LOGO_OFF_STUB=against prefers the earlier), checks the critic veto, the dispute and the Claude cap.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startImages } from './images.mjs';
import { dispute, judgePair, pool, recordGate, scoreBrand, vetoProblems, writeRoundImpact } from './trace.mjs';
import { readJson } from './common.mjs';

const tmp = process.env.TRACE_SELFTEST_KEEP ? fs.mkdirSync(process.env.TRACE_SELFTEST_KEEP, { recursive: true }) ?? process.env.TRACE_SELFTEST_KEEP : fs.mkdtempSync(path.join(os.tmpdir(), 'trace-selftest-'));
let failures = 0;
const check = async (name, fn) => { try { await fn(); console.log(`  ok   ${name}`); } catch (e) { failures++; console.log(`  FAIL ${name}: ${e.message}`); } };
const out = path.join(tmp, 'trace'), round = 'st', brand = 'code-with', judges = ['stub'];
try {
  const img = await startImages();
  const shots = {};
  try {
    for (const [g, c] of Object.entries({ p0: '#c44', p1: '#c84', p2: '#8a4', final: '#4a8' })) {
      shots[g] = path.join(tmp, `${g}.png`);
      await img.renderHtml(`<body style="margin:0;width:480px;height:300px;background:${c}"><b style="font:22px sans-serif">${g}</b></body>`, shots[g], { width: 480, scale: 1 });
    }
  } finally { await img.close(); }
  const rec = (gate, data, screen = 'product') => recordGate({ out, round, brand, screen, gate, shot: shots[gate], data });

  console.log('trace: record and veto');
  await check('records a gate and what it found', () => {
    rec('p0'); rec('p1', { lintHits: 7, files: ['a.tsx'] });
    const t = readJson(path.join(out, round, brand, 'trace.json'));
    assert.equal(t.screens.product.gates.p1.lintHits, 7);
    assert.ok(fs.existsSync(path.join(out, round, brand, 'product', 'p1.png')));
  });
  await check('a noise finding cannot be rebutted', () => {
    assert.throws(() => rec('p2', { findings: [{ id: 'f1', text: 'Pin holes are ornament and noise', status: 'rebutted' }] }), /critic veto/);
    assert.deepEqual(vetoProblems([{ id: 'f2', text: 'Heading is weak', status: 'rebutted' }]), []);
  });
  await check('final is refused while a noise finding is open', () => {
    rec('p2', { findings: [{ id: 'f1', text: 'Double rules are clutter', status: 'disputed' }, { id: 'f2', text: 'Heading is weak', status: 'rebutted' }] });
    assert.throws(() => rec('final'), /veto still open/);
  });

  console.log('trace: veto holes');
  await check('kept straight from --data, with no dispute, does not pass final', () => {
    const r2 = (gate, data) => recordGate({ out, round, brand: 'chat-with', screen: 'product', gate, shot: shots[gate], data });
    r2('p2', { findings: [{ id: 'k1', text: 'Pin holes are ornament', status: 'kept' }] });
    assert.throws(() => r2('final'), /veto still open/);
    r2('p2', { findings: [{ id: 'k1', dispute: { score: 1 }, status: 'kept' }] });
    assert.throws(() => r2('final'), /veto still open/);
  });
  await check('rewriting the text of a finding does not drop the veto', () => {
    const r2 = (gate, data) => recordGate({ out, round, brand: 'chat-with', screen: 'product', gate, shot: shots[gate], data });
    r2('p2', { findings: [{ id: 'k2', text: 'Double rules are clutter', status: 'disputed' }] });
    assert.throws(() => r2('p2', { findings: [{ id: 'k2', text: 'Rules could be tighter', kind: 'spacing', status: 'rebutted' }] }), /critic veto/);
  });
  await check('fixed needs a final snapshot that differs from the p2 one', () => {
    const r3 = (gate, shot) => recordGate({ out, round, brand: 'health-with', screen: 'product', gate, shot, data: gate === 'p2' ? { findings: [{ id: 'x1', text: 'Too much going on in the header', status: 'fixed' }] } : {} });
    r3('p2', shots.p2);
    assert.throws(() => r3('final', shots.p2), /no final snapshot that differs/);
    r3('final', shots.final);
  });
  await check('the noise matcher catches noisy and too much going on, not too many columns', () => {
    assert.equal(vetoProblems([{ text: 'The header is noisy', status: 'open' }]).length, 1);
    assert.equal(vetoProblems([{ text: 'Too much going on up top', status: 'open' }]).length, 1);
    assert.equal(vetoProblems([{ text: 'Too many columns for a phone', status: 'open' }]).length, 0);
  });

  console.log('trace: dispute');
  await check('judges prefer the element: kept', async () => {
    const r = await dispute({ out, round, brand, screen: 'product', finding: 'f1', withEl: shots.final, withoutEl: shots.p0, judges });
    assert.equal(r.status, 'kept');
    rec('final');
  });
  await check('judges prefer it gone: must-remove, final stays blocked', async () => {
    rec('p2', { findings: [{ id: 'f3', text: 'Pin holes are ornament', status: 'disputed' }] });
    process.env.LOGO_OFF_STUB = 'against';
    try { const r = await dispute({ out, round, brand, screen: 'product', finding: 'f3', withEl: shots.final, withoutEl: shots.p0, judges }); assert.equal(r.status, 'must-remove'); }
    finally { delete process.env.LOGO_OFF_STUB; }
    assert.throws(() => rec('final'), /veto still open/);
    rec('p2', { findings: [{ id: 'f3', status: 'fixed' }] });
    rec('final');
  });

  console.log('trace: gate impact');
  await check('stub prefers later gates: +1 on every gate, strip and round file written', async () => {
    const imp = await scoreBrand({ out, round, brand, judges });
    assert.deepEqual(imp.gates, { p1: 1, p2: 1, final: 1 });
    assert.equal(imp.calls, 3);
    assert.ok(fs.statSync(path.join(out, round, brand, 'strip-product.png')).size > 5000);
    writeRoundImpact(out, round);
    assert.deepEqual(readJson(path.join(out, round, 'gate-impact.json')).brands[brand].gates, { p1: 1, p2: 1, final: 1 });
  });
  await check('a judge preferring the earlier gate gives -1; split judges give 0', async () => {
    process.env.LOGO_OFF_STUB = 'against';
    try { assert.deepEqual((await scoreBrand({ out, round, brand, judges })).gates, { p1: -1, p2: -1, final: -1 }); } finally { delete process.env.LOGO_OFF_STUB; }
    assert.deepEqual(pool({ claude: { score: 1 }, gpt: { score: -1 } }), { score: 0, delta: 0 });
    assert.deepEqual(pool({ claude: { score: null } }), { score: null, delta: null });
  });
  await check('Claude spend is capped per brand', async () => {
    const budget = { spent: 0.49, cap: 0.5 };
    const r = await judgePair({ later: shots.final, earlier: shots.p0, seed: 'cap', judges: ['claude'], budget });
    assert.equal(r.claude.skipped, 1); assert.equal(r.claude.calls, 0);
  });
} finally {
  if (!process.env.TRACE_SELFTEST_KEEP) fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failures === 0 ? 'TRACE SELFTEST OK' : `TRACE SELFTEST FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
