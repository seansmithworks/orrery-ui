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
    const missing = files.filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        // useId also runs on the server.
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
    // Radio's invalid rule names its group too, so it outranks the hover.
    const OUTRANKS = new Set(["radio/radio.css"]);
    const slips = files
      .filter((f) => f.endsWith(".css") && /data-invalid/.test(read(f)))
      .filter((f) => !OPEN.has(f) && !OUTRANKS.has(f))
      .flatMap((f) =>
        [...bare(read(f)).matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/g)]
          .filter(([, , body]) => /\bborder-color:/.test(body))
          .filter(([, sel]) => !/data-invalid/.test(sel))
          .map(([, sel]) => `${f}: ${sel.trim().replace(/\s+/g, " ")}`),
      );
    expect(slips).toEqual([]);
  });

  it("mirrors in a right-to-left page", () => {
    // Left to right on purpose, or the same both ways.
    const SAME = [
      /^(chart|gauge)\//, // a scale runs one way in every script
      /\.orr-tabs__indicator left:/, // placed by the tab's measured left and right
      /\.orr-tabbar padding-(left|right): env\(/, // the screen's own sides
      /\.orr-dialog (inset|translate):/, // centered
      /\.orr-button__spinner /, // it turns
    ];
    // A value's parts: split on the spaces outside a function, whose own are taken out from the inside.
    const parts = (value: string): string[] => {
      const next = value.replace(
        /\(([^()]*)\)/g,
        (_, inner: string) => `[${inner.replace(/\s/g, "")}]`,
      );
      return next === value ? value.split(/\s+/) : parts(next);
    };
    const oneWay = (prop: string, value: string) => {
      const [first, end, , start] = parts(value.replace(/^inset /, ""));
      if (/^(text-align|float)$/.test(prop))
        return /^(left|right)$/.test(value);
      if (/^(padding|margin|inset|border-width)$/.test(prop))
        return start !== undefined && end !== start;
      // An input's ring or foot is the same both ways; a bar down one side is not. Named here, or where a brand sets it.
      if (prop === "--orr-input-edge") return !/^inset 0 /.test(value);
      if (prop === "box-shadow" && /^var\[--orr-input-edge,/.test(first))
        return !/^var\(\s*--orr-input-edge,\s*inset 0 /.test(value);
      if (/^(translate|box-shadow)$/.test(prop))
        // A shadow a brand names falls one way in every script, as light does.
        return !/^(none|0|var\[--([\w-]+-shadow|shadow-[\w-]+)\])$/.test(first);
      if (prop === "transform") return /translate(X|3d)?\(/.test(value);
      return /(^|-)(left|right)(-|$)/.test(prop);
    };
    const edge = "var(--orr-input-edge, inset 0 0 0 1px) red";
    expect(oneWay("box-shadow", edge)).toBe(false);
    expect(oneWay("box-shadow", edge.replace("inset 0", "inset 3px"))).toBe(
      true,
    );
    expect(oneWay("--orr-input-edge", "inset 0 -1px 0 0")).toBe(false);
    expect(oneWay("--orr-input-edge", "inset 3px 0 0 0")).toBe(true);
    const RTL = /^\s*\[dir="rtl"\]/;
    const decls = files
      .filter((f) => f.endsWith(".css"))
      .flatMap((f) =>
        [...bare(read(f)).matchAll(/([^{};]*)\{([^{}]*)\}/g)].flatMap(
          ([, sel, body]) =>
            [...body.matchAll(/([\w-]+):\s*([^;]+)/g)].map(
              ([, prop, value]) => ({
                part: `${sel.match(/\.orr-[\w-]+/g)?.at(-1)} ${prop}`,
                rtl: RTL.test(sel),
                slips:
                  (!prop.startsWith("--") || prop === "--orr-input-edge") &&
                  oneWay(prop, value.trim()),
                at: `${f} ${sel.trim()} ${prop}: ${value}`.replace(/\s+/g, " "),
              }),
            ),
        ),
      );
    const mirrored = new Set(decls.filter((d) => d.rtl).map((d) => d.part));
    expect(
      decls
        .filter((d) => d.slips && !d.rtl && !mirrored.has(d.part))
        .map((d) => d.at)
        .filter((at) => !SAME.some((ok) => ok.test(at))),
    ).toEqual([]);
    // A chevron is a drawing, so its direction is in no declaration.
    const chevrons = new Set(
      decls.flatMap((d) => d.part.match(/^\S+__chevron(?= )/) ?? []),
    );
    expect(chevrons.size).toBeGreaterThanOrEqual(2);
    for (const c of chevrons)
      expect(
        [...mirrored].filter((m) => m.startsWith(`${c} `)),
        c,
      ).toHaveLength(1);
  });

  it("fades at most under reduced motion, and scrolls at once from a script", () => {
    const WANTED =
      /@media \(prefers-reduced-motion: no-preference\)\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g;
    const slips = files.flatMap((f) =>
      f.endsWith(".css")
        ? [
            ...bare(read(f))
              .replace(WANTED, "")
              .matchAll(
                /(?<![\w-])(?:transition(?:-property)?:(?!\s*(?:opacity [^,;]*|none);)|animation(?:-name)?:(?!\s*none;)|scroll-behavior:\s*smooth)[^;]*/g,
              ),
          ].map(([d]) => `${f}: ${d}`)
        : /\bsmooth\b(?!ly)|\.animate\(/.test(read(f))
          ? [f]
          : [],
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
