// Skerrow, an invented night ferry line. Every port, ship, price and time here is made up.
export type FlagLetter = "K" | "F" | "G" | "D" | "C" | (string & {});

export const ROUTE = { from: "Haldness", to: "Sandrøy" };
export const DAYS = [
  { id: "24", label: "Tonight", date: "Thursday 24 December" },
  { id: "25", label: "Fri 25", date: "Friday 25 December" },
  { id: "26", label: "Sat 26", date: "Saturday 26 December" },
  { id: "27", label: "Sun 27", date: "Sunday 27 December" },
];

export type Ship = {
  id: string;
  letter: FlagLetter;
  name: string;
  departs: string;
  arrives: string;
  hours: string;
  checkIn: string;
  from: number;
  /** The one line that tells the crossings apart. */
  note: string;
  taken: string;
};
export const SHIPS: Ship[] = [
  { id: "kittiwake", letter: "K", name: "Kittiwake", departs: "21:30", arrives: "08:45", hours: "11 h 15 min", checkIn: "21:00", from: 64, note: "Calmest water, breakfast on board", taken: "ACDFILNOQT" },
  { id: "fulmar", letter: "F", name: "Fulmar", departs: "22:15", arrives: "07:30", hours: "9 h 15 min", checkIn: "21:45", from: 79, note: "Fastest tonight", taken: "ABCEFHIJKMNPQS" },
  { id: "gannet", letter: "G", name: "Gannet", departs: "23:40", arrives: "10:55", hours: "11 h 15 min", checkIn: "23:10", from: 52, note: "Cheapest, takes dogs", taken: "BGHKMR" },
];

/** D deck, bow at the top: four cabins across, port outside, two inside, starboard outside. */
export type Cabin = { letter: string; outside: boolean; row: number; column: number; price: number; beds: string; where: string };
const ROWS = 5;
export const cabinsFor = (ship: Ship): Cabin[] =>
  Array.from({ length: ROWS * 4 }, (_, i) => {
    const row = Math.floor(i / 4), column = i % 4, outside = column === 0 || column === 3;
    return {
      letter: String.fromCharCode(65 + i),
      outside, row, column,
      price: ship.from + (outside ? 28 : 0) + (row === 0 ? 14 : 0),
      beds: row === 0 ? "One double bed" : "Two lower beds",
      where: row === 0 ? "Forward, quietest" : row === ROWS - 1 ? "Aft, near the engines" : "Midships, steadiest",
    };
  });
export const isTaken = (ship: Ship, cabin: Cabin) => ship.taken.includes(cabin.letter);
export const euro = (n: number) => `€${n}`;
