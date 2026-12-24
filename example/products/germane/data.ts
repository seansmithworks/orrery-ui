// Germane, an invented seed vault's germination desk. The species are real plants; every lot, count, name and place is made up.
export type Count = { day: number; normal: number; abnormal: number; was?: number; wasAbnormal?: number };
export type Lot = {
  id: string;
  latin: string;
  common: string;
  collector: string;
  place: string;
  collected: string;
  sown: string;
  /** The day of the test today is. */
  day: number;
  /** Days this species is counted on. */
  schedule: number[];
  counts: Count[];
};
export const SEEDS = 100;
export const DISHES = 4;
export const PASS_MARK = 85;
export const TODAY = "Thursday 24 December";

export const LOTS: Lot[] = [
  { id: "V-2091", latin: "Papaver rhoeas", common: "Field poppy", collector: "Ines Marlow", place: "Chalk field edge, Dunmere", collected: "14 August 2026", sown: "10 December", day: 14, schedule: [4, 7, 10, 14], counts: [{ day: 4, normal: 12, abnormal: 0 }, { day: 7, normal: 31, abnormal: 1 }, { day: 10, normal: 25, abnormal: 1, was: 52 }] },
  { id: "V-2094", latin: "Primula veris", common: "Cowslip", collector: "Tomas Reeve", place: "Hay meadow, Upper Lyde", collected: "2 July 2026", sown: "3 December", day: 21, schedule: [7, 14, 21, 28], counts: [{ day: 7, normal: 6, abnormal: 0 }, { day: 14, normal: 38, abnormal: 2 }] },
  { id: "V-2102", latin: "Silene dioica", common: "Red campion", collector: "Ines Marlow", place: "Oak wood, Carrow", collected: "21 July 2026", sown: "17 December", day: 7, schedule: [4, 7, 10, 14], counts: [{ day: 4, normal: 22, abnormal: 0 }] },
  { id: "V-2088", latin: "Centaurea cyanus", common: "Cornflower", collector: "Joss Adeyemi", place: "Barley margin, Dunmere", collected: "9 August 2026", sown: "14 December", day: 10, schedule: [4, 7, 14], counts: [{ day: 4, normal: 34, abnormal: 1 }, { day: 7, normal: 29, abnormal: 0 }] },
  { id: "V-2099", latin: "Daucus carota", common: "Wild carrot", collector: "Tomas Reeve", place: "Cliff path, Sallow Point", collected: "30 August 2026", sown: "12 December", day: 12, schedule: [7, 14, 21], counts: [{ day: 7, normal: 19, abnormal: 3 }] },
  { id: "V-2079", latin: "Digitalis purpurea", common: "Foxglove", collector: "Joss Adeyemi", place: "Clearfell, Carrow", collected: "18 July 2026", sown: "2 December", day: 22, schedule: [7, 14, 21], counts: [{ day: 7, normal: 41, abnormal: 0 }, { day: 14, normal: 44, abnormal: 2 }, { day: 21, normal: 9, abnormal: 1 }] },
  { id: "V-2071", latin: "Knautia arvensis", common: "Field scabious", collector: "Ines Marlow", place: "Road verge, Lyde", collected: "11 August 2025", sown: "26 November", day: 28, schedule: [7, 14, 21, 28], counts: [{ day: 7, normal: 3, abnormal: 1 }, { day: 14, normal: 17, abnormal: 4 }, { day: 21, normal: 21, abnormal: 6 }, { day: 28, normal: 8, abnormal: 2 }] },
];

export const normal = (l: Lot) => l.counts.reduce((n, c) => n + c.normal, 0);
export const abnormal = (l: Lot) => l.counts.reduce((n, c) => n + c.abnormal, 0);
export const remaining = (l: Lot) => SEEDS - normal(l) - abnormal(l);
export type Status = "due" | "running" | "passed" | "failed";
export const status = (l: Lot): Status => {
  const last = l.counts.at(-1)?.day ?? 0;
  if (normal(l) >= PASS_MARK) return "passed";
  if (last >= l.schedule.at(-1)! || normal(l) + remaining(l) < PASS_MARK) return "failed";
  return l.schedule.includes(l.day) && last < l.day ? "due" : "running";
};
export const STATUS_WORD: Record<Status, string> = { due: "Count today", running: "Growing", passed: "Passed", failed: "Below 85%" };
export const nextCount = (l: Lot) => l.schedule.find((d) => d > (l.counts.at(-1)?.day ?? 0));
/** Running total by day, from sowing. */
export const curve = (l: Lot) => {
  let total = 0;
  return [{ day: 0, total: 0 }, ...l.counts.map((c) => ({ day: c.day, total: (total += c.normal) }))];
};
/** Adds today's count, or replaces the last one and keeps what it said. */
export const record = (l: Lot, n: number, a: number): Lot => {
  const last = l.counts.at(-1);
  if (last && last.day === l.day)
    return {
      ...l,
      counts: [
        ...l.counts.slice(0, -1),
        {
          ...last,
          normal: n,
          abnormal: a,
          was: last.normal === n ? last.was : last.normal,
          wasAbnormal: last.abnormal === a ? last.wasAbnormal : last.abnormal,
        },
      ],
    };
  return { ...l, counts: [...l.counts, { day: l.day, normal: n, abnormal: a }] };
};
