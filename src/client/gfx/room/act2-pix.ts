// 2막의 그림 도구: 점 하나씩 그리는 종이(Ink)와, 그 그림을 방 안의 어느 깊이에든 "그림의 점 = 화면의 점" 크기로 세우는 put().
// 뒤로 멀수록 같은 점 수의 그림이 더 큰 자리를 덮는다. 그래서 배경의 소품도 캐릭터와 같은 굵기의 점으로 보인다.
import * as THREE from 'three';
import type { AtlasRect, Kit, Mat } from '../kit.ts';
import { P } from '../pixel.ts';
import { EYE } from '../engine.ts';
import { FONT, type FontName } from './act2-text.ts';
import { halo } from './shell.ts';
import { BACK_Z, SOLID_Z, type DressCtx, type SolidBox } from './types.ts';

const cache = new Map<string, number>();
/** '#rrggbb' → 그림판의 점 값 */
const ink = (c: string) => { let v = cache.get(c);
  if (v === undefined) { const n = parseInt(c.slice(1, 7), 16); v = (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; cache.set(c, v); } return v; };
const rgb = (c: string) => { const n = parseInt(c.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** 두 색 사이 (t = 0 이면 a) */
export const mix = (a: string, b: string, t: number) => { const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
/** 그늘: 어두워지면서 푸른 보라 쪽으로 옮긴다 */
export const shade = (c: string, t: number) => mix(c, '#0a0a20', t);
export const lite = (c: string, t: number) => mix(c, '#dff4ff', t);

/** 점 종이. (0, 0) 이 왼쪽 위. 칠하지 않은 곳은 비친다 */
export class Ink {
  readonly d: Uint32Array;
  constructor(readonly w: number, readonly h: number) { this.d = new Uint32Array(w * h); }
  px(x: number, y: number, c: string) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = ink(c); return this; }
  has(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[y * this.w + x] !== 0; }
  r(x: number, y: number, w: number, h: number, c: string) {
    const v = ink(c), x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)),
      y1 = Math.min(this.h, Math.round(y + h));
    for (let j = y0; j < y1; j++) this.d.fill(v, j * this.w + x0, Math.max(j * this.w + x0, j * this.w + x1)); return this;
  }
  /** 테두리만 */
  box(x: number, y: number, w: number, h: number, c: string) { return this.r(x, y, w, 1, c).r(x, y + h - 1, w, 1, c).r(x, y, 1, h, c).r(x + w - 1, y, 1, h, c); }
  /** 볼록한 판: 위 · 왼쪽은 밝게, 아래 · 오른쪽은 어둡게 */
  slab(x: number, y: number, w: number, h: number, c: string, k = 0.16) { return this.r(x, y, w, h, c).r(x, y, w, 1, lite(c, k)).r(x, y + h - 1, w, 1, shade(c, k * 2))
    .r(x + w - 1, y + 1, 1, h - 1, shade(c, k * 1.4)); }
  /** 오목한 판 */
  dent(x: number, y: number, w: number, h: number, c: string, k = 0.2) { return this.r(x, y, w, h, c).r(x, y, w, 1, shade(c, k * 2)).r(x, y, 1, h, shade(c, k * 1.4))
    .r(x, y + h - 1, w, 1, lite(c, k * 0.6)); }
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.r(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t, t, c); return this;
  }
  /** 채운 원 · 고리 (안쪽 반지름 r0) */
  disc(cx: number, cy: number, r: number, c: string, r0 = 0) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r;
    x++) { const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2; if (d <= r * r && d >= r0 * r0) this.px(x, y, c); } return this; }
  /** 여러 색을 위에서 아래로 단을 지어 칠한다. 단 사이는 바둑판 한 줄로 잇는다 */
  bands(x: number, y: number, w: number, h: number, cs: readonly string[], dither = true) {
    const n = cs.length, s = h / n;
    for (let i = 0; i < n; i++) this.r(x, y + i * s, w, s + 1, cs[i]);
    if (dither) for (let i = 1; i < n; i++) { const yy = Math.round(y + i * s); for (let a = 0; a < w; a++) { if ((a + yy) & 1) this.px(x + a, yy - 1, cs[i]);
      else this.px(x + a, yy, cs[i - 1]); } }
    return this;
  }
  /** 사선 줄무늬 (안전 띠) */
  hazard(x: number, y: number, w: number, h: number, a: string, b: string, p = 4) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j,
    ((i + j) / p | 0) & 1 ? a : b); return this; }
  /** 글자. s = 몇 배로 */
  text(str: string, x: number, y: number, c: string, f: FontName = 'M', s = 1) {
    for (const ch of str) {
      const g = FONT[f].g.get(ch); if (!g) { x += 4 * s; continue; }
      g.r.forEach((v, j) => { for (let i = 0; i < 12; i++) if (v >> i & 1) this.r(x + i * s, y + j * s, s, s, c); }); x += g.a * s;
    }
    return this;
  }
  static width(str: string, f: FontName = 'M', s = 1) { let w = 0; for (const ch of str) w += (FONT[f].g.get(ch)?.a ?? 4) * s; return w - s; }
  /** 글자 격자 그림 */
  art(rows: readonly string[], x: number, y: number, pal: Record<string, string>) {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.px(x + i, y + j, c); } });
    return this;
  }
}

/** 그림판에 옮긴 그림 */
export interface Spr { uv: AtlasRect; w: number; h: number }
let pad: HTMLCanvasElement | null = null;
/** 종이를 방의 그림판에 옮긴다 */
export function stick(c: DressCtx, i: Ink): Spr {
  pad ??= document.createElement('canvas'); pad.width = i.w; pad.height = i.h; const q = pad.getContext('2d')!;
  q.putImageData(new ImageData(new Uint8ClampedArray(i.d.buffer as ArrayBuffer), i.w, i.h), 0, 0);
  return { uv: c.atlas.draw(i.w, i.h, g => { g.drawImage(pad!, 0, 0); }), w: i.w, h: i.h };
}
export const paint = (c: DressCtx, w: number, h: number, f: (i: Ink) => void) => { const i = new Ink(w, h); f(i); return stick(c, i); };

/** 깊이 z 에서 화면의 점 하나가 덮는 크기 (px). 아주 조금 크게 잡아야 카메라가 움직여도 그림의 줄이 빠지지 않는다 */
export const dot = (z: number) => P * (EYE - z) / EYE * 1.012;
export interface Put {
  glow?: number; blink?: number; tint?: string;
  /** 붙이는 자리: 0 = 왼쪽 · 아래, 0.5 = 가운데, 1 = 오른쪽 · 위. 기본은 (가운데, 아래) */
  ax?: number; ay?: number;
  /** 크기를 직접 정한다 (px) */
  w?: number; h?: number;
  /** 그림의 일부만: 왼쪽 위 (x, y) 에서 w × h 점 */
  sub?: [number, number, number, number];
  flip?: boolean; cell?: number; rx?: number; ry?: number; rz?: number; rough?: number; metal?: number;
}
/** 그림을 (x, y, z) 에 세운다. 구운 빛이 번지도록 cell px 마다 나눈다 */
export function put(c: DressCtx, s: Spr, x: number, y: number, z: number, o: Put = {}) {
  const k = dot(z), [sx, sy, sw, sh] = o.sub ?? [0, 0, s.w, s.h], w = o.w ?? sw * k, h = o.h ?? sh * k, cell = o.cell ?? 28;
  const g = new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(h / cell))), a = g.attributes.uv as THREE.BufferAttribute;
  const du = (s.uv.u1 - s.uv.u0) / s.w, dv = (s.uv.v1 - s.uv.v0) / s.h, u0 = s.uv.u0 + sx * du, v1 = s.uv.v1 - sy * dv;
  for (let i = 0; i < a.count; i++) { const u = o.flip ? 1 - a.getX(i) : a.getX(i); a.setXY(i, u0 + u * sw * du, v1 - (1 - a.getY(i)) * sh * dv); }
  g.userData.uv = true;
  g.translate(w * (0.5 - (o.ax ?? 0.5)), h * (0.5 - (o.ay ?? 0)), 0);
  c.sign.add(g, { c: o.tint ?? '#ffffff', rough: o.rough ?? 0.85, metal: o.metal ?? 0, glow: o.glow ?? 0, blink: o.blink ?? 0 }, x, y, z,
    { rx: o.rx, ry: o.ry, rz: o.rz });
  return { w, h };
}
/** 막힌 것의 앞면에 딱 맞게 붙인다 (보이는 대로 막힌다) */
export const face = (c: DressCtx, b: SolidBox, s: Spr, o: Put = {}, z = SOLID_Z) => put(c, s, b.cx, b.y0, z, { w: b.w, h: b.h, cell: 16, ...o });
/** 옆면: s = -1 왼쪽, 1 오른쪽. z0 ~ z1 */
export function flank(c: DressCtx, spr: Spr, x: number, y: number, z0: number, z1: number, h: number, s: 1 | -1,
  o: Put = {}) { put(c, spr, x, y, (z0 + z1) / 2, { w: z1 - z0, h, ry: s * Math.PI / 2, cell: 24, ...o }); }
/** 바닥(또는 윗면)에 까는 그림. 위쪽이 뒤(z0)다 */
export function mat(c: DressCtx, spr: Spr, x: number, y: number, z0: number, z1: number, w: number,
  o: Put = {}) { put(c, spr, x, y, (z0 + z1) / 2, { w, h: z1 - z0, rx: -Math.PI / 2, ay: 0.5, cell: 24, ...o }); }

/** 더해지는 빛: 네 꼭짓점으로 만든 판 (비스듬한 빛줄기). 위(p0, p1) 가 밝고 아래(p3, p2) 로 옅어진다 */
export function shaft(k: Kit, p: [number, number, number][], c: string, power: number, blink = 0) {
  const n = 6, m = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [], [a, b, d, e] = p.map(q => new THREE.Vector3(...q)), t0 = new THREE.Vector3(),
    t1 = new THREE.Vector3();
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { t0.lerpVectors(a, b, i / n); t1.lerpVectors(e, d, i / n); t0.lerp(t1, j / m); pos.push(t0.x, t0.y, t0.z);
    uv.push(i / n, 1 - j / m); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.uv = true;
  k.add(g, { c, rough: 1, glow: power, blink });
}
/** 막힌 것의 밝은 윗모서리: 2막은 차가운 하늘빛. glow 는 어두운 방에서도 디딜 곳이 읽히게 하는 만큼만 */
export function lip(c: DressCtx, b: SolidBox, glow = 0.12, color = '#9fd0e6') { c.kit.box(b.w, 1.8, 2.4, b.cx, b.y0 + b.h - 0.9, SOLID_Z + 0.7,
  { c: color, rough: 0.4, metal: 0.3, glow }); }
/** 상자 몸통 (앞면은 그림이 덮는다). z0 = 뒤 */
export function body(c: DressCtx, b: SolidBox, m: Mat, z0 = -84) { const d = SOLID_Z - 0.4 - z0; c.kit.slab(b.w - 0.2, b.h - 0.2, d, b.cx, b.cy, z0 + d / 2, m, 16); }
/** 전자 창문에 뜨는 그림: 새벽의 도시. moon = 달의 자리 (점) */
export function nightCity(c: DressCtx, W: number, H: number, moon?: [number, number]): Spr {
  const rnd = c.rnd;
  return paint(c, W, H, i => {
    i.bands(0, 0, W, H * 0.9, ['#0a1030', '#0d163c', '#111e4c', '#17295e', '#1f3672', '#2b4683', '#3b5892']);
    for (let k = 0; k < W * H / 420; k++) { const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H * 0.5); i.px(x, y, rnd() > 0.7 ? '#dfe8ff' : '#6f86c4'); }
    if (moon) {
      const [mx, my] = moon; for (const [r, q] of [[33, '#16275c'], [25, '#203672'], [18, '#33508e']] as const) for (let y = -r - 2; y <= r + 2;
        y++) for (let x = -r - 2; x <= r + 2; x++) { const d = Math.hypot(x, y); if (d <= r || (d <= r + 2.5 && ((x + y) & 1))) i.px(mx + x, my + y, q); }
      i.disc(mx + 0.5, my + 0.5, 12, '#b9c9f0').disc(mx - 0.5, my - 0.5, 11, '#e8f0ff').disc(mx - 4, my - 3, 2.6, '#c6d4f6').disc(mx + 4, my + 3, 3.4, '#c0d0f4')
        .disc(mx - 3, my + 5, 1.8, '#ccd9f8').disc(mx + 3, my - 6, 1.6, '#ccd9f8');
    }
    for (let k = 0; k < W / 34; k++) { const x = Math.floor(rnd() * W) - 14, y = Math.floor(H * (0.1 + rnd() * 0.42)), l = 22 + Math.floor(rnd() * 26),
      q = y < H * 0.3 ? '#1b2d64' : '#2a4380', e = lite(q, 0.12); i.r(x + 6, y, l - 14, 1, e).r(x + 2, y + 1, l - 6, 1, q).r(x, y + 2, l, 2, q)
      .r(x + 5, y + 4, l - 16, 1, shade(q, 0.2)); }
    for (const [base, vary, q, win, bw] of [[0.44, 0.18, '#1b2c5c', 0.12, 9], [0.36, 0.24, '#111d42', 0.2, 13], [0.22, 0.22, '#080e24', 0.26, 18]] as const) {
      for (let x = -4; x < W;) {
        const w = bw + Math.floor(rnd() * bw), h = Math.floor(H * (base + rnd() * vary)), y = H - h, k = rnd();
        i.r(x, y, w - 1, h, q).r(x, y, 1, h, lite(q, 0.09)).r(x, y, w - 1, 1, lite(q, 0.12)); if (k > 0.72) i.r(x + 3, y - 4, w - 8, 4, q)
          .r(x + 3, y - 4, w - 8, 1, lite(q, 0.12)); if (k < 0.16) i.r(x + (w >> 1), y - 11, 1, 11, q).px(x + (w >> 1), y - 12, '#ffb066');
        // 켜진 창은 층마다 몰려 있다
        for (let yy = y + 4; yy < H - 2; yy += bw > 15 ? 5 : 4) { const on = rnd() < win * 2.2;
          for (let xx = x + 2; xx < x + w - 3; xx += bw > 15 ? 4 : 3) if (on ? rnd() < 0.55 : rnd() < win * 0.25) i.r(xx, yy, bw > 15 ? 2 : 1, 2,
          rnd() > 0.5 ? mix('#e8c890', q, bw > 15 ? 0.12 : 0.4) : mix('#8fb0f0', q, bw > 15 ? 0.1 : 0.35)); }
        x += w;
      }
    }
  });
}
/** 전자 창문: 벽시계에 맞춰 하늘을 그려 주는 화면. 희미한 가로줄과 얇은 빛 테두리가 진짜 창이 아님을 알린다. (x, y) = 왼쪽 아래 (바닥에서의 높이) */
export function eWindow(c: DressCtx, x: number, y: number, w: number, h: number, light: string, city: Spr,
  o: { sx?: number; shaft?: number; lean?: number; glow?: number; power?: number; bars?: number } = {}) {
  const cx = x + w / 2, y0 = c.floorY + y, z = BACK_Z + 5, zi = BACK_Z - 2.4, k = dot(zi), sw = Math.min(city.w, Math.floor(w / k)),
    sh = Math.min(city.h, Math.floor(h / k));
  put(c, city, cx, y0, zi, { w, h, sub: [o.sx ?? 0, 0, sw, sh], glow: o.glow ?? 0.8, cell: 60 });
  const n = o.bars ?? 2; for (let i = 1; i <= n; i++) c.kit.box(3.4, h, 3, x + w * i / (n + 1), y0 + h / 2, BACK_Z + 1, { c: '#1c2436', rough: 0.5 });
  c.kit.box(w, 3.4, 3, cx, y0 + h * 0.36, BACK_Z + 1, { c: '#1c2436', rough: 0.5 });
  for (let j = 3; j < h / k - 2; j += 4) c.glow.add(Object.assign(new THREE.PlaneGeometry(w - 4, k), { userData: { uv: true } }), { c: light, rough: 2, glow: 0.035 },
    cx, y0 + j * k, z);
  for (const s of [-1, 1]) c.kit.box(1.8, h, 1, cx + s * (w / 2 - 2), y0 + h / 2, z, { c: light, glow: 0.5 })
    .box(w - 2, 1.8, 1, cx, y0 + h / 2 + s * (h / 2 - 2), z, { c: light, glow: 0.5 });
  const L = o.lean ?? -46; if (o.shaft !== 0) shaft(c.glow, [[x + 6, y0 + h, z], [x + w - 6, y0 + h, z], [x + w + L + 14, c.floorY, 44], [x + L - 14, c.floorY, 44]],
    light, o.shaft ?? 0.1);
  halo(c.glow, cx, y0 + h / 2, z + 6, w * 2, h * 1.7, light, 0.035);
  c.light({ x: cx, y: y0 + h * 0.6, z: BACK_Z + 8, color: light, power: o.power ?? 1.5, radius: 330, group: 'on', size: w * 0.6, dir: [0, -0.35, 1], cone: 0 });
}
/** 창에서 든 빛이 바닥에 만든 칸 (n = 창살로 나뉜 수). lean = 앞으로 오며 옆으로 밀리는 만큼 */
export function pools(c: DressCtx, x: number, w: number, n: number, lean: number, color: string, power: number) {
  const y = c.floorY + 0.6, s = w / n;
  for (let i = 0; i < n; i++) { const a = x + i * s + 3, b = a + s - 6;
    shaft(c.glow, [[a, y, -104], [b, y, -104], [b + lean * 1.12 + 6, y, 50], [a + lean * 1.12 - 2, y, 50]], color, power); }
}
/** 벽시계: 커다란 숫자판. 화면이 숫자를 바꿔 끼울 수 있게 판과 숫자를 따로 둔다 */
export function wallClock(c: DressCtx, x: number, y: number, z: number, time: string, color: string, o: { glow?: number; power?: number } = {}) {
  const w = Ink.width(time, 'B', 2) + 14, h = 32, p = paint(c, w, h, i => i.slab(0, 0, w, h, '#22303e', 0.25).dent(3, 3, w - 6, h - 6, '#090f17', 0.2)),
    t = paint(c, w, h, i => i.text(time, 7, -1, color, 'B', 2)), k = dot(z);
  put(c, p, x, y, z, { glow: 0.08 }); put(c, t, x, y, z + 0.4, { glow: o.glow ?? 1.3 }); halo(c.glow, x, y + h * k / 2, z + 3, w * k * 1.8, h * k * 3.2, color, 0.13);
  c.light({ x, y: y + h * k / 2, z: z + 16, color, power: o.power ?? 0.8, radius: 200, group: 'on', size: 80, dir: [0, -0.25, 1], cone: 0 });
}
