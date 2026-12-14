// 마켓플레이스용 아이콘(images/icon.png, 256x256)을 그린다. 외부 패키지 없이 PNG를 직접 만든다.
//   node scripts/make-icon.mjs        확장 아이콘 images/icon.png (256x256)
//   node scripts/make-icon.mjs 128    게시자 로고 images/logo-128.png (게시자 등록 화면에 올리는 128x128)
import { writeFileSync, mkdirSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const BASE = 256; // 도형 좌표는 256 기준으로 적고, 다른 크기는 비율로 맞춘다.
const SIZE = Number(process.argv[2] ?? BASE);
const SCALE = BASE / SIZE;
const SS = 4; // 가장자리를 부드럽게 하려고 4배로 그린 뒤 평균을 낸다.

const BG = [0x1b, 0x26, 0x3b];
const LENS = [0xf4, 0xf6, 0xfa];
const KEY = [0xff, 0xb4, 0x2b];

// 거리 기반 도형. 점이 안에 있으면 true.
const roundedSquare = (x, y, r) => {
  const c = BASE / 2;
  const half = BASE / 2 - 4;
  const dx = Math.max(Math.abs(x - c) - (half - r), 0);
  const dy = Math.max(Math.abs(y - c) - (half - r), 0);
  return dx * dx + dy * dy <= r * r;
};
const ring = (x, y, cx, cy, rOut, rIn) => {
  const d = Math.hypot(x - cx, y - cy);
  return d <= rOut && d >= rIn;
};
const disc = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;
// 선분(두께 있는)
const segment = (x, y, x1, y1, x2, y2, w) => {
  const vx = x2 - x1, vy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (x1 + t * vx), y - (y1 + t * vy)) <= w / 2;
};

function colorAt(x, y) {
  if (!roundedSquare(x, y, 48)) return null; // 투명
  const cx = 112, cy = 112;
  if (disc(x, y, 112, 112, 14) || segment(x, y, 112, 112, 112, 150, 14)) return KEY; // 열쇠 구멍
  if (ring(x, y, cx, cy, 70, 52) || segment(x, y, 164, 164, 214, 214, 24)) return LENS; // 돋보기
  return BG;
}

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let py = 0; py < SIZE; py++) {
  raw[py * (SIZE * 4 + 1)] = 0; // 필터 없음
  for (let px = 0; px < SIZE; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = colorAt((px + (sx + 0.5) / SS) * SCALE, (py + (sy + 0.5) / SS) * SCALE);
        if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
      }
    }
    const o = py * (SIZE * 4 + 1) + 1 + px * 4;
    raw[o] = a ? Math.round(r / a) : 0;
    raw[o + 1] = a ? Math.round(g / a) : 0;
    raw[o + 2] = a ? Math.round(b / a) : 0;
    raw[o + 3] = Math.round((a / (SS * SS)) * 255);
  }
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // 비트 깊이
ihdr[9] = 6; // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const out = join(root, SIZE === BASE ? 'images/icon.png' : `images/logo-${SIZE}.png`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`${out} (${png.length} bytes)`);
