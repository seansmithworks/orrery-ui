// A brand is what its own files say it is. $description in brand.tokens.json names colors, corners and line weights, and signature.json names
// the reference its moves come from; these gates read those words against the values, so a bad merge or a half-done refresh shows.
// Only words with one plain reading are read, and silence is the answer to any doubt: a mood ("soft", "loud"), a font's name, a color with a use
// ("blue links", "green means paid", "red for status only") and all that follows "no", "not" or "avoid" up to the next full stop or semicolon is
// left alone. What else is read, and only of a description in the list form, stands under PROMISES below. The way out is to make the two agree: put
// the value back, or rewrite the description. Run by tokens/check.mjs. Every function returns failure lines.
import { colorOklch, contrastRatio } from './checks.mjs';
import { readClasses } from './round.mjs';

// Hue ranges in OKLCH, wide on purpose: a word covers every shade a person would call by it. `PALE` words are met by a tint, or by a shade near black.
const HUES = {
  red: [5, 45], crimson: [0, 40], scarlet: [15, 50], brick: [15, 60], terracotta: [20, 70], rust: [20, 70], copper: [30, 80], orange: [35, 80],
  amber: [45, 100], coral: [10, 50], gold: [65, 110], yellow: [60, 120], lime: [105, 145], green: [120, 185], emerald: [135, 180], teal: [170, 225],
  turquoise: [170, 230], petrol: [180, 245], cyan: [180, 240], blue: [195, 285], indigo: [255, 305], violet: [270, 330],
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

// How a description in the list form opens: "Brand <name> (<what it is for>), from a <reference>: ", the bracket and the reference each left out or
// not. A reference stands only after the bracket and holds no full stop, colon or semicolon. It says where the look comes from and promises nothing.
const HEAD = /^(\s*Brand [\w-]+(?: [\w-]+)?(?:\s*\([^()]*\))?)(?:(?<=\)), from an? [^:;.]+)?:\s+/;
/** The description without its reference: "from a yellow page" colors nothing, and "from a flag chart" does not make the list about charts. */
const unreferenced = (description) => String(description).replace(HEAD, '$1: ');

/** The part of the text `at` stands in, from one full stop, semicolon or colon to the next, and where in it. */
const clause = (text, at) => {
  const from = Math.max(...['.', ';', ':', '('].map((c) => text.lastIndexOf(c, at - 1))) + 1, rest = text.slice(from), end = rest.search(/[.;)](?!\d)/);
  // What a colon or a bracket opens belongs to the noun before it: "status colors: green, amber, red", "charts (teal to orange)". Not to the
  // opening words that only say whose description it is: "Brand atlas (charts and maps): violet accent".
  const start = (HEAD.exec(text) ?? /^\s*(?:Brand\b[^:]*|[A-Z]\w*\s*\([^)]*\))\s*:/.exec(text))?.[0].length ?? 0;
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
  const text = unreferenced(description), out = [];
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
  const text = unreferenced(description), t = modes[0]?.tokens ?? {};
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

// PROMISES. What a description says of the page, the corners, the type, the shadows, the room and the rules is read from one form only, the one the
// brands here are written in: HEAD above ("Brand <name> (<what it is for>), from a <reference>:") and then a list of short phrases, parted by semicolons or full stops into items and
// by commas, "and", "with" or "over" into parts. A part is judged when the whole of it is one of the phrases below, every other part of its item is
// a phrase of the same kind in known words, and no other part speaks of the same thing. All else, and all free prose, is left alone.
const DARK = 'black near-black off-black charcoal graphite midnight dark inky'.split(' '), LIGHT = 'white off-white light pale cream ivory linen parchment ecru eggshell'.split(' ');
const NEUTRAL = '(?:gr[ae]ys?|graphite|charcoal|slate|stone|neutrals?)', GROUNDS = '(?:pages?|ground|background|canvas|paper)';
const WEIGHTS = { thin: [0, 300], light: [0, 400], regular: [400, 500], medium: [400, 600], semibold: [500, 700], bold: [600, 900], heavy: [600, 1000], 'extra-bold': [700, 1000] };
const FACES = { serif: 'serif', 'slab-serif': 'serif', slab: 'serif', sans: 'sans-serif', 'sans-serif': 'sans-serif', mono: 'monospace', monospace: 'monospace', monospaced: 'monospace' };
const TITLE = /^(?:titles?|headlines?|headings?|display(?: type)?)$/, BODY = /^(?:body|text|body text)$/, LABEL = /^labels?$/;
// The words a list of looks is made of. A part in other words ("no fees", "high noon", "warm oak") may be about anything, and silences its item.
const TONES = new Set([...Object.keys({ ...HUES, ...PALE }), ...DARK, ...LIGHT, ...'very warm cool cold neutral soft quiet loud bright vivid muted dusty pastel powder faint deep pure plain clean stark solid flat signal bank ink sky ice gray grey silver bone chalk ash fog oat slate stone paper'.split(' ')]);
const KNOWN = new Set([...TONES, ...Object.keys({ ...WEIGHTS, ...FACES }), ...(`a an the one two single no zero nothing everything all fully softly link grays greys
tiny tight small snug compact dense medium moderate large big generous roomy airy spacious ample wide tall loose narrow condensed extended oversized fine hairline hairlines thick chunky crisp hard sharp square square-ish squarish
near-square round rounded pill offset drop gentle diffuse outline outlined filled duotone tabular uppercase lowercase monochrome grayscale greyscale shadowless borderless ruled system throughout everywhere anywhere between in at set for equals matches mode modes both
page pages ground background canvas neutrals accent accents color type titles title headlines headline headings heading labels label figures numerals numbers display text body corners corner radii radius edges rules lines borders dividers divider outlines
shadows shadow gradients padding spacing card cards panel panels buttons fields controls rows row tables table chips switches radios toggles icons links weight weights look layout`).split(/\s+/)]);
const known = (word) => { const w = word.toLowerCase(); return KNOWN.has(w) || /^\d+(?:\.\d+)?px$/.test(w) || (/^(?!(?:non|semi|half|not|un|anti|quasi)-)[a-z]+-/.test(w) && KNOWN.has(w.split('-').pop())); };
/** A phrase in known words; an accent or an ink may be of a color this has no word for ("oxblood accent", "electric blue accent"), and a look has a name. */
const plainWords = (part) => { const words = part.split(/\s+/), odd = words.filter((w) => !known(w)); return !odd.length || (odd.length === 1 && /^[a-z-]+$/.test(odd[0]) && /^(?:accents?|ink)$/.test(words.at(-1))) || /^the (?:[\w-]+ ){0,2}look$/.test(part); };

const FAMILY = '(?<family>\\p{Lu}[\\p{L}\\d]*(?: (?:\\p{Lu}[\\p{L}\\d]*|\\d+))*)', any = (o) => Object.keys(o).sort((a, b) => b.length - a.length).join('|');
const PART = '(?:titles|headlines|headings|display type|display|body text|body|text|labels|figures|numerals)', PARTS = `(?<parts>${PART}(?: and ${PART})?)`;
const FACE = `(?:${FAMILY}|(?<face>${any(FACES)}))`, WEIGHT = `(?<weight>${any(WEIGHTS)}|[1-9]00)(?:-weight)?`, SIZED = '(?:(?:big|large|oversized|small|tight|condensed|quiet|plain) )?';
const TYPE = [
  `(?:${WEIGHT} )?${SIZED}${FACE} ${PARTS}`, `(?!medium )${WEIGHT} ${SIZED}${PARTS}`, `${PARTS} (?:set )?in (?:an? )?${FACE}`, `${FACE} for (?:the )?${PARTS}`, `${FACE} (?<all>throughout|everywhere)`,
  `${FAMILY} (?<all>at) ${WEIGHT} (?<parts>title|label) weights?`, `${WEIGHT} (?<parts>title|label) weights?`, FAMILY,
].map((s) => new RegExp(`^${s}$`, 'u'));
// "Swiss titles" and "Art Deco headlines" are a manner, not a font: a name counts when it is a listed family, a common one, or ends as fonts' names do.
const COMMON = 'Alegreya Arial Avenir Barlow Bodoni Cabin Cascadia Calibri Caslon Caveat Didot Exo Fira Futura Garamond Georgia Gilroy Graphik Heebo Helvetica Inconsolata Josefin Lato Menlo Montserrat Mulish Neuton Oxygen Palatino Proxima Quattrocento Raleway Roboto Rubik Sora Söhne Syne Tahoma Tiempos Times Ubuntu Univers Verdana Vollkorn'.split(' ');
const FAMILIES = Object.values(readClasses().type).flatMap((c) => c.families);
const isFamily = (name) => !/^(?:System|Swiss|Geometric|Humanist|Modern|Classic|Neutral|Industrial) /.test(name) && (COMMON.includes(name.split(' ')[0]) || FAMILIES.some((f) => ` ${f} `.includes(` ${name} `) || name.startsWith(`${f} `)) || / (?:Sans|Serif|Mono|Grotesk|Grotesque|Slab)(?: \d+)?$/.test(name));
const typed = (part) => { for (const re of TYPE) { const m = re.exec(part); if (m && (!m.groups.family || isFamily(m.groups.family))) return { face: undefined, family: undefined, weight: undefined, ...m.groups, parts: m.groups.parts?.split(' and ') ?? [] }; } return null; };
const FIXED = /^(?:the )?(?:(?:fixed|permanently)[ -](dark|light)|(dark|light)[ -]only)(?: look(?: of \S+)?)?$/;
const SHAPES = { cards: 'radius.radius-panel', panels: 'radius.radius-panel', buttons: 'radius.radius-control', fields: 'radius.radius-control', controls: 'radius.radius-control', chips: 'kit.radius-chip', switches: 'radius.radius-round', radios: 'radius.radius-round', toggles: 'radius.radius-round' };
const SHAPED = new RegExp(`^(?<how>square|sharp|round|rounded|pill|pill-shaped|fully rounded) (?<a>${any(SHAPES)})(?: and (?<b>${any(SHAPES)}))?$`);

/** The parts of a description in the list form, [{ text, type, read }]: `type` is what a part says of the type, `read` is true when its whole item is in known words. */
function listed(description) {
  const text = String(description), head = HEAD.exec(text);
  if (!head) return [];
  return text.slice(head[0].length).split(/[.;](?=\s|$)/).flatMap((item) => {
    // "No gradients, shadows or glows" is three. "Warm paper" and "Bold titles" open a sentence; "Red Hat Display" is a name.
    const opened = item.trim().replace(/^\p{Lu}[\p{L}-]*(?! \p{Lu})/u, (w) => (known(w) ? w.toLowerCase() : w)).replace(/^no ([^,]+(?:, [^,]+)*),? or ([^,]+)$/, (_, a, b) => [...a.split(', '), b].map((x) => `no ${x}`).join(', '));
    const parts = opened.split(/,\s*(?:and\s+)?/).filter(Boolean).flatMap((p) => (typed(p) || SHAPED.test(p) ? [p] : p.split(/\s+(?:and|with|over)\s+|(?<=\b(?:ink|type|text)) on (?=[a-z -]+ (?:paper|page|ground)$)/)));
    // "Black and yellow pages": the first color is the page's too.
    const shared = new RegExp(`(?:^|[\\s-])(?:${any({ ...HUES, ...PALE })}|${[...DARK, ...LIGHT].join('|')}|gr[ae]y) (?:and|over) [^,]*(?:${GROUNDS}|s)(?:,|$)`).test(opened);
    const read = !shared && !/[:()]/.test(opened) && parts.every((p) => typed(p) || FIXED.test(p) || SHAPED.test(p) || plainWords(p));
    return parts.map((p) => ({ text: p, type: typed(p), read }));
  });
}

const among = ([from, to], h, slack = 0) => [h, h + 360].some((x) => x >= from - slack && x <= to + slack);
const lchOf = (mode, role) => { const c = mode.tokens[`color.${role}`]?.value; return c && colorOklch(c); };
const colorsIn = (part) => (part.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => Object.hasOwn(HUES, w) || Object.hasOwn(PALE, w));
const tinted = (word, [, c, h], least = PALE_CHROMA) => c >= least && among(HUES[word] ?? PALE[word], h, 10);
// Warm is orange to yellow, cool is green to blue; a neutral fainter than this has no temperature a person would name. A warm brand's dark page is
// often the usual blue-black, so warm is judged on light pages alone.
const against = (temperature, [l, c, h]) => c >= 0.005 && (temperature === 'warm' ? l > 0.5 && among([160, 285], h) : among([15, 115], h));
/** The modes a word for light or dark is about: a brand's only mode, else the one of that name. */
const inMode = (modes, name) => (modes.length === 1 ? modes : modes.filter((m) => m.id === name));

/** True when a page [l, c, h] is what the words of a ground ask, false when it plainly is not. */
function isGround(words, page) {
  const has = (list) => words.some((w) => list.includes(w)), hues = words.filter((w) => colorsIn(w).length), [l, c] = page;
  if (has(DARK) && l > (words.includes('black') || words.includes('near-black') ? 0.3 : 0.5)) return false;
  if (has(LIGHT) && l < (words.includes('white') ? 0.88 : 0.8)) return false;
  if (words.includes('white') && words.every((w) => /^(?:white|pure|plain|clean|stark|bright|solid|flat|light)$/.test(w)) && !words.tinted && c > 0.025) return false;
  if (has(['gray', 'grey']) && !hues.length && (c > 0.04 || l > 0.995)) return false;
  if (words.includes('warm') || words.includes('cool')) { if (against(words.includes('warm') ? 'warm' : 'cool', page)) return false; }
  // "Navy ground" is a color, "blue-white page" the faintest tint of one.
  return hues.length !== 1 || tinted(hues[0], page, (hues[0] in HUES || hues[0] === 'navy') && !has(LIGHT) ? 0.008 : PALE_CHROMA);
}

/** What the list says of the colors: the page, a neutral on its own, the accent, "monochrome" and "fixed dark". */
function colorPromises(parts, modes, fails) {
  const roles = (names) => modes.every((m) => names.every((n) => m.tokens[`color.${n}`]?.value !== undefined));
  const shown = (seen, role) => `its color.${role} is ${seen.map((m) => `${m.tokens[`color.${role}`]?.value.hex ?? 'a color'} in ${m.id}`).join(', ')}`;
  const wrong = (part, seen, role, ok) => { const off = seen.filter((m) => { const lch = lchOf(m, role); return lch && !ok(lch, m); }); if (off.length) fails(part.text, shown(off, role), `color.${role}`); return off.length > 0; };
  const besides = (part, re) => parts.some((p) => p !== part && re.test(p.text));
  const PAGE = new RegExp(`^(?:an? )?(?<tones>[a-z][a-z -]*?) (?<noun>${GROUNDS})(?: in (?<mode>light|dark|both)(?: modes?)?)?$`), BARE = /^(?<tones>[a-z][a-z -]*?) in (?<mode>light|dark)(?: mode)?$/;
  const spoken = new RegExp(`\\b${GROUNDS}\\b|\\b(?:mode|theme|night|day)s?\\b`, 'i');

  const pages = parts.map((part) => ({ part, m: PAGE.exec(part.text) })).filter((x) => x.m);
  // "White page in light mode, black in dark mode": the second half has no noun of its own.
  if (pages.length === 1 && pages[0].m.groups.mode) { const part = parts[parts.indexOf(pages[0].part) + 1], m = part && BARE.exec(part.text); if (m && m.groups.mode !== pages[0].m.groups.mode) pages.push({ part, m }); }
  const alone = !parts.some((p) => spoken.test(p.text) && !pages.some((x) => x.part === p)) && (pages.length === 1 || pages.every(({ m }, i) => m.groups.mode && pages.findIndex((x) => x.m.groups.mode === m.groups.mode) === i));
  for (const { part, m } of alone ? pages : []) {
    // "Aqua-white" is a white; "near-black" is one word.
    const words = m.groups.tones.split(' ').flatMap((w) => (KNOWN.has(w) ? [w] : [...w.split('-').slice(0, -1).filter((x) => TONES.has(x)), w.split('-').pop()]));
    const dark = words.some((w) => DARK.includes(w)), light = words.some((w) => LIGHT.includes(w)) || (m.groups.noun === 'paper' && /^(?:warm|cool)$/.test(m.groups.tones)), hues = words.filter((w) => colorsIn(w).length);
    if (!part.read || !words.every((w) => TONES.has(w)) || (dark && light) || hues.length > 1 || (words.includes('warm') && words.includes('cool')) || !words.some((w) => dark || light || hues.length || /^(?:gr[ae]y|warm|cool)$/.test(w))) continue;
    if (light) words.push('light');
    words.tinted = /-white\b/.test(m.groups.tones);
    const { mode } = m.groups, day = light || /gr[ae]y/.test(m.groups.tones) || (hues[0] in PALE && !/navy|brown|olive/.test(hues[0]));
    const seen = mode === 'both' ? modes : mode ? inMode(modes, mode) : dark ? inMode(modes, 'dark') : day ? inMode(modes, 'light') : modes;
    // With no mode named, a strong color may be the page of either.
    if (!roles(['page'])) fails.missing('color.page');
    else if (mode || !seen.some((x) => { const lch = lchOf(x, 'page'); return !lch || isGround(words, lch); })) wrong(part, seen, 'page', (lch) => isGround(words, lch));
  }

  for (const part of parts.filter((p) => p.read)) {
    const fixed = FIXED.exec(part.text), tone = new RegExp(`^(?:(?<temperature>warm|cool) (?:[a-z]+-)?${NEUTRAL}(?: neutrals)?|(?<hue>${any({ ...HUES, ...PALE })})-white)$`).exec(part.text);
    if (fixed && !besides(part, new RegExp(`\\b${(fixed[1] ?? fixed[2]) === 'dark' ? 'light' : 'dark'} (?:mode|theme|page|ground)|\\bboth\\b`))) {
      if (!roles(['page'])) fails.missing('color.page');
      // "Light only" may just say that there is one mode, whatever its color.
      else if (!(modes.length === 1 && modes[0].id === fixed[2])) wrong(part, modes, 'page', ([l]) => ((fixed[1] ?? fixed[2]) === 'dark' ? l <= 0.5 : l >= 0.8));
    }
    // A neutral on its own is the page's and its layers', when no other part names a ground, a panel or a temperature, or the color found there.
    if (tone && !besides(part, new RegExp(`(?:${GROUNDS}|(?<!^white )(?:cards|panels))$|\\b(?:warm|cool|cold)\\b`))) {
      const { temperature, hue } = tone.groups, named = parts.filter((p) => p !== part && !/ (?:accents?|links?)$/.test(p.text)).flatMap((p) => colorsIn(p.text)), told = (lch) => named.some((w) => lch[1] >= PALE_CHROMA && among(HUES[w] ?? PALE[w], lch[2]));
      const holds = (lch) => tinted(hue, lch), layers = ['layer-1', 'layer-2'];
      for (const n of ['page', ...layers]) if (!roles([n])) fails.missing(`color.${n}`);
      if (temperature) ['page', ...layers].some((role) => wrong(part, /charcoal/.test(part.text) ? inMode(modes, 'dark') : modes, role, (lch) => !against(temperature, lch) || told(lch)));
      // "Lilac-white": the light page holds the tint, or a layer on a plain white page does.
      // On a dark page the cream-white is the ink.
      else wrong(part, inMode(modes, 'light'), 'page', (lch, m) => lch[0] <= 0.5 || holds(lch) || told(lch) || (lch[1] < 0.005 && layers.some((r) => lchOf(m, r) && holds(lchOf(m, r)))));
    }
    if (/^(?:the )?accent (?:equals|matches) (?:the )?(?:text|ink)$/.test(part.text) && !besides(part, /\baccents?\b/)) {
      if (!roles(['accent', 'text'])) fails.missing('color.accent', 'color.text');
      else wrong(part, modes, 'accent', ([l, c], m) => { const text = lchOf(m, 'text'); return !text || (Math.abs(l - text[0]) <= 0.05 && Math.abs(c - text[1]) <= 0.03); });
    }
    const link = new RegExp(`^link (${any(HUES)})$`).exec(part.text);
    if (link && !besides(part, /\baccents?\b|\blinks?\b/)) {
      if (!roles(['accent'])) fails.missing('color.accent'); else wrong(part, inMode(modes, 'light'), 'accent', (lch) => tinted(link[1], lch));
    }
    if (/^(?:an? |one )?(?:black|white|gr[ae]y) accent$/.test(part.text) && !besides(part, /\baccents?\b/)) {
      if (!roles(['accent'])) fails.missing('color.accent'); else wrong(part, modes, 'accent', ([, c]) => c <= 0.06);
    }
    // One color anywhere in the description, or a phrase this cannot read, may be what breaks the monochrome on purpose.
    if (/^(?:strictly |fully )?(?:monochrome|gr[ae]yscale)$/.test(part.text) && parts.every((p) => p.read && !colorsIn(p.text).length && (!/\b(?:accents?|links?|buttons|ink)\b/.test(p.text) || /^(?:the )?accent (?:equals|matches)|^no accent/.test(p.text)))) {
      for (const n of ['accent', 'text', 'page']) if (!roles([n])) fails.missing(`color.${n}`);
      // One hue in many shades is monochrome too: the text then carries it.
      const hued = (m, [, c, h]) => { const text = lchOf(m, 'text'); return c > 0.03 && text?.[1] > 0.02 && Math.abs(((h - text[2] + 540) % 360) - 180) < 40; };
      if (!wrong(part, modes, 'accent', (lch, m) => lch[1] <= 0.05 || hued(m, lch))) wrong(part, modes, 'page', (lch, m) => lch[1] <= 0.08 || hued(m, lch));
    }
  }
}

const letters = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/([ou])e/g, '$1').replace(/[^a-z\d]/g, '');
/** What the list says of the type. A role given two faces or two weights, or spoken of in a part that is not read, is left alone. */
function typePromises(parts, value, fails, night) {
  const said = [];
  for (const { text, type, read } of parts) {
    const roles = type?.parts.map((p) => (TITLE.test(p) ? 'title' : BODY.test(p) ? 'body' : LABEL.test(p) ? 'label' : 'figure')) ?? [];
    if (!type) { if (/\b(?:titles?|headlines?|headings?|type)\b/i.test(text)) said.push({ role: 'title', face: '?', weight: '?' }); if (/\b(?:body|text|type)\b/i.test(text)) said.push({ role: 'body', face: '?', weight: '?' }); continue; }
    // "Plus Jakarta Sans at heavy title weights" is the face of everything and the weight of the titles.
    const faced = type.all ? ['title', 'body'] : roles.length ? roles : ['any'];
    for (const role of new Set([...faced, ...roles])) said.push({ text, read, role, ...(faced.includes(role) ? { face: type.family ?? type.face, family: type.family } : {}), weight: roles.includes(role) ? type.weight : undefined, display: type.parts.some((p) => p.startsWith('display')) });
  }
  const only = (s, key) => s.role === 'any' || said.filter((x) => x.role === s.role && x[key]).length === 1;
  const stack = (name) => [value(name)].flat().filter((f) => typeof f === 'string'), first = (names) => names.map((n) => `${n} is ${JSON.stringify(stack(n)[0])}`).join(', its ');
  for (const s of said.filter((x) => x.read)) {
    const tokens = { title: ['kit.font-display'], body: ['font.sans'] }[s.role] ?? ['font.sans', 'kit.font-display', 'font.mono'];
    // Labels and figures have no face token of their own: only a mono named for the figures has one place to be.
    const placed = ['title', 'body', 'any'].includes(s.role) || (s.role === 'figure' && / (?:Mono|Code)$/.test(s.family ?? ''));
    if (s.face && placed && only(s, 'face') && !fails.missing(...tokens.filter((n) => !stack(n).length))) {
      // A brand with a display face of its own keeps it in font.display too.
      const names = s.display && stack('font.display').length ? [...tokens, 'font.display'] : tokens;
      // "Inter Bold" is Inter; "Archivo Black" may be a cut of Archivo.
      const asked = [s.face, s.face.replace(/ (?:Display|Thin|Light|Regular|Medium|Semi ?[Bb]old|Bold|Heavy|Black)$/, '')].map(letters);
      // A font the description names for itself keeps no other's promise: in "Archivo Black over Archivo", Archivo Black is not Archivo.
      const others = said.filter((x) => x.family && x.family !== s.family).map((x) => letters(x.family));
      const draws = (n) => stack(n).some((f) => !others.includes(letters(f)) && asked.some((a) => letters(f).includes(a))), generic = (n) => stack(n).at(-1), apart = (n) => ['serif', 'sans-serif', 'monospace'].includes(generic(n)) && generic(n) !== FACES[s.face];
      if (s.family ? (tokens.length > 1 ? !names.some(draws) : !names.every(draws)) : names.some(apart)) fails(s.text, `its ${first(names)}${s.family ? '' : ` with the fallback ${generic(names[0])}`}`, names[0]);
    }
    const token = { title: 'kit.weight-title', label: 'kit.weight-label', figure: 'kit.figure-weight' }[s.role], w = token && value(token), [least, most] = WEIGHTS[s.weight] ?? [Number(s.weight), Number(s.weight)];
    if (!token || !s.weight || !only(s, 'weight') || fails.missing(...(w === undefined ? [token] : []))) continue;
    // "Light titles" on a dark page is a color. A display face of its own may carry its weight in the drawing (Archivo Black at 400).
    if (s.weight === 'light' && (night || parts.some((p) => new RegExp(`\\b(?:${DARK.join('|')}|night|navy)\\b`).test(p.text)))) continue;
    if (w > most || (w < least && !(w === 400 && s.role !== 'label' && letters(stack('kit.font-display')[0]) !== letters(stack('font.sans')[0])))) fails(s.text, `its ${token} is ${w}`, token);
  }
}

// The rest, a phrase to a row: the whole part, the token it speaks of (or tokens, by the part's groups), what another part may not speak of, and what holds.
const SMALL = '(?:compact|tight|dense|snug|small)', WIDE = '(?:roomy|airy|spacious|ample)', RULES = '(?:rules|lines|hairlines|dividers)';
const ROUND = /\b(?:round|rounded|pill|soft|softly|curved|circle\w*)\b/, CORNERS = /\b(?:corners?|radi(?:us|i)|edges|round|rounded)\b/, PADDED = /\bpadding\b|\bcards?$/, LINED = /\b(?:rules?|ruled|lines?|hairlines?|dividers?|borders?)\b/, SHADED = /\bshadows?\b/;
const HELD = [
  [/^nothing round(?:ed)?$/, ['radius.radius-panel', 'radius.radius-control', 'kit.radius-chip'], /\b(?:round|rounded|pill|soft|softly|curved|circle\w*)\b|\dpx (?:corners|radi)/, (v) => v === 0],
  [/^(?:everything (?:is )?square|square everything)$/, ['radius.radius-panel', 'radius.radius-control'], ROUND, (v) => v <= 2],
  [/^(?:moderate|medium) (?:radi(?:us|i)|corners)$/, ['radius.radius-panel'], CORNERS, (v) => v > 4 && v < 20],
  [/^(?:small |tight )?(?:square-ish|squarish|near-square) corners$/, ['radius.radius-panel'], CORNERS, (v) => v <= 6],
  [/^(?:small|tight) (?:rounded )?corners$/, ['radius.radius-panel'], CORNERS, (v) => v <= 10],
  [/^(?:bold|fat) (?:black )?(?:rules|lines|borders)$/, ['border.line-width'], LINED, (v) => v >= 2],
  [new RegExp(`^${SMALL} card padding$`), ['kit.card-padding'], PADDED, (v) => v < 24],
  [new RegExp(`^${WIDE} card padding$`), ['kit.card-padding'], PADDED, (v) => v > 24],
  [/^(\d+)px card padding$/, ['kit.card-padding'], PADDED, (v, m) => v === Number(m[1])],
  [/^(?:compact|tight|dense) tables$/, ['kit.table-cell-pad'], /\btables?\b/, (v) => v < 16],
  [/^(?:compact|tight|dense) rows$/, ['kit.row-pad'], /\brows?\b/, (v) => v < 16],
  [/^(?:roomy|airy|tall) rows$/, ['kit.row-pad'], /\brows?\b/, (v) => v > 8],
  [/^no (?:lines|dividers|row dividers|row lines|row rules)(?: anywhere)?$|^no (?:rules|lines|dividers) between rows$/, ['kit.row-rule'], LINED, (v) => v === 0],
  [new RegExp(`^(?:(?:thin|fine|hairline) )${RULES} between rows$|^hairlines between rows$`), ['kit.row-rule'], /\brows?\b/, (v) => v > 0 && v <= 1.5],
  [new RegExp(`^${RULES} between rows$|^ruled (?:rows|tables)$`), ['kit.row-rule'], /\brows?\b|\btables?\b/, (v) => v > 0],
  [/^(?:duotone|filled) icons$/, ['kit.icon-fill'], /\bicons?\b/, (v) => v > 0],
  [/^(?:outline|outlined|line) icons$/, ['kit.icon-fill'], /\bicons?\b/, (v) => v < 0.5],
  [/^(?:no (?:drop )?shadows(?: anywhere)?|shadowless)$/, ['shadow.shadow-lift'], SHADED, (v, m, modes) => modes.every((l) => l.every((s) => { const size = px(s.blur) + Math.abs(px(s.offsetY)) + Math.abs(px(s.offsetX)); return size === 0 || ((s.color?.alpha ?? 1) < 0.08 && size <= 6); }))],
  // A dark mode often has none; one mode that draws it is enough.
  [/^(?:soft|gentle|diffuse) shadows$/, ['shadow.shadow-lift'], SHADED, (v, m, modes) => modes.some((l) => l.some((s) => px(s.blur) > 0 || (s.color?.alpha ?? 1) < 0.15))],
  [/^hard (?:offset )?shadows$/, ['shadow.shadow-lift'], SHADED, (v, m, modes) => modes.some((l) => l.some((s) => px(s.blur) <= 6))],
];
/** Black rules are black in the light mode; a dark mode turns them over. A see-through black is a gray, and its own ink still reads black. */
const BLACK_RULES = /^(?:(?:thin|thick|heavy|solid|\d+px) )*black (?:(?:thin|thick|heavy|solid|\d+px) )*(?:rules|lines|borders)$/;

/** Every promise above, on every mode. `told` is what describedGate has already found, so that one broken value is one line. */
export function promisesGate(description, modes, brand, told = []) {
  const parts = listed(description), bad = [], gone = new Set();
  if (!modes.length || !parts.some((p) => p.read)) return bad;
  const fails = (says, is, token) => {
    const heard = [...told, ...bad].some((l) => l.includes(`its ${token} is`) || (/radius-(?:panel|control)$/.test(token) && l.includes('its corners are')));
    if (!heard) bad.push(`not as described: brand ${brand} says ${JSON.stringify(says)}, and ${is}; put the value back, or rewrite $description in its brand.tokens.json`);
  };
  fails.missing = (...tokens) => { for (const t of tokens) gone.add(t); return tokens.length > 0; };
  const besides = (part, re) => parts.some((p) => p !== part && re.test(p.text)), show = (v) => (v?.unit ? `${px(v)}px` : String(v));
  colorPromises(parts, modes, fails);
  const night = modes.every((m) => (lchOf(m, 'page')?.[0] ?? 1) <= 0.5);
  for (const m of modes) {
    const value = (name) => m.tokens[name]?.value;
    typePromises(parts, value, fails, night);
    for (const part of parts.filter((p) => p.read)) {
      const shaped = SHAPED.exec(part.text)?.groups;
      for (const noun of shaped ? [shaped.a, shaped.b].filter(Boolean) : []) {
        const v = value(SHAPES[noun]);
        // Buttons and fields share one token: with another word for either, neither is judged.
        const same = Object.keys(SHAPES).filter((n) => SHAPES[n] === SHAPES[noun]).join('|');
        if (besides(part, new RegExp(`\\b(?:${same})\\b(?! padding)`)) || fails.missing(...(v ? [] : [SHAPES[noun]]))) continue;
        if (!(/square|sharp/.test(shaped.how) ? px(v) <= 2 : /pill|fully/.test(shaped.how) ? px(v) >= 12 : px(v) > 0)) fails(part.text, `its ${SHAPES[noun]} is ${show(v)}`, SHAPES[noun]);
      }
      for (const [re, tokens, other, ok] of HELD) {
        const said = re.exec(part.text);
        if (!said || besides(part, other)) continue;
        for (const token of tokens) {
          const v = value(token), lists = token.startsWith('shadow.') && modes.map((x) => [x.tokens[token]?.value ?? []].flat().filter((s) => (s.color?.alpha ?? 1) > 0.01));
          if (fails.missing(...(v === undefined ? [token] : []))) continue;
          if (!ok(v?.unit ? px(v) : v, said, lists)) fails(part.text, `its ${token} is ${lists ? lists.map((l, i) => `${l.map((s) => `${px(s.offsetX)}px ${px(s.offsetY)}px ${px(s.blur)}px at ${Math.round((s.color?.alpha ?? 1) * 100)}%`).join(' and ') || 'none'} in ${modes[i].id}`).join(', ') : show(v)}`, token);
        }
      }
      if (BLACK_RULES.test(part.text) && !besides(part, LINED) && inMode(modes, 'light').includes(m)) {
        const wide = value('border.line-width'), inks = (wide && px(wide) >= 2 ? ['line'] : ['line', 'line-strong']).map((r) => value(`color.${r}`));
        if (!fails.missing(...(inks.includes(undefined) ? ['color.line'] : [])) && inks.map(colorOklch).every((lch) => lch && (lch[0] > 0.45 || lch[1] > 0.08))) fails(part.text, `its color.line is ${inks[0].hex ?? 'a color'} in ${m.id}`, 'color.line');
      }
    }
  }
  if (gone.size) bad.push(`description not checked: brand ${brand} has no ${[...gone].join(', ')}; promisesGate (tokens/lib/described.mjs) reads it`);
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
// The last block is the furniture of any site or dashboard; words that can draw an origin (number, column, strip, time, badge, banner, centered) stay out.
const ANY = new Set((`a an the that this these those with without from into in on of to for at by and or but as its it is are be has have than their them they which where when while only not no one two each every all any more most less
there here other others some same consistent consistently clean clear clearly simple simply modern friendly easy nice plain subtle good great primary secondary main brand branded product site app website page pages screen screens view views layout grid section sections
content text body copy type title titles heading headings label labels card cards panel panels box boxes button buttons action actions link links item items row rows list lists icon icons field fields form forms table tables menu
color colors colour colours accent white black blue green red purple gray grey light dark space spacing spaced whitespace padding margin margins room roomy plenty generous comfortable tight gap gaps
corner corners radius rounded round border borders shadow shadows soft line lines size sizes large larger largest big bigger small smaller bold bolder heavy heavier weight weights
use uses used using sit sits set sets put look looks looking stay stays keep keeps stand stands out filled fill fills change changes hover focus around between below above under over throughout across everywhere always
read readable reading legible hierarchy consistency contrast well also very state states user users
hero headline headlines feature features benefit benefits testimonial testimonials pricing cta tile tiles stat stats metric metrics kpi kpis dashboard overview
filter filters toolbar sidebar navigation nav modal dialog toast tooltip dropdown input inputs`).split(/\s+/));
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
