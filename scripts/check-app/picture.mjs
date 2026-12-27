/* The marked picture: the screenshot with a box round each thing and its number beside it, drawn on a page of its own, so the
 * app's styles never touch the marks. */
import zlib from "node:zlib";
import { placeBadges } from "./report.mjs";

const INK = "#c4005a"; // one strong color, with a white edge so that it shows on any page

/** `marks`: [{ n, level, x, y, width, height }] in the screenshot's CSS pixels. `edge`: where the screen ends, on a page that
 * runs past it. Returns the PNG. */
export async function mark(browser, { shot, width, height, scale, phone, edge, marks, words = [] }) {
  const size = phone ? 26 : 44;
  const margin = size + 8;
  const canvas = { width: width + 2 * margin, height: height + 2 * margin };
  const boxes = marks.map((m) => {
    const x = Math.max(margin - 3, m.x + margin - 3);
    const y = Math.max(margin - 3, m.y + margin - 3);
    return { x, y, width: Math.max(8, Math.min(m.x + margin + m.width + 3, canvas.width - margin + 3) - x), height: Math.max(8, Math.min(m.y + margin + m.height + 3, canvas.height - margin + 3) - y) };
  });
  const spots = placeBadges(boxes, size, canvas, words.map((w) => ({ ...w, x: w.x + margin, y: w.y + margin })));
  const at = (b) => `left:${b.x}px;top:${b.y}px;width:${b.width}px;height:${b.height}px`;
  const html = `<!doctype html><style>
    body { margin: 0; width: ${canvas.width}px; height: ${canvas.height}px; position: relative; background: #8a8a8a; font: 700 ${phone ? 15 : 24}px/1 system-ui, sans-serif; }
    img { position: absolute; left: ${margin}px; top: ${margin}px; width: ${width}px; height: ${height}px; }
    .box, .n { position: absolute; box-sizing: border-box; }
    .box { border: ${phone ? 2 : 3}px solid ${INK}; outline: 1px solid #fff; border-radius: 4px; }
    .box.look { border-style: dashed; }
    .n { width: ${size}px; height: ${size}px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .45); display: grid; place-items: center; background: ${INK}; color: #fff; }
    .n.look { background: #fff; color: ${INK}; border-color: ${INK}; }
    .edge { position: absolute; top: ${margin}px; height: ${height}px; border-left: 3px dashed ${INK}; }
    .edge span { position: absolute; top: -${margin - 6}px; left: -3px; white-space: nowrap; color: #fff; }
  </style><img src="data:image/png;base64,${shot.toString("base64")}">${edge ? `<div class="edge" style="left:${margin + edge}px"><span>screen ends here</span></div>` : ""}${marks
    .map((m, i) => `<div class="box ${m.level}" style="${at(boxes[i])}"></div>`)
    .join("")}${marks.map((m, i) => `<div class="n ${m.level}" style="left:${spots[i].x}px;top:${spots[i].y}px">${m.n}</div>`).join("")}`;
  const context = await browser.newContext({ viewport: { width: canvas.width, height: 600 }, deviceScaleFactor: scale });
  try {
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });
    return await page.screenshot({ fullPage: true });
  } finally {
    await context.close();
  }
}

/** A screenshot's bytes, row after row. Screenshots are 8 bits a channel and not interlaced. */
function pixels(png) {
  const data = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString("latin1", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  const size = png[25] === 6 ? 4 : 3;
  const stride = png.readUInt32BE(16) * size;
  const raw = zlib.inflateSync(Buffer.concat(data));
  const out = Buffer.alloc(png.readUInt32BE(20) * stride);
  for (let i = 0, from = 0; i < out.length; i++) {
    if (i % stride === 0) from++;
    const filter = raw[(i / stride | 0) * (stride + 1)];
    const a = i % stride >= size ? out[i - size] : 0, b = i >= stride ? out[i - stride] : 0, c = i >= stride && i % stride >= size ? out[i - stride - size] : 0;
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    out[i] = raw[i + from] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
  }
  return out;
}

/** Whether two screenshots of one window look alike. A busy machine draws an edge a shade apart from one time to the next. */
export function looksSame(one, other) {
  if (one.equals(other)) return true;
  const [a, b] = [pixels(one), pixels(other)];
  return a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) <= 4);
}
