// The loop for one prompt: ask the model for a tree, check it, send the errors back for a corrected tree, at most twice.
// callModel({ system, user }) -> { text, tokens?, costUsd?, ms? } is injected, so tests stub it and the CLI wrapper lives in run.mjs.
// Model output is parsed as JSON only; it is never evaluated as code.
export const MAX_REPAIRS = 2;

/** One JSON object from the reply, bare or inside one markdown fence. Anything else is a parse failure. */
export function extractJson(text) {
  const t = String(text ?? '').trim();
  const fenced = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n?```$/i.exec(t);
  const body = fenced ? fenced[1] : t;
  try {
    const v = JSON.parse(body);
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return { error: 'The reply is JSON but not one object.' };
    return { tree: v };
  } catch (e) {
    return { error: `The reply is not a single JSON object (${e.message}). Reply with the JSON object only, no prose and no extra text.` };
  }
}

export function userMessage(p) {
  return p.data === undefined ? p.prompt : `${p.prompt}\n\nData to use (use these numbers, add none of your own):\n${JSON.stringify(p.data)}`;
}

export function repairMessage(p, previous, errors) {
  const list = errors.map((e) => `- ${e.path} [${e.rule}] ${e.message}`).join('\n');
  return `${userMessage(p)}\n\nYour previous tree:\n${previous}\n\nThe checker rejected it:\n${list}\n\nReply with the corrected full tree as one JSON object, nothing else.`;
}

/** Shape facts about one tree, no judging: node count, depth, component types and how often, and whether it is trivial. */
export function treeStats(tree) {
  const types = {};
  let nodes = 0, depth = 0;
  const walk = (n, d) => {
    nodes++;
    depth = Math.max(depth, d);
    types[n.type] = (types[n.type] ?? 0) + 1;
    for (const c of Array.isArray(n.children) ? n.children : []) if (c !== null && typeof c === 'object') walk(c, d + 1);
  };
  const root = tree?.root;
  if (root && typeof root === 'object') walk(root, 1);
  const kids = Array.isArray(root?.children) ? root.children : [];
  const onlyStringsUnderStack = root?.type === 'Stack' && kids.every((c) => typeof c === 'string');
  return { nodes, depth, distinctTypes: Object.keys(types).length, types, trivial: nodes < 3 || onlyStringsUnderStack };
}

/** One model call, retried once if it throws. A second throw is infrastructure, not the model's answer. */
async function callWithRetry(callModel, req) {
  let calls = 0;
  let lastError;
  for (let i = 0; i < 2; i++) {
    calls++;
    try {
      return { reply: await callModel(req), calls };
    } catch (e) {
      lastError = String(e.message ?? e);
    }
  }
  return { error: lastError, calls };
}

export async function runPrompt(p, { callModel, checkTree, catalog, system, maxRepairs = MAX_REPAIRS }) {
  const attempts = [];
  let user = userMessage(p);
  let tree = null;
  let calls = 0;
  let infraError = null;
  for (let round = 0; round <= maxRepairs; round++) {
    const got = await callWithRetry(callModel, { system, user });
    calls += got.calls;
    if (got.error !== undefined) {
      infraError = got.error;
      break;
    }
    const reply = got.reply;
    const parsed = extractJson(reply.text);
    let errors;
    if (parsed.error) errors = [{ path: '$', rule: 'parse', message: parsed.error }];
    else {
      tree = parsed.tree;
      errors = checkTree(tree, catalog).errors;
    }
    attempts.push({ ok: errors.length === 0, rules: [...new Set(errors.map((e) => e.rule))], errors, tokens: reply.tokens, costUsd: reply.costUsd, ms: reply.ms });
    if (errors.length === 0) break;
    if (parsed.error) tree = null;
    user = repairMessage(p, parsed.error ? String(reply.text).slice(0, 4000) : JSON.stringify(tree), errors);
  }
  const last = attempts[attempts.length - 1];
  const infra = infraError !== null;
  const firstOk = !infra && attempts[0]?.ok === true;
  const valid = !infra && last?.ok === true;
  return {
    id: p.id,
    kind: p.kind ?? null,
    set: p.set ?? null,
    infra,
    infraError,
    attempts: attempts.length,
    calls,
    validFirstTime: firstOk,
    validAfterRepair: !infra && !firstOk && valid,
    valid,
    rulesPerAttempt: attempts.map((a) => a.rules),
    errorsPerAttempt: attempts.map((a) => a.errors),
    tokens: attempts.map((a) => a.tokens ?? null),
    costUsd: attempts.reduce((s, a) => s + (a.costUsd ?? 0), 0),
    ms: attempts.reduce((s, a) => s + (a.ms ?? 0), 0),
    tree: valid ? tree : null,
    lastTree: tree,
    stats: valid ? treeStats(tree) : null,
  };
}

/** Runs fn over items, at most `n` at a time, results in item order. */
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

const rate = (k, n) => (n ? Math.round((1000 * k) / n) / 10 : null);

/**
 * results: one entry per sample (a prompt run N times appears N times, same id).
 * Infra samples are reported in their own count and left out of every rate; `scored` is the denominator.
 */
export function summarise(results) {
  const n = results.length;
  const count = (f) => results.filter(f).length;
  const scoredRs = results.filter((r) => !r.infra);
  const scored = scoredRs.length;
  const firstRules = {};
  const allRules = {};
  for (const r of scoredRs) {
    r.rulesPerAttempt.slice(0, 1).forEach((a) => a.forEach((rule) => (firstRules[rule] = (firstRules[rule] ?? 0) + 1)));
    r.rulesPerAttempt.forEach((a) => a.forEach((rule) => (allRules[rule] = (allRules[rule] ?? 0) + 1)));
  }
  const byId = new Map();
  for (const r of results) byId.set(r.id, [...(byId.get(r.id) ?? []), r]);
  const perPrompt = [...byId.entries()].map(([id, rs]) => {
    const ok = rs.filter((r) => !r.infra);
    return { id, kind: rs[0].kind ?? null, samples: rs.length, scored: ok.length, infra: rs.length - ok.length, firstTime: ok.filter((r) => r.validFirstTime).length, finalValid: ok.filter((r) => r.valid).length };
  });
  const full = perPrompt.filter((p) => p.scored > 0);
  const allSome = (key) => ({ all: full.filter((p) => p[key] === p.scored).length, some: full.filter((p) => p[key] > 0 && p[key] < p.scored).length, none: full.filter((p) => p[key] === 0).length });
  const byKind = {};
  for (const r of results) {
    const k = r.kind ?? 'all';
    const b = (byKind[k] ??= { samples: 0, infra: 0, scored: 0, validFirstTime: 0, validAfterRepair: 0, neverValid: 0 });
    b.samples++;
    if (r.infra) b.infra++;
    else {
      b.scored++;
      if (r.validFirstTime) b.validFirstTime++;
      else if (r.validAfterRepair) b.validAfterRepair++;
      else b.neverValid++;
    }
  }
  const typeHistogram = {};
  for (const r of results) if (r.stats) for (const [t, c] of Object.entries(r.stats.types)) typeHistogram[t] = (typeHistogram[t] ?? 0) + c;
  const withStats = results.filter((r) => r.stats);
  return {
    prompts: byId.size,
    samples: n,
    scored,
    infra: count((r) => r.infra),
    validFirstTime: count((r) => r.validFirstTime),
    validAfterRepair: count((r) => r.validAfterRepair),
    neverValid: count((r) => !r.infra && !r.valid),
    validFirstTimeRate: rate(count((r) => r.validFirstTime), scored),
    neverValidRate: rate(count((r) => !r.infra && !r.valid), scored),
    perPrompt,
    promptsFirstTime: allSome('firstTime'),
    promptsFinalValid: allSome('finalValid'),
    byKind,
    firstAttemptRules: firstRules,
    allAttemptRules: allRules,
    typeHistogram,
    trivialTrees: withStats.filter((r) => r.stats.trivial).length,
    treesWithStats: withStats.length,
    modelCalls: results.reduce((s, r) => s + (r.calls ?? r.attempts), 0),
  };
}
