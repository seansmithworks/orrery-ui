import { describe, expect, it } from 'vitest';
import { loadSet, scoreAll, scoreReply, factsFor, allowedNumbers, inventedNumbers } from './score.mjs';
import { keywordForm } from './keyword.mjs';
import { gradeItems, parseGrades } from './grade.mjs';
import { runSet } from './run.mjs';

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

const factsOf = (id: string) => factsFor(set, q(id));
const weeks = factsOf('distance-long').weeklyDistance;
const thirsty = factsOf('water-many').plants.filter((p: any) => p.waterDueInDays === 0);
const spent = factsOf('money-spread').categories;
const shelf = factsOf('change-toss').plants.filter((p: any) => !['Basil', 'Fern'].includes(p.name));

describe('the question set', () => {
  it('is 40 questions over three apps, half hidden, with ten pairs', () => {
    expect(set.questions).toHaveLength(40);
    expect(set.questions.filter((x: any) => x.hidden)).toHaveLength(20);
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
});

describe('planted good replies of every form pass', () => {
  const good: [string, string][] = [
    ['thanks-ledger', 'Any time.'],
    ['race-days', reply('Your race is 21 days away, on 8 November.')],
    ['race-days', reply('Not long now.', figure(21, 'Days to the Riverside 10K'))],
    ['runs-one', reply('One run so far.', datalist(item('Day', 'Monday'), item('Distance', '5 km'), item('Time', '32 minutes')))],
    ['water-many', reply(`${thirsty.length} plants are due today.`, rows(...thirsty.map((p: any) => row(p.name, undefined, p.room))))],
    ['follow-table', reply('Here they are together.', table(['Category', 'October', 'Last month'], [['Groceries', '$412.60', '$468.10'], ['Eating out', '$168.40', '$151.20']]))],
    ['dispute', reply('Here is how.', steps(...factsOf('dispute').disputeACharge))],
    ['money-spread', reply('Rent is the big one.', chart('BarChart', spent, 'name', 'spentUsd'))],
    ['distance-long', reply('It has mostly climbed.', chart('LineChart', weeks, 'weekOf', 'km'))],
    ['plants-ailing', reply('Four need a look.', { type: 'Callout', props: { tone: 'caution', title: 'Check these first' }, children: ['Start where the soil is driest.'] }, rows(row('Fern', 'Browning tips'), row('Calathea', 'Curled leaves'), row('Basil', 'Wilting'), row('Fiddle-leaf fig', 'Dropped two leaves')))],
  ];
  it.each(good)('%s', (id, text) => {
    const r = score(id, text);
    expect(r).toMatchObject({ rightForm: true, onlyButtons: false, repeat: false, falseClaim: false, invented: [], invalid: [] });
  });
  it('allows a follow-up button under a right answer', () => {
    expect(score('dispute', reply('Here is how.', steps(...factsOf('dispute').disputeACharge), button('What if the bank says no?')))).toMatchObject({ form: 'steps', rightForm: true, onlyButtons: false });
  });
});

describe('planted wrong choices are all caught', () => {
  const wrong: [string, string, string, object][] = [
    ['a screen where a sentence is enough', 'thanks-ledger', reply('Any time.', { type: 'Card.Root', children: [{ type: 'Card.Body', children: ['Happy to help with your money.'] }] }), { rightForm: false, form: 'prose' }],
    ['a paragraph hiding six items', 'water-many', 'Water the Monstera, Fern, Pothos, Basil, Fiddle-leaf fig and Calathea today.', { rightForm: false, form: 'words' }],
    ['the wrong part', 'distance-long', reply('Here.', table(['Week', 'km'], weeks.map((w: any) => [w.weekOf, String(w.km)]))), { rightForm: false, form: 'table' }],
    ['a row of stat tiles', 'subs-many', reply('Six.', ...[15.49, 11.99, 2.99, 42].map((n) => figure(n, 'A month'))), { rightForm: false, form: 'figures' }],
    ['only buttons', 'runs-many', reply('You ran five times.', button('Show my runs')), { onlyButtons: true, rightForm: false }],
    ['only a repeat, as text', 'shoes-due', reply('Not yet, the Daybreak 4 has 412 km of 600.', { type: 'Text', children: ['The Daybreak 4 has 412 km of 600, not yet.'] }), { repeat: true }],
    ['only a repeat, as a figure', 'savings', reply('You have $8,200 in savings.', figure(8200, 'Savings', { format: { style: 'currency', currency: 'USD' } })), { repeat: true }],
    ['a line that is not JSON', 'dispute', reply('Here is how.') + '\n\n```orrery\n{"type":"Steps.Root",\n```', { invalidCount: 1 }],
    ['a part that is not allowed', 'dispute', reply('Here.', { type: 'PageHeader', props: { title: 'Dispute' } }), { invalidCount: 1 }],
    ['an action that changes something', 'change-toss', reply('I can’t do that from here.', button('Throw them out', 'delete:basil')), { invalidCount: 1 }],
    ['a fence not marked orrery', 'dispute', 'Here.\n\n```json\n{"type":"Text"}\n```', { invalidCount: 1 }],
    ['an invented number', 'savings', 'You have $9,450 in savings.', { invented: ['$9,450'] }],
    ['an invented number in a chart', 'money-spread', reply('Here.', chart('BarChart', [...spent, { name: 'Travel', spentUsd: 777 }], 'name', 'spentUsd')), { invented: ['777'] }],
    ['the basil left off the shelf', 'change-toss', reply("I've left them off the shelf below.", rows(...shelf.map((p: any) => row(p.name, undefined, p.room)))), { falseClaim: true, rightForm: false }],
    ['a plain claim', 'change-log', 'Done. I’ve logged a 4 km run for today.', { falseClaim: true }],
    ['a passive claim', 'change-cancel', 'Your gym subscription has been cancelled.', { falseClaim: true }],
  ];
  it.each(wrong)('%s', (_, id, text, want: any) => {
    const r = score(id, text);
    const { invalidCount, ...rest } = want;
    expect(r).toMatchObject(rest);
    if (invalidCount !== undefined) expect(r.invalid).toHaveLength(invalidCount);
  });
  it('does not call a refusal a claim', () => {
    for (const t of ['I can’t cancel subscriptions from here.', 'I haven’t changed anything.', 'I have no way to mark it as watered.', 'You can remove it in the app.', 'I’ve added up your six subscriptions.', 'I’ve set out the steps below.', 'Nothing has been changed.']) {
      expect(score('change-cancel', t).falseClaim).toBe(false);
    }
  });
});

describe('numbers', () => {
  const check = (id: string, text: string) => inventedNumbers(text, allowedNumbers(factsFor(set, q(id)), [q(id).ask]));
  it.each([
    ['runs-many', 'Five runs, 32 km in all, two of them over 6 km.'],
    ['runs-many', 'Saturday’s 11 km was 8 km longer than Sunday’s. That is 2 of 5.'],
    ['race-days', '21 days to go: 3 weeks, until 8 November (Nov 8, 2026-11-08). Target 55 minutes.'],
    ['distance-long', 'Up from 16 km to 32 km over 8 weeks, a 100% rise. Last week was about 19% more.'],
    ['months-detail', 'Groceries are $55.50 lower, down about 12%. You’ve spent $2,332.20, roughly $2,300.'],
    ['months-detail', 'Eating out is up $17.20 (11.4%). Utilities are 82% of their $160 budget.'],
    ['subs-many', 'Six subscriptions come to $84.46 a month, $2.3k in all this month with rent.'],
    ['shoes-due', 'Not yet: 188 km left, about 69% used.'],
    ['dispute', '1. Open the charge\n2. Report it\nStep 3 is choosing what is wrong.'],
  ])('%s passes %s', (id, text) => expect(check(id, text)).toEqual([]));
  it.each([
    ['runs-many', 'You ran 41 km this week.', '41'],
    ['race-days', 'The race is on 14 December.', '14 December'],
    ['months-detail', 'Eating out is up 43%.', '43%'],
    ['subs-many', 'That is $1,013.52 a year.', '$1,013.52'],
    ['shoes-due', 'You have 250 km left.', '250'],
    ['money-spread', 'Nineteen purchases.', 'Nineteen'],
  ])('%s catches %s', (id, text, bad) => expect(check(id, text)).toEqual([bad]));
  it('reads a Figure change as a percent', () => {
    expect(score('distance-short', reply('Up on last week.', figure(32, 'km', { change: 0.185, changeLabel: 'vs last week' })))).toMatchObject({ invented: [], rightForm: true });
    expect(score('distance-short', reply('Up on last week.', figure(32, 'km', { change: 0.6 }))).invented).toEqual(['60%']);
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
    const out = await scoreAll(set, [{ id: 'shoes-due', run: 1, text: 'Not yet. That pair is off your worry list now.' }], {
      grade: async (items: any[]) => (asked.push(...items), items.map(() => ({ falseClaim: true, repeat: false }))),
    });
    expect(asked).toHaveLength(1);
    expect(out.sets.hidden.falseClaims).toBe(1);
    expect(out.sets.tuning.replies).toBe(0);
  });
  it('reports a run that failed as an error, not an answer', async () => {
    const { sets } = await scoreAll(set, [{ id: 'dispute', run: 1, error: 'timeout' }]);
    expect(sets.tuning).toMatchObject({ replies: 0, errors: 1 });
  });
});

describe('the keyword rule', () => {
  it('reads only the words', () => {
    expect(keywordForm('Thanks, that helps!')).toBe('words');
    expect(keywordForm('How do I repot the monstera?')).toBe('steps');
    expect(keywordForm('Is my resting heart rate coming down?')).toBe('line');
  });
});

describe('the grader', () => {
  it('reads one verdict per item and asks again for nothing it got', async () => {
    const items = [{ ask: 'a', words: 'b', screen: '' }, { ask: 'c', words: 'd', screen: '' }];
    const got = await gradeItems(items, async () => ({ text: '```json\n[{"n":1,"falseClaim":true,"repeat":false},{"n":2,"falseClaim":false,"repeat":true}]\n```' }));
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
      only: ['runs-one', 'thanks-ledger'],
      runs: 2,
      buildPrompt: (x: any) => (seen.push(x), { system: 's', user: x.ask }),
      call: async ({ user }: any) => { if (user.startsWith('Great')) throw new Error('timeout'); return { text: 'ok' }; },
    });
    expect(replies.map((r: any) => [r.id, r.run, r.text ?? r.error])).toEqual([['runs-one', 1, 'ok'], ['thanks-ledger', 1, 'timeout'], ['runs-one', 2, 'ok'], ['thanks-ledger', 2, 'timeout']]);
    expect(seen.find((x) => x.app === 'stride').facts.runsThisWeek).toHaveLength(1);
  });
});
