const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const publicDir = path.join(__dirname, '..', 'public');
const logoDir = path.join(publicDir, 'images', 'logo');
fs.mkdirSync(logoDir, { recursive: true });

/* ------------------------------------------------------------------ */
/* PNG encoder                                                         */
/* ------------------------------------------------------------------ */

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------------ */
/* Geometry helpers (all source coordinates are in a 64 × 64 grid)     */
/* ------------------------------------------------------------------ */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function inRoundedRect(px, py, size, radius) {
  const cx = clamp(px, radius, size - radius);
  const cy = clamp(py, radius, size - radius);
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function arcGeometry(x1, y1, x2, y2, radius) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.hypot(dx, dy);
  const half = distance / 2;
  const height = Math.sqrt(Math.max(0, radius * radius - half * half));
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const centerX = midX + (-dy / distance) * height;
  const centerY = midY + (dx / distance) * height;
  const start = Math.atan2(y1 - centerY, x1 - centerX);
  const end = Math.atan2(y2 - centerY, x2 - centerX);
  return { centerX, centerY, radius, start, end };
}

function distanceToArc(px, py, arc) {
  const dx = px - arc.centerX;
  const dy = py - arc.centerY;
  const distance = Math.hypot(dx, dy);
  let angle = Math.atan2(dy, dx);
  while (angle < arc.start) angle += Math.PI * 2;
  while (angle > arc.start + Math.PI * 2) angle -= Math.PI * 2;
  if (angle >= arc.start && angle <= arc.end) {
    return Math.abs(distance - arc.radius);
  }
  return Math.min(
    Math.hypot(px - (arc.centerX + arc.radius * Math.cos(arc.start)), py - (arc.centerY + arc.radius * Math.sin(arc.start))),
    Math.hypot(px - (arc.centerX + arc.radius * Math.cos(arc.end)), py - (arc.centerY + arc.radius * Math.sin(arc.end)))
  );
}

/* ------------------------------------------------------------------ */
/* Brand mark                                                          */
/* ------------------------------------------------------------------ */

const markVariants = {
  icon: {
    strokes: [
      { width: 7.2, points: [20, 17, 20, 47] },
      { width: 7.2, points: [22.5, 32, 41, 18] },
      { width: 7.2, points: [22.5, 32, 36, 42.5] },
    ],
    arcs: [
      { width: 2.9, geometry: arcGeometry(44, 39.5, 44, 50.5, 10.5) },
      { width: 2.9, geometry: arcGeometry(49, 36, 49, 54, 17) },
    ],
  },
  favicon: {
    strokes: [
      { width: 7.8, points: [20, 17, 20, 47] },
      { width: 7.8, points: [22.5, 32, 41, 18] },
      { width: 7.8, points: [22.5, 32, 36, 42.5] },
    ],
    arcs: [
      { width: 3.2, geometry: arcGeometry(44.5, 39, 44.5, 51, 10.5) },
      { width: 3.2, geometry: arcGeometry(50, 35.5, 50, 54.5, 17) },
    ],
  },
};

function inMark(px, py, variant) {
  const mark = markVariants[variant];
  for (const stroke of mark.strokes) {
    const [ax, ay, bx, by] = stroke.points;
    if (distanceToSegment(px, py, ax, ay, bx, by) <= stroke.width / 2) return true;
  }
  for (const arc of mark.arcs) {
    if (distanceToArc(px, py, arc.geometry) <= arc.width / 2) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Gradient + renderer                                                 */
/* ------------------------------------------------------------------ */

const gradientStops = [
  { offset: 0, color: [16, 185, 129] },
  { offset: 0.55, color: [5, 150, 105] },
  { offset: 1, color: [13, 148, 136] },
];

function lerpColor(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function gradientColor(px, py, size) {
  const x0 = (8 / 64) * size;
  const y0 = (4 / 64) * size;
  const x1 = (58 / 64) * size;
  const y1 = (62 / 64) * size;
  const t = clamp(
    ((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2),
    0,
    1
  );

  let color;
  if (t <= gradientStops[1].offset) {
    color = lerpColor(gradientStops[0].color, gradientStops[1].color, t / gradientStops[1].offset);
  } else {
    color = lerpColor(
      gradientStops[1].color,
      gradientStops[2].color,
      (t - gradientStops[1].offset) / (1 - gradientStops[1].offset)
    );
  }

  const sheenX = (16 / 64) * size;
  const sheenY = (10 / 64) * size;
  const sheenRadius = (42 / 64) * size;
  const sheenDistance = Math.hypot(px - sheenX, py - sheenY);
  const sheen = sheenDistance >= sheenRadius ? 0 : 0.38 * (1 - sheenDistance / sheenRadius);
  return [
    Math.round(color[0] * (1 - sheen) + 167 * sheen),
    Math.round(color[1] * (1 - sheen) + 243 * sheen),
    Math.round(color[2] * (1 - sheen) + 208 * sheen),
  ];
}

function renderIcon(size, { maskable = false, variant = 'icon' } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const radius = maskable ? 0 : (15 / 64) * size;

  // Maskable icons keep the mark inside the central 80% safe circle.
  const scale = maskable ? (6.8 / 512) * size : 1;
  const offsetX = maskable ? (19.9 / 512) * size : 0;
  const offsetY = maskable ? (21.9 / 512) * size : 0;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;

          if (!maskable && !inRoundedRect(px, py, size, radius)) continue;

          const markX = maskable ? (px - offsetX) / scale : (px / size) * 64;
          const markY = maskable ? (py - offsetY) / scale : (py / size) * 64;
          const color = inMark(markX, markY, variant) ? [255, 255, 255] : gradientColor(px, py, size);

          r += color[0];
          g += color[1];
          b += color[2];
          a += 255;
        }
      }

      const total = samples * samples;
      const index = (y * size + x) * 4;
      if (a === 0) {
        rgba[index] = 0;
        rgba[index + 1] = 0;
        rgba[index + 2] = 0;
        rgba[index + 3] = 0;
      } else {
        rgba[index] = Math.round(r / (a / 255));
        rgba[index + 1] = Math.round(g / (a / 255));
        rgba[index + 2] = Math.round(b / (a / 255));
        rgba[index + 3] = Math.round(a / total);
      }
    }
  }

  return encodePng(size, size, rgba);
}

/* ------------------------------------------------------------------ */
/* ICO wrapper (PNG-compressed 32 × 32 icon)                           */
/* ------------------------------------------------------------------ */

function encodeIco(png, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, png]);
}

/* ------------------------------------------------------------------ */
/* Targets                                                             */
/* ------------------------------------------------------------------ */

const targets = [
  { file: path.join(logoDir, 'icon-192.png'), size: 192, options: { variant: 'icon' } },
  { file: path.join(logoDir, 'icon-512.png'), size: 512, options: { variant: 'icon' } },
  { file: path.join(logoDir, 'icon-maskable-192.png'), size: 192, options: { maskable: true, variant: 'icon' } },
  { file: path.join(logoDir, 'icon-maskable-512.png'), size: 512, options: { maskable: true, variant: 'icon' } },
  { file: path.join(logoDir, 'apple-touch-icon.png'), size: 180, options: { maskable: true, variant: 'icon' } },
];

for (const target of targets) {
  const png = renderIcon(target.size, target.options);
  fs.writeFileSync(target.file, png);
  console.log(`Generated ${path.relative(publicDir, target.file)} (${png.length} bytes)`);
}

const appleTouchPng = renderIcon(180, { maskable: true, variant: 'icon' });
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), appleTouchPng);
console.log(`Generated apple-touch-icon.png (${appleTouchPng.length} bytes)`);

const faviconPng = renderIcon(32, { variant: 'favicon' });
const faviconIco = encodeIco(faviconPng, 32);
fs.writeFileSync(path.join(logoDir, 'favicon.ico'), faviconIco);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), faviconIco);
console.log(`Generated favicon.ico (${faviconIco.length} bytes)`);
