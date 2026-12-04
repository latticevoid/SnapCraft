import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('src/assets/icons');
const SIZES = [16, 32, 48, 128];

// CRC32 lookup table for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return out + inside - r;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.2 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;

      // Outer rounded square badge
      const dBadge = sdRoundedRect(u, v, 0.5, 0.5, 0.44, 0.44, 0.22);
      const badgeAlpha = 1 - smoothstep(-aa, aa, dBadge);

      // Diagonal indigo -> cyan-violet gradient
      const g = clamp(0.15 + 0.7 * (u * 0.65 + v * 0.35));
      let r = Math.round(79 + (14 - 79) * g);    // #4f46e5 -> #0ea5e9
      let gr = Math.round(70 + (165 - 70) * g);
      let b = Math.round(229 + (233 - 229) * g);

      // Inner viewfinder / crop corners + center lens dot (white)
      const stroke = 0.065;
      const boxD = Math.abs(sdRoundedRect(u, v, 0.5, 0.5, 0.23, 0.23, 0.05)) - stroke * 0.5;
      // Cut out mid-edges so it looks like 4 crisp viewfinder brackets
      const inMidX = Math.abs(u - 0.5) < 0.085;
      const inMidY = Math.abs(v - 0.5) < 0.085;
      const bracketAlpha = (inMidX || inMidY) ? 0 : (1 - smoothstep(-aa, aa, boxD));

      // Center shutter circle
      const dCenter = Math.hypot(u - 0.5, v - 0.5) - 0.095;
      const centerAlpha = 1 - smoothstep(-aa, aa, dCenter);

      const fgAlpha = Math.max(bracketAlpha, centerAlpha);
      r = Math.round(r * (1 - fgAlpha) + 255 * fgAlpha);
      gr = Math.round(gr * (1 - fgAlpha) + 255 * fgAlpha);
      b = Math.round(b * (1 - fgAlpha) + 255 * fgAlpha);

      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = gr;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(badgeAlpha * 255);
    }
  }

  return encodePNG(size, size, rgba);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const filePath = path.join(OUT_DIR, `icon-${size}.png`);
  fs.writeFileSync(filePath, png);
  console.log(`Generated ${filePath} (${png.length} bytes)`);
}
