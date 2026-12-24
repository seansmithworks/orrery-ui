// Tests for the promises a description makes of the page, corners, type, shadows, room and rules (promisesGate, lib/described.mjs). Run by tokens/test.mjs.
// Every brand here is brand orrery's own tokens with the values its author would set, so each token the gate reads is really there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS, loadBrand } from './lib/source.mjs';
import { resolve } from './lib/resolve.mjs';
import { describedGate, originGate } from './lib/described.mjs';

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

// Descriptions whose values are what they say, in an author's own words. None may fail.
const HONEST = [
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
  ['Editorial calm: serif headlines were dropped in 2025; now Inter does everything.',{sans:inter}],
  ['Not a black background: a soft charcoal in dark mode and a clean white in light.',{light:{page:'#ffffff'},dark:{page:'#26282b'}}],
  ['White cards on a cool gray page, black page in dark mode.',{light:{page:'#eceff3'},dark:{page:'#000000'}}],
  ['Warm neutrals by day, blue-black by night.',{light:{page:'#f7f2ea','layer-1':'#fffdf9','layer-2':'#efe7da'},dark:{page:'#0b1220','layer-1':'#111a2c','layer-2':'#18233a'}}],
  ['Black and yellow pages, thick rules.',{light:{page:'#ffe000'},dark:{page:'#0a0a0a'},line:3}],
  ['From cream to white pages; brown accent.',{light:{page:'#ffffff',accent:'#7a4a21'},dark:{accent:'#d9a066'}}],
  ['A paper-like feel with warm paper textures in illustrations.',{light:{page:'#f4f7fb'}}],
  ['Inspired by warm paper maps; the interface itself is cool.',{light:{page:'#eef2f6'}}],
  ['Black page titles, gray page numbers.',{light:{page:'#ffffff'}}],
  ['Serif headlines in marketing, sans headlines in the product.',{sans:inter}],
  ['Mono figures, sans everything else.',{sans:inter,mono}],
  ['Bold color, light type, sharp thinking.',{tw:600}],
  ['Light text on dark buttons; dark text on a light page.',{light:{page:'#ffffff'}}],
  ['Light titles over a black page.',{light:null,dark:{page:'#000000'},tw:700}],
  ['Bold titles in Anton; body Inter.',{sans:inter,title:['Anton','sans-serif'],tw:400}],
  ['Compact on phones, roomy card padding on desktop.',{pad:16}],
  ['Shadows? No shadows on cards, one soft shadow under dialogs.',{shadow:[[8,24,0.18]]}],
  ['No heavy shadows. Hairline borders do the work.',{shadow:[[4,12,0.1]]}],
  ['No shadows but the one under the sheet.',{shadow:[[8,24,0.18]]}],
  ['No borders on cards; fields keep a 1px border.',{}],
  ['Nothing round except avatars and switches.',{r:[0,0,9999,0]}],
  ['Square corners; round switches and pill chips.',{r:[0,0,9999]}],
  ['Square photos, rounded cards, pill buttons.',{r:[16,999]}],
  ['Radius 12px on cards, 8px on buttons.',{r:[12,8]}],
  ['Corner radius of 8px for controls and 16px for cards.',{r:[16,8]}],
  ['Rules at 1px, and at 2px under table heads.',{line:1}],
  ['1px lines between rows and a 2px black rule under headers.',{line:1}],
  ['Monochrome with blue links.',{light:{accent:'#1d4ed8'}}],
  ['Monochrome green: one hue, many shades.',{light:{page:'#f0f7f2',text:'#0e2a1a',accent:'#15803d'},dark:{page:'#08130c',text:'#d9f2e2',accent:'#4ade80'}}],
  ['Mostly monochrome; a violet for selection.',{light:{accent:'#6d28d9'}}],
  ['Black ink, warm black page at night.',{dark:{page:'#110f0c'}}],
  ['Accent is text on the page and blue in charts.',{}],
  ['Inter Tight headlines, Inter text.',{sans:inter,title:['Inter Tight','Inter','sans-serif']}],
  ['SF Pro and SF Mono, the system font on every device.',{}],
  ['GT America with a Times fallback.',{sans:['GT America','Arial','sans-serif']}],
  ['Helvetica-style sans; big medium-weight headlines.',{sans:['Suisse Intl','sans-serif'],tw:500}],
  ['Set in Source Sans 3 with Source Serif 4 headlines.',{sans:['Source Sans 3','sans-serif'],title:['Source Serif 4','serif']}],
  ['IBM Plex superfamily: Sans for UI, Serif for headlines, Mono for data.',{sans:['IBM Plex Sans','sans-serif'],title:['IBM Plex Serif','serif'],mono:['IBM Plex Mono','monospace']}],
  ['Two weights only: regular text and bold headlines at 700.',{tw:700}],
  ['Medium gray page, medium corners, medium everything.',{light:{page:'#d4d4d8'},r:[10,8]}],
  ['Quiet blue-gray, generous radii, bank-grade seriousness.',{light:{page:'#f6f7f9',accent:'#334e68'},dark:{accent:'#9fb3c8'},r:[16,10]}],
  ['Silver and slate; cobalt blue accent; crisp 1px borders.',{light:{accent:'#0047ab'},dark:{accent:'#6ea8fe'}}],
  ['Off-white and near-black, a single orange accent.',{light:{page:'#faf7f2',accent:'#c2410c'},dark:{page:'#141210',accent:'#fb923c'}}],
  ['Rose-white page, plum accent.',{light:{page:'#fff7f8',accent:'#7b2d5b'},dark:{accent:'#e3a1c8'}}],
  ['Blue-black in dark, blue-white in light.',{light:{page:'#f5f9ff'},dark:{page:'#070b14'}}],
  ['Dense, ruled, gray. Row dividers at 1px; no other lines.',{pad:16}],
  ['Ruled like a ledger; no dividers in menus.',{}],
  ['Cards have compact padding, pages have generous margins.',{pad:16}],
  ['Tight letterspacing on titles, tight line height, loose rows.',{kit:{'row-pad':20}}],
  ['Warm grays; cool grays in dark mode.',{light:{page:'#f3efe8'},dark:{page:'#0d1117'}}],
  ['The dark theme is a dark green page; the light theme a white page.',{light:{page:'#ffffff'},dark:{page:'#0a1a12'}}],
  ['Clear hierarchy, bright white page, deep blue accent, 4px radius, Roboto.',{light:{page:'#ffffff',accent:'#1a3faa'},dark:{accent:'#8ab4f8'},r:[4,4],sans:['Roboto','sans-serif']}],
  ['Poster energy: Bebas Neue headlines, black and red.',{light:{accent:'#d00000'},dark:{accent:'#ff4d4d'},sans:inter,title:['Bebas Neue','sans-serif'],tw:400}],
  ['Handwritten headlines (Caveat), clean sans body.',{sans:inter,title:['Caveat','cursive']}],
  ['Graphite on white: cool grays, one yellow highlight.',{light:{page:'#ffffff'}}],
  ['Old newspaper: gray paper, black rules, no color.',{light:{page:'#e9e7e1',line:'#111111'},dark:null}],
  ['Space Mono for numbers and Work Sans for words.',{sans:['Work Sans','sans-serif'],mono:['Space Mono','monospace']}],
  ['Grey-on-grey calm: mid-grey ground, white panels, black accent.',{light:{page:'#c9c9cc'},dark:{page:'#1c1c1e'}}],
  ['Bone-white ground, soot ink, Cooper Black titles over DM Sans.',{light:{page:'#f7f3ea'},sans:F('DM Sans'),title:['Cooper Black','serif'],tw:400}],
  ['Franklin Gothic Condensed headlines, uppercase; Georgia text.',{sans:['Georgia','serif'],title:F('Franklin Gothic Condensed')}],
  ['Deep forest-green ground in both modes, cream type, brass accent.',{light:{page:'#12301f',text:'#f6efd9',accent:'#d8b45a'},dark:{page:'#0b1f14',text:'#f6efd9',accent:'#d8b45a'}}],
  ['A dark brand that also has a light mode: ink-blue ground, ice text.',{light:{page:'#f4f8ff'},dark:{page:'#0b1630'}}],
  ['Cool white ground, warm charcoal type, copper accent.',{light:{page:'#f3f7fa',text:'#2a2521',accent:'#a85a2a'},dark:{accent:'#e2a070'}}],
  ['Warm gray page and cool blue-gray cards.',{light:{page:'#f3efe8','layer-1':'#e8eef5'},dark:{page:'#1b1917'}}],
  ['Neutral as concrete: gray ground, gray panels, a yellow accent for the one thing that moves.',{light:{page:'#dcdcda',accent:'#a16207'},dark:{accent:'#facc15'}}],
  ['Off-black ground, off-white type, no accent beyond weight.',{light:null,dark:{page:'#141414'}}],
  ['Clinical white, pale teal panels, 8px corners, light titles, medium labels, IBM Plex Sans.',{light:{'layer-1':'#eef8f7'},r:[8,8],tw:300,lw:500,sans:F('IBM Plex Sans')}],
  ['Small radius, small type, small margins. Dense tables.',{r:[4,4],kit:{'table-cell-pad':4}}],
  ['Medium-weight headlines in Söhne Breit, regular labels in Söhne.',{sans:['Söhne','sans-serif'],title:['Söhne Breit','sans-serif'],tw:500,lw:400}],
  ['Rounded sans headlines, rounded corners, rounded everything.',{sans:['Nunito','ui-rounded','sans-serif'],r:[20,14]}],
  ['System fonts only; no web fonts to load.',{}],
  ['Black rules at 2px, no radius, yellow highlight on white.',{light:{line:'#000000'},dark:{line:'#ffffff'},line:2,r:[0,0]}],
  ['No hairlines: every rule is 2px and dark gray.',{line:2,light:{line:'#444444'}}],
  ['Shadows instead of lines: soft shadows, no borders, 14px corners.',{shadow:[[6,20,0.12]],r:[14,10],row:0}],
  ['Shadowless in dark, a soft shadow in light.',{light:{},shadow:[[6,20,0.12]]}],
  ['Square buttons inside rounded cards.',{r:[16,0]}],
  ['Sharp cards, soft buttons, round toggles.',{r:[0,10,9999]}],
  ['Pastel green ground, white cards; round chips; Quicksand.',{light:{page:'#e9f7ec'},dark:{page:'#0f1a12'},sans:F('Quicksand')}],
  ['Cards on a pale gray canvas; canvas goes black at night.',{light:{page:'#f1f1f3'},dark:{page:'#000000'}}],
  ['Paper-white by default. Cream paper for long reads.',{light:{page:'#ffffff'}}],
  ['Navy and white with a red accent, Avenir Next, thin titles, square corners.',{light:{text:'#0f1f3d',accent:'#c81e1e'},dark:{page:'#0b1730',accent:'#ff7b72'},sans:F('Avenir Next'),tw:200,r:[0,0]}],
  ['Plain page. Plain type. Loud pictures.',{}],
  ['Two typefaces: Lora for titles, Karla for everything else.',{sans:F('Karla'),title:F('Lora','serif')}],
  ['Numbers in JetBrains Mono, words in Manrope.',{sans:F('Manrope'),mono:F('JetBrains Mono','monospace')}],
  ['Warm black ground, bone text, one signal-red accent; fixed dark; Archivo Narrow titles.',{light:null,dark:{page:'#14110f',text:'#efe7da',accent:'#ff4a3d'},sans:F('Archivo'),title:F('Archivo Narrow')}],
  ['Cool, calm, collected: slate page, seafoam accent.',{light:{page:'#e6ebf0',accent:'#0f7a5c'},dark:{page:'#0f172a',accent:'#7fe0c0'}}],
  ['Accent matches the text colour; greys do the rest.',{}],
  ['Greyscale, with photography in full colour.',{}],
  ['Monochrome plus a highlighter.',{light:{accent:'#b45309'}}],
  ['Roomy layout, generous card padding, tall rows, light rules.',{pad:32,kit:{'row-pad':20}}],
  ['Compact cards on dense dashboards, white on slate.',{pad:12,light:null,dark:{page:'#1e293b'}}],
];
// One promise in each is broken. Each must fail.
const BROKEN = [
  ['Warm paper and black ink; serif headlines.',{light:{page:'#eef3f8'},title:serif}],
  ['Warm off-white page, green accent.',{light:{page:'#f1f5f9',accent:'#15803d'},dark:{accent:'#4ade80'}}],
  ['Black background with white type.',{light:{page:'#ffffff'},dark:{page:'#3a3a3c'}}],
  ['A white page in light mode, black in dark mode.',{light:{page:'#ffffff'},dark:{page:'#1e3a5f'}}],
  ['The page is cream; brown type.',{light:{page:'#eef2ff',text:'#3e2723'}}],
  ['Cream background, quiet type.',{light:{page:'#ffffff'},dark:{page:'#15120d'}}],
  ['Cool gray neutrals and a red accent.',{light:{page:'#f3ece0',accent:'#b91c1c'},dark:{accent:'#ff7b72'}}],
  ['Warm neutrals; one blue accent.',{light:{page:'#e8eef6',accent:'#1d4ed8'},dark:{accent:'#7aa2ff'}}],
  ['Gray page with white cards.',{light:{page:'#fff1c9'},dark:{page:'#123322'}}],
  ['Black ink on warm paper; thin rules.',{light:{page:'#eaf1f7'}}],
  ['Dark only. Violet accent.',{light:{accent:'#6d28d9'},dark:{accent:'#a78bfa'}}],
  ['White page, square corners, square switches.',{r:[0,0,9999,9999]}],
  ['Everything square.',{r:[0,0,9999,0]}],
  ['Pill buttons and round switches.',{r:[12,6,9999]}],
  ['Fully rounded buttons, soft radii.',{r:[16,8]}],
  ['Square cards and buttons.',{r:[0,8]}],
  ['Corners are sharp.',{r:[12,8]}],
  ['Pill chips, tight corners.',{r:[4,3,9999,0]}],
  ['Medium radii, white page.',{r:[2,2]}],
  ['Serif headlines, sans body.',{sans:inter,title:inter}],
  ['Headlines set in a serif; body in Inter.',{sans:inter,title:inter}],
  ['Serif body text and sans headings.',{sans:inter,title:inter}],
  ['Mono titles over a sans body.',{sans:inter,title:inter}],
  ['Slab-serif headings.',{sans:inter,title:['Archivo','sans-serif']}],
  ['Fraunces for headlines, Inter for the body.',{sans:inter,title:inter}],
  ['Inter throughout.',{sans:['Roboto','sans-serif'],title:['Roboto','sans-serif']}],
  ['Body in Newsreader, headings in Inter.',{sans:inter,title:inter}],
  ['Geist Mono everywhere.',{sans:inter,title:inter,mono}],
  ['Light headlines and bold labels.',{tw:800,lw:600}],
  ['Light headlines and bold labels.',{tw:300,lw:400}],
  ['Bold, oversized headlines.',{tw:400}],
  ['Headlines are light.',{tw:700}],
  ['Regular-weight titles, 700 labels.',{tw:400,lw:500}],
  ['Heavy numerals.',{fw:400}],
  ['Flat, no shadows.',{shadow:[[12,32,0.25]]}],
  ['No gradients, shadows or rounded corners.',{r:[0,0],shadow:[[4,16,0.15]]}],
  ['Soft shadows, large radii.',{r:[20,12],light:{},shadow:[]}],
  ['Hard offset shadows; thick borders.',{line:3,shadow:[[2,24,0.12]]}],
  ['Without shadows; hairlines.',{shadow:[[8,24,0.2]]}],
  ['No dividers, white space does the work.',{row:1}],
  ['No lines, no boxes.',{row:3,line:3}],
  ['Hairlines between rows.',{row:0}],
  ['Rules are 3px.',{line:1}],
  ['Bold black rules.',{line:1}],
  ['Black 2px rules.',{line:2,light:{line:'#e5007a'},dark:{line:'#e5007a'}}],
  ['Roomy card padding.',{pad:12}],
  ['Compact tables, generous card padding.',{kit:{'table-cell-pad':20},pad:32}],
  ['Airy layout.',{pad:12,kit:{'layout-gap':8,'layout-section-gap':24}}],
  ['Dense rows.',{kit:{'row-pad':20}}],
  ['Monochrome. Hairline borders.',{light:{accent:'#2563eb'}}],
  ['Accent equals text.',{dark:{accent:'#7aa2ff'}}],
  ['Black accent, white page.',{light:{accent:'#2563eb'}}],
  ['Duotone icons, round corners.',{kit:{'icon-fill':0}}],
  ['The system font, medium corners.',{sans:['Poppins','sans-serif']}],
  ['Light mode: a warm page. Dark mode: a black page.',{light:{page:'#eaf1f9'},dark:{page:'#000000'}}],
  ['Yellow page.',{light:{page:'#ffffff'}}],
  ['A stark white canvas with black type.',{light:{page:'#f3e9d2'}}],
  ['Kami uses warm paper and serif headlines.',{light:{page:'#e9f0f8'},title:serif}],
  ['Every corner is square, every rule is black.',{r:[12,8,9999]}],
  ['All corners are square.',{r:[12,8,9999]}],
  ['No radius anywhere; 2px black rules.',{r:[12,8],line:2}],
  ['Hard corners, heavy rules, no shadows.',{r:[0,0],line:3,shadow:[[10,30,0.3]]}],
  ['Softly rounded corners and pill-shaped buttons.',{r:[12,4]}],
  ['Background: warm ivory. Type: serif for headlines, sans for text.',{light:{page:'#eef4fb'},sans:inter}],
  ['Ivory background, Garamond titles.',{light:{page:'#fffff0'},sans:inter}],
  ['Paper-white ground, ink text, Georgia headlines.',{light:{page:'#ffffff'},sans:inter}],
  ['Midnight background, electric blue accent.',{light:null,dark:{page:'#f8fafc',accent:'#3b82f6'}}],
  ['Cool white page with crisp 1px borders.',{light:{page:'#fdf6e6'}}],
  ['Serif display type, monospace labels.',{sans:inter}],
  ['Display in a condensed serif.',{sans:inter}],
  ['A single typeface: Poppins.',{sans:inter}],
  ['Typeface: Poppins.',{sans:inter}],
  ['Set entirely in Poppins.',{sans:inter}],
  ['Elegant thin headlines.',{tw:700}],
  ['Extra-bold headings; labels at 600.',{tw:600,lw:600}],
  ['Tight headings, wide margins, deep shadows.',{shadow:[]}],
  ['Surfaces are flat: no shadow at all.',{shadow:[[10,30,0.3]]}],
  ['Shadows are soft and diffuse.',{shadow:[]}],
  ['Borderless, shadowless.',{shadow:[[10,30,0.3]]}],
  ['Tight rows, dense layout.',{pad:40,kit:{'row-pad':24,'layout-gap':32,'layout-section-gap':96}}],
  ['Spacious cards.',{pad:12}],
  ['Cards have 32px padding.',{pad:16}],
];
// Every promise in the real brands' descriptions, with values that break the token it speaks of. `in` names one mode; without it, both.
const REAL = {
  orrery: [
    ['Monochrome', { 'color.accent': color('#0057d9') }, 'light'], ['Monochrome', { 'color.page': color('#ba1c73') }, 'light'], ['accent equals text', { 'color.accent': color('#6e6e73') }, 'light'], ['accent equals text', { 'color.accent': color('#5aa2ff') }, 'dark'],
  ],
  ledger: [
    ['cool mint-gray', { 'color.page': color('#faf5ea') }, 'light'], ['cool mint-gray', { 'color.page': color('#16110b') }, 'dark'], ['cool mint-gray', { 'color.layer-2': color('#efe7d6') }, 'light'],
    ['bank green', { 'color.accent': color('#5b3df5'), 'color.selected': color('#5b3df5') }], ['Manrope', { 'font.sans': inter, 'kit.font-display': inter }], ['JetBrains Mono figures', { 'font.mono': F('IBM Plex Mono', 'monospace') }],
    ['medium radii', { 'radius.radius-panel': px(4), 'radius.radius-control': px(3) }], ['medium radii', { 'radius.radius-panel': px(20), 'radius.radius-control': px(10) }], ['compact card padding', { 'kit.card-padding': px(24) }],
  ],
  launch: [
    ['lilac-white', { 'color.page': color('#fffbeb') }, 'light'], ['lilac-white', { 'color.page': color('#f1f5f9') }, 'light'], ['violet accent', { 'color.accent': color('#0a6b4d') }, 'light'],
    ['deep indigo', Object.fromEntries(['page', 'layer-1', 'layer-2', 'text', 'text-muted', 'accent', 'selected', 'field', 'floating', 'line-strong'].map((r) => [`color.${r}`, color('#222222')]))],
    ['Plus Jakarta Sans', { 'font.sans': F('Manrope'), 'kit.font-display': F('Manrope') }], ['Plus Jakarta Sans at heavy title weights', { 'kit.font-display': serif }], ['heavy title weights', { 'kit.weight-title': 500 }],
    ['soft large radii', { 'radius.radius-panel': px(4), 'radius.radius-control': px(3) }], ['roomy card padding', { 'kit.card-padding': px(16) }], ['roomy card padding', { 'kit.card-padding': px(24) }],
  ],
  console: [
    ['cool graphite', { 'color.page': color('#faf7f0') }, 'light'], ['cool graphite', { 'color.page': color('#14100c') }, 'dark'], ['lime signal accent', { 'color.accent': color('#a8430a') }],
    ['Plex Sans', { 'font.sans': inter }], ['Plex Mono titles', { 'kit.font-display': F('IBM Plex Sans') }], ['tight radius', { 'radius.radius-panel': px(20), 'radius.radius-control': px(10) }], ['tight card padding', { 'kit.card-padding': px(24) }],
  ],
  riot: [
    ['signal yellow ground', { 'color.page': color('#ffffff') }, 'light'], ['3px rules', { 'border.line-width': px(1) }], ['3px rules', { 'border.line-width': px(1) }, 'dark'], ['black 3px rules', { 'color.line': color('#d0d0d0') }, 'light'],
    ['link blue', { 'color.accent': color('#0a6b4d') }, 'light'], ['Archivo Black display', { 'kit.font-display': F('Space Grotesk') }], ['Archivo Black display', { 'font.display': F('Space Grotesk') }], ['Space Grotesk', { 'font.sans': inter }], ['Space Mono', { 'font.mono': ['ui-monospace', 'monospace'] }],
    ['nothing round', { 'radius.radius-panel': px(8) }], ['nothing round', { 'kit.radius-chip': px(9999) }], ['square radios and switches', { 'radius.radius-round': px(9999) }],
  ],
  solar: [['fixed dark', { 'color.page': color('#ffffff') }]],
};

export function promiseTests() {
  return {
    async 'promisesGate: every promise in a real description is held, and breaking the token it speaks of is caught'() {
      let held = 0;
      for (const name of Object.keys(REAL)) {
        const { $description } = JSON.parse(fs.readFileSync(path.join(TOKENS, 'brands', name, 'brand.tokens.json'), 'utf8')), modes = await real(name);
        assert.deepEqual(describedGate($description, modes, name), [], name);
        // A brand may be described anew; the promises it still makes are held.
        for (const [promise, values, only] of REAL[name].filter(([p]) => $description.includes(p))) {
          held++;
          assert.deepEqual(Object.keys(values).filter((k) => !modes[0].tokens[k]), [], `${name}: a token of ${promise} is gone`);
          assert.ok(describedGate($description, put(modes, values, only), name).length, `${name}: ${promise} broken by ${Object.keys(values)} in ${only ?? 'every mode'}`);
        }
      }
      assert.ok(held >= 25, `only ${held} promises were found in the real descriptions; bring REAL up to date`);
    },
    async 'promisesGate: honest descriptions in an author\'s own words pass'() {
      const base = await real('orrery');
      for (const [text, values] of HONEST) assert.deepEqual(describedGate(text, brand(base, values), 'x'), [], text);
    },
    async 'promisesGate: a broken promise of the page, corners, type, shadows, room or rules fails, and the line names the words and the token'() {
      const base = await real('orrery');
      for (const [text, values] of BROKEN) {
        const bad = describedGate(text, brand(base, values), 'x');
        assert.ok(bad.length, text);
        for (const line of bad) assert.match(line, /^not as described: brand x says ".+", and .*(?:color|kit|font|radius|border|shadow)\.|its corners are|it has 2 modes|none of its own colors/, text);
      }
      const [line] = describedGate('Warm paper, black ink.', brand(base, { light: { page: '#eef3f8' } }), 'x');
      assert.equal(line, 'not as described: brand x says "Warm paper", and its color.page is #eef3f8 in light; put the value back, or rewrite $description in its brand.tokens.json');
    },
    'originGate: moves made only of the furniture of any site fail; one word that can draw an origin passes'() {
      const doc = (...whats) => ({ origin: { reference: 'railway-timetable', signature: 'a time column: bold hours, light minutes' }, moves: whats.map((what) => ({ name: 'Layout', what, see: 'On both screens.' })) });
      assert.equal(originGate(doc('A large hero headline with a short text.', 'Feature cards with icons.', 'Testimonials from customers.'), 'x').length, 1);
      assert.equal(originGate(doc('Stat tiles sit above the filter bar.', 'Status badges are rounded.'), 'x').length, 1);
      assert.deepEqual(originGate(doc('Feature cards with icons.', 'A narrow strip holds the next departure.'), 'x'), []);
    },
  };
}
