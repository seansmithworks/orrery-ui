import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

describe("initialsOf", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["ada king lovelace", "AL"],
    ["Madonna", "M"],
    ["Zoë Łukasiewicz", "ZŁ"],
    // An accent written as its own code point stays on its letter.
    ["E\u0301lodie Ange", "É".normalize("NFD") + "A"],
    ["Άννα Παππά", "ΆΠ"],
    ["Лев Толстой", "ЛТ"],
    // Its capital is two letters, so it keeps its own form.
    ["ßen Amt", "ßA"],
    ["  Ada   Lovelace  ", "AL"],
    ["Ada Lovelace (Payments)", "AL"],
    ["“Ada” Lovelace", "AL"],
    ["42 Labs", "4"],
    // One letter where two would not mean the name, or would join into a word.
    ["王小明", "王"],
    ["山田 太郎", "山"],
    ["김 민준", "김"],
    ["محمد علي", "م"],
    ["דוד לוי", "דל"],
    // The vowel sign stays with its consonant; a Thai vowel written first is passed over.
    ["किरण राव", "कि"],
    ["เกษม สุข", "ก"],
    // Georgian capitals are not drawn by most fonts.
    ["ნინო", "ნ"],
    // An emoji is not a letter, however many code points it is made of.
    ["🚀 Ada Lovelace", "AL"],
    ["Ada 👩‍🚀 Lovelace 🇫🇷", "AL"],
    ["👩🏽‍🚀", ""],
    ["🚀🌕", ""],
    ["", ""],
    ["...", ""],
  ])("%s is %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  it("gives one letter when asked for one", () => {
    expect(initialsOf("Ada Lovelace", 1)).toBe("A");
  });
});
