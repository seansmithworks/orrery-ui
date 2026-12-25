// Scripts written in two cases, where a pair of capitals is how a name is shortened.
const CASED = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Armenian}]/u;
// Hebrew has no capitals, but shortens a name to a letter from each end all the same.
const PAIRED = /^\p{Script=Hebrew}/u;
// Thai and Lao write these vowels before the consonant they follow: the letter a name is known by comes next.
const LEADING_VOWEL = /^[\u0E40-\u0E44\u0EC0-\u0EC4]/u;

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : undefined;
/** What a reader sees as one letter each, so an accent or a vowel sign stays on its own. */
const letters = (word: string) =>
  segmenter
    ? Array.from(segmenter.segment(word), (s) => s.segment)
    : Array.from(word.normalize("NFC"));

/** The first letter of a word, a capital where the script has them. */
function initial(word: string) {
  const all = letters(word);
  const first =
    (LEADING_VOWEL.test(word)
      ? all.map((l) => l.replace(LEADING_VOWEL, "")).find(Boolean)
      : undefined) ?? all[0];
  if (!CASED.test(first)) return first;
  const capital = first.toUpperCase();
  return letters(capital).length === 1 ? capital : first;
}

/**
 * The one or two letters a name is shortened to. Two, from the first and last word, where the script does that
 * (Latin, Greek, Cyrillic, Armenian, Hebrew); one elsewhere: a Chinese name is known by its first character, and two
 * Arabic letters side by side would join into a word. A word in brackets, such as a team, is left out. Empty when the
 * name holds no letter or number.
 */
export function initialsOf(name: string, most: 1 | 2 = 2): string {
  const words = name
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+/u, ""))
    .filter(Boolean);
  if (!words.length) return "";
  const first = initial(words[0]);
  const last = words[words.length - 1];
  const pairs = (w: string) => CASED.test(w) || PAIRED.test(w);
  return most === 2 && words.length > 1 && pairs(words[0]) && pairs(last)
    ? first + initial(last)
    : first;
}
