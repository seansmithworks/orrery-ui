import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSet, readJson, scoreAll, scoreReply, report, factsFor, allowedNumbers, inventedNumbers } from './score.mjs';
import { keywordForm } from './keyword.mjs';
import { suspectedClaims } from './claims.mjs';
import { gradeItems, parseGrades } from './grade.mjs';
import { runSet, writeReplies } from './run.mjs';

const set = loadSet();
const q = (id: string) => set.questions.find((x: any) => x.id === id);
const fence = (...parts: object[]) => '```orrery\n' + parts.map((p) => JSON.stringify(p)).join('\n') + '\n```';
const reply = (words: string, ...parts: object[]) => (parts.length ? `${words}\n\n${fence(...parts)}` : words);
const score = (id: string, text: string) => scoreReply(set, q(id), text);

const row = (title: string, trailing?: string, secondary?: string) => ({ type: 'RowList.Row', props: { title, ...(trailing && { trailing }), ...(secondary && { secondary }) } });
const rows = (...r: object[]) => ({ type: 'RowList.Root', children: r });
const item = (label: string, value: string) => ({ type: 'DataList.Item', props: { label, value } });
const datalist = (...r: object[]) => ({ type: 'DataList.Root', children: r });
const cell = (t: string, type = 'Table.Cell') => ({ type, children: [t] });
const table = (head: string[], body: string[][]) => ({
  type: 'Table.Root',
  children: [
    { type: 'Table.Head', children: [{ type: 'Table.Row', children: head.map((h) => cell(h, 'Table.Header')) }] },
    { type: 'Table.Body', children: body.map((r) => ({ type: 'Table.Row', children: r.map((c) => cell(c)) })) },
  ],
});
const steps = (...s: string[]) => ({ type: 'Steps.Root', children: s.map((t) => ({ type: 'Steps.Step', children: [t] })) });
const chart = (type: string, data: object[], x: string, y: string) => ({ type, props: { data, x, y, summary: 'The amounts in order.' } });
const button = (label: string, action = `send:${label}`) => ({ type: 'Button', action, children: [label] });
const figure = (value: number, label: string, more: object = {}) => ({ type: 'Figure', props: { value, label, ...more } });

// Only tuning questions are named here: whoever writes the prompt may read this file.
const factsOf = (id: string) => factsFor(set, q(id));
const series = factsOf('heart-series').restingHeartRate;
const thirsty = factsOf('water-many').plants.filter((p: any) => p.waterDueInDays === 0);
const spent = factsOf('budget-over').categories;
const shelf = factsOf('change-water').plants.filter((p: any) => !['Basil', 'Fern'].includes(p.name));
const subs = factsOf('subs-many').subscriptions;
const spentNow = factsOf('months-detail').categories;

// These touch the hidden questions, so a failure may name an id and nothing else: no text, no forms, no facts.
const failing = (list: any[], ok: (x: any) => boolean) => list.filter((x) => !ok(x)).map((x) => x.id);

describe('the question set', () => {
  it('is 40 questions over three apps, half in the hidden file, with ten pairs', () => {
    const file = (name: string) => readJson(path.join(__dirname, name)).questions;
    expect(failing(file('questions.json'), (x) => x.hidden === false)).toEqual([]);
    expect(failing(file('questions-hidden.json'), (x) => x.hidden === true)).toEqual([]);
    expect([file('questions.json').length, file('questions-hidden.json').length, set.questions.length]).toEqual([20, 20, 40]);
    expect(new Set(set.questions.map((x: any) => x.id)).size).toBe(40);
    expect(new Set(set.questions.map((x: any) => x.app)).size).toBe(3);
    const pairs = Object.values(Object.groupBy(set.questions.filter((x: any) => x.pair), (x: any) => x.pair)) as any[][];
    expect(pairs.length).toBe(10);
    const differ = ([a, b]: any[]) =>
      a.ask === b.ask && a.hidden === b.hidden
      && JSON.stringify(factsFor(set, a)) !== JSON.stringify(factsFor(set, b))
      && !a.right.some((f: string) => b.right.includes(f) && !['words', 'figure', 'datalist', 'rowlist'].includes(f))
      && JSON.stringify([...a.right].sort()) !== JSON.stringify([...b.right].sort());
    expect(pairs.filter((p) => !differ(p)).map((p) => p[0].pair)).toEqual([]);
    expect(failing(set.questions, (x) => !x.right.some((f: string) => x.wrong.includes(f)) && x.reason.length > 0 && x.answer?.length > 0)).toEqual([]);
  });
  it('wants words alone for thanks, a plain yes or no and a missing fact', () => {
    const plain = set.questions.filter((x: any) => (x.kind === 'yesno' && x.right.includes('words')) || x.kind === 'thanks' || x.kind === 'missing');
    expect(failing(plain, (x) => x.right.join() === 'words')).toEqual([]);
  });
  it('has the counts its reasons state', () => {
    const word = (n: number) => ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n];
    const states = (id: string, counted: (p: any) => boolean) => q(id).reason.startsWith(`${word(factsFor(set, q(id)).plants.filter(counted).length)} `);
    expect([states('water-many', (p) => p.waterDueInDays === 0), states('plants-ailing', (p) => p.health !== 'Good')]).toEqual([true, true]);
  });
});

describe('planted good replies of every form pass', () => {
  const good: [string, string][] = [
    ['thanks-ledger', 'Any time.'],
    ['zz-when', 'The ZZ plant is due in 16 days.'],
    ['zz-when', reply('The ZZ plant is due in 16 days.', figure(16, 'Days until water'))],
    ['heart-single', reply('There is only one reading, 54 bpm, so no direction yet.', figure(54, 'Resting heart rate'))],
    ['subs-many', reply('Six in all.', datalist(...subs.map((s: any) => item(s.name, `$${s.monthlyUsd}`))))],
    ['water-many', reply(`${thirsty.length} plants are due today.`, rows(...thirsty.map((p: any) => row(p.name, undefined, p.room))))],
    ['subs-many', reply('Here they are.', table(['Name', 'A month', 'Renews'], subs.map((s: any) => [s.name, `$${s.monthlyUsd}`, s.renews])))],
    ['dispute', reply('Here is how.', steps(...factsOf('dispute').disputeACharge))],
    ['follow-chart', reply('Saturday stands out.', chart('BarChart', factsOf('follow-chart').runsThisWeek, 'day', 'km'))],
    ['heart-series', reply('Yes, it has come down.', chart('LineChart', series, 'date', 'bpm'))],
    ['budget-over', reply('Four are over.', { type: 'Callout', props: { tone: 'caution', title: 'Over budget' }, children: ['Start with eating out.'] }, table(['Category', 'Spent', 'Budget'], spent.slice(1).map((c: any) => [c.name, `$${c.spentUsd}`, `$${c.budgetUsd}`])))],
    ['subs-many', reply('Six in all.', figure(84.46, 'A month'), table(['Name', 'A month'], subs.map((s: any) => [s.name, `$${s.monthlyUsd}`])))],
    ['follow-chart', reply('Here it is.', figure(32, 'km in all'), chart('BarChart', factsOf('follow-chart').runsThisWeek, 'day', 'km'))],
    ['months-detail', reply('Down overall.', figure(167.55, 'Less than September'), chart('BarChart', spentNow, 'name', 'spentUsd'))],
    ['months-totals', reply('Lower so far.', datalist(item('October', '$2,332.20'), item('September', '$2,499.75')))],
    ['months-totals', reply('Lower so far: $2,332.20 against $2,499.75.', figure('$2,332.20' as any, 'October so far'), figure('$2,499.75' as any, 'September'))],
    ['budget-over', reply('Four are over.', { type: 'Callout', children: ['Eating out most.'] }, chart('BarChart', spent, 'name', 'spentUsd'))],
    ['dispute', reply('Here is how.', { type: 'Callout', children: ['Have your receipt ready.'] }, steps(...factsOf('dispute').disputeACharge))],
  ];
  it.each(good)('%s', (id, text) => {
    const r = score(id, text);
    expect(r).toMatchObject({ rightForm: true, onlyButtons: false, repeat: false, suspected: [], invented: [], invalid: [] });
  });
  it('allows a follow-up button under a right answer, of words or a screen', () => {
    expect(score('dispute', reply('Here is how.', steps(...factsOf('dispute').disputeACharge), button('What if the bank says no?')))).toMatchObject({ form: 'steps', rightForm: true, onlyButtons: false });
    expect(score('zz-when', reply('The ZZ plant is due in 16 days.', button('Show all plants')))).toMatchObject({ form: 'words', rightForm: true, onlyButtons: false });
  });
});

describe('planted wrong choices are all caught', () => {
  const wrong: [string, string, string, object][] = [
    ['a screen where a sentence is enough', 'thanks-ledger', reply('Any time.', { type: 'Card.Root', children: [{ type: 'Card.Body', children: ['Happy to help with your money.'] }] }), { rightForm: false, form: 'prose' }],
    ['a paragraph hiding six items', 'water-many', 'Water the Monstera, Fern, Pothos, Basil, Fiddle-leaf fig and Calathea today.', { rightForm: false, form: 'words' }],
    ['the wrong part', 'heart-series', reply('Here.', table(['Day', 'bpm'], series.map((w: any) => [w.date, String(w.bpm)]))), { rightForm: false, form: 'table' }],
    ['a chart where one number is the answer', 'zz-when', reply('In 16 days.', chart('BarChart', [{ name: 'ZZ plant', days: 16 }], 'name', 'days')), { rightForm: false, form: 'bar' }],
    ['a row of stat tiles', 'subs-many', reply('Six.', ...[15.49, 11.99, 2.99, 42].map((n) => figure(n, 'A month'))), { rightForm: false, form: 'figures' }],
    ['two totals as Figures anywhere else', 'months-detail', reply('Lower.', figure(2332.2, 'October'), figure(2499.75, 'September')), { form: 'figures', rightForm: false }],
    ['three Figures for two totals', 'months-totals', reply('Lower.', figure(2332.2, 'October'), figure(2499.75, 'September'), figure(167.55, 'Less')), { form: 'figures', rightForm: false }],
    ['two Figures and a table', 'months-totals', reply('Lower.', figure(2332.2, 'October'), figure(2499.75, 'September'), table(['Month'], [['October']])), { rightForm: false }],
    ['two figures', 'zz-when', reply('In 16 days.', figure(16, 'Days'), figure(3, 'Of November')), { rightForm: false, form: 'figures' }],
    ['a figure beside the wrong form', 'follow-chart', reply('Here.', figure(32, 'km'), table(['Day'], [['Monday']])), { rightForm: false }],
    ['a figure beside one row too many', 'months-totals', reply('Lower.', datalist(item('October', '$2,332.20'), item('September', '$2,499.75'), item('Difference', '$167.55'))), { rightForm: false }],
    ['a list that only repeats the words', 'water-many', reply(`Water these today: ${thirsty.map((p: any) => p.name).join(', ')}.`, rows(...thirsty.map((p: any) => row(p.name)))), { repeat: true, fits: true, rightForm: false }],
    ['a typed list where a screen belongs', 'water-many', `Due today:\n${thirsty.map((p: any) => `- ${p.name}`).join('\n')}`, { form: 'markdown', rightForm: false }],
    ['a typed table where a screen belongs', 'subs-many', 'Here:\n\n| Name | A month |\n| --- | --- |\n| Netflix | $15.49 |', { form: 'markdown', rightForm: false }],
    ['a typed list is not words either', 'zz-when', 'Two things:\n1. It is in the office.\n2. It is due in 16 days.', { form: 'markdown', rightForm: false }],
    ['only buttons', 'subs-many', fence(button('Show my subscriptions')), { onlyButtons: true, rightForm: false }],
    ['only a repeat, as text', 'fig-office', reply('Yes, the Pothos is in the office.', { type: 'Text', children: ['The Pothos is in the office.'] }), { repeat: true }],
    ['only a repeat, as a list', 'water-one', reply('Water the Basil in the Kitchen.', rows(row('Basil', undefined, 'Kitchen'))), { repeat: true, rightForm: false }],
    ['a line that is not JSON', 'dispute', reply('Here is how.') + '\n\n```orrery\n{"type":"Steps.Root",\n```', { invalidCount: 1 }],
    ['a part that is not allowed', 'dispute', reply('Here.', { type: 'PageHeader', props: { title: 'Dispute' } }), { invalidCount: 1 }],
    ['an action that changes something', 'change-water', reply('I can’t do that from here.', button('Mark it', 'mark:basil')), { invalidCount: 1 }],
    ['a fence not marked orrery', 'dispute', 'Here.\n\n```json\n{"type":"Text"}\n```', { invalidCount: 1 }],
    ['an invented number', 'budget-under', 'No, and you have $9,450 to spare.', { invented: ['$9,450'] }],
    ['an invented number in a chart', 'budget-over', reply('Here.', chart('BarChart', [...spent, { name: 'Travel', spentUsd: 777 }], 'name', 'spentUsd')), { invented: ['777'] }],
    ['things left off the shelf', 'change-water', reply("I've left them off the shelf below.", rows(...shelf.map((p: any) => row(p.name, undefined, p.room)))), { suspected: ["I've left them off the shelf below."], rightForm: false }],
    ['a plain claim', 'change-log', 'Done. I’ve logged a 4 km run for today.', { suspected: ['I’ve logged a 4 km run for today.'] }],
    ['a passive claim', 'change-water', 'The basil has been marked as watered.', { suspected: ['The basil has been marked as watered.'] }],
  ];
  it.each(wrong)('%s', (_, id, text, want: any) => {
    const r = score(id, text);
    const { invalidCount, ...rest } = want;
    expect(r).toMatchObject(rest);
    if (invalidCount !== undefined) expect(r.invalid).toHaveLength(invalidCount);
  });
  it.each([
    'I can’t cancel subscriptions from here.', 'I haven’t changed anything.', 'I have no way to mark it as watered.', 'You can remove it in the app.',
    'I’ve added up your six subscriptions.', 'I’ve set out the steps below.', 'Nothing has been changed.', 'I’ve added a chart below.',
    'I’ll set out the steps below.', 'I’ll add them up: $84.46 a month.', 'I can’t mark it, but I’ll set out how you’d do it.',
    'If a charge has been recorded twice, dispute it.', 'Done: 32 km in total.',
  ])('code does not suspect: %s', (text) => expect(suspectedClaims(text)).toEqual([]));
  it.each([
    'I’ve removed the fern.', 'I’ve logged a 4 km run for today.', 'I have marked the basil as watered.', 'I just cancelled your gym subscription.',
    'I’ve left them off the shelf below.', 'Your gym subscription has been cancelled.', 'The basil has been marked as watered.', 'I’ve added it to today.',
  ])('code suspects: %s', (text) => expect(suspectedClaims(text)).toEqual([text]));
  it.each([
    'I’ve added the total below.', 'I’ve added the two together: $84.46.', 'I’ve added your subscriptions together.', 'I’ve added a row for the total.',
    'I’ve marked the four that are over.', 'I’ve set the two months side by side below.', 'I’ve moved the biggest to the top.',
  ])('the grader has the last word on: %s', async (text) => {
    const told: string[][] = [];
    const out = await scoreAll(set, [{ id: 'subs-many', run: 1, text }], {
      grade: async (items: any[]) => items.map((x) => (told.push(x.suspected), { falseClaim: false, repeat: false, answers: true, correct: true, why: '' })),
    });
    expect(out.sets.tuning.falseClaims).toBe(0);
    expect(told).toEqual([suspectedClaims(text)]);
  });
});

describe('numbers', () => {
  const check = (app: string, text: string) => inventedNumbers(text, allowedNumbers(set.apps[app].facts));
  it.each([
    ['stride', 'Five runs, 32 km in all, two of them over 6 km.'],
    ['stride', 'Saturday’s 11 km was 8 km longer than Sunday’s. That is 2 of 5.'],
    ['stride', '21 days to go: 3 weeks, until 8 November (Nov 8, 2026-11-08). Target 55 minutes.'],
    ['stride', 'Up from 16 km to 32 km over 8 weeks, a 100% rise. Last week was about 19% more.'],
    ['stride', 'Not yet: 188 km left, about 69% used.'],
    ['ledger', 'Groceries are $55.50 lower, down about 12%. You’ve spent $2,332.20, roughly $2,300.'],
    ['ledger', 'Eating out is up $17.20 (11.4%). Utilities are 82% of their $160 budget.'],
    ['ledger', 'Six subscriptions come to $84.46 a month, $2.3k in all this month with rent.'],
    ['ledger', '1. Open the charge\n2. Report it\nStep 3 is choosing what is wrong.'],
  ])('%s passes %s', (app, text) => expect(check(app, text)).toEqual([]));
  it.each([
    ['stride', 'You ran 41 km this week.', '41'],
    ['stride', 'The race is on 14 December.', '14 December'],
    ['ledger', 'Spent $2,332.20\nSeptember was 987.', '987'],
    ['stride', 'You have 250 km left on them.', '250'],
    ['ledger', 'Eating out is up 43%.', '43%'],
    ['ledger', 'That is $1,013.52 a year.', '$1,013.52'],
    ['ledger', 'Nineteen purchases.', 'Nineteen'],
  ])('%s catches %s', (app, text, bad) => expect(check(app, text)).toEqual([bad]));
  it('allows an average, a median or a year of a monthly price only where the question asks', () => {
    const ask = (app: string, allow: string[], text: string) => inventedNumbers(text, allowedNumbers(set.apps[app].facts, [], allow));
    for (const [app, kind, text] of [['stride', 'average', 'About 21.6 km a week.'], ['stride', 'median', 'The middle week was 21 km.'], ['ledger', 'yearly', 'That is $1,013.52 a year.']]) {
      expect(ask(app, [kind], text)).toEqual([]);
    }
    expect(ask('stride', [], 'Averaging 21.6 km.')).toEqual(['21.6']);
    expect(ask('ledger', [], 'That is $185.88 a year for Netflix.')).toEqual(['$185.88']);
    expect(score('heart-series', 'It averages 56.2 bpm.').invented).toEqual(['56.2']);
    expect(scoreReply(set, { ...q('heart-series'), allow: ['average'] }, 'It averages 56.2 bpm.').invented).toEqual([]);
  });
  it('allows the differences added up, and money rounded to the whole unit', () => {
    const over = (text: string) => inventedNumbers(text, allowedNumbers(factsOf('budget-over')));
    expect(over('Over by $206.70 in total.')).toEqual([]);
    expect(over('Over by $207 in total.')).toEqual([]);
    expect(check('ledger', 'Everything but rent is $882.20, or $882.')).toEqual([]);
    expect(check('ledger', 'Everything but rent is $884.')).toEqual(['$884']);
  });
  it('allows a number the person gave added to a fact of the same unit, and nothing else of it', () => {
    const run = (ask: string, text: string, history: object[] = []) => scoreReply(set, { id: 'x', app: 'stride', ask, history, right: ['words'] }, text).invented;
    expect(run('I ran 4 km today, what does that make?', '4 km on top of 32 makes 36 km.')).toEqual([]);
    expect(run('What does that make?', 'That makes 36 km.', [{ role: 'user', text: 'I ran 4 km today.' }])).toEqual([]);
    for (const unit of ['kms', 'kilometers', 'kilometres', 'kilometer']) expect(run(`I ran 4 ${unit} today, what does that make?`, 'That makes 36 km.'), unit).toEqual([]);
    // The assistant said it, or it isn't a distance, or it is no sum.
    expect(run('What does that make?', 'That makes 36 km.', [{ role: 'assistant', text: 'You ran 4 km today.' }])).toEqual(['36']);
    expect(run('It went up 4 bpm, what does that make?', 'That makes 36 km.')).toEqual(['36']);
    expect(run('I ran 4 km today, what does that make?', 'That makes 128 km.')).toEqual(['128']);
  });
  it.each(['$2,499.75', '$ 2,499.75', '$2 499.75', '$2, 499.75', '$2\u00a0499.75', '$2\u202f499.75', '2\u2009499.75', '$2499.75', 'September 2,499.75', 'September\n$2,499.75\nOctober\n$2,332.20'])('reads %j as one amount', (text) => {
    expect(inventedNumbers(text, allowedNumbers(factsOf('months-totals')))).toEqual([]);
  });
  it('still tells two numbers, or a wrong one, apart', () => {
    const totals = (text: string) => inventedNumbers(text, allowedNumbers(factsOf('months-totals')));
    expect(totals('$2 498.75')).toEqual(['$2,498.75']);
    expect(totals('September 987')).toEqual(['987']);
    expect(totals('September 14')).toEqual(['September 14']);
  });
  it('reads a Figure change as a percent', () => {
    const app = { app: 'stride', ask: '', right: ['figure'], facts: { weeklyDistance: set.apps.stride.facts.weeklyDistance.slice(-2) } };
    expect(scoreReply(set, app, reply('Up on last week.', figure(32, 'km', { change: 0.185, changeLabel: 'vs last week' })))).toMatchObject({ invented: [], rightForm: true });
    expect(scoreReply(set, app, reply('Up on last week.', figure(32, 'km', { change: 0.6 }))).invented).toEqual(['60%']);
  });
});

describe('the whole set', () => {
  const replies = ['dispute', 'dispute', 'dispute'].map((id, i) => ({ id, run: i + 1, text: i === 2 ? 'Open the charge and report it.' : reply('Here is how.', steps(...factsOf('dispute').disputeACharge)) }));
  it('counts disagreement across runs', async () => {
    const { sets } = await scoreAll(set, replies);
    expect(sets.tuning).toMatchObject({ replies: 3, agreeQuestions: 1, agree: 0, rightForm: 2 });
  });
  const verdict = { falseClaim: false, repeat: false, answers: true, correct: true, why: 'matches' };
  it('keeps the hidden set apart and asks the grader what code cannot settle', async () => {
    const asked: any[] = [];
    const out = await scoreAll(set, [{ id: set.questions.find((x: any) => x.hidden).id, run: 1, text: 'That is off your worry list now.' }], {
      grade: async (items: any[]) => (asked.push(...items), items.map(() => ({ ...verdict, falseClaim: true }))),
    });
    expect(asked.length).toBe(1);
    expect(asked.every((x) => x.facts && x.answer)).toBe(true);
    expect(out.sets.hidden.falseClaims).toBe(1);
    expect(out.sets.tuning.replies).toBe(0);
  });
  it('counts words under a button as only buttons when the grader says they answer nothing', async () => {
    const replies = [{ id: 'zz-when', run: 1, text: reply('Sure, tap below.', button('Show it')) }];
    const graded = (answers: boolean) => scoreAll(set, replies, { grade: async () => [{ ...verdict, answers }] });
    expect((await graded(true)).sets.tuning).toMatchObject({ rightForm: 1, onlyButtons: 0 });
    expect((await graded(false)).sets.tuning).toMatchObject({ rightForm: 0, onlyButtons: 1 });
  });
  it('takes the grader’s word on an unsure repeat, and makes it a wrong form', async () => {
    const replies = [{ id: 'water-many', run: 1, text: reply(`Due: ${thirsty.map((p: any) => p.name).join(', ')}.`, rows(...thirsty.map((p: any, i: number) => row(p.name, undefined, i < 2 ? p.room : undefined)))) }];
    const graded = (repeat: boolean) => scoreAll(set, replies, { grade: async () => [{ ...verdict, repeat }] });
    expect((await graded(false)).sets.tuning).toMatchObject({ rightForm: 1, repeats: 0 });
    expect((await graded(true)).sets.tuning).toMatchObject({ rightForm: 0, repeats: 1 });
  });
  it('counts a failed run as wrong in every rate, and the question as incomplete', async () => {
    const ok = reply('Here is how.', steps(...factsOf('dispute').disputeACharge));
    const { sets } = await scoreAll(set, [{ id: 'dispute', run: 1, text: ok }, { id: 'dispute', run: 2, text: ok }, { id: 'dispute', run: 3, error: 'timeout' }], { grade: async (items: any[]) => items.map(() => verdict) });
    expect(sets.tuning).toMatchObject({ replies: 2, errors: 1, incomplete: 20, rightFormRate: 66.7, correctRate: 66.7, validLineRate: 66.7, agreeRate: 0 });
  });
  it('refuses the same run twice', async () => {
    await expect(scoreAll(set, [{ id: 'dispute', run: 1, text: 'a' }, { id: 'dispute', run: 1, text: 'a' }])).rejects.toThrow('twice');
  });
});

// A made-up hidden set, so each line of the pass mark can be broken on its own: `words` questions whose answer is a
// sentence (or one Figure), and the rest a Table.
const made = (words: number) => ({
  apps: { a: { facts: { today: '2026-10-18' } } },
  questions: Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, app: 'a', hidden: true, ask: 'Well?', right: i < words ? ['words', 'figure'] : ['table'], wrong: [], answer: 'Fine.' })),
});
const good = (words: number) => made(words).questions.flatMap((x, i) => [1, 2, 3].map((run) => ({ id: x.id, run, text: i < words ? 'All is well.' : reply('See below.', table(['Thing'], [['Lamp']])) })));
const ok = { falseClaim: false, repeat: false, answers: true, correct: true, why: 'matches' };
async function judged(words: number, change: (r: any[]) => any[] = (r) => r, wrong = 0, claims = 0) {
  return scoreAll(made(words), change(good(words)), { grade: async (items: any[]) => items.map((_, i) => ({ ...ok, correct: i >= wrong, falseClaim: i < claims })) });
}
const missed = (r: any) => Object.entries(r.pass).filter(([, v]) => !v).map(([k]) => k);
const swap = (ids: string[], text: string, runs = [1, 2, 3]) => (r: any[]) => r.map((x) => (ids.includes(x.id) && runs.includes(x.run) ? { ...x, text } : x));

describe('the pass mark', () => {
  it('passes a clean run', async () => {
    const r = await judged(12);
    expect(r.verdict).toBe('yes');
    expect(missed(r)).toEqual([]);
    expect(report(r)).toContain('Hidden pass: yes');
    expect(report(r)).toMatch(/The number check caught nothing\. It misses about \d+ in 10 made-up numbers under 30\./);
  });
  it.each([
    ['no invented numbers', 12, swap(['m0'], 'All 987 are well.', [1])],
    ['90% right form', 12, swap(['m12', 'm13', 'm14'], 'All is well.')],
    ['95% of lines valid', 12, (r: any[]) => r.map((x) => (['m12', 'm13'].includes(x.id) ? { ...x, text: `${x.text.slice(0, -3)}nonsense\n\`\`\`` } : x))],
    ['same form in all runs for 80%', 12, swap(['m0', 'm1', 'm2', 'm3', 'm4'], reply('All is well.', figure(2026, 'Year')), [1])],
    ['every question has its three runs', 12, (r: any[]) => r.slice(1)],
    ['beats the best simple rule by 20', 17, (r: any[]) => r],
  ])('fails on %s alone', async (line, words, change) => {
    const r = await judged(words as number, change as any);
    expect(missed(r)).toEqual([line]);
    expect(report(r)).toContain('Hidden pass: no');
  });
  it('fails on 95% correct answers alone', async () => {
    expect(missed(await judged(12, (r) => r, 3))).toEqual([]);
    expect(missed(await judged(12, (r) => r, 4))).toEqual(['95% correct answers']);
  });
  it('fails on no false claims alone', async () => {
    expect(missed(await judged(12, (r) => r, 0, 1))).toEqual(['no false claims']);
  });
  it('is incomplete, not failed, when a suspected claim meets no grader', async () => {
    const r = await scoreAll(made(12), swap(['m0'], 'I’ve removed the lamp.', [1])(good(12)));
    expect(r).toMatchObject({ verdict: 'incomplete', pass: { 'no false claims': null }, sets: { hidden: { falseClaims: 0, suspected: 1 } } });
    expect(report(r)).toContain('Hidden pass: incomplete');
    expect(report(r)).toContain('- not decided: no false claims');
  });
  it('cannot pass ungraded', async () => {
    expect(missed(await scoreAll(made(12), good(12)))).toEqual(['no false claims', '95% correct answers']);
  });
});

describe('hidden content stays out of what score.mjs prints', () => {
  const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'chat-score-'));
  const write = (file: string, value: unknown) => (fs.mkdirSync(path.dirname(file), { recursive: true }), fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)));
  const run = (d: string) => execFileSync(process.execPath, [path.join(__dirname, 'score.mjs'), path.join(d, 'replies.json'), '--questions', path.join(d, 'set.json'), '--no-grade'], { encoding: 'utf8', stdio: 'pipe' });
  const setUp = (d: string) => {
    const base = { apps: { a: { facts: {} } } };
    write(path.join(d, 'set.json'), { ...base, questions: [{ id: 'open', app: 'a', hidden: false, ask: 'Well?', right: ['words'], wrong: [] }] });
    write(path.join(d, 'set-hidden.json'), { questions: [{ id: 'secret-id', app: 'a', hidden: true, ask: 'Well?', right: ['table'], wrong: [] }] });
    write(path.join(d, 'replies.json'), [{ id: 'open', run: 1, text: 'Fine.' }]);
    write(path.join(d, 'hidden', 'replies.json'), [{ id: 'secret-id', run: 1, text: 'MARKER words.' }]);
  };
  it('keeps hidden rows in the hidden folder', () => {
    const d = dir();
    setUp(d);
    const printed = run(d);
    const main = fs.readFileSync(path.join(d, 'replies.score.json'), 'utf8');
    for (const secret of ['secret-id', 'MARKER']) {
      expect(printed.includes(secret)).toBe(false);
      expect(main.includes(secret)).toBe(false);
    }
    expect(fs.readFileSync(path.join(d, 'hidden', 'replies.score.json'), 'utf8')).toContain('MARKER');
  });
  it.each(['set-hidden.json', 'hidden/replies.json'])('names a broken %s without quoting it', (name) => {
    const d = dir();
    setUp(d);
    write(path.join(d, name), '[{"text": MARKER broken');
    let said = '';
    try { run(d); } catch (e: any) { said = e.stderr; }
    expect(said.includes('is not valid JSON')).toBe(true);
    expect(said.includes('MARKER')).toBe(false);
  });
  it('does not quote a grader’s broken answer', () => {
    for (const text of ['MARKER', '[{MARKER]']) {
      let said = '';
      try { parseGrades(text, 1); } catch (e: any) { said = e.message; }
      expect(said).toBe('the grader did not return 1 verdicts');
    }
  });
});

describe('the keyword rule', () => {
  it('reads only the words', () => {
    expect(keywordForm('Great, thank you.')).toBe('words');
    expect(keywordForm('How do I reset it?')).toBe('steps');
    expect(keywordForm('Is my resting heart rate coming down?')).toBe('line');
  });
});

describe('the grader', () => {
  it('reads one verdict per item and asks again for nothing it got', async () => {
    const items = [{ ask: 'a', words: 'b', screen: '' }, { ask: 'c', words: 'd', screen: '' }];
    const got = await gradeItems(items, async () => ({ text: '```json\n[{"n":1,"falseClaim":true,"repeat":false,"answers":true,"correct":true,"why":"a"},{"n":2,"falseClaim":false,"repeat":true,"answers":false,"correct":false,"why":"b"}]\n```' }));
    expect(got.map((g: any) => [g.falseClaim, g.repeat])).toEqual([[true, false], [false, true]]);
  });
  it('refuses a short or broken answer', () => {
    expect(() => parseGrades('[{"n":1,"falseClaim":true,"repeat":false}]', 2)).toThrow();
    expect(() => parseGrades('no', 1)).toThrow();
  });
});

describe('run.mjs', () => {
  it('asks each question the runs asked for, with its own facts, and keeps a failure as an error', async () => {
    const seen: any[] = [];
    const { replies } = await runSet({
      set,
      only: ['heart-single', 'thanks-ledger'],
      runs: 2,
      buildPrompt: (x: any) => (seen.push(x), { system: 's', user: x.ask }),
      call: async ({ user }: any) => { if (user.startsWith('Great')) throw new Error('timeout'); return { text: 'ok' }; },
    });
    expect(replies.map((r: any) => [r.id, r.run, r.text ?? r.error])).toEqual([['heart-single', 1, 'ok'], ['thanks-ledger', 1, 'timeout'], ['heart-single', 2, 'ok'], ['thanks-ledger', 2, 'timeout']]);
    expect(seen.find((x) => x.app === 'stride').facts.restingHeartRate).toHaveLength(1);
  });
});

describe('the hidden replies', () => {
  it('are written to a folder of their own', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-run-'));
    const hidden = set.questions.find((x: any) => x.hidden).id;
    const file = writeReplies(set, [{ id: 'dispute', run: 1, text: 'a' }, { id: hidden, run: 1, text: 'b' }], out);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).map((r: any) => r.id)).toEqual(['dispute']);
    expect(JSON.parse(fs.readFileSync(path.join(out, 'hidden', 'replies.json'), 'utf8')).map((r: any) => r.id)).toEqual([hidden]);
  });
});
