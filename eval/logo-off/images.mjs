// Image work in a blank Chromium page, so no image library is needed: downscale, paint masks, render HTML to PNG.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

export async function startImages() {
  const browser = await chromium.launch();
  const tool = await browser.newPage();

  // Draw `src` scaled so its long edge is at most maxEdge; paint each mask rect (fractions of the image) with the median
  // colour of a thin ring just outside it, so the blank blends into the surface it sits on instead of reading as a box.
  // With `crop` (a rect in fractions) and `tile` (px), the masked image is then cut to the crop and cover-fitted, centred,
  // into a tile x tile square: every tile has the same size and aspect, so phone vs desktop format is no cue, and no
  // letterbox bars are drawn (bars would carry the crop's aspect).
  async function transform(srcPath, outPath, { maxEdge = Infinity, rects = [], crop = null, tile = 0 } = {}) {
    const b64 = await tool.evaluate(async ([b64, maxEdge, rects, crop, tile]) => {
      const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const s = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const c = new OffscreenCanvas(Math.round(img.width * s), Math.round(img.height * s));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      for (const r of rects) {
        const rx = Math.max(0, Math.floor(r.x * c.width)), ry = Math.max(0, Math.floor(r.y * c.height));
        const rw = Math.min(c.width - rx, Math.ceil(r.w * c.width)), rh = Math.min(c.height - ry, Math.ceil(r.h * c.height));
        const ring = 3, px = [];
        const sx = Math.max(0, rx - ring), sy = Math.max(0, ry - ring);
        const d = x.getImageData(sx, sy, Math.min(c.width - sx, rw + 2 * ring), Math.min(c.height - sy, rh + 2 * ring));
        for (let yy = 0; yy < d.height; yy++) for (let xx = 0; xx < d.width; xx++) {
          const inside = xx >= rx - sx && xx < rx - sx + rw && yy >= ry - sy && yy < ry - sy + rh;
          if (!inside) { const i = (yy * d.width + xx) * 4; px.push([d.data[i], d.data[i + 1], d.data[i + 2]]); }
        }
        const med = (k) => px.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)] ?? 128;
        x.fillStyle = `rgb(${med(0)},${med(1)},${med(2)})`;
        x.fillRect(rx, ry, rw, rh);
      }
      let final = c;
      if (crop && tile) {
        const cx = crop.x * c.width, cy = crop.y * c.height, cw = crop.w * c.width, ch = crop.h * c.height;
        const side = Math.min(cw, ch);
        final = new OffscreenCanvas(tile, tile);
        const t = final.getContext('2d');
        t.imageSmoothingQuality = 'high';
        t.drawImage(c, cx + (cw - side) / 2, cy + (ch - side) / 2, side, side, 0, 0, tile, tile);
      }
      const bytes = new Uint8Array(await (await final.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let out = ''; for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(out);
    }, [fs.readFileSync(srcPath).toString('base64'), maxEdge, rects, crop, tile]);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
  }

  async function renderHtml(html, outPath, { width = 1600, scale = 2 } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.screenshot({ path: outPath, fullPage: true });
    await ctx.close();
  }

  return { transform, renderHtml, close: () => browser.close() };
}
