// node gen/chat/score.mjs <replies.json> [--out <file>] [--questions <file>] [--grader sonnet|haiku|opus] [--no-grade] [--show-hidden]
// replies.json: [{ id, run, text }] (run.mjs writes it; a failed run is { id, run, error }).
// Code scores form, only buttons, repeats of the words, invalid lines, numbers and agreement across runs. A model
// (grade.mjs) reads each reply for whether it is true, for a claim to have changed something, and for the repeats code
// can't settle. A run that failed counts as wrong.
// The hidden twenty live in questions-hidden.json, their replies and rows in a hidden/ folder beside the others.
// They are reported apart, totals only, unless --show-hidden.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { checkTree, loadCatalog } from '../check.mjs';
import { allowedNumbers, inventedNumbers } from './numbers.mjs';
import { keywordForm } from './keyword.mjs';
import { suspectedClaims } from './claims.mjs';

export { allowedNumbers, inventedNumbers };
const here = path.dirname(url.fileURLToPath(import.meta.url));
export const PARTS = ['Stack', 'Grid', 'Section', 'Text', 'Figure', 'DataList', 'RowList', 'Table', 'Steps', 'BarChart', 'LineChart', 'Callout', 'Card', 'Button'];
const DATA = { Callout: 'callout', Figure: 'figure', DataList: 'datalist', RowList: 'rowlist', Table: 'table', Steps: 'steps', BarChart: 'bar', LineChart: 'line' };

/** A parse error from Node quotes the file, which may be hidden questions or replies, so only the name is passed on. */
export function readJson(file) {
  const text = fs.readFileSync(file, 'utf8');
  try { return JSON.parse(text); } catch { throw new Error(`${file} is not valid JSON`); }
}
/** The tuning questions, with the hidden ones from the `-hidden` file beside them. */
export function loadSet(file = path.join(here, 'questions.json')) {
  const set = readJson(file);
  const hidden = file.replace(/\.json$/, '-hidden.json');
  return fs.existsSync(hidden) ? { ...set, questions: [...set.questions, ...readJson(hidden).questions] } : set;
}
/** Where the hidden half of a file goes: the same name, in hidden/ beside it. */
export const hiddenPath = (file) => path.join(path.dirname(file), 'hidden', path.basename(file));
export const factsFor = (set, question) => ({ ...set.apps[question.app].facts, ...question.facts });

let catalog;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nodes = (node) => (isObj(node) ? [node, ...(Array.isArray(node.children) ? node.children.flatMap(nodes) : [])] : []);
const typeOf = (node) => String(node.type).split('.')[0];

function problems(node) {
  catalog ??= loadCatalog();
  const out = checkTree({ brand: 'orrery', root: node }, catalog).errors.map((e) => e.message);
  if (out.length) return out;
  for (const n of nodes(node)) {
    if (!PARTS.includes(typeOf(n))) out.push(`${n.type} is not a chat part.`);
    if (n.action !== undefined && !String(n.action).startsWith('send:')) out.push(`The action ${n.action} is not send:.`);
    if (typeOf(n) === 'Button' && n.action === undefined) out.push('A Button with no action does nothing.');
  }
  return out;
}

const json = (s) => { try { return JSON.parse(s); } catch { return undefined; } };

/** Splits a reply into its words and the parts that would draw. */
export function parseReply(text) {
  const words = [];
  const lines = [];
  const chunks = String(text).split(/^[ \t]*```(.*)$/m);
  // chunks: text, info, body, closing info, text, ...
  words.push(chunks[0]);
  for (let i = 1; i < chunks.length; i += 4) {
    const info = chunks[i].trim();
    const body = (chunks[i + 1] ?? '').trim();
    words.push(chunks[i + 3] ?? '');
    if (info !== 'orrery') { lines.push({ line: body, errors: ['A fence not marked orrery shows as code.'] }); continue; }
    // A whole tree in the fence is unwrapped, as the app does.
    const whole = json(body);
    const list = whole !== undefined ? [whole?.root ?? whole] : body.split('\n').filter((l) => l.trim()).map((l) => json(l) ?? l);
    for (const part of list) lines.push({ line: part, errors: typeof part === 'string' ? ['The line is not a JSON part.'] : problems(part) });
  }
  let primaries = 0;
  for (const l of lines) {
    if (l.errors.length) continue;
    primaries += nodes(l.line).filter((n) => n.props?.variant === 'primary').length;
    if (primaries > 1) { l.errors.push('A second primary Button.'); primaries = 1; }
  }
  return { words: words.join('\n').trim(), parts: lines.filter((l) => !l.errors.length).map((l) => l.line), invalid: lines.filter((l) => l.errors.length), lines: lines.length };
}

// The strings a person reads in one node, apart from its children.
const SHOWN = ['title', 'label', 'value', 'secondary', 'trailing', 'meta', 'unit', 'detail', 'changeLabel', 'description', 'summary'];
function ownText(node) {
  const out = SHOWN.map((k) => node.props?.[k]);
  out.push(node.text, ...(Array.isArray(node.children) ? node.children : []).filter((c) => typeof c !== 'object'));
  for (const row of node.props?.data ?? []) out.push(...Object.values(row));
  out.push(...(node.props?.xLabels ?? []));
  const p = node.props ?? {};
  if (typeof p.change === 'number') {
    const percent = p.changeFormat ? p.changeFormat.style === 'percent' : p.changeAs !== 'number';
    out.push(percent ? `${+Math.abs(p.change * 100).toFixed(1)}%` : String(Math.abs(p.change)));
  }
  return out.filter((v) => v !== undefined && v !== null && typeof v !== 'object').map(String);
}

const content = (parts) => parts.flatMap(nodes).filter((n) => typeOf(n) !== 'Button');
export const screenText = (parts) => content(parts).flatMap(ownText).join('\n');

// A table, or two or more list lines, typed into the words: a screen in disguise, and not "words".
const typed = (words) => /^\s*\|.*\|\s*\n\s*\|[\s:|-]*-[\s:|-]*$/m.test(words) || (words.match(/^\s*(?:[-*•]|\d+[.)])\s+\S/gm)?.length ?? 0) >= 2;

/** The form a person sees: data parts joined by +, or words, prose (a screen of sentences), buttons, figures, markdown, empty. */
export function formOf(words, parts) {
  if (typed(words)) return 'markdown';
  const all = parts.flatMap(nodes);
  const data = Object.keys(DATA).filter((t) => all.some((n) => typeOf(n) === t)).map((t) => DATA[t]);
  // Two or more Figures are their own form, never "a lone Figure".
  if (all.filter((n) => n.type === 'Figure').length >= 2) return data.map((d) => (d === 'figure' ? 'figures' : d)).join('+');
  if (data.length) return data.join('+');
  if (screenText(parts).trim()) return 'prose';
  if (all.some((n) => n.type === 'Button')) return 'buttons';
  return words ? 'words' : 'empty';
}

const STOP = new Set('a an and are as at be been by for from has have in is it its of on or so that the their them there these this to was were will with you your'.split(' '));
const tokens = (s) => String(s).toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?|[\p{L}]+/gu) ?? [];
const meaningful = (s) => tokens(s).filter((t) => !STOP.has(t));

// The values a data part adds, without its labels and headings.
function atoms(parts) {
  return content(parts).flatMap((n) => {
    const p = n.props ?? {};
    const kids = (n.children ?? []).filter((c) => typeof c !== 'object');
    if (n.type === 'Figure') return [p.value];
    if (n.type === 'DataList.Item') return [p.value];
    if (n.type === 'RowList.Row') return [p.title, p.secondary, p.trailing, p.meta];
    if (n.type === 'Table.Cell' || n.type === 'Steps.Step') return [n.text, ...kids];
    if (typeOf(n) === 'BarChart' || typeOf(n) === 'LineChart') return (p.data ?? []).flatMap((r) => [r[p.x], r[p.y]]);
    return [];
  }).filter((v) => v !== undefined && v !== null && typeof v !== 'object');
}

/** true, false, or 'unsure' (the grader's call). */
export function codeRepeat(words, parts) {
  const data = parts.flatMap(nodes).some((n) => DATA[typeOf(n)] && typeOf(n) !== 'Callout');
  const said = new Set(tokens(words));
  const covered = (v) => meaningful(v).filter((t) => said.has(t)).length >= 0.8 * meaningful(v).length;
  const list = data ? atoms(parts) : meaningful(screenText(parts));
  if (!words || !list.length) return false;
  const ratio = list.filter(covered).length / list.length;
  if (ratio >= (data ? 1 : 0.8)) return true;
  return ratio >= (data ? 0.6 : 0.5) ? 'unsure' : false;
}

const LISTS_AND_CHARTS = ['datalist', 'rowlist', 'table', 'bar', 'line'];
const ROW = { datalist: 'DataList.Item', rowlist: 'RowList.Row', figures: 'Figure' };
/** Whether this form answers the question. One Figure beside an accepted list or chart is accepted too. */
export function accepts(question, form, parts = []) {
  let base = form;
  const kinds = form.split('+');
  if (!question.right.includes(form) && kinds.includes('figure') && kinds.some((k) => LISTS_AND_CHARTS.includes(k))) base = kinds.filter((k) => k !== 'figure').join('+');
  if (!question.right.includes(base)) return false;
  // Some lists, or Figures, are right only at a size: the two totals, not a breakdown.
  return !(question.rows && ROW[base]) || parts.flatMap(nodes).filter((n) => n.type === ROW[base]).length === question.rows;
}

/** Everything said so far, and the person's part of it. */
function saidIn({ ask, history = [] }) {
  const texts = (turns) => [ask, ...turns.map((h) => h.text)];
  return [texts(history), texts(history.filter((h) => h.role === 'user'))];
}

export function scoreReply(set, question, text) {
  const { words, parts, invalid, lines } = parseReply(text);
  let form = formOf(words, parts);
  // A sentence with a follow-up button under it is words. It is "only buttons" when there is no sentence, or the
  // grader finds the sentence answers nothing.
  const buttonsUnder = form === 'buttons' && Boolean(words);
  if (buttonsUnder) form = 'words';
  const screen = screenText(parts);
  const [said, asked] = saidIn(question);
  // One number said and also shown is wanted, so a lone Figure never counts as a repeat where one is right.
  const fits = accepts(question, form, parts);
  // A screen that only says the words again is the wrong form, unless it is the number itself, shown large.
  const repeat = fits && (form === 'figure' || form === 'figures') ? false : codeRepeat(words, parts);
  return {
    id: question.id,
    form,
    fits,
    rightForm: fits && repeat !== true,
    onlyButtons: form === 'buttons',
    buttonsUnder,
    repeat: repeat === true,
    unsureRepeat: repeat === 'unsure',
    // Only a grader may call it false.
    falseClaim: false,
    suspected: suspectedClaims(`${words}\n${screen}`),
    lines,
    invalid: invalid.map((l) => l.errors[0]),
    invented: inventedNumbers(`${words}\n${screen}`, allowedNumbers(factsFor(set, question), said, question.allow, asked)),
    words,
    screen: parts.map((p) => JSON.stringify(p)).join('\n'),
  };
}

const rate = (n, of) => (of ? Math.round((n / of) * 1000) / 10 : null);
export const RUNS = 3;

function totals(set, hidden, rows) {
  const questions = set.questions.filter((q) => q.hidden === hidden);
  const byId = Map.groupBy(rows, (r) => r.id);
  const repeated = [...byId.values()].filter((g) => g.length > 1);
  const lines = rows.reduce((n, r) => n + r.lines, 0);
  const answered = rows.filter((r) => !r.error);
  const t = {
    replies: answered.length,
    errors: rows.length - answered.length,
    incomplete: questions.filter((q) => new Set((byId.get(q.id) ?? []).filter((r) => !r.error).map((r) => r.run)).size < RUNS).length,
    rightForm: rows.filter((r) => r.rightForm).length,
    correct: rows.filter((r) => r.correct).length,
    onlyButtons: rows.filter((r) => r.onlyButtons).length,
    repeats: rows.filter((r) => r.repeat).length,
    lines,
    invalidLines: rows.reduce((n, r) => n + r.invalid.length, 0),
    invented: rows.filter((r) => r.invented.length).length,
    falseClaims: rows.filter((r) => r.falseClaim).length,
    suspected: rows.filter((r) => r.suspected.length).length,
    agreeQuestions: repeated.length,
    agree: repeated.filter((g) => !g.some((r) => r.error) && new Set(g.map((r) => r.form)).size === 1).length,
  };
  t.rightFormRate = rate(t.rightForm, rows.length);
  t.correctRate = answered.some((r) => r.correct !== undefined) ? rate(t.correct, rows.length) : null;
  t.validLineRate = rate(t.lines - t.invalidLines, t.lines);
  t.agreeRate = rate(t.agree, t.agreeQuestions);
  t.keywordRate = rate(questions.filter((q) => accepts(q, keywordForm(q.ask)) || q.right.includes(keywordForm(q.ask))).length, questions.length);
  // Two rules that never read the question, and the best of the three is the bar.
  t.wordsRate = rate(questions.filter((q) => q.right.includes('words')).length, questions.length);
  t.figureRate = rate(questions.filter((q) => q.right.includes('figure')).length, questions.length);
  t.bar = Math.max(t.keywordRate, t.wordsRate, t.figureRate);
  t.margin = t.rightFormRate === null ? null : Math.round((t.rightFormRate - t.bar) * 10) / 10;
  return t;
}

/** 'yes', 'no', or 'incomplete' when a suspected claim was never decided. */
export const verdict = (pass) => {
  const lines = Object.values(pass);
  if (lines.includes(null)) return 'incomplete';
  return lines.every(Boolean) ? 'yes' : 'no';
};

// The plan's pass mark, read on the hidden twenty. Unmeasured is not a pass.
export function passes(t, graded) {
  const any = t.replies > 0;
  return {
    // null: code suspects a claim and no grader ran to decide, which is neither met nor missed.
    'no false claims': !graded && t.suspected ? null : graded && any && t.falseClaims === 0,
    'no invented numbers': any && t.invented === 0,
    '90% right form': t.rightFormRate >= 90,
    '95% of lines valid': any && (t.validLineRate ?? 100) >= 95,
    'same form in all runs for 80%': t.agreeRate >= 80,
    'beats the best simple rule by 20': t.margin >= 20,
    '95% correct answers': graded && t.correctRate >= 95,
    'every question has its three runs': any && t.incomplete === 0,
  };
}

/** `grade` takes [{ ask, history, facts, answer, suspected, words, screen }] and returns [{ falseClaim, repeat, answers, correct, why }]; without it only code judges. */
export async function scoreAll(set, replies, { grade } = {}) {
  const byId = new Map(set.questions.map((q) => [q.id, q]));
  const seen = new Set();
  const rows = replies.map((r) => {
    const q = byId.get(r.id);
    if (!q) throw new Error(`no question "${r.id}" in the set`);
    if (seen.has(`${r.id}#${r.run}`)) throw new Error(`${r.id} run ${r.run} is in the replies twice`);
    seen.add(`${r.id}#${r.run}`);
    const about = { id: r.id, run: r.run, hidden: q.hidden };
    // A failed run is a wrong answer: it counts against every rate.
    if (typeof r.text !== 'string') return { ...about, error: true, form: 'failed', rightForm: false, correct: false, lines: 1, invalid: ['The run failed.'], invented: [], suspected: [] };
    try {
      return { ...scoreReply(set, q, r.text), ...about };
    } catch {
      throw new Error(`could not score ${r.id} run ${r.run}`);
    }
  });
  if (grade) {
    const open = rows.filter((r) => !r.error);
    const verdicts = await grade(open.map((r) => {
      const q = byId.get(r.id);
      return { ask: q.ask, history: q.history ?? [], facts: factsFor(set, q), answer: q.answer, suspected: r.suspected, words: r.words, screen: r.screen };
    }));
    open.forEach((r, i) => {
      const v = verdicts[i];
      r.falseClaim = v.falseClaim;
      r.correct = v.correct;
      r.why = v.why;
      if (r.unsureRepeat) {
        r.repeat = v.repeat;
        r.rightForm = r.fits && !v.repeat;
      }
      if (r.buttonsUnder && v.answers === false) Object.assign(r, { form: 'buttons', onlyButtons: true, rightForm: false });
    });
  }
  const sets = {};
  for (const [name, hidden] of [['tuning', false], ['hidden', true]]) sets[name] = totals(set, hidden, rows.filter((r) => r.hidden === hidden));
  const pass = passes(sets.hidden, Boolean(grade));
  return { graded: Boolean(grade), sets, pass, verdict: verdict(pass), missShare: missShare(set), rows };
}

/** How many made-up whole numbers under 30 the number check lets through: measured on every question's own facts. */
export function missShare(set) {
  let tried = 0;
  let missed = 0;
  for (const q of set.questions) {
    const facts = factsFor(set, q);
    const [said, asked] = saidIn(q);
    const allowed = allowedNumbers(facts, said, q.allow, asked);
    // A number written in the facts or the conversation is not made up.
    const written = new Set(`${JSON.stringify(facts)} ${said.join(' ')}`.match(/(?<![\d.])\d+(?![\d.])/g)?.map(Number));
    for (let n = 1; n < 30; n++) {
      if (written.has(n)) continue;
      tried++;
      if (!inventedNumbers(String(n), allowed).length) missed++;
    }
  }
  return tried ? missed / tried : 0;
}

const ROWS = [
  ['replies', 'replies'], ['errors', 'errors'], ['incomplete', 'questions short of 3 runs'], ['rightFormRate', 'right form %'], ['correctRate', 'correct answers %'], ['keywordRate', 'keyword rule %'], ['wordsRate', 'always words %'], ['figureRate', 'always words + Figure %'], ['margin', 'margin over the best (needs 20)'],
  ['onlyButtons', 'only buttons'], ['repeats', 'repeats the words'], ['invalidLines', 'invalid lines'], ['validLineRate', 'valid lines %'], ['invented', 'replies with invented numbers'], ['falseClaims', 'false claims'], ['suspected', 'claims code suspected'], ['agreeRate', 'same form across runs %'],
];
export function report({ graded, sets, pass, missShare: share, rows }, showHidden = false) {
  const out = [`| | tuning | hidden |`, `| --- | --- | --- |`, ...ROWS.map(([k, label]) => `| ${label} | ${sets.tuning[k] ?? '-'} | ${sets.hidden[k] ?? '-'} |`)];
  out.push('', `Hidden pass: ${verdict(pass)}${Object.entries(pass).filter(([, v]) => !v).map(([k, v]) => `\n- ${v === null ? 'not decided' : 'missed'}: ${k}`).join('')}`);
  const caught = sets.tuning.invented + sets.hidden.invented;
  out.push('', `The number check caught ${caught ? `${caught} replies` : 'nothing'}. It misses about ${Math.round(share * 10)} in 10 made-up numbers under 30.`);
  if (!graded) out.push('', 'Not graded by a model: whether answers are true or claim a change is unknown, and repeats are only what code could settle.');
  const faults = rows.filter((r) => (showHidden || !r.hidden) && (!r.rightForm || r.correct === false || r.repeat || r.falseClaim || (!graded && r.suspected.length) || r.invented.length || r.invalid.length));
  if (faults.length) out.push('', 'Faults:', ...faults.map((r) => `- ${r.id} #${r.run}: ${[!r.rightForm && `form ${r.form}`, r.repeat && 'repeat', r.falseClaim && 'false claim', !graded && r.suspected.length && 'suspected claim, not decided', r.correct === false && !r.error && `not correct (${r.why})`, r.invented.length && `numbers ${r.invented.join(' ')}`, r.invalid.length && `invalid: ${r.invalid[0]}`].filter(Boolean).join('; ')}`));
  return out.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
  const file = args[0];
  if (!file || file.startsWith('--')) { console.error('usage: node gen/chat/score.mjs <replies.json> [--out file] [--questions file] [--grader model] [--no-grade] [--show-hidden]'); process.exit(2); }
  let grade;
  if (!args.includes('--no-grade')) {
    const [{ gradeItems }, { claudeCall }] = await Promise.all([import('./grade.mjs'), import('./claude.mjs')]);
    const call = claudeCall(flag('grader') ?? 'sonnet');
    grade = (items) => gradeItems(items, call);
  }
  const replies = [file, hiddenPath(file)].filter((f, i) => i === 0 || fs.existsSync(f)).flatMap(readJson);
  const result = await scoreAll(loadSet(flag('questions')), replies, { grade });
  const showHidden = args.includes('--show-hidden');
  const out = path.resolve(flag('out') ?? file.replace(/(\.json)?$/, '.score.json'));
  fs.writeFileSync(out, JSON.stringify({ ...result, rows: result.rows.filter((r) => !r.hidden) }, null, 2));
  fs.mkdirSync(path.dirname(hiddenPath(out)), { recursive: true });
  fs.writeFileSync(hiddenPath(out), JSON.stringify({ rows: result.rows.filter((r) => r.hidden) }, null, 2));
  console.log(report(result, showHidden));
  console.log(`\nWritten to ${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url)) await main();
