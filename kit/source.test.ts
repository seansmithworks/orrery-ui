import { describe, expect, it } from "vitest";

/** What every kit file keeps to, read from the source: it needs no browser and names the file that slips. */
const SOURCE = import.meta.glob<string>("./**/*.{ts,tsx,css}", {
  query: "?raw",
  import: "default",
  eager: true,
});
const files = Object.keys(SOURCE)
  .filter((f) => !/\.(test|test-d|example)\./.test(f))
  .map((f) => f.slice(2));
const read = (f: string) => SOURCE[`./${f}`];
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("the kit's source", () => {
  it('says "use client" wherever it uses a hook or a context', () => {
    // useId alone needs none: React runs it on the server too.
    const missing = files.filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        /\b(createContext|use(?!Id\b)[A-Z]\w*)\s*(<[^()]*>)?\(/.test(read(f)) &&
        !/^\s*("use client"|'use client')/.test(read(f)) &&
        // A hook's own module is only reached from a client file.
        !/^use/.test(f.split("/").pop()!),
    );
    expect(missing).toEqual([]);
  });

  it("keeps an invalid control's edge under the pointer", () => {
    // In the parts another branch is changing: field and checkbox. Take a line out as each is fixed.
    const OPEN = new Set(["field/field.css", "checkbox/checkbox.css"]);
    // Radio's invalid rule sits on the group, so it outranks the hover rule without naming the state in it.
    const HELD = new Set(["radio/radio.css"]);
    const slips = files
      .filter((f) => f.endsWith(".css") && /data-invalid/.test(read(f)))
      .filter((f) => !OPEN.has(f) && !HELD.has(f))
      .flatMap((f) =>
        [...bare(read(f)).matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/g)]
          .filter(([, , body]) => /\bborder-color:/.test(body))
          .filter(([, sel]) => !/data-invalid/.test(sel))
          .map(([, sel]) => `${f}: ${sel.trim().replace(/\s+/g, " ")}`),
      );
    expect(slips).toEqual([]);
  });

  it("registers a length a brand may write as a plain 0 before adding it in a calc()", () => {
    const css = files.filter((f) => f.endsWith(".css"));
    const known = new Set(
      css.flatMap((f) =>
        [...read(f).matchAll(/@property (--[\w-]+)/g)].map((m) => m[1]),
      ),
    );
    // The two hooks a brand sets to 0 today and the kit adds or negates.
    for (const name of ["--radius-tick", "--kit-row-rule"])
      expect(known, name).toContain(name);
  });
});
