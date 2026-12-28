import { describe, expect, it } from "vitest";
import {
  curvePoints,
  monotonePath,
  placeValues,
  stepPath,
  valuesToWrite,
  xPositions,
  yExtent,
  yPosition,
  type Point,
} from "./geometry";

describe("yPosition", () => {
  it("runs top down over the domain", () => {
    expect(yPosition(0, [0, 10])).toBe(100);
    expect(yPosition(10, [0, 10])).toBe(0);
  });
  it("returns the vertical middle when the domain has no span", () => {
    expect(yPosition(5, [5, 5])).toBe(50);
  });
});

const pointsOf = (values: number[]) => {
  const xs = xPositions(values.map((_, i) => i));
  const extent = yExtent(values, undefined, false);
  return values.map((v, i): Point => [xs[i], yPosition(v, extent)]);
};
const numbers = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number);

describe("curvePoints", () => {
  const pts = pointsOf([96, 112, 148, 88, 91, 104, 163]);

  it("turns where the step path turns", () => {
    // M x y, then H V H for each step.
    const d = numbers(stepPath(pts));
    const line = curvePoints(pts, 1);
    expect(line).toHaveLength(1 + (pts.length - 1) * 3);
    for (let i = 1; i < pts.length; i++) {
      const [mid, y, x] = d.slice(2 + (i - 1) * 3);
      const [before, after, end] = line.slice(1 + (i - 1) * 3);
      expect(before[0]).toBeCloseTo(mid, 2);
      expect(before[1]).toBeCloseTo(pts[i - 1][1], 2);
      expect(after[0]).toBeCloseTo(mid, 2);
      expect(after[1]).toBeCloseTo(y, 2);
      expect(end[0]).toBeCloseTo(x, 2);
    }
  });

  it("lies on the monotone path, not on the straight line between its points", () => {
    const d = numbers(monotonePath(pts));
    const line = curvePoints(pts, 2);
    const each = (line.length - 1) / (pts.length - 1);
    for (let i = 1; i < pts.length; i++) {
      const [, y1, , y2, , y3] = d.slice(2 + (i - 1) * 6);
      const y0 = pts[i - 1][1];
      // A quarter of the way along, by the cubic the browser is given.
      const quarter = (27 * y0 + 27 * y1 + 9 * y2 + y3) / 64;
      expect(line[(i - 1) * each + each / 4][1]).toBeCloseTo(quarter, 1);
      expect(line[i * each]).toEqual(pts[i]);
    }
  });
});

describe("valuesToWrite", () => {
  it("puts the highest, the lowest, the ends and the marked one first, each once", () => {
    expect(valuesToWrite([96, 112, 148, 88, 91, 104, 163], 4)).toEqual({
      known: [0, 1, 2, 3, 4, 5, 6],
      first: [6, 3, 0, 4],
      over: 6,
      under: 3,
    });
  });
  it("leaves out a first at zero, and the line still goes past the lowest there is", () => {
    expect(valuesToWrite([0, 12, 43, 30])).toEqual({
      known: [1, 2, 3],
      first: [2, 1, 3],
      over: 2,
      under: undefined,
    });
  });
  it("lets the marked one, then an end, speak for its equals", () => {
    expect(valuesToWrite([5, 9, 5, 9, 9], 1).first).toEqual([1, 0, 4]);
    expect(valuesToWrite([5, 9, 5, 9, 9]).first).toEqual([4, 0]);
  });
  it("has nothing to write for no data", () => {
    expect(valuesToWrite([]).known).toEqual([]);
  });
});

describe("placeValues", () => {
  const HEIGHT = 200;
  const TALL = 19;
  const CURVES = { straight: 0, step: 1, monotone: 2 };
  type Options = { width?: number; words?: number; marked?: number; limit?: number; now?: number };
  const place = (
    values: number[],
    curve: number,
    { width = 328, words = 24, marked, limit, now }: Options = {},
  ) => {
    const pts = pointsOf(values);
    const { places, start, end } = placeValues(
      pts,
      curve,
      values.map(() => ({ width: words, height: TALL })),
      valuesToWrite(values, marked).first,
      {
        width,
        height: HEIGHT,
        stroke: 1.5,
        dot: marked,
        limit:
          limit === undefined
            ? undefined
            : { y: limit, thick: 1, label: { width: 80, height: 18 } },
        now: now === undefined ? undefined : { x: now, thick: 1 },
      },
    );
    const plot = width - start - end;
    const px = ([x, y]: Point): Point => [(x / 100) * plot, (y / 100) * HEIGHT];
    return {
      start,
      end,
      plot,
      points: pts.map(px),
      line: curvePoints(pts, curve).map(px),
      boxes: places.map(
        (p) =>
          p && {
            left: p[0],
            right: p[0] + words,
            top: p[1],
            bottom: p[1] + TALL,
          },
      ),
    };
  };
  type Placed = ReturnType<typeof place>;
  type Box = NonNullable<Placed["boxes"][number]>;
  /** The line, a tenth of a pixel or so at a time, goes into the box. */
  const crossed = (box: Box, line: readonly Point[]) =>
    line.some(([x0, y0], k) => {
      const [x1, y1] = line[k + 1] ?? [x0, y0];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 10) + 1;
      return Array.from({ length: n }, (_, j) => j / n).some((t) => {
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        return x > box.left && x < box.right && y > box.top && y < box.bottom;
      });
    });
  const expectClean = ({ boxes, line, start, end, plot }: Placed) => {
    const seen = boxes.filter((b) => b !== undefined);
    seen.forEach((box, i) => {
      expect(box.left).toBeGreaterThanOrEqual(-start - 0.5);
      expect(box.right).toBeLessThanOrEqual(plot + end + 0.5);
      expect(crossed(box, line)).toBe(false);
      for (const other of seen.slice(i + 1))
        expect(
          // Values keep 4px apart, sideways and up and down.
          box.left < other.right + 3.5 &&
            other.left < box.right + 3.5 &&
            box.top < other.bottom + 3.5 &&
            other.top < box.bottom + 3.5,
        ).toBe(false);
    });
  };

  for (const [name, curve] of Object.entries(CURVES)) {
    it(`stands over a peak and under a dip (${name})`, () => {
      const { boxes, points } = place([50, 90, 50, 10, 50], curve);
      expect(boxes[1]!.bottom).toBeLessThan(points[1][1]);
      expect((boxes[1]!.left + boxes[1]!.right) / 2).toBeCloseTo(points[1][0]);
      expect(boxes[3]!.top).toBeGreaterThan(points[3][1]);
      expect((boxes[3]!.left + boxes[3]!.right) / 2).toBeCloseTo(points[3][0]);
    });

    it(`stays inside at both ends (${name})`, () => {
      const up = place([10, 50, 90], curve, { marked: 2 });
      expect(up.boxes[0]!.left).toBe(0);
      expect(up.boxes[2]!.right).toBe(up.plot);
      expect([up.start, up.end]).toEqual([0, 0]);
    });

    it(`keeps every value of any shape off the line and the others, at any width (${name})`, () => {
      const shapes = [
        [96, 112, 148, 88, 91, 104, 163],
        [70, 60, 50, 40, 30, 20, 10],
        [20, 80, 25, 75, 30, 85, 15, 70],
        [50, 50, 50, 50],
        [12, 14, 13, 95, 12, 15, 13],
        [90, 40],
        [40, 90, 35, 85, 45, 95, 30, 80, 50, 88, 38, 70],
        [47, 47, 55, 63, 74, 75, 70, 63, 72],
      ];
      for (const values of shapes)
        for (const width of [288, 328, 668, 1248])
          for (const words of [24, 48, 90]) {
            const marked = values.length - 1;
            const placed = place(values, curve, { width, words, marked });
            expectClean(placed);
            for (const i of valuesToWrite(values, marked).first)
              expect(placed.boxes[i], `${values} at ${width}`).toBeDefined();
          }
    });
  }

  it("takes the free side of a slope", () => {
    const { boxes, points } = place([10, 50, 90], 0, { width: 200, words: 40 });
    // Rising: the room is over it on the way up, so the words end where the point is.
    expect(boxes[1]!.bottom).toBeLessThan(points[1][1]);
    expect(boxes[1]!.right).toBeLessThanOrEqual(points[1][0]);
    const down = place([90, 50, 10], 0, { width: 200, words: 40 });
    expect(down.boxes[1]!.left).toBeGreaterThanOrEqual(down.points[1][0]);
  });

  it("leaves out what has no clean place, and never the ends, the highest or the lowest", () => {
    const values = [40, 90, 35, 85, 45, 95, 30, 80, 50, 88, 38, 70];
    const { boxes } = place(values, 2, { width: 288, words: 60 });
    expect(boxes.filter(Boolean).length).toBeLessThan(values.length);
    for (const i of [0, 5, 6, 11]) expect(boxes[i]).toBeDefined();
  });

  it("gives an end room beside the plot only where it has none inside", () => {
    const values = [50, 90, 10, 80, 20, 85, 15, 50];
    expect(place(values, 0, { words: 24 }).start).toBe(0);
    const tight = place(values, 0, { words: 80 });
    expect(tight.start).toBeGreaterThan(80);
    expect(tight.boxes[0]!.right).toBeLessThan(tight.points[0][0]);
    expectClean(tight);
  });

  it("stays off a line to stay under, its label, and a line up the plot", () => {
    const values = [10, 40, 60, 70];
    const { boxes, plot } = place(values, 2, { limit: 20, now: 66 });
    for (const box of boxes) {
      expect(box!.top < 39 && box!.bottom > 40).toBe(false);
      expect(box!.left < 80 && box!.top < 62 && box!.bottom > 39).toBe(false);
      const x = 0.66 * plot;
      expect(box!.left < x && box!.right > x + 1).toBe(false);
    }
  });
});
