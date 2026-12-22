// 함께 쓰는 소품: 의자 · 화분 · 포스터 · 배관 …. 모두 (x, 바닥 y, z) 에 놓는다.
// 뒤쪽(z −110 ~ −50)에 놓는 것이 원칙이다: 막히지 않는 물건이 앞에 나오면 엄폐물로 헷갈린다. 밝은 윗모서리는 막힌 것에만 쓴다.
import * as THREE from 'three';
import type { Mat } from '../kit.ts';
import type { AtlasRect } from '../kit.ts';
import { BACK_Z, type DressCtx } from './types.ts';
import { halo, screenArt } from './shell.ts';

export const STEEL: Mat = { c: '#2a2d40', rough: 0.4, metal: 0.75 }, DARK: Mat = { c: '#171925', rough: 0.6 }, PAPER: Mat = { c: '#dcd8c8', rough: 0.95 };

/** 사무용 의자. ry 로 돌린다. fallen 이면 넘어져 있다 */
export function chair(c: DressCtx, x: number, y: number, z: number, ry = 0, color = '#363c58', fallen = false) {
  c.kit.at(x, y + (fallen ? 9 : 0), z, () => {
    const k = c.kit, f: Mat = { c: color, rough: 0.92 };
    k.box(17, 3.4, 16, 0, 16, 0, f, { r: 1.5 }).box(16, 19, 2.6, 0, 29, -8, f, { r: 1.2, rx: -0.12 }).cyl(1.2, 1.2, 9, 0, 10, 0, STEEL, { seg: 8 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.rod([0, 5, 0], [Math.cos(a) * 9, 2.6, Math.sin(a) * 9], 1, STEEL, 5).sphere(1.6, Math.cos(a) * 9, 1.6, Math.sin(a) * 9, DARK, { seg: 6 }); }
    for (const s of [-1, 1]) k.box(1.6, 8, 1.6, s * 8.5, 20, -1, STEEL).box(2.4, 1.6, 10, s * 8.5, 24.4, 0, DARK, { r: 0.6 });
  }, fallen ? { ry, rz: 1.5 } : { ry });
}
/** 화분. h = 잎까지의 키 */
export function plant(c: DressCtx, x: number, y: number, z: number, h = 46, leaf = '#3f6b52') {
  const k = c.kit; k.lathe([[0, 0], [6, 0], [8.5, 14], [9.2, 14.5], [8, 15], [0, 13.5]], x, y, z, { c: '#c9c3b8', rough: 0.6 });
  for (let i = 0; i < 11; i++) {
    const a = c.rnd() * 6.28, r = 5 + c.rnd() * 11, hh = h * (0.55 + c.rnd() * 0.45), tx = Math.cos(a) * r, tz = Math.sin(a) * r * 0.7;
    k.rod([x, y + 13, z], [x + tx * 0.6, y + hh * 0.8, z + tz * 0.6], 0.5, { c: '#4a5a3a', rough: 0.9 }, 4);
    k.add(new THREE.SphereGeometry(1, 7, 5), { c: leaf, rough: 0.7 }, x + tx, y + hh, z + tz, { s: [6 + c.rnd() * 3, 1.2, 3.4], ry: -a, rz: -0.5 + c.rnd() * 0.5 });
  }
}
/** 벽에 붙인 그림 · 포스터 · 쪽지. draw 는 점 하나 = 캔버스 1픽셀 (w × 0.75, h × 0.75). 아주 작으니 글자 대신 굵은 덩어리 · 기호로 그린다 */
export function poster(c: DressCtx, x: number, y: number, w: number, h: number, draw: (q: CanvasRenderingContext2D, w: number, h: number) => void, o: { glow?: number; frame?: boolean; rz?: number; z?: number; px?: number } = {}): AtlasRect {
  const uv = c.atlas.draw(Math.max(1, Math.round(w * (o.px ?? 0.75))), Math.max(1, Math.round(h * (o.px ?? 0.75))), draw), z = o.z ?? BACK_Z + 1.4;
  if (o.frame) c.kit.box(w + 4, h + 4, 2.4, x, y, z, STEEL, { r: 0.8, rz: o.rz });
  c.sign.decal(uv, w, h, x, y, z + (o.frame ? 1.5 : 0.2), o.glow ?? 0, { rz: o.rz }); return uv;
}
/** 글자 한 줄~여러 줄을 가운데에 쓰는 그림 (poster 의 draw 로 쓴다) */
export const lines = (text: string[], fg: string, bg: string, size = 0.3, font = 'bold') => (q: CanvasRenderingContext2D, w: number, h: number) => {
  q.fillStyle = bg; q.fillRect(0, 0, w, h); q.fillStyle = fg; q.textAlign = 'center'; q.textBaseline = 'middle';
  text.forEach((t, i) => { let s = Math.floor(h * size); do { q.font = `${font} ${s}px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif`; s--; } while (q.measureText(t).width > w * 0.9 && s > 5); q.fillText(t, w / 2, h * ((i + 0.5) / text.length)); });
};
/** 비상구 등 (초록은 '문 = 목표' 색이라 흐리게) */
export function exitSign(c: DressCtx, x: number, y: number, z = BACK_Z + 4) {
  poster(c, x, y, 26, 11, lines(['비상구 ▶'], '#eafff0', '#1f7a4a', 0.6), { glow: 0.9, frame: true, z });
  halo(c.glow, x, y, z + 6, 60, 40, '#a6e3a1', 0.12);
}
/** 벽걸이 시계 (시 · 분) */
export function clock(c: DressCtx, x: number, y: number, hour: number, min: number, r = 13) {
  poster(c, x, y, r * 2, r * 2, (q, w) => {
    const m = w / 2; q.fillStyle = '#22243a'; q.beginPath(); q.arc(m, m, m, 0, 7); q.fill(); q.fillStyle = '#e8e6da'; q.beginPath(); q.arc(m, m, m * 0.88, 0, 7); q.fill();
    q.strokeStyle = '#22243a'; q.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; q.lineWidth = m * 0.05; q.beginPath(); q.moveTo(m + Math.sin(a) * m * 0.72, m - Math.cos(a) * m * 0.72); q.lineTo(m + Math.sin(a) * m * 0.8, m - Math.cos(a) * m * 0.8); q.stroke(); }
    const hand = (a: number, l: number, t: number, col: string) => { q.strokeStyle = col; q.lineWidth = m * t; q.beginPath(); q.moveTo(m, m); q.lineTo(m + Math.sin(a) * m * l, m - Math.cos(a) * m * l); q.stroke(); };
    hand(((hour % 12) + min / 60) * Math.PI / 6, 0.45, 0.1, '#22243a'); hand(min * Math.PI / 30, 0.68, 0.07, '#22243a'); hand(1, 0.7, 0.03, '#c9516f');
  });
}
/** 벽을 따라 가는 배관 · 전선관 (점들을 잇는다) */
export function pipe(c: DressCtx, pts: [number, number, number][], r = 3, m: Mat = { c: '#6a7088', rough: 0.45, metal: 0.7 }) {
  for (let i = 1; i < pts.length; i++) c.kit.rod(pts[i - 1], pts[i], r, m, 9);
  for (const p of pts) c.kit.sphere(r * 1.25, p[0], p[1], p[2], m, { seg: 8 });
}
/** 늘어진 전선 */
export function cable(c: DressCtx, a: [number, number, number], b: [number, number, number], sag = 14, r = 0.7, m: Mat = { c: '#15161f', rough: 0.7 }) {
  c.kit.tube([a, [(a[0] * 3 + b[0]) / 4, (a[1] * 3 + b[1]) / 4 - sag * 0.75, (a[2] * 3 + b[2]) / 4], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2], [(a[0] + b[0] * 3) / 4, (a[1] + b[1] * 3) / 4 - sag * 0.75, (a[2] + b[2] * 3) / 4], b], r, m, 4, 14);
}
/** 소화기 */
export function extinguisher(c: DressCtx, x: number, y: number, z = BACK_Z + 10) { c.kit.capsule(3.6, 13, x, y + 10, z, { c: '#a02c3c', rough: 0.3, metal: 0.2 }).cyl(1.4, 1.8, 4, x, y + 21, z, STEEL).box(6, 1.6, 2, x + 1, y + 23.5, z, DARK, { r: 0.4 }).box(4.6, 4, 7.4, x, y + 11, z, { c: '#e6e2d4', rough: 0.8 }, { r: 1 }); }
/** 종이 상자 */
export function carton(c: DressCtx, x: number, y: number, z: number, w = 20, h = 15, d = 16, ry = 0, color = '#a07c52') { c.kit.at(x, y, z, () => { c.kit.box(w, h, d, 0, h / 2, 0, { c: color, rough: 0.92 }, { r: 0.6 }).box(w * 0.18, h + 0.4, d + 0.4, 0, h / 2, 0, { c: '#c9ab7a', rough: 0.6 }); }, { ry }); }
/** 휴지통 */
export function bin(c: DressCtx, x: number, y: number, z: number, color = '#2c3046') { c.kit.lathe([[0, 0], [5.5, 0], [7.2, 17], [7.8, 17.6], [6.8, 17.2], [5, 1.4], [0, 1.4]], x, y, z, { c: color, rough: 0.6 }); for (let i = 0; i < 4; i++) c.kit.sphere(2.4, x + (c.rnd() - 0.5) * 7, y + 16 + c.rnd() * 3, z + (c.rnd() - 0.5) * 7, PAPER, { seg: 5 }); }
/** 바닥에 흩어진 종이 */
export function papers(c: DressCtx, x0: number, x1: number, y: number, n: number, z0 = -100, z1 = 50) { for (let i = 0; i < n; i++) c.kit.box(6.4, 0.25, 8.8, x0 + c.rnd() * (x1 - x0), y + 0.25 + i * 0.012, z0 + c.rnd() * (z1 - z0), { c: c.rnd() > 0.2 ? '#cfcbbd' : '#e8d98a', rough: 0.95 }, { ry: c.rnd() * 6.28 }); }
/** 벽걸이 화면. draw 가 없으면 코드 · 그래프가 뜬다. 빛도 함께 낸다 */
export function wallScreen(c: DressCtx, x: number, y: number, w: number, h: number, color = '#89b4fa', draw?: (q: CanvasRenderingContext2D, w: number, h: number) => void, power = 1) {
  c.kit.box(w + 5, h + 5, 5, x, y, BACK_Z + 3.5, DARK, { r: 1.2 });
  poster(c, x, y, w, h, draw ?? ((q, a, b) => screenArt(q, a, b, color, Math.floor(c.rnd() * 3), c.rnd)), { glow: 1.25, z: BACK_Z + 6.2 });
  halo(c.glow, x, y, BACK_Z + 8, w * 1.9, h * 2.1, color, 0.1 * power);
  c.light({ x, y, z: BACK_Z + 14, color, power: 1.1 * power, radius: 130 + w * 1.2, group: 'on', size: w * 0.7, dir: [0, -0.25, 1], cone: 0 });
}
/** 화이트보드. draw 로 낙서를 그린다 */
export function whiteboard(c: DressCtx, x: number, y: number, w: number, h: number, draw: (q: CanvasRenderingContext2D, w: number, h: number) => void) {
  c.kit.box(w + 4, h + 4, 3, x, y, BACK_Z + 2, { c: '#9aa0b8', rough: 0.35, metal: 0.7 }, { r: 0.8 }).box(w * 0.7, 1.6, 5, x, y - h / 2 - 2.5, BACK_Z + 4, STEEL);
  for (let i = 0; i < 3; i++) c.kit.cyl(0.8, 0.8, 7, x - w * 0.2 + i * 9, y - h / 2 - 1, BACK_Z + 5, { c: ['#c9516f', '#5a7fd6', '#2c2e40'][i], rough: 0.4 }, { rz: Math.PI / 2, seg: 6 });
  poster(c, x, y, w, h, (q, a, b) => { q.fillStyle = '#e4e6ee'; q.fillRect(0, 0, a, b); q.fillStyle = 'rgba(90,100,140,0.10)'; for (let i = 0; i < 7; i++) q.fillRect(c.rnd() * a, c.rnd() * b, 30 + c.rnd() * 60, 3 + c.rnd() * 6); draw(q, a, b); }, { z: BACK_Z + 3.7 });
}
