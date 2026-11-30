// Draws a handwritten-looking demo signature as a transparent PNG
// (used only by the demo seed; real users draw or upload their own).
const zlib = require('zlib');

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = Array.from({ length: 256 }, (_, n) => {
    c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function seeded(str) {
  let s = 0;
  for (const ch of str) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

function makeSignaturePng(name, w = 420, h = 130) {
  const rand = seeded(name);
  const alpha = new Float32Array(w * h);
  const stamp = (cx, cy, r) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y += 1) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x += 1) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const d = Math.hypot(x - cx, y - cy);
        const a = Math.max(0, Math.min(1, r + 0.5 - d));
        const i = y * w + x;
        alpha[i] = Math.max(alpha[i], a);
      }
    }
  };
  const line = (pts, width) => {
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i];
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const taper = width * (0.75 + 0.35 * Math.sin((i / pts.length) * Math.PI));
        stamp(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, taper);
      }
    }
  };
  // Main cursive stroke: a chain of loops, one per letter of the surname.
  const letters = Math.min(Math.max(name.replace(/[^A-Za-z]/g, '').length, 6), 12);
  const pts = [];
  const x0 = 30; const span = w - 90;
  for (let i = 0; i <= letters * 24; i += 1) {
    const t = i / (letters * 24);
    const k = t * letters * Math.PI * 2;
    const amp = 22 + 14 * rand();
    const x = x0 + t * span + Math.cos(k) * 9;
    const y = h * 0.52 - Math.sin(k) * amp * (0.6 + 0.4 * Math.sin(t * 3 + rand())) - (i < 30 ? (30 - i) * 0.9 : 0);
    pts.push([x, y]);
  }
  line(pts, 1.6);
  // Flourish underline.
  const under = [];
  for (let i = 0; i <= 80; i += 1) {
    const t = i / 80;
    under.push([x0 - 5 + t * (span + 40), h * 0.8 + Math.sin(t * Math.PI) * -10 + t * 6]);
  }
  line(under, 1.2);
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    rgba[i * 4] = 18; rgba[i * 4 + 1] = 42; rgba[i * 4 + 2] = 110; rgba[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  return encodePng(w, h, rgba);
}

module.exports = { makeSignaturePng };
