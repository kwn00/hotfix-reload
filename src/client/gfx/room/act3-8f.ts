// 8F · 임원 회의실: 세로 살 벽과 놋쇠, 검은 돌바닥. 긴 전자 창문에 해 뜨기 직전의 하늘이 가득하고, 블라인드 사이로 살구색 줄무늬가 눕는다.
// 이야기 단서: 공중의 전광판에는 떨어지는 주가, 입구에는 '월 09:00' 발표 자료 상자, 긴 탁자 끝에는 아무도 앉지 않은 의자 하나.
import { MOODS } from './moods.ts';
import { halo } from './shell.ts';
import { dot, seeded } from './act3-px.ts';
import { FACE, WALL, art, arts, bevel, block, dots, face, paint, pool, screenFrame, shaft, stamp } from './act3-kit.ts';
import { BACK_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';

/** 흑연 · 놋쇠 (어두움 → 밝음) */
const S = ['#17171f', '#272632', '#3f3d4a', '#5b5865', '#7a7680', '#9c97a0'] as const, B = ['#40301f', '#765a34', '#b08d57', '#dcbf82', '#fff0c8'] as const;
const L = ['#17101a', '#2b1c28', '#452c38', '#66434a'] as const; // 가죽

/** 세로 살 흡음벽 한 폭: 살마다 세 단, 허리에 놋쇠 줄 */
const ribs = (h: number) => paint(40, h, p => {
  p.r(0, 0, 40, h, S[0]); for (let x = 0; x < 40; x += 5) p.r(x, 0, 4, h, S[2]).r(x, 0, 1, h, S[3]).r(x + 3, 0, 1, h, S[1]);
  if (h > 60) for (const y of [Math.round(h * 0.36), h - 34]) p.r(0, y - 1, 40, 4, S[0]).r(0, y, 40, 2, B[1]).r(0, y, 40, 1, B[2]);
  p.r(0, h - 7, 40, 7, S[1]).r(0, h - 7, 40, 1, S[3]);
});
function ribbed(c: DressCtx, spans: readonly [number, number][], y0: number, y1: number) {
  const p = ribs(dots(y1 - y0)), uv = c.atlas.draw(p.w, p.h, q => p.to(q)), u = 40 * dot(BACK_Z);
  for (const [a, b] of spans) { const n = Math.max(1, Math.round((b - a) / u)), w = (b - a) / n;
    for (let i = 0; i < n; i++) stamp(c, uv, w, y1 - y0, a + w * (i + 0.5), (y0 + y1) / 2, WALL); }
}
/** 블라인드 한 폭: 살 사이로 하늘이 보인다. down = 내려온 만큼 */
const blind = (w: number, h: number) => paint(w, h, p => {
  p.r(0, 0, w, 4, S[2]).r(0, 0, w, 1, S[4]).r(0, 3, w, 1, S[0]);
  for (let y = 6; y < h - 3; y += 5) p.r(0, y, w, 1, '#8a5a58').r(0, y + 1, w, 1, '#3a2a38');
  p.r(0, h - 3, w, 2, S[2]).r(0, h - 3, w, 1, '#a87068'); for (const x of [6, w - 7]) p.r(x, 4, 1, h - 6, '#2a2030');
});

function solid(c: DressCtx, b: SolidBox): boolean {
  const dark = { top: { c: '#a9a4ac', rough: 0.35 }, side: { c: '#2c2b38', rough: 0.5 } };
  if (b.kind === 'platform' && b.tx > 30) { // 천장에 매단 전광판
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, S[1]).r(0, 0, w, 1, '#e8dcc8').r(0, 1, w, 1, B[2]).r(0, 2, w, 2, S[3]).r(2, 5, w - 4, h - 9, '#0c0a12').r(0, h - 3, w, 1, B[2])
        .r(0, h - 2, w, 2, S[0]);
      p.r(0, 0, 1, h, S[4]).r(w - 1, 0, 1, h, S[0]);
    }), { ...dark, z0: BACK_Z + 6 });
    art(c, paint(114, 13, p => { p.t(1, 2, 'HTFX', '#e8b060', 2).t(37, 2, '-12.4%', '#d07a50', 2).l(88, 3, 94, 6, '#d07a50').l(94, 6, 99, 4, '#d07a50')
      .l(99, 4, 111, 11, '#d07a50').r(108, 11, 4, 1, '#d07a50').r(111, 8, 1, 4, '#d07a50'); }), b.cx, b.y0 + 7, FACE + 0.6, { glow: 0.85, w: 152, h: 17.4 });
    for (const x of [b.x0 + 14, b.x0 + b.w - 14]) c.kit.rod([x, b.y0 + b.h, -70], [x, c.ceilY, -70], 1.8, { c: '#5c5a66', rough: 0.4, metal: 0.5 }, 6);
    c.kit.box(b.w - 16, 2, 5, b.cx, b.y0 - 1, -20, { c: '#ffe0b8', glow: 1.6 });
    c.light({ x: b.cx, y: b.y0 - 5, z: -20, color: '#ffd8a8', power: 1.7, radius: 210, group: 'on', size: b.w - 20, dir: [0, -1, 0], cone: 0.05 });
    return true;
  }
  if (b.kind === 'platform') { // 뒤쪽 좌석으로 이어지는 단: 흑연 상판 + 놋쇠 줄 + 밑의 간접등
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, S[2]).r(0, 0, w, 1, '#ece2d4').r(0, 1, w, 1, S[5]).r(0, 2, w, 2, S[3]).r(0, 4, w, 1, S[0]).r(0, 7, w, 1, B[2]).r(0, 8, w, 1, B[0]);
      for (let x = 0; x < w; x += 6) p.r(x, 10, 5, h - 14, S[1]).r(x, 10, 1, h - 14, S[3]); p.r(0, h - 4, w, 4, S[0]).r(0, h - 4, w, 1, B[1]);
    }), { ...dark, z0: BACK_Z });
    c.kit.box(b.w - 24, 2, 5, b.cx, b.y0 - 1, -40, { c: '#ffd9a8', glow: 1.5 });
    c.light({ x: b.cx, y: b.y0 - 6, z: -40, color: '#ffcf98', power: 2.2, radius: 220, group: 'on', size: b.w - 40, dir: [0, -1, -0.15], cone: 0.05 });
    for (const x of [b.x0 + 20, b.x0 + b.w - 20]) c.kit.box(7, b.y0 - c.floorY, 7, x, (b.y0 + c.floorY) / 2, -92, { c: '#3a3846', rough: 0.5 });
    return true;
  }
  if (b.kind === 'desk' && b.tall) { // 네모나게 깎은 울타리 화분
    block(c, b, face(b, (p, w, h) => {
      const r = seeded(17), G = ['#14261f', '#21392c', '#31523a', '#4c7348']; p.r(0, 0, w, 31, G[1]);
      for (let i = 0; i < 46; i++) { const x = r() * w, y = 2 + r() * 27, g = Math.floor(r() * 3); p.o(x, y, 2.4, 1.7, G[g]).o(x - 0.5, y - 0.6, 1.4, 0.8, G[g + 1]); }
      p.r(0, 0, w, 1, '#a8c08a').r(0, 1, w, 1, '#6f945c').r(0, 0, 1, 31, G[3]).r(w - 1, 0, 1, 31, G[0]);
      p.r(0, 30, w, h - 30, S[2]).r(0, 30, w, 1, S[5]).r(0, 31, w, 1, S[3]).r(0, 34, w, 1, B[2]).r(0, h - 3, w, 3, S[0]).r(0, h - 4, w, 1, B[1]).r(0, 30, 1, h - 30, S[4])
        .r(w - 1, 30, 1, h - 30, S[0]);
    }), { top: { c: '#7f9c68', rough: 0.9 }, side: { c: '#22332c', rough: 0.9 }, z0: -48 }); return true;
  }
  if (b.kind === 'desk' && b.w > 32) { // 긴 회의 탁자
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, S[1]).r(0, 0, w, 1, '#f2e4d0').r(0, 1, w, 2, '#8a5f50').r(0, 3, w, 1, '#4a3034').r(0, 4, w, 1, B[2]).r(0, 5, w, 1, S[0]);
      for (let x = 2; x < w - 4; x += 23) p.r(x, 7, 21, h - 10, '#2a1e28').r(x + 1, 8, 20, h - 11, '#4a3238').r(x + 2, 9, 18, h - 13, '#38262e')
        .r(x + 2, 9, 18, 1, '#5e4040'); p.r(0, h - 2, w, 2, B[0]).r(0, h - 2, w, 1, B[1]);
    }), { top: { c: '#a87660', rough: 0.28 }, side: { c: '#34242c', rough: 0.5 }, z0: -70 }); return true;
  }
  if (b.kind === 'desk' && b.tx === 6) { // 발표 자료 상자
    block(c, b, face(b, (p, w, h) => {
      for (const y of [0, 12]) { p.r(0, y, w, 12, '#8d8a96').r(0, y, w, 4, '#a5a2ae').r(0, y + 4, w, 1, '#4c4a5a').r(0, y + 11, w, 1, '#4c4a5a')
        .r(9, y + 6, 6, 2, '#33313f'); }
      p.r(2, 13, 20, 9, '#d8d0c0').t(3, 14, 'MON', '#8a4a50').r(16, 15, 5, 1, '#6c6878').r(16, 17, 4, 1, '#6c6878').r(3, 20, 17, 1, '#8a8690');
      bevel(p, '#b8b4c0', '#4a4858', '#f4ecdf');
    }), { top: { c: '#cbc6d0', rough: 0.9 }, side: { c: '#565464', rough: 0.9 }, z0: -44 }); return true;
  }
  if (b.kind === 'desk') { // 가죽 스툴
    block(c, b, face(b, (p, w, h) => {
      p.r(0, 0, w, h, L[2]); for (const [x, y] of [[4, 6], [12, 6], [20, 6], [8, 12], [16, 12], [4, 18], [12, 18], [20, 18]]) p.r(x - 1, y - 1, 2, 2, L[0])
        .r(x + 1, y - 2, 3, 1, L[3]).r(x - 3, y + 1, 2, 1, L[1]); p.r(0, h - 3, w, 3, B[1]).r(0, h - 3, w, 1, B[2]); bevel(p, '#83585a', L[0], '#eccfc0');
    }), { top: { c: '#a87a78', rough: 0.6 }, side: { c: '#3a2630', rough: 0.7 }, z0: -44 }); return true;
  }
  if (b.kind === 'hang') { // 방음벽
    const d = FACE - BACK_Z, mz = (FACE + BACK_Z) / 2;
    c.kit.slab(b.w - 0.4, b.h, d - 1, b.cx, b.cy, mz - 0.5, { c: '#34323f', rough: 0.8 }, 20)
      .box(b.w + 3, 5, d, b.cx, b.y0 + 2.5, mz, { c: '#9a7a48', rough: 0.4, metal: 0.4 });
    art(c, face(b, (p, w, h) => { p.r(0, 0, w, h, '#0f0f17').r(0, 0, 1, h, S[3]).r(w - 1, 0, 1, h, S[2]).r(0, h - 5, w, 5, B[1]).r(0, h - 5, w, 1, B[4])
      .r(0, h - 1, w, 1, B[0]); }), b.cx, b.y0, FACE + 0.3, { w: b.w, h: b.h }); return true;
  }
  return false;
}

const WINS = [{ x: 208, y: 64, w: 384, h: 224 }, { x: 992, y: 64, w: 384, h: 224 }, { x: 1472, y: 64, w: 192, h: 224 }];
function build(c: DressCtx) {
  const F = c.floorY, T = 320, k = c.kit;
  ribbed(c, [[32, 208], [592, 928], [960, 992], [1376, 1408], [1440, 1472], [1664, 1696]], F, F + T);
  const over: [number, number][] = WINS.map(w => [w.x, w.x + w.w]); ribbed(c, over, F, F + 58); ribbed(c, over, F + 293, F + T);
  const cap = blind(dots(96), dots(22)), full = blind(dots(96), dots(150)), a = c.atlas.draw(cap.w, cap.h, q => cap.to(q)),
    f = c.atlas.draw(full.w, full.h, q => full.to(q));
  for (const w of WINS) {
    screenFrame(c, w, '#6a5a50', '#ffb98a');
    for (let i = 0; i < w.w / 96; i++) { const long = w.x === 992 ? i === 3 : i === 0 && w.w > 200, h = long ? 150 : 22;
      stamp(c, long ? f : a, 95, h, w.x + 48 + i * 96, F + w.y + w.h - h / 2, BACK_Z + 5); }
    // 블라인드가 자른 아침빛: 바닥에 눕는 가로 줄무늬
    for (let i = 0; i < 7; i++) pool(c, w.x + w.w / 2 + 14 + i * 13, F + 0.6, w.w * 0.92, -108 + i * 21, -98 + i * 21, 6, '#ff9e6a', 0.5 - i * 0.035);
    for (let i = 0; i < w.w / 96; i++) shaft(c, w.x + 48 + i * 96, F + w.y + w.h - 20, 60, F, 84, 1.3, -64 + i * 8, '#ffa070', 0.13);
    c.light({ x: w.x + w.w / 2, y: F + 150, z: -50, color: '#ff9a6c', power: 2.6, radius: 460, group: 'on', size: w.w * 0.6, dir: [0.35, -0.8, 0.6], cone: 0 });
  }
  // ---------- 단 위: 회사 문장 (위로 쏘아 올린 배포 화살) ----------
  art(c, paint(46, 46, p => {
    p.o(23, 23, 22, 22, B[1]).o(23, 23, 21, 21, B[3]).o(23, 23, 19, 19, S[1]).o(23, 23, 18, 18, S[2]);
    for (let j = 0; j < 9; j++) p.r(22 - j, 9 + j, j * 2 + 2, 1, j ? B[2] : B[4]);
    p.r(20, 18, 6, 11, B[2]).r(20, 18, 1, 11, B[4]).r(12, 31, 22, 3, B[2]).r(12, 31, 22, 1, B[4]).r(16, 36, 14, 2, B[1]);
  }), 752, F + 196, WALL + 2);
  art(c, paint(60, 7, p => { p.t(3, 1, 'SINCE', B[2]).t(27, 1, '1998', B[3]).r(46, 3, 12, 1, B[1]).r(0, 3, 2, 1, B[1]); }), 752, F + 176, WALL + 2);
  c.light({ x: 752, y: F + 292, z: BACK_Z + 40, color: '#ffe2b8', power: 2.2, radius: 180, group: 'on', dir: [0, -1, -0.5], cone: 0.15 });
  halo(c.glow, 752, F + 232, WALL + 6, 150, 130, '#ffd8a0', 0.14);
  // ---------- 단 아래: 다과 탁자 ----------
  k.box(118, 40, 26, 800, F + 20, -98, { c: '#3a3846', rough: 0.5 }).box(122, 3, 30, 800, F + 41, -97, { c: '#7c6a5c', rough: 0.4 });
  art(c, paint(76, 25, p => { p.r(0, 0, 76, 25, S[2]);
    for (let i = 0; i < 4; i++) p.r(1 + i * 19, 2, 17, 20, S[1]).r(2 + i * 19, 3, 16, 19, S[3]).r(3 + i * 19, 4, 14, 17, S[2])
    .r(i % 2 ? 4 + i * 19 : 16 + i * 19, 9, 1, 5, B[3]); }), 800, F + 1, -84.6, { w: 118 });
  art(c, paint(64, 22, p => {
    p.r(2, 4, 18, 18, S[3]).r(2, 4, 18, 1, S[5]).r(4, 7, 14, 4, S[0]).r(5, 8, 2, 1, '#8ad0ff').r(9, 11, 4, 3, S[1]).r(8, 17, 6, 5, '#c8c0b8').r(3, 14, 16, 1, S[1])
      .r(2, 21, 18, 1, S[4]); // 커피 기계
    for (const x of [26, 33, 40]) p.r(x, 16, 5, 6, '#8fb0b8').r(x, 16, 1, 6, '#d0e8ec').r(x, 15, 5, 1, '#d0e8ec');
    p.r(48, 8, 7, 14, '#7f9aa4').r(48, 8, 2, 14, '#c0dce0').r(49, 5, 5, 3, B[2]).r(58, 18, 6, 4, '#b8a890').r(57, 17, 8, 1, '#e0d4bc');
  }), 800, F + 42.6, -90);
  // ---------- 긴 탁자: 의자들 · 이름패 · 마이크 · 물잔 ----------
  const chair = (lit: boolean) => paint(26, 50, p => {
    p.r(4, 1, 18, 28, L[1]).r(3, 3, 20, 24, L[1]).r(5, 2, 16, 25, L[2]).r(6, 3, 6, 23, L[3]).r(5, 1, 16, 1, L[3]);
    for (const y of [8, 14, 20]) p.r(5, y, 16, 1, L[0]).r(5, y + 1, 16, 1, L[3]);
    p.r(1, 22, 4, 11, L[1]).r(1, 22, 4, 1, L[3]).r(21, 22, 4, 11, L[1]).r(21, 22, 4, 1, L[2]).r(3, 30, 20, 5, L[2]).r(3, 30, 20, 1, L[3]).r(11, 35, 4, 8, B[1])
      .r(12, 35, 1, 8, B[2]).r(4, 43, 18, 2, B[1]).r(4, 43, 18, 1, B[2]).r(3, 45, 3, 3, S[1]).r(20, 45, 3, 3, S[1]); if (lit) p.r(5, 1, 16, 1, B[3]);
  });
  arts(c, chair(false), [1040, 1086, 1284, 1328, 1372].map((x): [number, number, number] => [x, F, -88]));
  const D = F + 32;
  const plate = paint(13, 6, p => p.r(0, 0, 13, 5, '#d8ccb4').r(0, 0, 13, 1, '#fff6e0').r(2, 2, 8, 1, '#5a4a48').r(0, 5, 13, 1, S[0])),
    mic = paint(9, 14, p => p.l(8, 13, 7, 5, S[4]).l(7, 5, 3, 2, S[4]).r(0, 0, 4, 3, S[1]).r(0, 0, 4, 1, S[5]).r(5, 12, 4, 2, S[2]));
  arts(c, plate, [[1296, D, -14], [1330, D, -14], [1362, D, -14]]); arts(c, mic, [[1306, D, -26], [1342, D, -26]]);
  art(c, paint(20, 9, p => { for (const x of [0, 14]) p.r(x, 2, 5, 7, '#7f98a4').r(x, 2, 1, 7, '#d0e8ec').r(x, 1, 5, 1, '#d0e8ec'); }), 1318, D, -44);
  // 탁자 위의 긴 등
  k.box(150, 5, 8, 1330, F + 212, -62, { c: '#2c2b38', rough: 0.4, metal: 0.4 }).box(146, 1.6, 6, 1330, F + 209, -62, { c: '#ffe6c0', glow: 2 });
  for (const x of [1268, 1392]) k.rod([x, F + 214, -62], [x, F + T, -62], 0.9, { c: '#5c5a66', rough: 0.5 }, 4);
  c.light({ x: 1330, y: F + 206, z: -50, color: '#ffe0b4', power: 1.8, radius: 230, group: 'on', size: 120, dir: [0, -1, 0.1], cone: 0.2 });
  halo(c.glow, 1330, F + 206, -56, 220, 60, '#ffd8a0', 0.2);
  // ---------- 나가는 쪽: 깃발 두 개 ----------
  const flag = (a0: string, a1: string, a2: string) => paint(24, 98, p => {
    p.r(11, 0, 2, 92, B[2]).r(11, 0, 1, 92, B[3]).o(12, 2, 2.4, 2.4, B[4]).r(4, 92, 16, 3, B[1]).r(4, 92, 16, 1, B[3]).r(2, 95, 20, 3, B[0]);
    for (let y = 6; y < 62; y++) { const w = Math.round(6 + (y - 6) * 0.11 + Math.sin(y * 0.2) * 1.2);
      for (let x = 0; x < w; x++) p.ramp(13 + x - (x > 7 ? 1 : 0), y, [a0, a1, a2], 1 + Math.sin(x * 1.5 + y * 0.05) * 1.1); }
  });
  art(c, flag('#2a2244', '#443a6a', '#6a5c92'), 1488, F, -96); art(c, flag('#4a2430', '#74404a', '#a0625e'), 1668, F, -96, { flip: true });
  for (const x of [40, 912]) art(c,
    paint(14, 40, p => { p.r(0, 0, 14, 40, S[1]).r(1, 1, 12, 38, S[3]).r(2, 2, 10, 36, '#ffcf96').r(4, 2, 3, 36, '#fff0d4').r(1, 1, 12, 1, B[2]).r(1, 38, 12, 1, B[2]);
    }), x + 12, F + 176, WALL + 3, { glow: 1.1 });
  for (const x of [52, 924]) { c.light({ x, y: F + 206, z: BACK_Z + 22, color: '#ffc890', power: 1.3, radius: 170, group: 'on' });
    halo(c.glow, x, F + 208, WALL + 8, 110, 130, '#ffc890', 0.18); }
}

export const boardroom: Dress = {
  mood: { ...MOODS.office, fog: '#1c1420', ambient: [0.115, 0.08, 0.105], key: '#ffdcc4', keyPower: 1.5, rim: '#ff9e74', rimPower: 0.95, exposure: 1.15, reflect: 0.55,
    dust: '#ffd0a8', sat: 1.12 },
  floor: { kind: 'marble', color: '#4c4450', rough: 0.3 }, wall: { kind: 'plain', color: '#34323f', trim: '#8a6e44' }, ceiling: { color: '#2a2834' },
  platform: 'mezz', column: 'cabinet', lamp: 'spot', desk: 'meeting', lampColor: '#fff0dc', lampPower: 1.5, windows: WINS, sky: 'dawn', build, solid,
};
