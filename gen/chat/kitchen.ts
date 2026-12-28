// The kitchen the chat knows about, as the page shows it: every value is the text in its box. factsOf is what the model
// gets, so it is always what is on screen.

export type Item = { id: number; item: string; amount: string; days: string };
export type Week = { week: string; dollars: string };
export type Recipe = { name: string; minutes: string; serves: string; needs: string; steps: string };
export type Kitchen = { shelf: Item[]; spending: Week[]; recipes: Recipe[] };

const SHELF = [
  ["Spinach", "200 g", 1],
  ["Eggs", "6", 5],
  ["Yogurt", "1 tub", 3],
  ["Chickpeas", "3 cans", 400],
  ["Basmati rice", "1.2 kg", 300],
  ["Feta", "150 g", 9],
  ["Tomatoes", "5", 4],
  ["Bread", "half a loaf", 2],
] as const;
const SPENDING = { "Nov 9": 96, "Nov 16": 112, "Nov 23": 148, "Nov 30": 88, "Dec 7": 91, "Dec 14": 104, "Dec 21": 163 };

export const KITCHEN: Kitchen = {
  shelf: SHELF.map(([item, amount, days], id) => ({ id, item, amount, days: String(days) })),
  spending: Object.entries(SPENDING).map(([week, dollars]) => ({ week, dollars: String(dollars) })),
  recipes: [
    {
      name: "Green shakshuka",
      minutes: "25",
      serves: "2",
      needs: "Spinach, Eggs, Feta",
      steps: [
        "Soften an onion in oil",
        "Wilt the spinach",
        "Make four wells and crack in the eggs",
        "Cover for 6 minutes",
        "Crumble over the feta",
      ].join("\n"),
    },
    {
      name: "Chickpea rice bowl",
      minutes: "35",
      serves: "4",
      needs: "Chickpeas, Basmati rice, Yogurt",
      steps: ["Cook the rice", "Fry the chickpeas until crisp", "Spoon over the yogurt"].join("\n"),
    },
  ],
};

/** An empty box is a number nobody knows, not a zero. */
const number = (text: string) => (text.trim() === "" || Number.isNaN(Number(text)) ? null : Number(text));
const list = (text: string, by: string) =>
  text
    .split(by)
    .map((part) => part.trim())
    .filter(Boolean);

export function factsOf({ shelf, spending, recipes }: Kitchen) {
  return {
    shelf: shelf
      .filter(({ item }) => item.trim())
      .map(({ item, amount, days }) => ({ item: item.trim(), amount: amount.trim() || null, use_by_days: number(days) })),
    spend_by_week: spending.map(({ week, dollars }) => ({ week, dollars: number(dollars) })),
    recipes: recipes
      .filter(({ name }) => name.trim())
      .map(({ name, minutes, serves, needs, steps }) => ({
        name: name.trim(),
        minutes: number(minutes),
        serves: number(serves),
        needs: list(needs, ","),
        steps: list(steps, "\n"),
      })),
  };
}
