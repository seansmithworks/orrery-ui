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
import { placeIn } from '../../scripts/add-kit/place.mjs';

export const USAGE = `Makes your own brand from a few answers. Run it from your app's folder:

  node <orrery-ui>/tokens/new-brand.mjs --mine [folder] \\
    --page "#f4f7f2" --text "#17261f" --accent "#0f6b52" --font "Karla" --corners 10

  folder           where the brand is kept, ./brand when left out
  --page           the color behind everything
  --text           the color of words
  --accent         the color of the main button and the focus ring
  --font           your typeface: a name, a web address, or a font file (repeat it for more weights)
  --heading-font   a second typeface for titles, the same three ways
  --corners        how round a button or field is, in pixels; 0 is square
  --on-accent      the color of words on the accent; picked for you when left out
  --dark-page, --dark-text, --dark-accent, --dark-on-accent
                   your own dark mode; what you leave out is worked out from the light colors
  --name           what to call the brand (mine)`;

const COLORS = ['page', 'text', 'accent', 'on-accent'];
const FLAGS = [...COLORS, ...COLORS.map((c) => `dark-${c}`), 'font', 'heading-font', 'corners', 'name'];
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
  for (const flag of Object.keys(given).filter((f) => COLORS.includes(f.replace(/^dark-/, '')))) {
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

/** `from` moved toward `to` by `share`, in sRGB. */
const mix = (from, to, share) => {
  const [a, b] = [channels(from), channels(to)];
  return `#${a.map((v, i) => Math.round((v + (b[i] - v) * share) * 255).toString(16).padStart(2, '0')).join('')}`;
};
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
  const on = (fill, first = [page, '#ffffff', text, '#000000']) => first.find((ink) => ratio(ink, fill) >= 4.5) ?? '#000000';
  const c = { page, text, accent, 'on-accent': onAccent ?? on(accent) };
  // A layer is the page with a little of the text in it, and no more than the text and the accent can still be read on.
  const layer = (most) => toward(page, text, most, (hex) => ratio(text, hex) >= 4.5 && ratio(accent, hex) >= 3);
  c['layer-1'] = layer(dark ? 0.05 : 0.03);
  c['layer-2'] = layer(dark ? LIFT.dark : LIFT.light);
  c.field = page;
  c.floating = dark ? layer(0.08) : page;
  const grounds = (...roles) => roles.map((r) => c[r]);
  const reads = (need, on) => (hex) => on.every((g) => ratio(hex, g) >= need);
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
    c[`on-${status}`] = on(c[status]);
  }
  const ramp = [mix(page, accent, 0.15), mix(page, accent, 0.35), mix(page, accent, 0.65), accent, text];
  ramp.forEach((hex, i) => {
    c[`scale-${i + 1}`] = hex;
    c[`scale-${i + 1}-ink`] = on(hex, [text, page, '#ffffff', '#000000']);
  });
  return { c, red };
}

/**
 * The accent and the words on it for a dark mode that was given no accent. A worked-out one reads on the lifted
 * surfaces too, not only the page. A gray or black accent turns over, to a near-white button with dark words, and a dark
 * hue keeps its color as it gets lighter, so neither looks switched off.
 */
function darkAccent(accent, page, text, words) {
  const reads = (grounds, ink) => (hex) => grounds.every((g) => ratio(hex, g) >= 3) && (!ink || ratio(ink, hex) >= 4.5);
  const lifted = [page, mix(page, text, LIFT.dark)];
  const [L, C, h] = oklch(channels(accent));
  // A light gray or white already reads as a button, and stays.
  if (C < 0.04 && L < 0.75 && !words) return { accent: text, onAccent: page, how: 'turned over' };
  const from = C >= 0.04 && L < 0.42 && !reads(lifted)(accent) ? hexOf(0.68, Math.max(C, 0.16), h) : accent;
  const found = (ink) => nearest(from, reads(lifted, ink)) ?? nearest(from, reads([page], ink));
  const kept = words && found(words);
  if (kept) return { accent: kept, onAccent: words };
  return { accent: found() ?? accent, lost: words };
}

/** A mode file: the given and worked-out colors. What is one color with another points at it, so one edit moves both. */
function modeDoc(id, c) {
  const points = { selected: 'accent', 'on-selected': 'on-accent', 'field-border': 'text-muted' };
  const color = Object.fromEntries(Object.entries(c).map(([role, hex]) => [role, { $value: hex }]));
  for (const [role, to] of Object.entries(points)) color[role] = { $value: `{color.${to}}` };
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
  return { page: hexOf(0.19, Math.min(textC, 0.03), textH), text: hexOf(0.95, Math.min(pageC, 0.015), pageH) };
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
  const light = { page: given.page, text: given.text, accent: given.accent, onAccent: given['on-accent'] };
  const modes = [{ id: onlyDark ? 'dark' : 'light', ...light }];
  const notes = [];
  if (!onlyDark) {
    const flip = turned(given.page, given.text);
    const page = given['dark-page'] ?? flip.page, text = given['dark-text'] ?? flip.text;
    const words = given['dark-on-accent'] ?? given['on-accent'];
    const found = given['dark-accent'] ? { accent: given['dark-accent'], onAccent: words } : darkAccent(given.accent, page, text, words);
    // Words given for dark are kept or refused below; words given for light can give way, and that is said.
    if (found.lost && given['dark-on-accent']) found.onAccent = found.lost;
    modes.push({ id: 'dark', page, text, accent: found.accent, onAccent: found.onAccent });
    const worked = [!given['dark-page'] && `page ${page}`, !given['dark-text'] && `text ${text}`, !given['dark-accent'] && `accent ${found.accent}${found.how ? ', turned over so the button does not look switched off' : found.accent === given.accent ? ' (yours, unchanged)' : ` (yours is ${ratio(given.accent, page).toFixed(2)}:1 on the dark page, so this one is lighter)`}`].filter(Boolean);
    if (worked.length) notes.push(`Dark mode was worked out: ${worked.join(', ')}. Choose with --dark-page, --dark-text or --dark-accent.`);
    if (found.lost && !given['dark-on-accent']) notes.push(`Dark mode: your words color ${found.lost} can't be read on any accent that also shows on the dark page, so dark uses other words on it. Give --dark-page and --dark-accent to keep it.`);
  }

  // The answers first, in the words they were given in.
  const answers = ['text page', 'accent page', 'on-accent accent'];
  const pairs = checker().pairs.map((p) => ({ role: p.role.replace('color.', ''), surface: p.surface.replace('color.', ''), need: p.need })).filter((p) => answers.includes(`${p.role} ${p.surface}`));
  // A light accent that has to be muted on the page may still show as it is on the dark one.
  const keep = (role, i) => {
    const dark = modes[1];
    if (i !== 0 || role !== 'accent' || !dark || 'dark-accent' in given || ratio(given.accent, mix(dark.page, dark.text, LIFT.dark)) < 3) return '';
    return `\n  To keep your own color in dark mode, also add: --dark-accent "${given.accent}"`;
  };
  const bad = modes.flatMap((m, i) => {
    const flag = (role) => (i === 0 ? `--${role}` : `--dark-${role}`);
    const colors = Object.fromEntries([['page', m.page], ['text', m.text], ['accent', m.accent], ...(m.onAccent ? [['on-accent', m.onAccent]] : [])]);
    // A suggestion leaves room for panels a step off the page, when any shade can.
    const panel = mix(m.page, m.text, LIFT[m.id]);
    return explain({
      failed: pairs.filter((p) => colors[p.role] && ratio(colors[p.role], colors[p.surface]) < p.need),
      pairs, colors,
      prefer: (role, hex) => (role === 'accent' ? ratio(hex, panel) >= 3 : role !== 'text' || ratio(hex, panel) >= 4.5),
      mode: m.id === 'dark' ? 'Dark mode' : 'Light mode',
      fix: (role, hex) => `  Replace your value with: ${flag(role)} "${hex}"${keep(role, i)}`,
    });
  });
  if (bad.length) throw new Error(`nothing was written, because some colors can't be read:\n\n${bad.join('\n\n')}`);

  const status = (id) => {
    const { color } = JSON.parse(fs.readFileSync(path.join(TOKENS, `brands/orrery/modes/${id}.tokens.json`), 'utf8'));
    return Object.fromEntries(['positive', 'negative', 'caution'].map((r) => [r, color[r].$value.hex]));
  };
  const made = modes.map((m) => ({ id: m.id, ...colors(m, m.id === 'dark', status(m.id)) }));
  const reds = (why) => made.filter((m) => m.red.why === why).map((m) => `${m.red.hex} (${m.id})`).join(' and ');
  if (reds('accent')) notes.push(`The error red is close to your accent, so delete and error use ${reds('accent')} instead, and Delete doesn't look like your main button.`);
  if (reds('stuck')) notes.push(`The error red is close to your accent, and no other red reads on your page, so a delete button and your main button look alike. Say what each does in its words.`);
  if (reds('page')) notes.push(`Your page is red, so a delete button can't stand out as solid red. It is filled ${reds('page')}; its word has to carry it. Look at it beside your main button.`);
  if (made.some((m) => m.c['layer-2'] === m.c.page)) notes.push(`Your text or accent only just reads on your page, so ${made.filter((m) => m.c['layer-2'] === m.c.page).map((m) => m.id).join(' and ')} panels are the page color.`);

  const n = given.corners;
  const panel = Math.min(Math.round(n * 1.5), n + 8), tick = n && Math.min(4, Math.max(1, Math.round(n / 3)));
  const px = (value) => ({ $value: { value, unit: 'px' } });
  const brand = {
    $description: `Your brand. Edit any value here or in modes/, then run add-kit again. Colors are "#rrggbb".`,
    $extensions: { 'com.orrery': { name: given.name, modes: modes.map((m) => m.id), unlocked: ['*'] } },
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
    ...Object.fromEntries(made.map((m) => [`modes/${m.id}.tokens.json`, modeDoc(m.id, m.c)])),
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
  try {
    for (const [f, , text] of json) {
      fs.mkdirSync(path.dirname(path.join(trial, f)), { recursive: true });
      fs.writeFileSync(path.join(trial, f), text);
    }
    for (const [f, , from] of copies) {
      fs.mkdirSync(path.join(trial, 'fonts'), { recursive: true });
      fs.copyFileSync(from, path.join(trial, f));
    }
    buildBrand(trial, say);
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
