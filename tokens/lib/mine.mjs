// node tokens/new-brand.mjs --mine [folder] --page ... : writes a person's own brand from a few answers, into their app.
// What they give is written as given, or refused with the nearest color that passes. Everything else is worked out from
// it so that it reads. No seed, no signature, no taste checks, and nothing to install.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TOKENS } from './source.mjs';
import { checker, oklch, sameColor } from './checks.mjs';
import { buildBrand, familyName } from './brand-folder.mjs';
import { explain, hexOf, lightness, nearest, ratio, readHex, srgb, channels } from './readable.mjs';
import { inks, lineOf, mix, shadesOf, statesOf, wordsOn } from './worked.mjs';
import { placeIn } from '../../scripts/add-kit/place.mjs';

export const USAGE = `Makes your own brand from a few answers. Run it from your app's folder:

  node <orrery-ui>/tokens/new-brand.mjs --mine [folder] \\
    --page "#f4f7f2" --text "#17261f" --accent "#0f6b52" --font "Karla" --corners 10

  folder           where the brand is kept, ./brand when left out
  --page           the color behind everything
  --text           the color of words
  --accent         your color: the main button and ticked boxes are filled with it, exactly. Where it is too pale
                   to be seen on the page, rings, thin marks and edges get a line color worked out from it
  --font           your typeface: a name, a web address, or a font file (repeat it for more weights)
  --heading-font   a second typeface for titles, the same three ways
  --corners        how round a button or field is, in pixels; 0 is square
  --on-accent      the color of words on the accent; picked for you when left out
  --light-accent   your accent kept exactly on a light page, where a white would otherwise give way to the text color
  --dark-page, --dark-text, --dark-accent, --dark-on-accent
                   your own dark mode; what you leave out is worked out from the light colors
  --name           what to call the brand (mine)`;

const COLORS = ['page', 'text', 'accent', 'on-accent'];
const FLAGS = [...COLORS, 'light-accent', ...COLORS.map((c) => `dark-${c}`), 'font', 'heading-font', 'corners', 'name'];
const FONT_FILE = /\.(woff2?|ttf|otf)$/i;
const WEIGHTS = { thin: 100, extralight: 200, light: 300, regular: 400, book: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, heavy: 800, black: 900 };

/** How much of the text color the highest surface carries, when the text and the accent allow it. */
const LIFT = { light: 0.06, dark: 0.09 };

class Ask extends Error {}

function parse(args) {
  const given = {};
  let folder;
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) {
      if (folder !== undefined) throw new Ask(`one folder only, not "${folder}" and "${args[i]}"`);
      folder = args[i];
      continue;
    }
    const [flag, inline] = args[i].slice(2).split(/=(.*)/s);
    if (flag === 'mine') continue;
    if (!FLAGS.includes(flag)) throw new Ask(`unknown option --${flag}`);
    const value = inline ?? args[++i];
    if (value === undefined || value.startsWith('--')) throw new Ask(`--${flag} needs a value`);
    if (flag.endsWith('font')) (given[flag] ??= []).push(value);
    else if (flag in given) throw new Ask(`--${flag} is given twice`);
    else given[flag] = value;
  }
  const missing = ['page', 'text', 'accent', 'font', 'corners'].filter((f) => !(f in given));
  if (missing.length) throw new Ask(`still needed: ${missing.map((f) => `--${f}`).join(', ')}`);
  for (const flag of Object.keys(given).filter((f) => COLORS.includes(f.replace(/^(?:dark|light)-/, '')))) {
    const hex = readHex(given[flag]);
    if (!hex) throw new Ask(`--${flag} is "${given[flag]}"; write it as a hex color, such as "#0f6b52"`);
    given[flag] = hex;
  }
  if (!/^\d+(px)?$/.test(given.corners) || parseInt(given.corners, 10) > 64) throw new Ask(`--corners is "${given.corners}"; give a number of pixels from 0 to 64`);
  given.corners = parseInt(given.corners, 10);
  given.name ??= 'mine';
  if (!/^[a-z][a-z0-9-]*$/.test(given.name) || given.name === 'orrery') throw new Ask(`--name is "${given.name}"; use lowercase letters, digits and hyphens, and not orrery`);
  return { folder: folder ?? 'brand', given };
}

/** One typeface from the values of its flag: the family name, what loads it, and files to copy in. */
function typeface(flag, values) {
  const out = { family: null, fonts: [], copy: [], unloaded: false };
  for (const value of values) {
    const [, named, rest] = /^([^=/\\:]+)=(.+)$/.exec(value) ?? [];
    const source = rest ?? value;
    let family = named;
    if (/^https?:\/\//.test(source)) {
      const inUrl = /[?&]family=([^:&]+)/.exec(source)?.[1];
      family ??= inUrl && decodeURIComponent(inUrl.replace(/\+/g, ' '));
      if (!family) throw new Ask(`${flag}: that address doesn't say its family; write it as ${flag} "Family Name=${source}"`);
      out.fonts.push(source);
    } else if (FONT_FILE.test(source)) {
      const from = path.resolve(source);
      if (!fs.existsSync(from)) throw new Ask(`${flag}: there is no file ${source}`);
      const stem = path.basename(from).replace(FONT_FILE, '');
      const variable = /variable|\[.*wght.*\]|-vf\b/i.test(stem);
      const word = Object.keys(WEIGHTS).sort((a, b) => b.length - a.length).find((w) => new RegExp(`[-_ ]${w}(italic)?$`, 'i').test(stem));
      const style = /italic/i.test(stem) ? 'italic' : 'normal';
      family ??= stem.replace(/\[.*?\]/g, '').replace(/[-_ ]?(variable|vf)?[-_ ]?(italic)?$/i, '').replace(new RegExp(`[-_ ](${Object.keys(WEIGHTS).join('|')})(italic)?$`, 'i'), '').replace(/[-_]+/g, ' ').trim();
      out.fonts.push({ family, file: `fonts/${path.basename(from).replace(/[^\w.-]/g, '-')}`, weight: variable ? '100 900' : (WEIGHTS[word] ?? 400), style });
      out.copy.push(from);
    } else {
      family = source;
      out.unloaded = true;
    }
    if (!familyName(family)) throw new Ask(`${flag}: "${family}" is not a typeface name`);
    if (out.family && out.family !== family) throw new Ask(`${flag} names two typefaces, "${out.family}" and "${family}". For two files of one, write ${flag} "${out.family}=<file>"`);
    out.family = family;
  }
  return out;
}

const stack = (family) => [family, ...(/\bmono\b/i.test(family) ? ['ui-monospace', 'monospace'] : ['ui-sans-serif', 'system-ui', 'sans-serif'])];

/** The furthest of `from` toward `to`, up to `most`, that still passes; `from` itself when none does. */
const toward = (from, to, most, ok) => {
  for (let share = most; share > 0.001; share -= most / 30) if (ok(mix(from, to, share))) return mix(from, to, share);
  return from;
};

const redness = (hex) => oklch(channels(hex));
const hueGap = (a, b) => Math.min(Math.abs(a - b) % 360, 360 - (Math.abs(a - b) % 360));
/** Distance in OKLab. */
const apart = (x, y) => {
  const [a, b] = [x, y].map((hex) => {
    const [L, C, h] = redness(hex);
    return [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
  });
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/**
 * The delete and error red, where orrery's own would not do: an accent that is itself that red, so Delete would look
 * like the main button, or a red page. Returns the color and why, or the usual color.
 */
function danger(from, { page, accent }, legible) {
  const [, , hue] = redness(from);
  const red = (hex, chroma) => redness(hex)[1] >= chroma && hueGap(redness(hex)[2], hue) <= 30;
  const onRed = red(page, 0.1), likeAccent = red(accent, 0.08) && apart(accent, from) < 0.15;
  const usual = nearest(from, (hex) => legible(hex) && !sameColor(srgb(hex), srgb(accent))) ?? from;
  if (!onRed && !likeAccent) return { hex: usual };
  const reds = [];
  for (const turn of [0, -12, -24, 8])
    for (const chroma of [0.22, 0.18, 0.14, 0.1, 0.06])
      for (let L = 20; L <= 96; L++) {
        const hex = hexOf(L / 100, chroma, (hue + turn + 360) % 360);
        if (legible(hex) && hueGap(redness(hex)[2], hue) <= 40) reds.push(hex);
      }
  if (onRed) {
    // The strongest there is: a real red before a near-white one, then whichever stands furthest off the page.
    const rank = (hex) => (redness(hex)[1] >= 0.08 ? 100 : redness(hex)[1] * 100) + ratio(hex, page);
    const pool = reds.filter((hex) => apart(hex, accent) >= 0.08);
    const hex = pool.sort((a, b) => rank(b) - rank(a))[0] ?? usual;
    return { hex, why: 'page' };
  }
  const pool = reds.filter((hex) => ratio(hex, accent) >= 1.45 && apart(hex, accent) >= 0.12);
  const hex = pool.sort((a, b) => apart(a, from) - apart(b, from))[0];
  return hex ? { hex, why: 'accent' } : { hex: usual, why: 'stuck' };
}

/** Every color role of one mode, from its page, text and accent. `orrery` is that mode of brand orrery, for the status hues. */
function colors({ page, text, accent, onAccent }, dark, orrery) {
  const on = (fill) => inks({ page, text }).find((ink) => ratio(ink, fill) >= 4.5) ?? '#000000';
  // The main button and Delete are pressed: their words are picked by all three states, not the resting one alone.
  const pressed = (fill) => wordsOn(fill, inks({ page, text }));
  const c = { page, text, accent, 'on-accent': onAccent ?? pressed(accent), 'accent-line': accent };
  // A layer is the page with a little of the text in it, and no more than the text can still be read on: and the accent,
  // where it shows on the page as it is. A pale one gets a line color of its own below, and holds nothing back.
  const shows = ratio(accent, page) >= 3;
  const layer = (most) => toward(page, text, most, (hex) => ratio(text, hex) >= 4.5 && (!shows || ratio(accent, hex) >= 3));
  c['layer-1'] = layer(dark ? 0.05 : 0.03);
  c['layer-2'] = layer(dark ? LIFT.dark : LIFT.light);
  c.field = page;
  c.floating = dark ? layer(0.08) : page;
  const grounds = (...roles) => roles.map((r) => c[r]);
  const reads = (need, on) => (hex) => on.every((g) => ratio(hex, g) >= need);
  c['accent-line'] = lineOf(c);
  c['text-muted'] = toward(text, page, 0.38, reads(4.5, grounds('page', 'layer-1', 'field', 'floating')));
  const rule = reads(3, grounds('page', 'layer-1', 'layer-2', 'floating'));
  c['line-strong'] = nearest(mix(text, page, 0.45), rule) ?? c['text-muted'];
  c['line-dashed'] = nearest(mix(text, page, 0.5), rule) ?? c['text-muted'];
  let red;
  for (const status of ['positive', 'negative', 'caution']) {
    const from = orrery[status];
    const legible = reads(4.5, grounds('page', 'layer-1', 'layer-2', ...(status === 'negative' ? ['floating'] : [])));
    // A status color is never the brand's: where the accent is that red or green, the status takes another shade of it.
    if (status === 'negative') c[status] = (red = danger(from, c, legible)).hex;
    else c[status] = nearest(from, (hex) => legible(hex) && !sameColor(srgb(hex), srgb(accent))) ?? from;
    c[`on-${status}`] = status === 'negative' ? pressed(c[status]) : on(c[status]);
  }
  Object.assign(c, shadesOf(c, c['accent-line']));
  return { c, red };
}

/** A color with no hue that all but disappears into the page: a black on a dark one, a white on a light one. A button of it would read as no button. */
const lost = (accent, page) => oklch(channels(accent))[1] < 0.04 && ratio(accent, page) < 1.5;

/**
 * The accent and the words on it for one mode. A color lost on the page gives way to the text color there, with the page's
 * color for words, unless the person said otherwise: `keep` is their accent for this very mode, `words` the words they
 * gave for this mode, which the text color has to carry or the accent stays.
 */
function fillOf({ accent, keep, words, anyWords, page, text }) {
  const own = keep ?? accent;
  const carries = (ink) => ratio(ink, text) >= 4.5;
  if (keep || !lost(own, page)) return { accent: own, onAccent: words ?? anyWords };
  if (words && !carries(words)) return { accent: own, onAccent: words, stayed: true };
  return { accent: text, onAccent: [words, anyWords].find((ink) => ink && carries(ink)) ?? page, gaveWay: own };
}

/** A value each build works out from the others, never written down: there is nothing to go stale. */
const WORKED = { $description: 'Worked out at each build. Add a "$value" to set it yourself.', $extensions: { 'com.orrery': { worked: true } } };

/** A mode file: the given colors, and those worked out once. What is one color with another points at it, so one edit moves both. */
function modeDoc(id, c, gaveWords) {
  const points = { selected: 'accent', 'on-selected': 'on-accent', 'selected-line': 'accent-line', 'field-border': 'text-muted' };
  if (c['accent-line'] === c.accent) points['accent-line'] = 'accent';
  const color = Object.fromEntries(Object.entries(c).map(([role, hex]) => [role, { $value: hex }]));
  for (const [role, to] of Object.entries(points)) color[role] = { $value: `{color.${to}}` };
  const worked = ['accent-line', 'on-negative', ...(gaveWords ? [] : ['on-accent']), ...Object.keys(c).filter((role) => role.startsWith('scale-'))];
  for (const role of worked) color[role] = WORKED;
  color.line = { $value: { ...srgb(c.text), alpha: id === 'dark' ? 0.12 : 0.1 } };
  delete color.line.$value.hex;
  return {
    $extensions: { 'com.orrery': { mode: { id, name: id === 'dark' ? 'Dark' : 'Light' } } },
    color: { $type: 'color', ...color },
    ...(id === 'dark' ? { shadow: { 'shadow-lift': { $value: [] } } } : {}),
  };
}

/** The dark page and text a light brand gets when it gives none: its own hues, turned over. */
function turned(page, text) {
  const [, textC, textH] = oklch(channels(text));
  const [, pageC, pageH] = oklch(channels(page));
  // A page with a color of its own (a red one) stays that color, deeper.
  const deep = pageC >= 0.1 ? hexOf(0.28, Math.min(pageC, 0.13), pageH) : hexOf(0.19, Math.min(textC, 0.03), textH);
  return { page: deep, text: hexOf(0.95, Math.min(pageC, 0.015), pageH) };
}

/** The colors of a brand made from a page, text and accent, mode by mode, with no answers beyond those: [{ id, color, states }]. */
export function colorsFor({ page, text, accent }) {
  const status = (id) => {
    const { color } = JSON.parse(fs.readFileSync(path.join(TOKENS, `brands/orrery/modes/${id}.tokens.json`), 'utf8'));
    return Object.fromEntries(['positive', 'negative', 'caution'].map((r) => [r, color[r].$value.hex]));
  };
  const dark = lightness(page) < 0.5;
  const flip = turned(page, text);
  const modes = dark
    ? [{ id: 'dark', page, text, accent }]
    : [{ id: 'light', page, text, ...fillOf({ accent, page, text }) }, { id: 'dark', ...flip, ...fillOf({ accent, ...flip }) }];
  return modes.map((m) => {
    const { c } = colors(m, m.id === 'dark', status(m.id));
    return { id: m.id, color: c, states: statesOf({ ...c, selected: c.accent, 'on-selected': c['on-accent'] }, 0.1) };
  });
}

/** Writes the brand into `folder`, inside the app. Returns lines to print. Throws without writing when it can't. */
export function makeMine(folder, given, app = process.cwd()) {
  app = fs.realpathSync(app);
  const say = path.relative(app, folder).split(path.sep).join('/') || '.';
  const place = (file) => placeIn(app, path.join(folder, file), app, 'Nothing was written');
  place('.');
  const body = typeface('--font', given.font);
  const heading = given['heading-font'] ? typeface('--heading-font', given['heading-font']) : null;

  // A page that is already dark is the whole brand, unless its dark mode is given too.
  const darkGiven = COLORS.some((c) => `dark-${c}` in given);
  const darkPage = lightness(given.page) < 0.5;
  if (darkPage && darkGiven && !given['dark-page'])
    throw new Ask(`your --page ${given.page} is already dark, so the brand is dark as it is: take the --dark- answers out. For a second mode beside it, give --dark-page and --dark-text too`);
  const onlyDark = darkPage && !darkGiven;
  // A page that is already dark is theirs, and so is the accent they gave for it.
  const light = { page: given.page, text: given.text, ...fillOf({ accent: given.accent, keep: given['light-accent'] ?? (darkPage ? given.accent : undefined), words: given['on-accent'], page: given.page, text: given.text }) };
  const modes = [{ id: onlyDark ? 'dark' : 'light', ...light }];
  const notes = [];
  if (!onlyDark) {
    const flip = turned(given.page, given.text);
    const page = given['dark-page'] ?? flip.page, text = given['dark-text'] ?? flip.text;
    // The brand's color is the same color in dark: only the line beside it moves, unless the color is lost on the dark page.
    const fill = fillOf({ accent: given.accent, keep: given['dark-accent'], words: given['dark-on-accent'], anyWords: given['on-accent'], page, text });
    modes.push({ id: 'dark', page, text, ...fill });
    const worked = [!given['dark-page'] && `page ${page}`, !given['dark-text'] && `text ${text}`, !given['dark-accent'] && !fill.gaveWay && `accent ${fill.accent} (yours, unchanged)`].filter(Boolean);
    if (worked.length) notes.push(`Dark mode was worked out: ${worked.join(', ')}. Choose with --dark-page, --dark-text or --dark-accent.`);
  }

  // The answers first, in the words they were given in.
  // The accent itself is never refused for being pale: only words that can't be read on it are.
  const answers = ['text page'];
  const pairs = checker().pairs.map((p) => ({ role: p.role.replace('color.', ''), surface: p.surface.replace('color.', ''), need: p.need })).filter((p) => answers.includes(`${p.role} ${p.surface}`));
  const bad = modes.flatMap((m, i) => {
    const flag = (role) => (i === 0 ? `--${role}` : `--dark-${role}`);
    const colors = { page: m.page, text: m.text };
    const mode = m.id === 'dark' ? 'Dark mode' : 'Light mode';
    // A suggestion leaves room for panels a step off the page, when any shade can.
    const panel = mix(m.page, m.text, LIFT[m.id]);
    const said = explain({
      failed: pairs.filter((p) => ratio(colors[p.role], colors[p.surface]) < p.need),
      pairs, colors,
      prefer: (role, hex) => role !== 'text' || ratio(hex, panel) >= 4.5,
      mode,
      fix: (role, hex) => `  Replace your value with: ${flag(role)} "${hex}"`,
    });
    if (m.onAccent && ratio(m.onAccent, m.accent) < 4.5) {
      const ink = wordsOn(m.accent, inks(m));
      said.push(`${mode}: your words color ${m.onAccent} on your accent ${m.accent} is ${(Math.floor(ratio(m.onAccent, m.accent) * 100) / 100).toFixed(2)}:1; words need 4.5:1.\n  Your accent stays as it is. Words that read on it: ${flag('on-accent')} "${ink}", or leave ${flag('on-accent')} out.`);
    }
    return said;
  });
  if (bad.length) throw new Error(`nothing was written, because some colors can't be read:\n\n${bad.join('\n\n')}`);

  const status = (id) => {
    const { color } = JSON.parse(fs.readFileSync(path.join(TOKENS, `brands/orrery/modes/${id}.tokens.json`), 'utf8'));
    return Object.fromEntries(['positive', 'negative', 'caution'].map((r) => [r, color[r].$value.hex]));
  };
  const made = modes.map((m) => ({ id: m.id, gaveWords: m.onAccent !== undefined && [given['on-accent'], given['dark-on-accent']].includes(m.onAccent), ...colors(m, m.id === 'dark', status(m.id)) }));
  const reds = (why) => made.filter((m) => m.red.why === why).map((m) => `${m.red.hex} (${m.id})`).join(' and ');
  if (reds('accent')) notes.push(`The error red is close to your accent, so delete and error use ${reds('accent')} instead, and Delete doesn't look like your main button.`);
  if (reds('stuck')) notes.push(`The error red is close to your accent, and no other red reads on your page, so a delete button and your main button look alike. Say what each does in its words.`);
  if (reds('page')) notes.push(`Your page is red, so a delete button can't stand out as solid red. It is filled ${reds('page')}; its word has to carry it. Look at it beside your main button.`);
  if (made.some((m) => m.c['layer-2'] === m.c.page)) notes.push(`Your text or accent only just reads on your page, so ${made.filter((m) => m.c['layer-2'] === m.c.page).map((m) => m.id).join(' and ')} panels are the page color.`);

  for (const m of modes.filter((m) => m.gaveWay))
    notes.push(`${m.id === 'dark' ? 'Dark' : 'Light'} mode: your accent ${m.gaveWay} all but disappears on the page ${m.page}, so the main button and ticked boxes there are your text color ${m.accent}. To keep the exact color: --${m.id}-accent "${m.gaveWay}".`);

  for (const m of modes.filter((m) => m.stayed))
    notes.push(`${m.id === 'dark' ? 'Dark' : 'Light'} mode: your accent ${m.accent} all but disappears on the page ${m.page}. It stays, because your words color ${m.onAccent} can't be read on your text color ${m.text}. Leave --${m.id}-on-accent out to use your text color there, or name the color to use with --${m.id}-accent.`);

  // Given and worked out, side by side, wherever the two differ.
  const paled = made.filter((m) => m.c['accent-line'] !== m.c.accent);
  for (const m of paled)
    notes.push(`${m.id === 'dark' ? 'Dark' : 'Light'} mode: your accent ${m.c.accent} is ${(Math.floor(ratio(m.c.accent, m.c.page) * 100) / 100).toFixed(2)}:1 on the page, too faint for a ring or a thin line. Fills keep it; rings, thin marks and edges are ${m.c['accent-line']}, worked out.`);
  if (paled.length) notes.push(`The main button and a pressed toggle are edged in that line color. To leave their edge off, add "$value": 0 to "accent-edge" in ${say}/brand.tokens.json. Ticked boxes and switches keep theirs, or they can't be seen.`);

  const n = given.corners;
  const panel = Math.min(Math.round(n * 1.5), n + 8), tick = n && Math.min(4, Math.max(1, Math.round(n / 3)));
  const px = (value) => ({ $value: { value, unit: 'px' } });
  const brand = {
    $description: `Your brand. Edit any value here or in modes/, then run add-kit again. Colors are "#rrggbb". A value marked "worked" has no "$value": each build works it out from your colors. Add one to set it yourself.`,
    $extensions: { 'com.orrery': { name: given.name, modes: modes.map((m) => m.id), unlocked: ['*'], answers: true } },
    font: {
      $type: 'fontFamily',
      $extensions: { 'com.orrery': { fonts: [...new Set([...body.fonts, ...(heading?.fonts ?? [])].map((f) => JSON.stringify(f)))].map((f) => JSON.parse(f)) } },
      sans: { $value: stack(body.family) },
      mono: { $value: ['ui-monospace', 'SF Mono', 'Menlo', 'monospace'] },
      ...(heading ? { display: { $value: stack(heading.family) } } : {}),
    },
    // A button or field takes the corner as given; a panel is a little rounder, a small mark a little less.
    radius: { 'radius-control': px(n), 'radius-panel': px(panel), 'radius-tick': px(tick) },
    kit: {
      'radius-chip': { $value: '{radius.radius-control}' },
      'accent-edge': WORKED,
      ...(heading ? { 'font-display': { $value: '{font.display}' } } : {}),
    },
  };
  const level = (i) => ({
    $extensions: { 'com.orrery': { draw: 'hairline' } },
    fill: { $type: 'color', $value: `{color.layer-${i}}` },
    line: { $type: 'color', $value: '{color.line}' },
    'line-width': { $type: 'dimension', $value: '{border.line-width}' },
  });
  const files = {
    'brand.tokens.json': brand,
    'elevation.tokens.json': { elevation: { 'level-0': { $extensions: { 'com.orrery': { draw: 'fill' } }, fill: { $type: 'color', $value: '{color.page}' } }, 'level-1': level(1), 'level-2': level(2) } },
    ...Object.fromEntries(made.map((m) => [`modes/${m.id}.tokens.json`, modeDoc(m.id, m.c, m.gaveWords)])),
  };

  // Every file about to be written, looked at first: nothing is written over, and nothing lands outside the app.
  const fonts = new Map(); // name in fonts/ -> the files asked for under it
  for (const from of [...body.copy, ...(heading?.copy ?? [])]) {
    const name = path.basename(from).replace(/[^\w.-]/g, '-');
    fonts.set(name, [...new Set([...(fonts.get(name) ?? []), fs.realpathSync(from)])]);
  }
  const twice = [...fonts.values()].filter((from) => from.length > 1);
  if (twice.length) throw new Error(`nothing was written: these font files would have one name in ${say}/fonts. Rename one:\n${twice.flat().map((f) => `     ${path.relative(app, f)}`).join('\n')}`);
  const inside = (d) => fs.statSync(path.join(folder, d), { throwIfNoEntry: false });
  const flat = ['modes', 'fonts'].find((d) => inside(d) && !inside(d).isDirectory());
  if (flat) throw new Error(`nothing was written: ${path.posix.join(say, flat)} is a file, not a folder. Move it, or name another folder`);
  const json = Object.entries(files).map(([f, doc]) => [f, place(f), JSON.stringify(doc, null, 2) + '\n']);
  const copies = [...fonts].map(([name, [from]]) => [`fonts/${name}`, place(`fonts/${name}`), from]);
  const there = (file) => fs.lstatSync(path.join(folder, file), { throwIfNoEntry: false });
  // A token file already in the folder would be read with these, so it counts too. A font already in place is left be.
  const stray = ['', 'modes'].flatMap((d) => (fs.existsSync(path.join(folder, d)) ? fs.readdirSync(path.join(folder, d)).filter((f) => f.endsWith('.tokens.json')).map((f) => path.posix.join(d, f)) : []));
  const taken = [...new Set([...stray, ...json.map(([f]) => f).filter(there), ...copies.filter(([f, to, from]) => there(f) && to !== from).map(([f]) => f)])];
  if (taken.length) throw new Error(`nothing was written: ${say} already holds these files. Move them, or name another folder:\n${taken.map((f) => `     ${path.posix.join(say, f)}`).join('\n')}`);

  // Built once in a folder of its own first, so what is written is known to build.
  const trial = fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-mine-'));
  let built;
  try {
    for (const [f, , text] of json) {
      fs.mkdirSync(path.dirname(path.join(trial, f)), { recursive: true });
      fs.writeFileSync(path.join(trial, f), text);
    }
    for (const [f, , from] of copies) {
      fs.mkdirSync(path.join(trial, 'fonts'), { recursive: true });
      fs.copyFileSync(from, path.join(trial, f));
    }
    built = buildBrand(trial, say);
  } finally {
    fs.rmSync(trial, { recursive: true, force: true });
  }
  for (const [, to, text] of json) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text, { flag: 'wx' });
  }
  for (const [, to, from] of copies) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (to !== from) fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
  }

  const said = (f) => `${f.replace('-', ' ')} ${given[f]}`;
  const gave = [...FLAGS.filter((f) => f in given && !['name', 'corners'].includes(f) && !f.endsWith('font')).map(said), `font ${body.family}`, ...(heading ? [`heading font ${heading.family}`] : []), ...('corners' in given ? [said('corners')] : [])];
  const unloaded = [body, heading].filter((t) => t?.unloaded).map((t) => t.family);
  // Quoted when the shell would split it.
  const q = (arg) => (/^[\w./-]+$/.test(arg) ? arg : `"${arg.replace(/["\\$`]/g, '\\$&')}"`);
  return [
    `Wrote your brand to ${say}: ${Object.keys(files).join(', ')}.`,
    `You gave: ${gave.join(', ')}.`,
    `Worked out, to change in ${say}/modes/: panels and popups, borders, quiet text, success, warning and error colors, chart shades${given['on-accent'] ? '' : ', words on the accent'}; panel corners ${panel}px, small marks ${tick}px.`,
    ...(onlyDark ? ['Your page is dark, so the brand is dark whatever the system says.'] : []),
    ...notes,
    ...built.notes,
    ...(unloaded.length ? [`Nothing here loads ${[...new Set(unloaded)].join(' or ')}. If your app doesn't already, give a web address or a font file instead of the name.`] : []),
    `Next, from your app's folder: node ${q(path.relative(app, path.join(TOKENS, '../scripts/add-kit.mjs')))} --brand ${q(`./${say}`)}`,
  ];
}

export function mineCli(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(USAGE);
  try {
    const { folder, given } = parse(args);
    console.log(makeMine(path.resolve(folder), given).join('\n'));
  } catch (e) {
    console.error(`brand:new: ${e.message}${e instanceof Ask ? `\n\n${USAGE}` : ''}`);
    process.exit(e instanceof Ask ? 2 : 1);
  }
}
