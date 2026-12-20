#!/usr/bin/env node
// Lanyard Rush's pictures, made here as small PNG files: no camera, no scanner, nothing from anywhere else.
//
//   node artwork/lanyard-rush/pictures.mjs        writes games/lanyard-rush/images/grass.png
//
// The ground of the park wears grass.png as a texture that repeats (kit.three: material `map` and `repeat`), so it is
// a soft, low-contrast tile: strong detail would shimmer at a distance. The same seed gives the same picture.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "..", "games", "lanyard-rush", "images");

/** A seeded random number generator, so the picture is the same every time. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function crc32(buf) {
  let crc = ~0;
  for (const b of buf) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

/** A PNG file (8 bits, RGB) of w by h pixels from paint(x, y) -> [r, g, b]. */
function png(w, h, paint) {
  const chunk = (type, data) => {
    const t = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rows = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) Buffer.from(paint(x, y)).copy(rows, y * (1 + w * 3) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// Grass: a meadow green with soft clumps (a coarse grid of random shades, smoothed) and a few lighter blades.
const N = 64, CELL = 8;
const rand = rng(20271217);
const cells = Array.from({ length: (N / CELL + 1) * (N / CELL + 1) }, () => rand());
const at = (cx, cy) => cells[((cy % (N / CELL + 1)) + N / CELL + 1) % (N / CELL + 1) * (N / CELL + 1) + (((cx % (N / CELL + 1)) + N / CELL + 1) % (N / CELL + 1))];
const smoothNoise = (x, y) => {
  const gx = x / CELL, gy = y / CELL, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx, b = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
  return a * (1 - sy) + b * sy;
};
const blade = rng(11);
const grass = png(N, N, (x, y) => {
  const n = smoothNoise(x, y), speck = blade() < 0.035 ? 0.1 : 0;
  const k = 0.9 + n * 0.16 + speck;
  return [Math.round(84 * k), Math.round(138 * k), Math.round(58 * k)];
});
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "grass.png"), grass);
console.log(`games/lanyard-rush/images/grass.png  ${N}x${N}, ${grass.length} bytes`);
