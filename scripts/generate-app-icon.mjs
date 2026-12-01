import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const size = 1024;
const scale = 2;
const width = size * scale;
const pixels = new Uint8Array(width * width * 3);
const output = resolve('assets/app-icon-1024.png');

const green = [41, 74, 57];
const cream = [244, 237, 204];

function setPixel(x, y, color) {
  x = Math.round(x * scale);
  y = Math.round(y * scale);
  if (x < 0 || y < 0 || x >= width || y >= width) return;
  const index = (y * width + x) * 3;
  pixels[index] = color[0];
  pixels[index + 1] = color[1];
  pixels[index + 2] = color[2];
}

function disk(x, y, radius, color) {
  const left = Math.floor((x - radius) * scale);
  const right = Math.ceil((x + radius) * scale);
  const top = Math.floor((y - radius) * scale);
  const bottom = Math.ceil((y + radius) * scale);
  const radiusSquared = (radius * scale) ** 2;
  for (let py = top; py <= bottom; py++) {
    for (let px = left; px <= right; px++) {
      if ((px - x * scale) ** 2 + (py - y * scale) ** 2 <= radiusSquared) {
        const index = (py * width + px) * 3;
        pixels[index] = color[0];
        pixels[index + 1] = color[1];
        pixels[index + 2] = color[2];
      }
    }
  }
}

function roundedRect(x, y, w, h, radius, color) {
  for (let py = 0; py < width; py++) {
    for (let px = 0; px < width; px++) {
      const sx = px / scale;
      const sy = py / scale;
      if (sx < x || sy < y || sx > x + w || sy > y + h) continue;
      const qx = Math.max(x + radius, Math.min(sx, x + w - radius));
      const qy = Math.max(y + radius, Math.min(sy, y + h - radius));
      if ((sx - qx) ** 2 + (sy - qy) ** 2 <= radius ** 2) {
        const index = (py * width + px) * 3;
        pixels[index] = color[0];
        pixels[index + 1] = color[1];
        pixels[index + 2] = color[2];
      }
    }
  }
}

function line(x1, y1, x2, y2, radius = 17, color = cream) {
  const distance = Math.hypot(x2 - x1, y2 - y1);
  for (let step = 0; step <= Math.ceil(distance * 2); step++) {
    const t = step / Math.max(1, Math.ceil(distance * 2));
    disk(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, radius, color);
  }
}

function quadratic(a, b, c, radius = 17, color = cream) {
  let previous = a;
  for (let step = 1; step <= 120; step++) {
    const t = step / 120;
    const point = [
      (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * b[0] + t ** 2 * c[0],
      (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * b[1] + t ** 2 * c[1]
    ];
    line(previous[0], previous[1], point[0], point[1], radius, color);
    previous = point;
  }
}

roundedRect(22, 22, 980, 980, 300, green);
setPixel(0, 0, [246, 245, 238]);
quadratic([512, 714], [372, 568], [512, 244], 18);
quadratic([512, 244], [652, 568], [512, 714], 18);
quadratic([512, 714], [278, 714], [194, 390], 18);
quadratic([194, 390], [386, 414], [512, 714], 18);
quadratic([512, 714], [746, 714], [830, 390], 18);
quadratic([830, 390], [638, 414], [512, 714], 18);
line(300, 800, 724, 800, 18);

const rgba = new Uint8Array(size * (size * 3 + 1));
for (let y = 0; y < size; y++) {
  rgba[y * (size * 3 + 1)] = 0;
  for (let x = 0; x < size; x++) {
    let red = 0;
    let greenValue = 0;
    let blue = 0;
    for (let sy = 0; sy < scale; sy++) {
      for (let sx = 0; sx < scale; sx++) {
        const index = ((y * scale + sy) * width + x * scale + sx) * 3;
        red += pixels[index];
        greenValue += pixels[index + 1];
        blue += pixels[index + 2];
      }
    }
    const outputIndex = y * (size * 3 + 1) + 1 + x * 3;
    rgba[outputIndex] = red / (scale * scale);
    rgba[outputIndex + 1] = greenValue / (scale * scale);
    rgba[outputIndex + 2] = blue / (scale * scale);
  }
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const value of buffer) crc = crcTable[(crc ^ value) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const buffer = Buffer.alloc(data.length + 12);
  buffer.writeUInt32BE(data.length, 0);
  name.copy(buffer, 4);
  data.copy(buffer, 8);
  buffer.writeUInt32BE(crc32(Buffer.concat([name, data])), data.length + 8);
  return buffer;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(size, 0);
header.writeUInt32BE(size, 4);
header[8] = 8;
header[9] = 2;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(Buffer.from(rgba), { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
]);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, png);
console.log(`Wrote ${output}`);
