// A brand is what its own files say it is. $description in brand.tokens.json names colors, corners and line weights, and signature.json names
// the reference its moves come from; these gates read those words against the values, so a bad merge or a half-done refresh shows.
// Only words with one plain reading are read, and silence is the answer to any doubt: a mood ("soft", "loud"), a font's name, a color with a use
// ("blue links", "green means paid", "red for status only") and all that follows "no", "not" or "avoid" up to the next full stop or semicolon is
// left alone. The way out is to make the two agree: put the value back, or rewrite the description. Run by tokens/check.mjs. Every function
// returns failure lines.
import { colorOklch, contrastRatio } from './checks.mjs';

// Hue ranges in OKLCH, wide on purpose: a word covers every shade a person would call by it. `PALE` words are met by a tint, or by a shade near black.
const HUES = {
  red: [5, 45], crimson: [0, 40], scarlet: [15, 50], brick: [15, 60], terracotta: [20, 70], rust: [20, 70], copper: [30, 80], orange: [35, 80],
  amber: [45, 100], coral: [10, 50], gold: [65, 110], yellow: [60, 120], lime: [105, 145], green: [120, 185], emerald: [135, 180], teal: [170, 225],
  turquoise: [170, 220], petrol: [180, 245], cyan: [180, 230], blue: [195, 285], indigo: [255, 305], violet: [270, 330],
  purple: [270, 335], plum: [310, 370], magenta: [320, 370], pink: [325, 380],
};
const PALE = { navy: [230, 290], brown: [20, 95], cream: [55, 115], ivory: [55, 120], mint: [135, 190], lilac: [275, 335], lavender: [270, 320], rose: [335, 390], blush: [335, 410], olive: [90, 135], peach: [30, 95], sage: [85, 170], sand: [55, 110] };
const STRONG_CHROMA = 0.04, PALE_CHROMA = 0.002;
// "pale blue", "dark navy": a tint or a shade of the word is enough, as it is for any ground.
const FAINT = /^(pale|light|soft|faint|dark|deep|midnight|ink|inky|ice|icy|pastel|powder|baby|sky|muted|dusty|tinted|near|off)$/i;
const DENIES = /^(not|no|never|without|instead|avoids?|neither|nor|none|isnt|than)$/i;
// What a brand's own colors are: not the status roles (green for good is every brand's) and not the chart ramp.
const OWN = ['page', 'layer-1', 'layer-2', 'text', 'text-muted', 'accent', 'selected', 'field', 'floating', 'line-strong'];
// These name a use only beside a color: "positive green", "data colors", "data in teal", and not "dense data tables" or "friendly and positive".
const COLORED = String.raw`(?:positive|negative|feedback|severity|data)(?=\s+(?:colou?rs?|in|series|palette|marks|${Object.keys({ ...HUES, ...PALE }).join('|')})\b)`;
// Words that make the clause a sentence about one thing ("overdue is red", "the logo is orange", "icons use 2px lines"), not a list of what the
// brand looks like, or that name what a color is for.
const USES = new RegExp(String.raw`\b(?:status(?:es)?|semantic|${COLORED}|caution|danger|destructive|alerts?|signals|deltas?|traffic|syntax|badges?|tags?|states?|errors?|warnings?|success|charts?|graphs?|diagrams?|illustrat\w*|photos?|pictures?|images?|links?|logos?|icons?|usual(?:ly)?|hint|touch|in (?:light|dark) mode|for|when|if|only|is|are|was|uses?|used|gets?|has|have|takes?|runs?|turns?|marks?|means?|hover(?:ed)?|focus(?:ed)?|selected|pressed|leans?|leaning)\b`, 'i');
// The nouns among them that a colon or a bracket hands on to its list: "semantic colors: green, amber, red".
const TOPIC = new RegExp(String.raw`\b(?:status(?:es)?|semantic|${COLORED}|(?:positive|negative|feedback|severity|data)\s*$|caution|danger|destructive|alerts?|signals|deltas?|traffic|syntax|badges?|tags?|states?|errors?|warnings?|success|charts?|graphs?|diagrams?|illustrat\w*|photos?|links?|logos?|icons?)(?:\b|$)`, 'i');
const GROUND = /^(ground|page|paper|sheet|background|canvas)$/;

const px = (v) => (v.unit === 'px' ? v.value : v.value * 16);

/** The part of the text `at` stands in, from one full stop, semicolon or colon to the next, and where in it. */
const clause = (text, at) => {
  const from = Math.max(...['.', ';', ':', '('].map((c) => text.lastIndexOf(c, at - 1))) + 1, rest = text.slice(from), end = rest.search(/[.;)](?!\d)/);
  // What a colon or a bracket opens belongs to the noun before it: "status colors: green, amber, red", "charts (teal to orange)". Not to the
  // opening words that only say whose description it is: "Brand atlas (charts and maps): violet accent".
  const start = /^\s*(?:Brand\b[^:]*|[A-Z]\w*\s*\([^)]*\))\s*:/.exec(text)?.[0].length ?? 0;
  const lead = /[:(]/.test(text[from - 1] ?? '') && from > start && !text.slice(from, at).includes(')') ? text.slice(start, from - 1).split(/[.;](?!\d)/).pop() : '';
  return { led: TOPIC.test(lead), used: TOPIC.test(lead) || USES.test(end < 0 ? rest : rest.slice(0, end)), before: text.slice(from, at) };
};
/** True when the words before `at` take the phrase back: "no gradients, shadows or rounded corners". */
const denied = (text, at) => (clause(text, at).before.match(/[A-Za-z]+/g) ?? []).some((w) => DENIES.test(w));

/** The phrase `at` stands in, comma to comma: riot's "black 3px rules, link blue" says one thing about its rules and another about its links. */
const phrase = (text, at) => `${clause(text, at).before.split(',').pop()} ${text.slice(at).split(/[,;.)](?!\d)/)[0]}`;
const aside = (text, at) => clause(text, at).led || USES.test(phrase(text, at));

/** The colors a description promises, as [{ word, role, faint }]: role is accent or page when the words beside it say so, null for any of its own. */
export function colorWords(description) {
  const text = String(description), out = [];
  for (const m of text.matchAll(/[A-Za-z]+/g)) {
    const word = m[0].toLowerCase(), after = text.slice(m.index + m[0].length);
    if (!(Object.hasOwn(HUES, word) || Object.hasOwn(PALE, word)) || denied(text, m.index)) continue;
    // In capitals it is a name, unless it opens the sentence and nothing in capitals follows: "Green Sans", "Green accent".
    if (m[0] !== word && (!/(?:^|[.;:]\s*)$/.test(text.slice(0, m.index)) || /^[\s-]+[A-Z]/.test(after))) continue;
    // "Rose gold", "blue-green": a color of its own, not the two.
    const isColor = (w) => Object.hasOwn(HUES, w ?? '') || Object.hasOwn(PALE, w ?? '');
    if (isColor(/^[\s-]([a-z]+)/i.exec(after)?.[1].toLowerCase()) || isColor(/([a-z]+)[\s-]$/i.exec(text.slice(0, m.index))?.[1].toLowerCase())) continue;
    // The same phrase only: "blue ink on paper" is no blue page. A color with any other noun has a use of its own.
    const next = (after.replace(/^-(?:gr[ae]y|white|black)\b/i, '').split(/[.;:,()]|\b(?:and|or|over|with|on|against|under|beside|in|to|of)\b/)[0].match(/[A-Za-z]+/g) ?? []).slice(0, 3);
    const role = next.some((x) => /^accents?$/.test(x)) ? 'accent' : next.some((x) => GROUND.test(x)) ? 'page' : null;
    if (next.length && !role) continue;
    // "Yellow ground" and "violet accent" say what they color themselves; a bare "red" may belong to anything the clause is about.
    // A bare color after the accent is what else is colored: "coral accent; clip colors rotate through teal and violet".
    // Before it, it is the brand's when it stands alone or after a word or two: "bank green", "deep indigo", and not "waveforms in pink".
    const lead = clause(text, m.index).before.split(/,|\band\b/).pop();
    if (role ? aside(text, m.index)  : /\baccents?\b/i.test(text.slice(0, m.index)) || clause(text, m.index).used || / in\b/i.test(lead) || (lead.match(/[A-Za-z]+/g) ?? []).length > 2) continue;
    out.push({ word, role, faint: /^-(?:gr[ae]y|white|black)\b/i.test(after) || FAINT.test((text.slice(0, m.index).match(/[A-Za-z]+/g) ?? []).pop() ?? '') });
  }
  return out;
}

const isWord = ({ word, role, faint }, color) => {
  const lch = color && colorOklch(color);
  if (!lch) return null; // a color this cannot read is not judged
  const [from, to] = HUES[word] ?? PALE[word], [, c, h] = lch;
  return c >= (word in PALE || faint || role === 'page' ? PALE_CHROMA : STRONG_CHROMA) && [h, h + 360].some((x) => x >= from && x <= to);
};

/** What a brand's description promises and its values do not hold. `modes` are the brand's resolved modes, { id, tokens }. */
export function describedGate(description, modes, brand) {
  const bad = [];
  const fail = (says, is) => bad.push(`not as described: brand ${brand} says ${JSON.stringify(says)}, and ${is}; put the value back, or rewrite $description in its brand.tokens.json`);
  for (const said of colorWords(description)) {
    const { word, role } = said;
    const seen = modes.flatMap((m) => (role ? [role] : OWN).map((r) => isWord(said, m.tokens[`color.${r}`]?.value)));
    // An accent is an accent in every mode; a page is dark in one of them.
    if ((role === 'accent' ? !seen.includes(false) : seen.includes(true)) || seen.every((x) => x === null)) continue;
    const hex = modes.map((m) => `${m.tokens[`color.${role ?? 'accent'}`]?.value.hex ?? 'a color'} in ${m.id}`).join(', ');
    fail(role ? `${word} ... ${role}` : word, role ? `its color.${role} is ${hex}` : `none of its own colors is (color.accent is ${hex})`);
  }
  const text = String(description), t = modes[0]?.tokens ?? {};
  const line = t['border.line-width']?.value, panel = t['radius.radius-panel']?.value, control = t['radius.radius-control']?.value;
  const gone = [['color.accent', t['color.accent']], ['color.page', t['color.page']], ['border.line-width', line], ['radius.radius-panel', panel], ['radius.radius-control', control]].filter(([, x]) => x === undefined).map(([n]) => n);
  if (gone.length) bad.push(`description not checked: brand ${brand} has no ${gone.join(', ')}; describedGate (tokens/lib/described.mjs) reads it`);
  // Said of the whole brand: not taken back, not in a sentence about one thing, not "on the selected card" or "under headings".
  const plain = (m) => !denied(text, m.index) && !aside(text, m.index) && !/^\s+(?:on|above|under|over|below|around|between|in|at|to|beside|elsewhere|with)\b/.test(text.slice(m.index + m[0].length));
  const says = (re) => { for (const m of text.matchAll(new RegExp(re, 'gi'))) if (plain(m)) return m; return null; };
  if (line) {
    const widths = [...text.matchAll(/(\d+(?:\.\d+)?)px (?:solid )?(?:(?:black|white|gr[ae]y|dark|light|hard|crisp) )?(?:rules?|lines?|borders?)\b/g)];
    if (widths.some(plain) && !widths.some((m) => px(line) === Number(m[1]))) fail(widths.find(plain)[0], `its border.line-width is ${px(line)}px`);
    const heavy = says(/\b(?:heavy|thick|chunky) (?:(?:black|dark) )?(?:rules|lines|borders)\b/), fine = says(/\b(?:thin|fine|hairline) (?:rules|lines|borders)\b|\bhairlines\b/);
    if (heavy && !fine && px(line) < 2) fail(heavy[0], `its border.line-width is ${px(line)}px`);
    if (fine && !heavy && px(line) > 1.5) fail(fine[0], `its border.line-width is ${px(line)}px`);
  }
  if (panel && control) {
    const [p, c] = [px(panel), px(control)], least = Math.min(p, c), most = Math.max(p, c);
    const corner = (re, ok) => { const m = says(re); if (m && !ok) fail(m[0], `its corners are ${p}px on panels and ${c}px on controls`); };
    // Square "corners" are the panels': a brand may square its cards and round its buttons.
    corner(/\bnothing (?:is )?round(?:ed)?\b|\bno round(?:ed)? (?:corners|edges)\b|\bzero radi(?:us|i)\b/, most === 0);
    corner(/(?<!near[- ]|nearly |almost )\b(?:square|sharp|hard) (?:corners|edges)\b/, p <= 2);
    corner(/(?<!near[- ]|nearly |almost )\b(?:square|sharp) (?:cards|panels|boxes)\b/, p === 0);
    corner(/(?<!near[- ]|nearly |almost )\b(?:square|sharp) (?:buttons|controls|fields)\b/, c === 0);
    corner(/\b(?:near[- ]|nearly |almost )square corners\b/, p <= 4);
    corner(/\b(?:rounded|round|soft) corners\b/, most > 0);
    corner(/\brounded (?:cards|panels|boxes)\b/, p > 0);
    corner(/\b(?:rounded|round|pill) buttons\b/, c > 0);
    const size = says(/\b(\d+)px (?:corners|radi(?:us|i))\b/);
    if (size && ![p, c].includes(Number(size[1]))) fail(size[0], `its corners are ${p}px on panels and ${c}px on controls`);
    corner(/\b(?:tight|small) (?:radi(?:us|i)|corners)\b/, least <= 8);
    corner(/\b(?:large|big|generous|very round) (?:radi(?:us|i)|corners)\b/, most >= 10);
  }
  return bad;
}

// Two text colors alone tell the current item from the rest only this far apart: WCAG technique G183, for a mark made by color alone.
export const COLOR_ALONE = 3;
const over = (c, bg) => { const a = c.alpha ?? 1; return { colorSpace: 'srgb', components: c.components.map((v, i) => v * a + bg.components[i] * (1 - a)) }; };
/**
 * The current navigation item stands out by more than a shade of its text: a fill, a line under it or a heavier label (kit/sidebar/sidebar.css), or
 * a text color 3:1 from the others'. The build's own gate (limits.mjs, navMarkGate) stops only an item with no difference at all.
 */
export function navStrengthGate(tokens, where) {
  const v = (name) => tokens[`kit.${name}`]?.value, color = (name) => tokens[`color.${name}`]?.value;
  const fill = v('nav-active-fill'), line = v('nav-active-underline'), weight = v('nav-active-weight'), rest = v('weight-label');
  const [text, muted, page] = ['text', 'text-muted', 'page'].map(color);
  const gone = [['kit.nav-active-fill', fill], ['kit.nav-active-underline', line], ['color.text', text], ['color.text-muted', muted], ['color.page', page]].filter(([, x]) => x === undefined).map(([n]) => n);
  if (gone.length) return [`current page not checked: ${where} has no ${gone.join(', ')}; navStrengthGate (tokens/lib/described.mjs) reads it`];
  if ( [text, muted, page].some((c) => c.colorSpace !== 'srgb')) return [];
  if (fill > 0 || line.value > 0 || weight - rest >= 100) return [];
  const apart = contrastRatio(over(text, page), over(muted, page));
  return apart >= COLOR_ALONE ? [] : [`current page barely marked: ${where} draws the current navigation item with no fill, no underline and the weight of every other label, and its text is only ${apart.toFixed(1)}:1 from theirs; set kit.nav-active-fill, kit.nav-active-underline or a kit.nav-active-weight a step up`];
}

const PLAIN = new Set('the that this with from into each every other than their them they which where when only same used uses sets drawn small large light bold main first last left right accent color colour column columns row rows line lines number numbers figure figures card cards panel item items block label text title page screen screens list corner corners border button heading headings value values mark marks strip section state states'.split(' '));
const stems = (t) => new Set((String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => ({ w, s: w.replace(/(?:ies|es|s)$/, '') })).map(({ w, s }) => (PLAIN.has(w) || PLAIN.has(s) ? `(${s})` : s)));
// The words a move is made of when it says only what any product has: "content sits in cards with the same radius", "headings are larger".
const ANY = new Set((`a an the that this these those with without from into in on of to for at by and or but as its it is are be has have than their them they which where when while only not no one two each every all any more most less
there here other others some same consistent consistently clean clear clearly simple simply modern friendly easy nice plain subtle good great primary secondary main brand branded product site app website page pages screen screens view views layout grid section sections
content text body copy type title titles heading headings label labels card cards panel panels box boxes button buttons action actions link links item items row rows list lists icon icons field fields form forms table tables menu
color colors colour colours accent white black blue green red purple gray grey light dark space spacing spaced whitespace padding margin margins room roomy plenty generous comfortable tight gap gaps
corner corners radius rounded round border borders shadow shadows soft line lines size sizes large larger largest big bigger small smaller bold bolder heavy heavier weight weights
use uses used using sit sits set sets put look looks looking stay stays keep keeps stand stands out filled fill fills change changes hover focus around between below above under over throughout across everywhere always
read readable reading legible hierarchy consistency contrast well also very state states user users`).split(/\s+/));
/**
 * A signature draws something of the origin it names. It fails only when no move shares a telling word with the origin (or two of its plain ones,
 * "bold", "column") and every move is made of words any product's rules would use; a move in words of its own passes, whatever they are.
 */
export function originGate(doc, brand) {
  if (!doc?.origin?.signature || !Array.isArray(doc.moves) || !doc.moves.length) return [];
  const origin = stems(`${doc.origin.signature} ${String(doc.origin.reference).replace(/-/g, ' ')}`);
  const carries = doc.moves.some((m) => { const shared = [...stems(`${m.name} ${m.what} ${m.see}`)].filter((s) => origin.has(s)); return shared.some((s) => !s.startsWith('(')) || shared.length > 1; });
  if (carries || !doc.moves.every((m) => (`${m.name} ${m.what}`.toLowerCase().match(/[a-z]+|\d+/g) ?? []).every((w) => ANY.has(w)))) return [];
  return [`signature without its origin: brand ${brand}: signature.json comes from ${JSON.stringify(doc.origin.signature)} (${doc.origin.reference}), and its moves (${doc.moves.map((m) => m.name).join(', ')}) draw none of it and are what any product has; write the move that does, or name the origin these come from`];
}

/** The three gates on every brand. `load(name)` gives { description, modes, signature }. No brands, or one with no description, is a failure: nothing was read. */
export async function brandsGate(names, load) {
  if (!names.length) return ['check failed: no brand folder in tokens/brands, so no description was read'];
  const bad = [];
  for (const name of names) {
    try {
      const { description, modes, signature } = await load(name);
      if (!modes?.length) bad.push(`check failed: brand ${name} has no modes, so none of its values were read`);
      if (!description?.trim()) bad.push(`no description: brand ${name} has no $description in its brand.tokens.json; say in a line what it looks like`);
      bad.push(...describedGate(description ?? '', modes, name));
      for (const m of modes) bad.push(...navStrengthGate(m.tokens, `brand ${name}, mode ${m.id}`));
      if (signature) bad.push(...originGate(signature, name));
    } catch (e) {
      bad.push(`check failed: brand ${name}: ${e.message.split('\n')[0]}`);
    }
  }
  return bad;
}
