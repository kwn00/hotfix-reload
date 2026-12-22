// 6F · 대표실: 월넛 벽과 통창의 깊은 새벽, 따뜻한 스탠드. 왼쪽은 응접실, 칸막이 너머 오른쪽은 책벽과 큰 책상.
// 창은 벽시계를 따라가는 전자 창문이다. 이야기 단서: 이젤의 발표판(월 09:00, 오래된 서버에 가위표), 6:58 에 선 괘종시계.
import { MOODS } from './moods.ts';
import { halo } from './shell.ts';
import { Paint, dot, mix, seeded } from './act3-px.ts';
import { FACE, WALL, art, arts, bevel, block, dots, face, paint, pool, screenFrame, shaft, stamp } from './act3-kit.ts';
import { BACK_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';

/** 월넛 · 놋쇠 (어두움 → 밝음) */
export const W = ['#1b1115', '#2d1c1e', '#462e2a', '#634335', '#836046', '#ab825e'] as const, B = ['#3f2c20', '#73542f', '#ab8a54', '#dcbc7c', '#fff0c4'] as const;
const BOOKS = ['#6e3346', '#33507a', '#4d6040', '#7d683a', '#433c66', '#878494', '#7a4a34', '#2c5a62'];

/** 책장: 칸마다 책 · 상패 · 화병. 아래는 문 달린 장 */
export function bookcase(w: number, h: number, seed: number) {
  return paint(w, h, p => {
    const r = seeded(seed), low = 34; p.r(0, 0, w, h, W[0]);
    const cols = Math.max(1, Math.round(w / 40)), cw = w / cols;
    for (let y = 8; y < h - low - 6; y += 23) for (let k = 0; k < cols; k++) {
      const x0 = Math.round(k * cw) + 3, x1 = Math.round((k + 1) * cw) - 2, sy = y + 20; p.r(x0, y, x1 - x0, 3, '#120a10');
      if (r() < 0.16) { // 상패 · 지구본
        const m = (x0 + x1) >> 1; if (r() < 0.5) p.r(m - 4, sy - 2, 9, 2, W[1]).r(m - 1, sy - 5, 3, 3, B[1]).o(m + 0.5, sy - 10, 4.5, 5, B[2])
          .r(m - 2, sy - 14, 2, 6, B[3]); else p.r(m - 3, sy - 2, 7, 2, B[1]).o(m + 0.5, sy - 8, 6, 6, '#2f5a72').o(m - 1, sy - 10, 3, 2.4, '#4f8a78')
          .r(m + 2, sy - 7, 3, 3, '#4f8a78');
      } else for (let x = x0; x < x1 - 2;) {
        const bw = 2 + Math.floor(r() * 3), bh = 11 + Math.floor(r() * 7), c = BOOKS[Math.floor(r() * BOOKS.length)];
        if (r() < 0.07) { p.r(x, sy - 3, 11, 3, c).r(x + 1, sy - 6, 9, 3, BOOKS[Math.floor(r() * 8)]).r(x, sy - 3, 11, 1, mix(c, '#ffffff', 0.2)); x += 13; continue; }
        if (x + bw > x1) break;
        p.r(x, sy - bh, bw, bh, c).r(x, sy - bh, 1, bh, mix(c, '#ffe0b0', 0.28)).r(x + bw - 1, sy - bh, 1, bh, mix(c, '#0a0614', 0.45))
          .r(x, sy - bh + 3, bw, 1, r() > 0.5 ? B[2] : mix(c, '#000000', 0.3)); x += bw + (r() < 0.12 ? 3 : 0);
      }
    }
    for (let y = 8; y < h - low + 4; y += 23) p.r(0, y - 3, w, 1, W[4]).r(0, y - 2, w, 1, W[3]).r(0, y - 1, w, 1, W[1]);
    for (let k = 0; k <= cols; k++) { const x = Math.min(w - 3, Math.max(0, Math.round(k * cw) - 1)); p.r(x, 0, 3, h, W[2]).r(x, 0, 1, h, W[4]).r(x + 2, 0, 1, h, W[1]); }
    p.r(0, h - low, w, low, W[2]).r(0, h - low, w, 1, W[4]).r(0, h - low + 1, w, 1, W[3]).r(0, h - 4, w, 4, W[1]);
    for (let k = 0; k < cols * 2; k++) { const x = Math.round(k * cw / 2) + 3, ww = Math.round(cw / 2) - 5;
      p.r(x, h - low + 5, ww, low - 12, W[1]).r(x + 1, h - low + 6, ww - 1, low - 13, W[3]).r(x + 2, h - low + 7, ww - 3, low - 15, W[2])
      .r(k % 2 ? x + 2 : x + ww - 3, h - low + 13, 1, 4, B[3]); }
    p.r(0, 0, w, 2, W[3]).r(0, 0, w, 1, W[5]);
  });
}
/** 월넛 벽판 한 폭 (도드라진 틀). 높은 벽은 허리에서 둘로 나뉜다 */
const panel = (h: number, tone: readonly string[]) => paint(36, h, q => {
  const r = seeded(h * 7 + 1), rows: [number, number][] = h > 90 ? [[5, h - 49], [h - 37, 31]] : [[3, h - 6]]; q.r(0, 0, 36, h, tone[2]);
  for (let i = 0; i < h * 0.4; i++) q.r(r() * 36, r() * h, 1, 5 + r() * 12, r() > 0.5 ? mix(tone[2], tone[1], 0.5) : mix(tone[2], tone[3], 0.35));
  for (const [y, hh] of rows) { q.r(3, y, 30, 1, tone[0]).r(3, y, 1, hh, tone[0]).r(32, y, 1, hh, tone[3]).r(3, y + hh - 1, 30, 1, tone[4]);
    if (hh > 9) q.r(6, y + 3, 24, hh - 6, mix(tone[2], tone[3], 0.45)).r(6, y + 3, 24, 1, tone[4]).r(6, y + hh - 4, 24, 1, tone[1]); }
  if (h > 90) q.r(0, h - 43, 36, 1, tone[4]).r(0, h - 42, 36, 2, tone[3]).r(0, h - 40, 36, 1, tone[0]);
});
/** 벽판을 이어 붙인다: 구간마다 폭을 조금씩 맞춘다 */
export function panelling(c: DressCtx, spans: readonly [number, number][], y0: number, y1: number, tone: readonly string[] = W) {
  const p = panel(dots(y1 - y0), tone), uv = c.atlas.draw(p.w, p.h, q => p.to(q)), u = 36 * dot(BACK_Z);
  for (const [a, b] of spans) { const n = Math.max(1, Math.round((b - a) / u)), w = (b - a) / n;
    for (let i = 0; i < n; i++) stamp(c, uv, w, y1 - y0, a + w * (i + 0.5), (y0 + y1) / 2, WALL); }
}
/** 벨벳 커튼 (묶은 자리가 있다). flip 이면 오른쪽 */
function curtain(h: number) {
  return paint(22, h, p => {
    const c = ['#2a1230', '#43203f', '#6a3350', '#8d4a5f'], tie = Math.round(h * 0.62);
    for (let y = 0; y < h; y++) {
      const t = Math.abs(y - tie) / (y < tie ? tie : h - tie), w = Math.round(9 + 13 * Math.pow(t, 0.7) * (y < tie ? 1 : 0.62));
      for (let x = 0; x < w; x++) { const f = Math.sin((x / w) * 15 + y * 0.012) * 0.5 + 0.5; p.ramp(x, y, c, f * 2.6 + (x === w - 1 ? -1 : 0), 0.3); }
    }
    p.r(0, tie - 1, 10, 3, B[2]).r(0, tie - 1, 10, 1, B[3]); for (let x = 0; x < 22; x++) p.p(x, 0, B[1]);
  });
}
const portrait = () => paint(58, 74, p => {
  p.r(0, 0, 58, 74, B[1]).f(0, 0, 58, 74, B[3]).f(1, 1, 56, 72, B[2]).f(4, 4, 50, 66, B[0]).r(5, 5, 48, 64, '#1f2a2e');
  p.o(29, 34, 26, 30, '#2b3a3a').o(29, 32, 18, 22, '#3a4b46');
  // 어깨 · 양복 · 넥타이
  p.o(29, 72, 23, 23, '#1c2238').o(24, 70, 17, 20, '#28304c').r(5, 69, 48, 1, '#141828');
  for (let y = 0; y < 18; y++) p.r(29 - Math.floor((18 - y) / 3), 51 + y, Math.floor((18 - y) / 3) * 2, 1, '#d8d4d0');
  p.r(27, 52, 4, 4, '#8a3448').r(28, 56, 3, 13, '#6e2438').r(28, 56, 1, 13, '#a04a5a');
  // 얼굴 · 머리 · 웃는 입
  p.r(25, 44, 9, 9, '#b07a5c').o(29.5, 34, 11, 14, '#c98f6c').o(27.5, 33, 9, 12, '#e2ac84').o(29, 23, 12, 8, '#6a6872').r(17, 23, 4, 11, '#56545e')
    .r(38, 23, 3, 11, '#45434e').o(27, 20, 8, 4, '#8a8892');
  p.r(23, 32, 4, 1, '#45434e').r(32, 32, 4, 1, '#45434e').r(24, 34, 2, 2, '#1c1a26').r(33, 34, 2, 2, '#1c1a26').r(29, 35, 2, 5, '#b98060').r(24, 42, 11, 1, '#7a3a34')
    .r(25, 43, 9, 2, '#f0e8dc').r(26, 45, 7, 1, '#9a5a4a');
  p.r(20, 70, 18, 3, B[3]).r(23, 71, 12, 1, B[0]);
});
const clockFace = (p: Paint, w: number, h: number) => {
  p.r(0, 0, w, h, W[2]).r(2, 2, w - 4, h - 4, W[1]).r(0, 0, 2, h, W[4]).r(w - 2, 0, 2, h, W[0]).r(0, 0, w, 2, '#e8c89a').r(0, 2, w, 1, W[3]);
  // 눈금판 (6:58): 짧은 바늘은 7 쪽, 긴 바늘은 12 바로 앞
  p.o(12, 13, 8.6, 8.6, B[1]).o(12, 13, 7.8, 7.8, B[3]).o(12, 13, 6.8, 6.8, '#fdf2dc'); for (const [x, y] of [[11, 7], [17, 12], [11, 18], [6, 12]]) p.p(x, y, W[1]);
  p.l(12, 13, 11, 8, W[0]).l(12, 13, 9, 16, '#7a2c3c').p(12, 13, W[0]);
  // 추
  p.r(5, 24, 14, 18, '#0f0a10').f(5, 24, 14, 18, W[3]).r(11, 25, 1, 10, B[2]).o(12, 37, 3.4, 3.4, B[2]).p(11, 36, B[4]).p(10, 35, B[4]).r(7, 25, 1, 7, B[1])
    .r(16, 25, 1, 9, B[1]);
  p.r(0, h - 5, w, 5, W[2]).r(0, h - 5, w, 1, W[4]).r(0, h - 1, w, 1, W[0]);
};

function solid(c: DressCtx, b: SolidBox): boolean {
  const wood = { top: { c: '#d0a27a', rough: 0.4 }, side: { c: '#5a3632', rough: 0.6 } };
  if (b.kind === 'desk' && b.tall) { block(c, b, face(b, clockFace), { ...wood, z0: -44 }); return true; }
  if (b.kind === 'desk' && b.w > 32) { // 대표의 책상: 가죽을 두른 앞판, 놋쇠 상감
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, W[2]); for (const x of [4, w - 16]) p.r(x, 6, 12, h - 9, W[1]).r(x + 1, 7, 11, h - 10, W[3]).r(x + 2, 8, 9, h - 12, W[2]).r(x + 5, 11, 3, 2, B[3])
        .r(x + 1, 14, 10, 1, W[1]);
      p.r(19, 6, w - 38, h - 8, '#2a1418').r(20, 7, w - 40, h - 10, '#4e2430');
      for (let x = 22; x < w - 21; x += 4) for (let y = 9; y < h - 4; y += 4) p.p(x + (y % 8 === 1 ? 2 : 0), y, B[2]);
      bevel(p, W[4], W[0], '#f0c898'); p.r(0, 3, w, 1, B[2]).r(0, h - 3, w, 2, W[1]);
    }), { ...wood, z0: -72 });
    return true;
  }
  if (b.kind === 'desk' && b.tx === 14) { // 금고
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, '#4a4c60').r(2, 3, w - 4, h - 5, '#2a2b3a').r(3, 4, w - 6, h - 7, '#5c5f78').r(3, 4, w - 6, 1, '#8489a6').r(3, h - 4, w - 6, 1, '#383a4c');
      p.o(12, 13, 6, 6, '#2a2b3a').o(12, 13, 5, 5, B[2]).o(12, 13, 3.4, 3.4, B[1]).r(11, 6, 2, 14, B[3]).r(5, 12, 14, 2, B[3]).o(12, 13, 1.8, 1.8, B[4])
        .r(2, 7, 2, 3, '#9a9fbc').r(2, 16, 2, 3, '#9a9fbc'); bevel(p, '#7c809c', '#26273a', '#d8dcf0');
    }), { top: { c: '#a8aec8', rough: 0.4, metal: 0.4 }, side: { c: '#3a3c50', rough: 0.5, metal: 0.4 }, z0: -52 });
    return true;
  }
  if (b.kind === 'desk') { // 낮은 장식장
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, W[2]); for (const x of [2, 12]) p.r(x, 5, 9, h - 9, W[0]).r(x + 1, 6, 8, h - 10, W[3]).r(x + 2, 7, 6, h - 12, mix(W[3], W[4], 0.5))
        .r(x + 2, 7, 6, 1, W[5]); p.r(9, 12, 1, 4, B[4]).r(14, 12, 1, 4, B[4]).r(0, h - 3, w, 3, W[1]); bevel(p, W[4], W[0], '#ece4dc'); p.r(0, 1, w, 2, '#b8aeb0');
    }), { top: { c: '#d8d0d0', rough: 0.25 }, side: wood.side, z0: -50 });
    return true;
  }
  if (b.kind === 'platform') { // 서재의 2층 복도: 놋쇠 띠를 두른 굵은 보 + 뒤의 난간
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, W[2]).r(0, 0, w, 2, '#f0c898').r(0, 2, w, 2, W[4]).r(0, 4, w, 1, B[2]).r(0, h - 5, w, 1, B[3]).r(0, h - 4, w, 4, W[1]);
      for (let x = 0; x < w; x += 24) p.r(x + 2, 7, 20, h - 14, W[0]).r(x + 3, 8, 19, h - 15, W[3]).r(x + 4, 9, 17, h - 17, W[2]).r(x + 4, 9, 17, 1, W[4])
        .o(x + 12.5, 13.5, 2.4, 2.4, B[2]).p(x + 11, 12, B[4]);
    }), { top: { c: '#c08a66', rough: 0.45 }, side: { c: '#3a2226', rough: 0.7 }, z0: BACK_Z });
    for (let x = b.x0 + 16; x < b.x0 + b.w; x += 64) c.kit.box(5, b.y0 - c.floorY, 5, x, (b.y0 + c.floorY) / 2, -74, { c: '#3a2226', rough: 0.6 })
      .box(9, 6, 9, x, b.y0 - 3, -74, { c: '#7a5c34', rough: 0.4, metal: 0.4 }).box(9, 4, 9, x, c.floorY + 2, -74, { c: '#7a5c34', rough: 0.4, metal: 0.4 });
    return true;
  }
  if (b.kind === 'hang') { // 응접실과 집무실을 가르는 벽: 잘린 면은 어둡게, 놋쇠 단
    const d = FACE - BACK_Z, mz = (FACE + BACK_Z) / 2;
    c.kit.slab(b.w - 0.4, b.h, d - 1, b.cx, b.cy, mz - 0.5, { c: '#4a2c2e', rough: 0.7 }, 20)
      .box(b.w + 3, 5, d, b.cx, b.y0 + 2.5, mz, { c: '#8a6a3c', rough: 0.4, metal: 0.4 });
    art(c, face(b, (p, w, h) => { p.r(0, 0, w, h, '#120b11').r(0, 0, 1, h, W[2]).r(w - 1, 0, 1, h, W[1]).r(0, h - 5, w, 5, B[1]).r(0, h - 5, w, 1, B[4])
      .r(0, h - 1, w, 1, B[0]); }), b.cx, b.y0, FACE + 0.3, { w: b.w, h: b.h });
    return true;
  }
  return false;
}

const HALL = { x: 272, y: 48, w: 384, h: 224 }, WIN = { x: 1072, y: 48, w: 384, h: 224 };
function build(c: DressCtx) {
  const F = c.floorY, T = 320, k = c.kit;
  // ---------- 벽 ----------
  panelling(c, [[32, 272], [656, 704], [736, 868], [1056, 1072], [1456, 1476]], F, F + T);
  const over: [number, number][] = [HALL, WIN].map(w => [w.x, w.x + w.w]); panelling(c, over, F, F + HALL.y - 5); panelling(c, over, F + HALL.y + HALL.h + 3, F + T);
  const cu = curtain(dots(250));
  arts(c, cu, [HALL, WIN].flatMap(w => [0, 1].map((s): [number, number, number, object] => [s ? w.x + w.w - 10 : w.x + 10, F + 30, BACK_Z + 7, { flip: !!s }])));
  for (const w of [HALL, WIN]) {
    screenFrame(c, w, '#5a4a48', '#7f9cf0');
    k.rod([w.x - 14, F + 282, BACK_Z + 8], [w.x + w.w + 14, F + 282, BACK_Z + 8], 2.2, { c: '#8a6a3c', rough: 0.4, metal: 0.5 }, 6);
    // 새벽빛: 바닥을 가로지르는 창 그림자
    for (let i = 0; i < 4; i++) { const x = w.x + 48 + i * 96; shaft(c, x, F + w.y + w.h - 10, 78, F, 70, 1.15, -60 + i * 9, '#6f8cff', 0.12);
      pool(c, x + 30, F + 0.6, 74, -112, 30, 78, '#86a0ff', 0.3); }
    c.light({ x: w.x + w.w / 2, y: F + 150, z: -40, color: '#6f8cff', power: 0.8, radius: 420, group: 'on', dir: [0.4, -0.9, 0.5], cone: 0 });
  }
  // ---------- 응접실 ----------
  art(c, portrait(), 152, F + 118, WALL + 1.6);
  k.box(44, 4, 9, 152, F + 247, BACK_Z + 8, { c: '#b08d57', rough: 0.35, metal: 0.5 });
  art(c, paint(24, 2, p => p.r(0, 0, 24, 2, '#ffe2a8')), 152, F + 242.4, BACK_Z + 12.8, { glow: 2.4 });
  c.light({ x: 152, y: F + 246, z: BACK_Z + 24, color: '#ffc27a', power: 2.6, radius: 190, group: 'on', dir: [0, -1, -0.45], cone: 0.05 });
  halo(c.glow, 152, F + 200, BACK_Z + 14, 150, 140, '#ffb86b', 0.16);
  // 소파와 높은 스탠드
  art(c, paint(74, 32, p => {
    const L = ['#24121c', '#3d1f2a', '#5e3039', '#80464a']; p.o(6, 18, 6, 9, L[2]).o(68, 18, 6, 9, L[1]).r(4, 4, 66, 22, L[1]).r(4, 4, 66, 1, L[3]).r(5, 5, 64, 2, L[2]);
    for (let i = 0; i < 3; i++) { p.r(6 + i * 21, 7, 20, 11, L[2]).r(6 + i * 21, 7, 20, 1, L[3]).r(25 + i * 21, 7, 1, 11, L[0]);
      for (const x of [6, 13]) p.p(6 + i * 21 + x, 12, L[0]); }
    p.r(6, 18, 62, 6, L[2]).r(6, 18, 62, 1, L[3]).r(6, 24, 62, 3, L[0]).r(0, 13, 7, 14, L[2]).r(0, 13, 7, 1, L[3]).r(67, 13, 7, 14, L[1]).r(67, 13, 7, 1, L[2])
      .r(4, 27, 3, 5, B[1]).r(67, 27, 3, 5, B[1]);
  }), 142, F, -98);
  // 수조: 방에서 혼자 청록으로 빛난다
  k.box(130, 34, 30, 624, F + 17, -96, { c: '#4a2c2e', rough: 0.6 }).box(134, 3, 33, 624, F + 35, -96, { c: '#7a5442', rough: 0.5 });
  art(c, paint(82, 20, p => { p.r(0, 0, 82, 20, W[2]);
    for (let i = 0; i < 4; i++) p.r(2 + i * 20, 2, 18, 15, W[1]).r(3 + i * 20, 3, 17, 14, W[3]).r(4 + i * 20, 4, 15, 12, W[2])
    .r(i % 2 ? 4 + i * 20 : 18 + i * 20, 8, 1, 3, B[3]); }), 624, F + 1, -80.6);
  art(c, paint(76, 36, p => {
    p.g(0, 0, 76, 36, ['#9af0e2', '#55c8c4', '#2f98a6', '#1f6e88', '#174c68']); const r = seeded(4);
    for (let x = 0; x < 76; x++) { const h = 3 + Math.round(Math.sin(x * 0.21) * 1.2 + Math.sin(x * 0.07) * 1.2);
      p.r(x, 36 - h, 1, h, '#4a4a5c').p(x, 36 - h, '#7a7480'); }
    for (const [x, h, col] of [[9, 20, '#2c7a5c'], [13, 14, '#3f9a6c'], [50, 23, '#2c7a5c'], [54, 16, '#3f9a6c'], [67, 12, '#2c7a5c']] as const) for (let y = 0; y < h;
      y++) p.r(x + Math.round(Math.sin(y * 0.55) * 1.4), 33 - y, 2, 1, col);
    p.o(32, 32, 9, 5, '#33344a').o(30, 31, 6, 3.4, '#4c4e68').r(29, 30, 5, 4, '#141a30');
    const fish = (x: number, y: number, a: string, b: string, f: boolean) => p.m(x, y, ['..aa...b', '.aaaaabb', 'akaaaabb', '.aaaaabb', '..aa...b'], {
      a, b, k: '#10131f' }, f);
    fish(20, 9, '#ffb070', '#e07a4a', false); fish(40, 15, '#f6e2b8', '#c8a878', true); fish(56, 7, '#ffb070', '#e07a4a', true);
    fish(28, 20, '#d890b8', '#a85c90', false);
    for (let i = 0; i < 9; i++) p.p(16 + r() * 48, 3 + r() * 26, '#d8fff6'); p.r(0, 0, 76, 1, '#e8fffa').r(3, 3, 1, 22, '#c8fff4').r(5, 3, 1, 12, '#a8f0e4');
  }), 624, F + 37, -82, { glow: 0.85 });
  k.box(126, 4, 28, 624, F + 96, -96, { c: '#20222f', rough: 0.4 });
  c.light({ x: 624, y: F + 66, z: -66, color: '#5ee0d0', power: 1.7, radius: 200, group: 'on', size: 70, dir: [0, -0.2, 1], cone: 0 });
  halo(c.glow, 624, F + 66, -76, 220, 130, '#5ee0d0', 0.15);
  // ---------- 책벽 ----------
  art(c, bookcase(dots(192), dots(T), 11), 960, F, WALL + 0.8, { w: 192, h: T }); art(c, bookcase(dots(156), dots(T), 29), 1552, F, WALL + 0.8, { w: 160, h: T });
  // 사다리 (레일을 따라 구른다)
  for (const s of [-9, 9]) k.rod([896 + s, F, -88], [896 + s, F + 300, -108], 1.6, { c: '#7a5442', rough: 0.6 }, 5);
  for (let y = 14; y < 296; y += 17) k.rod([887, F + y, -88 - y / 15], [905, F + y, -88 - y / 15], 1.1, { c: '#8a6048', rough: 0.6 }, 5);
  for (const x of [960, 1552]) { c.light({ x, y: F + 92, z: -30, color: '#ffb86b', power: 1.7, radius: 170, group: 'on', size: 120, dir: [0, -0.8, -0.6], cone: 0 });
    c.light({ x, y: F + 300, z: -40, color: '#ffb86b', power: 1.4, radius: 230, group: 'on', size: 120, dir: [0, -0.9, -0.5], cone: 0 }); }
  // ---------- 집무실 ----------
  // 가죽 의자 (빈 자리)
  art(c, paint(34, 52, p => {
    const L = ['#150c14', '#2a1620', '#472531', '#6e3e44']; p.o(17, 17, 14, 17, L[1]).o(16, 16, 12, 15, L[2]).o(13, 11, 7, 7, L[3]).o(16, 17, 11, 13, L[2]);
    for (const [x, y] of [[11, 11], [17, 10], [22, 12], [10, 18], [16, 18], [22, 19], [13, 24], [20, 25]]) p.p(x, y, L[0]).p(x - 1, y - 1, L[3]);
    p.r(3, 32, 28, 7, L[2]).r(3, 32, 28, 1, L[3]).r(0, 24, 5, 12, L[1]).r(0, 24, 5, 1, L[3]).r(29, 24, 5, 12, L[1]).r(29, 24, 5, 1, L[2]).r(15, 39, 4, 7, B[1])
      .r(6, 46, 22, 2, B[1]).r(5, 48, 3, 3, L[1]).r(26, 48, 3, 3, L[1]);
  }), 1376, F, -84);
  // 책상 위: 스탠드 · 이름패 · 전화
  const D = F + 32;
  art(c, paint(18, 19, p => { p.r(1, 2, 16, 6, '#ffcf86').r(0, 6, 18, 2, '#ffe4b0').r(3, 1, 12, 1, '#e0a050').r(8, 8, 2, 8, B[2]).r(5, 16, 8, 3, B[2])
    .r(5, 16, 8, 1, B[4]); }), 1360, D, -30, { glow: 1.1 });
  art(c, paint(15, 6, p => p.r(0, 0, 15, 5, B[2]).r(0, 0, 15, 1, B[4]).r(3, 2, 9, 1, W[0]).r(0, 5, 15, 1, W[0])), 1388, D, -12);
  c.light({ x: 1360, y: D + 22, z: -22, color: '#ffb45e', power: 2.4, radius: 230, group: 'on', dir: [0, -0.7, 0.3], cone: 0 });
  halo(c.glow, 1360, D + 18, -24, 150, 110, '#ffb45e', 0.24);
  // 이야기 단서: 월요일 발표판. 오래된 서버는 지우고(가위표) 새 시스템의 그래프만 치솟는다
  art(c, paint(56, 78, p => {
    p.l(8, 46, 1, 77, W[3]).l(9, 46, 2, 77, W[4]).l(48, 46, 54, 77, W[3]).l(47, 46, 53, 77, W[2]).r(27, 50, 2, 24, W[1]).r(1, 52, 54, 3, W[3]).r(1, 52, 54, 1, W[5])
      .r(25, 0, 6, 4, W[3]);
    p.r(3, 3, 50, 50, '#a49c98').r(4, 3, 48, 49, '#d8cfc4').r(7, 6, 42, 9, '#2c3a5c').t(10, 8, 'MON', '#f0d8a0').t(26, 8, '09:00', '#f4ecdc');
    p.r(9, 22, 12, 24, '#4a4c64').r(9, 22, 12, 1, '#7c80a0'); for (let y = 25; y < 45; y += 5) p.r(11, y, 8, 3, '#2a2c40').r(12, y + 1, 2, 1, '#b08a5a');
    p.l(7, 21, 22, 46, '#a03c4a').l(8, 21, 23, 46, '#a03c4a').l(22, 21, 7, 46, '#a03c4a').l(23, 21, 8, 46, '#a03c4a');
    p.r(27, 21, 1, 26, '#6c7088').r(27, 46, 23, 1, '#6c7088');
    for (const [x, h] of [[30, 5], [35, 8], [40, 14], [45, 21]]) p.r(x, 46 - h, 4, h, '#5a78b8').r(x, 46 - h, 4, 1, '#8aa8e0');
    p.l(29, 38, 38, 30, '#c88848').l(38, 30, 47, 19, '#c88848').r(44, 18, 5, 1, '#c88848').r(48, 18, 1, 5, '#c88848');
  }), 1264, F, -92, { tint: '#c4bcb8' });
  c.light({ x: 1262, y: F + 190, z: -20, color: '#ffe2b8', power: 0.7, radius: 200, group: 'on', dir: [0, -0.8, -0.6], cone: 0.25 });
  // 유리 진열장 안의 트로피
  art(c, paint(28, 62, p => {
    p.r(2, 30, 24, 32, W[2]).r(2, 30, 24, 2, W[5]).r(4, 35, 20, 23, W[1]).r(5, 36, 19, 22, W[3]).r(8, 44, 12, 5, B[2]).t(9, 44, '1ST', W[0]).r(2, 59, 24, 3, W[1]);
    p.r(9, 26, 10, 4, W[0]).r(9, 26, 10, 1, W[3]).r(12, 20, 4, 6, B[2]).o(14, 11, 7, 9, B[2]).o(12, 9, 4, 6, B[3]).r(9, 4, 2, 6, B[4]).r(7, 2, 14, 2, B[3])
      .f(2, 4, 6, 9, B[2]).f(20, 4, 6, 9, B[1]).r(8, 3, 12, 8, B[2]).r(9, 4, 3, 7, B[4]);
  }), 1200, F, -58);
  c.light({ x: 1200, y: F + 104, z: -36, color: '#ffe0a0', power: 1.8, radius: 120, group: 'on', dir: [0, -1, -0.2], cone: 0.1 });
  halo(c.glow, 1200, F + 74, -50, 80, 80, '#ffd890', 0.2);
  // 바닥: 큰 융단
  for (const [x, w] of [[560, 300], [1340, 420]]) { k.slab(w, 0.8, 120, x, F + 0.5, -46, { c: '#6a2f3e', rough: 0.95 }, 20)
    .slab(w - 16, 0.9, 106, x, F + 0.6, -46, { c: '#8c5a44', rough: 0.95 }, 20).slab(w - 26, 1, 98, x, F + 0.7, -46, { c: '#4a2436', rough: 0.95 }, 20);
    for (let i = 0; i < Math.floor(w / 42);
    i++) k.box(12, 1.1, 34, x - w / 2 + 28 + i * 42, F + 0.8, -46, { c: '#7a4a44', rough: 0.95 }, { ry: Math.PI / 4, s: [1, 1, 1] }); }
  art(c, plantArt(8), 52, F, -96); art(c, plantArt(3), 1088, F, -96);
}
/** 고무나무 화분 */
export const plantArt = (seed: number, pot: readonly string[] = ['#3a3448', '#5a5470', '#8a86a0']) => paint(34, 56, p => {
  const r = seeded(seed * 13 + 3), G = ['#16302c', '#24483a', '#386848', '#5a8c5a'];
  p.r(16, 22, 2, 22, '#4a3a30');
  for (let i = 0; i < 15;
    i++) { const a = -Math.PI * (0.02 + 0.96 * r()), d = 6 + r() * 12, x = 17 + Math.cos(a) * d, y = 26 + Math.sin(a) * d * 1.35,
    c = Math.min(3, Math.floor(1 + r() * 2.2)); p.l(17, 34, x, y, G[0]).o(x, y, 4.4, 2.6, G[c - 1]).o(x - 0.6, y - 0.8, 3.2, 1.4, G[c]); }
  p.r(9, 42, 16, 13, pot[1]).r(9, 42, 3, 13, pot[2]).r(21, 42, 4, 13, pot[0]).r(8, 41, 18, 3, pot[2]).r(8, 43, 18, 1, pot[0]).r(11, 55, 12, 1, pot[0]);
});

export const ceo: Dress = {
  mood: { ...MOODS.office, fog: '#0c0a18', ambient: [0.055, 0.042, 0.075], key: '#ffe0c0', keyPower: 1.45, rim: '#7f9cff', rimPower: 0.8, exposure: 1.15, reflect: 0.18,
    dust: '#ffd9b0', sat: 1.12 },
  floor: { kind: 'carpet', color: '#4a3044', rough: 0.95 }, wall: { kind: 'plain', color: '#4a2c30', trim: '#7a5442' }, ceiling: { color: '#3a2630' },
  platform: 'shelf', column: 'cabinet', lamp: 'pendant', desk: 'exec', lampColor: '#ffbe78', lampPower: 1.7, windows: [HALL, WIN], sky: 'predawn', build, solid,
};
