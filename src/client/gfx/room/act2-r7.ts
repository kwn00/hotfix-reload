// 4F · 관제실: 벽 하나가 통째로 화면이다. 그 빛을 등지고 빈 관제석이 계단처럼 늘어서 있다. 오른쪽은 밤 도시가 보이는 대책 회의 자리.
// 이야기 단서: 큰 화면 한가운데 "원인: 신입". 파란 후드티를 입은 내 얼굴이다. 벽의 봇 대기함에는 다음 봇이 서 있다.
import { halo } from './shell.ts';
import { MOODS } from './moods.ts';
import { SOLID_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';
import { catwalk, floorNo } from './act2-parts.ts';
import { body, dot, eWindow, face, flank, Ink, lip, lite, nightCity, paint, put, shade, shaft, stick } from './act2-pix.ts';

const SKY = '#7fb4f4', AMB = '#ffb066';
/** 비디오월: 왼쪽 끝 x · 폭 · 바닥에서의 높이 (px) */
const VX = 356, VW = 640, VY = 116, VH = 176;

export const r7: Dress = {
  mood: { ...MOODS.office, fog: '#060b16', ambient: [0.028, 0.036, 0.062], key: '#cfe0ff', rim: '#8fbcff', rimPower: 0.8, exposure: 1.18, reflect: 0.5,
    gain: [0.97, 1.01, 1.03] },
  floor: { kind: 'carpet', color: '#475874', rough: 0.55 }, wall: { kind: 'panel', color: '#37475f', trim: '#4b5f7c' }, ceiling: { color: '#18202e' },
  platform: 'mezz', column: 'wall', lamp: 'spot', desk: 'console', lampColor: '#dfe8ff', lampPower: 1.05,
  windows: [{ x: 1120, y: 96, w: 144, h: 160 }],
  solid(c, b) {
    if (b.kind === 'platform') { catwalk(c, b, { tone: '#6a7f9c', wires: ['#2f4f7c', '#38589a', '#2f6f94', '#2f4f7c'], led: SKY, rods: false }); return true; }
    if (b.kind === 'hang') { soundWall(c, b); return true; }
    if (b.kind === 'desk') { if (b.tall) lampTower(c, b); else seat(c, b); return true; }
    return false;
  },
  build(c) { wallOfScreens(c); tiers(c); warRoom(c); },
};

/** 주인공의 얼굴 사진 (화면 속 "담당자"): 갈색 머리 · 헤드폰 · 파란 후드 */
const FACE = [
  '......hhhhhhh.......', '....hhhhhhhhhhh.....', '...hhhhHHHhhhhhh....', '..khhhHHHHHhhhhhk...', '..khhHHHHHHHhhhhk...', '.kkhHssssssHHhhhkk..', '.kahssssssssShhhak..',
    '.kahsssssssssShhak..',
  '.kaskkssskksSShhak..', '.kaswkssswksSShhak..', '.kksssssssssSSShkk..', '..kssssSSsssSSSh....', '...sssssssssSSS.....', '...ssskkkksSSS......', '....sssssssSS.......',
    '.....sssssSS........',
  '...bBBsssSSBBbb.....', '..bbbBBSSSBBBbbb....', '.bbbbbBBBBBBbbbbb...', 'bbbbbbbwBBwbbbbbbb..', 'bbbbbbbwBBwbbbbbbbB.', 'bbbbbbbwBBbbbbbbbbB.', 'bbbbbbbbBBbbbbbbbbBB',
];
const FPAL = { h: '#7a5644', H: '#5a3d32', k: '#1a1c2c', a: '#8fe6f8', s: '#f2c6a2', S: '#cf9676', w: '#e8f0ff', b: '#6f9fee', B: '#4a70c0' };

/** 비디오월. 왼쪽 = 솟구치는 오류 그래프, 가운데 = "원인: 신입", 오른쪽 = 멈춘 서비스 지도 */
function wallOfScreens(c: DressCtx) {
  const z = -108, k = dot(z), W = Math.round(VW / k), H = Math.round(VH / k), y = c.floorY + VY, cx = VX + VW / 2, a = 110, b = W - 110, bg = '#0c1b36',
    grid = '#14294f', s = new Ink(W, H);
  s.r(0, 0, W, H, bg);
  // 왼쪽: 오류 그래프와 막대
  s.r(6, 6, 44, 3, '#5a86c4').r(6, 12, 26, 2, '#33558c'); for (let j = 24; j < 62; j += 9) s.r(6, j, a - 14, 1, grid); s.r(6, 62, a - 14, 1, '#33558c');
  for (let x = 6; x < a - 8; x++) { const u = (x - 6) / (a - 14), hot = u > 0.6, t = Math.round(hot ? 7 + (u - 0.6) * 95 + ((x >> 2) % 2) * 2 : 6 + ((x >> 2) * 5 % 6));
    s.r(x, 62 - t, 1, t, hot ? '#6e3428' : '#173a68').r(x, 62 - t, 1, 2, hot ? '#ff9e64' : '#5fa4ea'); }
  [9, 14, 11, 20, 27, 32].forEach((h, i) => { const x = 8 + i * 16; s.r(x, H - 6 - h, 11, h, i > 2 ? '#b85e36' : '#2b63a0')
    .r(x, H - 6 - h, 11, 2, i > 2 ? '#ffc08a' : '#7fc0f4'); }); s.r(6, H - 6, a - 14, 1, '#33558c');
  // 오른쪽: 서비스 지도. 줄기가 모두 가운데로 이어진다
  for (let x = b + 8; x < W; x += 12) s.r(x, 4, 1, H - 8, grid); for (let j = 8; j < H; j += 12) s.r(b + 4, j, W - b - 8, 1, grid);
  const nodes = [[24, 20], [52, 14], [84, 26], [34, 48], [66, 44], [92, 58], [28, 82], [60, 74], [88, 90]] as const, hot = [0, 3, 4, 7];
  ([[0, 1], [1, 2], [0, 3], [3, 4], [4, 2], [4, 5], [3, 6], [4, 7], [7, 8], [6, 7]] as const)
    .forEach(([p, q]) => { const w = hot.includes(p) && hot.includes(q);
    s.line(b + nodes[p][0], nodes[p][1], b + nodes[q][0], nodes[q][1], w ? '#c9683a' : '#33669e', w ? 2 : 1); });
  s.r(b, 47, nodes[3][0], 2, '#c9683a');
  nodes.forEach(([x, yy], i) => { const h = hot.includes(i); s.r(b + x - 5, yy - 4, 11, 9, h ? '#ff9e64' : '#5fa4ea')
    .r(b + x - 4, yy - 3, 9, 7, h ? '#7a3a28' : '#1a3f70').r(b + x - 2, yy - 1, 5, 1, h ? '#ffd9a0' : '#a8d4ff').r(b + x - 2, yy + 1, 3, 1, h ? '#ffd9a0' : '#a8d4ff');
  });
  // 가운데: 원인: 신입
  const mw = b - a; s.r(a, 0, mw, H, '#171a34').r(a, 0, mw, 18, '#d9783f').r(a, 17, mw, 1, '#8a4527'); const T = '원인을 찾았습니다';
  s.text(T, a + Math.round((mw - Ink.width(T, 'B')) / 2), 1, '#1c1020', 'B');
  const fx = a + 14, fy = 25, fw = 56, fh = 62; s.r(fx, fy, fw, fh, '#34589a').r(fx, fy, fw, 20, '#3f68ae').r(fx, fy + fh - 12, fw, 12, '#28467e');
  for (let j = 8; j < fh; j += 14) s.r(fx, fy + j, fw, 1, '#2f5090');
  const f2 = new Ink(20, 23).art(FACE, 0, 0, FPAL), v = s.d;
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const q = f2.d[Math.floor((j - 5) / 2.5) * 20 + Math.floor((i - 3) / 2.5)];
    if (j >= 5 && i >= 3 && i < 53 && q) v[(fy + j) * W + fx + i] = q; }
  for (const [x, yy, dx, dy] of [[fx - 3, fy - 3, 0, 0], [fx + fw - 8, fy - 3, 9, 0], [fx - 3, fy + fh + 1, 0, -9], [fx + fw - 8, fy + fh + 1, 9, -9]]) s.r(x, yy, 11, 2,
    '#ffb066').r(x + dx, yy + dy, 2, 11, '#ffb066');
  s.text('원인', fx + fw + 14, 26, '#8fb0e0', 'M').text('신입', fx + fw + 13, 40, '#ffe0b8', 'B', 2);
  for (const [q, w, col] of [[74, 60, '#5a7ab0'], [79, 44, '#3f5684'], [84, 52, '#3f5684']] as const) s.r(fx + fw + 14, q, w, 2, col);
  s.r(a + 4, H - 16, mw - 8, 12, '#0f1228'); for (let i = 0; i < 20; i++) s.r(a + 7 + i * 9, H - 13, 6, 6, i < 13 ? '#c9683a' : '#2a2c4a');
  for (const x of [a, b]) s.r(x - 2, 0, 3, H, '#060b16'); for (const x of [Math.round(a / 2), b + 55]) s.r(x, 0, 1, H, '#081020');
  s.r(0, Math.round(H / 2), a, 1, '#081020').r(b, Math.round(H / 2), W - b, 1, '#081020');
  c.kit.box(VW + 22, VH + 20, 9, cx, y + VH / 2, z - 6, { c: '#1c2536', rough: 0.6, metal: 0.4 })
    .box(VW + 22, 3, 14, cx, y - 9, z - 3, { c: '#40536e', rough: 0.5, glow: 0.05 });
  put(c, stick(c, s), cx, y, z, { w: VW, h: VH, glow: 0.92, cell: 80 });
  halo(c.glow, cx, y + VH / 2, z + 12, VW * 1.5, VH * 2.2, SKY, 0.11); halo(c.glow, cx, c.floorY + 52, -104, VW * 1.7, 210, SKY, 0.2);
  shaft(c.glow, [[VX, y + VH, z + 4], [VX + VW, y + VH, z + 4], [VX + VW + 150, c.floorY, 50], [VX - 150, c.floorY, 50]], SKY, 0.06);
  for (const [x, w, col, p] of [[VX + 80, 150, '#86aef0', 1.9], [cx, 280, '#ffb890', 1.5], [cx, 280, '#78b0f6', 1.7],
    [VX + VW - 80, 150, '#86aef0', 1.9]] as const) c.light({ x, y: y + VH * 0.45, z: -96, color: col, power: p, radius: 640, group: 'on', size: w, dir: [0, -0.3, 1],
    cone: 0 });
}

/** 빈 관제석 두 줄: 큰 화면을 등진 그림자. 의자는 급히 나간 듯 제각각 돌아가 있다 */
function tiers(c: DressCtx) {
  const f = c.floorY, desk = paint(c, 78, 38, i => {
    // 화면의 뒷모습: 윗모서리만 큰 화면의 빛을 받는다
    const m = '#5a7090'; for (const x of [4, 29, 54]) i.slab(x, 0, 20, 14, shade(m, 0.5), 0.1).r(x, 0, 20, 1, '#7fa8dc').r(x + 6, 4, 8, 6, shade(m, 0.62))
      .r(x + 8, 14, 4, 4, shade(m, 0.6));
    i.r(0, 18, 78, 4, shade(m, 0.2)).r(0, 18, 78, 1, '#6f98cc').r(2, 22, 74, 16, shade(m, 0.5)).r(2, 22, 74, 1, shade(m, 0.75));
    for (const x of [26, 51]) i.r(x, 23, 1, 15, shade(m, 0.72)); for (const x of [5, 30, 55]) i.r(x, 26, 18, 8, shade(m, 0.6)).r(x, 26, 18, 1, shade(m, 0.72));
  }), chair = [0, 1].map(k => paint(c, 28, 36, i => {
    const m = '#4a5f80', e = '#6f98cc'; if (k) i.slab(6, 0, 16, 18, shade(m, 0.3), 0.1).r(6, 0, 16, 1, e).r(8, 3, 12, 12, shade(m, 0.45));
    else i.r(4, 1, 5, 18, shade(m, 0.4)).r(4, 0, 5, 1, e).r(9, 3, 2, 14, shade(m, 0.55));
    i.r(4, 19, 20, 4, shade(m, 0.35)).r(4, 19, 20, 1, e).r(k ? 3 : 14, 13, 2, 7, shade(m, 0.5)).r(23, 13, 2, 7, shade(m, 0.5)).r(13, 23, 2, 7, shade(m, 0.6))
      .r(6, 30, 16, 2, shade(m, 0.55)).r(5, 32, 3, 3, shade(m, 0.7)).r(20, 32, 3, 3, shade(m, 0.7)).r(13, 32, 2, 3, shade(m, 0.7));
  }));
  // 뒷줄은 한 단 높다
  c.kit.box(700, 18, 26, 676, f + 9, -98, { c: '#2a374c', rough: 0.8 }).box(700, 1.8, 2, 676, f + 17.4, -84.6, { c: '#5f86bc', glow: 0.35 });
  for (let i = 0; i < 6; i++) put(c, desk, 386 + i * 116, f + 18, -92, { w: 114, glow: 0.1 });
  for (const x of [118, 330, 470, 700, 812, 924]) put(c, desk, x, f, -68, { glow: 0.08 });
  for (const [x, k, fl] of [[164, 1, 0], [398, 0, 0], [534, 1, 0], [752, 0, 1], [872, 1, 1], [990, 0, 1]] as const) put(c, chair[k], x, f, -56,
    { glow: 0.08, flip: !!fl });
  floorNo(c, '4F', 132, f + 150, '#5c7391');
  const st = paint(c, 74, 16, i => i.text('관제실', 0, 0, '#8fa8c8', 'B').r(38, 7, 34, 2, '#5c7391')); put(c, st, 132, f + 126, -117, {});
}

/** 매달린 방음벽: 옆면은 흡음판, 앞은 잘린 면 */
function soundWall(c: DressCtx, b: SolidBox) {
  const W = Math.round(b.w / dot(SOLID_Z)), H = Math.round(b.h / dot(SOLID_Z)),
    s = paint(c, W, H, i => { i.r(0, 0, W, H, '#141b28').r(0, 0, 2, H, '#5f7694').r(W - 2, 0, 2, H, '#5f7694').r(4, 0, W - 8, H, '#1b2434');
    for (let y = 4; y < H - 8; y += 8) i.line(4, y + 7, W - 5, y, '#26334a'); i.slab(0, H - 5, W, 5, '#7f96b4', 0.25); });
  face(c, b, s, { glow: 0.06, cell: 24 });
  const p = paint(c, 40, 80, i => { const m = '#3f5270'; i.r(0, 0, 40, 80, shade(m, 0.45));
    for (let y = 0; y < 80; y += 16) for (let x = 0; x < 40; x += 20) { const o = ((x / 20 + y / 16) & 1) ? 0.08 : 0; i.slab(x + 1, y + 1, 18, 14, shade(m, o), 0.14)
    .r(x + 4, y + 5, 12, 1, shade(m, 0.35)).r(x + 4, y + 9, 12, 1, shade(m, 0.35)); } });
  for (const d of [-1, 1] as const) flank(c, p, b.cx + d * (b.w / 2 - 0.1), b.y0 + 3, -118, SOLID_Z - 0.2, b.h - 3, d, { glow: 0.05 });
  c.kit.slab(b.w - 0.4, b.h - 1, 130, b.cx, b.cy + 0.5, -52, { c: '#1b2434', rough: 0.9 }, 24).box(b.w, 3, 131, b.cx, b.y0 + 1.5, -52, { c: '#6f86a4', rough: 0.5 });
  lip(c, { ...b, h: 2.6 }, 0.2);
}

/** 관제석 (막힌 책상): 기울어진 조작판과 화면 둘 */
function seat(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => {
    const m = '#7489a6'; i.slab(0, 0, 24, 4, lite(m, 0.12), 0.25).slab(1, 4, 22, 20, shade(m, 0.25), 0.16).r(3, 7, 18, 7, '#101a2a').r(3, 16, 18, 1, shade(m, 0.6))
      .r(3, 19, 18, 1, shade(m, 0.6)).r(0, 22, 24, 2, shade(m, 0.6)); for (let x = 4; x < 20; x += 4) i.r(x, 9, 2, 2, '#33506e');
  }), g = paint(c, 24, 24, i => i.r(4, 9, 2, 2, SKY).r(12, 9, 2, 2, SKY).r(16, 9, 2, 2, AMB).r(4, 12, 14, 1, '#2f5f94'));
  body(c, b, { c: '#3a4a62', rough: 0.6 }, -58); face(c, b, s, { glow: 0.12 }); face(c, b, g, { glow: 1.6, blink: 2.4 }, SOLID_Z + 0.4);
  const top = b.y0 + b.h, scr = paint(c, 22, 15, i => { i.slab(0, 0, 22, 15, '#1c2638', 0.2); }), v = b.tx % 3,
    art = paint(c, 22, 15,
    i => { i.r(2, 2, 18, 11, '#0e2244');
    if (v === 0) { for (const [y, w, q] of [[4, 9, SKY], [6, 14, '#5a86c4'], [8, 6, AMB], [10, 11, '#5a86c4']] as const) i.r(4, y, w, 1, q);
    } else if (v === 1) { for (let x = 3; x < 19; x++) { const h = x < 12 ? 2 + x % 3 : 3 + (x - 12); i.r(x, 12 - h, 1, h, x < 12 ? '#3f7fc4' : '#e8874a'); } } else {
    i.disc(11, 7.5, 4.6, SKY, 3.2).r(10, 5, 2, 3, AMB); } });
  for (const [dx, z] of [[-9, -36], [10, -42]] as const) { put(c, scr, b.cx + dx, top + 3, z, { glow: 0.08 }); put(c, art, b.cx + dx, top + 3, z + 0.4, { glow: 1.25 });
    c.kit.box(3, 4, 2, b.cx + dx, top + 1.5, z - 1, { c: '#1c2638', rough: 0.6 }); }
  halo(c.glow, b.cx, top + 14, -26, 96, 66, SKY, 0.13);
  c.light({ x: b.cx, y: top + 14, z: -24, color: SKY, power: 0.7, radius: 140, group: 'on', dir: [0, -0.1, 1], cone: 0 }); lip(c, b, 0.3, '#b4cdf0');
}

/** 두 칸 높이의 장비 기둥: 경광 탑이 달린 제어반 */
function lampTower(c: DressCtx, b: SolidBox) {
  const W = 24, H = Math.round(b.h / dot(SOLID_Z)), s = paint(c, W, H, i => {
    const m = '#7489a6'; i.slab(0, 0, W, H, shade(m, 0.12), 0.25).dent(3, 4, 18, 13, '#0e1a2c').r(3, 20, 18, 1, shade(m, 0.6));
    for (let y = 23; y < 33; y += 3) i.r(4, y, 16, 1, shade(m, 0.55));
    for (const [x, y] of [[5, 36], [10, 36], [15, 36], [5, 40], [10, 40], [15, 40]]) i.slab(x, y, 3, 3, shade(m, 0.4)); i.r(0, H - 3, W, 3, shade(m, 0.6));
  }), g = paint(c, W, H, i => { for (let x = 4; x < 20; x++) { const h = 1 + ((x * 5) % 7); i.r(x, 15 - h, 1, h, x > 14 ? AMB : SKY); } i.r(5, 36, 3, 2, SKY)
    .r(15, 36, 3, 2, AMB).r(10, 40, 3, 2, SKY); });
  body(c, b, { c: '#3a4a62', rough: 0.6 }, -70); face(c, b, s, { glow: 0.12 }); face(c, b, g, { glow: 1.6, blink: 1.7 }, SOLID_Z + 0.4);
  const side = paint(c, 26, H, i => { const m = '#4a5e7a'; i.r(0, 0, 26, H, m).r(0, 0, 26, 1, lite(m, 0.3)).r(0, 0, 1, H, lite(m, 0.2)).r(25, 0, 1, H, lite(m, 0.2));
    for (let y = 8; y < H - 8; y += 4) i.r(5, y, 16, 1, shade(m, 0.5)); });
    for (const d of [-1, 1] as const) flank(c, side, b.cx + d * (b.w / 2 + 0.15), b.y0, -70, SOLID_Z - 0.3, b.h, d, { glow: 0.05 });
  const top = b.y0 + b.h; for (const [i, col, g2] of [[0, '#7fc4ff', 0.3], [1, AMB, 1.8]] as const) c.kit.cyl(3.4, 3.4, 6, b.cx + 6, top + 4 + i * 7, -30,
    { c: col, glow: g2, blink: i ? 2.6 : 0 }, { seg: 8 }); halo(c.glow, b.cx + 6, top + 11, -26, 70, 60, AMB, 0.16); lip(c, b, 0.3, '#b4cdf0');
}

/** 대책 회의 자리: 전자 창문의 새벽 도시, 긴 탁자, 그리고 봇 대기함 (지원 병력이 나오는 자리) */
function warRoom(c: DressCtx) {
  const f = c.floorY; eWindow(c, 1120, 96, 144, 160, '#7f9ce8', nightCity(c, 92, 102, [64, 25]));
  for (let j = 0; j < 3; j++) c.kit.box(150, 1.8, 7, 1192, f + 255 - j * 5, -113, { c: '#51678a', rough: 0.7 });
  const tbl = paint(c, 92, 34, i => { const m = '#5f7490'; i.r(0, 10, 92, 4, shade(m, 0.15)).r(8, 14, 3, 20, shade(m, 0.5)).r(81, 14, 3, 20, shade(m, 0.5))
    .r(3, 14, 86, 3, shade(m, 0.6)); for (const [x, q] of [[14, '#b8c4d4'], [22, '#b8c4d4'], [66, '#9a6248']] as const) i.slab(x, 4, 5, 6, q, 0.2);
  i.r(34, 9, 16, 1, '#c4d0de').r(50, 8, 13, 2, '#a8b6c8').slab(73, 2, 14, 8, '#1c2638', 0.2); }),
    tg = paint(c, 92, 34, i => i.r(75, 4, 10, 1, SKY).r(75, 6, 6, 1, '#5a86c4'));
  put(c, tbl, 1186, f, -62, { glow: 0.03 }); put(c, tg, 1186, f, -61.6, { glow: 1.1 });
  const bay = paint(c, 40, 66, i => { const m = '#5a6f8c'; i.slab(0, 0, 40, 66, shade(m, 0.2), 0.2).slab(3, 3, 34, 9, shade(m, 0.45), 0.1).r(5, 14, 30, 50, '#0a1220')
    .r(5, 14, 30, 1, '#050a12').r(0, 64, 40, 2, shade(m, 0.6)); for (const y of [20, 40]) i.r(1, y, 3, 8, shade(m, 0.6)).r(36, y, 3, 8, shade(m, 0.6)); });
  // 안에 선 봇: 둥근 머리 · 몸통 · 삼각 다리의 그림자
  const bot = paint(c, 40, 66, i => { const q = '#20405e'; i.disc(20, 26, 6, q).r(15, 32, 10, 15, q).r(12, 34, 16, 3, q).line(19, 47, 13, 62, q, 2)
    .line(20, 47, 26, 62, q, 2).r(19, 47, 2, 15, q); }), eye = paint(c, 40, 66, i => i.r(16, 5, 8, 3, '#8fe6f8').r(6, 15, 28, 1, '#3f7fa8').r(17, 25, 6, 1, '#8fe6f8'));
  for (const [x, full] of [[1296, 1], [1360, 0], [1456, 1]] as const) {
    put(c, bay, x, f, -108, { glow: 0.04 }); if (full) put(c, bot, x, f, -107.6, { glow: 0.5 });
    put(c, eye, x, f, -107.2, { glow: full ? 1.3 : 0.5, sub: full ? [0, 0, 40, 66] : [0, 0, 40, 20], ay: full ? 0 : -2.3 });
    halo(c.glow, x, f + 60, -100, 90, 130, '#8fe6f8', 0.09);
    c.light({ x, y: f + 84, z: -92, color: '#8fe6f8', power: 0.5, radius: 150, group: 'on', dir: [0, -0.7, 0.6], cone: 0 });
  }
  const sg = paint(c, 62, 13, i => i.slab(0, 0, 62, 13, '#26344a', 0.2).text('봇 대기함', 9, 2, '#a8c4e4', 'S')); put(c, sg, 1328, f + 112, -108, { glow: 0.1 });
  // 천장에 매단 안내 화면 둘: 처리할 일 목록 (주황이 자꾸 늘어난다)
  const hs = paint(c, 54, 34, i => i.slab(0, 0, 54, 34, '#22304a', 0.2)), hg = paint(c, 54, 34, i => {
    i.r(3, 3, 48, 28, '#0e2142').r(3, 3, 48, 5, '#1d4277').r(6, 5, 16, 1, '#a8c8f4');
    for (let j = 0; j < 5; j++) { const h = j === 1 || j === 2 || j === 4; i.r(6, 11 + j * 4, 4, 2, h ? '#ff9e64' : SKY)
      .r(13, 11 + j * 4, 14 + ((j * 7) % 12), 1, h ? '#d8a888' : '#5a86c4').r(42, 11 + j * 4, 6, 2, h ? '#8a4a34' : '#24508a'); }
  });
  for (const x of [1372, 1464]) {
    put(c, hs, x, f + 196, -84, { glow: 0.08 }); put(c, hg, x, f + 196, -83.6, { glow: 0.95 }); halo(c.glow, x, f + 220, -78, 150, 120, SKY, 0.1);
    c.kit.box(3, c.ceilY - f - 244, 3, x, (c.ceilY + f + 244) / 2, -87, { c: '#2c3a50', rough: 0.6 });
    c.light({ x, y: f + 214, z: -72, color: SKY, power: 0.7, radius: 200, group: 'on', size: 60, dir: [0, -0.4, 1], cone: 0 });
  }
}
