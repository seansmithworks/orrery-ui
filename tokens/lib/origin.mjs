// Does a brand's signature.json draw anything of the thing it says it comes from? originGate reads the moves by what is SEEN (what and see), with
// their names set aside: "Drawer tabs: views switch with a row of text tabs" borrows a word and draws a stock control. It fails on two signs together,
// and on nothing less:
//   1. no move shares a word with the origin, read as the whole entry in checks/references.json (its name, what it lends, all its signatures);
//   2. what every move does draw is known: a stock control or a current fashion with the treatment it always gets ("a filled button in the accent",
//      "the top bar blurs the page"), or a thing of another trade (film sprockets on a tide table). Two moves from one other thing (a cassette's
//      reels and its inlay card) are enough alone. A trade the product itself is in is no other trade: a quilt on a quilting app is its content.
// One move in words of its own ("two bites out of each side") passes the brand, whatever it means: whether it belongs is a reader's call.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS } from './source.mjs';

const set = (s) => new Set(s.split(/\s+/));
// Words that say nothing of what is drawn.
const GRAMMAR = set(`a about above across after again against all almost alone along already also always am an and another any anyone anything apart are around as at away
back be been before behind being below beneath beside besides between beyond both but by can could did do does done down during each eight either
eleven ever every everyone everything few first five for four from had half has have having he here i if in inside instead into is it its itself just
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
// The rest of the ordinary words for an interface. A word that can carry an origin (stamp, notch, flap, fold, frame, cut, hang, stitch) stays out: it silences the gate.
const ORDINARY = set(`account active add addition address ago ai alert alternate alternating amount animate animated animation answer api appear appears approve approved
archive archived area arrange arrow article ask asks assign assistant attach attachment audio aurora available avatar average axis background bar base
basic basket become behavior behaviour beige belong bento best blink blinking blur blurred blurry blurs bonus booking bordered bounce bounces bouncing
boxed bright brighter bubble bulk burst busy calendar call car carousel cart cartoon category cell centered centre centred chart chat check checkbox
checked checkout chip choice choose chosen circular class click clickable client close closed closes code collapse collapsible collect collection
colorful come comes comment common compact company complete completed confetti confirm confirmation connect contact contain control conversation coral
cost count counter counts course cover covering cream create crimson crisp currency current cursor curve curved custom customer cyan darken darker
data date day deal deep default delete delivery depth description design detail device different dim dimmed direction disabled disappear discount
dismiss dismissed dismissible display distance divide divided divider document donut dotted draft drag draggable dragged draw drawer drawing drop
dropped due duration early earn ease edit effect element ellipsis email emoji empty ends enter entry equal equally error evening evenly event expand
expandable explain explains export extra face fact fade faded fades faint fall falls family far fast faster favorite featured feed file filling find
finds finish finished fit fixed flame flat float floating floats folder follow font footer free freeze front frosted fully future gallery gentle
gently get gets gift give gives glass glassy gloss glossy glow glowing glows go goal goes gradient grain grainy ground grouped grow grows guest guide
halo hamburger hand handle heart height help helpful helps hidden hide hides highlight highlighted hint hold holds home horizontal hovered hovering
how huge illustration image import important inbox include indigo info information initial inline interface invite invoice iridescent job join jumps
kept key keyboard labeled labelled lands language late later layer layered lead leaf leave leaves lefthand length lesson level lies lift lighter lime
little live lives load loaded loading loads location lock locked login logo long loop low magenta magic make makes manager map marked marquee mascot
match matching matter measure medal medium member mesh minimal minor minus missing mobile mode monochrome month monthly moon morning motion mouse move
movement moves moving multi narrows natural navy nearby neat need needs neutral new news night noise normal note notice notification numbered offer
older online opened opening opens option optional orange order ordered organized outline outlined overdue overlap overlapped overlapping overlay owner
padded paid pair palette paragraph parallax part partly partner password past paste pastel pattern pause payment peak pending people percent
percentage person phone photo photograph pick picked picks pie piece pill pin pink pixel pixels place placed placeholder plan play player plugin plus
point pointed pointer pointing popover pops popular popup portrait position post present preview previous price profile progress project prominent
proportion provide pulse pulsing push quarter question quick quiet quotation quote raise raised range rate rating reach reaction ready recent record
redo reduce refresh regular reject related remain reminder remove repeat replace reply report required responsive result reveal reveals review reward
righthand rise rises rising robot roll route rule run runs sale save saved saving scale scaled schedule script scroll scroll-driven scrolled scrolling
scrolls search see see-through seen sees select selected selection send sent sentence separate separated separator service setting settings shade
shaded shape share sharp shift shimmer shimmering shine shiny shorter show showing shows shrink shrinks sign signup since single sized skeleton slide
slider slides sliding slight slightly slim slow slowly smallest smile smiley smooth smoothly snap softly sold solid sort sortable sorted sparkle speed
spin spinner spread stack stacked staff standard star stars start starting statistic stick sticks sticky stop story straight streak stripe striped
strong stronger style subtitle subtotal suggest suggested suggestion sum summary sun support surface swap swipe swipeable switch symbol sync tab tag
take takes tall tap task teal team teaser tell tells template texture theme thick thicker thing thinner thumb thumbnail thumbs tick tidy tilt tilted
time tinted tiny tip today toggle token tomorrow tone total touch translate translucent transparent trend triangle trophy try turn turned turns typed
typeface typical typing underline underlined undo uniform unread update updated upload uppercase urgent useful usual vertical video viewed violet
visible visit visitor visual voice waits wand want wants warm warning watch wave week weekend weekly welcome went whatever whether whole wider width
window work works wrap write year yearly yellow yes yesterday zebra zero zoom`);

// The stock controls and fashions, each named with the treatment it always gets: `near` is two words in either order. A control alone is not enough:
// "buttons have a bite out of both sides" may be a ticket's.
const near = (a, b) => String.raw`\b(?:${a})\b.*\b(?:${b})\b|\b(?:${b})\b.*\b(?:${a})\b`;
const STOCK = new RegExp([
  // Words of the web trade: they name no thing outside a screen.
  String.raw`\b(?:tooltips?|toasts?|snackbars?|toggles?|avatars?|carousels?|sliders?|accordions?|kanban|modals?|donut|steppers?|masonry|breadcrumbs?|hamburger|chevrons?|unread|log-?ins?|sign-?ups?|sign-in|bento|hero|testimonials?|sticky|dropdowns?)\b`,
  String.raw`\b(?:gradients?|blur(?:s|red|ry)?|glassy|glass (?:cards?|panels?|headers?|bars?)|frosted|translucent|sparkles?|confetti|emojis?|shimmer|skeleton|parallax|aurora|hover(?:s|ed|ing)?|pointer is|glow(?:s|ing)?)\b`,
  near('buttons?', 'filled|solid|outlined?|accent|primary|main|floats?|plus|load(?:s|ed)?|bottom|wide|rounded'),
  near('tabs?', 'switch(?:es|ed)?|underlined?|line under|active|current|chosen|along the top'),
  near('badges?|pills?|chips?|tags', 'rounded|round|colou?red|states?|status|count|new|earn|carry|filter|row|small'),
  near('labels', 'rounded'),
  near('menus?|sidebar|navigation', 'slides?|expands?|icons?|opens?|lists?|dark(?:er)?|light|left|sort'),
  near('dialogs?|popups?|forms?', 'opens? in|dimmed|middle of|two buttons|centered'),
  near('messages?|notifications?|panels?|details|drawer', 'slides?|fades?|corner after'),
  near('filters?|search', 'row|above|sits?|narrows?|panel|bar|fields?|box|top'),
  near('checkbox(?:es)?', 'rows?|bulk'),
  near('columns', 'drag(?:s|ged)?'),
  near('flames?', 'days|streak'),
  near('logos?', 'rows?|gr[ae]y|strip'),
  near('cards?|tiles|boxes|blocks|photos?|pictures?|images?|fields?|inputs?|panels?', 'content|rounded|borders?|bordered|shadows?|soft corners|equal|same size|sizes|spacing|spaced|gaps?|icons?|grid|change since|large numbers|(?:at|across) the top|full-width'),
  near('photos?|pictures?|images?', 'round|circular'),
  near('photos?|faces?|pictures?|people', 'overlap(?:s|ped|ping)?|covering|covers|video tiles'),
  near('titles?|headings?|headlines?', 'larger?|big|bigger|huge|bold|heavier|smaller'),
  near('rows?|lists?|items', 'dividers?|shaded|gr[ae]y|spaced|evenly|darker|lighter|loads?|loaded|thin line|thumbnails?|small icons?'),
  near('tables?', 'sortable|fill|gr[ae]y|small text'),
  near('header|sections?', 'stays?|fades?|scroll(?:s|ed)?|open and close|expand'),
  near('bar', 'loads|play|progress|five icons|how far|a button'),
  near('stars?', 'suggest\\w*|filled|average|fields?'),
  near('dots?', 'states?|status|bounces?|typing|new'),
  near('circle|rings?', 'percentage|percent|progress|goals?'),
  near('quotes?|photos?', 'customers?'),
  near('messages?', 'bubbles?'),
  near('errors?', 'red|below|under'),
  near('charts?', 'line|bar|fill|export|legend'),
  near('numbers?|totals?|figures?', 'counts? up|page loads'),
  near('plans?|steps', 'popular|highlighted|how it works|current step'),
  near('illustration|drawing', 'nothing to show|empty list|empty state'),
  near('play|skip', 'buttons?'),
  near('switch', 'settings?|theme|mode'),
].join('|'));
// Things with a look of their own, the references they could also have come from, and the products they are the content of, beside a product named in
// a word of the thing itself (a rocket in space news). A move that draws one no other way leads to says where it is from.
const TRADES = [
  ['a cassette or a record', /\b(?:cassettes?|mixtapes?|tape (?:reels?|decks?)|vinyl|record (?:sleeves?|players?)|album (?:sleeves?|covers?)|turntables?|tone ?arms?|grooves?|jukebox)\b/, [], /\b(?:vinyl|albums?|records? (?:shops?|stores?|labels?|fairs?|collect\w*|club)|cassettes?|mixtapes?|DJs?)\b/i],
  ['film', /\b(?:film ?strips?|sprockets?|film reels?|clapper ?boards?|celluloid|projector)\b/, ['contact-sheet', 'ticket-stub'], /\b(?:films?|movies?|cinemas?|darkrooms?|video edit\w*|animation)\b/i],
  ['a scrapbook', /\b(?:polaroids?|instant photos?|photo booth|scrapbook|washi|patterned tape|masking tape|paper ?clips?|push ?pins?|thumb ?tacks?|cork ?board|sticky notes?|post-its?)\b/, ['contact-sheet', 'herbarium-sheet', 'lab-notebook', 'field-guide', 'message-pad', 'recipe-card', 'trading-card', 'race-bib'], /\b(?:scrapbook\w*|stationery|photo ?booths?|instant photo\w*|craft\w*)\b/i],
  ['a sticker', /\b(?:stickers?|decals?)\b/, ['pharmacy-label', 'freight-manifest', 'airmail-letter', 'race-bib', 'auction-catalogue', 'shop-receipt', 'herbarium-sheet', 'trading-card', 'lab-notebook', 'seed-packet', 'signal-flags'], /\b(?:stickers?|decals?|labels?)\b/i],
  ['a chalkboard', /\b(?:chalk(?:ed|y|boards?)?|blackboards?)\b/, ['scoreboard', 'recipe-card', 'court-transcript', 'lab-notebook', 'dispatch-log', 'departure-board'], /\b(?:climb\w*|bouldering|billiards|snooker|chalk\w*)\b/i],
  ['a neon sign', /\bneon\b/, ['ticket-stub', 'scoreboard'], /\b(?:neon|signs?|sign ?(?:makers?|writers?|shops?)|signage)\b/i],
  ['a video game', /\b(?:arcade|pixel(?:ated| art)|blocky pixels|joysticks?|8-bit|(?:video|arcade) games?|pinball|power-ups?)\b/, ['scoreboard'], /\b(?:games?|gaming|gamers?|arcades?|esports|pinball)\b/i],
  ['a painted wall', /\b(?:graffiti|spray(?:ed)?[- ]paint(?:ed)?|sprayed|paint (?:drips?|splashe?s?|splatters?)|brick wall|murals?)\b/, [], /\b(?:murals?|street art\w*|graffiti|paint\w*|decorat\w*|bricklay\w*)\b/i],
  ['playing cards', /\b(?:playing cards?|tarot|hearts and spades|poker|dominoe?s?|dice|dealt hand|jigsaw|chess ?board|puzzle pieces?)\b/, ['trading-card'], /\b(?:chess|poker|tarot|jigsaws?|puzzles?|games?|casinos?|dominoe?s?|croupiers?)\b/i],
  ['needlework', /\b(?:knit(?:ted|ting)?|embroider(?:ed|y)|cross-stitch(?:ed)?|yarn|quilt(?:ed|s)?|crochet(?:ed)?|stitche[ds]|stitching)\b/, [], /\b(?:sew\w*|craft\w*|textiles?|fabrics?|knit\w*|quilt\w*|yarns?|wool|haberdash\w*|tailor\w*|embroider\w*|crochet\w*|dressmak\w*|shoe\w*|cobblers?|wounds?|surg\w*)\b/i],
  ['a passport or a boarding pass', /\b(?:passport stamps?|passports?|boarding pass(?:es)?|luggage tags?|suitcases?)\b/, ['departure-board', 'ticket-stub', 'airmail-letter', 'transit-map', 'freight-manifest', 'railway-timetable'], /\b(?:passports?|visas?|borders?|immigration|airlines?|airports?|flights?|luggage|travel\w*|trips?)\b/i],
  ['a cockpit', /\b(?:cockpits?|speedometers?|altimeters?|gauge needles?|dashboard dials?)\b/, ['weather-chart', 'nautical-chart', 'ships-logbook', 'dispatch-log'], /\b(?:cockpits?|aviation|flights?|flying|pilots?|cars?|vehicles?|fleets?|driv\w*|motor\w*|racing|gliders?|aircraft)\b/i],
  ['a letter with a seal', /\b(?:wax seals?|sealing wax|parchment|quills?|scrolls? of paper)\b/, ['airmail-letter', 'telegram-form', 'banknote', 'court-transcript', 'ships-logbook'], /\b(?:letters?|calligraphy|notar\w*|wax|candles?|archives?|manuscripts?)\b/i],
  ['space travel', /\b(?:rockets?|planets?|constellations?|orbits?|astronauts?|galax(?:y|ies))\b/, ['tide-table', 'nautical-chart', 'survey-map'], /\b(?:space|astronom\w*|observator\w*|stars?|stargaz\w*|satellites?|rockets?|planet\w*|orbit\w*|astrolog\w*|telescopes?)\b/i],
  ['a stage', /\b(?:stage curtains?|velvet curtains?|spotlights?|marquee bulbs?)\b/, ['ticket-stub', 'scoreboard'], /\b(?:theat\w*|stage\w*|concerts?|comedy|drama|opera|gigs?|plays|musicals?|lighting|cabaret|curtains?)\b/i],
  ['a coffee house', /\b(?:coffee (?:rings?|stains?|cups?|beans?)|latte)\b/, ['recipe-card', 'lab-notebook'], /\b(?:coffees?|cafes?|caf\u00e9|barista\w*|espresso|roast\w*|latte)(?!\w)/i],
];

const REFERENCES = JSON.parse(fs.readFileSync(path.join(TOKENS, 'checks/references.json'), 'utf8')).references;
const words = (t) => String(t).toLowerCase().replace(/'s\b/g, '').match(/[a-z]+/g) ?? [];
const one = (w) => w.replace(/ies$/, 'y').replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^s])s$/, '$1');
/** A word and what it may be a form of: "filled" fill, "sliding" slide, "bigger" big. */
const forms = (w) => [w, one(w)].flatMap((x) => [x, ...[/ing$/, /ed$/, /er$/, /est$/, /ly$/].filter((re) => re.test(x) && x.length > 4).map((re) => x.replace(re, '')).flatMap((b) => [b, `${b}e`, b.replace(/(.)\1$/, '$1')])]);
const isIn = (...sets) => (w) => forms(w).some((f) => sets.some((s) => s.has(f)));
const isCommon = isIn(GRAMMAR, COMMON), isOrdinary = isIn(GRAMMAR, COMMON, ORDINARY);
const root = (w) => one(w).replace(/(?:ation|ing|led|ed|er|e|y)$/, '');
/** Forms of one word: initials and initialled, postmark and postmarked. A longer word of its own is none: a switch and a switchboard, a count and a counterfoil. */
const same = (a, b) => { const [x, y] = [root(a), root(b)].sort((p, q) => p.length - q.length); return x === y || (x.length >= 5 && y.startsWith(x) && !/^(?:board|erfoil|ator|ur)$/.test(y.slice(x.length))); };
const telling = (t) => words(t).filter((w) => w.length > 3 && !isCommon(w));
const shapes = (t) => new Set(words(t).filter((w) => w.length > 3 && !GRAMMAR.has(w) && isCommon(w)).map(root));
const phrases = (r) => [r.name, r.id.replace(/-/g, ' '), ...r.borrow.split(','), ...r.signature];
const meets = (a, b) => a.filter((x) => b.some((y) => same(x, y)));

/** `description` is the brand's own: what it is for, in brackets, gives the product's nouns ("each loan"), and "Origin: ..." more of the origin's. */
export function originGate(doc, brand, description = '') {
  if (!doc?.origin?.signature || !Array.isArray(doc.moves) || !doc.moves.length) return [];
  const { reference, signature } = doc.origin, entry = REFERENCES.find((r) => r.id === reference);
  const origin = [signature, String(reference).replace(/-/g, ' '), ...(entry ? phrases(entry) : []), /\bOrigin: ([^.]*)/i.exec(description)?.[1] ?? ''];
  const own = origin.flatMap(telling), pairs = origin.map(shapes), line = /\(([^()]*)\)/.exec(description)?.[1], product = words(line ?? '');
  // What the product is about is no other trade's. A line with no brackets is read whole.
  const about = line ?? description.replace(/^Brand \S+/, ''), theirs = telling(about);
  const kinds = [];
  let strange = 0;
  for (const { name, what, see } of doc.moves) {
    const seen = `${what} ${see}`, shown = shapes(seen);
    if (meets(telling(seen), own).length || pairs.some((p) => [...p].filter((w) => shown.has(w)).length > 1)) return [];
    // A product has nouns of its own ("revenue", "appointments"), so a stock move may hold two words that are not here.
    const odd = words(what).filter((w) => !(isOrdinary(w) || product.some((p) => same(p, w)))).length;
    strange += odd;
    const trade = TRADES.find(([, re, also, subject]) => { const hit = re.exec(`${name} ${seen}`.toLowerCase()); return hit && !also.includes(reference) && !subject.test(about) && !meets(words(hit[0]).filter((w) => w.length > 3), theirs).length; })?.[0];
    // Two telling words of another reference: the signature was written for that one.
    const other = REFERENCES.find((r) => { const lent = phrases(r).flatMap(telling); return r !== entry && !meets(lent, theirs).length && new Set(meets(lent, telling(what)).map(root)).size > 1; })?.name;
    kinds.push(trade ?? other ?? (odd <= 2 && STOCK.test(String(what).toLowerCase()) ? 'stock' : null));
  }
  const things = kinds.filter((k) => k && k !== 'stock'), twice = things.find((k, i) => things.indexOf(k) < i);
  if (!twice && !(kinds.every(Boolean) && (things.length || strange <= 3))) return [];
  const from = things.length ? `come from ${[...new Set(things)].join(' and ')}${things.length < kinds.length && !twice ? ' and from what any product has' : ''}` : 'are what any product has';
  return [`signature without its origin: brand ${brand}: signature.json comes from ${JSON.stringify(signature)} (${reference}), and its moves (${doc.moves.map((m) => m.name).join(', ')}) draw none of it and ${from}; write the move that does, or name the origin these come from`];
}
