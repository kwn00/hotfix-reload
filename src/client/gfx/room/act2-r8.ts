// 4F · 불 꺼진 복도: 전자 창문의 달빛이 바닥에 비스듬한 칸을 만들고, 방화 셔터 둘이 내려오다 멈춰 있다.
// 이야기 단서: 멈춘 엘리베이터의 문틈으로 새는 노란 빛. 이 복도에서 단 하나뿐인 따뜻한 색이고, 그 안에 나래가 있다.
import { halo } from './shell.ts';
import { MOODS } from './moods.ts';
import { BACK_Z, SOLID_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';
import { exitSign, floorNo } from './act2-parts.ts';
import { body, dot, eWindow, face, flank, lip, lite, nightCity, paint, pools, put, shade, shaft } from './act2-pix.ts';

const MOON = '#7f9cf0', WARM = '#ffd27a', WIN = [96, 272, 448, 1312, 1504] as const, LIFT = 1008;

export const r8: Dress = {
  mood: { ...MOODS.office, fog: '#05070f', ambient: [0.022, 0.026, 0.048], key: '#c8d4ff', keyPower: 1.4, rim: '#8fa8ff', rimPower: 0.95, exposure: 1.22, reflect: 0.85,
    gain: [0.98, 1.0, 1.04], dust: '#a8b8f0' },
  floor: { kind: 'marble', color: '#5a6684', rough: 0.3 }, wall: { kind: 'plaster', color: '#5c6886', trim: '#3f4a66' }, ceiling: { color: '#262c3e' },
  platform: 'duct', column: 'wall', lamp: 'tube', desk: 'counter', lampColor: '#dfe6ff', lampPower: 1.25,
  windows: WIN.map(x => ({ x, y: 64, w: 128, h: 208 })),
  solid(c, b) {
    if (b.kind === 'hang') shutter(c, b); else if (b.kind === 'platform') hvac(c, b); else if (b.tall) vending(c, b);
    else if (b.tx < 10) planter(c, b); else if (b.tx < 30) copier(c, b); else cleaning(c, b);
    return true;
  },
  build(c) {
    const f = c.floorY, W = c.W - 64, cx = c.W / 2;
    // 두 색으로 칠한 복도 벽: 아래는 짙은 청록, 경계에 띠와 손잡이 봉
    for (const [x0, x1] of gapsOf(c.W)) c.surf('wall:plaster').plane(x1 - x0, 62, (x0 + x1) / 2, f + 31, BACK_Z + 0.5, { c: '#34506a', rough: 0.8 }, 20);
    c.kit.box(W, 2.6, 2, cx, f + 63, BACK_Z + 1.6, { c: '#8a9cbc', rough: 0.6 }).box(W, 8, 3, cx, f + 4, BACK_Z + 2, { c: '#1e2a3c', rough: 0.7 });
    for (const [x0, x1] of [[40, 664], [738, 784], [930, 938], [1084, 1144], [1196, c.W - 40]] as const) if (x1 - x0 > 20) {
      c.kit.box(x1 - x0, 4, 4, (x0 + x1) / 2, f + 50, BACK_Z + 8, { c: '#7488a8', rough: 0.4, metal: 0.4 });
    for (let x = x0 + 8; x < x1; x += 72) c.kit.box(3, 4, 8, x, f + 48, BACK_Z + 4, { c: '#5a6c8c', rough: 0.5 }); }
    const city = nightCity(c, 300, 130, [158, 30]);
    for (const [i, x] of WIN.entries()) { eWindow(c, x, 64, 128, 208, MOON, city, { sx: [0, 110, 220, 36, 190][i], shaft: 0.13, lean: -84, power: 1.8 });
      pools(c, x, 128, 3, -84, MOON, 0.34); }
    lift(c); doors(c);
    // 천장 아래 배관과 비상등
    c.kit.box(W, 7, 10, cx, f + 304, -100, { c: '#4a5674', rough: 0.7 }).box(W, 3, 4, cx, f + 296, -92, { c: '#3a5a78', rough: 0.6 });
    exitSign(c, 760, f + 262); exitSign(c, 1664, f + 250);
  },
};
/** 창이 뚫리지 않은 아래 벽은 이어지고, 엘리베이터 자리만 비운다 */
const gapsOf = (W: number) => [[32, LIFT - 62], [LIFT + 62, W - 32]];

/** 멈춘 엘리베이터: 문틈으로 노란 빛이 샌다. 표시등은 99% */
function lift(c: DressCtx) {
  const f = c.floorY, z = BACK_Z + 4, x = LIFT, s = paint(c, 78, 100, i => {
    const m = '#7a8aa8'; i.slab(0, 0, 78, 100, shade(m, 0.35), 0.2).r(6, 20, 66, 80, '#0c1220').slab(8, 1, 62, 16, shade(m, 0.5), 0.14)
      .dent(17, 3, 44, 12, '#0a0e18', 0.2);
    for (const [a, w] of [[8, 30], [40, 30]] as const) { i.slab(a, 22, w, 78, m, 0.16).r(a + 4, 27, w - 8, 30, shade(m, 0.12)).r(a + 4, 27, w - 8, 1, shade(m, 0.4))
      .r(a + 4, 62, w - 8, 34, shade(m, 0.12)).r(a + 4, 62, w - 8, 1, shade(m, 0.4)); for (let k = 0; k < 6; k++) i.r(a + 6 + k * 3, 30, 1, 24, shade(m, 0.2)); }
    i.r(0, 98, 78, 2, '#2a3448');
  }), g = paint(c, 78, 100, i => { i.r(38, 22, 2, 78, '#ffe6ae'); i.text('99%', 27, 4, '#ffc46a', 'S').r(47, 11, 2, 1, '#ffc46a');
  for (let k = 0; k < 4; k++) i.r(52 - k, 6 + k, 1 + k * 2, 1, '#ffc46a'); });
  put(c, s, x, f, z, { glow: 0.03 }); put(c, g, x, f, z + 0.5, { glow: 1.9 });
  const btn = paint(c, 8, 16, i => i.slab(0, 0, 8, 16, '#5a6884', 0.2).r(2, 3, 4, 4, '#1a2234').r(2, 9, 4, 4, '#1a2234')),
    bg = paint(c, 8, 16, i => i.r(3, 4, 2, 2, '#ffc46a')); put(c, btn, x + 78, f + 52, z, {}); put(c, bg, x + 78, f + 52, z + 0.4, { glow: 1.8 });
  // 문틈의 빛: 벽을 타고 번지고, 바닥에 가는 부채꼴로 눕는다
  halo(c.glow, x, f + 62, z + 6, 170, 240, WARM, 0.24); halo(c.glow, x, f + 50, z + 8, 40, 200, WARM, 0.4);
  shaft(c.glow, [[x - 4, f + 0.8, -112], [x + 4, f + 0.8, -112], [x + 74, f + 0.8, 56], [x - 74, f + 0.8, 56]], WARM, 0.75);
  shaft(c.glow, [[x - 1.5, f + 0.9, -112], [x + 1.5, f + 0.9, -112], [x + 16, f + 0.9, 56], [x - 16, f + 0.9, 56]], WARM, 0.9);
  c.light({ x, y: f + 60, z: -92, color: WARM, power: 2.3, radius: 260, group: 'on', dir: [0, -0.2, 1], cone: 0 });
  c.light({ x, y: f + 60, z: -60, color: WARM, power: 0.6, radius: 170, group: 'on' });
}

/** 닫힌 사무실 문들: 흐린 유리 너머가 어렴풋이 푸르다 */
function doors(c: DressCtx) {
  const f = c.floorY, z = BACK_Z + 3,
    s = paint(c, 46, 88, i => { const m = '#5c6c88'; i.slab(0, 0, 46, 88, shade(m, 0.4), 0.2).slab(4, 4, 38, 84, m, 0.14).r(9, 10, 28, 34, shade(m, 0.65))
    .r(9, 52, 28, 28, shade(m, 0.14)).r(9, 52, 28, 1, shade(m, 0.4)).r(36, 46, 4, 7, '#a8b8d4').r(35, 48, 3, 2, '#c4d2ea').r(4, 84, 38, 4, shade(m, 0.4)); }),
    g = paint(c, 46, 88, i => { i.r(10, 11, 26, 32, '#3a507c').r(10, 11, 26, 8, '#4a6294'); for (let k = 0; k < 11; k++) i.r(12, 14 + k * 3, 22, 1, '#2c3f66');
    i.r(5, 87, 36, 1, '#5f7fd0'); });
  for (const x of [700, 890]) { put(c, s, x, f, z, {}); put(c, g, x, f, z + 0.4, { glow: 0.5 }); halo(c.glow, x, f + 104, z + 4, 90, 90, MOON, 0.1);
    shaft(c.glow, [[x - 28, f + 0.7, -112], [x + 28, f + 0.7, -112], [x + 36, f + 0.7, -40], [x - 36, f + 0.7, -40]], MOON, 0.28); }
  floorNo(c, '4F', LIFT, f + 178, '#7486a8');
}

/** 내려오다 멈춘 방화 셔터: 옆에서 보면 물결치는 철판, 앞은 레일. 아래쪽은 안전 띠 */
function shutter(c: DressCtx, b: SolidBox) {
  const W = Math.round(b.w / dot(SOLID_Z)), H = Math.round(b.h / dot(SOLID_Z)), m = '#7c8cac',
    s = paint(c, W, H, i => { i.slab(0, 0, W, H, shade(m, 0.3), 0.2).r(6, 26, W - 12, H - 34, '#111827');
    for (let y = 28; y < H - 12; y += 8) i.r(8, y, W - 16, 5, shade(m, 0.24)).r(8, y, W - 16, 1, lite(m, 0.1)).r(8, y + 4, W - 16, 1, shade(m, 0.45));
  i.slab(0, 0, W, 24, shade(m, 0.42), 0.16).r(4, 11, W - 8, 1, shade(m, 0.7)).hazard(0, H - 8, W, 7, '#a89a70', '#1a2030', 4).r(0, H - 1, W, 1, lite(m, 0.4)); });
  face(c, b, s, { glow: 0.07, cell: 24 });
  const p = paint(c, 34, H, i => { i.r(0, 0, 34, H, shade(m, 0.4)); for (let y = 24; y < H - 8; y += 8) i.r(0, y, 34, 4, shade(m, 0.14))
    .r(0, y + 6, 34, 2, shade(m, 0.66)); i.r(0, 0, 34, 24, shade(m, 0.5)).hazard(0, H - 8, 34, 7, '#a89a70', '#1a2030', 5); });
  for (const d of [-1, 1] as const) flank(c, p, b.cx + d * (b.w / 2 - 0.1), b.y0, BACK_Z, SOLID_Z - 0.2, b.h, d, { glow: 0.05 });
  c.kit.slab(b.w - 0.4, b.h - 0.6, 130, b.cx, b.cy + 0.3, -52, { c: '#1b2434', rough: 0.9 }, 24); lip(c, { ...b, h: 2.4 }, 0.25, '#b8c8ec');
}

/** 천장에 매단 냉난방 덕트 (발판) */
function hvac(c: DressCtx, b: SolidBox) {
  const W = Math.round(b.w / dot(SOLID_Z)), m = '#8496b4',
    s = paint(c, W, 24, i => { i.r(0, 0, W, 24, shade(m, 0.25)).r(0, 1, W, 5, m).r(0, 6, W, 1, lite(m, 0.1)).r(0, 17, W, 7, shade(m, 0.45))
    .r(0, 23, W, 1, shade(m, 0.7)); for (let x = 0; x < W; x += 36) i.slab(Math.min(x, W - 4), 0, 4, 24, lite(m, 0.06), 0.25);
  for (let x = 12; x < W - 24; x += 72) { i.dent(x, 8, 20, 9, shade(m, 0.7), 0.2); for (let k = 0; k < 4; k++) i.r(x + 2, 9 + k * 2, 16, 1, shade(m, 0.2)); } });
  face(c, b, s, { glow: 0.07 }); const y1 = b.y0 + b.h;
  c.kit.slab(b.w - 0.3, b.h - 0.4, 92, b.cx, b.cy, -32.6, { c: '#5a6a88', rough: 0.6 }, 24);
  for (let x = b.x0 + 24; x < b.x0 + b.w; x += 48) c.kit.box(4, 1.4, 92, x, y1 + 0.4, -32, { c: '#7486a6', rough: 0.6 });
  for (const x of [b.x0 + 16, b.cx, b.x0 + b.w - 16]) c.kit.box(2.4, c.ceilY - y1, 2.4, x, (c.ceilY + y1) / 2, -66, { c: '#4a5876', rough: 0.6 });
  lip(c, b, 0.28, '#b8c8ec');
}

/** 화분: 콘크리트 통에 심은 큰 잎 */
function planter(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => { const m = '#8090ae'; i.slab(0, 0, 24, 24, shade(m, 0.1), 0.22).r(0, 0, 24, 4, lite(m, 0.1)).r(0, 4, 24, 1, shade(m, 0.55))
    .r(3, 9, 18, 1, shade(m, 0.3)).r(3, 14, 18, 1, shade(m, 0.3)).r(3, 19, 18, 1, shade(m, 0.3)).r(0, 22, 24, 2, shade(m, 0.5)); });
  body(c, b, { c: '#4a5876', rough: 0.8 }, -40); face(c, b, s, { glow: 0.1 });
  const leaf = paint(c, 40, 42, i => { const g = '#4a7a78', put1 = (x0: number, y0: number, x1: number, y1: number, q: string) => { i.line(x0, y0, x1, y1, q, 2);
    const mx = (x0 + x1 * 3) / 4, my = (y0 + y1 * 3) / 4; i.disc(mx, my, 4.4, q).disc(x1, y1, 2.6, q)
    .line(Math.round(mx - 2), Math.round(my), Math.round(x1), Math.round(y1), lite(q, 0.16)); };
    for (const [x, y, k] of [[4, 20, 0.45], [36, 18, 0.5], [10, 6, 0.3], [31, 7, 0.36], [20, 3, 0.15], [2, 31, 0.35], [38, 30, 0.42], [15, 16, 0.08],
    [26, 18, 0.12]] as const) put1(20, 41, x, y, shade(g, k)); }); put(c, leaf, b.cx, b.y0 + b.h - 2, -18, { glow: 0.04 }); lip(c, b, 0.28, '#b8c8ec');
}

/** 복사기: 종이가 걸린 채 멈췄다 */
function copier(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => { const m = '#9aa8c0'; i.slab(0, 0, 24, 5, lite(m, 0.1), 0.25).slab(0, 5, 24, 19, m, 0.18).r(2, 7, 13, 3, '#1a2234')
    .r(4, 9, 9, 3, '#dfe6f4').r(5, 11, 7, 2, '#c4cede').r(17, 7, 5, 4, '#1a2234'); for (const y of [14, 18]) i.r(1, y, 22, 1, shade(m, 0.45))
    .r(9, y + 2, 6, 1, shade(m, 0.6)); i.r(0, 22, 24, 2, shade(m, 0.55)); }), g = paint(c, 24, 24, i => i.r(18, 8, 3, 2, '#8fc4ff'));
  body(c, b, { c: '#5a6884', rough: 0.7 }, -46); face(c, b, s, { glow: 0.1 }); face(c, b, g, { glow: 1.8, blink: 2 }, SOLID_Z + 0.4); lip(c, b, 0.28, '#b8c8ec');
}

/** 자판기: 어둠 속의 또 하나의 불빛 (차가운 흰빛) */
function vending(c: DressCtx, b: SolidBox) {
  const H = Math.round(b.h / dot(SOLID_Z)), can = ['#7f9cd8', '#8fc4d8', '#b09ad8', '#c4d0e4', '#6f8fb8', '#9ab8c8'],
    s = paint(c, 24, H, i => { const m = '#5f7ab0'; i.slab(0, 0, 24, H, m, 0.25).r(2, 3, 20, 27, '#0e1828').r(2, 33, 20, 1, shade(m, 0.5))
    .dent(3, 38, 13, 7, '#0c1420', 0.2).r(18, 35, 4, 6, shade(m, 0.55)).r(19, 36, 2, 1, '#dfe8ff').r(0, H - 2, 24, 2, shade(m, 0.6)); }),
    g = paint(c, 24, H, i => { i.r(3, 4, 18, 25, '#a8c4ec').r(3, 4, 18, 2, '#e4f0ff');
    for (let r = 0; r < 3; r++) { for (let k = 0; k < 4; k++) { const q = can[(r * 5 + k * 3) % 6]; i.r(4 + k * 4 + (k > 1 ? 1 : 0), 7 + r * 8, 3, 5, shade(q, 0.45))
    .r(4 + k * 4 + (k > 1 ? 1 : 0), 7 + r * 8, 1, 5, shade(q, 0.2)); } i.r(3, 12 + r * 8, 18, 1, '#5f7aa8').r(3, 13 + r * 8, 18, 1, '#33486c');
    } i.r(19, 38, 2, 1, '#8fe6f8'); });
  body(c, b, { c: '#33456a', rough: 0.6 }, -52); face(c, b, s, { glow: 0.12 }); face(c, b, g, { glow: 0.85 }, SOLID_Z + 0.4);
  const p = paint(c, 20, H, i => { const m = '#4a6294'; i.r(0, 0, 20, H, m).r(0, 0, 20, 1, lite(m, 0.3)).r(0, 0, 1, H, lite(m, 0.2)).r(19, 0, 1, H, lite(m, 0.2))
    .r(0, 20, 20, 5, lite(m, 0.16)).r(0, 27, 20, 2, lite(m, 0.1)); });
    for (const d of [-1, 1] as const) flank(c, p, b.cx + d * (b.w / 2 + 0.15), b.y0, -52, SOLID_Z - 0.3, b.h, d, { glow: 0.06 });
  halo(c.glow, b.cx, b.y0 + 44, SOLID_Z + 3, 110, 110, '#a8c8f4', 0.16);
  shaft(c.glow, [[b.x0 + 2, b.y0 + 0.8, SOLID_Z], [b.x0 + b.w - 2, b.y0 + 0.8, SOLID_Z], [b.x0 + b.w + 10, b.y0 + 0.8, 60], [b.x0 - 10, b.y0 + 0.8, 60]], '#a8c8f4',
    0.5); c.light({ x: b.cx, y: b.y0 + 44, z: SOLID_Z + 12, color: '#a8c8f4', power: 1.1, radius: 190, group: 'on', size: 20, dir: [0, -0.2, 1], cone: 0 });
    lip(c, b, 0.35, '#c4d6f8');
}

/** 청소 수레 (지난주 엘리베이터에 갇혔던 분의 것) */
function cleaning(c: DressCtx, b: SolidBox) {
  const s = paint(c, 24, 24, i => { const m = '#7f90b0'; i.slab(0, 0, 24, 3, lite(m, 0.15), 0.25).r(0, 3, 2, 18, m).r(22, 3, 2, 18, shade(m, 0.2))
    .r(2, 3, 20, 16, '#1a2436').slab(3, 5, 9, 14, '#4a6a9a', 0.18).r(5, 8, 5, 1, '#8fa8d0').slab(13, 10, 8, 9, '#6a7fa8', 0.2).r(14, 7, 2, 3, '#b8c8e4')
    .r(18, 6, 2, 4, '#8fc4d8').slab(0, 19, 24, 2, m, 0.2); for (const x of [4, 19]) i.disc(x + 0.5, 22, 2, '#1a2234').px(x, 22, '#8fa0c0'); });
  body(c, b, { c: '#33415c', rough: 0.8 }, -40); face(c, b, s, { glow: 0.1 });
  const mop = paint(c, 16, 50,
    i => { i.line(12, 0, 5, 40, '#8f9cb8', 2); for (let k = 0; k < 5; k++) i.line(5 + (k >> 1), 39, 1 + k * 3, 48, k % 2 ? '#c4d0e4' : '#8fa0bc', 2); });
    put(c, mop, b.cx + 6, b.y0 + b.h - 4, -20, { rz: Math.PI }); lip(c, b, 0.28, '#b8c8ec');
}
