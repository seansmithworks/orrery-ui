// The judging arithmetic with no browser, no model and no spend: which judges count, what a round needs to pass, and what a judge that
// never answered does to a gate. `npm run eval:logo-off:selftest` and `eval:trace:selftest` run the same harness end to end in Chromium.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

// Images are copied, not drawn: only a PNG's size is read back out of one. What each was asked to hide is kept.
const drawn = vi.hoisted(() => [] as { from: string; opts: { rects?: object[]; crop?: object } }[]);
vi.mock("./logo-off/images.mjs", () => ({
  startImages: async () => ({
    transform: async (from: string, to: string, opts: { crop?: object } = {}) => {
      drawn.push({ from, opts });
      mkdirSync(join(to, ".."), { recursive: true });
      writeFileSync(to, Buffer.concat([readFileSync(from), Buffer.from(opts.crop ? "tile" : "")]));
    },
    renderHtml: async (_html: string, to: string) => { mkdirSync(join(to, ".."), { recursive: true }); writeFileSync(to, "png"); },
    close: async () => {},
  }),
}));

// @ts-expect-error plain .mjs module with no types
import { REPO, isAnchor, shuffle } from "./logo-off/common.mjs";
// @ts-expect-error plain .mjs module with no types
import { JUDGES, ask } from "./logo-off/judges.mjs";
// @ts-expect-error plain .mjs module with no types
import { readSignatures, runRound } from "./logo-off/run.mjs";
// @ts-expect-error plain .mjs module with no types
import { scoreRound } from "./logo-off/score.mjs";
// @ts-expect-error plain .mjs module with no types
import { craftTask, matchTask, parseReply, signatureTask } from "./logo-off/tasks.mjs";
// @ts-expect-error plain .mjs module with no types
import { CAP_USD, dispute, judgePair, pool, recordGate, scoreBrand, vetoProblems } from "./logo-off/trace.mjs";

const tmp = mkdtempSync(join(tmpdir(), "logo-off-unit-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const dir = () => { const d = join(tmp, String(++n)); mkdirSync(d); return d; };
const png = (name: string, tag = name) => {
  const b = Buffer.alloc(40);
  b.writeUInt32BE(320, 16); b.writeUInt32BE(200, 20); b.write(tag.slice(0, 16), 24);
  const f = join(tmp, `${name}.png`);
  writeFileSync(f, b);
  return f;
};

// ---- One round, written straight to disk as the judges' raw replies.
const SPACES = ["alpha", "beta"];
const LINEUP = SPACES.flatMap((s) => [`${s}-with`, `${s}-without`]);
const ANCHORS = Array.from({ length: 10 }, (_, i) => `anchor-a${i}`);
const MOVES = [{ id: "m1", name: "One", where: "both" }, { id: "m2", name: "Two", where: "product" }, { id: "m3", name: "Three", where: "settings" }];
type Judge = { pairs?: Record<string, string>; crafts?: Record<string, "with" | "without">; anchors?: string[]; failed?: boolean; runs?: number; chrome?: Record<string, string>; seen?: Record<string, [boolean, boolean]> };
/** `pairs` maps a product brand to the brand the judge picked for it; every other brand is paired right. */
function round(judges: Record<string, Judge>, { anchors = ANCHORS } = {}) {
  const root = dir(), brands = [...LINEUP, ...anchors];
  writeFileSync(join(root, "round.json"), JSON.stringify({ round: "u", brands, lineup: LINEUP, anchors, absentAnchors: [], spaces: SPACES }));
  for (const [name, j] of Object.entries(judges)) {
    const raw = join(root, "raw", name);
    mkdirSync(raw, { recursive: true });
    const save = (task: string, rec: object) => writeFileSync(join(raw, `${task}.json`), JSON.stringify({ judge: name, task, ok: !j.failed, attempts: [{ model: name }], costUsd: 0, ...rec }));
    for (let run = 1; run <= (j.runs ?? 1); run++) {
      const labels = Object.fromEntries(brands.flatMap((b, i) => [[`P${i + 1}`, b], [`S${i + 1}`, b]]));
      const answer = (picks: Record<string, string> = {}) => (j.failed ? null : { pairs: Object.fromEntries(brands.map((b, i) => [`P${i + 1}`, `S${brands.indexOf(picks[b] ?? b) + 1}`])) });
      save(`match-r${run}`, { kind: "match", variant: "crop", run, labels, answer: answer(j.pairs) });
      save(`chrome-r${run}`, { kind: "match", variant: "chrome", run, labels, answer: answer(j.chrome) });
      for (const s of SPACES) save(`craft-${s}-r${run}`, { kind: "craft", run, space: s, labels: { A: `${s}-without`, B: `${s}-with` }, answer: j.failed ? null : { better: (j.crafts?.[s] ?? "with") === "with" ? "B" : "A", reason: "r" } });
      // Three moves of one brand, each claimed for other screens: seen on [product, Settings].
      if (j.seen) save(`signature-r${run}`, { kind: "signature", run, brand: "alpha-with", moves: MOVES, answer: { moves: Object.fromEntries(Object.entries(j.seen).map(([m, [product, settings]]) => [m, { product, settings }])) } });
    }
  }
  return scoreRound(root);
}
const swap = (a: string, b: string) => ({ [a]: b, [b]: a });

describe("logo-off: which judges count", () => {
  it("a judge counts at 90% of anchors and is void below it", () => {
    expect(round({ j: {} }).judges.j).toMatchObject({ void: false, anchor: { hit: 10, n: 10, pct: 1 } });
    // Nine of ten: a judge can only miss in pairs, so one anchor is swapped with a lineup brand.
    expect(round({ j: { pairs: swap("anchor-a0", "alpha-with") } }).judges.j).toMatchObject({ void: false, anchor: { hit: 9, n: 10 } });
    expect(round({ j: { pairs: swap("anchor-a0", "anchor-a1") } }).judges.j).toMatchObject({ void: true, anchor: { hit: 8, n: 10 } });
    // To the hundredth: 10 misses of 100, then 11.
    const anchors = Array.from({ length: 100 }, (_, i) => `anchor-b${i}`);
    const missing = (pairs: object) => round({ j: { pairs: { ...Object.assign({}, ...[0, 2, 4, 6, 8].map((i) => swap(anchors[i], anchors[i + 1]))), ...pairs } } }, { anchors }).judges.j;
    expect(missing({})).toMatchObject({ void: false, anchor: { hit: 90, n: 100 } });
    expect(missing(swap(anchors[10], "alpha-with"))).toMatchObject({ void: true, anchor: { hit: 89, n: 100 } });
  });

  it("a judge that was never shown to see is void: no anchors in the round, or no match reply that parsed", () => {
    const blind = round({ j: {} }, { anchors: [] });
    expect(blind.judges.j).toMatchObject({ void: true, anchor: { n: 0, pct: null } });
    expect(blind.pooled).toMatchObject({ allVoid: true, pass: { all: false } });
    const silent = round({ good: {}, silent: { failed: true } });
    expect(silent.judges.silent).toMatchObject({ void: true, matchRuns: 0 });
    expect(silent.judges.silent.failed).toHaveLength(4);
    expect(silent.pooled.judges).toEqual(["good"]);
  });

  it("a void judge is left out of every pooled number, and a round of void judges cannot pass", () => {
    const wrong = { ...swap("anchor-a0", "anchor-a1"), ...swap("alpha-with", "beta-with") };
    const r = round({ good: { pairs: swap("alpha-without", "beta-without") }, bad: { pairs: wrong, crafts: { alpha: "without", beta: "without" } } });
    expect(r.pooled).toMatchObject({ judges: ["good"], allVoid: false, anchor: 1, match: { with: 1, without: 0, lift: 1 }, craft: { overall: 1 } });
    expect(r.pooled.pass).toEqual({ match: true, lift: true, craft: true, craftFloor: true, all: true });
    expect(r.confusion.runs).toBe(1);
    const all = round({ bad: { pairs: { ...swap("anchor-a0", "anchor-a1"), ...swap("alpha-without", "beta-without") } } });
    expect(all.pooled).toMatchObject({ judges: ["bad"], allVoid: true, match: { with: 1, without: 0 } });
    expect(all.pooled.pass).toMatchObject({ match: true, lift: true, craft: true, craftFloor: true, all: false });
  });
});

describe("logo-off: the pass bar", () => {
  const without = swap("alpha-without", "beta-without");
  it("the match, the lift, the craft and the weakest space each fail a round alone", () => {
    expect(round({ j: { pairs: without } }).pooled.pass.all).toBe(true);
    // with 0 of 2
    expect(round({ j: { pairs: swap("alpha-with", "beta-with") } }).pooled).toMatchObject({ match: { with: 0, without: 1, lift: -1 }, pass: { match: false, lift: false, all: false } });
    // both arms perfect: no lift
    expect(round({ j: {} }).pooled).toMatchObject({ match: { with: 1, without: 1, lift: 0 }, pass: { match: true, lift: false, craft: true, craftFloor: true, all: false } });
    // craft 50% overall clears its bar, but one space at 0 is under the floor
    expect(round({ j: { pairs: without, crafts: { alpha: "without" } } }).pooled).toMatchObject({ craft: { overall: 0.5, bySpace: { alpha: 0, beta: 1 } }, pass: { match: true, lift: true, craft: true, craftFloor: false, all: false } });
    expect(round({ j: { pairs: without, crafts: { alpha: "without", beta: "without" } } }).pooled.pass).toMatchObject({ craft: false, craftFloor: false, all: false });
  });

  it("nothing judged is not a pass", () => {
    const r = round({});
    expect(r.pooled).toMatchObject({ match: { with: null, without: null, lift: null }, craft: { overall: null }, pass: { match: false, lift: false, craft: false, craftFloor: false, all: false } });
  });

  it("a round on the match and craft bars passes, and an answer short of any one does not", () => {
    // 17 of 20 on the with arm is 85%, and the without arm sits a lift of 20 points under it.
    const wrong = swap("alpha-with", "beta-with"), both = { ...wrong, ...swap("alpha-without", "beta-without") };
    const at = (runs: Record<string, Judge>) => round(runs).pooled;
    const near = at({ a: { runs: 17, pairs: without }, b: { runs: 3, pairs: both } });
    expect(near).toMatchObject({ match: { with: 0.85, without: 0 }, pass: { match: true, lift: true, all: true } });
    expect(at({ a: { runs: 16, pairs: without }, b: { runs: 3, pairs: both } }).pass).toMatchObject({ match: false, all: false });
    expect(at({ a: { runs: 7 }, b: { runs: 2, pairs: without } })).toMatchObject({ match: { with: 1, without: 7 / 9 }, pass: { lift: true } });
    expect(at({ a: { runs: 9 }, b: { runs: 2, pairs: without } }).pass).toMatchObject({ lift: false, all: false });
    // 13 of 20 against in one space is 35%, the floor; the other space carries the half.
    const floor = (against: number) => at({ a: { runs: 20 - against, pairs: without }, b: { runs: against, pairs: without, crafts: { alpha: "without" } } }).pass;
    expect([floor(13).craftFloor, floor(14).craftFloor]).toEqual([true, false]);
    // Lost in both spaces by 10 of 20 judges' runs is the half that craft needs; one more is under it, and over the floor.
    const half = (against: number) => at({ a: { runs: 20 - against, pairs: without }, b: { runs: against, pairs: without, crafts: { alpha: "without", beta: "without" } } }).pass;
    expect(half(10)).toMatchObject({ craft: true, craftFloor: true, all: true });
    expect(half(11)).toMatchObject({ craft: false, craftFloor: true, all: false });
  });

  it("agreement, confusion and chance are counted over the answers given", () => {
    const r = round({ a: { runs: 3 }, b: { pairs: swap("alpha-with", "beta-with"), crafts: { alpha: "without" } } }, { anchors: [] });
    expect(r.crossJudge).toEqual([{ judges: ["a", "b"], match: 0.5, craft: 0.5 }]);
    expect(r.confusion).toEqual({ order: LINEUP, counts: [[3, 0, 1, 0], [0, 4, 0, 0], [1, 0, 3, 0], [0, 0, 0, 4]], runs: 4 });
    expect(r.chance.crop).toBe(1 / 4);
    expect(round({}).crossJudge).toEqual([]);
  });

  it("the headline reads the crop match; the full-screen match is reported beside it and changes nothing", () => {
    const r = round({ j: { pairs: without, chrome: { ...swap("alpha-with", "beta-with"), ...swap("anchor-a0", "anchor-a1") } } });
    expect(r.judges.j.void).toBe(false);
    expect(r.pooled).toMatchObject({ match: { with: 1 }, chrome: { with: 0, anchor: 0.8 }, pass: { all: true } });
  });

  it("pooling weighs answers, not judges, and agreement needs more than one run", () => {
    const r = round({ one: { pairs: without }, three: { runs: 3 } });
    expect(r.pooled.match.without).toBeCloseTo(6 / 8);
    // The same 6 of 8 on the with arm is under the 85% bar.
    expect(round({ one: { pairs: swap("alpha-with", "beta-with") }, three: { runs: 3 } }).pooled).toMatchObject({ match: { with: 6 / 8 }, pass: { match: false, all: false } });
    expect(r.judges.three.stability).toEqual({ match: 1, craft: 1 });
    expect(r.judges.one.stability).toEqual({ match: 0, craft: 0 });
  });
});

describe("logo-off: near misses and signatures", () => {
  it("the right space in the other arm is not a match; it is counted apart", () => {
    const r = round({ j: { pairs: swap("alpha-with", "alpha-without") } });
    expect(r.judges.j).toMatchObject({ match: { with: { hit: 1, n: 2 }, without: { hit: 1, n: 2 } }, sameSpace: { with: 1, without: 1 } });
  });

  it("a signature move counts on both screens or not at all, and as claimed on every screen it claims; void judges are left out", () => {
    const seen = { m1: [true, false], m2: [true, false], m3: [true, false] } as Record<string, [boolean, boolean]>;
    const one = round({ j: { seen } }).pooled.signature;
    expect(one.overall).toMatchObject({ both: { hit: 0, n: 3, pct: 0 }, asClaimed: { hit: 1, n: 3 } });
    const claimed = (at: Record<string, [boolean, boolean]>) => round({ j: { seen: { m1: [false, false], m2: [false, false], m3: [false, false], ...at } } }).pooled.signature.overall.asClaimed.hit;
    // Claimed for one screen, a move counts there and not on the other; claimed for both, it needs both.
    expect([claimed({ m2: [true, false] }), claimed({ m2: [false, true] }), claimed({ m3: [false, true] }), claimed({ m3: [true, false] }), claimed({ m1: [false, true] }), claimed({ m1: [true, true] })]).toEqual([1, 0, 1, 0, 0, 1]);
    const all = round({ good: { seen: { m1: [true, true], m2: [true, true], m3: [false, true] } }, bad: { seen, pairs: swap("anchor-a0", "anchor-a1") } });
    expect(all.pooled.judges).toEqual(["good"]);
    expect(all.pooled.signature.overall).toMatchObject({ both: { hit: 2, n: 3 }, asClaimed: { hit: 3, n: 3 } });
  });
});

describe("logo-off: what a judge sees and may answer", () => {
  const brands = ["a", "b", "c"];
  it("a match reply uses every label once, and nothing else", () => {
    const t = matchTask(brands, "s", () => "");
    const reply = (pairs: object) => () => parseReply(t, JSON.stringify({ pairs }));
    expect(reply({ P1: "S1", P2: "S2", P3: "S3" })().pairs).toEqual({ P1: "S1", P2: "S2", P3: "S3" });
    expect(reply({ P1: "S1", P2: "S2" })).toThrow(/no pair for P3/);
    expect(reply({ P1: "S1", P2: "S1", P3: "S3" })).toThrow(/more than once/);
    expect(reply({ P1: "S1", P2: "S2", P3: "S9" })).toThrow(/unknown Settings label/);
    expect(() => parseReply(t, "I cannot tell")).toThrow(/no JSON/);
  });

  it("a craft reply is A or B, and a signature reply is a boolean for each move on each screen", () => {
    const craft = craftTask("alpha", "s", () => "");
    expect(parseReply(craft, '{"better":"b"}').better).toBe("B");
    for (const bad of ['{"better":"tie"}', '{"better":""}', "{}"]) expect(() => parseReply(craft, bad), bad).toThrow(/must be "A" or "B"/);
    const sig = signatureTask("alpha-with", [{ name: "One", what: "w", see: "s", where: "product" }], "s", () => "");
    expect(parseReply(sig, '{"moves":{"m1":{"product":true,"settings":false}}}').moves).toEqual({ m1: { product: true, settings: false } });
    for (const bad of ['{"moves":{}}', '{"moves":{"m1":{"product":true}}}', '{"moves":{"m1":{"product":"true","settings":true}}}', '{"moves":{"m1":{"product":true,"settings":true},"m2":{"product":true,"settings":true}}}']) expect(() => parseReply(sig, bad), bad).toThrow();
  });

  it("the prompt never says which screen is which: no arm, space, anchor or claimed screen", () => {
    const names = [...LINEUP, "anchor-linear"];
    const tasks = [matchTask(names, "s", () => ""), matchTask(names, "s", () => "", "chrome"), craftTask("alpha", "s", () => ""), signatureTask("alpha-with", [{ name: "One", what: "A thing.", see: "Look.", where: "settings" }], "s", () => "")];
    for (const t of tasks) for (const word of [...names, "orrery", "without", "design system", "claimed", '"where"']) expect(t.prompt.toLowerCase(), t.kind).not.toContain(word);
    const claims = (where: string) => signatureTask("alpha-with", [{ name: "One", what: "w", see: "s", where }], "s", () => "").prompt;
    expect(claims("both")).toBe(claims("product"));
    for (const t of tasks) for (const i of t.images) expect(i.label).toMatch(/^[ABPS]\d*$/);
  });

  it("orders change with the seed, and the truth follows the shuffle", () => {
    const orders = new Set(Array.from({ length: 12 }, (_, i) => craftTask("alpha", `r:${i}`, () => "").truth.A));
    expect([...orders].sort()).toEqual(["alpha-with", "alpha-without"]);
    expect(shuffle(["a", "b", "c", "d", "e"], "x")).toEqual(shuffle(["a", "b", "c", "d", "e"], "x"));
    const t = matchTask(brands, "seed", () => "");
    const brandOf = (l: string) => t.images.find((i: { label: string }) => i.label === l).brand;
    for (const [p, s] of Object.entries(t.truth)) expect(brandOf(p)).toBe(brandOf(s as string));
    expect(isAnchor("anchor-linear")).toBe(true);
  });
});

describe("logo-off: calls and spend", () => {
  const shot = png("shot");
  afterEach(() => { for (const k of ["a", "b", "claude"]) delete JUDGES[k]; Object.assign(JUDGES, real); });
  const real = { ...JUDGES };
  const says = (...replies: (string | Error)[]) => { let i = 0; return async () => { const r = replies[Math.min(i++, replies.length - 1)]; if (r instanceof Error) throw r; return { text: r, costUsd: 0.1, tokens: {}, model: "m" }; }; };

  it("one retry, then the task has no answer; a failed task is never an answer", async () => {
    const t = craftTask("alpha", "s", () => shot);
    JUDGES.a = says("nonsense", '{"better":"A"}');
    expect(await ask("a", t)).toMatchObject({ ok: true, answer: { better: "A" }, attempts: [{ error: expect.any(String) }, {}] });
    JUDGES.a = says("nonsense");
    const bad = await ask("a", t);
    expect(bad).toMatchObject({ ok: false, answer: null });
    expect(bad.attempts).toHaveLength(2);
    JUDGES.a = says(new Error("offline"));
    expect(await ask("a", t)).toMatchObject({ ok: false, answer: null });
  });

  it("[trace] a judge that never answered is left out of a gate, not counted as a tie", async () => {
    expect(pool({ a: { score: 1 }, b: { score: null } })).toEqual({ score: 1, delta: 1 });
    expect(pool({ a: { score: -1 }, b: { score: null }, c: {} })).toEqual({ score: -1, delta: -1 });
    expect(pool({ a: { score: null }, b: { score: null } })).toEqual({ score: null, delta: null });
    expect(pool({})).toEqual({ score: null, delta: null });
    expect(pool({ a: { score: 0 }, b: { score: 1 } })).toEqual({ score: 0.5, delta: 1 });
    expect(pool({ a: { score: 1 }, b: { score: -1 } })).toEqual({ score: 0, delta: 0 });
    JUDGES.a = says("nonsense");
    const per = await judgePair({ later: shot, earlier: shot, seed: "s", judges: ["a", "stub"], budget: { spent: 0, cap: 1 } });
    expect(per.a).toMatchObject({ score: null, votes: [], calls: 1 });
    expect(per.stub).toMatchObject({ score: 1, votes: [1] });
    expect(pool(per).score).toBe(1);
  });

  it("[trace] Claude stops at the cap, and a skipped call is no vote", async () => {
    expect(CAP_USD).toBe(0.5);
    JUDGES.claude = says('{"better":"A"}');
    const budget = { spent: 0.25, cap: 0.5 };
    const { claude } = await judgePair({ later: shot, earlier: shot, seed: "s", judges: ["claude"], runs: 5, budget });
    expect(claude).toMatchObject({ calls: 3, skipped: 2 });
    expect(claude.votes).toHaveLength(3);
    // A run with no answer is not a vote against: the score is over the answers.
    JUDGES.a = says('{"better":"A"}', "nonsense");
    const half = (await judgePair({ later: shot, earlier: shot, seed: "s", judges: ["a"], runs: 3, budget: { spent: 0, cap: 1 } })).a;
    expect(half.votes).toHaveLength(1);
    expect(Math.abs(half.score)).toBe(1);
    const none = (await judgePair({ later: shot, earlier: shot, seed: "s", judges: ["claude"], budget: { spent: 0.5, cap: 0.5 } })).claude;
    expect(none).toMatchObject({ score: null, calls: 0, skipped: 1 });
  });

  const traced = (screens: string[] = ["product"], gates = ["p0", "p1", "p2", "final"]) => {
    const out = dir();
    for (const screen of screens) for (const gate of gates) recordGate({ out, round: "u", brand: "b", screen, gate, shot: png(`${gate}`) });
    return out;
  };
  it("[trace] a brand's gates: every pair scored, an unanswered gate is null and an unrecorded one says so", async () => {
    const stub = await scoreBrand({ out: traced(["product", "settings"]), round: "u", brand: "b", judges: ["stub"] });
    expect(stub).toMatchObject({ gates: { p1: 1, p2: 1, final: 1 }, calls: 6 });
    JUDGES.a = says("nonsense");
    const silent = await scoreBrand({ out: traced(), round: "u", brand: "b", judges: ["a"] });
    expect(silent.gates).toEqual({ p1: null, p2: null, final: null });
    expect(silent.screens.product.p1).toMatchObject({ score: null, delta: null });
    const gap = await scoreBrand({ out: traced(["product"], ["p0", "p1", "final"]), round: "u", brand: "b", judges: ["stub"] });
    expect(gap.gates).toEqual({ p1: 1, p2: null, final: null });
    expect(gap.screens.product.p2).toEqual({ delta: null, note: "missing p2" });
  });

  it("[trace] every word for clutter is a veto, so is a flag that says noise, and a plain finding is neither", () => {
    const open = (f: object) => vetoProblems([{ id: "f", status: "open", ...f }]).length;
    const many = ["marks", "elements", "details", "borders", "rules", "lines", "accents", "pins"].map((w) => `Too many ${w} here`), rival = ["marks", "elements", "rules", "borders", "accents"].map((w) => `Competing ${w}`);
    for (const text of [...many, ...rival, "Clutter", "Ornamental", "Decoration", "Noise", "Noisy", "BUSY", "Too much going on", "Pin hole", "Pinhole", "A double rule", "An extra rule"]) expect(open({ text }), text).toBe(1);
    expect([open({ text: "Tidy it", noise: true }), open({ text: "Tidy it", kind: "clutter" }), open({ text: "Tidy it", noise: false }), open({ text: "Business hours", kind: "copy" }), open({})]).toEqual([1, 1, 0, 0, 0]);
    expect(vetoProblems([{ text: "Clutter", status: "open" }])[0]).toMatch(/^finding Clutter: /);
    expect(vetoProblems()).toEqual([]);
  });

  it("[trace] the builder cannot keep, reword or rebut a clutter finding by recording the gate again", () => {
    const at = { out: dir(), round: "u", brand: "b", screen: "product", gate: "p2", shot: png("p2") };
    const record = (...findings: object[]) => recordGate({ ...at, data: { findings } }).screens.product.gates.p2.findings;
    expect(() => recordGate({ ...at, gate: "p3" })).toThrow(/gate must be one of/);
    expect(() => recordGate({ ...at, shot: join(tmp, "none.png") })).toThrow(/no screenshot/);
    // A verdict only the judges can give is dropped, and so is one written in with the finding.
    expect(record({ id: "a", text: "Clutter", status: "kept", dispute: { score: 1 } })[0]).toMatchObject({ status: "open", noise: true });
    expect(record({ id: "a", text: "Fine", kind: "copy", noise: false, status: "kept", dispute: { score: 1 } })[0]).toMatchObject({ text: "Clutter", noise: true, status: "open" });
    expect(record({ id: "a", status: "fixed", note: "gone" })[0]).toMatchObject({ text: "Clutter", status: "fixed", note: "gone" });
    expect(record({ id: "a" })[0]).toMatchObject({ status: "fixed" });
    // A finding with another id, or none, is another finding; one that is no clutter may be rebutted.
    expect(record({ id: "b", text: "Weak title", status: "rebutted" }, { text: "Loose gap", status: "open" }, { text: "Loose gap", status: "open" })).toHaveLength(4);
    expect(() => record({ id: "a", status: "rebutted" })).toThrow(/critic veto: a names clutter/);
    // The final gate reads every screen, each against its own final shot.
    expect(() => recordGate({ ...at, gate: "final", shot: png("p2") })).toThrow(/product: finding a: marked fixed but no final snapshot/);
    recordGate({ ...at, gate: "final", shot: png("changed") });
    recordGate({ ...at, screen: "settings", gate: "final", shot: png("p2") });
  });

  it("[trace] a clutter finding closes only by a dispute the judges won or a changed final screen", async () => {
    const a = png("before"), b = png("after");
    const noise = { id: "f", text: "Double rules are clutter" };
    expect(vetoProblems([{ ...noise, status: "kept", dispute: { score: 1 } }])).toEqual([]);
    for (const score of [0, -1, null, undefined]) expect(vetoProblems([{ ...noise, status: "kept", dispute: { score } }]), String(score)).toHaveLength(1);
    expect(vetoProblems([{ ...noise, status: "fixed" }], { p2Shot: a, finalShot: b })).toEqual([]);
    expect(vetoProblems([{ ...noise, status: "fixed" }], { p2Shot: a, finalShot: a })).toHaveLength(1);
    expect(vetoProblems([{ ...noise, status: "fixed" }], { p2Shot: a })).toHaveLength(1);
    for (const status of ["open", "disputed", "rebutted", undefined]) expect(vetoProblems([{ ...noise, status }])).toHaveLength(1);
    for (const text of ["Heading is weak", "Too many columns for a phone"]) expect(vetoProblems([{ id: "g", text, status: "open" }])).toEqual([]);
    for (const text of ["The header is noisy", "A busy header", "Decorative pins", "Extra ornament", "Too much going on up top", "Too many borders", "Competing rules"]) expect(vetoProblems([{ id: "g", text, status: "open" }]), text).toHaveLength(1);

    const out = dir(), at = { out, round: "u", brand: "b", screen: "product" };
    recordGate({ ...at, gate: "p2", shot: a, data: { findings: [{ ...noise, status: "kept", dispute: { score: 1 } }] } });
    expect(() => recordGate({ ...at, gate: "final", shot: b })).toThrow(/veto still open/);
    expect(() => recordGate({ ...at, gate: "p2", shot: a, data: { findings: [{ id: "f", status: "rebutted" }] } })).toThrow(/critic veto/);
    // Judges that answer nothing, or split, do not keep the element.
    JUDGES.a = says("nonsense");
    const asked = (judges: string[]) => dispute({ ...at, finding: "f", withEl: a, withoutEl: b, judges });
    expect(await asked(["a"])).toMatchObject({ status: "must-remove", score: null });
    expect(() => recordGate({ ...at, gate: "final", shot: b })).toThrow(/veto still open/);
    JUDGES.a = async (t: { truth: { A: string } }) => ({ text: JSON.stringify({ better: t.truth.A.endsWith("-with") ? "B" : "A" }), costUsd: 0, tokens: {}, model: "m" });
    expect(await asked(["a", "stub"])).toMatchObject({ status: "must-remove", score: 0 });
    // Nor does rewording the finding, or moving on to another screen.
    recordGate({ ...at, gate: "p2", shot: a, data: { findings: [{ id: "f", text: "Rules could be tighter", kind: "spacing", noise: false }] } });
    expect(() => recordGate({ ...at, gate: "final", shot: b })).toThrow(/veto still open/);
    expect(() => recordGate({ ...at, screen: "settings", gate: "final", shot: b })).toThrow(/veto still open/);
    expect(await asked(["stub"])).toMatchObject({ status: "kept", score: 1 });
    recordGate({ ...at, gate: "final", shot: b });
  });

  it("a signature file that fails the build's own check, or names a brand not in the lineup, stops the round", () => {
    const example = JSON.parse(readFileSync(join(REPO, "tokens/checks/signature.example.json"), "utf8"));
    const d = dir(), file = join(d, "signature.json"), map = join(d, "map.json");
    const read = (doc: object, brand = "alpha-with") => { writeFileSync(file, JSON.stringify(doc)); writeFileSync(map, JSON.stringify({ [brand]: file })); return readSignatures(map, LINEUP); };
    expect(read(example)).toEqual({ "alpha-with": example.moves });
    expect(() => read({ ...example, moves: [{ ...example.moves[0], what: "An eyebrow over every heading." }, example.moves[1]] })).toThrow(/names a banned move/);
    expect(() => read(example, "gamma-with")).toThrow(/not in the lineup: gamma-with/);
  });

  it("a round runs every task for every judge, saves each reply, and refuses to start over its budget", async () => {
    const screens = dir(), anchors = dir(), work = dir(), out = dir();
    const names = [...LINEUP.flatMap((b) => [`${b}.png`, `${b}-settings.png`])];
    for (const f of names) copyFileSync(shot, join(screens, f));
    // Notion has only one of its two screens, so it is as absent as Vercel, which has none.
    const known = [...["linear", "stripe"].flatMap((a) => [`anchor-${a}-product.png`, `anchor-${a}-settings.png`]), "anchor-notion-product.png"];
    for (const f of known) copyFileSync(shot, join(anchors, f));
    const crops = join(work, "crops.json"), masks = join(work, "masks.json");
    writeFileSync(crops, JSON.stringify(Object.fromEntries([...names, ...known].map((f) => [f, { x: 0, y: 0, w: 1, h: 1 }]))));
    const hide = [{ x: 0, y: 0, w: 0.5, h: 0.1 }];
    writeFileSync(masks, JSON.stringify({ "alpha-with.png": hide }));
    const base = { round: "u", runs: 2, screens, anchors, out, work, spaces: SPACES, masks, crops, signatures: null, trace: work, scorecardPath: join(work, "card.png") };
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      drawn.length = 0;
      const { results } = await runRound({ ...base, judges: ["stub"] });
      // Its logo is painted out on both images made from the screen: the full one and the tile.
      const logo = drawn.filter((d) => d.from === join(screens, "alpha-with.png"));
      expect(logo.map((d) => d.opts.rects)).toEqual([hide, hide]);
      expect(logo.filter((d) => d.opts.crop)).toHaveLength(1);
      expect(results.judges.stub).toMatchObject({ matchRuns: 2, chromeRuns: 2, craftRuns: 4, failed: [], void: false, anchor: { hit: 4, n: 4 } });
      expect(existsSync(join(out, "u/raw/stub/match-r2.json"))).toBe(true);
      expect(JSON.parse(readFileSync(join(out, "u/round.json"), "utf8"))).toMatchObject({ anchors: ["anchor-linear", "anchor-stripe"], absentAnchors: ["anchor-vercel", "anchor-notion"] });
      // Every image a judge is handed is named by its label alone, in a folder that says nothing.
      const paths: string[] = [];
      let calls = 0;
      JUDGES.claude = async (t: { images: { label: string; path: string }[] }) => {
        calls++;
        for (const i of t.images) { expect(basename(i.path)).toBe(`${i.label}.png`); paths.push(i.path); }
        // The first task is the headline match, which is made on content tiles, never on full screens.
        for (const i of t.images) expect(readFileSync(i.path, "latin1").endsWith("tile"), i.label).toBe(true);
        return { text: "nonsense", costUsd: 0.2, tokens: {}, model: "m" };
      };
      const { estimate } = await runRound({ ...base, round: "v", judges: ["claude"], estimateOnly: true });
      expect(estimate.claudeCalls).toBe(8);
      await expect(runRound({ ...base, round: "v", judges: ["claude"], maxUsd: estimate.claudeUsd - 0.01 })).rejects.toThrow(/over --max-usd/);
      expect(calls).toBe(0);
      // Spend that passes the cap mid-round stops the round there: one task, asked twice, was already over.
      const over = await runRound({ ...base, round: "v", judges: ["claude"], maxUsd: estimate.claudeUsd });
      expect(calls).toBe(2);
      expect(over.results.judges.claude).toMatchObject({ failed: ["match-r1"], void: true });
      for (const p of paths) for (const word of [...SPACES, "with", "anchor"]) expect(p).not.toContain(word);
      writeFileSync(crops, JSON.stringify(Object.fromEntries(names.map((f) => [f, { x: 0, y: 0, w: 1, h: 1 }]))));
      await expect(runRound({ ...base, round: "w", judges: ["stub"] })).rejects.toThrow(/no crop for anchor-linear-product\.png/);
      rmSync(join(screens, "alpha-with.png"));
      await expect(runRound({ ...base, round: "w", judges: ["stub"] })).rejects.toThrow(/lineup screens missing/);
    } finally { log.mockRestore(); }
  });
});
