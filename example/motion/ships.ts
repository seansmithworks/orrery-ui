export type Ship = {
  id: string;
  to: string;
  booked: number;
  fare: number;
};

const ship = (id: string, to: string, booked: number, fare: number): Ship => ({
  id,
  to,
  booked,
  fare,
});

export const QUEUE = [
  ship("Tern", "Orcas Island", 142, 14.5),
  ship("Osprey", "Friday Harbor", 208, 18.25),
  ship("Heron", "Lopez Village", 96, 12.75),
  ship("Petrel", "Shaw Landing", 61, 11.5),
  ship("Curlew", "Sidney", 174, 26.4),
];
/** Ships that can still join, in turn. */
export const HARBOR = [
  ship("Plover", "Anacortes", 119, 16),
  ship("Avocet", "Guemes", 38, 6.5),
  ship("Dunlin", "Lummi Island", 57, 8.75),
];

export const USD = { style: "currency", currency: "USD" } as const;
export const passengers = (ships: readonly Ship[]) =>
  ships.reduce((sum, s) => sum + s.booked, 0);
export const fares = (ships: readonly Ship[]) =>
  Math.round(ships.reduce((sum, s) => sum + s.booked * s.fare, 0) * 100) / 100;
