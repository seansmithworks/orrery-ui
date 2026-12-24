/** Where a shared object is on the screen right now, and how fast it is going, in px (and scale) per second. */
export type Place = {
  left: number;
  top: number;
  height: number;
  velocity: { x: number; y: number; scale: number };
};

/** Every mounted copy of every shared object, newest last. */
export type Places = {
  read(id: string): Place | null;
  add(id: string, read: () => Place): () => void;
};

export function createPlaces(): Places {
  const copies = new Map<string, Array<() => Place>>();
  return {
    read: (id) => copies.get(id)?.at(-1)?.() ?? null,
    add(id, read) {
      copies.set(id, [...(copies.get(id) ?? []), read]);
      return () => {
        const rest = (copies.get(id) ?? []).filter((copy) => copy !== read);
        if (rest.length) copies.set(id, rest);
        else copies.delete(id);
      };
    },
  };
}
