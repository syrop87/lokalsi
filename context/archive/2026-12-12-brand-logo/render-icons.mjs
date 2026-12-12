// Renders the favicon set from the brand mark. Re-run whenever public/brand/lokalsi-mark.svg changes.
// Usage (from the repo root): node context/changes/brand-logo/render-icons.mjs

import { copyFileSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import sharp from "sharp";

// Paths are repo-relative, whatever directory the script is started from.
const ROOT = path.resolve(import.meta.dirname, "../../..");
const MARK = path.join(ROOT, "public/brand/lokalsi-mark.svg");
const PUBLIC = path.join(ROOT, "public");

// Rasterise well above the target size, then downscale, so the small sizes stay crisp.
const DENSITY = 1200;
const CREAM = "#F8F5F0";
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

const svg = readFileSync(MARK);

/** @param {number} size */
function renderMark(size) {
  return sharp(svg, { density: DENSITY })
    .resize(size, size, { fit: "contain", background: TRANSPARENT })
    .png()
    .toBuffer();
}

// Browser tab: the mark alone on transparency.
await sharp(await renderMark(32)).toFile(path.join(PUBLIC, "favicon.png"));

// iOS home screen: iOS fills transparency with black and rounds the corners,
// so the mark sits at ~75% on an opaque cream square.
const APPLE_SIZE = 180;
const APPLE_MARK = Math.round(APPLE_SIZE * 0.75);
const offset = Math.round((APPLE_SIZE - APPLE_MARK) / 2);
const appleComposite = await sharp({
  create: { width: APPLE_SIZE, height: APPLE_SIZE, channels: 4, background: CREAM },
})
  .composite([{ input: await renderMark(APPLE_MARK), left: offset, top: offset }])
  .png()
  .toBuffer();
// Second pass: sharp applies composite after flatten within one pipeline, so drop the alpha channel here.
await sharp(appleComposite).flatten({ background: CREAM }).png().toFile(path.join(PUBLIC, "apple-touch-icon.png"));

// Modern browsers: the vector mark itself.
copyFileSync(MARK, path.join(PUBLIC, "favicon.svg"));

process.stdout.write("Wrote public/favicon.png, public/apple-touch-icon.png, public/favicon.svg\n");
