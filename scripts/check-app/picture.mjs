/* The marked picture: the screenshot with a box round each thing and its number beside it, drawn on a page of its own, so the
 * app's styles never touch the marks. */
import { placeBadges } from "./report.mjs";

const INK = "#c4005a"; // one strong color, with a white edge so that it shows on any page

/** `marks`: [{ n, level, x, y, width, height }] in the screenshot's CSS pixels. `edge`: where the screen ends, on a page that
 * runs past it. Returns the PNG. */
export async function mark(browser, { shot, width, height, scale, phone, edge, marks }) {
  const size = phone ? 26 : 44;
  const margin = size + 8;
  const canvas = { width: width + 2 * margin, height: height + 2 * margin };
  const boxes = marks.map((m) => {
    const x = Math.max(margin - 3, m.x + margin - 3);
    const y = Math.max(margin - 3, m.y + margin - 3);
    return { x, y, width: Math.max(8, Math.min(m.x + margin + m.width + 3, canvas.width - margin + 3) - x), height: Math.max(8, Math.min(m.y + margin + m.height + 3, canvas.height - margin + 3) - y) };
  });
  const spots = placeBadges(boxes, size, canvas);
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
