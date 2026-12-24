// A brand is what its own files say it is. $description in brand.tokens.json names colors, corners and line weights, and signature.json names
// the reference its moves come from; these gates read those words against the values, so a bad merge or a half-done refresh shows.
// Only words with one plain reading are read, and silence is the answer to any doubt: a mood ("soft", "loud"), a font's name, a color with a use
// ("blue links", "green means paid", "red for status only") and all that follows "no", "not" or "avoid" up to the next full stop or semicolon is
// left alone. A phrase longer than a color or a corner is read by a grammar: its words in one order, a known noun, and an end the grammar allows
// (see PROMISES below); anything else around it silences it. The way out is to make the two agree: put the value back, or rewrite the description. Run by tokens/check.mjs. Every function
// returns failure lines.
import { colorOklch, contrastRatio } from './checks.mjs';

// Hue ranges in OKLCH, wide on purpose: a word covers every shade a person would call by it. `PALE` words are met by a tint, or by a shade near black.
const HUES = {
  red: [5, 45], crimson: [0, 40], scarlet: [15, 50], brick: [15, 60], terracotta: [20, 70], rust: [20, 70], copper: [30, 80], orange: [35, 80],
  amber: [45, 100], coral: [10, 50], gold: [65, 110], yellow: [60, 120], lime: [105, 145], green: [120, 185], emerald: [135, 180], teal: [170, 225],
  turquoise: [170, 230], petrol: [180, 245], cyan: [180, 230], blue: [195, 285], indigo: [255, 305], violet: [270, 330],
  purple: [270, 335], plum: [310, 370], magenta: [320, 370], pink: [325, 380],
  fuchsia: [315, 370], burgundy: [345, 405], maroon: [345, 405],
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
  // Shape is the same in every mode unless a mode sets its own: each different set is read once.
  const shapes = modes.map((m) => ['border.line-width', 'radius.radius-panel', 'radius.radius-control'].map((n) => m.tokens[n]?.value));
  for (const [line, panel, control] of shapes.filter((x, k) => shapes.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === k)) {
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
  }
  bad.push(...promisesGate(description, modes, brand, bad));
  return bad;
}

// PROMISES: what a description says of the ground, the corners, the type, the shadows, the room and the rules. Each is one phrase read by a grammar,
// never two words near each other: "serif headlines" and "headlines set in a serif" are read, "headlines with a serif feel" is not. Around the phrase
// only plain words may stand, and it must end where a phrase ends. A value fails when it plainly breaks the words; between plainly right and plainly
// wrong there is room on purpose (a 16px corner may be "medium" or "large"), and a token a brand does not have is not judged.
const alt = (...lists) => lists.flat().sort((a, b) => b.length - a.length).join('|');
// Said of another time, another place, a likeness or a part of the brand: not a promise about the whole of it.
const DOUBT = /\b(?:formerly|previously|once|before|until|unlike|inspired|reminiscent|evok\w*|recall\w*|echo\w*|nods?|homage|spirit|like|styled?|feel\w*|should|may|might|could|can|optional\w*|sometimes|mostly|mainly|largely|often|rarely|occasional\w*|almost|nearly|near|semi|quasi|hardly|barely|except\w*|apart|but|unless|where|which|that|who|then|later|planned|soon|fall\w*|fallback|print\w*|e-?mails?|slides?|marketing|wordmark|mobile|phones?|or|vs|versus|against|contrast\w*|old|new|former|other|competitors?|some|few|certain|half|between|to)\b|n['’]t\b/i;
// "The brand uses ...", "Kami has ...": what opens a sentence about the brand itself says nothing more.
const OPENS = /^\s*(?:(?:(?:the|our|a|an)\s+)?(?:brand|look|design|interface|ui|system|product|site|app|it|we|[A-Z]\w+)\s+)?(?:has|have|uses?|keeps?|gets?|features?|pairs?|sets?)\b/;
// Where a phrase may end: at a mark, at the next thing ("and", "with", "over"), or at a word that says it holds everywhere.
const ENDS = /^\s*(?:$|[.,;:()!]|(?:and|with|plus|over|&|throughout|everywhere|overall|across the (?:board|brand|product))(?![\w-]))/i;

/** The description with its opening words ("Brand riot (loud brutalist):") blanked, so that who it is does not read as what it looks like. */
const promised = (description) => String(description).replace(/^\s*(?:Brand\b[^:]*|[A-Z]\w*\s*\([^)]*\))\s*:/, (head) => ' '.repeat(head.length));

/** True when text.slice(from, to) is said plainly: nothing takes it back, no use or doubt stands in front of it, and it ends where a phrase ends. */
function plainly(text, from, to, { ends = ENDS, words = 3 } = {}) {
  const said = clause(text, from), before = said.before.split(/,|&|\b(?:and|with|plus|over)\b/i).pop().replace(OPENS, ' ');
  if (denied(text, from) || said.led || USES.test(before) || DOUBT.test(before)) return false;
  return (before.match(/[A-Za-z]+/g) ?? []).length <= words && !/[\w-]$|\/\s*$/.test(before) && ends.test(text.slice(to));
}
/** Every plain match of one of `forms` (regular expression sources) in the text. */
const plain = (text, forms, options) => forms.flatMap((f) => [...text.matchAll(new RegExp(`(?<![\\w-])(?:${f})(?![\\w%])`, 'gi'))]).filter((m) => plainly(text, m.index, m.index + m[0].length, options));

// The ground. A temperature is read in OKLCH: warm is orange to yellow, cool is green to blue; yellow-green, violet and pink are neither. Below these
// chromas a neutral has no temperature a person would name. A warm brand's dark page is often the usual blue-black, so that needs more to fail.
const WARM = [15, 115], COOL = [160, 285], TINGE = 0.005, DARK_TINGE = 0.012;
const DARK_NAMES = ['black', 'charcoal', 'graphite', 'midnight', 'dark', 'inky', 'near-black', 'off-black'], LIGHT_NAMES = ['white', 'off-white', 'light', 'pale'];
const WARM_NAMES = ['warm', 'warm-toned', 'warm-tinted', 'linen', 'parchment', 'ecru', 'eggshell'], COOL_NAMES = ['cool', 'cool-toned', 'cool-tinted', 'cold', 'slate'];
const PLAIN_TONES = ['signal', 'bright', 'vivid', 'pure', 'plain', 'clean', 'soft', 'faint', 'deep', 'muted', 'dusty', 'solid', 'flat', 'quiet', 'pastel', 'very', 'slightly', 'gently', 'neutral', 'gray', 'grey', 'grayish', 'greyish'];
const TONE = `(?:${alt(Object.keys({ ...HUES, ...PALE }), DARK_NAMES, LIGHT_NAMES, WARM_NAMES, COOL_NAMES, PLAIN_TONES)})`;
// "Fog-gray", "a clear pale blue": a word of the author's own in front is let through, and only the tones after it are read.
const OWN_TONE = '(?:(?!(?:non|semi|half|not|quasi|anti|all|dark-on|light-on)-)[a-z]+-)?';
const TONES = `${OWN_TONE}${TONE}(?:[\\s-]${TONE}|\\s${OWN_TONE}${TONE})*`;
const GROUNDS = '(?:pages?|grounds?|backgrounds?|canvas|paper|sheet)';
const IN_MODE = '(?:\\s+(?:in|on|for)\\s+(?:the\\s+)?(light|dark)(?:\\s+(?:mode|theme))?|\\s+(?:in|on)\\s+(both)\\s+(?:modes|themes)|\\s+by\\s+(day|night))?';
const NEUTRALS = '(?:gr[ae]ys?|whites?|blacks?|neutrals?|graphite|charcoal|slate|stone|zinc)';
const among = ([from, to], h) => h >= from && h <= to;
// The modes a light or a dark word is about. A brand whose one mode is called light has no dark page to judge; modes with other names are all read.
const inMode = (modes, name) => { const own = modes.filter((m) => new RegExp(`\\b${name}\\b`, 'i').test(m.id)); return own.length || modes.some((m) => /\b(?:light|dark)\b/i.test(m.id)) ? own : modes; };

/** What the tones of one phrase ask of a page: { dark, light, temperature, hues, pale }, or null when they pull two ways. */
function tones(phrase) {
  const words = phrase.toLowerCase().replace(/\b(near|off)[\s-](black|white)\b/g, '$1-$2').replace(/\b(warm|cool)-(?:toned|tinted)\b/g, '$1').split(/\s+|(?<!\b(?:near|off))-/);
  const has = (names) => words.some((w) => names.includes(w)), hues = words.filter((w) => Object.hasOwn(HUES, w) || Object.hasOwn(PALE, w));
  const pale = hues.some((w) => Object.hasOwn(PALE, w) && !['navy', 'brown', 'olive'].includes(w)), dark = has(DARK_NAMES), light = has(LIGHT_NAMES) || has(['linen', 'parchment', 'ecru', 'eggshell']);
  const warm = has(WARM_NAMES), cool = has(COOL_NAMES);
  if ((dark && (light || pale)) || (warm && cool)) return null;
  return { words, dark, light, pale, hues, black: words.includes('black'), white: words.includes('white'), gray: has(['gray', 'grey']), temperature: warm ? 'warm' : cool ? 'cool' : null };
}
/** True when a color is plainly of the other temperature than `temperature`. */
const against = (temperature, color) => {
  const [l, c, h] = (color && colorOklch(color)) ?? [1, 0, 0];
  return c >= (l < 0.4 && temperature === 'warm' ? DARK_TINGE : TINGE) && among(temperature === 'warm' ? COOL : WARM, h);
};
/** True when `page` is what the tones say, false when it plainly is not. Temperature is judged apart, in every mode it can be true of. */
function isGround(asks, page) {
  const lch = page && colorOklch(page);
  if (!lch) return true;
  const [l, c] = lch;
  if (asks.dark && (asks.black ? l > 0.3 || c > 0.06 : l > 0.5)) return false;
  if ((asks.light || asks.pale) && l < (asks.white ? 0.92 : 0.8)) return false;
  // "White page" alone is white: with a tint in its words, or "off-white", it may be a cream.
  if (asks.white && !asks.hues.length && !asks.temperature && asks.words.every((w) => /^(?:white|pure|plain|clean|bright|solid|flat)$/.test(w)) && c > 0.02) return false;
  if (asks.gray && !asks.hues.length && c > 0.04) return false;
  return asks.hues.length !== 1 || isWord({ word: asks.hues[0], role: 'page', faint: true }, page) !== false;
}

/** The ground a description names, held against color.page: `fails(says, is)` is called once for the first that is broken. */
function groundPromises(text, modes, fails) {
  const pageOf = (m) => m.tokens['color.page']?.value, hex = (c) => c?.hex ?? 'a color';
  const shown = (seen, role = 'page') => `its color.${role} is ${seen.map((m) => `${hex(m.tokens[`color.${role}`]?.value)} in ${m.id}`).join(', ')}`;
  const judge = (says, phrase, noun, mode) => {
    const asks = tones(phrase);
    if (!asks) return false;
    if (/^(?:paper|sheet)$/i.test(noun ?? '') && !asks.dark) asks.light = true;
    const dayOf = { day: 'light', night: 'dark' }[mode] ?? mode, all = dayOf === 'both';
    // With no mode named, a light word is about the light mode and a dark one about the dark; any other may hold in either.
    const seen = all ? modes : dayOf ? inMode(modes, dayOf) : asks.dark ? inMode(modes, 'dark') : asks.light || asks.pale ? inMode(modes, 'light') : modes;
    if (!seen.length) return false;
    const right = seen.map((m) => isGround(asks, pageOf(m)));
    if (all || dayOf ? right.includes(false) : !right.includes(true)) return fails(says, shown(seen)) ?? true;
    // Gray is gray in every mode it is said of; a dark page may still be a deep navy.
    const loud = asks.gray && !asks.hues.length ? seen.filter((m) => (pageOf(m) && colorOklch(pageOf(m))?.[1]) > 0.07) : [];
    if (loud.length) return fails(says, shown(loud)) ?? true;
    const other = asks.temperature && (dayOf || asks.dark || asks.light ? seen : asks.hues.length && !asks.gray ? [] : modes).filter((m) => against(asks.temperature, pageOf(m)));
    return other?.length ? fails(says, shown(other)) ?? true : false;
  };
  // In capitals inside a sentence it is a name: "Blue Paper", "on White".
  const named = (m) => /[a-z,]\s+$/.test(text.slice(0, m.index)) && /[A-Z]/.test(m[0]) || /\s[A-Z]/.test(m[0]);
  // "Black and yellow pages", "from cream to white": the ground has two answers.
  const paired = (m) => new RegExp(`${TONE}\\s*(?:and|or|to|/|,)\\s*$`, 'i').test(text.slice(0, m.index)) || new RegExp(`^\\s*(?:and|or|to|/)\\s+${TONE}(?![\\w-])(?!\\s+(?:accents?|text|type|ink|rules|lines|borders|buttons))`, 'i').test(text.slice(m.index + m[0].length));
  const modeBefore = (m) => /\b(light|dark)(?:\s+(?:mode|theme))?\s*[:(]\s*(?:an?\s+)?$/i.exec(text.slice(0, m.index))?.[1];
  const pages = [
    ...plain(text, [`(?<tones>${TONES})\\s+(?<noun>${GROUNDS})${IN_MODE}`]).filter((m) => !paired(m)),
    ...plain(text, [`(?:the\\s+)?(?<noun>${GROUNDS})\\s+(?:is|are|stays?|comes? in|sits? in)\\s+(?:an?\\s+)?(?<tones>${TONES})${IN_MODE}`], { words: 1 }).filter((m) => !paired(m)),
    // "Ink on warm paper white", "black on white": a short phrase that says what lies on what.
    ...plain(text, [`(?:on|over)\\s+(?:an?\\s+)?(?:paper[\\s-])?(?<tones>${TONES})${IN_MODE}`]).filter((m) => !paired(m) && /^\s*[\w-]+(?:\s+[\w-]+){0,2}\s*$/.test(clause(text, m.index).before.split(',').pop()) && new RegExp(`(?:${NEUTRALS}|cream|ivory)${IN_MODE}$`, 'i').test(m[0])),
  ].filter((m) => !named(m));
  for (const m of pages) {
    const mode = [...m].slice(1).find((x) => /^(?:light|dark|both|day|night)$/i.test(x ?? '') && x !== m.groups.tones)?.toLowerCase() ?? modeBefore(m)?.toLowerCase();
    if (judge(m[0], m.groups.tones, m.groups.noun, mode)) return;
    // "A cream page in light mode, near-black in dark": the second half has no noun of its own.
    const rest = mode && new RegExp(`^(?:,|,? and)\\s+(?:an?\\s+)?(${TONES})\\s+(?:in|on)\\s+(light|dark)(?:\\s+(?:mode|theme))?(?![\\w-])`, 'i').exec(text.slice(m.index + m[0].length));
    if (rest && judge(`${m.groups.noun ?? 'ground'} ... ${rest[1]} in ${rest[2]}`, rest[1], null, rest[2].toLowerCase())) return;
  }
  const only = plain(text, ['(?:fixed|always|permanently)[\\s-](?:light|dark)', '(?:light|dark)[\\s-]only', '(?:one|single)[\\s-](?:mode|theme)'], { ends: /^\s*(?:$|[.,;:()]|(?:look|theme|mode|ui|interface|brand|page|ground|of|and|with)\b)/i })[0];
  if (only && /mode|theme/i.test(only[0]) && modes.length > 1) return void fails(only[0], `it has ${modes.length} modes (${modes.map((m) => m.id).join(', ')})`);
  if (only && !/mode|theme/i.test(only[0])) {
    const asks = tones(/dark/i.test(only[0]) ? 'dark' : 'light'), off = modes.filter((m) => !isGround(asks, pageOf(m)));
    if (off.length) return void fails(only[0], shown(off));
  }
  // A neutral named on its own ("cool graphite", "lilac-white and ink") is the ground's, and its layers', when no phrase above gives the ground
  // another color and the description names no second neutral of the other temperature.
  if (pages.length) return;
  const items = plain(text, [`(?<tones>(?:${TONE}[\\s-])*${NEUTRALS})(?:\\s+neutrals?)?`, `neutrals?\\s+(?:are|stay|run|lean)\\s+(?<tones>warm|cool)`], { words: 0 }).filter((m) => !named(m) && !/\b(?:in|on|of|from)\s+(?:an?\s+)?$/i.test(text.slice(0, m.index)));
  if (/\bwarm(?:th|er)?\b/i.test(text) && /\b(?:cool|cold)(?:er)?\b/i.test(text)) return;
  for (const m of items) {
    const asks = tones(m.groups.tones.replace(/s$/i, ''));
    if (!asks || asks.hues.length > 1) continue;
    const range = asks.hues.length && (HUES[asks.hues[0]] ?? PALE[asks.hues[0]]);
    const temperature = asks.temperature ?? (range && range[0] >= 135 && range[1] <= COOL[1] ? 'cool' : null);
    const seen = asks.black ? inMode(modes, 'dark') : asks.white ? inMode(modes, 'light') : modes;
    // A color the description names elsewhere explains itself: "cool gray, a cream panel". One said of the accent or the type does not.
    const grounds = text.toLowerCase().replace(/\b[a-z]+\s+(?:accents?|links?|buttons?|text|type|ink|headlines|titles|rules|lines|borders)\b/g, ' ');
    const explained = (c) => (grounds.match(/[a-z]+/g) ?? []).some((w) => !asks.hues.includes(w) && (Object.hasOwn(HUES, w) || Object.hasOwn(PALE, w)) && isWord({ word: w, role: 'page', faint: true }, c));
    // A neutral page is no strong color, whatever its temperature.
    const loud = seen.filter((x) => { const c = pageOf(x), lch = c && colorOklch(c); return lch && lch[1] > 0.08 && !explained(c) && !(range && isWord({ word: asks.hues[0], role: 'page', faint: true }, c)); });
    if (loud.length) return void fails(m[0], shown(loud));
    for (const role of ['page', 'layer-1', 'layer-2']) {
      const off = temperature ? seen.filter((x) => { const c = x.tokens[`color.${role}`]?.value; return against(temperature, c) && !explained(c); }) : [];
      if (off.length) return void fails(m[0], shown(off, role));
    }
    // "Lilac-white": the light page, or a layer beside a plain white one, holds the tint.
    if (!asks.white || asks.hues.length !== 1 || !new RegExp(`${asks.hues[0]}-white$`, 'i').test(m.groups.tones)) continue;
    const holds = (c) => isWord({ word: asks.hues[0], role: 'page', faint: true }, c) !== false;
    const off = seen.filter((x) => { const c = pageOf(x), lch = c && colorOklch(c); return lch && !holds(c) && (lch[1] >= TINGE || !['layer-1', 'layer-2'].some((r) => x.tokens[`color.${r}`] && holds(x.tokens[`color.${r}`].value))); });
    if (off.length) return void fails(m[0], shown(off));
  }
}

/** "Monochrome", with no color named anywhere but for status, and "accent equals text", against the accent of every mode. */
function accentPromises(text, modes, fails, alone) {
  const lch = (m, r) => (m.tokens[`color.${r}`] ? colorOklch(m.tokens[`color.${r}`].value) : null), hex = (m, r) => m.tokens[`color.${r}`]?.value.hex ?? 'a color';
  const same = plain(text, ['(?:the\\s+)?accent\\s+(?:equals|is|matches|=)\\s+(?:the\\s+)?(?:text|ink)(?:\\s+colou?r)?'], { words: 0 })[0];
  const apart = same && modes.filter((m) => { const [a, t] = [lch(m, 'accent'), lch(m, 'text')]; return a && t && (Math.abs(a[0] - t[0]) > 0.05 || Math.abs(a[1] - t[1]) > 0.03); });
  if (apart?.length) return void fails(same[0], apart.map((m) => `its color.accent is ${hex(m, 'accent')} beside color.text ${hex(m, 'text')} in ${m.id}`).join(', '));
  // "The accent is green", "accent: teal", in every mode; described words like "green accent" are read by colorWords.
  const colored = plain(text, [`(?:the\\s+)?accent(?:\\s+colou?r)?(?:\\s+(?:is|stays)|:)\\s+(?:an?\\s+)?(?<tones>${TONES})`], { words: 0 })[0], hues = colored && tones(colored.groups.tones)?.hues;
  const missed = hues?.length === 1 ? modes.filter((m) => isWord({ word: hues[0], role: 'accent', faint: true }, m.tokens['color.accent']?.value) === false) : [];
  if (missed.length) return void fails(colored[0], missed.map((m) => `its color.accent is ${hex(m, 'accent')} in ${m.id}`).join(', '));
  const mono = plain(text, ['(?:strictly\\s+|purely\\s+|fully\\s+)?(?:monochrome|gr[ae]yscale)(?:\\s+(?:palette|look|ui|interface|system|brand))?'], { words: 1, ends: /^\s*(?:$|[.,;:()])/ })[0];
  if (mono) {
    const rest = text.split(/[.;](?!\d)/).filter((s) => !/\b(?:status(?:es)?|semantic|feedback|severity|alerts?|errors?|success)\b/i.test(s)).join('. ');
    const otherwise = (rest.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => Object.hasOwn(HUES, w) || Object.hasOwn(PALE, w)) || /\b(?:one|single|an?|spot|pop|flash|splash|signal|bright|plus)\s+(?:\w+\s+){0,2}(?:accents?|colou?rs?|hues?)\b|\btint\w*|\bhues?\b/i.test(rest);
    // One hue in many shades is monochrome too: the text then carries the accent's hue.
    for (const role of otherwise ? [] : ['accent', 'page']) {
      const off = modes.filter((m) => { const a = lch(m, role), t = lch(m, 'text'); return a && a[1] > 0.05 && !(t && t[1] > 0.03 && Math.abs(((a[2] - t[2] + 540) % 360) - 180) < 40); });
      if (off.length) return void fails(mono[0], off.map((m) => `its color.${role} is ${hex(m, role)} in ${m.id}`).join(', '));
    }
  }
  // "Link blue" is a color by name, and also what links are: read only when nothing else is said of the accent or the buttons.
  const link = alone && !/\b(?:accents?|buttons?|monochrome)\b/i.test(text) && plain(text, [`(?:hyper)?link[\\s-](?<hue>${alt(Object.keys(HUES))})`])[0];
  if (link && !modes.some((m) => OWN.some((r) => isWord({ word: link.groups.hue.toLowerCase(), role: null, faint: false }, m.tokens[`color.${r}`]?.value) !== false && m.tokens[`color.${r}`]))) fails(link[0], modes.map((m) => `its color.accent is ${hex(m, 'accent')} in ${m.id}`).join(', '));
  // Black in the light mode; a dark mode turns it over.
  const black = plain(text, ['black\\s+accents?'])[0], off = black ? inMode(modes, 'light').filter((m) => { const a = lch(m, 'accent'); return a && (a[1] > 0.05 || (a[0] > 0.4 && (lch(m, 'page')?.[0] ?? 1) > 0.5)); }) : [];
  if (off.length) fails(black[0], off.map((m) => `its color.accent is ${hex(m, 'accent')} in ${m.id}`).join(', '));
}

// Which radius a thing is drawn with (kit/*.css): cards and buttons by radius-panel and radius-control, switches by radius-round, chips by a hook.
const CORNERED = { 'radius.radius-panel': ['cards', 'panels', 'boxes', 'tiles', 'dialogs'], 'radius.radius-control': ['buttons', 'controls', 'fields', 'inputs'], 'radius.radius-round': ['radios', 'switches', 'toggles'], 'kit.radius-chip': ['chips', 'tags'] };
const THINGS = `(?:${alt(Object.values(CORNERED).flat())})`;
const listOf = (thing) => `${thing}(?:(?:,\\s+|,?\\s+(?:and|&)\\s+)${thing})*`;

/** Corners said of a thing or of everything, against the radius that draws it. */
function cornerPromises(text, value, fails) {
  const size = (name) => { const v = value(name); return v === undefined ? undefined : px(v); };
  const at = (names, ok) => names.filter((n) => size(n) !== undefined && !ok(size(n)));
  const say = (m, names) => m && names.length && fails(m[0], names.map((n) => `its ${n} is ${size(n)}px`).join(', '));
  const all = Object.keys(CORNERED), [panel, control] = all;
  const none = plain(text, ['nothing\\s+(?:is\\s+)?round(?:ed)?', 'everything\\s+(?:is\\s+)?square', 'square\\s+everything'])[0];
  if (say(none, [...at([panel, control], (v) => v === 0), ...at(['radius.radius-round', 'kit.radius-chip', 'kit.message-radius', 'radius.radius-tick'], (v) => v <= 2)])) return;
  for (const m of plain(text, [`(?<shape>square|sharp|rounded|round|pill|pill-shaped|capsule|fully\\s+round(?:ed)?)\\s+(?<things>${listOf(THINGS)})`])) {
    const named = all.filter((n) => CORNERED[n].some((w) => new RegExp(`\\b${w}\\b`, 'i').test(m.groups.things))), shape = m.groups.shape.toLowerCase();
    // A pill is half its height round: 12px is short of that on the smallest button.
    say(m, at(named, /square|sharp/.test(shape) ? (v) => v <= 2 : /pill|capsule|fully/.test(shape) ? (v) => v >= 12 : (v) => v > 0));
  }
  // "Every corner" is a card's and a button's: a switch and a chip have ends.
  if (say(plain(text, ['(?:all\\s+corners|every\\s+corner)\\s+(?:is\\s+|are\\s+)?square', 'no\\s+(?:corner\\s+)?radius(?:\\s+(?:anywhere|at all))?', 'no\\s+round(?:ed)?\\s+(?:corners|edges)\\s+(?:anywhere|at all)'])[0], at([panel, control], (v) => v <= 2))) return;
  const corner = (forms, names, ok) => say(plain(text, forms)[0], at(names, ok));
  corner(['corners\\s+(?:are|stay|kept)\\s+(?:square|sharp)', '(?:squared(?:-off)?|right-angled)\\s+corners', 'square-cornered(?:\\s+(?:cards|panels|boxes))?'], [panel], (v) => v <= 2);
  corner(['corners\\s+(?:are|stay)\\s+(?:round|rounded|soft)'], [panel], (v) => v > 0);
  // "Medium" has two sides: near-square is under it and a card's 20px over it.
  const [p, c] = [size(panel), size(control)], medium = plain(text, ['(?:medium|moderate|mid-size)\\s+(?:radi(?:us|i)|corners)', 'corners\\s+are\\s+medium'])[0];
  if (medium && p !== undefined && c !== undefined && (Math.max(p, c) <= 4 || p >= 20)) say(medium, [panel, control]);
  // "Tight" and "gently rounded" have an upper side too; the 10 to 14px between is anyone's.
  corner(['(?:tight|small|tiny)\\s+(?:radi(?:us|i)|corners)'], [panel], (v) => v < 16);
  corner(['(?:(?:tight|small)\\s+)?(?:squarish|square-ish)\\s+corners'], [panel], (v) => v <= 8);
  corner(['(?:gently|slightly|lightly|barely|subtly)\\s+round(?:ed)?\\s+corners'], [panel], (v) => v > 0 && v < 20);
  const exact = plain(text, ['(?:corners|radi(?:us|i))\\s+(?:are|of|at|is)\\s+(\\d+)px', '(\\d+)px\\s+(?:corner|border)\\s+radi(?:us|i)'])[0];
  if (exact && p !== undefined && ![p, c].includes(Number(exact[1] ?? exact[2]))) say(exact, [panel, control]);
}

// Type. A stack's class is its generic fallback, unless a face in it says otherwise.
const SERIFS = /georgia|times|garamond|baskerville|playfair|palatino|cambria|didot|bodoni|caslon|fraunces|lora|merriweather|newsreader|literata|tiempos|canela|(?<!sans[\s-]?)serif/i;
/** serif, sans or mono for a font stack; null when it does not say, or says two things. */
function faceClass(stack) {
  const fonts = [stack].flat().map(String), generic = fonts.map((f) => /^(?:ui-)?(serif|sans-serif|monospace|rounded)$/.exec(f)?.[1]).filter(Boolean).pop(), first = fonts[0] ?? '';
  if (/\bmono\b|\bcode\b|courier|consolas|menlo/i.test(first)) return generic === undefined || generic === 'monospace' ? 'mono' : null;
  if (generic === 'monospace') return 'mono';
  if (generic === 'serif') return /\bsans\b|grotes[kq]/i.test(first) ? null : 'serif';
  return generic === 'sans-serif' && !fonts.some((f) => f !== 'sans-serif' && f !== 'ui-sans-serif' && SERIFS.test(f)) ? 'sans' : null;
}
const HEADS = ['headlines', 'headings', 'titles', 'headline', 'heading', 'title', 'display'], BODY = ['body', 'text', 'copy', 'body text', 'body copy', 'body type', 'running text'];
const PARTS = `(?:${alt(HEADS, BODY, ['labels', 'numerals', 'figures', 'numbers', 'digits', 'code'])})(?:\\s+(?:type|face|font))?`;
const FACES = { serif: 'serif', slab: 'serif', 'slab-serif': 'serif', 'slab serif': 'serif', sans: 'sans', 'sans-serif': 'sans', 'sans serif': 'sans', grotesk: 'sans', grotesque: 'sans', mono: 'mono', monospace: 'mono', monospaced: 'mono' };
const WEIGHTS = { thin: [1, 350], light: [1, 400], lightweight: [1, 400], regular: [350, 500], 'regular-weight': [350, 500], medium: [450, 650], 'medium-weight': [450, 650], semibold: [500, 750], 'semi-bold': [500, 750], bold: [600, 1000], heavy: [700, 1000], heavyweight: [700, 1000], 'extra-bold': [700, 1000], extrabold: [700, 1000], 'extra bold': [700, 1000] };
const WEIGHT = `(?:${alt(Object.keys(WEIGHTS))}|[1-9]00(?:-weight|\\s+weight)?)`, FACE = `(?:${alt(Object.keys(FACES))})`;
// Adjectives that may stand between a weight, a face and the part they are said of.
const TYPE_ADJ = '(?:big|large|huge|oversized|small|tight|condensed|wide|tabular|editorial|quiet|loud|crisp|elegant|modern|classic|geometric|humanist|old-style|high-contrast)';
const FORM = `(?:${WEIGHT}|${FACE}|${TYPE_ADJ})(?:,?\\s+(?:${WEIGHT}|${FACE}|${TYPE_ADJ}))*`;
// A face with one weight, drawn heavy, is set at 400.
const HEAVY_FACE = /\b(?:black|heavy|bold|ultra|fat|poster|impact|anton|bebas|alfa|bowlby|titan|lilita|bungee|passion|abril|rubik mono|dela)\b/i;
// Faces a description can name with nothing around them. A name that is also a word or a place (Georgia, Impact, Times) is read only beside a part.
const FAMILIES = ['Inter', 'Manrope', 'Geist', 'Roboto', 'Poppins', 'Montserrat', 'Raleway', 'Nunito', 'Lato', 'Karla', 'Sora', 'Outfit', 'Urbanist', 'Figtree', 'Satoshi', 'Switzer', 'Helvetica', 'Arial', 'Futura', 'Avenir', 'Gotham', 'Söhne', 'Graphik', 'Univers', 'Fraunces', 'Newsreader', 'Literata', 'Merriweather', 'Garamond', 'Baskerville', 'Bodoni', 'Caslon', 'Lora', 'Tiempos', 'Canela', 'Archivo', 'Verdana', 'Oswald', 'Bebas Neue', 'Overpass', 'Barlow', 'Lexend', 'Quicksand', 'Mulish', 'Jost', 'Epilogue', 'Libre Franklin', 'Franklin Gothic', 'Spectral', 'Cormorant', 'Crimson Pro', 'Vollkorn', 'Libre Baskerville', 'Titillium', 'Heebo', 'Comfortaa', 'Fredoka', 'Work Sans', 'Instrument Serif', 'Playfair', 'Menlo', 'Consolas', 'Fira Code', 'Cascadia Code'];
const WORDY = ['Georgia', 'Times', 'Impact', 'Optima', 'Courier', 'Bitter', 'Rubik', 'Syne', 'Didot', 'Anton', 'Cabin', 'Hind', 'Asap', 'Archivo Narrow', 'Domine', 'Assistant', 'Ubuntu'];
const SUFFIXED = "(?:[A-Z][\\w'’]*\\s+){1,3}(?:Sans|Serif|Mono|Grotesk|Grotesque|Slab|Code)";
const CUTS = '(?:\\s+(?:Pro|Neue|Next|Now|Variable|VF|Display|Text|Tight|Condensed|Narrow|Black|Mono|Sans|Serif|Slab|Code))*';
const FAMILY = `(?:${SUFFIXED}|${alt(FAMILIES)})${CUTS}`;
const squeeze = (s) => String(s).normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const isSystem = (stack) => /^(?:system-ui|-apple-system|ui-(?:sans-serif|serif|monospace)|blinkmacsystemfont)$/i.test(stack?.[0] ?? '');
/** True when a stack draws the named face: its first font is it. A stack that opens with the system's font may name it further on. */
const draws = (stack, family) => (isSystem(stack) ? stack : stack.slice(0, 1)).some((f) => { const [a, b] = [squeeze(f), squeeze(family)]; return a.includes(b) || (a.length > 3 && b.includes(a)); });

/** Faces and weights said of headlines, body, labels or figures, and faces named on their own, against the font and weight tokens. */
function typePromises(text, value, fails, modes) {
  const stack = (name) => { const v = value(name); return v && [v].flat(); };
  const [sans, mono, title, display] = ['font.sans', 'font.mono', 'kit.font-display', 'font.display'].map(stack);
  const fonts = Object.entries({ 'font.sans': sans, 'font.mono': mono, 'kit.font-display': title, 'font.display': display }).filter(([, s]) => s);
  const is = (names) => fonts.filter(([n]) => names.includes(n)).map(([n, s]) => `its ${n} is ${s[0]}${/^[\w-]*serif$|^monospace$/.test(s.at(-1)) && s.length > 1 ? ` (${s.at(-1)})` : ''}`).join(', ');
  // Which tokens draw a part. Labels and figures have no face of their own to read, so any font will do for them.
  const drawn = (part) => (HEADS.includes(part.toLowerCase()) ? ['kit.font-display', ...(/^display$/i.test(part) ? ['font.display'] : [])] : BODY.includes(part.toLowerCase()) ? ['font.sans'] : null);
  const head = (part) => part.replace(/\s+(?:type|face|font)$/i, '');
  const wrong = new Set();
  const face = (m, word, part) => {
    const want = FACES[word.toLowerCase().replace(/\s+/g, ' ')], names = drawn(head(part)), seen = fonts.filter(([n]) => !names || names.includes(n)).map(([n, s]) => [n, faceClass(s)]);
    if (!want || !seen.length || seen.some(([, c]) => c === null) || (names ? seen.every(([, c]) => c === want) : seen.some(([, c]) => c === want))) return;
    if (!wrong.has(part)) fails(m[0], is(seen.map(([n]) => n))), wrong.add(part);
  };
  // "Light titles on a dark page" is a color.
  const color = (m, word) => /^(?:light)$/i.test(word) && (/^\s*(?:over|on)\b/i.test(text.slice(m.index + m[0].length)) || modes.every((x) => (colorOklch(x.tokens['color.page']?.value ?? { colorSpace: 'oklch', components: [1, 0, 0] })?.[0] ?? 1) < 0.5));
  const WEIGHED = [[HEADS, 'kit.weight-title'], [['labels'], 'kit.weight-label'], [['numerals', 'figures', 'numbers', 'digits'], 'kit.figure-weight']];
  const weigh = (m, word, part) => {
    const token = WEIGHED.find(([parts]) => parts.includes(head(part).toLowerCase()))?.[1], w = token && value(token), exact = /^\d+/.exec(word);
    if (typeof w !== 'number' || color(m, word)) return;
    const [from, to] = exact ? [Number(exact[0]), Number(exact[0])] : WEIGHTS[word.toLowerCase()];
    // The figure and the title are drawn in the display face; one that carries its weight in its drawing is set at 400.
    if ((w >= from && w <= to) || (from >= 500 && w === 400 && token !== 'kit.weight-label' && title && (HEAVY_FACE.test(title[0]) || HEAVY_FACE.test(display?.[0] ?? '') || (sans && title[0] !== sans[0])))) return;
    if (!wrong.has(token)) fails(m[0], `its ${token} is ${w}`), wrong.add(token);
  };
  const each = (words, m, part) => {
    // In capitals after a capital it is the end of a name: "Plex Mono titles".
    for (const x of words.matchAll(new RegExp(`(?<![\\w-])(?:(${FACE})|(${WEIGHT}))(?![\\w-])`, 'gi'))) if (!(/^[A-Z]/.test(x[0]) && new RegExp(`[A-Z][\\w'’]*\\s+${x[0]}`).test(text))) x[1] ? face(m, x[1], part) : weigh(m, x[2], part);
  };
  for (const m of plain(text, [`(?<form>${FORM})\\s+(?<parts>${listOf(PARTS)})`, `(?<parts>${PARTS})\\s+(?:(?:are|is|stay|set)\\s+)?(?:set\\s+)?(?:(?:in|at)\\s+)?(?:an?\\s+)?(?<form>${FORM})(?:\\s+(?:face|type|font|weight))?`, `(?<form>${WEIGHT})\\s+(?<parts>title|headline|heading|label|figure)\\s+weights?`, `(?<form>${FACE})\\s+for\\s+(?:the\\s+)?(?<parts>${listOf(PARTS)})`]))
    for (const part of m.groups.parts.split(/,\s*(?:and\s+)?|\s+(?:and|&)\s+/i)) each(m.groups.form, m, part === 'label' || part === 'figure' ? `${part}s` : part);
  const whole = plain(text, [`(?:all-|all\\s+)(${FACE})`, `(?:everything|all type)\\s+(?:is\\s+)?(?:set\\s+)?in\\s+(?:an?\\s+)?(${FACE})`])[0];
  if (whole) face(whole, whole[1] ?? whole[2], 'headlines'), face(whole, whole[1] ?? whole[2], 'body');
  const system = plain(text, ['(?:the\\s+)?system\\s+(?:sans|fonts?|typeface)'])[0];
  if (system && sans && !isSystem(sans)) fails(system[0], is(['font.sans']));

  // A named face, with the part it is said of when there is one.
  if (!fonts.length) return;
  const said = [], cased = (forms, options) => forms.flatMap((f) => [...text.matchAll(new RegExp(`(?<![\\w-])(?:${f})(?![\\w%])`, 'g'))]).filter((m) => plainly(text, m.index, m.index + m[0].length, options));
  const NAMED = `(?:${FAMILY}|${alt(WORDY)}${CUTS})`, ADJ = `(?:${WEIGHT}|${TYPE_ADJ})\\s+`;
  said.push(...cased([`(?<family>${NAMED})\\s+(?:${ADJ})*(?<parts>${listOf(PARTS)})`, `(?<parts>${PARTS})\\s+(?:are\\s+|is\\s+)?(?:set\\s+)?in\\s+(?<family>${NAMED})`, `(?<family>${NAMED})\\s+for\\s+(?:the\\s+)?(?<parts>${listOf(PARTS)})`, `(?<family>${NAMED})(?=\\s+(?:throughout|everywhere)(?![\\w-]))`, `(?:[Tt]ype|[Tt]he typeface|[Tt]he font)\\s+is\\s+(?:set\\s+in\\s+)?(?<family>${NAMED})(?=\\s*[.,;]|$)`, `(?<family>${NAMED})\\s+at\\s+(?:an?\\s+)?(?:${WEIGHT}\\s+)(?<parts>title|headline|heading)\\s+weights?`]));
  const taken = (m) => said.some((x) => m.index >= x.index && m.index < x.index + x[0].length);
  const NAME_ENDS = /^\s*(?:$|[.,;:()!]|(?:and|with|plus|over|&|at|throughout|everywhere)(?![\w-]))/;
  said.push(...cased([`(?<family>${FAMILY})`], { ends: NAME_ENDS }).filter((m) => !taken(m)));
  for (const m of said) {
    const { family, parts } = m.groups, bare = family.replace(/^(?:The|Our|Set|With|Big|Bold|Brand)\s+/, '');
    const mine = (names) => fonts.filter(([n]) => names.includes(n)), holds = fonts.filter(([, s]) => draws(s, bare));
    const wants = (parts?.split(/,\s*(?:and\s+)?|\s+(?:and|&)\s+/i) ?? []).map((x) => drawn(head(x))).filter(Boolean);
    const off = wants.flatMap((names) => mine(names).filter(([, s]) => !draws(s, bare)));
    // On its own it may be any of the brand's faces, but a face that is not a mono is not the mono.
    const lost = !holds.length || (!parts && holds.every(([n]) => n === 'font.mono') && !/mono|code|courier|menlo|consolas/i.test(bare));
    if (off.length || lost) fails(m[0], is(off.length ? off.map(([n]) => n) : fonts.map(([n]) => n)));
  }
}

/** What "no ..." lists, when every item is a plain thing and nothing follows that takes it back: "no gradients, shadows or rounded corners". */
function noneOf(text) {
  const thing = '(?:drop\\s+shadows?|shadows?|gradients?|glows?|blurs?|round(?:ed)?\\s+corners|dividers?|divider\\s+lines|row\\s+(?:rules|lines)|rules|lines|borders|hairlines|decoration|textures?|ornament)';
  return plain(text, [`(?:no|without(?:\\s+any)?|zero|never\\s+an?)\\s+${thing}(?:(?:,\\s+(?:no\\s+|or\\s+|and\\s+)?|\\s+(?:or|and|nor)\\s+(?:no\\s+)?)${thing})*(?:\\s+(?:anywhere|at\\s+all|of\\s+any\\s+kind))?`]);
}
/** Shadows against the brand's own shadow. The base's faint 2px lift is below what "no shadows" is about. */
function shadowPromises(text, modes, fails) {
  const seen = modes.filter((m) => Array.isArray(m.tokens['shadow.shadow-lift']?.value)).map((m) => ({ m, list: m.tokens['shadow.shadow-lift'].value.filter((s) => (s.color?.alpha ?? 1) > 0.01) }));
  if (!seen.length) return;
  const show = (l) => (l.length ? l.map((s) => `${px(s.offsetX)}px ${px(s.offsetY)}px ${px(s.blur)}px at ${Math.round((s.color?.alpha ?? 1) * 100)}%`).join(' and ') : 'none'), is = (l) => `its shadow.shadow-lift is ${show(l.list)} in ${l.m.id}`;
  const none = [...noneOf(text).filter((m) => /shadow/i.test(m[0])), ...plain(text, ['shadowless', 'shadow-free'])][0];
  const strong = none && seen.find(({ list }) => list.some((s) => (s.color?.alpha ?? 1) >= 0.08 || px(s.blur) + Math.abs(px(s.offsetY)) + Math.abs(px(s.offsetX)) > 6));
  if (strong) return void fails(none[0], is(strong));
  const m = none ? null : plain(text, ['(?<kind>soft|gentle|diffuse|deep|heavy|hard|offset|hard\\s+offset)(?:\\s+(?:drop|black))?\\s+shadows?', 'shadows\\s+(?:are|stay)\\s+(?<kind>soft|gentle|diffuse|deep|hard)'])[0];
  if (!m) return;
  const hard = /hard|offset/i.test(m.groups?.kind), drawn = seen.filter(({ list }) => list.length);
  // A dark mode often has none; one mode that draws it is enough.
  if (!drawn.length) return void fails(m[0], is(seen[0]));
  const off = drawn.filter(({ list }) => (hard ? list.every((s) => px(s.blur) > 6) : /soft|gentle|diffuse/i.test(m.groups?.kind) && list.every((s) => px(s.blur) === 0 && (s.color?.alpha ?? 1) >= 0.15)));
  if (off.length === drawn.length) fails(m[0], is(off[0]));
}

/** Room, rows and rules against the tokens that draw them: "compact card padding", "dense tables", "no dividers", "rules 3px thick", "black rules". */
function roomPromises(text, value, modes, fails) {
  const size = (name) => { const v = value(name); return v?.unit ? px(v) : undefined; };
  const small = '(?:compact|tight|dense|snug|small)', wide = '(?:roomy|generous|airy|spacious|ample|loose)';
  const hold = (forms, name, ok) => { const m = plain(text, forms)[0], v = size(name); if (m && v !== undefined && !ok(v, m)) fails(m[0], `its ${name} is ${v}px`); };
  // 24px is the base's own card: a compact card is under it, a roomy one over it, and "generous" may be said of it. 12px is the base's own row and cell, and either word may be said of it.
  hold([`${small}\\s+(?:card|panel)\\s+padding`, '(?:card|panel)\\s+padding\\s+is\\s+(?:compact|tight|snug)', '(?:compact|tightly\\s+padded)\\s+cards'], 'kit.card-padding', (v) => v < 24);
  hold([`(?<wide>${wide})\\s+(?:card|panel)\\s+padding`, '(?:card|panel)\\s+padding\\s+is\\s+(?<wide>roomy|generous|ample)', '(?<wide>roomy|spacious)\\s+cards'], 'kit.card-padding', (v, m) => v > 24 || (v === 24 && /generous|ample|loose/i.test(m.groups?.wide)));
  hold(['(\\d+)px\\s+(?:card|panel)\\s+padding', '(?:card|panel)\\s+padding\\s+(?:of|is|at)\\s+(\\d+)px', 'cards\\s+(?:have|get|with)\\s+(\\d+)px\\s+(?:of\\s+)?padding'], 'kit.card-padding', (v, m) => v === Number(m[1]));
  hold([`(?:compact|tight|dense)\\s+(?:data\\s+)?tables?`], 'kit.table-cell-pad', (v) => v < 16);
  hold([`(?:roomy|airy|spacious|loose)\\s+(?:data\\s+)?tables?`], 'kit.table-cell-pad', (v) => v > 8);
  hold(['(?:compact|tight|dense)\\s+(?:list\\s+)?rows'], 'kit.row-pad', (v) => v < 16);
  hold(['(?:roomy|airy|spacious|tall|loose)\\s+(?:list\\s+)?rows'], 'kit.row-pad', (v) => v > 8);
  // A layout is dense or airy as a whole: only every measure at the other end breaks the word.
  const [card, gap, section] = ['kit.card-padding', 'kit.layout-gap', 'kit.layout-section-gap'].map(size), layout = '(?:layouts?|spacing)';
  if (![card, gap, section].includes(undefined)) {
    const is = `its kit.card-padding, layout-gap and layout-section-gap are ${card}px, ${gap}px and ${section}px`, m = plain(text, [`(?<small>${small})\\s+${layout}`, `${wide}\\s+(?:${layout}|whitespace|white\\s+space)`])[0];
    if (m && (m.groups?.small ? card >= 32 && gap >= 24 && section >= 72 : card <= 16 && gap <= 12 && section <= 32)) fails(m[0], is);
  }
  // Rules. The divider between rows and the rule between regions are each their own token; "no borders" is broken only by a heavy one, since every
  // field keeps its outline.
  const line = size('border.line-width'), row = size('kit.row-rule'), region = size('kit.layout-rule');
  const bare = noneOf(text).find((m) => /divider|\b(?:rules|lines)\b/i.test(m[0])) ?? plain(text, ['no\\s+(?:rules|lines|hairlines|dividers)\\s+between\\s+(?:the\\s+)?rows'])[0];
  // "No rules" alone may be an attitude.
  if (bare && !/^(?:no|zero|without)\s+rules$/i.test(bare[0]) && row > 0) fails(bare[0], `its kit.row-rule is ${row}px`);
  else if (bare && !/^(?:no|zero|without)\s+rules$|between/i.test(bare[0]) && region > 0) fails(bare[0], `its kit.layout-rule is ${region}px`);
  const edges = noneOf(text).find((m) => /\bborders\b/i.test(m[0]));
  if (edges && line >= 2) fails(edges[0], `its border.line-width is ${line}px`);
  const ruled = plain(text, ['ruled\\s+(?:rows|tables|lists)', '(?<thin>(?:thin|fine|hairline)\\s+)?(?:rules|lines|hairlines|dividers)\\s+between\\s+(?:the\\s+)?rows'])[0];
  if (ruled && (row === 0 || (ruled.groups?.thin && row > 1.5))) fails(ruled[0], `its kit.row-rule is ${row}px`);
  const parted = plain(text, ['(?<thin>(?:thin|fine|hairline)\\s+)?(?:rules|lines|hairlines|dividers)\\s+between\\s+(?:the\\s+)?(?:regions|sections|panes)'])[0];
  if (parted && (region === 0 || (parted.groups?.thin && region > 1.5))) fails(parted[0], `its kit.layout-rule is ${region}px`);
  const lines = '(?:rules|lines|borders)', tint = '(?:(?:solid|black|dark|white|gr[ae]y)\\s+)*';
  const wides = plain(text, [`${lines}\\s+(?:(?:are|at|of)\\s+)?(?:a\\s+)?(\\d+(?:\\.\\d+)?)px(?:\\s+(?:thick|wide))?`, `(\\d+(?:\\.\\d+)?)px-(?:thick|wide)\\s+${tint}${lines}`, `(\\d+(?:\\.\\d+)?)px\\s+(?:solid\\s+)?(?:(?:black|dark|white|gr[ae]y)\\s+)?outlines`]);
  const width = (m) => Number([...m].slice(1).find(Boolean));
  if (line !== undefined && wides.length && !wides.some((m) => width(m) === line) && !new RegExp(`(?<![\\d.])${line}px\\s+(?:\\w+\\s+){0,2}${lines}`, 'i').test(text)) fails(wides[0][0], `its border.line-width is ${line}px`);
  const heavy = plain(text, [`(?:bold|fat|massive)\\s+${tint}${lines}`, `${lines}\\s+(?:are|stay)\\s+(?:heavy|thick)`])[0], fine = plain(text, [`${lines}\\s+(?:are|stay)\\s+(?:thin|fine|hairlines?)`])[0];
  if (heavy && !fine && line < 2) fails(heavy[0], `its border.line-width is ${line}px`);
  if (fine && !heavy && line > 1.5) fails(fine[0], `its border.line-width is ${line}px`);
  // Black rules are black in the light mode; a dark mode turns them over. A see-through black is a gray, and its own ink still reads black.
  const black = plain(text, [`(?:(?:thick|thin|heavy|bold|solid|\\d+px)\\s+)*black\\s+(?:(?:thick|thin|heavy|solid|\\d+px)\\s+)*${lines}`])[0];
  const inks = black ? inMode(modes, 'light').map((m) => ({ m, l: (line >= 2 ? ['line'] : ['line', 'line-strong']).map((r) => m.tokens[`color.${r}`]?.value).filter(Boolean) })).filter((x) => x.l.length) : [];
  const off = inks.filter(({ l }) => l.every((c) => { const lch = colorOklch(c); return lch && (lch[0] > 0.45 || lch[1] > 0.08); }));
  if (off.length && off.length === inks.length) fails(black[0], `its color.line is ${off[0].l[0].hex ?? 'a color'} in ${off[0].m.id}`);
  // Icons: filled or not. Their stroke is in units of a 24 grid, so a px said of it may be the drawn one.
  const fill = value('kit.icon-fill'), duo = plain(text, ['(?<two>duotone)\\s+icons', '(?:outline|outlined|line)\\s+icons'])[0];
  if (duo && typeof fill === 'number' && (duo.groups?.two ? fill === 0 : fill >= 0.1)) fails(duo[0], `its kit.icon-fill is ${fill}`);
}

/** Every promise above, on every mode. `known` is what describedGate has already found, so that one broken value is one line. */
export function promisesGate(description, modes, brand, known = []) {
  const text = promised(description), bad = [];
  if (!modes.length) return bad;
  const told = (token) => [...known, ...bad].some((l) => l.includes(token));
  const fail = (says, is) => {
    const line = `not as described: brand ${brand} says ${JSON.stringify(says)}, and ${is}; put the value back, or rewrite $description in its brand.tokens.json`;
    if (!bad.includes(line)) bad.push(line);
    return true;
  };
  if (!told('its color.page is')) groundPromises(text, modes, fail);
  shadowPromises(text, modes, fail);
  // Shape and type are the same in every mode, unless a mode sets its own: each different set of values is read once.
  const shape = (m) => JSON.stringify(Object.entries(m.tokens).filter(([k]) => /^(?:kit|radius|border|font)\./.test(k)).map(([k, v]) => [k, v?.value]));
  for (const m of modes.filter((x, i) => modes.findIndex((y) => shape(y) === shape(x)) === i)) {
    const value = (name) => m.tokens[name]?.value;
    if (!known.some((l) => /its corners are/.test(l))) cornerPromises(text, value, fail);
    else cornerPromises(text, (name) => (/radius-(?:panel|control)$/.test(name) ? undefined : value(name)), fail);
    typePromises(text, value, fail, modes);
    roomPromises(text, (name) => (name === 'border.line-width' && known.some((l) => /its border\.line-width is/.test(l)) ? undefined : value(name)), modes, fail);
  }
  if (![...known, ...bad].some((l) => /color\.accent is/.test(l))) accentPromises(text, modes, fail, !known.length && !bad.length);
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
// The third block is the furniture of any site or dashboard; words that can draw an origin (number, column, strip, time, date, left, thin) stay out.
const ANY = new Set((`a an the that this these those with without from into in on of to for at by and or but as its it is are be has have than their them they which where when while only not no one two each every all any more most less
there here other others some same consistent consistently clean clear clearly simple simply modern friendly easy nice plain subtle good great primary secondary main brand branded product site app website page pages screen screens view views layout grid section sections
content text body copy type title titles heading headings label labels card cards panel panels box boxes button buttons action actions link links item items row rows list lists icon icons field fields form forms table tables menu
color colors colour colours accent white black blue green red purple gray grey light dark space spacing spaced whitespace padding margin margins room roomy plenty generous comfortable tight gap gaps
corner corners radius rounded round border borders shadow shadows soft line lines size sizes large larger largest big bigger small smaller bold bolder heavy heavier weight weights
use uses used using sit sits set sets put look looks looking stay stays keep keeps stand stands out filled fill fills change changes hover focus around between below above under over throughout across everywhere always
read readable reading legible hierarchy consistency contrast well also very state states user users
hero headline headlines feature features benefit benefits testimonial testimonials customer customers quote quotes pricing cta tile tiles stat stats metric metrics kpi kpis dashboard chart charts overview summary
filter filters search bar toolbar sidebar navigation nav badge badges pill pills avatar avatars status modal dialog banner toast footer header tooltip dropdown input inputs
centered centred short important quick quickly easily people team teams our your you we they can show shows shown highlight highlights help helps make makes find finds see sees three four`).split(/\s+/));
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
