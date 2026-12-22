// 2막이 함께 쓰는 물건: 서버랙 · 찬 통로와 더운 통로 · 전선 받침대 · 철망 다리 · 배관 · 표지판.
// 뒤쪽 물건은 어둡고 채도가 낮다. 밝은 윗모서리는 막힌 것에만 준다.
import type { Mat } from '../kit.ts';
import { halo } from './shell.ts';
import { SOLID_Z, type DressCtx, type SolidBox } from './types.ts';
import { Ink, body, dot, face, flank, lip, lite, mix, paint, put, shade, stick, type Spr } from './act2-pix.ts';

type Rnd = () => number;
const pick = <T,>(r: Rnd, a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];

/** 랙의 색: frame 틀 · face 장비 앞판 · slot 구멍 · led 불빛들 · bar 윗줄 띠등 */
export interface RackTone { frame: string; face: string; slot: string; led: string[]; bar: string; wire: string[] }
export const COLD: RackTone = { frame: '#2c4152', face: '#41596b', slot: '#0d151f', led: ['#7fe3f5', '#7fe3f5', '#bff4ff', '#89b4fa', '#ffb454'], bar: '#5fd0ea',
  wire: ['#2f6f94', '#3f5f8c', '#28566a'] };
export const HOT: RackTone = { frame: '#4a3a3e', face: '#64494a', slot: '#170d12', led: ['#ffb066', '#ff9e64', '#ffd9a0', '#ffb066', '#7fe3f5'], bar: '#ff9e64',
  wire: ['#8a4a34', '#6a4468', '#7a5a34'] };
export const STEELY: RackTone = { frame: '#5a6f82', face: '#7890a2', slot: '#121b28', led: ['#7fe3f5', '#bff4ff', '#7fe3f5', '#ffb454'], bar: '#8fe6f8',
  wire: ['#3f8fb0', '#5a7fd6', '#d9a441'] };

/** 서버랙 앞모습. 돌려주는 것: [몸, 불빛]. 불빛은 따로 붙여 깜빡이게 한다 */
export function rackArt(w: number, h: number, t: RackTone, rnd: Rnd, o: { door?: number; cables?: boolean; calm?: number } = {}): [Ink, Ink] {
  const a = new Ink(w, h), l = new Ink(w, h), f = t.frame, x0 = 3, iw = w - 6, calm = o.calm ?? 0;
  a.r(0, 0, w, h, f).r(0, 0, w, 1, lite(f, 0.25)).r(0, 0, 1, h, lite(f, 0.12)).r(w - 1, 0, 1, h, shade(f, 0.5)).r(2, 6, iw + 2, h - 9, t.slot);
  a.r(3, 2, iw, 2, shade(f, 0.45)); l.r(4, 2, Math.max(3, Math.floor(iw * 0.62)), 1, t.bar);
  let y = 7; const bottom = h - 4;
  while (y < bottom - 3) {
    const left = bottom - y, k = rnd(), c = mix(t.face, shade(t.face, 0.5), rnd() * 0.55 + calm);
    if (k < 0.4 || left < 9) { // 얇은 서버
      const n = Math.min(left, 4); a.slab(x0, y, iw, n, c, 0.12); a.r(x0 + 5, y + 1, Math.floor(iw * 0.45), Math.max(1, n - 3), shade(c, 0.55));
      a.r(x0 + iw - 4, y + 1, 3, 1, shade(c, 0.6));
      if (rnd() > 0.25) l.r(x0 + 1, y + 1, 2, 1, pick(rnd, t.led)); if (rnd() > 0.6) l.px(x0 + iw - 6, y + 1, pick(rnd, t.led)); y += n + 1;
    } else if (k < 0.62) { // 디스크 칸
      const n = Math.min(left, 10); a.slab(x0, y, iw, n, c, 0.12);
      for (let x = x0 + 2; x < x0 + iw - 3; x += 4) { a.r(x, y + 2, 3, n - 4, shade(c, 0.42)).r(x, y + 2, 3, 1, lite(c, 0.1));
        if (rnd() > 0.45) l.px(x + 1, y + n - 2, pick(rnd, t.led)); } y += n + 1;
    } else if (k < 0.78 && left > 13) { // 팬 달린 큰 장비
      const n = 13; a.slab(x0, y, iw, n, c, 0.14); const m = Math.floor(iw / 13);
      for (let i = 0; i < m; i++) { const cx = x0 + iw * (i + 0.5) / m, cy = y + 6.5; a.disc(cx, cy, 5, shade(c, 0.6)).disc(cx, cy, 4, t.slot)
        .line(cx - 3, cy - 3, cx + 2, cy + 2, shade(c, 0.35)).line(cx + 2, cy - 3, cx - 3, cy + 2, shade(c, 0.35)).disc(cx, cy, 1.4, c); }
      l.r(x0 + 1, y + 1, 1, 2, pick(rnd, t.led)); y += n + 1;
    } else if (k < 0.9 && left > 8) { // 스위치 + 드리운 선
      a.slab(x0, y, iw, 5, c, 0.12); for (let x = x0 + 2; x < x0 + iw - 2; x += 3) { a.r(x, y + 2, 2, 2, t.slot); if (rnd() > 0.55) l.px(x, y + 1, pick(rnd, t.led)); }
      if (o.cables !== false) for (let x = x0 + 3; x < x0 + iw - 3; x += 3) { const m = 3 + Math.floor(rnd() * 8);
        a.r(x, y + 4, 1, Math.min(m, bottom - y - 4), pick(rnd, t.wire)); } y += 6 + (rnd() > 0.5 ? 3 : 0);
    } else { const n = Math.min(left, 6); a.r(x0, y, iw, n, shade(t.face, 0.6)); y += n + 1; } // 빈 칸
  }
  a.r(0, h - 3, w, 3, shade(f, 0.45)).r(2, h - 1, 4, 1, t.slot).r(w - 6, h - 1, 4, 1, t.slot);
  if (o.door) a.r(w - 5, Math.floor(h * 0.42), 2, 12, lite(f, 0.3)).r(w - 4, Math.floor(h * 0.42) + 1, 1, 11, shade(f, 0.3)); // 문 손잡이
  return [a, l];
}
/** 막힌 랙 (엄폐물): 앞면은 칸에 꼭 맞는다 */
export function rackColumn(c: DressCtx, b: SolidBox, t: RackTone, glow = 0.1, lipGlow = 0.2) {
  const W = Math.round(b.w / dot(SOLID_Z)), H = Math.round(b.h / dot(SOLID_Z)), [a, l] = rackArt(W, H, t, c.rnd, { cables: true });
  body(c, b, { c: shade(t.frame, 0.25), rough: 0.6, metal: 0.4 }); face(c, b, stick(c, a), { glow, metal: 0.2, rough: 0.55 }, SOLID_Z);
  face(c, b, stick(c, l), { glow: 2.1, blink: 3.3 }, SOLID_Z + 0.4);
  // 옆판: 환기 살과 손잡이
  const s = paint(c, 30, H, i => { const f = shade(t.frame, 0.12); i.r(0, 0, 30, H, f).r(0, 0, 30, 1, lite(f, 0.3)).r(0, 0, 1, H, lite(f, 0.2))
    .r(29, 0, 1, H, lite(f, 0.2)); for (let y = 6; y < H - 6; y += 3) if ((y / 3 | 0) % 8 < 5) i.r(5, y, 20, 1, shade(f, 0.5)); i.r(2, H - 4, 26, 1, shade(f, 0.4)); });
  for (const d of [-1, 1] as const) flank(c, s, b.cx + d * (b.w / 2 + 0.15), b.y0, -84, SOLID_Z - 0.3, b.h, d, { glow: glow * 0.5 });
  // 위: 살짝 올라온 전선 다발
  for (let k = 0; k < 4; k++) { const x = b.x0 + 6 + k * 6.5; c.kit.rod([x, b.y0 + b.h - 2, -40 - k * 6], [x + (c.rnd() - 0.5) * 5, b.y0 + b.h + 8 + c.rnd() * 8, -74],
    1.5, { c: pick(c.rnd, t.wire), rough: 0.7 }, 5); }
  lip(c, b, lipGlow);
}

/** 뒤쪽에 늘어선 랙 한 줄 (막히지 않는다). x0 ~ x1 을 n 대로 채운다. z = 앞면 */
export function rackRow(c: DressCtx, x0: number, x1: number, h: number, z: number, t: RackTone, o: { glow?: number; led?: number; tint?: string; calm?: number;
  variants?: Spr[][]; each?: number } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / (o.each ?? 50))), w = (x1 - x0) / n, W = Math.round(w / dot(z)), H = Math.round(h / dot(z)), v = o.variants ?? [];
  if (!v.length) for (let i = 0; i < 3; i++) { const [a, l] = rackArt(W, H, t, c.rnd, { door: i === 1 ? 1 : 0, calm: o.calm }); v.push([stick(c, a), stick(c, l)]); }
  for (let i = 0; i < n; i++) { const s = v[Math.floor(c.rnd() * 97) % v.length], x = x0 + w * (i + 0.5);
    put(c, s[0], x, c.floorY, z, { w, h, glow: o.glow ?? 0.04, tint: o.tint, cell: 24 });
  put(c, s[1], x, c.floorY, z + 0.4, { w, h, glow: o.led ?? 1.3, blink: 1.5 + c.rnd() * 3 }); }
  c.kit.box(x1 - x0, 3, z + 118, (x0 + x1) / 2, c.floorY + h - 1.5, (z - 118) / 2, { c: shade(t.frame, 0.3), rough: 0.7 });
  const side: Mat = { c: shade(t.frame, 0.3), rough: 0.7, metal: 0.2 };
  for (const [x, d] of [[x0, -1], [x1, 1]] as const) c.kit.slab(1.2, h, z + 118, x + d * 0.6, c.floorY + h / 2, (z - 118) / 2, side, 24);
  return v;
}

/** 벽 너머로 깊이 들어가는 랙 통로. 뒷벽의 창(열린 자리) 뒤에 세운다: 걸을 때 안쪽이 따라 돌아 보인다 */
export function aisle(c: DressCtx, cx: number, w: number, h: number, kind: 'cold' | 'hot', o: { depth?: number; power?: number; light?: string } = {}) {
  const cold = kind === 'cold', t = cold ? COLD : HOT, D = o.depth ?? 520, z0 = -119, z1 = z0 - D, y0 = c.floorY, n = Math.round(D / 52),
    light = o.light ?? (cold ? '#74c7ec' : '#ff9e64');
  const H = 122, wall = paint(c, 24, H, i => {
    i.r(0, 0, 24, H, shade(t.face, 0.28));
    for (let k = 0; k < 2; k++) { const x = k * 12; i.r(x, 0, 12, 5, shade(t.frame, 0.2)).r(x, 5, 2, H, t.frame);
      for (let y = 8; y < H - 6; y += 6) { const f = mix(t.face, shade(t.face, 0.6), c.rnd()); i.r(x + 2, y, 10, 5, f).r(x + 2, y, 10, 1, lite(f, 0.16))
      .r(x + 5, y + 2, 7, 2, t.slot); } }
    i.r(0, H - 5, 24, 5, t.slot);
  }), leds = paint(c, 24, H,
    i => { for (let k = 0; k < 2; k++) { i.r(k * 12 + 2, 2, 10, 1, t.bar);
    for (let y = 8; y < H - 6; y += 6) { const r = c.rnd(); if (r > 0.25) i.r(k * 12 + 2, y + 2, r > 0.8 ? 8 : 3, 1, pick(c.rnd, t.led)); } } });
  for (const s of [-1, 1] as const) for (let k = 0; k < n; k++) {
    const a = z0 - (k + 1) * (D / n), b = z0 - k * (D / n), x = cx + s * w / 2, near = 1 - k / n, g = 0.2 + 0.3 * near;
    flank(c, wall, x, y0, a, b, h, s === 1 ? -1 : 1, { glow: g, tint: cold ? '#a8dcf0' : '#f0b8a0' });
    flank(c, leds, x - s * 0.4, y0, a, b, h, s === 1 ? -1 : 1, { glow: 1.5 * (0.4 + 0.6 * near), blink: 0.8 + c.rnd() * 2 });
  }
  const floor: Mat = { c: cold ? '#17303e' : '#3a211c', rough: 0.7, glow: 0.35 }; c.kit.plane(w, D, cx, y0, (z0 + z1) / 2, floor, 0, { rx: -Math.PI / 2 });
  // 바닥의 구멍 난 판에서 찬 바람(빛)이 올라온다 · 천장의 긴 등
  for (let k = 0; k < n; k++) c.kit.plane(w * 0.46, D / n * 0.62, cx, y0 + 0.4, z0 - (k + 0.5) * (D / n),
    { c: light, glow: (cold ? 0.62 : 0.34) * (0.5 + 0.5 * (1 - k / n)) }, 0, { rx: -Math.PI / 2 });
  c.kit.plane(w, D, cx, y0 + h, (z0 + z1) / 2, { c: '#0a1018', rough: 1 }, 0, { rx: Math.PI / 2 });
  for (let k = 0; k < n; k += 2) c.kit.box(w * 0.3, 1.6, D / n * 0.9, cx, y0 + h - 1.4, z0 - (k + 0.5) * (D / n), { c: light, glow: 1.3 });
  // 막다른 곳: 환기구 (찬 쪽은 옅은 하늘빛, 더운 쪽은 붉게 단 팬)
  const end = paint(c, 40, 80,
    i => { i.r(0, 0, 40, 80, shade(light, 0.62)); if (cold) { for (let y = 4; y < 76; y += 4) i.r(3, y, 34, 2, shade(light, 0.3)); i.r(12, 22, 16, 58, shade(light, 0.75))
    .r(14, 25, 12, 20, lite(light, 0.3)); } else for (let k = 0; k < 2; k++) { const yy = 20 + k * 38; i.disc(20, yy, 17, shade(light, 0.8))
    .disc(20, yy, 15, shade(light, 0.35)); for (let a = 0; a < 6; a++) i.line(20, yy, 20 + Math.cos(a * 1.047) * 14, yy + Math.sin(a * 1.047) * 14, shade(light, 0.85),
    3); i.disc(20, yy, 4, light); } });
  put(c, end, cx, y0, z1 + 1, { w, h, glow: 0.85 });
  // 통로 안의 옅은 안개와, 방 쪽으로 새는 빛
  for (const [z, k] of [[z0 - 8, 0.1], [z0 - D * 0.3, 0.12], [z0 - D * 0.65, 0.16]] as const) halo(c.glow, cx, y0 + h * 0.42, z, w * 1.5, h * 1.25, light, k);
  halo(c.glow, cx, y0 + 26, -58, w * 3, 150, light, cold ? 0.13 : 0.15); halo(c.glow, cx, y0 + 1, -58, w * 2.4, 34, light, 0.2);
  c.light({ x: cx, y: y0 + h * 0.5, z: -112, color: light, power: o.power ?? (cold ? 2.0 : 2.3), radius: 330, group: 'on', size: w * 0.8, dir: [0, -0.25, 1], cone: 0 });
}

/** 전선 받침대: 사다리 모양 쟁반에 굵은 다발. 뒤쪽 장식 (z ≤ -50) */
export function tray(c: DressCtx, x0: number, x1: number, y: number, z: number, wires: readonly string[], o: { hang?: number; drop?: [number, number][] } = {}) {
  const k = c.kit, st: Mat = { c: '#33475a', rough: 0.6, metal: 0.5 }, w = x1 - x0, cx = (x0 + x1) / 2;
  k.box(w, 5, 2.4, cx, y, z + 12, st).box(w, 5, 2.4, cx, y, z - 12, st); for (let x = x0 + 8; x < x1; x += 26) k.box(3, 2, 24, x, y - 2, z, st);
  wires.forEach((col, i) => k.box(w, 3.6, 3.4, cx, y + 1.5 + (i % 2) * 3, z + 9 - i * 4, { c: col, rough: 0.75 }));
  for (let x = x0 + 40; x < x1; x += 150) k.box(2, c.ceilY - y, 2, x, (c.ceilY + y) / 2, z + 12, st).box(2, c.ceilY - y, 2, x, (c.ceilY + y) / 2, z - 12, st);
  for (const [x, yy] of o.drop ?? []) for (let i = 0; i < 4; i++) { const xx = x + i * 4.4 - 7;
    k.box(2.8, y - yy, 2.8, xx, (y + yy) / 2, z + 13.5 - (i % 2) * 3, { c: wires[i % wires.length], rough: 0.75 }); }
}

/** 철망 다리 (막힌 발판): 앞은 ㄷ자 보 + 전선 받침. 뒤는 천장에 매단 봉으로 받친다 */
export function catwalk(c: DressCtx, b: SolidBox, o: { tone?: string; wires?: readonly string[]; led?: string; tag?: string; rods?: boolean; lipGlow?: number } = {}) {
  const f = o.tone ?? '#5d7488', W = Math.round(b.w / dot(SOLID_Z)), H = 24, wires = o.wires ?? ['#2f6f94', '#4a5f9a', '#2b7f8f', '#8a5a3c'], y1 = b.y0 + b.h;
  const s = paint(c, W, H, i => {
    i.r(0, 0, W, H, '#0c141d').slab(0, 1, W, 6, f, 0.2).r(0, 4, W, 1, shade(f, 0.35)).r(0, 7, W, 1, '#070c13');
    wires.forEach((w, k) => { const y = 9 + k * 3; i.r(0, y, W, 3, w).r(0, y, W, 1, lite(w, 0.18)).r(0, y + 2, W, 1, shade(w, 0.5)); });
    for (let x = 4; x < W - 5; x += 12) i.r(x, 9, 2, 12, shade(f, 0.42)).r(x, 9, 1, 12, shade(f, 0.12));
    for (let x = 0; x < W; x += 48) { const xx = Math.min(x, W - 5); i.slab(xx, 1, 5, H - 2, f, 0.22).px(xx + 2, 3, shade(f, 0.6)).px(xx + 2, H - 5, shade(f, 0.6)); }
    i.slab(0, H - 3, W, 3, f, 0.2);
    if (o.tag) { const w = Ink.width(o.tag, 'S') + 6; i.slab(8, 9, w, 11, '#a9c2d2', 0.2).text(o.tag, 11, 10, '#101a26', 'S'); }
  });
  face(c, b, s, { glow: 0.06, rough: 0.6, metal: 0.2 });
  const st: Mat = { c: shade(f, 0.35), rough: 0.6, metal: 0.4 }, d = SOLID_Z - 0.5 + 118, mz = -118 + d / 2;
  c.kit.slab(b.w, 2.5, d, b.cx, y1 - 1.4, mz, { c: shade(f, 0.55), rough: 0.6, metal: 0.4 }, 20)
    .slab(b.w - 1, b.h - 4, 40, b.cx, b.cy - 1, -8, { c: '#0c141d', rough: 0.9 }, 20);
  const g = paint(c, 24, 12, i => { i.r(0, 0, 24, 12, shade(f, 0.62)); for (let x = 0; x < 24; x += 4) i.r(x, 0, 2, 12, shade(f, 0.2)); i.r(0, 0, 24, 2, shade(f, 0.1));
    });
  for (let x = b.x0; x < b.x0 + b.w - 1; x += 32) put(c, g, x + 16, y1 + 0.1, mz, { w: 32, h: d, rx: -Math.PI / 2, ay: 0.5, cell: 32, glow: 0.03 });
  for (const x of [b.x0 + 1, b.x0 + b.w - 1]) c.kit.box(2, 9, d, x, y1 - 5, mz, st);
  if (o.rods !== false) for (let x = b.x0 + 14; x < b.x0 + b.w; x += Math.max(60, (b.w - 28) / Math.max(1, Math.round(b.w / 130)))) c.kit.box(2.6, c.ceilY - y1, 2.6, x,
    (c.ceilY + y1) / 2, -70, st).box(8, 3, 8, x, y1 + 1.5, -70, st);
  if (o.led) { c.kit.box(b.w - 8, 1.6, 2, b.cx, b.y0 - 0.6, 4, { c: o.led, glow: 1.5 });
    c.light({ x: b.cx, y: b.y0 - 4, z: 0, color: o.led, power: 0.7, radius: 150, group: 'on', size: b.w * 0.8, dir: [0, -1, -0.3], cone: 0 }); }
  lip(c, b, o.lipGlow ?? 0.22);
}

/** 굵은 관: 이음매 고리가 있는 가로 배관 (뒤쪽 장식) */
export function duct(c: DressCtx, x0: number, x1: number, y: number, z: number, r: number, col: string, o: { rib?: number; hang?: boolean } = {}) {
  c.kit.cyl(r, r, x1 - x0, (x0 + x1) / 2, y, z, { c: col, rough: 0.55, metal: 0.45 }, { rz: Math.PI / 2, seg: 12 });
  for (let x = x0 + 12; x < x1; x += o.rib ?? 64) c.kit.cyl(r + 1.6, r + 1.6, 4, x, y, z, { c: lite(col, 0.1), rough: 0.5, metal: 0.5 }, { rz: Math.PI / 2, seg: 12 });
  if (o.hang) for (let x = x0 + 44; x < x1; x += 128) c.kit.box(2, c.ceilY - y, 2, x, (c.ceilY + y) / 2, z, { c: shade(col, 0.4), rough: 0.7 });
}

/** 매단 표지판: 어두운 판에 빛나는 글자. icon 은 글자 격자 */
export function hangSign(c: DressCtx, x: number, y: number, z: number, text: string, col: string, o: { bg?: string; glow?: number; f?: 'S' | 'M' | 'B'; pole?: boolean;
  icon?: readonly string[] } = {}) {
  const f = o.f ?? 'M', iw = o.icon ? o.icon[0].length + 4 : 0, w = Ink.width(text, f) + 10 + iw, h = f === 'S' ? 12 : 17, bg = o.bg ?? '#14202b';
  const s = paint(c, w, h, i => i.slab(0, 0, w, h, bg, 0.2)),
    t = paint(c, w, h, i => { if (o.icon) i.art(o.icon, 4, Math.floor((h - o.icon.length) / 2), { '#': col }); i.text(text, 5 + iw, f === 'S' ? 1 : 1, col, f); });
  const { w: pw, h: ph } = put(c, s, x, y, z, { glow: 0.12 }); put(c, t, x, y, z + 0.4, { glow: o.glow ?? 1.1 });
  if (o.pole !== false) for (const k of [-0.36, 0.36]) c.kit.box(1.8, c.ceilY - y - ph, 1.8, x + pw * k, (c.ceilY + y + ph) / 2, z - 1.4, { c: '#2a3a4a', rough: 0.7 });
  halo(c.glow, x, y + ph / 2, z + 2, pw * 1.7, ph * 3, col, 0.1);
}
export const FLAKE = ['...#...', '#..#..#', '.#.#.#.', '..###..', '.#.#.#.', '#..#..#', '...#...'],
  FLAME = ['...#...', '..##...', '..###..', '.####..', '.##.##.', '##...##', '.##.##.', '..###..'],
  BOLT = ['...##', '..##.', '.##..', '#####', '..##.', '.##..', '##...'], DOOR = ['######', '#....#', '#....#', '#...##', '#....#', '#....#', '######'],
  CLOCK = ['..###..', '.#.#.#.', '#..#..#', '#..##.#', '#.....#', '.#...#.', '..###..'];

/** 접이식 사다리 (뒤쪽 장식) */
export function ladder(c: DressCtx, x: number, z: number, col = '#5b6f7e') {
  const s = paint(c, 34, 74, i => {
    for (const [a, b, k] of [[12, 1, 0.45], [20, 33, 0.55]] as const) i.line(a, 2, b, 73, shade(col, k), 2);
    for (const [a, b] of [[10, 0], [18, 20]] as const) i.line(a, 2, b, 73, col, 2);
    for (let y = 10; y < 70; y += 9) { const u = (y - 2) / 71; i.slab(Math.round(10 - 10 * u), y, Math.round(9 + 11 * u) + 2, 2, lite(col, 0.12)); }
    i.slab(8, 0, 14, 3, lite(col, 0.2));
  });
  put(c, s, x, c.floorY, z);
}
/** 더운 바람을 뽑아 올리는 굴뚝: 주황으로 단 살창 */
export function chimney(c: DressCtx, x: number, y0: number, y1: number, w: number, z: number, light = '#ff9e64') {
  const W = Math.round(w / dot(z)), H = Math.round((y1 - y0) / dot(z)),
    s = paint(c, W, H, i => { i.slab(0, 0, W, H, '#4b3f48', 0.2).dent(3, 4, W - 6, H - 8, '#1a0f12', 0.2);
    for (const x of [2, W - 4]) for (const y of [2, H - 4]) i.r(x, y, 2, 1, '#2a2430'); });
  const g = paint(c, W, H,
    i => { for (let y = 6; y < H - 6; y += 4) { const u = y / H; i.r(5, y, W - 10, 2, mix('#7a3420', '#ff9e64', u)); i.r(5, y, W - 10, 1, mix('#a04a28', '#ffc890', u));
    } });
  put(c, s, x, y0, z, { w, h: y1 - y0, glow: 0.05 }); put(c, g, x, y0, z + 0.4, { w, h: y1 - y0, glow: 0.75 });
  c.kit.box(w, y1 - y0, z + 117, x, (y0 + y1) / 2, (z - 117) / 2 - 0.5, { c: '#2c2630', rough: 0.7 });
  halo(c.glow, x, (y0 + y1) / 2 - 10, z + 4, w * 2.2, (y1 - y0) * 2.4, light, 0.12);
  c.light({ x, y: y0 - 2, z: z + 10, color: light, power: 1.1, radius: 230, group: 'on', size: w * 0.7, dir: [0, -0.8, 0.6], cone: 0 });
}
/** 벽에 칠한 큰 층 번호 */
export function floorNo(c: DressCtx, t: string, x: number, y: number, col: string) { const w = Ink.width(t, 'B', 5),
  s = paint(c, w, 56, i => i.text(t, 0, -10, col, 'B', 5)); put(c, s, x, y, -117, {}); }
/** 비상구 등: 초록은 목표(문)의 색이라 작고 흐리게 */
export function exitSign(c: DressCtx, x: number, y: number, z = -96) {
  const s = paint(c, 30, 15, i => i.slab(0, 0, 30, 15, '#1a3a34', 0.2)), q = { '#': '#9ad8bc' };
  const g = paint(c, 30, 15,
    i => i.art(['......##...', '......##...', '..#####....', '.#..##.#...', '...###..#..', '..##.......', '.##.##.....', '#....##....', '......#....', '......##...'], 4,
    2, q).art(['...#..', '...##.', '######', '######', '...##.', '...#..'], 19, 4, q));
  put(c, s, x, y, z, { glow: 0.5 }); put(c, g, x, y, z + 0.4, { glow: 0.9 }); halo(c.glow, x, y + 8, z + 4, 80, 60, '#6fb898', 0.12);
}
