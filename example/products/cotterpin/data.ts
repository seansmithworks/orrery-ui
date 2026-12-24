// Cotterpin, an invented bicycle repair helper. The wear limits are the ones Park Tool publishes (0.5% for 11 speeds and up,
// 0.75% for 10 or fewer, 1/16 inch over 12 inches with a ruler); the prices and the wording are made up. Replies are scripted.
export type Stretch = "under" | "sixteenth" | "eighth";
export type Gears = "ten" | "eleven";
export const STRETCH: { id: Stretch; label: string; percent: number }[] = [
  { id: "under", label: "Less than 1/16 inch", percent: 0.25 },
  { id: "sixteenth", label: "About 1/16 inch", percent: 0.52 },
  { id: "eighth", label: "1/8 inch or more", percent: 1.04 },
];
export const GEARS: { id: Gears; label: string; limit: number }[] = [
  { id: "ten", label: "10 or fewer", limit: 0.75 },
  { id: "eleven", label: "11 or more", limit: 0.5 },
];
export type Part = { id: string; name: string; why: string; price: number };
export type Verdict = { tone: "positive" | "caution" | "negative"; title: string; body: string; parts: Part[]; steps: string[]; minutes: number };
const CHAIN: Part = { id: "chain", name: "Chain", why: "Match the number of gears", price: 38 };
const LINK: Part = { id: "link", name: "Quick link", why: "Closes the new chain by hand", price: 6 };
const CASSETTE: Part = { id: "cassette", name: "Cassette", why: "Its teeth wore down with the chain", price: 72 };
const SWAP = ["Shift to the smallest cog", "Open the quick link and pull the old chain out", "Lay both chains side by side and match the length", "Thread the new chain and close the link", "Pedal hard in every gear and listen"];
export const verdict = (stretch: Stretch, gears: Gears): Verdict => {
  const wear = STRETCH.find((s) => s.id === stretch)!.percent, limit = GEARS.find((g) => g.id === gears)!.limit;
  if (wear < limit)
    return { tone: "positive", title: "Your chain still has life in it", body: "Skipping with a healthy chain is usually the cable. Turn the barrel adjuster a quarter turn at a time until it runs quietly.", parts: [], steps: ["Shift to the third cog", "Turn the barrel adjuster a quarter turn toward you", "Pedal and shift up and down", "Repeat until it shifts without a click"], minutes: 10 };
  if (wear > 1)
    return { tone: "negative", title: "Replace the chain and the cassette", body: "A chain this long has reshaped the cogs. A new chain alone would keep skipping.", parts: [CHAIN, LINK, CASSETTE], steps: ["Take the rear wheel off", "Undo the lockring and slide the old cassette off", "Slide the new cassette on and tighten the lockring", ...SWAP.slice(1)], minutes: 45 };
  return { tone: "caution", title: "Replace the chain this week", body: "It is just past its limit, so the cassette should be fine. Ride on it and the cassette goes too.", parts: [CHAIN, LINK], steps: SWAP, minutes: 20 };
};
export const OPENING = {
  user: "My chain skips when I push hard, mostly uphill.",
  helper: "That is usually a stretched chain riding over the teeth. A ruler settles it. Line up zero with the middle of a pin, then find the pin nearest 12 inches.",
};
export const SMALL_TALK: { match: RegExp; reply: string }[] = [
  { match: /squeal|squeak|brake/i, reply: "Squealing brakes are nearly always dirty. Wipe the rim or rotor with rubbing alcohol, then toe the pads in so the front edge touches first." },
  { match: /\b(flats?|punctur\w*|(inner)?tub(e|es|eless)|t[iy]res?)\b/i, reply: "Run a thumb around the inside of the tire before the new tube goes in. Whatever caused the first flat is often still there." },
  { match: /.*/, reply: "This example knows chains, brakes and punctures. Ask me about one of those." },
];
export const usd = (n: number) => `$${n}`;
