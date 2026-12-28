// Which numbers a reply may state: the facts' own, and a plain sum, difference, percent change, share or count of
// related ones. "Related" keeps this from allowing everything: with every pair allowed, almost any percent matches.
// A number the person gave may be added to a fact of its unit (4 km on top of 32).
// Averages, medians and a monthly amount times twelve only where a question's `allow` asks. Never rates (pace).

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
// "one" is left out: it is a pronoun far more often than a count.
const WORDS = 'two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const UNIT = /(km|minutes|bpm|usd|days)$/i;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const HEDGE = /(?:\b(?:about|around|roughly|nearly|almost|approximately|over|under|just over|just under)|[~≈])\s*$/i;
const NUMBER = /(?<![\d.,])[$£€]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s?(?:%|percent\b|[kKM]\b))?|[$£€]?\d+(?:\.\d+)?(?:\s?(?:%|percent\b|[kKM]\b))?/g;

// Amounts as people give them, with their unit.
const GIVEN = /(\$)?(\d+(?:,\d{3})*(?:\.\d+)?)\s*(kms?|kilomet(?:er|re)s?|min(?:ute)?s?|bpm|days?|dollars|usd)?\b/gi;
const GIVEN_UNIT = { k: 'km', m: 'minutes', b: 'bpm', d: 'days', u: 'usd' };
function given(text) {
  return [...text.matchAll(GIVEN)].flatMap(([, money, digits, word]) => {
    const unit = money || /^dollars/i.test(word ?? '') ? 'usd' : GIVEN_UNIT[word?.[0].toLowerCase()];
    return unit ? [{ unit, value: Number(digits.replace(/,/g, '')) }] : [];
  });
}
/** One amount is one number, however its thousands are set apart: $2 499.75, $2, 499.75, 2\u202f499.75. */
const joined = (text) => text
  .replace(/([$£€])[ \u00a0\u2009\u202f]+(?=\d)/g, '$1')
  .replace(/(?<![\d.,])(\d{1,3})[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, '$1,')
  .replace(/([$£€]\d{1,3}),? (?=\d{3}\.\d{2}(?!\d))/g, '$1,');

const day = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const monthDay = (days) => new Date(days * 86_400_000).toISOString().slice(5, 10);
const unitOf = (key) => UNIT.exec(key)?.[1].toLowerCase();

function read(token) {
  const raw = token.replace(/[$£€,\s]|percent/g, '');
  const percent = /%|percent/.test(token);
  const suffix = /[kKM]$/.exec(raw)?.[0];
  const mult = suffix ? (suffix === 'M' ? 1e6 : 1e3) : 1;
  const digits = raw.replace(/[%kKM]/g, '');
  return { value: Number(digits) * mult, percent, step: 10 ** -(digits.split('.')[1]?.length ?? 0) * mult };
}

/** `extraTexts` is what was said, whose numbers may be said again; `asked` the person's own part of it. */
export function allowedNumbers(facts, extraTexts = [], allow = [], asked = []) {
  const values = new Set();
  const percents = new Set();
  // Sums of hand-picked rows. There are hundreds, so only a figure written in full, or hedged, may rest on one.
  const sums = new Set();
  const dates = new Set();
  const years = new Set();
  const times = new Set();
  let longest = 0;
  const today = ISO.test(facts.today ?? '') ? day(facts.today) : null;

  const addText = (s) => {
    for (const m of s.matchAll(/\d{4}-\d{2}-\d{2}/g)) {
      dates.add(m[0].slice(5));
      years.add(Number(m[0].slice(0, 4)));
      if (today !== null) {
        // Days until a date, or since a recent one. An old series date is not a reason to allow "41".
        const gap = day(m[0]) - today;
        if (gap >= -31) values.add(Math.abs(gap));
        if (gap >= -31 && gap % 7 === 0) values.add(Math.abs(gap) / 7);
      }
    }
    for (const m of s.matchAll(/\d{1,2}:\d{2}/g)) times.add(m[0]);
    for (const m of s.replace(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/g, ' ').matchAll(NUMBER)) {
      const n = read(m[0]);
      (n.percent ? percents : values).add(n.value);
    }
  };

  const change = (a, b) => { if (b) percents.add((Math.abs(a - b) / Math.abs(b)) * 100); };
  const share = (a, b) => { if (b) percents.add((a / b) * 100); };
  const relate = (a, b) => { values.add(Math.abs(a - b)); values.add(a + b); change(a, b); change(b, a); };
  const amounts = []; // { unit, value }: each fact with a unit, and each column's total
  const columns = []; // { unit, key, total, named: Map(name -> value) }
  const addGaps = (gaps) => {
    for (const side of [gaps.filter((g) => g > 0), gaps.filter((g) => g < 0)]) if (side.length > 1) values.add(Math.abs(side.reduce((a, b) => a + b, 0)));
  };

  const walk = (node) => {
    if (typeof node === 'number') return void values.add(Math.abs(node));
    if (typeof node === 'string') return addText(node);
    if (Array.isArray(node)) {
      longest = Math.max(longest, node.length);
      node.forEach(walk);
      const rows = node.filter((r) => r && typeof r === 'object');
      for (const key of new Set(rows.flatMap((r) => Object.keys(r)))) {
        const unit = unitOf(key);
        const col = rows.map((r) => r[key]).filter((v) => typeof v === 'number');
        if (!unit || !col.length) continue;
        const total = col.reduce((a, b) => a + b, 0);
        values.add(total);
        amounts.push({ unit, value: total });
        // How far over, or under, all the rows are together: each difference of one kind, added up.
        for (const other of new Set(rows.flatMap((r) => Object.keys(r)))) {
          if (other !== key && unitOf(other) === unit) addGaps(rows.filter((r) => typeof r[key] === 'number' && typeof r[other] === 'number').map((r) => r[key] - r[other]));
        }
        // A percent change between two rows is a thing people say of a series (this week on last), not of a list.
        const series = rows.some((r) => Object.keys(r).some((k) => ISO.test(r[k]) && /date|week|month/i.test(k)));
        col.forEach((a, i) => {
          share(a, total);
          col.forEach((b, j) => {
            if (i === j) return;
            values.add(Math.abs(a - b));
            if (series && (Math.abs(i - j) === 1 || i === 0 || j === 0 || i === col.length - 1 || j === col.length - 1)) change(a, b);
          });
        });
        // A short list: any of its rows added up. A long one (a series): the first few or the last few.
        if (col.length <= 6) col.reduce((sums, v) => sums.concat(sums.map((s) => s + v)), [0]).forEach((s) => sums.add(s));
        else for (let n = 2; n < col.length; n++) for (const part of [col.slice(0, n), col.slice(-n)]) values.add(part.reduce((a, b) => a + b, 0));
        // Only for a question that asks for that kind of number.
        const mean = (part) => part.reduce((a, b) => a + b, 0) / part.length;
        if (allow.includes('average')) for (let n = 2; n <= col.length; n++) for (const part of [col.slice(0, n), col.slice(-n)]) values.add(mean(part));
        if (allow.includes('median')) {
          const sorted = [...col].sort((a, b) => a - b);
          values.add(mean([sorted[Math.floor((col.length - 1) / 2)], sorted[Math.ceil((col.length - 1) / 2)]]));
        }
        if (allow.includes('yearly') && /monthly/i.test(key)) for (const v of [...col, total]) values.add(v * 12);
        columns.push({ unit, key, total, named: new Map(rows.filter((r) => typeof r.name === 'string' && typeof r[key] === 'number').map((r) => [r.name, r[key]])) });
      }
      return;
    }
    if (!node || typeof node !== 'object') return;
    Object.values(node).forEach(walk);
    const own = Object.entries(node).filter(([k, v]) => typeof v === 'number' && unitOf(k));
    own.forEach(([k, value]) => amounts.push({ unit: unitOf(k), value }));
    own.forEach(([k, a], i) => own.slice(i + 1).forEach(([l, b]) => {
      if (unitOf(k) !== unitOf(l)) return;
      relate(a, b);
      share(a, b);
      share(b, a);
    }));
    // A date plus a number of days kept beside it, or counted from today.
    for (const [k, v] of Object.entries(node)) {
      if (typeof v !== 'number' || unitOf(k) !== 'days') continue;
      for (const from of [today, ...Object.values(node).filter((x) => ISO.test(x)).map(day)]) if (from !== null) dates.add(monthDay(from + v));
    }
  };
  walk(facts);
  extraTexts.forEach(addText);
  for (const more of asked.flatMap(given)) for (const { unit, value } of amounts) if (unit === more.unit) sums.add(value + more.value);

  // Totals against totals, and the same name in two columns (spent and budget, this month and last).
  columns.forEach((a, i) => columns.slice(i + 1).forEach((b) => {
    if (a.unit !== b.unit) return;
    relate(a.total, b.total);
    share(a.total, b.total);
    share(b.total, a.total);
    addGaps([...a.named].filter(([name]) => b.named.has(name)).map(([name, v]) => v - b.named.get(name)));
    for (const [name, v] of a.named) {
      if (!b.named.has(name)) continue;
      relate(v, b.named.get(name));
      share(v, b.named.get(name));
      share(b.named.get(name), v);
    }
  }));
  for (let n = 0; n <= longest; n++) values.add(n);
  return { values: [...values], sums: [...sums], percents: [...percents], dates, years, times };
}

/** The numbers in `text` the facts don't support, as written. */
export function inventedNumbers(text, allowed) {
  const bad = [];
  let rest = joined(String(text)).replace(/^\s*\d+[.)]\s+/gm, ' ').replace(/\bstep\s+\d+/gi, ' ');
  const take = (re, ok) => { rest = rest.replace(re, (...m) => { if (!ok(m)) bad.push(m[0].trim()); return ' '; }); };
  const date = (mm, dd) => allowed.dates.has(`${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`);
  const month = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

  take(/\b\d{4}-(\d{2})-(\d{2})\b/g, (m) => date(m[1], m[2]));
  take(new RegExp(`(?<![\\d.,])\\b(\\d{1,2})(?:st|nd|rd|th)?(?:[ \\t]+of)?[ \\t]+${MONTH}\\b(?:,?[ \\t]+\\d{4})?`, 'g'), (m) => date(month(m[2]), m[1]));
  take(new RegExp(`\\b${MONTH}\\.?[ \\t]+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.]\\d|,\\d{3})(?:,?\\s+\\d{4})?`, 'g'), (m) => date(month(m[1]), m[2]));
  take(/\b\d{1,2}:\d{2}\b/g, (m) => allowed.times.has(m[0]));
  take(/\b(\d+)(?:st|nd|rd|th)\b/g, (m) => Number(m[1]) <= 10 || [...allowed.dates].some((d) => Number(d.slice(3)) === Number(m[1])));

  for (const m of rest.matchAll(NUMBER)) {
    const n = read(m[0]);
    const slack = HEDGE.test(rest.slice(0, m.index)) ? Math.max(n.step / 2, n.value * 0.05) : n.step / 2;
    const pool = n.percent ? allowed.percents : allowed.values;
    // Money written to the whole unit ($882 for $882.20) is a rounding; a bare whole number must hit a sum exactly.
    const whole = /^[$£€]/.test(m[0]) && n.step === 1 ? 0.5 : 0.005;
    const summed = !n.percent && allowed.sums.some((v) => Math.abs(v - n.value) <= (HEDGE.test(rest.slice(0, m.index)) ? slack : whole) + 1e-9);
    if (!summed && !pool.some((v) => Math.abs(v - n.value) <= slack + 1e-9) && !(Number.isInteger(n.value) && allowed.years.has(n.value))) bad.push(m[0].trim());
  }
  for (const m of rest.matchAll(new RegExp(`\\b(${WORDS.join('|')})\\b`, 'gi'))) {
    const v = WORDS.indexOf(m[1].toLowerCase()) + 2;
    if (!allowed.values.some((x) => Math.abs(x - v) < 0.5)) bad.push(m[0]);
  }
  return bad;
}
