#!/usr/bin/env node
// node eval/logo-off/import.mjs <dir>
// Copies the lineup screens ({space}-{arm}.png, {space}-{arm}-settings.png) from <dir> into eval/fixtures/logo-off/screens/
// (committed) and the anchor screens (anchor-{name}-{product|settings}.png) into eval/results/.work-logo-off/anchors/
// (local only: real products' UI, for internal evaluation, never committed). Both are downscaled to MAX_EDGE.
import fs from 'node:fs';
import path from 'node:path';
import { ANCHORS, ANCHOR_DIR, ARMS, MAX_EDGE, SCREENS, SPACES } from './common.mjs';
import { startImages } from './images.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: node eval/logo-off/import.mjs <dir>'); process.exit(2); }
const jobs = [
  ...SPACES.flatMap((s) => ARMS.flatMap((a) => [`${s}-${a}.png`, `${s}-${a}-settings.png`])).map((f) => [f, SCREENS]),
  ...ANCHORS.flatMap((a) => [`anchor-${a}-product.png`, `anchor-${a}-settings.png`]).map((f) => [f, ANCHOR_DIR]),
];
const img = await startImages();
try {
  for (const [f, to] of jobs) {
    const src = path.join(dir, f);
    if (!fs.existsSync(src)) { console.log(`missing ${f}`); continue; }
    await img.transform(src, path.join(to, f), { maxEdge: MAX_EDGE });
    console.log(`imported ${f}`);
  }
} finally {
  await img.close();
}
