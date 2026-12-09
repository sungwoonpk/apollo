// Deterministically generates binary resources so no binary blobs live in git:
// tray template icons (16px/32px PNG). Earcons are generated in a later milestone.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const resources = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'resources');
mkdirSync(resources, { recursive: true });

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

function png(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Filled anti-aliased circle, black — a macOS "template" image (alpha only matters).
function circleIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  const r = size * 0.38;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const a = Math.max(0, Math.min(1, r - d + 0.5));
      const i = (y * size + x) * 4;
      buf[i] = 0;
      buf[i + 1] = 0;
      buf[i + 2] = 0;
      buf[i + 3] = Math.round(a * 255);
    }
  }
  return png(size, size, buf);
}

for (const [name, size] of [
  ['trayTemplate.png', 16],
  ['trayTemplate@2x.png', 32],
]) {
  const p = join(resources, name);
  if (!existsSync(p)) writeFileSync(p, circleIcon(size));
}

// ---- app icon: a teal orb on a dark rounded square, in macOS proportions ----
// electron-builder turns this one PNG into the .icns and .ico, so it only has to be large.
function appIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const mid = size / 2;
  const half = size * (824 / 1024) / 2; // the shape fills 824 of 1024, leaving room for the shadow
  const radius = size * (185 / 1024);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const mix = (a, b, t) => a + (b - a) * t;
  // Signed distance to a rounded square centred at (cx, cy); negative inside.
  const box = (x, y, cx, cy) => {
    const qx = Math.abs(x - cx) - (half - radius);
    const qy = Math.abs(y - cy) - (half - radius);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  };
  const orbR = size * 0.215;
  const orbY = mid + size * 0.005;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let r = 0, g = 0, b = 0, a = 0;
      const over = (cr, cg, cb, ca) => {
        const oa = ca + a * (1 - ca);
        if (oa === 0) return;
        r = (cr * ca + r * a * (1 - ca)) / oa;
        g = (cg * ca + g * a * (1 - ca)) / oa;
        b = (cb * ca + b * a * (1 - ca)) / oa;
        a = oa;
      };
      // Soft shadow under the square.
      const shadow = clamp01(1 - box(px, py, mid, mid + size * 0.012) / (size * 0.03));
      over(0, 0, 0, 0.34 * shadow * shadow);
      // The square: a dark vertical gradient with a faint lit top edge.
      const inside = clamp01(0.5 - box(px, py, mid, mid));
      if (inside > 0) {
        const t = clamp01((py - (mid - half)) / (2 * half));
        let br = mix(34, 15, t), bg = mix(38, 17, t), bb = mix(48, 21, t);
        const rim = clamp01(1 - (-box(px, py, mid, mid)) / (size * 0.004)) * (1 - t);
        br += 40 * rim; bg += 40 * rim; bb += 40 * rim;
        // The glow of the orb spills onto the square.
        const d = Math.hypot(px - mid, py - orbY);
        const glow = Math.exp(-Math.pow(d / (orbR * 1.7), 2)) * 0.5;
        br = mix(br, 13, glow); bg = mix(bg, 148, glow); bb = mix(bb, 136, glow);
        over(br, bg, bb, inside);
      }
      // The orb: lit from the upper left, deepening to the accent teal.
      const d = Math.hypot(px - mid, py - orbY);
      const orb = clamp01(orbR - d + 0.5);
      if (orb > 0) {
        const lx = (px - (mid - orbR * 0.32)) / orbR;
        const ly = (py - (orbY - orbR * 0.38)) / orbR;
        const t = clamp01(Math.hypot(lx, ly) / 1.45);
        over(mix(167, 13, Math.pow(t, 0.8)), mix(243, 118, Math.pow(t, 0.8)), mix(232, 110, Math.pow(t, 0.8)), orb * inside);
        // A small specular highlight.
        const hx = (px - (mid - orbR * 0.36)) / (orbR * 0.34);
        const hy = (py - (orbY - orbR * 0.46)) / (orbR * 0.2);
        over(255, 255, 255, 0.55 * clamp01(1 - Math.hypot(hx, hy)) * orb);
      }
      const i = (y * size + x) * 4;
      buf[i] = Math.round(r); buf[i + 1] = Math.round(g); buf[i + 2] = Math.round(b); buf[i + 3] = Math.round(a * 255);
    }
  }
  return png(size, size, buf);
}

const iconPath = join(resources, 'icon.png');
if (!existsSync(iconPath)) writeFileSync(iconPath, appIcon(1024));

// ---- earcons (C12.7): short tones ~-14 LUFS, written to resources/ and renderer public/ ----
const SR = 16000;
const AMP = 0.35;

function toneAmp(freq, ms, amp, fadeMs = 8) {
  const n = Math.round((SR * ms) / 1000);
  const fade = Math.round((SR * fadeMs) / 1000);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let env = 1;
    if (i < fade) env = i / fade;
    else if (i > n - fade) env = (n - i) / fade;
    out[i] = Math.round(Math.sin((2 * Math.PI * freq * i) / SR) * amp * env * 32767);
  }
  return out;
}

function tone(freq, ms, fadeMs = 8) {
  return toneAmp(freq, ms, AMP, fadeMs);
}

function concat(parts) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Int16Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function wav(samples) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  Buffer.from(samples.buffer, samples.byteOffset, dataSize).copy(buf, 44);
  return buf;
}

const earcons = {
  'wake.wav': concat([tone(660, 60), tone(880, 60)]), // two rising notes, 120ms
  'done.wav': tone(520, 100),
  'error.wav': tone(220, 150),
  // F1 nudge: single soft note, 90ms, quieter than wake (~-18 LUFS vs -14).
  'nudge.wav': toneAmp(720, 90, 0.18),
  // H6 ring: a gentle two-note loop (~1s) for timer/alarm alerts.
  'ring.wav': concat([toneAmp(660, 220, 0.3), toneAmp(880, 220, 0.3), tone(0, 60), toneAmp(660, 220, 0.3), toneAmp(880, 220, 0.3), tone(0, 60)]),
};
const publicEarcons = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src/renderer/public/earcons');
mkdirSync(publicEarcons, { recursive: true });
for (const [name, samples] of Object.entries(earcons)) {
  const data = wav(samples);
  for (const dir of [resources, publicEarcons]) {
    const p = join(dir, name);
    if (!existsSync(p)) writeFileSync(p, data);
  }
}
console.log('assets ok:', resources);
