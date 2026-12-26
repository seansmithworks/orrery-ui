// Does a brand's signature.json draw anything of the thing it says it comes from? originGate reads the moves by what is SEEN (what and see), with
// their names set aside: "Drawer tabs: views switch with a row of text tabs" borrows a word and draws a stock control. It speaks when no move shares
// a word with the origin, read as the whole entry in checks/references.json (its name, what it lends, all its signatures), and one of these holds:
//   1. every move is a stock control or a current fashion and NOTHING ELSE: a control, its usual treatment, and no word left over ("the main button
//      is filled with the accent color"). A line, a dot, a hole, a letter, a color by its name, a word the lists do not know: any one of them
//      ("bubbles with a thick black outline and a point toward whoever wrote them") is something drawn, and the brand passes.
//   2. two moves, in two different words, draw one other thing with a single reading (a cassette's reels and its inlay card), or another entry of
//      references.json; or one move names it twice (a film strip's sprocket holes) and every other move is foreign or stock.
// The rest passes: whether a move belongs is a reader's call. One ordinary word of another trade is no sign, and neither is a material, a fastener
// or a dial (vinyl, neon, stitches, a push pin, a speedometer): any origin may be drawn in them.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS } from './source.mjs';

const set = (s) => new Set(s.trim().split(/\s+/));
// Words that say nothing of what is drawn.
const GRAMMAR = set(`a about above across after again against all almost alone along already also always am an and another any anyone anything apart are around as at away
back be been before behind being below beneath beside besides between beyond both but by can could did do does done down during each eight either
eleven ever every everyone everything few first five for four from had has have having he here i if in inside instead into is it its itself just
kind last least less let lets like many may me might more most much must my near neither never next nine no none nor not nothing now of off often on
once one only onto or other others our out outside over own per quite rather rest same second seven several shall she should six so some someone
something sometimes soon still such ten than that the their them then there these they third this those three through throughout to together too
toward towards twelve two under underneath until up us usually very via was way ways we well were what when whenever where which while who whose will
with within without would yet you your yours`);
// Words of shape, place and layout that every reference and every product use: one in common shows nothing, two in one phrase of the origin do.
const COMMON = set(`accent action actions app badge badges band benefit benefits big bigger black block blocks blue body bold bolder border borders bottom box boxes brand
branded button buttons caption card cards carry center change changes circle clean clear clearly color colored colors colour coloured colours column
columns comfortable consistency consistent consistently content contrast copy corner corners cta dark dashboard dialog dot dots drawn dropdown easy
edge end everywhere feature features field fields figure figures fill filled fills filter filters focus form forms friendly full gap gaps generous
good gray great green grey grid group header heading headings headline headlines heavier heavy hero hierarchy high hover icon icons input inputs item
items keep keeps kpi kpis label labels large larger largest layout left legible letter light line lines link links list lists look looking looks lower
main margin margins mark marks menu message messages metric metrics middle modal modern name names narrow nav navigation nice number numbers open
overview padding page pages pale panel panels picture plain plenty pricing primary product purple put radius read readable reading red right room
roomy round rounded row rows screen screens secondary section sections set sets shadow shadows short shown side sidebar simple simply sit site sits
size sizes small smaller soft space spaced spacing split square stand stands stat state states stats status stay stays step strip subtle table tables
testimonial testimonials text thin tight tile tiles title titles toast toolbar tooltip top type upper use used user users uses using value values view
views website weight weights white whitespace wide word`);

// What a stock move is made of. A word belongs here only when it draws nothing by itself: line, dot, ring, corner, letter, number, column, thick and
// the names of colors stay out, since a reference's own device is told in them.
// Words of the web trade: they name no thing outside a screen.
const WEB = set(`accordion accordions avatar avatars bento blur blurred blurry blurs breadcrumbs carousel chevron collapsible collapsing confetti drag
draggable drags dropdown dropdowns emoji emojis frosted glassy gradient gradients hamburger hero hover hovered hovering hovers icon icons illustration
kanban login masonry modal modals navigation parallax popup shimmer shimmers sidebar signup skeleton snackbar snackbars sparkle sparkles stepper
steppers sticky stockmove testimonial testimonials toast toasts toggle toggles tooltip tooltips translucent`);
const CONTROL = set(`action actions badge badges bar bars block blocks box boxes bubble bubbles button buttons card cards chart charts checkbox
checkboxes chip chips content dashboard dialog dialogs field fields filter filters footer form forms grid header headers heading headings headline
headlines image images input inputs item items label labels list lists logo logos menu menus message messages notification notifications page pages
panel panels photo photos picture pictures pill pills quote quotes row rows search section sections tab table tables tabs tag tags text tile tiles
title titles toolbar`);
const TREATMENT = set(`above accent active big bigger bold bordered bottom brand centered clickable colored coloured consistent corner-radius current
equal evenly fades fill filled floating floats full full-width highlighted large larger outlined padding pointer primary rise rises rounded same
shadow shadows shown slide slides small smaller soft solid sortable spaced spacing top wide`);
// What they hold and do, in words that draw nothing.
const PLAIN = set(`account accounts add added answer answers any app appear appears appointment appointments article articles ask asks assistant
author authors average away background balance balances benefit benefits body booking bookings browse buy category change changed changes choose
chosen class classes clean click clicked close closed closes collapse collapses come comes comment comments confirm confirmation confirms contact
contacts contain contains content cost costs country course courses create creates customer customers data date day days delivery description detail
details different display displays document documents due each earn earns empty ends event events every expand expands explain explains far favorite
favorites feature features file files find finish finished first follow follows free friend friends fully get goal group grow grows guest guests habit
habits heavier help holds home how idea income information inside invoice invoices job jobs kind kpi kpis last lasts late lead leaves
legend lesson lessons like likes little live lives load loaded loads main match matches meal meals meeting meetings member members menu
money move moves name names new newsletter nothing offer offers open opened opens order orders overview own owner owners page paid paragraph pay
payment payments pending people percentage person plan plans plenty popular post posts price prices pricing primary priority product products profile
profiles profit progress project projects question questions reach reached reaches read reads recent recipe recipes record records regular related
reminder reminders replies reply report reports request requests result results revenue review reviews reward rewards running sale sales save saved
saves score scores screen screens scroll scrolled scrolls search searches second select selected send sent sentence service services set share shares
shop short show shows signed simple since sit site sits size sizes slightly sort sorted spending start starts stat state states stats status stay
stays step steps stories story student students subscription suggested suggestion suggestions summary swipe switch switches task tasks team theme
third time title told topic topics total totals trip trips try type update updated use user users uses value view views visit visits week weight
welcome whether whole whose width work works year`);
// Treatments told in words that do draw, whole: the words alone stay out of the lists.
const PHRASES = new RegExp([
  String.raw`\b(?:the same |soft |rounded |small )*corner radi(?:us|i)\b|\b(?:rounded|soft) corners\b`,
  String.raw`\b(?:thin|light|subtle|gr[ae]y|hairline|same)(?: and (?:thin|light|subtle|gr[ae]y))? (?:borders?|dividers?|fills?|shadows?)\b`,
  String.raw`\b(?:thin |light |subtle |gr[ae]y )*(?:dividers?|lines?) between (?:them|rows|items|the rows|each)\b`,
  String.raw`\btabs?\b[^.]*\b(?:has|with|gets) a line under(?:neath)? it\b|\bunderlined tabs?\b|\btabs? (?:is|are) underlined\b`,
  String.raw`\b(?:slightly )?(?:darker|lighter) (?:fill|background)\b|\bdark(?:-| )mode\b|\bsets the theme\b|\bdark (?:theme|sidebar|menu)\b|\bwhite cards?\b|\bgr[ae]y headers?\b`,
  String.raw`\b(?:slides?|pops?|appears?) (?:in |up )?(?:at|in|from) the (?:top|bottom|lower|upper)(?: (?:left|right))? corner\b|\b(?:by itself|on its own) after a (?:few seconds|moment)\b|\bleaves by itself\b`,
  String.raw`\b(?:\w+[- ])?column grid\b|\bequal gaps?\b|\bkanban board\b|\bsplit into tabs\b|\b(?:darker|lighter) on hover\b|\b(?:lots? of |generous |plenty of )?(?:white ?space|space around them|space between them)\b`,
  String.raw`\brow of (?:overlapping )?(?:round|circular) (?:photos|pictures|faces|avatars)\b|\boverlapping (?:round )?(?:photos|faces|avatars)\b|\beach covering part of the (?:one before|next)\b`,
  String.raw`\b(?:four-pointed |small )*stars?\b(?=[^.]*\b(?:suggest\w*|filled in|generated|the assistant)\b)`,
  String.raw`\bsee-through\b|\bbehind glass\b|\bfrosted glass\b|\bglass (?:cards?|panels?|headers?|bars?)\b`,
  String.raw`\brings? (?:fills?|closes?|shows?|that)\b(?=[^.]*\b(?:goals?|percent(?:age)?|move|progress)\b)|\bflames?\b(?=[^.]*\b(?:streak|days in a row)\b)(?: with a number counts)?(?: shows the streak)?|\b(?:three |the )?dots bounce\b`,
  String.raw`\b(?:average|ratings?|rated)\b[^.]*\bstars?\b|\bheart (?:icon|button)\b|\b(?:magnifier|plus|search|menu) icon\b|\bwith a plus\b|\bconfetti falls\b|\bcounts? up\b|\bfolds away\b|\bturns on\b`,
  String.raw`\b(?:round|circular) (?:avatars?|photos?|pictures?)\b|\bicons? in (?:a |tinted |colou?red )*circles?\b|\b\w+ gradient\b|\bdimmed (?:page|background)\b|\bin the middle of the (?:page|screen)\b|\blines? up on\b|\b(?:accent|brand|primary|main|page) colou?r\b|\bside (?:panels?|menus?)\b|\bcontent (?:sits|is) in (?:cards|panels|boxes)\b`,
  String.raw`\b(?:stat(?:istic)?|kpi|metric|summary) (?:cards?|tiles?)\b[^.]*\blarge (?:numbers|figures)\b|\blogos? in gr[ae]y\b|\bgr[ae]y logos?\b|\b(?:panel|sidebar|menu) (?:at|on) the (?:left|right)\b`,
  String.raw`\bprogress (?:ring|circle)s?\b|\bdonut charts?\b|\b(?:line|bar|pie) charts?\b`,
].join('|'), 'g');
// Things with one reading: the words that name each, the references they could also have come from, and the products they are the content of.
const THINGS = [
  ['a cassette or a record', /\b(?:cassettes?|mixtapes?|(?:tape )?reels?|tape decks?|inlay(?: card)?|record (?:sleeves?|players?)|turntables?|tone ?arms?|jukebox)\b/g, [], /\b(?:music\w*|songs?|audio|sound|radio|podcasts?|bands?|vinyl|albums?|records? (?:shops?|stores?|labels?|fairs?|collect\w*|club)|cassettes?|mixtapes?|DJs?|fishing|angl\w*|films?|flooring|furniture)\b/i],
  ['film', /\b(?:film ?strips?|sprockets?|film reels?|clapper ?boards?|celluloid)\b/g, ['contact-sheet', 'ticket-stub'], /\b(?:films?|movies?|cinemas?|photo\w*|camera\w*|darkrooms?|video\w*|animation|bik\w*|bicycl\w*|cycl\w*)\b/i],
  ['a scrapbook', /\b(?:polaroids?|instant photos?|photo booth|scrapbook|washi|cork ?board)\b/g, ['contact-sheet', 'herbarium-sheet', 'lab-notebook', 'field-guide', 'message-pad', 'recipe-card', 'trading-card', 'race-bib'], /\b(?:scrapbook\w*|stationery|photo ?booths?|instant photo\w*|camera\w*|craft\w*|memor\w*|famil\w*)\b/i],
  ['a video game', /\b(?:arcade|pixel(?:ated| art)|joysticks?|8-bit|pinball|power-ups?)\b/g, ['scoreboard'], /\b(?:games?|gaming|gamers?|arcades?|esports|pinball)\b/i],
  ['playing cards', /\b(?:playing cards?|tarot|hearts and spades|poker|dominoe?s?|dice)\b/g, ['trading-card'], /\b(?:chess|poker|tarot|puzzles?|games?|casinos?|dominoe?s?|croupiers?|bridge)\b/i],
  ['needlework', /\b(?:knit(?:ted|ting)?|embroider(?:ed|y)|cross-stitch(?:ed)?|yarn|quilt(?:ed|s)?|crochet(?:ed)?)\b/g, [], /\b(?:sew\w*|craft\w*|textiles?|fabrics?|cloth\w*|costumes?|fashion|knit\w*|quilt\w*|yarns?|wool\w*|sheep|haberdash\w*|tailor\w*|embroider\w*|crochet\w*|dressmak\w*|curtains?|bedding)\b/i],
  ['a passport or a boarding pass', /\b(?:passport(?: stamp)?s?|boarding pass(?:es)?|luggage tags?|suitcases?)\b/g, ['departure-board', 'ticket-stub', 'airmail-letter', 'transit-map', 'freight-manifest', 'railway-timetable'], /\b(?:passports?|visas?|borders?|immigration|airlines?|airports?|flights?|luggage|hotels?|tour\w*|travel\w*|trips?)\b/i],
  ['space travel', /\b(?:rockets?|planets?|constellations?|astronauts?|galax(?:y|ies))\b/g, ['tide-table', 'nautical-chart', 'survey-map'], /\b(?:space|astronom\w*|observator\w*|stars?|stargaz\w*|satellites?|rockets?|planet\w*|orbit\w*|astrolog\w*|telescopes?|science)\b/i],
];

const REFERENCES = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/references.json'), 'utf8')).references;
const words = (t) => String(t).toLowerCase().replace(/'s\b/g, '').match(/[a-z]+/g) ?? [];
const one = (w) => w.replace(/ies$/, 'y').replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^s])s$/, '$1');
/** A word and what it may be a form of: "filled" fill, "sliding" slide, "bigger" big. */
const forms = (w) => [w, one(w)].flatMap((x) => [x, ...[/ing$/, /ed$/, /er$/, /est$/, /ly$/].filter((re) => re.test(x) && x.length > 4).map((re) => x.replace(re, '')).flatMap((b) => [b, `${b}e`, b.replace(/(.)\1$/, '$1')])]);
const isIn = (...sets) => (w) => forms(w).some((f) => sets.some((s) => s.has(f)));
const isCommon = isIn(GRAMMAR, COMMON);
const root = (w) => one(w).replace(/(?:ation|ing|led|ed|er|e|y)$/, '');
/** Forms of one word: initials and initialled, postmark and postmarked. A longer word of its own is none: a switch and a switchboard, a count and a counterfoil. */
const same = (a, b) => { const [x, y] = [root(a), root(b)].sort((p, q) => p.length - q.length); return x === y || (x.length >= 5 && y.startsWith(x) && !/^(?:board|erfoil|ator|ur)$/.test(y.slice(x.length))); };
const telling = (t) => words(t).filter((w) => w.length > 3 && !isCommon(w));
const shapes = (t) => new Set(words(t).filter((w) => w.length > 3 && !GRAMMAR.has(w) && isCommon(w)).map(root));
const phrases = (r) => [r.name, r.id.replace(/-/g, ' '), ...r.borrow.split(','), ...r.signature];
const meets = (a, b) => a.filter((x) => b.some((y) => same(x, y)));

const lent = new Map(REFERENCES.map((r) => [r, phrases(r).flatMap(telling)]));
// Whole words and plurals only: "letter" is no form of "let".
const has = (...sets) => (w) => sets.some((s) => s.has(w) || s.has(one(w)));
const isPlain = has(GRAMMAR, WEB, CONTROL, TREATMENT, PLAIN), isWeb = has(WEB), isControl = has(CONTROL), isTreatment = has(TREATMENT);
/** The words only one reference of the list has: "date" and "stamp" are in several, "balloon" and "gutter" in one. */
const only = new Map(REFERENCES.map((r) => [r, lent.get(r).filter((w) => !isPlain(w) && !REFERENCES.some((o) => o !== r && meets([w], lent.get(o)).length))]));

/** A stock control with its usual treatment and no word left over. The product's own nouns are known, and so is the thing the move opens with ("Appointments are ..."). */
function isStock(what, product) {
  const text = String(what).toLowerCase().replace(PHRASES, ' stockmove '), subject = /^(?:(?:the |all )?([a-z]+s) (?:are|sit|show|open|have|appear|use|start)|(?:each|every) ([a-z]+) (?:is|sits|shows|opens|has|appears|uses|starts))\b/.exec(text)?.slice(1).find(Boolean);
  const ws = words(text), known = (w) => isPlain(w) || w === subject || product.some((p) => same(p, w));
  return ws.every(known) && !/\d/.test(text) && (ws.some(isWeb) || (ws.some(isControl) && ws.some(isTreatment)));
}

/** `description` is the brand's own: what it is for, in brackets, gives the product's nouns ("each loan"); "Origin: ..." more of the origin's, where it speaks of the same one. */
export function originGate(doc, brand, description = '') {
  if (!doc?.origin?.signature || !Array.isArray(doc.moves) || !doc.moves.length) return [];
  const { reference, signature } = doc.origin, entry = REFERENCES.find((r) => r.id === reference);
  const origin = [signature, String(reference).replace(/-/g, ' '), ...(entry ? phrases(entry) : [])];
  // "Origin: seed packets on a rack" adds its telling words. One that names another thing contradicts signature.json, and "rounded cards" tells nothing.
  const more = telling(/\bOrigin: ([^.]*)/i.exec(description)?.[1] ?? '').filter((w) => !isPlain(w));
  const lends = origin.flatMap(telling), own = meets(more, lends).length ? [...lends, ...more] : lends, pairs = origin.map(shapes);
  // What the product is about is no other trade's. A line with no brackets is read whole.
  const line = /\(([^()]*)\)/.exec(description)?.[1], about = line ?? description.replace(/^Brand \S+/, ''), product = words(line ?? ''), theirs = telling(about);
  const what = String(entry?.name ?? reference), called = [what.replace(/^an? /, ''), String(reference).replace(/-/g, ' ')];
  const drawn = [];
  for (const { name, what: says, see } of doc.moves) {
    const seen = `${says} ${see}`, shown = shapes(seen), all = `${name} ${seen}`.toLowerCase();
    if (called.some((n) => seen.toLowerCase().includes(n)) || meets(telling(seen), own).length || pairs.some((p) => [...p].filter((w) => shown.has(w)).length > 1)) return [];
    const things = THINGS.filter(([, , also, subject]) => !also.includes(reference) && !subject.test(about)).map(([thing, re]) => [thing, all.match(re) ?? []]);
    const others = REFERENCES.filter((r) => r !== entry).map((r) => [r.name, meets(telling(says), only.get(r)).filter((w) => !theirs.some((t) => same(t, w)))]);
    drawn.push({ from: [...things, ...others].map(([thing, ws]) => [thing, new Set(ws.map(root))]).filter(([, ws]) => ws.size), stock: isStock(says, product) });
  }
  const told = new Map();
  for (const { from } of drawn) for (const [thing, ws] of from) { const t = told.get(thing) ?? { moves: 0, words: new Set() }; t.moves += 1; ws.forEach((w) => t.words.add(w)); told.set(thing, t); }
  const isThing = (t) => THINGS.some(([name]) => name === t), rest = drawn.every((d) => d.stock || d.from.length);
  const [foreign] = [...told].find(([thing, t]) => t.words.size > 1 && (t.moves > 1 || (isThing(thing) && rest))) ?? [], stock = drawn.every((d) => d.stock);
  if (!foreign && !stock) return [];
  return [`signature without its origin: brand ${brand}: signature.json comes from ${JSON.stringify(signature)} (${reference}), and its moves (${doc.moves.map((m) => m.name).join(', ')}) draw none of it and ${foreign ? `come from ${foreign}` : 'are what any product has'}; rewrite the "what" of a move so it draws a part of ${what} and names it ("..., as on ${what}")`];
}
