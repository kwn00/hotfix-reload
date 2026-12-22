// 1막의 방들이 함께 쓰는 소품. 모두 점 그림(act1-paint.ts)이고, 막히지 않는 물건이라 z −50 뒤 · 어두운 색으로 놓는다.
import * as THREE from 'three';
import type { Mat } from '../kit.ts';
import { BACK_Z, type DressCtx } from './types.ts';
import { art, bloom, type Ink, put, tone, unit } from './act1-paint.ts';

type V3 = [number, number, number];
/** 벽 · 천장을 따라 꺾이는 배관. 점은 [x, y] */
export function pipeRun(c: DressCtx, pts: [number, number][], z: number, r: number, color: string) {
  const m: Mat = { c: color, rough: 0.5, metal: 0.45 }, hi: Mat = { c: tone(color, 0.25), rough: 0.4, metal: 0.4 };
  for (let i = 1; i < pts.length; i++) {
    const a: V3 = [...pts[i - 1], z], b: V3 = [...pts[i], z]; c.kit.rod(a, b, r, m, 8);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 20; d < L; d += 96) c.kit.box(...(a[0] === b[0] ? [r * 2 + 3, 5] : [5, r * 2 + 3]) as [number, number],
      r * 2 + 3, a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, z, hi);
  }
  for (const p of pts.slice(1, -1)) c.kit.box(r * 2 + 4, r * 2 + 4, r * 2 + 4, p[0], p[1], z, hi, { r: 1 });
}
/** 천장의 둥근 환풍 덕트: 이음매 고리와 송풍구 */
export function ductRun(c: DressCtx, x0: number, x1: number, y: number, z: number, r: number, color: string) {
  const g = new THREE.CylinderGeometry(r, r, x1 - x0, 12, Math.ceil((x1 - x0) / 22));
    c.kit.add(g, { c: color, rough: 0.55, metal: 0.35 }, (x0 + x1) / 2, y, z, { rz: Math.PI / 2 });
  for (let x = x0 + 40; x < x1; x += 88) c.kit.cyl(r + 1.6, r + 1.6, 4, x, y, z, { c: tone(color, 0.16), rough: 0.5, metal: 0.3 }, { rz: Math.PI / 2, seg: 12 })
    .box(2, r + 8, 2, x, y + r + 2, z, { c: '#1a1c28' });
  const grille = art(c, 18, 9, i => { i.b(0, 0, 18, 9, tone(color, 0.1)); for (let k = 2; k < 8; k += 2) i.r(2, k, 14, 1, '#0b0d14'); });
  for (let x = x0 + 84; x < x1 - 40; x += 264) put(c, grille, x, y - 9, z + r + 0.6, { up: -0.2 });
}
/** 앞쪽 천장에서 늘어진 전선 (화면 위쪽의 검은 테두리) */
export function hangCables(c: DressCtx, x0: number, x1: number, y: number, z: number, n: number) {
  const m: Mat = { c: '#05060a', rough: 0.9 };
  for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * (i + c.rnd() * 0.5) / n, w = 90 + c.rnd() * 160, s = 12 + c.rnd() * 14;
    c.kit.tube([[a, y + 6, z], [a + w * 0.25, y - s * 0.75, z], [a + w * 0.5, y - s, z], [a + w * 0.75, y - s * 0.75, z], [a + w, y + 6, z]], 1.1, m, 4, 16); }
}
/** 천장을 가로지르는 보 (앞뒤로 뻗는다) */
export function joists(c: DressCtx, step: number, color: string, h = 9) {
  for (let x = 32 + step / 2; x < c.W - 32; x += step) c.kit.slab(10, h, 176, x, c.ceilY - h / 2, -27, { c: color, rough: 0.8 }, 30);
}
/** 앞쪽 바닥의 낮은 물건들: 쏟은 컵 · 구겨진 종이 · 전선 · 흩어진 서류 (키가 12px 를 넘지 않아 사람을 가리지 않는다) */
export function foreground(c: DressCtx, xs: readonly number[], z = 50) {
  const K = '#1a1826', P = '#6d6a80', kinds = [
    art(c, 26, 6, i => i.r(8, 5, 17, 1, '#2c1e22').r(11, 4, 9, 1, '#2c1e22').r(2, 1, 7, 4, P).r(9, 0, 2, 6, tone(P, 0.25)).r(2, 1, 7, 1, tone(P, 0.25))
      .r(1, 2, 1, 2, tone(P, -0.4)).r(4, 2, 3, 2, '#8a6a58')),
    art(c, 24, 6, i => i.r(1, 2, 6, 4, P).r(2, 1, 4, 1, tone(P, 0.25)).r(3, 3, 2, 1, tone(P, -0.4)).r(5, 4, 2, 2, tone(P, -0.4)).r(14, 3, 5, 3, P)
      .r(15, 2, 3, 1, tone(P, 0.25)).r(17, 4, 2, 2, tone(P, -0.4))),
    art(c, 38, 6, i => i.path([[0, 4], [6, 2], [12, 3], [18, 5], [26, 4], [31, 2], [37, 3]], K, 2).b(12, 1, 8, 4, '#2c2940', 0.16).r(14, 2, 1, 1, '#fab387')),
    art(c, 28, 4, i => i.r(0, 2, 12, 2, P).r(1, 1, 12, 1, tone(P, 0.25)).r(9, 3, 13, 1, tone(P, -0.25)).r(17, 1, 10, 2, P).r(17, 1, 10, 1, tone(P, 0.25))
      .r(19, 2, 5, 1, tone(P, -0.4))),
  ];
  xs.forEach((x, n) => put(c, kinds[(n + c.r.room) % 4], x, c.floorY, z, { up: 0.9 }));
}
/** 방금 들어온 문 (왼쪽 벽): 닫힌 철문 · 작은 유리창 · 문 위의 갓등 */
export function entry(c: DressCtx, color: string, lampC = '#ffcf98') {
  const F = c.floorY, x = 33, k = c.kit, m: Mat = { c: color, rough: 0.6, metal: 0.2 }, dk: Mat = { c: '#141722', rough: 0.7 };
  k.slab(3, 92, 74, x, F + 46, -40, dk, 16).slab(3, 84, 62, x + 1.4, F + 42, -40, m, 14).box(2, 30, 16, x + 3, F + 60, -28, { c: '#0b0d16' })
    .box(1.4, 26, 12, x + 3.8, F + 60, -28, { c: '#6f7cc0', glow: 0.5 }).box(3, 4, 14, x + 4, F + 38, -60, { c: '#c8d0dc', rough: 0.4, metal: 0.4 });
  // 문 위의 갓등: 문과 벽을 옆에서 비춘다
  k.box(14, 3, 20, x + 8, F + 112, -40, dk).box(10, 2, 14, x + 8, F + 109.6, -40, { c: lampC, glow: 3.4 });
  c.light({ x: x + 34, y: F + 122, z: -36, color: lampC, power: 2.6, radius: 210, group: 'on', dir: [-0.6, -1, 0], cone: 0.2 });
    bloom(c, x + 14, F + 104, -30, 90, 70, lampC, 0.16);
}
/** 비상구 등 (문은 목표의 초록이라, 이 등은 탁하게) */
export function exitLamp(c: DressCtx, x: number, y: number, z = BACK_Z + 6) {
  const a = art(c, 26, 12, i => i.b(0, 0, 26, 12, '#2c4a3e'), i => i.r(1, 1, 24, 10, '#2f6b50')
    .g(3, 2, ['...oo..', '...oo..', '.oooo..', 'o.oo.o.', '..ooo..', '.o..oo.', 'o.....o'], { o: '#d9f5e2' }).r(13, 5, 7, 2, '#d9f5e2')
    .g(18, 3, ['o..', 'oo.', 'ooo', 'ooo', 'oo.', 'o..'], { o: '#d9f5e2' }), 1.1);
  c.kit.box(40, 19, 6, x, y + 9, z - 4, { c: '#171a24' }); put(c, a, x, y, z); bloom(c, x, y + 9, z + 3, 90, 60, '#5fae86', 0.13);
  c.light({ x, y: y + 6, z: z + 14, color: '#6fc79a', power: 0.5, radius: 110, group: 'on' });
}
/** 소화기 (벽걸이) */
export function extinguisherArt(c: DressCtx, x: number, y: number, z = BACK_Z + 6) {
  put(c, art(c, 10, 20, i => i.r(3, 0, 5, 2, '#2a2c3a').r(7, 2, 2, 1, '#2a2c3a').r(8, 2, 1, 7, '#2a2c3a').b(2, 4, 6, 16, '#8e3346', 0.3, 0.45).r(3, 9, 4, 5, '#cfc8b8')
    .r(3, 6, 1, 12, '#c96a7c')), x, y, z);
}
/** 벽시계 11시 47분 */
export function clockFace(c: DressCtx, x: number, y: number, z = BACK_Z + 3, h = 11, m = 47) {
  put(c, art(c, 19, 19, i => {
    i.o(9, 9, 9, '#1b1d2c').o(9, 9, 7, '#d8d6c8'); for (let k = 0; k < 12; k++) i.p(9 + Math.round(Math.sin(k * Math.PI / 6) * 6),
      9 - Math.round(Math.cos(k * Math.PI / 6) * 6), k % 3 ? '#a8a698' : '#33364a');
    const hand = (a: number, l: number, k: string) => i.l(9, 9, 9 + Math.sin(a) * l, 9 - Math.cos(a) * l, k); hand((h + m / 60) * Math.PI / 6, 3.4, '#22243a');
      hand(m * Math.PI / 30, 5.4, '#22243a'); i.p(9, 9, '#a63d52');
  }), x, y, z, { self: 0.12 });
}
/** 종이 상자 */
export function carton(c: DressCtx, x: number, y: number, z: number, w: number, h: number, color = '#8a6a48') {
  put(c, art(c, w, h, i => i.b(0, 0, w, h, color, 0.18, 0.35).r(w * 0.42, 0, 4, h, tone(color, 0.18)).r(w * 0.42, h * 0.4, 4, 1, tone(color, -0.2))
    .r(3, h - 6, 5, 1, tone(color, -0.4)).r(3, h - 4, 3, 1, tone(color, -0.4))), x, y, z);
}
/** 바닥 얼룩 */
export function stain(c: DressCtx, x: number, w: number, z: number, color: string) {
  const W = Math.round(w / 1.33), uv = art(c, W, 12, i => { for (let k = 0; k < 4; k++) { const a = (k * 7) % 5, l = W * (0.9 - k * 0.12);
    i.d((W - l) / 2 + a - 2, 2 + k * 2, l, 3, color, 0.5); } });
  c.sign.decal(uv.uv, w, 16, x, c.floorY + 0.22, z, 0, { rx: -Math.PI / 2, rough: 0.4 });
}
/** 화분: 잎이 뾰족한 관엽 식물 */
export function plantArt(c: DressCtx, x: number, y: number, z: number, h = 38, pot = '#6b7086', leaf = '#3c6b5c') {
  put(c, art(c, 34, h, i => {
    const cx = 17, by = h - 10; for (let k = 0; k < 11; k++) { const a = -1.25 + k * 0.25, L = (by - 1) * (0.72 + 0.28 * Math.cos(k * 2.1)),
      ex = cx + Math.sin(a) * Math.min(16, L * 0.8), ey = by - Math.cos(a * 0.8) * L, c0 = k % 2 ? leaf : tone(leaf, -0.25);
      i.path([[cx, by], [cx + (ex - cx) * 0.45, by - (by - ey) * 0.7], [ex, ey]], c0, 2); i.l(cx + (ex - cx) * 0.45, by - (by - ey) * 0.7, ex, ey, tone(c0, 0.2)); }
    i.b(cx - 6, by, 12, 10, pot).r(cx - 7, by, 14, 2, tone(pot, 0.2));
  }), x, y, z);
}
/** 유리 칸막이의 앞 틀을 방의 색으로 밝게: 칸의 양끝에 얇게 세운다 (유리 · 윗날 · 틀은 shell.ts 가 그린다. 여기 것은 깨져도 남으므로 지나갈 길을 막아 보이면 안 된다) */
export function glassEdge(c: DressCtx, color = '#c3cbe8') {
  for (let x = 1; x < c.r.w - 1; x++) for (let y = 1; y < c.r.h - 1; y++) if (c.tile(x, y) === 4 && c.tile(x, y - 1) !== 4) {
    let n = 1; while (c.tile(x, y + n) === 4) n++;
    const cx = x * 32 + 16, top = -y * 32, h = n * 32, m: Mat = { c: color, rough: 0.4, glow: 0.12 };
    for (const s of [-1, 1]) c.kit.box(1.4, h, 1.4, cx + s * 15.3, top - h / 2, 16.2, m); c.kit.box(32, 1.4, 1.4, cx, top - h + 0.7, 16.2, m);
  }
}
/** 모니터 (받침까지 w × h점) */
export function monitorArt(c: DressCtx, w: number, h: number, glow = 1.25) {
  return art(c, w, h, i => i.b(0, 0, w, h - 4, '#23273c', 0.3).r(w / 2 - 2, h - 4, 4, 3, '#23273c').r(w / 2 - 5, h - 1, 10, 1, '#2e3350'),
    i => deploy99(i, 1, 1, w - 2, h - 6), glow);
}
/** 회전의자 (뒷모습. fallen 이면 넘어진 것) 20 × 30점 */
export function chairArt(c: DressCtx, color: string) {
  return art(c, 20, 30, i => i.b(3, 0, 14, 14, color, 0.16, 0.4).r(5, 2, 10, 9, tone(color, -0.18)).r(9, 14, 2, 3, '#1c1f30').b(1, 16, 18, 4, color, 0.12)
    .r(0, 13, 2, 1, '#2c3048').r(18, 13, 2, 1, '#2c3048').r(0, 13, 1, 5, '#2c3048').r(19, 13, 1, 5, '#2c3048').r(9, 20, 2, 6, '#343a56').r(3, 26, 14, 1, '#343a56')
    .r(2, 27, 3, 2, '#14161f').r(9, 27, 2, 2, '#14161f').r(15, 27, 3, 2, '#14161f'));
}
/** 자는 고양이 (키보드 위) 18 × 9점 */
export const catArt = (c: DressCtx) => art(c, 18, 9, i => i.g(0, 0, ['...o..o...........', '..oooooo..oooo....', '..owoowoooooooo...', '..oooPoooODoooDoo.',
  '...wwwooooDoooDooo', '..owwwooooooooo.oo', '.kkkkkkkkkkkkkkko.', '.nknknknknknknkk..'],
  { o: '#c98a5a', O: '#a86d44', D: '#8f5a3a', w: '#ecdcc4', P: '#c96a7c', k: '#23273c', n: '#7f88b0' }));
/** 고무 오리 9 × 8점 */
export const duckArt = (c: DressCtx) => art(c, 9, 8, i => i.g(0, 0, ['.....yy..', '....yyky.', '....yyyoo', 'y..yyyy..', 'yyyyyyyy.', 'yyyYyyyy.', '.yyyyyy..',
  '..YYYY...'], { y: '#d9ba6c', Y: '#a88444', k: '#23222e', o: '#d9773f' }));
/** 피자 상자 (열린 것과 쌓인 것) */
export const pizzaArt = (c: DressCtx) => art(c, 26, 16, i => i.b(1, 0, 20, 9, '#c2a888', 0.25).r(5, 3, 12, 3, '#a8624a').b(0, 9, 24, 3, '#ab8f70', 0.3)
  .r(3, 8, 9, 2, '#d9a35c').r(5, 8, 2, 1, '#a8483f').r(9, 9, 2, 1, '#a8483f').b(1, 12, 24, 4, '#9a7f62', 0.25));
/** 접착 쪽지 여러 장 */
export function notes(i: Ink, x: number, y: number, n: number, cols: number, pal: readonly string[], w = 6,
  h = 5) { for (let k = 0; k < n; k++) { const a = x + (k % cols) * (w + 1), b = y + Math.floor(k / cols) * (h + 1), t = pal[(k * 7 + x) % pal.length];
  i.r(a, b, w, h, t).r(a, b, w, 1, tone(t, 0.25)).r(a + 1, b + 2, w - 3, 1, tone(t, -0.45)); if (h > 4) i.r(a + 1, b + 3, w - 2 - (k % 3), 1, tone(t, -0.3)); } }
/** 전자 창문: 벽시계에 맞춰 하늘을 그려 주는 화면. 얇은 빛 테두리 · 희미한 가로줄 · 대기 표시등으로 '진짜 창이 아님'을 흘린다 */
export function eWindow(c: DressCtx, w: { x: number; y: number; w: number; h: number }, glitch = false) {
  const m: Mat = { c: '#7f90e8', glow: 0.75 }, cx = w.x + w.w / 2, cy = c.floorY + w.y + w.h / 2, z = -312, k = unit(z) / unit(BACK_Z);
  // 가로줄은 도시와 간판 사이에 둔다 (글자를 가리지 않게)
  const line = art(c, 64, 8, i => i.r(0, 0, 64, 1, '#1d2356'));
    for (let y = w.y * k - 40; y < (w.y + w.h) * k; y += 8 * unit(z)) for (let x = w.x - w.w * 0.35; x < w.x + w.w * 1.35; x += 64 * unit(z)) put(c, line, x, c.floorY + y,
    z, { left: true, self: 0.8, up: 0 });
  if (glitch) put(c, art(c, Math.round(w.w / unit(BACK_Z - 3)), 12, i => i.r(0, 2, i.w, 1, '#5563c0').r(9, 4, 34, 2, '#8c9af0').r(0, 7, 22, 1, '#5563c0')
    .r(48, 6, 26, 1, '#8c9af0').r(30, 9, i.w - 30, 1, '#39459a')), w.x, c.floorY + w.y + w.h * 0.62, BACK_Z - 3, { left: true, self: 0.9 });
  for (const s of [-1, 1]) c.kit.box(1.6, w.h, 1.4, cx + s * (w.w / 2 - 2), cy, BACK_Z + 0.4, m).box(w.w, 1.6, 1.4, cx, cy + s * (w.h / 2 - 2), BACK_Z + 0.4, m);
  c.kit.box(4, 2, 2, cx + w.w / 2 - 12, c.floorY + w.y - 1, BACK_Z + 13.4, { c: '#74c7ec', glow: 2 });
}
/** 전자 창문 속의 가까운 건물들: 어두운 덩어리가 도시의 불빛을 가려 눈이 쉴 곳을 만든다. at = [x, 모양] */
export function cityNear(c: DressCtx, at: readonly (readonly [number, number])[], drop = 60) {
  const near = [0, 1, 2].map(v => art(c, 84, 170, i => {
    const K = ['#12142e', '#171433', '#101730'][v]; i.r(0, v * 14, 84, 170, K).r(0, v * 14, 84, 1, '#3a3a72').r(0, v * 14, 1, 170, '#2a2c58').r(10, v * 14 - 6, 14, 6, K)
      .r(60, v * 14 - 9, 2, 9, K);
    for (let y = v * 14 + 8; y < 164; y += 11) for (let x = 6; x < 76; x += 10) { const q = (x * 7 + y * 13 + v * 29) % 23;
      i.r(x, y, 6, 6, q === 3 ? '#c79a5c' : q === 9 ? '#6a7cc0' : q < 7 ? '#1f2348' : '#181a3a'); if (q === 3) i.r(x, y, 6, 2, '#8a6238').r(x + 2, y + 2, 2, 4, '#7a5430');
      }
  }));
  for (const [x, v] of at) put(c, near[v], x, c.floorY - drop, -330, { left: true, self: 0.75, up: 0 });
}
/** 네온 간판 (창 속 도시). f 가 빛나는 점을 찍는다 */
export function neon(c: DressCtx, x: number, y: number, w: number, h: number, col: string, f: (i: Ink) => void, z = -300, base = '#181430') {
  const u = unit(z); c.kit.box(w * u + 6, h * u + 6, 8, x, y + h * u / 2, z - 6, { c: '#0b0c1c', rough: 0.9 });
    put(c, art(c, w, h, i => i.r(0, 0, w, h, base), f, 2.4), x, y, z, { self: 0.4 }); bloom(c, x, y + h * u / 2, z + 10, w * u * 3.4, h * u * 2.6, col, 0.42);
}
/** 빨간 비상함: 층마다 하나. open = 얌전히 열려 있다(선배), 아니면 버그가 깨고 털어 갔다 */
export function fireBox(c: DressCtx, x: number, y: number, open: boolean, z = BACK_Z + 9) {
  const K = '#7d3140', D = '#451a28', a = open
    ? art(c, 40, 26, i => i.b(0, 0, 22, 26, K, 0.3, 0.45).r(2, 6, 18, 18, '#1d1420').r(4, 9, 11, 3, '#352436').r(5, 12, 4, 6, '#352436').r(4, 20, 14, 2, '#352436')
      .t(5, 1, 'SOS', '#f0d9c8').b(22, 1, 16, 24, tone(K, -0.2), 0.3).r(24, 4, 12, 17, '#5a7a94').l(26, 17, 33, 6, '#a9c9dc').r(25, 22, 6, 1, '#f0d9c8'))
    : art(c, 34, 32, i => { i.b(0, 0, 24, 26, K, 0.3, 0.45).r(2, 6, 20, 18, '#160f1a').r(4, 10, 11, 3, '#2a1c2c').r(5, 13, 4, 6, '#2a1c2c').t(6, 1, 'SOS', '#d9b8ac');
      i.path([[2, 6], [8, 6], [5, 11], [2, 14]], '#8fb0c4').path([[21, 6], [15, 6], [18, 10], [21, 17]], '#8fb0c4').path([[2, 23], [7, 19], [10, 23]], '#8fb0c4')
      .r(24, 9, 2, 1, D).r(28, 27, 4, 3, D).r(25, 30, 5, 1, '#8fb0c4').r(14, 29, 5, 2, '#8fb0c4').r(4, 31, 6, 1, '#6d8ca0'); });
  put(c, a, x, y, z, { up: 0.5 }); c.kit.box(6, 3, 6, x - 6, y + 47, z, { c: '#d96a5a', glow: 1.5 }); bloom(c, x - 6, y + 42, z + 4, 60, 44, '#e07a66', 0.16);
    c.light({ x: x - 6, y: y + 46, z: z + 16, color: '#ff9c86', power: 1, radius: 120, group: 'on', dir: [0, -1, -0.2], cone: 0.1 });
}
/** 99% 에서 멈춘 배포 막대 (모든 모니터에 똑같이 떠 있다) */
export function deploy99(i: Ink, x: number, y: number, w: number, h: number) {
  i.r(x, y, w, h, '#1a2148').r(x, y, w, 1, '#5a74c8'); const cx = x + Math.floor((w - 11) / 2); if (h > 9) i.t(cx, y + Math.floor(h / 2) - 4, '99%', '#eef2ff');
  const by = h > 9 ? y + Math.floor(h / 2) + 3 : y + Math.floor(h / 2); i.r(x + 2, by, w - 4, 2, '#39427a').r(x + 2, by, w - 5, 2, '#fab387');
}
/** 화이트보드. f 로 낙서를 그린다 (w × h 점, 받침 포함) */
export function whiteboard(c: DressCtx, x: number, y: number, w: number, h: number, f: (i: Ink) => void, z = BACK_Z + 5) {
  put(c, art(c, w, h, i => { i.b(0, 0, w, h - 2, '#aab0c8', 0.3).r(2, 2, w - 4, h - 6, '#d3d7e4').r(2, 2, w - 4, 1, '#eef0fa').r(5, h * 0.6, w * 0.3, 1, '#bfc4d6')
    .r(w * 0.5, h * 0.72, w * 0.36, 1, '#bfc4d6').r(4, h - 3, w - 8, 3, '#6b7296').r(w * 0.3, h - 4, 5, 1, '#85344c').r(w * 0.3 + 7, h - 4, 5, 1, '#33497a'); f(i);
    }), x, y, z, { up: 0.5, self: 0.03 });
}
/** 극장 의자 (옆모습, 오른쪽을 본다) 24 × 28점 */
export const seatArt = (c: DressCtx, color: string) => art(c, 24, 28, i => { for (let y = 0; y < 19; y++) i.r(2 + Math.floor(y / 5), y, 6, 1, color)
  .p(2 + Math.floor(y / 5), y, tone(color, 0.24)).r(7 + Math.floor(y / 5), y, 2, 1, tone(color, -0.36));
  i.r(2, 0, 7, 1, tone(color, 0.35)).r(3, 5, 5, 1, tone(color, -0.25)).b(8, 14, 13, 6, color, 0.26, 0.42).r(9, 18, 11, 2, tone(color, -0.24)).r(9, 9, 10, 2, '#4a3440')
  .r(9, 9, 10, 1, '#7d606c').r(17, 11, 2, 3, '#2c1e28').r(11, 20, 3, 7, '#241a26').r(8, 26, 10, 2, '#1a131e'); });
