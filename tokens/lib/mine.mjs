// node tokens/new-brand.mjs --mine [folder] --page ... : writes a person's own brand from a few answers, into their app.
// What they give is written as given, or refused with the nearest color that passes. Everything else is worked out from
// it so that it reads. No seed, no signature, no taste checks, and nothing to install.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TOKENS } from './source.mjs';
import { oklch, sameColor } from './checks.mjs';
import { buildBrand, contrastPairs } from './brand-folder.mjs';
import { explain, hexOf, lightness, nearest, ratio, readHex, srgb, channels } from './readable.mjs';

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

/** How much of the text color the highest dark surface carries. */
const DARK_LIFT = 0.09;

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
    if (/["\\\n;{}]/.test(family)) throw new Ask(`${flag}: "${family}" is not a typeface name`);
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

/** Every color role of one mode, from its page, text and accent. `orrery` is that mode of brand orrery, for the status hues. */
function colors({ page, text, accent, onAccent }, dark, orrery) {
  const on = (fill, first = [page, '#ffffff', text, '#000000']) => first.find((ink) => ratio(ink, fill) >= 4.5) ?? '#000000';
  const c = { page, text, accent, 'on-accent': onAccent ?? on(accent) };
  // A layer is the page with a little of the text in it, and no more than the text and the accent can still be read on.
  const layer = (most) => toward(page, text, most, (hex) => ratio(text, hex) >= 4.5 && ratio(accent, hex) >= 3);
  c['layer-1'] = layer(dark ? 0.05 : 0.03);
  c['layer-2'] = layer(dark ? DARK_LIFT : 0.06);
  c.field = page;
  c.floating = dark ? layer(0.08) : page;
  const grounds = (...roles) => roles.map((r) => c[r]);
  const reads = (need, on) => (hex) => on.every((g) => ratio(hex, g) >= need);
  c['text-muted'] = toward(text, page, 0.38, reads(4.5, grounds('page', 'layer-1', 'field', 'floating')));
  const rule = reads(3, grounds('page', 'layer-1', 'layer-2', 'floating'));
  c['line-strong'] = nearest(mix(text, page, 0.45), rule) ?? c['text-muted'];
  c['line-dashed'] = nearest(mix(text, page, 0.5), rule) ?? c['text-muted'];
  for (const status of ['positive', 'negative', 'caution']) {
    const from = orrery[status];
    const legible = reads(4.5, grounds('page', 'layer-1', 'layer-2', ...(status === 'negative' ? ['floating'] : [])));
    // A status color is never the brand's: where the accent is that red or green, the status takes another shade of it.
    c[status] = nearest(from, (hex) => legible(hex) && !sameColor(srgb(hex), srgb(accent))) ?? from;
    c[`on-${status}`] = on(c[status]);
  }
  const ramp = [mix(page, accent, 0.15), mix(page, accent, 0.35), mix(page, accent, 0.65), accent, text];
  ramp.forEach((hex, i) => {
    c[`scale-${i + 1}`] = hex;
    c[`scale-${i + 1}-ink`] = on(hex, [text, page, '#ffffff', '#000000']);
  });
  return c;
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

/** Writes the brand into `folder`. Returns lines to print. Throws without writing when an answer can't be read. */
export function makeMine(folder, given) {
  const say = path.relative(process.cwd(), folder) || '.';
  if (fs.existsSync(path.join(folder, 'brand.tokens.json'))) throw new Error(`${say} already holds a brand, so nothing was written. Edit it, or name another folder`);
  const body = typeface('--font', given.font);
  const heading = given['heading-font'] ? typeface('--heading-font', given['heading-font']) : null;

  // A page that is already dark is the whole brand, unless its dark mode is given too.
  const darkGiven = COLORS.some((c) => `dark-${c}` in given);
  const onlyDark = lightness(given.page) < 0.5 && !darkGiven;
  const light = { page: given.page, text: given.text, accent: given.accent, onAccent: given['on-accent'] };
  const modes = [{ id: onlyDark ? 'dark' : 'light', ...light }];
  const worked = [];
  if (!onlyDark) {
    const flip = turned(given.page, given.text);
    const page = given['dark-page'] ?? flip.page, text = given['dark-text'] ?? flip.text, onAccent = given['dark-on-accent'];
    // A worked-out accent reads on the lifted surfaces too, not only the page, or nothing could be lifted off the page.
    const reads = (grounds) => (hex) => grounds.every((g) => ratio(hex, g) >= 3) && (!onAccent || ratio(onAccent, hex) >= 4.5);
    const accent = given['dark-accent'] ?? nearest(given.accent, reads([page, mix(page, text, DARK_LIFT)])) ?? nearest(given.accent, reads([page])) ?? given.accent;
    modes.push({ id: 'dark', page, text, accent, onAccent });
    if (!darkGiven) worked.push(`Dark mode was worked out: page ${page}, text ${text}, accent ${accent}${accent === given.accent ? ' (yours, unchanged)' : ` (yours is ${ratio(given.accent, page).toFixed(2)}:1 on the dark page, too faint for dark panels, so this is a lighter shade)`}. Give --dark-page, --dark-text or --dark-accent to choose.`);
    else worked.push(`Dark mode: page ${page}, text ${text}, accent ${accent}.`);
  }

  // The answers first, in the words they were given in.
  const pairs = contrastPairs().filter((p) => ['text page', 'accent page', 'on-accent accent'].includes(`${p.role} ${p.surface}`));
  const bad = modes.flatMap((m, i) => {
    const flag = (role) => (i === 0 ? `--${role}` : `--dark-${role}`);
    return explain({
      pairs,
      colors: Object.fromEntries([['page', m.page], ['text', m.text], ['accent', m.accent], ...(m.onAccent ? [['on-accent', m.onAccent]] : [])]),
      mode: m.id === 'dark' ? 'Dark mode' : 'Light mode',
      fix: (role, hex) => `  Use it with: ${flag(role)} "${hex}"`,
    });
  });
  if (bad.length) throw new Error(`nothing was written, because some colors can't be read:\n\n${bad.join('\n\n')}`);

  const status = (id) => {
    const { color } = JSON.parse(fs.readFileSync(path.join(TOKENS, `brands/orrery/modes/${id}.tokens.json`), 'utf8'));
    return Object.fromEntries(['positive', 'negative', 'caution'].map((r) => [r, color[r].$value.hex]));
  };
  const n = given.corners;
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
    radius: { 'radius-control': px(n), 'radius-panel': px(Math.min(Math.round(n * 1.5), n + 8)), 'radius-tick': px(n && Math.min(4, Math.max(1, Math.round(n / 3)))) },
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
    ...Object.fromEntries(modes.map((m) => [`modes/${m.id}.tokens.json`, modeDoc(m.id, colors(m, m.id === 'dark', status(m.id)))])),
  };

  // Built once in a folder of its own first, so what is written is known to build.
  const trial = fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-mine-'));
  const put = (dir) => {
    fs.mkdirSync(path.join(dir, 'modes'), { recursive: true });
    for (const from of [...body.copy, ...(heading?.copy ?? [])]) {
      fs.mkdirSync(path.join(dir, 'fonts'), { recursive: true });
      const to = path.join(dir, 'fonts', path.basename(from).replace(/[^\w.-]/g, '-'));
      if (path.resolve(from) !== path.resolve(to)) fs.copyFileSync(from, to);
    }
    for (const [f, doc] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), JSON.stringify(doc, null, 2) + '\n');
  };
  try {
    put(trial);
    buildBrand(trial, say);
  } finally {
    fs.rmSync(trial, { recursive: true, force: true });
  }
  put(folder);

  const unloaded = [body, heading].filter((t) => t?.unloaded).map((t) => t.family);
  return [
    `Wrote your brand to ${say}: ${Object.keys(files).join(', ')}.`,
    ...(onlyDark ? [`Your page is dark, so the brand is dark whatever the system says.`] : worked),
    ...(unloaded.length ? [`Nothing here loads ${[...new Set(unloaded)].join(' or ')}. If your app doesn't already, give a web address or a font file instead of the name.`] : []),
    `Next, from your app's folder: node ${path.relative(process.cwd(), path.join(TOKENS, '../scripts/add-kit.mjs'))} --brand ./${say}`,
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
