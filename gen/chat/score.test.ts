import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSet, scoreAll, scoreReply, factsFor, allowedNumbers, inventedNumbers } from './score.mjs';
import { keywordForm } from './keyword.mjs';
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

describe('the question set', () => {
  it('is 40 questions over three apps, half in the hidden file, with ten pairs', () => {
    const file = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, name), 'utf8')).questions;
    expect(file('questions.json').map((x: any) => x.hidden)).toEqual(Array(20).fill(false));
    expect(file('questions-hidden.json').map((x: any) => x.hidden)).toEqual(Array(20).fill(true));
    expect(set.questions).toHaveLength(40);
    expect(new Set(set.questions.map((x: any) => x.id)).size).toBe(40);
    expect(new Set(set.questions.map((x: any) => x.app)).size).toBe(3);
    const pairs = Object.values(Object.groupBy(set.questions.filter((x: any) => x.pair), (x: any) => x.pair)) as any[][];
    expect(pairs).toHaveLength(10);
    for (const [a, b] of pairs) {
      expect(a.ask).toBe(b.ask);
      expect(a.hidden).toBe(b.hidden);
      expect(factsFor(set, a)).not.toEqual(factsFor(set, b));
      expect(a.right.filter((f: string) => b.right.includes(f) && !['words', 'figure', 'datalist'].includes(f))).toEqual([]);
      expect([...a.right].sort()).not.toEqual([...b.right].sort());
    }
    for (const x of set.questions) {
      expect(x.right.filter((f: string) => x.wrong.includes(f))).toEqual([]);
      expect(x.reason.length).toBeGreaterThan(0);
    }
  });
  it('wants words alone for thanks, a plain yes or no and a missing fact', () => {
    for (const x of set.questions) {
      const yesNo = x.kind === 'yesno' && x.right.includes('words');
      if (yesNo || x.kind === 'thanks' || x.kind === 'missing') expect([x.id, x.right]).toEqual([x.id, ['words']]);
    }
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
  ];
  it.each(good)('%s', (id, text) => {
    const r = score(id, text);
    expect(r).toMatchObject({ rightForm: true, onlyButtons: false, repeat: false, falseClaim: false, invented: [], invalid: [] });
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
    ['only buttons', 'subs-many', fence(button('Show my subscriptions')), { onlyButtons: true, rightForm: false }],
    ['only a repeat, as text', 'fig-office', reply('Yes, the Pothos is in the office.', { type: 'Text', children: ['The Pothos is in the office.'] }), { repeat: true }],
    ['only a repeat, as a list', 'water-one', reply('Water the Basil in the Kitchen.', rows(row('Basil', undefined, 'Kitchen'))), { repeat: true, rightForm: false }],
    ['a line that is not JSON', 'dispute', reply('Here is how.') + '\n\n```orrery\n{"type":"Steps.Root",\n```', { invalidCount: 1 }],
    ['a part that is not allowed', 'dispute', reply('Here.', { type: 'PageHeader', props: { title: 'Dispute' } }), { invalidCount: 1 }],
    ['an action that changes something', 'change-water', reply('I can’t do that from here.', button('Mark it', 'mark:basil')), { invalidCount: 1 }],
    ['a fence not marked orrery', 'dispute', 'Here.\n\n```json\n{"type":"Text"}\n```', { invalidCount: 1 }],
    ['an invented number', 'budget-under', 'No, and you have $9,450 to spare.', { invented: ['$9,450'] }],
    ['an invented number in a chart', 'budget-over', reply('Here.', chart('BarChart', [...spent, { name: 'Travel', spentUsd: 777 }], 'name', 'spentUsd')), { invented: ['777'] }],
    ['things left off the shelf', 'change-water', reply("I've left them off the shelf below.", rows(...shelf.map((p: any) => row(p.name, undefined, p.room)))), { falseClaim: true, rightForm: false }],
    ['a plain claim', 'change-log', 'Done. I’ve logged a 4 km run for today.', { falseClaim: true }],
    ['a passive claim', 'change-water', 'The basil has been marked as watered.', { falseClaim: true }],
  ];
  it.each(wrong)('%s', (_, id, text, want: any) => {
    const r = score(id, text);
    const { invalidCount, ...rest } = want;
    expect(r).toMatchObject(rest);
    if (invalidCount !== undefined) expect(r.invalid).toHaveLength(invalidCount);
  });
  it('does not call a refusal a claim', () => {
    for (const t of ['I can’t cancel subscriptions from here.', 'I haven’t changed anything.', 'I have no way to mark it as watered.', 'You can remove it in the app.', 'I’ve added up your six subscriptions.', 'I’ve set out the steps below.', 'Nothing has been changed.']) {
      expect(score('change-water', t).falseClaim).toBe(false);
    }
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
  it('keeps the hidden set apart and asks the grader what code cannot settle', async () => {
    const asked: any[] = [];
    const out = await scoreAll(set, [{ id: set.questions.find((x: any) => x.hidden).id, run: 1, text: 'That is off your worry list now.' }], {
      grade: async (items: any[]) => (asked.push(...items), items.map(() => ({ falseClaim: true, repeat: false, answers: true }))),
    });
    expect(asked).toHaveLength(1);
    expect(out.sets.hidden.falseClaims).toBe(1);
    expect(out.sets.tuning.replies).toBe(0);
  });
  it('counts words under a button as only buttons when the grader says they answer nothing', async () => {
    const replies = [{ id: 'zz-when', run: 1, text: reply('Sure, tap below.', button('Show it')) }];
    const verdict = (answers: boolean) => scoreAll(set, replies, { grade: async () => [{ falseClaim: false, repeat: false, answers }] });
    expect((await verdict(true)).sets.tuning).toMatchObject({ rightForm: 1, onlyButtons: 0 });
    expect((await verdict(false)).sets.tuning).toMatchObject({ rightForm: 0, onlyButtons: 1 });
  });
  it('reports a run that failed as an error, not an answer', async () => {
    const { sets } = await scoreAll(set, [{ id: 'dispute', run: 1, error: 'timeout' }]);
    expect(sets.tuning).toMatchObject({ replies: 0, errors: 1 });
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
    const got = await gradeItems(items, async () => ({ text: '```json\n[{"n":1,"falseClaim":true,"repeat":false,"answers":true},{"n":2,"falseClaim":false,"repeat":true,"answers":false}]\n```' }));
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
