// 3막의 방이 함께 쓰는 도구: 점 그림을 벽 · 물건에 붙이기, 칸에 꼭 맞는 막힌 것, 창에서 드는 빛, 진짜 계단.
import * as THREE from 'three';
import type { Mat } from '../kit.ts';
import { Paint, dot, mix } from './act3-px.ts';
import { BACK_Z, type DressCtx, type SolidBox } from './types.ts';

/** 막힌 것의 앞면: 사람이 움직이는 면에 붙여야 보이는 자리와 막히는 자리가 똑같다 */
export const FACE = 1;
/** 뒷벽에 붙인 그림의 z */
export const WALL = BACK_Z + 1.2;
export const paint = (w: number, h: number, f: (p: Paint) => void) => { const p = new Paint(Math.round(w), Math.round(h)); f(p); return p; };
/** 깊이 z 에서 px 길이가 몇 점인가 */
export const dots = (px: number, z = BACK_Z) => Math.round(px / dot(z));

export interface ArtOpt { glow?: number; blink?: number; tint?: string; flip?: boolean; ry?: number; rx?: number; rz?: number; /** 세계 크기(px)를 직접 정한다 */ w?: number;
  h?: number; /** (x, y) 가 그림의 어디인가: 기본은 밑변의 가운데 */ mid?: boolean; rough?: number; metal?: number; cell?: number }
/** 점 그림을 판으로 세운다. 점 하나가 화면의 점 하나가 되도록 깊이에 맞춰 키운다. 잘게 나눠 빛이 고르게 번진다 */
export function art(c: DressCtx, p: Paint, x: number, y: number, z: number, o: ArtOpt = {}) {
  const u = dot(z), w = o.w ?? p.w * u, h = o.h ?? p.h * u, uv = c.atlas.draw(p.w, p.h, q => p.to(q));
  return stamp(c, uv, w, h, x, o.mid ? y : y + h / 2, z, o);
}
type Uv = { u0: number; v0: number; u1: number; v1: number };
export function stamp(c: DressCtx, uv: Uv, w: number, h: number, x: number, y: number, z: number, o: ArtOpt = {}) {
  const cell = o.cell ?? 24, g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(h / cell))),
    a = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) { const s = o.flip ? 1 - a.getX(i) : a.getX(i); a.setXY(i, uv.u0 + (uv.u1 - uv.u0) * s, uv.v0 + (uv.v1 - uv.v0) * a.getY(i)); }
  g.userData.uv = true;
  c.sign.add(g, { c: o.tint ?? '#ffffff', rough: o.rough ?? 0.8, metal: o.metal ?? 0, glow: o.glow ?? 0, blink: o.blink ?? 0 }, x, y, z, {
    rx: o.rx, ry: o.ry, rz: o.rz });
  return uv;
}
/** 같은 그림을 여러 곳에 */
export function arts(c: DressCtx, p: Paint, at: readonly [number, number, number, ArtOpt?][]) {
  const uv = c.atlas.draw(p.w, p.h, q => p.to(q));
  for (const [x, y, z, o] of at) { const u = dot(z), w = o?.w ?? p.w * u, h = o?.h ?? p.h * u; stamp(c, uv, w, h, x, o?.mid ? y : y + h / 2, z, o); }
}

/**
 * 막힌 것 하나를 칸에 꼭 맞게: 앞면은 점 그림, 윗면 · 옆면은 단색 상자. 그림은 한 칸에 24점.
 * 윗면이 밝은 것은 '밟을 수 있다 · 탄을 막는다'는 표시다.
 */
export function block(c: DressCtx, b: SolidBox, p: Paint, m: { top: Mat; side: Mat; z0?: number; glow?: number }) {
  const z0 = m.z0 ?? -64, d = FACE - z0, mz = (FACE + z0) / 2;
  c.kit.slab(b.w - 0.2, b.h - 0.6, d - 0.6, b.cx, b.cy - 0.3, mz - 0.3, m.side, 20).slab(b.w, 1.4, d, b.cx, b.y0 + b.h - 0.7, mz, m.top, 20);
  art(c, p, b.cx, b.y0, FACE + 0.2, { w: b.w, h: b.h, glow: m.glow, cell: 16 });
}
/** 막힌 것의 그림판 (칸 수 × 24점) */
export const face = (b: SolidBox, f: (p: Paint, w: number, h: number) => void) => paint(b.w * 0.75, b.h * 0.75, p => f(p, p.w, p.h));
/** 밝은 윗모서리 두 줄 + 왼쪽 밝고 오른쪽 어두운 테두리 */
export const bevel = (p: Paint, hi: string, lo: string, lip: string) => { p.r(0, 0, 1, p.h, hi).r(p.w - 1, 0, 1, p.h, lo).r(0, p.h - 1, p.w, 1, lo).r(0, 0, p.w, 1, lip)
  .r(0, 1, p.w, 1, mix(lip, hi, 0.6)); return p; };

/** 빛줄기: 창(위)에서 바닥(아래)으로 비스듬히. dx = 바닥에서 옆으로 밀린 만큼 */
export function shaft(c: DressCtx, x: number, yTop: number, w: number, yBot: number, dx: number, spread: number, z: number, color: string, power: number, blink = 0) {
  const n = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const t = j / n, u = i / n, ww = w * (1 + (spread - 1) * t);
    pos.push(x + dx * t + (u - 0.5) * ww, yTop + (yBot - yTop) * t, z); uv.push(u, 1 - t * 0.8); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.uv = true;
  c.glow.add(g, { c: color, rough: 1, glow: power, blink });
}
/** 바닥에 떨어진 네모난 빛 (창의 그림자 모양). x0 → x1 은 안쪽(벽)에서 앞쪽으로 밀린다 */
export function pool(c: DressCtx, x: number, y: number, w: number, z0: number, z1: number, dx: number, color: string, power: number, blink = 0) {
  const pos = [x - w / 2, y, z0, x + w / 2, y, z0, x + w / 2 + dx, y, z1, x - w / 2 + dx, y, z1], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.1, 1, 0.1, 1, 0.9, 0, 0.9], 2));
  g.setIndex([0, 3, 1, 1, 3, 2]); g.computeVertexNormals(); g.userData.uv = true;
  c.glow.add(g, { c: color, rough: 2, glow: power, blink });
}

/** 계단 한 줄: (x0, y0) 아래 끝 → (x1, y1) 위 끝. z 는 뒤쪽(−112 ~ −52). 막히지 않으므로 어둡게, 밝은 모서리 없이 */
export function flight(c: DressCtx, x0: number, y0: number, x1: number, y1: number, zc: number, m: { tread: Mat; riser: Mat; rail: Mat }, d = 30) {
  const n = Math.max(2, Math.round(Math.abs(y1 - y0) / 10.7)), dx = (x1 - x0) / n, dy = (y1 - y0) / n, k = c.kit, w = Math.abs(dx);
  for (let i = 0; i < n; i++) {
    const x = x0 + dx * (i + 0.5), y = y0 + dy * (i + 1);
    k.box(w + 1.5, 2.8, d, x, y - 1.4, zc, m.tread).box(w, Math.abs(dy) + 8, d - 2, x, y - 2.8 - (Math.abs(dy) + 8) / 2, zc - 1, m.riser);
  }
  // 옆판 · 난간
  const s = Math.sign(dx), z = zc + d / 2 + 1, len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
  k.box(len, 9, 2.6, (x0 + x1) / 2, (y0 + y1) / 2 - 6, z - 0.4, m.rail, { rz: a });
  for (const h of [36, 20]) k.rod([x0, y0 + h, z], [x1, y1 + h, z], h === 36 ? 1.7 : 0.9, m.rail, 6);
  for (let i = 0; i <= n; i += 3) k.rod([x0 + dx * i, y0 + dy * i, z], [x0 + dx * i, y0 + dy * i + 36, z], 1.1, m.rail, 5);
  k.rod([x1, y1, z], [x1 + s * 2, y1 + 36, z], 1.6, m.rail, 6);
}
/** 난간 (뒤쪽 장식) */
export function railing(c: DressCtx, x0: number, x1: number, y: number, z: number, h: number, m: Mat, gap = 32) {
  for (const t of [1, 0.55]) c.kit.rod([x0, y + h * t, z], [x1, y + h * t, z], t === 1 ? 1.6 : 1, m, 6);
  for (let x = x0; x <= x1 + 0.1; x += gap) c.kit.rod([x, y, z], [x, y + h, z], 1.3, m, 5);
}
/**
 * 전자 창문의 테두리: 창처럼 보이지만 벽시계를 따라 하늘을 그려 주는 화면이다.
 * 얇은 금속 테 안쪽에 화면 불빛이 한 줄 새고, 아래에 제조사 딱지와 전원 등이 있다.
 */
export function screenFrame(c: DressCtx, w: { x: number; y: number; w: number; h: number }, metal = '#4a5270', light = '#7f9cf0') {
  const F = c.floorY, cx = w.x + w.w / 2, cy = F + w.y + w.h / 2, z = BACK_Z + 2, m: Mat = { c: metal, rough: 0.45, metal: 0.35 }, g: Mat = {
    c: light, rough: 0.5, glow: 0.55 };
  for (const s of [-1, 1]) {
    c.kit.slab(5, w.h + 10, 4, cx + s * (w.w / 2 + 2.6), cy, z, m, 24).slab(w.w + 10, 5, 4, cx, cy + s * (w.h / 2 + 2.6), z, m, 24);
    c.kit.box(1.5, w.h, 1, cx + s * (w.w / 2 - 0.6), cy, z - 1, g).box(w.w, 1.5, 1, cx, cy + s * (w.h / 2 - 0.6), z - 1, g);
  }
  art(c, paint(19, 5, p => p.r(0, 0, 19, 5, '#1a1c2a').r(0, 0, 19, 1, '#5a6284').r(3, 2, 7, 1, '#8c94b4').r(14, 2, 2, 1, '#8ad0ff')), cx, F + w.y - 8, z + 2.4, {
    glow: 0.5 });
}
