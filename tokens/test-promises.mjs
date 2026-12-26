// Tests for the promises a description makes of the page, corners, type, shadows, room and rules (promisesGate, lib/described.mjs). Run by tokens/test.mjs.
// Every brand here is brand orrery's own tokens with the values its author would set, so each token the gate reads is really there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS, loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { describedGate, originGate, promisesGate } from './lib/described.mjs';

const color = (hex) => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hex });
const px = (value) => ({ value, unit: 'px' });
const real = async (name) => { const { modes } = loadBrand(name); for (const m of modes) m.tokens = await resolve(name, m); return modes; };
const put = (modes, values, only) => modes.map((m) => (only && m.id !== only ? m : { ...m, tokens: { ...m.tokens, ...Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { ...m.tokens[k], value }])) } }));

/** Brand orrery with an author's values: light and dark colors (null for a mode it does not have), r [panel, control, round, chip], line and row widths, faces, weights (tw titles, lw labels, fw figures), card padding, shadows [[y, blur, alpha, x]], other kit hooks. */
function brand(base, o) {
  const shape = {}, set = (k, v) => { if (v !== undefined) shape[k] = v; };
  const [panel, control, round, chip = round] = o.r ?? [], line = o.line, row = o.row ?? line;
  for (const [k, v] of Object.entries({ 'radius.radius-panel': panel, 'kit.message-radius': panel, 'radius.radius-control': control, 'radius.radius-round': round, 'kit.radius-chip': chip, 'radius.radius-tick': panel === 0 ? 0 : undefined, 'border.line-width': line, 'kit.row-rule': row, 'kit.card-padding': o.pad })) set(k, v === undefined ? v : px(v));
  for (const [k, v] of Object.entries({ 'font.sans': o.sans, 'kit.font-display': o.title ?? o.sans, 'font.mono': o.mono, 'kit.weight-title': o.tw, 'kit.weight-label': o.lw, 'kit.figure-weight': o.fw })) set(k, v);
  set('shadow.shadow-lift', o.shadow?.map(([y, blur, alpha, x = 0]) => ({ color: { colorSpace: 'srgb', components: [0, 0, 0], alpha }, offsetX: px(x), offsetY: px(y), blur: px(blur), spread: px(0), inset: false })));
  for (const [k, v] of Object.entries(o.kit ?? {})) set(`kit.${k}`, k === 'icon-fill' ? v : px(v));
  return base.filter((m) => o[m.id] !== null).map((m) => put([m], { ...shape, ...Object.fromEntries(Object.entries({ ...(o[m.id]?.accent ? { selected: o[m.id].accent } : {}), ...o[m.id] }).map(([k, v]) => [`color.${k}`, color(v)])) })[0]);
}

const serif = ['Fraunces', 'Georgia', 'serif'], news = ['Newsreader', 'ui-serif', 'Georgia', 'serif'], inter = ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono = ['JetBrains Mono', 'ui-monospace', 'monospace'];
const F = (name, generic = 'sans-serif') => [name, `ui-${generic}`, generic];

const B = (light, dark, rest = {}) => ({ light, dark, ...rest });
const POOLSIDE = 'Brand poolside (shift planner for lifeguards): pale aqua-white ground, deep petrol accent; Overpass throughout; small square-ish corners; thin rules between rows';
const POOL = {light:{page:'#eef8f9',accent:'#0b5563'},dark:{page:'#0a1719',accent:'#7cc7d6'},sans:F('Overpass'),r:[4,3],line:1};

// The list form, "Brand <name> (<use>): ...", with values that are what it says, in an author's own words. promisesGate may flag none.
const HONEST = [
  ['Brand signal (build logs): cool graphite, cyan signal accent; small corners.',{light:{page:'#f6f7f8','layer-1':'#ffffff','layer-2':'#eef0f2',accent:'#0b5f86'},dark:{page:'#0e1113',accent:'#4cc9f0'},r:[4,4]}],
  ['Brand carton (moving boxes): kraft page, black type, black 2px rules; light only; square cards.',{light:{page:'#c9a66b',text:'#111111',accent:'#111111',line:'#111111'},dark:null,line:2,r:[0,8]}],
  ['Brand mast (sailing crews): charcoal page, light labels, amber accent; bold titles; small corners.',{light:null,dark:{page:'#26282b',text:'#f2f0ea',accent:'#ffb224'},lw:500,tw:700,r:[4,4]}],
  ['Brand thicket (forestry crews): deep green page, light titles, brass accent; Archivo; small corners.',{light:null,dark:{page:'#12301f',text:'#f6efd9',accent:'#d8b45a'},sans:F('Archivo'),tw:700,r:[4,4]}],
  ['Brand smelter (foundry floor): warm charcoal, ember accent; medium corners; dense rows.',{light:{page:'#f5f7fa','layer-1':'#ffffff','layer-2':'#eceff3',accent:'#b4431a'},dark:{page:'#1f1a17','layer-1':'#28221e','layer-2':'#322b26',accent:'#ff8a4c'},r:[10,6],kit:{'row-pad':8}}],
  ['Brand marquee (cinema listings): black, cream-white and red; dark only; Oswald titles; sharp corners.',{light:null,dark:{page:'#000000',text:'#fff8e7',accent:'#ff4d4d'},sans:inter,title:F('Oswald'),r:[0,0]}],
  [POOLSIDE,POOL],
  ['Brand almanac: warm paper page and black ink; serif headlines over a quiet sans body; hairline rules; no shadows.',{light:{page:'#faf6ec',text:'#1a1712','layer-1':'#fffdf7','layer-2':'#f1eadb'},dark:{page:'#15120d',text:'#f2ead9'},sans:inter,title:serif}],
  ['Brand dispatch (newsroom): white page, black type, one red accent; Newsreader headlines at regular weight, Inter for body and labels.',{light:{accent:'#c81e1e'},dark:{accent:'#ff6b6b'},sans:inter,title:news,tw:400}],
  ['Brand foundry: black background, white type, orange accent. Mono throughout, square everything, 2px rules.',{light:null,dark:{page:'#000000',text:'#ffffff',accent:'#ff7a1a'},sans:mono,title:mono,mono,r:[0,0,0,0],line:2}],
  ['Brand nursery: soft peach page in light mode, deep plum in dark; pill buttons, big radii, bold rounded headlines.',{light:{page:'#ffe9dc',accent:'#8e2a5b'},dark:{page:'#1f0f1b',accent:'#ff9ec4'},r:[24,999],sans:['Nunito','ui-rounded','sans-serif'],tw:800}],
  ['Brand ledgerly: cool gray page, white cards, blue accent; compact rows, tight card padding, bold labels.',{light:{page:'#eef1f5','layer-1':'#ffffff',accent:'#1d4ed8'},dark:{page:'#0d1117',accent:'#7aa2ff'},pad:16,lw:600,kit:{'row-pad':8}}],
  ['Brand trail (outdoor maps): sage page, forest type; sturdy headings, soft shadows on cards only.',{light:{page:'#e7ece1',text:'#1d2b1c'},dark:{page:'#121a12'},tw:700}],
  ['Brand quarry: warm gray neutrals, no accent color, square cards, round switches, thin borders.',{light:{page:'#f2efea','layer-1':'#f8f6f2','layer-2':'#e8e3da','text-muted':'#6b645a'},dark:{page:'#0f1012'},r:[0,4,9999]}],
  ['Brand relay: neutral grays, black accent; medium corners; Helvetica with tabular figures.',{sans:['Helvetica Neue','Helvetica','Arial','sans-serif'],r:[10,6]}],
  ['Brand vesper: near-black page, cream type, light serif headlines, gold accent. Dark only.',{light:null,dark:{page:'#121110',text:'#f4ecd8',accent:'#d4af37'},sans:inter,title:serif,tw:300}],
  ['Brand carton: brown paper look, thick black borders, hard offset shadows, nothing soft.',{light:{page:'#d9b88f',line:'#111111',text:'#111111'},dark:null,line:3,shadow:[[4,0,1,4]],r:[0,0,0,0]}],
  ['Brand clinic: white page, teal accent, generous whitespace, 16px corners; no uppercase, no drop shadows.',{light:{accent:'#0f766e'},dark:{accent:'#5eead4'},r:[16,8],pad:32}],
  ['Brand signal: monochrome with one lime accent; mono labels, bold sans headlines.',{light:{accent:'#4d7c0f'},dark:{accent:'#bef264'},sans:inter,tw:700}],
  ['Brand slab: heavy slab headlines, plain sans text, cool white background.',{light:{page:'#f7f9fb'},dark:{page:'#111418'},sans:inter,title:['Zilla Slab','Rockwell','serif'],tw:800}],
  ['Brand harbor: navy page after dark, white by day; soft corners; Fraunces titles, Inter elsewhere.',{light:{page:'#ffffff'},dark:{page:'#0b1730'},sans:inter,title:serif}],
  ['Brand kiln: terracotta accent on a warm off-white page; low contrast rules; light headlines.',{light:{page:'#faf5ee',accent:'#b4532a'},dark:{page:'#17110d',accent:'#e98b63'},tw:300}],
  ['Brand press: flat, no shadows, no gradients, no rounded corners. Black 1px rules between everything.',{light:{line:'#000000'},dark:{line:'#ffffff'},r:[0,0],shadow:[]}],
  ['Brand orbit is monochrome, except charts. Accent is the text color. Tight corners.',{r:[4,3]}],
  ['Brand meadow: green accent; dense tables but roomy cards; Work Sans.',{light:{accent:'#15803d'},dark:{accent:'#4ade80'},pad:32,kit:{'table-cell-pad':8},sans:['Work Sans','sans-serif']}],
  ['Brand letterpress: ivory page, letterpress-style headlines in Caslon, small caps labels, fine rules.',{light:{page:'#fffdf2'},dark:{page:'#1a1914'},sans:inter,title:['Adobe Caslon Pro','Georgia','serif']}],
  ['Brand arcade: yellow page, black 4px borders, pink accent; nothing round but the switches; blocky black headlines.',{light:{page:'#ffd60a',accent:'#d6006c',line:'#000000'},dark:{page:'#0a0a0a',accent:'#ff5fa8'},line:4,r:[0,0,9999,0],sans:['Archivo','sans-serif'],title:['Archivo Black','sans-serif'],tw:400}],
  ['Brand mist: cool blue-gray page, white panels, no lines between rows, soft shadows.',{light:{page:'#e9eef4'},dark:{page:'#0f1720'},row:0,shadow:[[2,12,0.08]]}],
  ['Brand studio: white page, black text, no color at all; oversized light headlines; sharp corners and round avatars.',{r:[0,0],tw:300}],
  ['Brand postal: cream envelopes, red and blue edging; condensed sans headlines; pill chips.',{light:{page:'#fdf6e3',accent:'#b91c1c'},dark:null,sans:inter,title:['Oswald','sans-serif'],tw:600}],
  ['Brand terminal: green on black, mono everywhere, no borders, no radius.',{light:null,dark:{page:'#000000',text:'#33ff66',accent:'#33ff66'},sans:mono,title:mono,r:[0,0],row:0}],
  ['Brand linen: linen page, charcoal text, muted olive accent; serif titles and sans labels; roomy card padding.',{light:{page:'#f5efe6',text:'#2c2b29',accent:'#5b6236'},dark:{page:'#1b1916',accent:'#b7c07e'},sans:inter,title:serif,pad:40}],
  ['Brand vault: dark by default with a light theme; steel blue accent; semibold titles; thin rules.',{light:{accent:'#2f5f8a'},dark:{accent:'#8ab8e0'},tw:600}],
  ['Brand citrus: white page with an orange accent. Warm, friendly and round. Medium titles.',{light:{accent:'#c2410c'},dark:{accent:'#fb923c'},r:[20,12],tw:500}],
  ['Brand glacier: ice-white page, slate text; cool, quiet, exact; IBM Plex Sans and Plex Mono for code.',{light:{page:'#f4f8fb',text:'#1e293b'},dark:{page:'#0b1118'},sans:['IBM Plex Sans','sans-serif'],mono:['IBM Plex Mono','monospace']}],
  ['Brand tabloid: headlines set in Impact, uppercase and tight; body in Georgia; heavy rules under section heads.',{sans:['Georgia','serif'],title:['Impact','Haettenschweiler','sans-serif'],tw:400}],
  ['Brand atelier: warm white page and warm black text, no pure white anywhere; bronze details; Garamond titles, light.',{light:{page:'#fbf8f3',text:'#1d1915'},dark:{page:'#0e0f12'},title:['EB Garamond','Garamond','serif'],tw:400,sans:inter}],
  ['Brand pool: turquoise accent; large radii; soft shadow under floating panels; Inter, medium weight labels.',{light:{accent:'#0e7490'},dark:{accent:'#22d3ee'},r:[20,14],sans:['Inter Variable','Inter','sans-serif'],lw:500}],
  ['Brand civic: 2px black borders, white page, blue links, black buttons; square fields and buttons, square checkboxes.',{light:{line:'#0b0c0c',text:'#0b0c0c',accent:'#0b0c0c'},line:2,r:[4,0],dark:null}],
  ['Brand concert: black page, silver type; condensed heavy headlines; tickets with a perforated edge; rounded buttons.',{light:{page:'#f2f2f2'},dark:{page:'#0a0a0b'},sans:inter,title:['Barlow Condensed','sans-serif'],tw:800,r:[0,8]}],
  ['Brand tide: cool neutrals with a warm coral accent; airy layout; no dividers.',{light:{page:'#f1f5f8',accent:'#e4572e','layer-1':'#ffffff','layer-2':'#e6edf2'},dark:{page:'#0c1318',accent:'#ff8a6b'},row:0,pad:32}],
  ['Brand folio: gray page, white sheets, black type, system sans, serif only for quotes; corners 6px.',{light:{page:'#eeeeef'},r:[6,6]}],
  ['Brand spark: violet accent, lilac cards on white; bold numerals, regular titles; gentle shadows.',{light:{accent:'#6d28d9','layer-1':'#f6f1ff'},dark:{accent:'#c4b5fd'},fw:700,tw:400,shadow:[[1,3,0.08]]}],
  ['Brand depot: concrete gray background, safety orange accent, stencil headlines, 3px rules; compact.',{light:{page:'#cfcfcc',accent:'#c2410c'},dark:{page:'#1d1d1c',accent:'#ff8c42'},line:3}],
  ['Brand waltz: rose page, burgundy accent; script logo; Playfair Display titles with Lato text; hairlines.',{light:{page:'#fdf1f3',accent:'#7a1230'},dark:{page:'#1c0f13',accent:'#f08aa5'},sans:['Lato','sans-serif'],title:['Playfair Display','serif']}],
  ['Brand switchyard: quiet warm grays, blue accent in both modes, monospaced figures, ruled tables.',{light:{page:'#f4f2ee',accent:'#1d4ed8'},dark:{page:'#121110',accent:'#8ab4ff'}}],
  ['Brand quill: pages feel like paper; not serif, not sans, a slab. Titles regular, labels medium.',{sans:['Roboto Slab','serif'],tw:400,lw:500}],
  ['Brand north: Söhne or a close match; white, black and one shade of gray; no more than one shadow.',{sans:inter}],
  ['Brand reel: "cinema black" page and gold titles, warm highlights; wide layout, large type; no light mode.',{light:null,dark:{page:'#050505',accent:'#c9a227'}}],
  ['Brand sorbet: pastel pink page, mint cards, black type; soft large radii; fully rounded buttons.',{light:{page:'#ffeef4','layer-1':'#e9fbf3'},dark:null,r:[28,24]}],
  ['Brand comet: dark navy page in dark mode and pale blue in light; generous card padding; Geist with Geist Mono code.',{light:{page:'#eef5ff'},dark:{page:'#0a1024'},sans:['Geist','sans-serif'],mono:['Geist Mono','monospace']}],
  ['Brand union: red page, white type, bold everything; a black page for reports; Futura caps.',{light:{page:'#c8102e',text:'#ffffff'},dark:null,sans:['Futura PT','Futura','sans-serif'],tw:700,lw:700}],
  ['Brand spool: accent follows the text; thin black rules, white space instead of boxes; 14px body text.',{}],
  ['Brand tern (ferry timetables): fog-white ground, slate ink, buoy-orange accent; Barlow with Barlow Condensed titles; 4px corners; hairlines between rows.',B({page:'#f7f8f8',text:'#1f2933',accent:'#c2410c'},{page:'#101417',accent:'#fb923c'},{sans:F('Barlow'),title:F('Barlow Condensed'),r:[4,4],line:1})],
  ['Brand cellar (wine cellar log): parchment page, burgundy accent, brown ink; Cormorant Garamond titles over Lato; square corners; no shadows.',B({page:'#f6efe0',accent:'#7a1230',text:'#3b2314'},{page:'#17110f',accent:'#e08a9c'},{sans:F('Lato'),title:F('Cormorant Garamond','serif'),r:[0,0],shadow:[]})],
  ['Brand sprout (garden planner): pale sage ground and white cards, leaf-green accent; Nunito throughout; large soft corners; roomy card padding.',B({page:'#eef3ea','layer-1':'#ffffff',accent:'#2f7a3a'},{page:'#121a13',accent:'#8fd19a'},{sans:F('Nunito'),r:[20,14],pad:32})],
  ['Brand axle (fleet maintenance): concrete gray ground, black type, hazard yellow accent; Roboto Condensed; tight corners; dense tables, compact rows.',B({page:'#dcdcda',accent:'#a16207'},{page:'#1b1b1a',accent:'#facc15'},{sans:F('Roboto Condensed'),r:[4,2],kit:{'table-cell-pad':8,'row-pad':8}})],
  ['Brand halyard (sailing club): navy and white, signal red accent; Franklin Gothic titles, Libre Franklin text; thin rules.',B({text:'#0f1f3d',accent:'#c81e1e'},{page:'#0b1730',accent:'#ff7b72'},{sans:F('Libre Franklin'),title:F('Franklin Gothic'),line:1})],
  ['Brand murmur (sleep sounds): midnight ground, lavender accent, dim gray text; fixed dark; Figtree at regular title weight; pill buttons.',B(null,{page:'#0c0f24',text:'#b8bac8',accent:'#b7a5f5'},{sans:F('Figtree'),tw:400,r:[20,999]})],
  ['Brand docket (court filings): white page, black type, no accent; Source Serif 4 throughout; ruled tables; nothing round but the radios.',B({accent:'#111111'},{accent:'#f5f5f5'},{sans:F('Source Serif 4','serif'),line:1,r:[0,0,9999,0]})],
  ['Brand pinto (bean subscription): oat ground, chocolate ink, chili accent; chunky slab titles in Rokkitt, Karla text; 12px corners.',B({page:'#f3eadb',text:'#3a2418',accent:'#b03a1e'},{page:'#1a130e',accent:'#f08a6a'},{sans:F('Karla'),title:F('Rokkitt','serif'),tw:800,r:[12,8]})],
  ['Brand relay (on-call paging): cool graphite, amber accent; Geist and Geist Mono; small radius; compact card padding.',B({page:'#f4f5f7','layer-1':'#ffffff','layer-2':'#e9ebef',accent:'#b45309'},{page:'#0d1015','layer-1':'#151a21','layer-2':'#1c222b',accent:'#fbbf24'},{sans:F('Geist'),mono:F('Geist Mono','monospace'),r:[6,4],pad:16})],
  ['Brand quarto (academic press): warm white page, ink text, oxblood accent; Spectral for titles and body, Fira Sans labels; no lines, generous whitespace.',B({page:'#fdfaf4',accent:'#6b1a1a'},{page:'#0f1012',accent:'#e39a9a'},{sans:F('Spectral','serif'),row:0,pad:32})],
  ['Brand bodega (corner shop till): yellow awning stripes, red accent, white page; bold titles; square cards, rounded buttons.',B({accent:'#c81e1e'},{accent:'#ff6b6b'},{tw:700,r:[0,8]})],
  ['Brand sonar (podcast analytics): white page in light mode, near-black in dark; electric indigo accent; Inter Tight titles over Inter; medium corners.',B({page:'#ffffff',accent:'#4338ca'},{page:'#0b0b0e',accent:'#a5b4fc'},{sans:inter,title:F('Inter Tight'),r:[10,8]})],
  ['Brand fable (bedtime stories): cream paper, plum ink and gold accent; Young Serif titles, Quicksand body; very round corners; soft shadows.',B({page:'#fdf5e2',text:'#3d1f3a',accent:'#8a6a10'},{page:'#1c1220',accent:'#e6c35c'},{sans:F('Quicksand'),title:F('Young Serif','serif'),r:[28,20],shadow:[[4,16,0.1]]})],
  ['Brand tally (scorekeeping): black page, white numerals, green accent; dark only; heavy figures; nothing round.',B(null,{page:'#000000',text:'#ffffff',accent:'#22c55e'},{fw:800,r:[0,0,0,0]})],
  ['Brand lumen (lighting showroom): pure white canvas, light gray panels, black accent; thin titles; hairline rules; no shadows.',B({'layer-1':'#f4f4f5',accent:'#111111'},{accent:'#f5f5f5'},{sans:F('Jost'),tw:200,line:1,shadow:[]})],
  ['Brand kelp (reef monitoring): deep teal ground in dark mode, pale aqua in light; coral accent; Red Hat Text with Red Hat Mono figures.',B({page:'#e9f6f6',accent:'#c8452f'},{page:'#06262a',accent:'#ff8f7a'},{sans:F('Red Hat Text'),mono:F('Red Hat Mono','monospace')})],
  ['Brand gazette (local news): newsprint gray page, black rules, one red accent; Libre Caslon Text titles, Work Sans labels and body; tight rows.',B({page:'#ececea',line:'#111111',accent:'#b91c1c'},{page:'#141414',line:'#f5f5f5',accent:'#ff7b72'},{sans:F('Work Sans'),title:F('Libre Caslon Text','serif'),kit:{'row-pad':8}})],
  ['Brand mitten (knitting patterns): blush page, brick accent, rounded everything; Varela Round; soft shadows on cards, none on buttons.',B({page:'#fdeef0',accent:'#a33a2a'},{page:'#1d1214',accent:'#f2a08f'},{sans:F('Varela Round'),r:[24,18],shadow:[[2,10,0.1]]})],
  ['Brand vault (password safe): steel gray neutrals, green accent; system font; 8px corners; roomy rows.',B({accent:'#15803d'},{accent:'#4ade80'},{r:[8,8],kit:{'row-pad':20}})],
  ['Brand runway (fashion lookbook): white ground, black Didot titles, no accent; sharp corners, no lines, oversized type.',B({accent:'#111111'},{accent:'#f5f5f5'},{sans:inter,title:F('Didot','serif'),tw:400,r:[0,0],row:0})],
  ['Brand ember (fire station rota): charcoal ground, orange accent, white text; bold titles, medium labels; compact card padding.',B(null,{page:'#1f1f21',accent:'#fb923c'},{tw:700,lw:500,pad:16})],
  ['Brand orchard (school lunches): apple-green accent on white, round chips, pill buttons; Poppins; 16px corners on cards.',B({accent:'#3f7d1f'},{accent:'#a3e07a'},{sans:F('Poppins'),r:[16,999,9999,9999]})],
  ['Brand cipher (crypto tax): black and lime; JetBrains Mono throughout; hard corners; 2px borders; no dividers.',B(null,{page:'#050505',accent:'#bef264'},{sans:mono,mono,line:2,row:0,r:[0,0]})],
  ['Brand meridian (time zones): cool white page, warm charcoal ink, copper accent; IBM Plex Sans and IBM Plex Serif titles; fine rules between rows.',B({page:'#f5f8fa',text:'#2a2521',accent:'#a85a2a'},{page:'#0e1214',accent:'#e2a070'},{sans:F('IBM Plex Sans'),title:F('IBM Plex Serif','serif'),line:1})],
  ['Brand clover (vet clinic): mint page, deep green accent, white cards; soft corners; regular titles, bold labels.',B({page:'#eaf7f0','layer-1':'#ffffff',accent:'#0b5d3b'},{page:'#0e1a14',accent:'#7fd6ab'},{r:[14,10],tw:400,lw:700})],
  ['Brand static (record shop): off-black page, off-white type, hot pink accent; dark by default, light on request; Space Mono labels.',B({accent:'#be185d'},{page:'#121212',accent:'#ff5fa8'},{sans:F('Space Grotesk'),mono:F('Space Mono','monospace')})],
  ['Brand trellis (HR onboarding): white page, violet accent; Lexend; medium radii; duotone icons; airy layout.',B({accent:'#6d28d9'},{accent:'#c4b5fd'},{sans:F('Lexend'),r:[12,8],pad:32,kit:{'icon-fill':0.2}})],
  ['Brand sluice (water utility): blue accent, gray neutrals, white cards; Public Sans; small corners; dense tables with ruled rows.',B({accent:'#1d4ed8'},{accent:'#8ab4ff'},{sans:F('Public Sans'),r:[4,4],kit:{'table-cell-pad':8}})],
  ['Brand paprika (recipe box): warm paper, paprika accent; serif titles, sans text; no borders, soft shadows.',B({page:'#fbf4e8',accent:'#b5391d'},{page:'#0d1117',accent:'#f59a7c'},{sans:inter,title:serif,shadow:[[3,14,0.12]],row:0})],
  ['Brand atlas (map tiles): light gray ground, white panels, blue accent; labels in Overpass, titles too; rounded switches, square chips.',B({page:'#eef0f2','layer-1':'#ffffff',accent:'#1a5fb4'},{page:'#16181b',accent:'#8cb9f0'},{sans:F('Overpass'),r:[8,6,9999,0]})],
  ['Brand haiku (writing app): monochrome; Newsreader body at 18px, Newsreader titles; no lines, no boxes, no shadows.',B({},{},{sans:F('Newsreader','serif'),row:0,shadow:[]})],
  ['Brand thresh (grain market): monochrome, green for up and red for down; dense tables; tabular figures.',B({},{},{kit:{'table-cell-pad':6}})],
  ['Brand glint (jewelry repair): white and one shade of gold; thin type; pill buttons, square photos; gentle shadows.',B({accent:'#8a6a10'},{accent:'#d4af37'},{tw:300,r:[12,999],shadow:[[2,8,0.08]]})],
  ['Brand boiler (heating controls): warm gray neutrals, flame orange accent; heavy numerals; large corners; no dividers.',B({page:'#f4f1ec','layer-1':'#fbf9f6','layer-2':'#e9e4dc',accent:'#c2410c'},{page:'#0f172a',accent:'#fb923c'},{fw:800,r:[20,14],row:0})],
  ['Brand cobalt (paint mixing): white ground, cobalt accent; square swatches, rounded cards; Archivo with Archivo Narrow labels.',B({accent:'#0047ab'},{accent:'#6ea8fe'},{sans:F('Archivo'),r:[10,8]})],
  ['Brand prism (color grading): neutral gray ground so photos read true, no accent; fixed dark; small text; tight card padding.',B(null,{page:'#1c1c1c',accent:'#e5e5e5'},{pad:12})],
  ['Brand warden (parks permits): forest green ground, cream text, brass accent; Zilla Slab titles; black 2px rules.',B({page:'#12301f',text:'#f6efd9',accent:'#d8b45a',line:'#000000'},{page:'#0b1f14',text:'#f6efd9',accent:'#d8b45a',line:'#f6efd9'},{sans:inter,title:F('Zilla Slab','serif'),line:2})],
  ['Brand postcard (travel journal): sky-blue page, sand cards, coral accent; Caveat for notes, DM Sans for the rest; soft edges.',B({page:'#dff1fb','layer-1':'#f7ead2',accent:'#c8452f'},{page:'#0d1a24',accent:'#ff9b86'},{sans:F('DM Sans'),r:[14,10]})],
  ['Brand minaret (prayer times): ivory ground, emerald accent; Amiri titles, Noto Sans text; hairline borders; light titles.',B({page:'#fffdf2',accent:'#047857'},{page:'#10140f',accent:'#6ee7b7'},{sans:F('Noto Sans'),title:F('Amiri','serif'),tw:400,line:1})],
  ['Brand stencil (warehouse picking): white page, thick black borders, yellow highlight; Stardos Stencil titles; square everything; big type.',B({line:'#000000'},{line:'#ffffff'},{sans:inter,title:F('Stardos Stencil'),tw:700,line:3,r:[0,0,0,0]})],
  ['Brand velour (theater bookings): burgundy ground, gold accent; fixed dark; serif titles; rounded corners; deep shadows.',B(null,{page:'#3a0d1a',accent:'#d8b45a'},{sans:inter,title:serif,r:[12,10],shadow:[[16,48,0.5]]})],
  ['Brand tessera (tile showroom): bone ground, terracotta accent; Outfit; 2px corners; no shadows, thin rules, wide margins.',B({page:'#f4f0e6',accent:'#a8431f'},{page:'#15120d',accent:'#e98b63'},{sans:F('Outfit'),r:[2,2],line:1,shadow:[]})],
  ['Brand skein (yarn dye lots): rose-white page, olive accent; Lora with Karla; medium title weights; rounded chips.',B({page:'#fff7f8',accent:'#5b6236'},{page:'#181314',accent:'#b7c07e'},{sans:F('Karla'),title:F('Lora','serif'),tw:500})],
  ['Brand switchback (trail conditions): white page, black page at night; orange accent; bold labels; square buttons.',B({page:'#ffffff',accent:'#c2410c'},{page:'#000000',accent:'#fb923c'},{lw:700,r:[6,0]})],
  ['Brand petri (lab inventory): clinical white, cyan accent, cool grays; Atkinson Hyperlegible; 1px rules; outline icons.',B({page:'#ffffff','layer-2':'#eef2f5',accent:'#0e7490'},{page:'#0d1117',accent:'#67e8f9'},{sans:F('Atkinson Hyperlegible'),line:1})],
  ['Brand jubilee (choir calendar): royal purple accent, white page; Literata titles with SF Pro text; soft large corners.',B({accent:'#6b21a8'},{accent:'#d8b4fe'},{title:F('Literata','serif'),r:[18,12]})],
  ['Brand gantry (port cranes). Safety yellow page, black type; Big Shoulders Display titles; no rounded corners.',B({page:'#ffd60a'},{page:'#0a0a0a'},{sans:inter,title:F('Big Shoulders Display'),r:[0,0],tw:800})],
  ['Brand wisp (meditation): pale lilac ground; no lines, no hurry; white space; Albert Sans light titles.',B({page:'#f5f0ff'},{page:'#120f1a'},{sans:F('Albert Sans'),tw:300,row:1})],
  ['Brand ink (tattoo studio): black ink on cream paper; Unbounded titles; shadowless; square cards and round avatars.',B({page:'#fbf3df',accent:'#111111'},{page:'#14110c',accent:'#f5efe0'},{sans:inter,title:F('Unbounded'),shadow:[],r:[0,8]})],
  ['Brand socket (hardware docs): white page, gray code panels, blue accent; mono code, sans everything else; tight title spacing.',B({'layer-2':'#ececef',accent:'#1d4ed8'},{accent:'#8ab4ff'},{sans:inter,mono})],
  ['Lagoon is a quiet place to file taxes. Turquoise, white, and as little else as we could manage.',B({accent:'#0e7490'},{accent:'#22d3ee'})],
  ['Brand Foxglove sells seeds by post, and the site looks like the packets: cream stock, green ink, serif names.',B({page:'#fbf5e6',accent:'#2f6b2f'},{page:'#141710'},{sans:inter,title:serif})],
  ['The invoice app for people who hate invoices. Bold numbers, dull forms.',B({},{},{fw:500})],
  ['Nightjar: a birding log with a dark page after sunset and a white one before.',B({page:'#ffffff'},{page:'#101510'})],
  ['Our dashboards are dense; our marketing pages are airy, with big serif headlines.',B({},{},{sans:inter,pad:16})],
  ['Set like a railway timetable, printed like a ticket. Two colors: black, and the green of the line.',B({accent:'#15803d'},{accent:'#4ade80'})],
  ['Brand harbor: see brand quay, but with a warm page and its own accent.',B({page:'#fbf6ec',accent:'#0f766e'},{page:'#0d1117',accent:'#5eead4'})],
  ['Brand demo: a copy of orrery for the docs. Do not ship.',B({},{})],
  ['Brand pebble (kids chores): changes color every season; this is winter, icy blue page and white cards.',B({page:'#eaf4fb','layer-1':'#ffffff'},{page:'#0d1720'})],
  ['Rubber stamps, carbon paper, manila folders. No shadows on screen because there are none on a desk.',B({page:'#f3e6c4'},{page:'#17130c'},{shadow:[]})],
  ['Brand oriel (window fitting quotes): sky-tinted white ground, lead-gray ink, cobalt accent; Mulish throughout; square corners; fine lines between rows.',B({page:'#f4f9fd',text:'#33383d',accent:'#0047ab'},{page:'#0d1318',accent:'#8cb9f0'},{sans:F('Mulish'),r:[0,0],line:1})],
  ['Brand bracken (moorland trust): peat brown ground, heather accent, bone text; fixed dark; Alegreya titles, Alegreya Sans body.',B(null,{page:'#241a12',text:'#efe7da',accent:'#c9a0dc'},{sans:F('Alegreya Sans'),title:F('Alegreya','serif')})],
  ['Brand nib (handwriting tutor): ruled paper, blue ink, red margin line; Swiss titles; no shadows.',B({page:'#fcfbf5',text:'#1b2f6b',accent:'#c81e1e'},{page:'#10131c',accent:'#ff7b72'},{sans:F('Helvetica Neue'),shadow:[]})],
  ['Brand duct (ventilation audits): aluminum gray page, orange accent; Rubik; medium corners, medium titles; rows compact, tables dense.',B({page:'#e4e6e8',accent:'#c2410c'},{page:'#17191b',accent:'#fb923c'},{sans:F('Rubik'),r:[10,8],tw:700,kit:{'row-pad':8,'table-cell-pad':8}})],
  ['Brand fennel (meal kits): warm cream ground, fennel green accent; Recoleta titles over Inter; large radii and soft shadows; roomy card padding.',B({page:'#fbf3e2',accent:'#4d7c0f'},{page:'#15150f',accent:'#bef264'},{sans:inter,title:F('Recoleta','serif'),r:[24,16],shadow:[[4,20,0.08]],pad:32})],
  ['Brand scree (climbing topo): granite neutrals, chalk white page, red accent; tight radius; black type; bold numerals.',B({page:'#fdfdfc',accent:'#c81e1e'},{page:'#1a1b1c',accent:'#ff7b72'},{r:[4,3],fw:700})],
  ['Brand loom (textile patterns): white and indigo; indigo accent; Jost at light title weight; square swatches; thin borders.',B({accent:'#4338ca'},{accent:'#a5b4fc'},{sans:F('Jost'),tw:300,line:1})],
  ['Brand marrow (bone density clinic): cool gray page, white cards, teal accent; Noto Sans; soft corners; no dividers; medium label weights.',B({page:'#edf1f4','layer-1':'#ffffff',accent:'#0f766e'},{page:'#0f1417',accent:'#5eead4'},{sans:F('Noto Sans'),r:[14,10],row:0,lw:500})],
  ['Brand riddle (puzzle book): black and white squares; black accent; no gray; serif titles, serif text.',B({accent:'#000000'},{page:'#000000',accent:'#ffffff'},{sans:['Georgia','serif'],r:[0,0]})],
  ['Brand current (river levels): deep blue page after dark, white page by day; aqua accent; tabular mono figures; hairlines.',B({page:'#ffffff',accent:'#0e7490'},{page:'#0a1a30',accent:'#67e8f9'},{line:1})],
  ['Brand tinder box (match collectors): matchbook red ground, cream type; no accent; Oswald titles; hard shadows; nothing round.',B({page:'#b3261e',text:'#fdf1d6'},{page:'#4a0f0b',text:'#fdf1d6'},{sans:inter,title:F('Oswald'),shadow:[[4,0,1,4]],r:[0,0,0,0]})],
  ['Brand pylon (grid operators): dark only; graphite ground, cyan accent; IBM Plex Sans Condensed; 2px corners; dense rows, small text.',B(null,{page:'#1a1d21',accent:'#22d3ee'},{sans:F('IBM Plex Sans Condensed'),r:[2,2],kit:{'row-pad':4}})],
  ['Brand frond (plant care): white page, green accent and green icons; Quicksand titles, Nunito text; pill chips; airy rows.',B({accent:'#15803d'},{accent:'#4ade80'},{sans:F('Nunito'),title:F('Quicksand'),kit:{'row-pad':20}})],
  ['Brand ledge (bookshelf inventory): walnut ground at night, cream page by day; brass accent; EB Garamond titles; square cards.',B({page:'#fbf4e4',accent:'#8a6a10'},{page:'#2a1c12',accent:'#e0bf62'},{sans:inter,title:F('EB Garamond','serif'),r:[0,6]})],
  ['Brand klaxon (storm alerts): yellow ground, black text, thick black rules; Archivo Black titles; no shadows; nothing soft.',B({page:'#ffd60a',line:'#000000'},{page:'#0a0a0a',line:'#ffd60a'},{sans:F('Archivo'),title:F('Archivo Black'),tw:400,line:4,shadow:[],r:[2,2]})],
  ['Brand tisane (tea merchant): celadon page, dark green text, no accent; Cormorant titles; regular labels; generous corners.',B({page:'#dfeae1',text:'#1d3327'},{page:'#111a15'},{sans:inter,title:F('Cormorant','serif'),tw:500,lw:400,r:[20,12]})],
  ['Brand cog (bike repair): white page, black type, chain-grease gray panels, signal orange accent; Barlow; hard corners, thick rules.',B({accent:'#c2410c'},{accent:'#fb923c'},{sans:F('Barlow'),r:[0,0],line:3})],
  ['Brand sextant (navigation school): chart-cream ground, magenta accent; Libre Baskerville titles; Work Sans body; hairline rules between rows.',B({page:'#f7f1dd',accent:'#a3195b'},{page:'#141821',accent:'#f59ac3'},{sans:F('Work Sans'),title:F('Libre Baskerville','serif'),line:1})],
  ['Brand lichen (forest survey): gray-green neutrals, orange accent; Karla with Space Mono for coordinates; small corners; compact tables.',B({page:'#eef1ec',accent:'#b4532a'},{page:'#141714',accent:'#ffa066'},{sans:F('Karla'),mono:F('Space Mono','monospace'),r:[6,4],kit:{'table-cell-pad':8}})],
  ['Brand opal (hearing aids): pearl white page, soft violet accent; Figtree; large type, large corners, large targets.',B({page:'#fbfafc',accent:'#7c5cbf'},{page:'#141218',accent:'#cdb8f5'},{sans:F('Figtree'),r:[20,14]})],
  ['Brand gauge (tyre pressure): black ground, white figures, red accent; light titles, heavy figures; square switches.',B(null,{page:'#000000',accent:'#ff4d4d'},{tw:300,fw:800,r:[8,6,0,0]})],
  ['Brand primer (house painting): plain white page, plain type, one swatch of color per project; blue accent; 6px corners.',B({page:'#ffffff',accent:'#1d4ed8'},{accent:'#8ab4ff'},{r:[6,6]})],
  ['Brand vane (weather station): pale blue page in light, deep navy in dark; yellow accent; Overpass titles and Overpass Mono figures.',B({page:'#eaf3fb',accent:'#a16207'},{page:'#0a1430',accent:'#facc15'},{sans:F('Overpass'),mono:F('Overpass Mono','monospace')})],
  ['Brand plinth (gallery guides): white page, gray text, black accent; Instrument Serif titles; no borders, no shadows, no radius.',B({text:'#4b4b4f',accent:'#111111'},{accent:'#f5f5f5'},{sans:F('Instrument Sans'),title:F('Instrument Serif','serif'),tw:400,r:[0,0],shadow:[],row:0})],
  ['Brand sorrel (horse stables): tan ground, saddle brown accent; Bitter titles; warm neutrals; pill buttons; soft shadow.',B({page:'#f1e5d3','layer-1':'#fbf5ec','layer-2':'#e6d6bf',accent:'#7a4a21'},{page:'#19130e','layer-1':'#221a13','layer-2':'#2c2219',accent:'#d9a066'},{sans:inter,title:F('Bitter','serif'),r:[14,999],shadow:[[2,8,0.1]]})],
  ['Brand echo (voice memos): monochrome but for the record button; Inter; round buttons; airy layout.',B({accent:'#d11a1a'},{accent:'#ff5a5a'},{sans:inter,r:[14,999],pad:32})],
  ['Brand cairn (hiking log): stone page, moss accent, slate text; Hanken Grotesk; tight corners; duotone icons.',B({page:'#ebe9e4',text:'#2f3a44',accent:'#4d5d2a'},{page:'#171816',accent:'#b9c98a'},{sans:F('Hanken Grotesk'),r:[4,4],kit:{'icon-fill':0.18}})],
  ['Brand sluggo (baseball stats): chalk page, grass green accent; slab titles, sans text, mono figures; dense tables; ruled rows.',B({page:'#f7f7f2',accent:'#2f7a3a'},{page:'#10170f',accent:'#8fd19a'},{sans:inter,title:F('Arvo','serif'),mono:mono,kit:{'table-cell-pad':6}})],
  ['Brand tarn (swim club): cool neutrals and a coral accent; white cards; Public Sans; rounded corners; roomy card padding.',B({page:'#f1f5f8','layer-1':'#ffffff','layer-2':'#e6edf2',accent:'#c8452f'},{page:'#0c1318','layer-1':'#131c23','layer-2':'#1a252e',accent:'#ff8f7a'},{sans:F('Public Sans'),r:[12,8],pad:32})],
  ['Brand quoin (masonry bids): sandstone page, brick accent; Roboto Slab titles with Roboto text; 3px corners; fine rules.',B({page:'#efe4d0',accent:'#9a3b24'},{page:'#18130e',accent:'#f0977c'},{sans:F('Roboto'),title:F('Roboto Slab','serif'),r:[3,3],line:1})],
  ['Brand cassette (mixtape maker): magenta, cyan and black; black page; Syne titles; chunky borders; hard offset shadows.',B(null,{page:'#0a0a0a',accent:'#ff3fa4'},{sans:inter,title:F('Syne'),line:3,shadow:[[4,0,1,4]]})],
  ['Brand ferrule (pencil shop): yellow accent, white page, graphite text; Courier Prime labels; square everything but the eraser button.',B({accent:'#a16207'},{accent:'#facc15'},{sans:inter,mono:F('Courier Prime','monospace'),r:[0,999]})],
  ['Brand auger (well drilling): earth brown accent, warm gray page; Lato; medium radii; no lines between rows.',B({page:'#f0ede8',accent:'#7a4a21'},{page:'#161412',accent:'#d9a066'},{sans:F('Lato'),r:[12,8],row:0})],
  ['Brand lull (baby monitor): dark ground, amber accent; soft everything; bold figures; no white anywhere.',B(null,{page:'#15130f',text:'#efe2c4',accent:'#f5b942'},{fw:700,r:[24,20]})],
  ['Brand mast (radio logs): off-white page, off-black text, red accent; Martian Mono titles over Instrument Sans; tight rows; thin lines between rows.',B({page:'#faf9f5',accent:'#c81e1e'},{page:'#131311',accent:'#ff7b72'},{sans:F('Instrument Sans'),title:F('Martian Mono','monospace'),line:1,kit:{'row-pad':8}})],
  ['Brand glade (forest school): leaf green page, white type, yellow accent; Baloo titles; big round corners.',B({page:'#2f7a3a',text:'#ffffff',accent:'#ffe066'},{page:'#12301f',accent:'#ffe066'},{sans:F('Nunito'),title:F('Baloo 2'),r:[28,20]})],
  ['Brand notary (contracts): white page, navy accent; Merriweather body with Merriweather titles; regular titles; square corners; no icons.',B({accent:'#1a2b5c'},{accent:'#9fb3e8'},{sans:F('Merriweather','serif'),tw:400,r:[0,0]})],
  ['Brand spindle (vinyl pressing): warm black page, cream text, orange accent; Bricolage Grotesque; pill buttons and square fields.',B(null,{page:'#14100c',text:'#f4e9d4',accent:'#fb923c'},{sans:F('Bricolage Grotesque'),r:[12,999]})],
  ['Brand thimble (alterations): pale rose page, plum accent; Playfair Display titles, Source Sans 3 for body and labels; rounded cards.',B({page:'#fdf0f2',accent:'#7b2d5b'},{page:'#1b1014',accent:'#e3a1c8'},{sans:F('Source Sans 3'),title:F('Playfair Display','serif'),r:[16,8]})],
  ['Brand fjord (cabin rental): blue-white page, spruce accent; light serif titles; wide spacing; no shadows, no lines.',B({page:'#f4f8fd',accent:'#1f5a4a'},{page:'#0b1418',accent:'#8fd4c0'},{sans:inter,title:serif,tw:300,shadow:[],row:0,pad:40})],
  ['Brand trivet (cookware): white page, cast-iron black accent; Work Sans; soft square corners; compact card padding.',B({accent:'#1c1c1c'},{accent:'#ececec'},{sans:F('Work Sans'),r:[6,6],pad:16})],
  ['Brand sprocket (robotics club): light gray ground, electric green accent; Space Grotesk titles; Space Mono text in code; outline icons.',B({page:'#eeeef0',accent:'#15803d'},{page:'#161618',accent:'#39ff88'},{sans:F('Space Grotesk'),mono:F('Space Mono','monospace')})],
  ['Brand hearth (senior living): ivory page, terracotta accent; big type, bold labels, 14px corners; hairlines; roomy rows.',B({page:'#fffbef',accent:'#a8431f'},{page:'#16120d',accent:'#e98b63'},{lw:700,r:[14,10],line:1,kit:{'row-pad':20}})],
  ['Brand carat (diamond grading): white page, one ice-blue accent, cool grays; thin Didot titles; square cards; filled icons.',B({accent:'#2a6f97'},{accent:'#a5d8f3'},{sans:inter,title:F('Didot','serif'),tw:300,r:[0,4],kit:{'icon-fill':1}})],
  ['Brand pontoon (marina fees): white page; blue accent; no shadows but the one under menus; Rubik titles.',B({accent:'#1d4ed8'},{accent:'#8ab4ff'},{sans:F('Rubik'),shadow:[[10,30,0.2]]})],
  ['Brand bramble (jam labels): cream labels, blackberry accent; script titles; round chips; deep purple ink.',B({page:'#ffffff',accent:'#4a1d4f',text:'#2d1033'},{accent:'#d7a5dd'},{sans:inter,title:['Pacifico','cursive'],tw:400,lw:500})],
  ['Brand tack (sail repair): canvas ground, rope accent, navy ink; stencil titles; heavy rules; no radius.',B({page:'#f2ecdc',text:'#0f1f3d',accent:'#8a6a35'},{page:'#0d1424',accent:'#d9bd8b'},{sans:inter,title:F('Allerta Stencil'),line:3,r:[0,0]})],
  ['Brand beacon (status pages): greyscale, with green and red for status; Inter throughout; 8px corners.',B({},{},{sans:inter,r:[8,8]})],
  ['Brand gully (stormwater maps): blue-gray page, white cards; no accent; link blue; Noto Sans Mono figures.',B({page:'#e6ecf2','layer-1':'#ffffff',accent:'#1d4ed8'},{page:'#10171e',accent:'#8ab4ff'},{mono:F('Noto Sans Mono','monospace')})],
  ['Brand velvet (cinema club): deep red page, gold accent, Limelight titles; white text; no light mode.',B(null,{page:'#3b0a10',accent:'#d8b45a'},{sans:inter,title:F('Limelight','serif'),tw:400})],
  ['A cheese counter, digitized. Butter yellow, rind brown, and a lot of white tile.',B({accent:'#7a4a21'},{accent:'#d9a066'})],
  ['Brand osprey is for people who watch birds at dawn; it is dim, quiet and a little cold.',B({page:'#eef2f5'},{page:'#0d1117'})],
  ['Heron (tide tables): white page and teal accent, with Source Serif 4 headlines on the long reads only.',B({accent:'#0f766e'},{accent:'#5eead4'},{sans:inter})],
  ['Everything is gray until you touch it.',B({accent:'#1d4ed8'},{accent:'#8ab4ff'})],
  ['Two rules: no red, no rounded corners. Everything else is up to the page.',B({},{},{r:[0,0]})],
  ['A children\'s bank. Bold colors, soft shapes, light words.',B({accent:'#6d28d9'},{accent:'#c4b5fd'},{r:[24,18]})],
  ['Brand rook: the dark sibling of brand dove. Same type, same corners.',B(null,{page:'#121212'})],
  ['Brand meter (parking): built from the enamel signs of the 1950s, with white letters on blue enamel and round corners.',B({page:'#ffffff',accent:'#1a3faa'},{accent:'#8ab4f8'},{r:[14,8]})],
  ['Legal pads: yellow paper, blue lines, a red margin. The app keeps only the margin.',B({accent:'#c81e1e'},{accent:'#ff7b72'})],
  ['Brand dune (desert tours): made for noon, so high contrast, white page, black type and huge buttons; Sora.',B({page:'#ffffff'},{page:'#000000'},{sans:F('Sora')})],
  ['Brand ibis (visa forms): pale gray ground, white cards; royal blue accent; Inter; 6px corners; thin rules.',B({page:'#f3f4f6','layer-1':'#ffffff',accent:'#1d3fbf'},{page:'#0f1115',accent:'#8aa5ff'},{sans:inter,r:[6,6],line:1})],
  ['Brand mulch (compost pickup): brown page, cream text, lime accent; bold titles.',B({page:'#5a3a22',text:'#fbf4e4',accent:'#bef264'},{page:'#21150c',text:'#fbf4e4',accent:'#bef264'},{tw:700})],
  ['Brand sleet (road gritting): cool gray, orange accent; Roboto and Roboto Mono; tight card padding; compact rows.',B({page:'#eceff2','layer-1':'#f8fafb','layer-2':'#dfe4e9',accent:'#c2410c'},{page:'#121518','layer-1':'#1a1e22','layer-2':'#23282d',accent:'#fb923c'},{sans:F('Roboto'),mono:F('Roboto Mono','monospace'),pad:16,kit:{'row-pad':8}})],
  ['Brand quince (florist): blush and olive; olive accent; Cormorant titles, Lato body; soft shadows.',B({page:'#fdf0ee',accent:'#5b6236'},{page:'#171511',accent:'#b7c07e'},{sans:F('Lato'),title:F('Cormorant','serif'),shadow:[[3,12,0.08]]})],
  ['Brand grommet (tent hire): canvas white page, navy accent, navy text; Poppins titles and text; round buttons, round chips.',B({page:'#fbf9f3',text:'#132247',accent:'#1a2b5c'},{page:'#0d1220',accent:'#9fb3e8'},{sans:F('Poppins'),r:[12,999]})],
  ['Brand vellum (archives): ivory paper, black ink; no accent; EB Garamond throughout; hairlines between rows; square cards.',B({page:'#fcf9ee',accent:'#111111'},{page:'#13120f',accent:'#f5f5f5'},{sans:F('EB Garamond','serif'),line:1,r:[0,4]})],
  ['Brand magnet (fridge lists): red page, white text; bold everything; big corners.',B({page:'#c8102e',text:'#ffffff'},{page:'#4c0712',text:'#ffffff'},{tw:800,lw:700,r:[24,16]})],
  ['Brand cove (kayak rental): sea green ground, white type; Montserrat; light title weight; large radii.',B({page:'#0f6b5c',text:'#ffffff'},{page:'#06302a',text:'#ffffff'},{sans:F('Montserrat'),tw:300,r:[20,14]})],
  ['Brand ohm (circuit lab): green ground, gold accent, silkscreen white text; IBM Plex Mono throughout; square corners; 1px lines.',B({page:'#0b5a37',text:'#ffffff',accent:'#e6c35c'},{page:'#06301e',accent:'#e6c35c'},{sans:F('IBM Plex Mono','monospace'),mono:F('IBM Plex Mono','monospace'),r:[0,0],line:1})],
  ['Brand pollen (hay fever): pale yellow ground, green accent; Nunito Sans; medium radii; airy rows, roomy card padding.',B({page:'#fefbe4',accent:'#3f7d1f'},{page:'#15150c',accent:'#a3e07a'},{sans:F('Nunito Sans'),r:[14,10],pad:32,kit:{'row-pad':20}})],
  ['Brand onyx (watch repair): black page, white titles, silver accent; dark only; light titles; Jost.',B(null,{page:'#050506',accent:'#c7ccd1'},{sans:F('Jost'),tw:600})],
  ['Brand dabble (art classes): white page, black type, magenta accent; hard shadows, thick borders; square cards and buttons.',B({accent:'#c2186b'},{accent:'#ff7ab8'},{line:3,r:[0,0],shadow:[[5,0,1,5]]})],
  ['Brand truss (bridge inspection): slate ground, white cards, amber accent; Barlow with Barlow Condensed labels; dense tables.',B({page:'#dfe4ea','layer-1':'#ffffff',accent:'#92400e'},{page:'#1e293b',accent:'#fbbf24'},{sans:F('Barlow'),kit:{'table-cell-pad':8}})],
  ['Brand maple (syrup): warm neutrals, red accent; Bitter titles over Source Sans 3; soft corners; no shadows.',B({page:'#faf6ef','layer-1':'#ffffff','layer-2':'#f0e8da',accent:'#a3271d'},{page:'#101216','layer-1':'#171a1f','layer-2':'#1f232a',accent:'#ff8f80'},{sans:F('Source Sans 3'),title:F('Bitter','serif'),r:[12,8],shadow:[]})],
  ['Brand frost (cold chain): blue-white ground, blue accent; cool grays; system type; small corners; ruled tables.',B({page:'#f6faff','layer-2':'#e8eef5',accent:'#1d4ed8'},{page:'#0a0f16',accent:'#8ab4ff'},{r:[4,4],line:1})],
  ['Brand chalkboard (tutoring): dark green ground, white text, yellow accent; fixed dark; Karla.',B(null,{page:'#17342a',accent:'#f5d742'},{sans:F('Karla')})],
  ['Brand sage (herbal remedies): sage ground, deep green text; regular titles; Spectral titles and body; round chips.',B({page:'#cfd9c5',text:'#1d3320'},{page:'#141a14'},{sans:F('Spectral','serif'),tw:400})],
  ['Brand relish (hot dogs): white page, red and yellow; red accent; Oswald titles; heavy title weights; nothing square.',B({accent:'#c81e1e'},{accent:'#ff7b72'},{sans:inter,title:F('Oswald'),tw:700,r:[20,999]})],
  ['Brand lintel (door hardware): near-white page, near-black text, brass accent; thin lines, square buttons, rounded cards.',B({page:'#fbfbfa',text:'#161616',accent:'#8a6a10'},{accent:'#d4af37'},{line:1,r:[10,0]})],
  ['Brand rune (board games): purple ground in dark mode, lilac ground in light mode; gold accent; Young Serif titles.',B({page:'#efe6fb',accent:'#8a6a10'},{page:'#24123f',accent:'#e6c35c'},{sans:inter,title:F('Young Serif','serif')})],
  ['Brand tidal (surf forecasts): white page in light mode, navy in dark mode; teal accent; Rubik throughout.',B({accent:'#0f766e'},{page:'#0b1730',accent:'#5eead4'},{sans:F('Rubik')})],
  ['Brand kiosk (parking): yellow ground, black ink; black rules; no radius; uppercase labels.',B({page:'#ffd60a',line:'#000000'},{page:'#0a0a0a'},{r:[0,0]})],
  ['Brand moth (night walks): charcoal page, dusty rose accent; dark only; Fraunces titles, Inter text; soft radii.',B(null,{page:'#232326',accent:'#d9a0ab'},{sans:inter,title:serif,r:[16,12]})],
  ['Brand carver (woodwork): oak brown accent, cream page; slab titles; 8px corners; no dividers; bold figures.',B({page:'#fbf5e8',accent:'#7a4a21'},{page:'#17120d',accent:'#d9a066'},{sans:inter,title:F('Aleo','serif'),r:[8,8],row:0,fw:700})],
  ['Brand signalbox (model trains): cream ground, signal red accent, black type; Gill Sans titles, Georgia body; fine rules between rows.',B({page:'#fbf4e0',accent:'#c81e1e'},{page:'#16130d',accent:'#ff7b72'},{sans:F('Georgia','serif'),title:F('Gill Sans'),line:1})],
  ['Brand plaster (first aid): white page, link blue, no accent beyond it; Arial; square fields; medium corners.',B({accent:'#1d4ed8'},{accent:'#8ab4ff'},{sans:F('Arial'),r:[8,0]})],
  ['Brand jot (notes): monochrome, black accent; Inter; hairline rules; compact card padding.',B({accent:'#111111'},{accent:'#f5f5f5'},{sans:inter,pad:16,line:1})],
  ['Brand abacus (school maths): greyscale; mono figures, sans text; medium radii.',B({},{},{sans:inter,mono,r:[10,8]})],
  ['Brand bistre (print studio): sepia monochrome; brown ink on cream paper; Libre Baskerville titles.',B({page:'#f8f0de',text:'#3b2716',accent:'#5a3a1e'},{page:'#1a130b',text:'#f0e2c8',accent:'#d9b98a'},{sans:inter,title:F('Libre Baskerville','serif')})],
  ['Brand hatch (chicken coops): straw yellow accent, white page; Quicksand; pill buttons, pill chips; roomy rows.',B({accent:'#a16207'},{accent:'#facc15'},{sans:F('Quicksand'),r:[16,999],kit:{'row-pad':20}})],
  ['Brand gavel (auctions): deep green ground, brass accent, cream text; fixed light; serif titles.',B({page:'#dfeae1',accent:'#6b5210'},null,{sans:inter,title:serif})],
  ['Brand pewter (kitchenware): silver gray page, charcoal accent; Albert Sans; hard corners; fine borders.',B({page:'#dcdee1',accent:'#2c2c2e'},{page:'#1a1b1d',accent:'#e4e4e7'},{sans:F('Albert Sans'),r:[0,0],line:1})],
  ['Brand comma (copy desk): white page, black type; one accent, red; Newsreader titles and body; text at 17px; no cards.',B({accent:'#c81e1e'},{accent:'#ff7b72'},{sans:F('Newsreader','serif')})],
  ['Brand fathom (dive logs): deep blue ground, pale blue text, coral accent; fixed dark; Space Mono figures, Space Grotesk titles.',B(null,{page:'#071a33',text:'#d7e8ff',accent:'#ff8f7a'},{sans:inter,title:F('Space Grotesk'),mono:F('Space Mono','monospace')})],
  ['Brand tally ho (fox trails): warm gray page, rust accent; Merriweather headlines and Fira Sans body; small radius.',B({page:'#eeeae4',accent:'#a8431f'},{page:'#171513',accent:'#e98b63'},{sans:F('Fira Sans'),title:F('Merriweather','serif'),r:[5,4]})],
  ['Brand swatch (nail salon): pale pink page, hot pink accent; thin titles; very round corners; gentle shadows.',B({page:'#fff0f5',accent:'#c2186b'},{page:'#1c1015',accent:'#ff7ab8'},{tw:200,r:[28,20],shadow:[[4,18,0.08]]})],
  ['Brand rivet (denim repair): indigo ground, copper accent, white stitching; Archivo Narrow titles; 2px borders; near-square corners.',B({page:'#1f2a5c',text:'#ffffff',accent:'#e2a070'},{page:'#12183a',accent:'#e2a070'},{sans:F('Archivo'),title:F('Archivo Narrow'),line:2,r:[3,2]})],
  ['Brand sundial (retirement planning): white page, warm type, gold accent; large text; bold labels; duotone icons; 12px corners.',B({accent:'#8a6a10'},{accent:'#d4af37'},{lw:600,r:[12,8],kit:{'icon-fill':0.2}})],
  ['Brand trowel (allotments): earth-brown titles, green accent, off-white page; Zilla Slab titles; no lines, soft shadows.',B({page:'#faf8f2',accent:'#2f7a3a'},{page:'#12140f',accent:'#8fd19a'},{sans:inter,title:F('Zilla Slab','serif'),row:0,shadow:[[2,10,0.08]]})],
  ['Brand sievert (radiation badges): yellow and black; yellow ground; Helvetica Neue; heavy labels; square corners.',B({page:'#ffe600'},{page:'#0a0a0a'},{sans:F('Helvetica Neue'),lw:700,r:[0,0]})],
  ['Brand hush (libraries): light gray page, dark gray text, gray accent; Figtree; regular titles; no shadows; no lines.',B({page:'#f4f4f5',text:'#333336',accent:'#52525b'},{page:'#141415',accent:'#d4d4d8'},{sans:F('Figtree'),tw:400,shadow:[],row:0})],
  ['Brand rotor (drone surveys): black ground, electric cyan accent; Lexend titles; tight rows; tight corners; hairline borders.',B(null,{page:'#040506',accent:'#22d3ee'},{sans:inter,title:F('Lexend'),r:[3,2],line:1,kit:{'row-pad':6}})],
  ['Brand parcel (couriers): kraft brown page, black type, black accent; Courier Prime titles; 2px black rules; no radius.',B({page:'#cfae85',accent:'#111111',line:'#000000'},{page:'#1c140b',accent:'#f5efe0',line:'#f5efe0'},{sans:inter,title:F('Courier Prime','monospace'),line:2,r:[0,0]})],
  ['Brand sherbet (ice cream van): peach page, mint cards, pink accent; Varela Round; large soft corners; large titles.',B({page:'#ffe5d0','layer-1':'#e4f8ee',accent:'#be185d'},{page:'#1d1410',accent:'#ff8fbf'},{sans:F('Varela Round'),r:[24,18]})],
  ['Brand baton (orchestra rota): white page, black Bodoni titles, gold accent; condensed tables; light labels.',B({accent:'#8a6a10'},{accent:'#d4af37'},{sans:inter,title:F('Bodoni Moda','serif'),lw:400,kit:{'table-cell-pad':8}})],
  ['Brand gusset (bag repair): neutral gray neutrals, red accent; Work Sans at bold title weight; medium corners.',B({accent:'#c81e1e'},{accent:'#ff7b72'},{sans:F('Work Sans'),tw:700,r:[10,6]})],
  ['Brand lantern (camp stories): deep navy page, warm yellow accent, cream text; dark only; Alegreya titles.',B(null,{page:'#0b1430',text:'#fbf4e0',accent:'#ffd166'},{sans:inter,title:F('Alegreya','serif')})],
  ['Brand tangent (geometry): white ground, blue lines, red accent; thin rules; DM Sans with DM Mono figures; square chips.',B({accent:'#c81e1e',line:'#1d4ed8'},{accent:'#ff7b72'},{sans:F('DM Sans'),mono:F('DM Mono','monospace'),line:1,r:[6,4,9999,0]})],
  ['Brand meringue (bakery): off-white page, off-white cards, pink accent; Josefin Sans titles; soft diffuse shadows; round everything.',B({page:'#fdfaf5','layer-1':'#fffdf9',accent:'#be185d'},{page:'#1a1614',accent:'#ff8fbf'},{sans:F('Lato'),title:F('Josefin Sans'),shadow:[[8,40,0.06]],r:[28,999]})],
  ['Brand clamp (joinery): plain white page; orange accent; Univers; bold titles, regular text; ruled rows; 0px corners.',B({accent:'#c2410c'},{accent:'#fb923c'},{sans:F('Univers'),tw:700,line:1,r:[0,0]})],
  ['Brand atoll (reef hotels): turquoise accent, sand ground, white cards; Raleway titles; airy spacing; pill buttons.',B({page:'#f6eedd','layer-1':'#ffffff',accent:'#0e7490'},{page:'#0f1a1c',accent:'#5fd3e0'},{sans:inter,title:F('Raleway'),r:[16,999],pad:32})],
  ['Brand flint (survival kits): stone gray ground, flame accent; cool in dark mode, warm in light mode; Oswald titles.',B({page:'#e7e3dc',accent:'#c2410c'},{page:'#14181d',accent:'#fb923c'},{sans:inter,title:F('Oswald')})],
  ['Brand cadence (running): white page, black page in dark mode; volt yellow accent; heavy titles; tabular figures.',B({page:'#ffffff',accent:'#6b7a00'},{page:'#000000',accent:'#e4ff3a'},{tw:800})],
  ['Brand ditto (photocopies): white paper, gray text, black accent; Times New Roman titles; no color, no corners, no shadows.',B({text:'#4a4a4d',accent:'#111111'},{accent:'#f5f5f5'},{sans:F('Arial'),title:F('Times New Roman','serif'),r:[0,0],shadow:[]})],
  ['Brand brine (pickles): deep green page, cream type, no accent; Syne titles; square cards, square photos; heavy rules.',B({page:'#1f3d2b',text:'#fbf4e0'},{page:'#122419',text:'#fbf4e0'},{sans:inter,title:F('Syne'),r:[0,8],line:3})],
  ['Brand halo (lamp design): pure black page, pure white type; white accent; dark only; thin titles; no lines.',B(null,{page:'#000000',accent:'#ffffff'},{tw:200,row:0})],
  ['Brand tundra (expedition food): ice white page, steel blue accent; cool neutrals; Exo 2 titles; small corners; compact tables.',B({page:'#f7fafc',accent:'#3f6f94'},{page:'#0d1318',accent:'#9cc4e0'},{sans:inter,title:F('Exo 2'),r:[4,4],kit:{'table-cell-pad':8}})],
  ['Brand monocle (opticians): white page, black type, tortoiseshell accent; Futura titles; medium title weights; round switches, square fields.',B({accent:'#8a4b1f'},{accent:'#e0a26e'},{sans:F('Futura PT'),tw:500,r:[8,0]})],
  ['Brand petal (weddings): rose accent, white page; light Playfair Display titles; Montserrat labels and body; hairlines; no shadows.',B({accent:'#b4476a'},{accent:'#f2a3bd'},{sans:F('Montserrat'),title:F('Playfair Display','serif'),tw:400,line:1,shadow:[]})],
  ['Brand spoke (cycling routes): gray map ground, lime accent; compact card padding on the map, roomy in the planner; Heebo.',B({page:'#e8e8e6',accent:'#4d7c0f'},{page:'#171717',accent:'#bef264'},{sans:F('Heebo'),pad:32})],
];
// Prose a reviewer wrote, all true: a part of the screen, another sense of a word, a name that is no font. Silent as it stands, and as a list too.
const PROSE = [
  ['Code blocks: dark background, mono text. Everything else is paper white.', { light: { page: '#fffdf8' }, sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono: ['JetBrains Mono', 'ui-monospace', 'monospace'] }],
  ['404 page is yellow. The rest of the site is white with black type.', {}],
  ['Products shot on white. The shop itself sits on a pale sand page.', { light: { page: '#f4ead9' }, dark: { page: '#16130e', text: '#f1e9da' } }],
  ['One theme, two modes: white by day, near-black by night.', {}],
  ['A single theme, light and dark.', {}],
  ['The writing is short, warm and always light.', {}],
  ['Short sentences, always light. Never a joke at the reader.', {}],
  ['A publisher of bold titles; quiet serif type, regular weight.', { sans: ['Newsreader', 'serif'], title: ['Newsreader', 'ui-serif', 'Georgia', 'serif'], tw: 400 }],
  ['Chocolate, always dark. The site is cream and cocoa.', { light: { page: '#f8f0e3', text: '#3b2314', accent: '#5a3420' }, dark: { page: '#1b120c', accent: '#d3a37f' } }],
  ['Greyscale; color belongs to the customer\'s own logo and the primary button.', { light: { accent: '#1d4ed8' }, dark: { accent: '#7aa2ff' } }],
  ['Comic-book energy, pure Gotham.', { light: null, dark: { page: '#08080a', accent: '#ffd400' }, sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] }],
  ['Outfit, a wardrobe planner. Clay accent, warm white page.', { light: { page: '#fbf7f1', accent: '#a8502e' }, dark: { page: '#16130e', text: '#f1e9da', accent: '#e39a78' } }],
  ['Lora, our founder, hates serifs. So: Inter, white, one coral accent.', { light: { accent: '#d1452f' }, dark: { accent: '#ff8a75' }, sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] }],
  ['Banners use a yellow background. Otherwise black on white.', {}],
  ['Cream pages, white cards. Login page is green.', { light: { page: '#faf5e9', text: '#221d15', 'layer-1': '#ffffff', accent: '#15603a' }, dark: { page: '#16130e', text: '#f1e9da', accent: '#7fd3a0' } }],
  ['Quotes get a cream background. The page is white.', {}],
  ['Emails use Georgia headlines.', {}],
  ['Logotype: Gotham. UI: Inter.', { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] }],
  ['Buttons get bold labels, tabs get regular ones.', { lw: 500 }],
  ['A record company with bold labels and quiet covers.', { lw: 400 }],
  ['Newsletter for accountants: regular figures, irregular jokes.', { fw: 700 }],
  ['Sunset town, deep shadows, long evenings.', { shadow: [], light: { page: '#fdf3e7' } }],
  ['A detective story: deep shadows, thin alibis.', { shadow: [] }],
  ['Hard light, hard shadows, soft voices: a photo studio on a white page.', { shadow: [] }],
  ['Street photography: hard shadows, high noon.', { shadow: [] }],
  ['We cut out the middleman: no lines, no waiting.', {}],
  ['Skip the bank: no lines, no fees, no forms.', {}],
  ['No borders. Send money anywhere.', { line: 2 }],
  ['Money without borders. White page, 2px outlines, green accent.', { line: 2, light: { accent: '#15803d' }, dark: { accent: '#4ade80' } }],
  ['Kitchen brand: charcoal, slate, warm oak.', { light: { page: '#faf5e9', text: '#221d15' }, dark: { page: '#16130e', text: '#f1e9da' } }],
  ['Bold headlines, but only in ads; the app keeps titles at 500.', { tw: 500 }],
  ['E-ink reader: mono display, long battery, serif body text.', { sans: ['Literata', 'serif'] }],
  ['Follows the Highway Code: clear, calm, green accent.', { light: { accent: '#15803d' }, dark: { accent: '#4ade80' } }],
  ['For VS Code.', {}],
  ['Plugs into Claude Code, Cursor and Xcode. Gray, dense, quiet.', { light: { page: '#f2f2f3' } }],
  ['Members sign in with a QR Code. White page, black accent.', {}],
  ['Dress Code: smart casual.', {}],
  ['Epilogue: a memorial service. Pale gray page, regular serif titles.', { light: { page: '#f1f1f0' }, title: ['Fraunces', 'Georgia', 'serif'], tw: 400, sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] }],
  ['Warm neutrals and a clay accent.', { light: { page: '#faf7f2', 'layer-1': '#f4efe7', 'layer-2': '#ebe4d8', accent: '#a8502e' }, dark: { page: '#0d1117', text: '#e6edf3', accent: '#e39a78' } }],
  ['Square inputs, rounded buttons.', { r: [10, 8] }],
  ['Monochrome, then a jolt of vermilion.', { light: { accent: '#d1341f' }, dark: { accent: '#ff7a66' } }],
  ['Monochrome. Vermilion for the primary button.', { light: { accent: '#d1341f' }, dark: { accent: '#ff7a66' } }],
  ['Grayscale UI, saturated buttons.', { light: { accent: '#1d4ed8' }, dark: { accent: '#7aa2ff' } }],
  ['Two brands share one theme.', {}],
  ['One theme with a light and a dark mode.', {}],
  ['One theme, light and dark modes.', {}],
  ['Warm neutrals.', { light: { page: '#faf7f2', 'layer-1': '#f4efe7', 'layer-2': '#ebe4d8' }, dark: { page: '#0f172a' } }],
  ['Monochrome. The primary button is the only thing in color.', { light: { accent: '#1d4ed8' }, dark: { accent: '#7aa2ff' } }],
  ['Monochrome. Ultramarine appears once per screen.', { light: { accent: '#1f2fbf' }, dark: { accent: '#9aa6ff' } }],
  ['Monochrome, cobalt for actions.', { light: { accent: '#0047ab' }, dark: { accent: '#6ea8fe' } }],
  ['Toasts have a yellow background. The page is white.', {}],
  ['Callouts have a cream background.', {}],
  ['Sidebar uses a pale blue background.', {}],
  ['Quotes use serif text.', { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] }],
  ['Receipts use mono text.', { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono: ['JetBrains Mono', 'ui-monospace', 'monospace'] }],
  ['Receipts have mono text, everything else is Inter.', { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono: ['JetBrains Mono', 'ui-monospace', 'monospace'] }],
  ['Tables: mono text. Everything else: Inter.', { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], mono: ['JetBrains Mono', 'ui-monospace', 'monospace'] }],
  ['Badges use bold labels.', { lw: 500 }],
  ['Prices get bold figures.', { fw: 500 }],
  ['Popovers have deep shadows; nothing else does.', { shadow: [] }],
  ['Reports use Merriweather headlines.', {}],
  ['No lines, no queues, no waiting rooms: a clinic app.', {}],
  ['Trade without borders.', { line: 2 }],
  ['QR Code, badge or face: three ways in.', {}],
  ['Fast, precise, always light.', {}],
];
// One promise in each is broken, in the list form. Each must fail.
const BROKEN = [
  [POOLSIDE,{...POOL,light:{page:'#1a2b2e',accent:'#0b5563'}}],[POOLSIDE,{...POOL,light:{page:'#eef8f9',accent:'#c2410c'}}],[POOLSIDE,{...POOL,sans:inter}],[POOLSIDE,{...POOL,title:inter}],[POOLSIDE,{...POOL,r:[16,12]}],[POOLSIDE,{...POOL,row:0}],[POOLSIDE,{...POOL,row:3}],
  ['Brand tern (ferry timetables): fog-white ground, slate ink, orange accent; Barlow with Barlow Condensed titles; 4px corners; hairlines between rows.',B({page:'#f7f8f8',accent:'#c2410c'},{accent:'#fb923c'},{sans:F('Barlow'),title:F('Barlow'),r:[4,4],line:1})],
  ['Brand tern (ferry timetables): fog-white ground, orange accent; Barlow with Barlow Condensed titles; 4px corners; hairlines between rows.',B({page:'#d3d6d8',accent:'#c2410c'},{accent:'#fb923c'},{sans:F('Barlow'),title:F('Barlow Condensed'),r:[4,4],line:1})],
  ['Brand cellar (wine log): parchment page, burgundy accent; Cormorant Garamond titles over Lato; square corners; no shadows.',B({page:'#f6efe0',accent:'#7a1230'},{accent:'#e08a9c'},{sans:F('Lato'),title:F('Cormorant Garamond','serif'),r:[0,0],shadow:[[8,24,0.2]]})],
  ['Brand cellar (wine log): parchment page, burgundy accent; Cormorant Garamond titles over Lato; square corners; no shadows.',B({page:'#f6efe0',accent:'#7a1230'},{accent:'#e08a9c'},{sans:F('Inter'),title:F('Cormorant Garamond','serif'),r:[0,0],shadow:[]})],
  ['Brand axle (fleets): concrete gray ground, yellow accent; tight corners; dense tables, compact rows.',B({page:'#dcdcda',accent:'#a16207'},{accent:'#facc15'},{r:[4,2],kit:{'table-cell-pad':20,'row-pad':8}})],
  ['Brand axle (fleets): gray ground, yellow accent; tight corners; dense tables, compact rows.',B({page:'#ffffff',accent:'#a16207'},{accent:'#facc15'},{r:[4,2],kit:{'table-cell-pad':8,'row-pad':8}})],
  ['Brand murmur (sleep sounds): midnight ground, lavender accent; fixed dark; pill buttons.',B({page:'#f5f4fa',accent:'#6d5bd0'},{page:'#0c0f24',accent:'#b7a5f5'},{r:[20,999]})],
  ['Brand murmur (sleep sounds): midnight ground, lavender accent; pill buttons.',B(null,{page:'#0c0f24',accent:'#b7a5f5'},{r:[20,8]})],
  ['Brand relay (paging): cool graphite, amber accent; Geist and Geist Mono; compact card padding.',B({page:'#f7f3ea',accent:'#b45309'},{accent:'#fbbf24'},{sans:F('Geist'),mono:F('Geist Mono','monospace'),pad:16})],
  ['Brand relay (paging): cool graphite, amber accent; Geist with Geist Mono figures; compact card padding.',B({accent:'#b45309'},{accent:'#fbbf24'},{sans:F('Geist'),mono:F('Fira Code','monospace'),pad:16})],
  ['Brand relay (paging): cool graphite, amber accent; Geist with Geist Mono figures; compact card padding.',B({accent:'#b45309'},{accent:'#fbbf24'},{sans:F('Geist'),mono:F('Geist Mono','monospace'),pad:32})],
  ['Brand sonar (podcasts): white page in light mode, near-black in dark mode; indigo accent; medium corners.',B({accent:'#4338ca'},{page:'#33415c',accent:'#a5b4fc'},{r:[10,8]})],
  ['Brand sonar (podcasts): white page in light mode, near-black in dark mode; indigo accent; medium corners.',B({accent:'#4338ca'},{page:'#0b0b0e',accent:'#a5b4fc'},{r:[2,2]})],
  ['Brand fable (stories): cream paper, plum ink and gold accent; Young Serif titles, Quicksand body; soft shadows.',B({page:'#eef3fb',accent:'#8a6a10'},{accent:'#e6c35c'},{sans:F('Quicksand'),title:F('Young Serif','serif'),shadow:[[4,16,0.1]]})],
  ['Brand fable (stories): cream paper, plum ink and gold accent; Young Serif titles, Quicksand body; soft shadows.',B({page:'#fdf5e2',accent:'#8a6a10'},{accent:'#e6c35c'},{sans:F('Quicksand'),title:F('Quicksand'),shadow:[[4,16,0.1]]})],
  ['Brand fable (stories): cream paper, plum ink and gold accent; Young Serif titles, Quicksand body; soft shadows.',B({page:'#fdf5e2',accent:'#8a6a10'},{accent:'#e6c35c'},{sans:F('Quicksand'),title:F('Young Serif','serif'),shadow:[]})],
  ['Brand gazette (news): warm paper, black rules, one red accent; serif titles, sans body; heavy title weights.',B({page:'#fbf5e8',line:'#c9d4e5','line-strong':'#c9d4e5',accent:'#b91c1c'},{accent:'#ff7b72'},{sans:inter,title:serif,tw:800})],
  ['Brand gazette (news): warm paper, black rules, one red accent; serif titles, sans body; heavy title weights.',B({page:'#fbf5e8',line:'#000000',accent:'#b91c1c'},{accent:'#ff7b72'},{sans:inter,title:serif,tw:500})],
  ['Brand gazette (news): warm paper, black rules, one red accent; serif titles, sans body.',B({page:'#fbf5e8',line:'#000000',accent:'#b91c1c'},{accent:'#ff7b72'},{sans:inter,title:inter})],
  ['Brand clinic: white page, teal accent; bold labels, regular titles; no dividers; round chips.',B({accent:'#0f766e'},{accent:'#5eead4'},{lw:400,tw:400,row:0})],
  ['Brand clinic: white page, teal accent; bold labels, regular titles; no dividers; round chips.',B({accent:'#0f766e'},{accent:'#5eead4'},{lw:700,tw:400,row:1})],
  ['Brand clinic: white page, teal accent; bold labels, regular titles; no dividers; square chips.',B({accent:'#0f766e'},{accent:'#5eead4'},{lw:700,tw:400,row:0})],
  ['Brand clinic: white page, teal accent; no dividers.',B({page:'#fde8d2',accent:'#0f766e'},{accent:'#5eead4'},{row:0})],
  ['Brand haiku (writing): monochrome; Newsreader throughout; no shadows.',B({accent:'#c2410c'},{},{sans:F('Newsreader','serif'),shadow:[]})],
  ['Brand haiku (writing): monochrome; Newsreader throughout; no shadows.',B({},{},{sans:F('Merriweather','serif'),shadow:[]})],
  ['Brand boiler (heating): warm gray neutrals, orange accent; heavy numerals; large corners; roomy card padding.',B({page:'#eef2f7',accent:'#c2410c'},{accent:'#fb923c'},{fw:800,r:[20,14],pad:32})],
  ['Brand boiler (heating): warm gray neutrals, orange accent; heavy numerals; large corners; roomy card padding.',B({page:'#f4f1ec',accent:'#c2410c'},{accent:'#fb923c'},{fw:400,r:[20,14],pad:32})],
  ['Brand boiler (heating): warm gray neutrals, orange accent; large corners; roomy card padding.',B({page:'#f4f1ec',accent:'#c2410c'},{accent:'#fb923c'},{r:[20,14],pad:16})],
  ['Brand trellis (onboarding): white page, violet accent; Lexend; medium radii; duotone icons.',B({accent:'#6d28d9'},{accent:'#c4b5fd'},{sans:F('Outfit'),r:[12,8],kit:{'icon-fill':0.2}})],
  ['Brand trellis (onboarding): white page, violet accent; Lexend; medium radii; duotone icons.',B({accent:'#6d28d9'},{accent:'#c4b5fd'},{sans:F('Lexend'),r:[12,8],kit:{'icon-fill':0}})],
  ['Brand ink (tattoo studio): black ink on cream paper; Unbounded titles; square cards.',B({page:'#f2f5fa'},{},{sans:inter,title:F('Unbounded'),r:[0,8]})],
  ['Brand press: hard offset shadows, thick black borders; nothing round.',B({line:'#000000'},{},{line:3,r:[0,0,0,0],shadow:[[8,30,0.2]]})],
  ['Brand dock (freight): deep navy ground, white type, lime accent; fixed dark; nothing round.',B(null,{page:'#1d1d1f',accent:'#bef264'},{r:[0,0,0,0]})],
  ['Brand x: Warm paper and black ink; serif headlines.',{light:{page:'#eef3f8'},title:serif}],
  ['Brand x: Warm off-white page, green accent.',{light:{page:'#f1f5f9',accent:'#15803d'},dark:{accent:'#4ade80'}}],
  ['Brand x: Black background with white type.',{light:{page:'#ffffff'},dark:{page:'#3a3a3c'}}],
  ['Brand x: A white page in light mode, black in dark mode.',{light:{page:'#ffffff'},dark:{page:'#1e3a5f'}}],
  ['Brand x: Cream background, quiet type.',{light:{page:'#ffffff'},dark:{page:'#15120d'}}],
  ['Brand x: Cool gray neutrals and a red accent.',{light:{page:'#f3ece0',accent:'#b91c1c'},dark:{accent:'#ff7b72'}}],
  ['Brand x: Warm neutrals; one blue accent.',{light:{page:'#e8eef6',accent:'#1d4ed8'},dark:{accent:'#7aa2ff'}}],
  ['Brand x: Cyan accent.',{light:{accent:'#0369a1'},dark:{accent:'#0369a1'}}],
  ['Brand x: Gray page with white cards.',{light:{page:'#fff1c9'},dark:{page:'#123322'}}],
  ['Brand x: Black ink on warm paper; thin rules.',{light:{page:'#eaf1f7'}}],
  ['Brand x: Dark only. Violet accent.',{light:{accent:'#6d28d9'},dark:{accent:'#a78bfa'}}],
  ['Brand x: White page, square corners, square switches.',{r:[0,0,9999,9999]}],
  ['Brand x: Pill buttons and round switches.',{r:[12,6,9999]}],
  ['Brand x: Fully rounded buttons, soft radii.',{r:[16,8]}],
  ['Brand x: Square cards and buttons.',{r:[0,8]}],
  ['Brand x: Pill chips, tight corners.',{r:[4,3,9999,0]}],
  ['Brand x: Medium radii, white page.',{r:[2,2]}],
  ['Brand x: Serif headlines, sans body.',{sans:inter,title:inter}],
  ['Brand x: Headlines set in a serif; body in Inter.',{sans:inter,title:inter}],
  ['Brand x: Serif body text and sans headings.',{sans:inter,title:inter}],
  ['Brand x: Mono titles over a sans body.',{sans:inter,title:inter}],
  ['Brand x: Slab-serif headings.',{sans:inter,title:['Archivo','sans-serif']}],
  ['Brand x: Fraunces for headlines, Inter for the body.',{sans:inter,title:inter}],
  ['Brand x: Inter throughout.',{sans:['Roboto','sans-serif'],title:['Roboto','sans-serif']}],
  ['Brand x: Body in Newsreader, headings in Inter.',{sans:inter,title:inter}],
  ['Brand x: Geist Mono everywhere.',{sans:inter,title:inter,mono}],
  ['Brand x: Light headlines and bold labels.',{tw:800,lw:600}],
  ['Brand x: Light headlines and bold labels.',{tw:300,lw:400}],
  ['Brand x: Regular-weight titles, 700 labels.',{tw:400,lw:500}],
  ['Brand x: Heavy numerals.',{fw:400}],
  ['Brand x: Flat, no shadows.',{shadow:[[12,32,0.25]]}],
  ['Brand x: No gradients, shadows or rounded corners.',{r:[0,0],shadow:[[4,16,0.15]]}],
  ['Brand x: Soft shadows, large radii.',{r:[20,12],light:{},shadow:[]}],
  ['Brand x: Hard offset shadows; thick borders.',{line:3,shadow:[[2,24,0.12]]}],
  ['Brand x: Hairlines between rows.',{row:0}],
  ['Brand x: Bold black rules.',{line:1}],
  ['Brand x: Black 2px rules.',{line:2,light:{line:'#e5007a'},dark:{line:'#e5007a'}}],
  ['Brand x: Roomy card padding.',{pad:12}],
  ['Brand x: Compact tables, generous card padding.',{kit:{'table-cell-pad':20},pad:32}],
  ['Brand x: Dense rows.',{kit:{'row-pad':20}}],
  ['Brand x: Monochrome. Hairline borders.',{light:{accent:'#2563eb'}}],
  ['Brand x: Accent equals text.',{dark:{accent:'#7aa2ff'}}],
  ['Brand x: Black accent, white page.',{light:{accent:'#2563eb'}}],
  ['Brand x: Duotone icons, round corners.',{kit:{'icon-fill':0}}],
  ['Brand x: A stark white canvas with black type.',{light:{page:'#f3e9d2'}}],
  ['Brand x: Hard corners, heavy rules, no shadows.',{r:[0,0],line:3,shadow:[[10,30,0.3]]}],
  ['Brand x: Softly rounded corners and pill-shaped buttons.',{r:[12,4]}],
  ['Brand x: Ivory background, Garamond titles.',{light:{page:'#fffff0'},sans:inter}],
  ['Brand x: Paper-white ground, ink text, Georgia headlines.',{light:{page:'#ffffff'},sans:inter}],
  ['Brand x: Midnight background, electric blue accent.',{light:null,dark:{page:'#f8fafc',accent:'#3b82f6'}}],
  ['Brand x: Cool white page with crisp 1px borders.',{light:{page:'#fdf6e6'}}],
  ['Brand x: Serif display type, monospace labels.',{sans:inter}],
  ['Brand x: Extra-bold headings; labels at 600.',{tw:600,lw:600}],
  ['Brand x: Borderless, shadowless.',{shadow:[[10,30,0.3]]}],
  ['Brand x: Tight rows, dense layout.',{pad:40,kit:{'row-pad':24,'layout-gap':32,'layout-section-gap':96}}],
];
/** Every color of a brand's own (OWN in lib/described.mjs) set to one: breaks a color promised with no role. */
const ownColors = (hex) => Object.fromEntries(['page', 'layer-1', 'layer-2', 'text', 'text-muted', 'accent', 'selected', 'field', 'floating', 'line-strong'].map((r) => [`color.${r}`, color(hex)]));

// Every promise in the real brands' descriptions: the whole phrase that makes it, as written between commas and semicolons, and values that
// break the token it speaks of. `in` names one mode; without it, both. Rewrite a description and update its phrase here, or skip it below.
const REAL = {
  orrery: [
    ['Monochrome', { 'color.accent': color('#0057d9') }, 'light'], ['Monochrome', { 'color.page': color('#ba1c73') }, 'light'], ['accent equals text', { 'color.accent': color('#6e6e73') }, 'light'], ['accent equals text', { 'color.accent': color('#5aa2ff') }, 'dark'],
  ],
  ledger: [
    ['cool mint-gray and bank green', { 'color.page': color('#faf5ea') }, 'light'], ['cool mint-gray and bank green', { 'color.page': color('#16110b') }, 'dark'], ['cool mint-gray and bank green', { 'color.layer-2': color('#efe7d6') }, 'light'],
    ['cool mint-gray and bank green', { 'color.accent': color('#5b3df5'), 'color.selected': color('#5b3df5') }], ['Manrope with JetBrains Mono figures', { 'font.sans': inter, 'kit.font-display': inter }], ['Manrope with JetBrains Mono figures', { 'font.mono': F('IBM Plex Mono', 'monospace') }],
    ['medium radii', { 'radius.radius-panel': px(4), 'radius.radius-control': px(3) }], ['medium radii', { 'radius.radius-panel': px(20), 'radius.radius-control': px(10) }], ['compact card padding', { 'kit.card-padding': px(24) }],
  ],
  launch: [
    ['lilac-white and deep indigo', { 'color.page': color('#fffbeb') }, 'light'], ['lilac-white and deep indigo', { 'color.page': color('#f1f5f9') }, 'light'], ['violet accent', { 'color.accent': color('#0a6b4d') }, 'light'],
    ['lilac-white and deep indigo', ownColors('#222222')],
    ['Plus Jakarta Sans at heavy title weights', { 'font.sans': F('Manrope'), 'kit.font-display': F('Manrope') }], ['Plus Jakarta Sans at heavy title weights', { 'kit.font-display': serif }], ['Plus Jakarta Sans at heavy title weights', { 'font.sans': serif }], ['Plus Jakarta Sans at heavy title weights', { 'kit.weight-title': 500 }],
    ['soft large radii', { 'radius.radius-panel': px(4), 'radius.radius-control': px(3) }], ['roomy card padding', { 'kit.card-padding': px(16) }], ['roomy card padding', { 'kit.card-padding': px(24) }],
  ],
  console: [
    ['cool graphite', { 'color.page': color('#faf7f0') }, 'light'], ['cool graphite', { 'color.page': color('#14100c') }, 'dark'], ['lime signal accent', { 'color.accent': color('#a8430a') }],
    ['Plex Sans with Plex Mono titles', { 'font.sans': inter }], ['Plex Sans with Plex Mono titles', { 'kit.font-display': F('IBM Plex Sans') }], ['tight radius', { 'radius.radius-panel': px(20), 'radius.radius-control': px(10) }], ['tight card padding', { 'kit.card-padding': px(24) }],
  ],
  riot: [
    ['signal yellow ground', { 'color.page': color('#ffffff') }, 'light'], ['black 3px rules', { 'border.line-width': px(1) }], ['black 3px rules', { 'border.line-width': px(1) }, 'dark'], ['black 3px rules', { 'color.line': color('#d0d0d0') }, 'light'],
    ['link blue', { 'color.accent': color('#0a6b4d') }, 'light'], ['Archivo Black display over Space Grotesk and Space Mono', { 'kit.font-display': F('Space Grotesk') }], ['Archivo Black display over Space Grotesk and Space Mono', { 'font.display': F('Space Grotesk') }], ['Archivo Black display over Space Grotesk and Space Mono', { 'font.sans': inter }], ['Archivo Black display over Space Grotesk and Space Mono', { 'font.mono': ['ui-monospace', 'monospace'] }],
    ['nothing round', { 'radius.radius-panel': px(8) }], ['nothing round', { 'kit.radius-chip': px(9999) }], ['square radios and switches', { 'radius.radius-round': px(9999) }],
  ],
  cotterpin: [
    ['a race-pink ground', { 'color.page': color('#cdeccd') }], ['2px ink outlines', { 'border.line-width': px(1) }], ['soft corners', { 'radius.radius-panel': px(0), 'radius.radius-control': px(0) }], ['Grandstander lettering over Nunito Sans', { 'font.sans': inter }],
  ],
  germane: [
    ['white sheets ruled in green ink on a mid-tone sage ground', { 'color.page': color('#ffffff') }], ['Source Serif 4 for names', { 'kit.font-display': inter }], ['Red Hat Text for the work', { 'font.sans': inter }], ['square and dense', { 'radius.radius-panel': px(16), 'radius.radius-control': px(12) }],
  ],
  skerrow: [
    ['square', { 'radius.radius-panel': px(16), 'radius.radius-control': px(12) }], ['ruled', { 'border.line-width': px(0) }], ['flag blue on pale water or night water', ownColors('#d01010')], ['Jost over Source Sans 3', { 'kit.font-display': inter }], ['Jost over Source Sans 3', { 'font.sans': inter }],
  ],
  solar: [['the fixed dark look of seansmithdesign.com/solar', { 'color.page': color('#ffffff') }]],
};

// Promises that do not run, each with why: 'console: lime signal accent': 'the accent is no longer named'. One is skipped when its phrase
// is gone from the description, or is still there and the gate no longer reads it. Without a line here, either one fails.
const SKIPPED = {
  'cotterpin: 2px ink outlines': 'the gate reads rules, lines and borders, not outlines',
  'cotterpin: Grandstander lettering over Nunito Sans': 'the gate does not read lettering as a face', 
  'germane: Source Serif 4 for names': 'the gate does not read what a face is for', 'germane: Red Hat Text for the work': 'the gate does not read what a face is for',
  'germane: square and dense': 'the gate needs the thing that is square', 'skerrow: square': 'the gate needs the thing that is square', 'skerrow: ruled': 'the gate needs the thing that is ruled',
};
/** The phrases of a description: what follows the brand's name, parted at semicolons, commas and full stops. */
const phrases = (description) => description.replace(/^Brand [^:(]*(?:\([^()]*\)[^:]*)?:/, '').split(/[;,]|\.(?=\s|$)/).map((x) => x.trim()).filter(Boolean);
const gone = (claims, description) => [...new Set(claims)].filter((claim) => !phrases(description).includes(claim));
const describes = (name) => JSON.parse(fs.readFileSync(path.join(TOKENS, 'brands', name, 'brand.tokens.json'), 'utf8')).$description;
/** The promises of `name` that run: said word for word, and not skipped. */
const running = (name) => (REAL[name] ?? []).filter(([claim]) => phrases(describes(name)).includes(claim) && !SKIPPED[`${name}: ${claim}`]);
/** What to edit for a promise that cannot run. */
const edit = (name, claim, what) => `${name}: "${claim}" ${what}. In tokens/test-promises.mjs, either ${what.startsWith('is no longer')
  ? `replace '${claim}' in REAL.${name} with the phrase that says it now (${phrases(describes(name)).map((x) => `'${x}'`).join(', ')})`
  : `change the values of '${claim}' in REAL.${name} to ones that break what it says now (the gate may read none of it)`}, or add to SKIPPED: '${name}: ${claim}': 'why',`;

// Tokens the gate reads, each with a phrase that reads it. A token gone from the resolved set is named, never passed over.
const READS = {
  'color.page': 'white page', 'color.layer-1': 'cool graphite', 'color.layer-2': 'cool graphite', 'color.accent': 'accent equals text', 'color.text': 'monochrome', 'color.line': 'black 2px rules', 'font.sans': 'Inter throughout', 'kit.font-display': 'serif titles',
  'font.mono': 'Inter with JetBrains Mono figures', 'kit.weight-title': 'bold titles', 'kit.weight-label': 'bold labels', 'kit.figure-weight': 'heavy figures', 'radius.radius-panel': 'medium radii', 'radius.radius-control': 'pill buttons', 'radius.radius-round': 'square switches',
  'kit.radius-chip': 'nothing round', 'kit.card-padding': 'roomy card padding', 'kit.table-cell-pad': 'dense tables', 'kit.row-pad': 'compact rows', 'kit.row-rule': 'no dividers', 'kit.icon-fill': 'duotone icons', 'shadow.shadow-lift': 'no shadows', 'border.line-width': 'bold rules',
};

export function promiseTests() {
  return {
    async 'promisesGate: every promise in a real description is held, and breaking the token it speaks of is caught'() {
      const open = new Map();
      for (const name of fs.readdirSync(path.join(TOKENS, 'brands')).filter((f) => !f.startsWith('.'))) {
        const $description = describes(name), modes = await real(name);
        assert.deepEqual(describedGate($description, modes, name), [], name);
        assert.ok(REAL[name], `brand ${name} has no promises listed in REAL (tokens/test-promises.mjs); add them`);
        const missing = gone(REAL[name].map(([claim]) => claim), $description);
        for (const claim of missing) open.set(`${name}: ${claim}`, edit(name, claim, `is no longer a phrase of brand ${name}'s $description`));
        for (const [claim, values, only] of REAL[name].filter(([claim]) => !missing.includes(claim))) {
          assert.deepEqual(Object.keys(values).filter((k) => !modes[0].tokens[k]), [], `${name}: a token of ${claim} is gone`);
          if (!describedGate($description, put(modes, values, only), name).length) open.set(`${name}: ${claim}`, edit(name, claim, `is still written, and breaking ${Object.keys(values)} is not caught`));
        }
      }
      for (const key of open.keys()) console.log(`skip  ${key}: ${SKIPPED[key] ?? 'no reason declared'}`);
      assert.deepEqual([...open].filter(([key]) => !SKIPPED[key]).map(([, line]) => line), [], 'promises that cannot run and have no reason declared');
      assert.deepEqual(Object.keys(SKIPPED).filter((key) => !open.has(key)), [], 'delete these lines from SKIPPED in tokens/test-promises.mjs: their promises run');
    },
    'promisesGate: a description changed by one character names the promise that would sit out'() {
      // Fixed words, not a brand's own, so rewriting a brand does not reach this.
      const written = 'Brand kite (a shop, open late): cool graphite, lime signal accent; Plex Sans with Plex Mono titles.', claims = ['cool graphite', 'lime signal accent', 'Plex Sans with Plex Mono titles'];
      assert.deepEqual(gone(claims, written), []);
      assert.deepEqual(gone(claims, written.replace('lime signal accent', 'lime signal accnt')), ['lime signal accent']);
      // A word that also stands elsewhere is not the promise.
      assert.deepEqual(gone(claims, written.replace('with Plex Mono titles', 'throughout, Plex Mono for code')), ['Plex Sans with Plex Mono titles']);
    },
    async 'describedGate: the reference a description comes from is not a promise, and does not silence the list after it'() {
      const base = await real('orrery'), all = (accent) => Object.fromEntries(['page', 'layer-1', 'layer-2', 'text', 'text-muted', 'accent', 'selected', 'field', 'floating', 'line-strong'].map((r) => [r, accent]));
      const red = brand(base, { light: all('#d01010'), dark: all('#d01010'), r: [12, 8] });
      // "chart" and "icon" name what a color is for, in the list; in the reference or in what the brand is for, they say nothing about it.
      for (const head of ['Brand kite (a ferry app), from a signal flag chart:', 'Brand kite (example product: a chart maker):', 'Brand kite (example product: a chart maker), from an icon sheet:']) {
        assert.match(describedGate(`${head} flag blue on pale water.`, red, 'x').join('\n'), /says "blue"/, head);
        assert.match(describedGate(`${head} square corners.`, red, 'x').join('\n'), /says "square corners"/, head);
      }
      const honest = brand(base, { light: { page: '#ffffff', accent: '#1746c4' }, dark: { page: '#101010', accent: '#86c5fa' }, r: [0, 0] });
      for (const text of ['Brand kite (a ferry app), from a signal flag chart: blue accent; square cards.', 'Brand kite (a directory), from a yellow page: square cards.', 'Brand kite (a directory), from a yellow page: square.']) assert.deepEqual(describedGate(text, honest, 'x'), [], text);
    },
    async 'promisesGate: an honest list passes, and prose is left alone, also behind a brand\'s name'() {
      const base = await real('orrery');
      for (const [text, values] of HONEST) assert.deepEqual(promisesGate(text, brand(base, values), 'x'), [], text);
      for (const [text, values] of PROSE) for (const form of [text, `Brand x (an app): ${text}`]) assert.deepEqual(describedGate(form, brand(base, values), 'x'), [], form);
    },
    async 'promisesGate: a broken promise in the list form fails, and the line names the words and the token'() {
      const base = await real('orrery');
      for (const [text, values] of BROKEN) {
        const bad = describedGate(text, brand(base, values), 'x');
        assert.ok(bad.length, `${text} ${JSON.stringify(values)}`);
        for (const line of bad) assert.match(line, /^not as described: brand x says ".+", and .*(?:(?:color|kit|font|radius|border|shadow)\.|its corners are)/, text);
      }
      const [line] = describedGate('Brand x: Warm paper, black ink.', brand(base, { light: { page: '#eef3f8' } }), 'x');
      assert.equal(line, 'not as described: brand x says "warm paper", and its color.page is #eef3f8 in light; put the value back, or rewrite $description in its brand.tokens.json');
    },
    async 'promisesGate: a token a promise reads and the brand does not have is named'() {
      const without = (modes, token) => modes.map((m) => ({ ...m, tokens: Object.fromEntries(Object.entries(m.tokens).filter(([k]) => k !== token)) }));
      const base = await real('orrery'), source = fs.readFileSync(path.join(TOKENS, 'lib/described.mjs'), 'utf8'), gate = source.slice(source.indexOf('// PROMISES.'), source.indexOf('// Two text colors alone'));
      for (const [token, phrase] of Object.entries(READS)) assert.match(describedGate(`Brand x (an app): ${phrase}.`, without(base, token), 'x').join('\n'), new RegExp(`description not checked: brand x has no [^;]*${token.replace('.', '\\.')}`), token);
      // Nothing the gate names is left out of the list above. A brand without a display face of its own has no font.display, and its titles' is read.
      for (const [, token] of gate.matchAll(/'((?:color|kit|font|radius|border|shadow)\.[a-z][a-z-]*)'/g)) assert.ok(token in READS || token === 'font.display', `${token} is read and has no phrase in READS`);
      for (const name of Object.keys(REAL)) {
        const $description = describes(name), modes = await real(name);
        // One the gate no longer reads is the first test's to report.
        const read = running(name).filter(([, values, only]) => describedGate($description, put(modes, values, only), name).length);
        for (const token of new Set(read.flatMap(([, values]) => Object.keys(values)).filter((k) => /^(?:kit|radius|border|font\.(?!display))/.test(k))))
          assert.ok(describedGate($description, without(modes, token), name).some((l) => l.includes(`has no `) && l.includes(token)), `${name}: ${token}`);
      }
    },
    'originGate: moves made only of the furniture of any site fail; one word that can draw an origin passes'() {
      const doc = (...whats) => ({ origin: { reference: 'railway-timetable', signature: 'a time column: bold hours, light minutes' }, moves: whats.map((what) => ({ name: 'Layout', what, see: 'On both screens.' })) });
      assert.equal(originGate(doc('A large hero headline with a large text.', 'Feature cards with icons.', 'Testimonials in a grid.'), 'x').length, 1);
      assert.equal(originGate(doc('Stat tiles sit above the filters.', 'Rounded labels.'), 'x').length, 1);
      assert.deepEqual(originGate(doc('Each customer is a row with its status always in view.', 'A sidebar list.'), 'x'), []);
      assert.deepEqual(originGate(doc('One line, centered, very large.', 'Badges in white and red.'), 'x'), []);
      assert.deepEqual(originGate(doc('Feature cards with icons.', 'A narrow strip holds the next departure.'), 'x'), []);
    },
  };
}
