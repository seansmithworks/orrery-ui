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

export async function runPrompt(p, { callModel, checkTree, catalog, system, maxRepairs = MAX_REPAIRS }) {
  const attempts = [];
  let user = userMessage(p);
  let tree = null;
  for (let round = 0; round <= maxRepairs; round++) {
    let reply;
    try {
      reply = await callModel({ system, user });
    } catch (e) {
      attempts.push({ ok: false, rules: ['call'], errors: [{ path: '$', rule: 'call', message: String(e.message ?? e) }] });
      break;
    }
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
  const firstOk = attempts[0]?.ok === true;
  return {
    id: p.id,
    attempts: attempts.length,
    validFirstTime: firstOk,
    validAfterRepair: !firstOk && last.ok,
    valid: last.ok,
    rulesPerAttempt: attempts.map((a) => a.rules),
    errorsPerAttempt: attempts.map((a) => a.errors),
    tokens: attempts.map((a) => a.tokens ?? null),
    costUsd: attempts.reduce((s, a) => s + (a.costUsd ?? 0), 0),
    ms: attempts.reduce((s, a) => s + (a.ms ?? 0), 0),
    tree: last.ok ? tree : null,
    lastTree: tree,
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

export function summarise(results) {
  const n = results.length;
  const count = (f) => results.filter(f).length;
  const rules = {};
  for (const r of results) for (const a of r.rulesPerAttempt.slice(0, 1)) for (const rule of a) rules[rule] = (rules[rule] ?? 0) + 1;
  const allRules = {};
  for (const r of results) for (const a of r.rulesPerAttempt) for (const rule of a) allRules[rule] = (allRules[rule] ?? 0) + 1;
  return {
    prompts: n,
    validFirstTime: count((r) => r.validFirstTime),
    validAfterRepair: count((r) => r.validAfterRepair),
    neverValid: count((r) => !r.valid),
    firstAttemptRules: rules,
    allAttemptRules: allRules,
    modelCalls: results.reduce((s, r) => s + r.attempts, 0),
  };
}
