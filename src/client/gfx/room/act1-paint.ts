// 1막 방들의 점 그림 도구. 배경 그림도 캐릭터와 같은 크기의 점으로 찍는다:
// 깊이 z 에 놓인 그림은 원근 때문에 작아 보이므로, 그만큼 크게 놓아 '그림의 점 하나 = 화면의 점 하나'가 되게 한다 (put).
// 막힌 것의 앞면은 z = 0 (캐릭터와 같은 평면)에 두어, 보이는 자리와 막히는 자리가 어디서나 정확히 같다 (face).
import * as THREE from 'three';
import type { AtlasRect, Mat, Opt } from '../kit.ts';
import { EYE } from '../engine.ts';
import { P } from '../pixel.ts';
import { BACK_Z, type DressCtx, type SolidBox } from './types.ts';
import { WORDS } from './act1-words.ts';

/** 깊이 z 에서 화면의 점 하나가 덮는 세계 px */
export const unit = (z: number) => P * (EYE - z) / EYE;

// ---------- 색 ----------
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) => { const p = hex(a), q = hex(b);
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const mix = mixHex;
/** 음영 한 단: k < 0 이면 남보라 쪽으로 어둡게, k > 0 이면 살구색 쪽으로 밝게 */
export const tone = (c: string, k: number) => k < 0 ? mixHex(c, '#0c0a20', -k) : mixHex(c, '#ffeed6', k);

// ---------- 그림 ----------
/** 3 × 5 점 글꼴 (한 줄 = 3비트) */
const F3: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555',
    O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '71747', 3: '71317', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', '.': '00002', ':': '02020', '-': '00700',
    '+': '02720', '/': '11244', '!': '22202', '?': '71202', '%': '51245', '<': '12421', '>': '42124', '=': '07070', '#': '57575', '_': '00007', ' ': '00000', '(': '12221',
    ')': '42224', "'": '22000', '*': '05250', '[': '64446', ']': '31113', '~': '00360', '|': '22222',
};
/** 점 그림판. 좌표는 왼쪽 위가 (0, 0), 단위는 점 */
export class Ink {
  constructor(readonly q: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}
  r(x: number, y: number, w: number, h: number, c: string) { this.q.fillStyle = c; this.q.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return this; }
  p(x: number, y: number, c: string) { return this.r(x, y, 1, 1, c); }
  /** 지운다 (투명) */
  cut(x: number, y: number, w: number, h: number) { this.q.clearRect(x, y, w, h); return this; }
  /** 덩어리: 위 · 왼쪽은 밝게, 아래 · 오른쪽은 어둡게 */
  b(x: number, y: number, w: number, h: number, c: string, up = 0.22, down = 0.4) { return this.r(x, y, w, h, c).r(x, y, w, 1, tone(c, up)).r(x, y, 1, h, tone(c, up * 0.6))
    .r(x, y + h - 1, w, 1, tone(c, -down)).r(x + w - 1, y, 1, h, tone(c, -down * 0.7)); }
  /** 테두리만 */
  f(x: number, y: number, w: number, h: number, c: string) { return this.r(x, y, w, 1, c).r(x, y + h - 1, w, 1, c).r(x, y, 1, h, c).r(x + w - 1, y, 1, h, c); }
  /** 점무늬로 덮는다: 위 k0 → 아래 k1 (0~1). side = true 면 왼쪽 → 오른쪽 */
  d(x: number, y: number, w: number, h: number, c: string, k0: number, k1 = k0, side = false) {
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; this.q.fillStyle = c;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = side ? i / Math.max(1, w - 1) : j / Math.max(1, h - 1);
      if ((B[(j & 3) * 4 + (i & 3)] + 0.5) / 16 < k0 + (k1 - k0) * t) this.q.fillRect(x + i, y + j, 1, 1); }
    return this;
  }
  l(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) {
    const n = Math.max(1, Math.abs(Math.round(x1 - x0)), Math.abs(Math.round(y1 - y0)));
    for (let i = 0; i <= n; i++) this.r(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, t, t, c); return this;
  }
  /** 이어진 선 */
  path(pts: readonly (readonly [number, number])[], c: string, t = 1) { for (let i = 1; i < pts.length; i++) this.l(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c,
    t); return this; }
  /** 동그라미 (r0 이상만 남기면 고리) */
  o(cx: number, cy: number, r: number, c: string, r0 = 0, ky = 1) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y);
    if (d <= r + 0.35 && d >= r0 - 0.35) this.p(cx + x, cy + Math.round(y * ky), c); } return this; }
  /** 늘어진 줄 */
  sag(x0: number, y0: number, x1: number, y1: number, s: number, c: string, t = 1) { let px = x0, py = y0; const n = Math.max(4, Math.abs(x1 - x0));
    for (let i = 1; i <= n; i++) { const k = i / n, x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k + s * 4 * k * (1 - k); this.l(px, py, x, y, c, t); px = x; py = y;
    } return this; }
  /** 영문 · 숫자 3 × 5점 (s 배) */
  t(x: number, y: number, s: string, c: string, k = 1) { for (const ch of s.toUpperCase()) { const g = F3[ch];
    if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if ((+g[j] >> (2 - i)) & 1) this.r(x + i * k, y + j * k, k, k, c); x += 4 * k; } return this; }
  /** 한글 낱말 (act1-words.ts. 'l 금요일' 처럼 크기와 함께). x 가 음수면 가운데 */
  ko(x: number, y: number, key: string, c: string, k = 1) {
    const s = WORDS[key]; if (!s) throw new Error(`점 그림이 없는 낱말: ${key}`);
    const [w, rows] = s.split(':'), x0 = x < 0 ? Math.round((this.w - +w * k) / 2) : x;
    rows.split(' ').forEach((r, j) => { for (let i = 0; i < +w; i++) if ((parseInt(r[i >> 2], 16) >> (3 - (i & 3))) & 1) this.r(x0 + i * k, y + j * k, k, k, c); });
      return this;
  }
  /** 글자 격자 (글자 하나 = 점 하나) */
  g(x: number, y: number, rows: readonly string[], pal: Record<string, string>) { rows.forEach((r,
    j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.p(x + i, y + j, c); } }); return this; }
  /** 그린 것 둘레에 한 점 */
  edge(c: string) {
    const im = this.q.getImageData(0, 0, 0 + this.q.canvas.width, this.q.canvas.height), m = this.q.getTransform(), ox = m.e, oy = m.f, W = this.q.canvas.width,
      a = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && im.data[((y + oy) * W + x + ox) * 4 + 3] > 80;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) this.p(x, y, c);
      return this;
  }
}

/** 그림판에 그려 둔 그림 한 장. lit = 빛나는 점만 따로 그린 그림 */
export interface Art { uv: AtlasRect; w: number; h: number; lit?: AtlasRect; glow: number }
type Draw = (i: Ink) => void;
/** w × h 점짜리 그림을 그린다. lit 에 그린 점은 glow 의 세기로 빛난다 */
export function art(c: DressCtx, w: number, h: number, f: Draw, lit?: Draw, glow = 1.6): Art {
  const a: Art = { uv: c.atlas.draw(w, h, q => f(new Ink(q, w, h))), w, h, glow };
  if (lit) a.lit = c.atlas.draw(w, h, q => lit(new Ink(q, w, h)));
  return a;
}
/** 놓는 법: left = x 가 왼쪽 끝 (없으면 가운데), flip = 좌우 뒤집기, up = 면을 위로 젖힌 것으로 쳐 위에서 오는 빛을 받게 (0~1.2), tint = 물들이기, self = 빛이 없어도 이만큼은 보인다, blink = 빛나는 점의 깜빡임 */
export interface Put { left?: boolean; flip?: boolean; up?: number; tint?: string; self?: number; blink?: number; glow?: number }
function flat(c: DressCtx, uv: AtlasRect, w: number, h: number, x: number, y: number, z: number, m: Mat, o: Put) {
  const n = (v: number) => Math.max(1, Math.ceil(v / 20)), g = new THREE.PlaneGeometry(w, h, n(w), n(h)), a = g.attributes.uv as THREE.BufferAttribute,
    nr = g.attributes.normal as THREE.BufferAttribute;
  const [u0, u1] = o.flip ? [uv.u1, uv.u0] : [uv.u0, uv.u1], s = Math.sin(o.up ?? 0.35), k = Math.cos(o.up ?? 0.35);
  for (let i = 0; i < a.count; i++) { a.setXY(i, u0 + (u1 - u0) * a.getX(i), uv.v0 + (uv.v1 - uv.v0) * a.getY(i)); nr.setXYZ(i, 0, s, k); }
  g.userData.uv = true; c.sign.add(g, m, x, y, z);
}
/** 그림을 놓는다. (x, y) = 아래쪽 가운데의 세계 자리, z 깊이에서 점이 화면과 1:1 로 맞는다 */
export function put(c: DressCtx, a: Art, x: number, y: number, z: number, o: Put = {}) {
  const u = unit(z), w = a.w * u, h = a.h * u, cx = o.left ? x + w / 2 : x;
  flat(c, a.uv, w, h, cx, y + h / 2, z, { c: o.tint ?? '#ffffff', rough: 0.85, glow: o.self ?? 0 }, o);
  if (a.lit) flat(c, a.lit, w, h, cx, y + h / 2, z + 0.35, { c: '#ffffff', rough: 0.6, glow: o.glow ?? a.glow, blink: o.blink ?? 0 }, o);
}
/** 벽지: 그림을 x0 ~ x1, 아래 y0 부터 rows 줄만큼 이어 붙인다. 창(구멍)은 비운다. pick 으로 장마다 다른 그림 */
export function paper(c: DressCtx, arts: readonly Art[], x0: number, x1: number, y0: number, y1: number,
  o: Put & { z?: number; pick?: (i: number, j: number) => number; holes?: readonly { x: number; y: number; w: number; h: number }[] } = {}) {
  const z = o.z ?? BACK_Z + 0.5, u = unit(z), W = arts[0].w * u, H = arts[0].h * u, holes = o.holes ?? [];
  const cuts = (a: number, b: number, e: number[]) => [a, ...e.filter(v => v > a + 0.5 && v < b - 0.5).sort((p, q) => p - q), b];
  for (let j = 0, y = y0; y < y1 - 0.5; j++, y += H) for (let i = 0, x = x0; x < x1 - 0.5; i++, x += W) {
    const a = arts[(o.pick ? o.pick(i, j) : i + j) % arts.length].uv, xr = Math.min(x + W, x1), yt = Math.min(y + H, y1);
    // 창에 걸리는 장은 창의 가장자리에서 잘라 낸다
    const near = holes.filter(q => xr > q.x && x < q.x + q.w && yt > q.y && y < q.y + q.h), xs = cuts(x, xr, near.flatMap(q => [q.x, q.x + q.w])),
      ys = cuts(y, yt, near.flatMap(q => [q.y, q.y + q.h]));
    for (let n = 1; n < xs.length; n++) for (let m = 1; m < ys.length; m++) {
      const [l, r, b, t] = [xs[n - 1], xs[n], ys[m - 1], ys[m]], cx = (l + r) / 2, cy = (b + t) / 2;
      if (near.some(q => cx > q.x && cx < q.x + q.w && cy > q.y && cy < q.y + q.h)) continue;
      const U = (v: number) => a.u0 + (a.u1 - a.u0) * (v - x) / W, V = (v: number) => a.v0 + (a.v1 - a.v0) * (v - y) / H;
      flat(c, { u0: U(l), u1: U(r), v0: V(b), v1: V(t) }, r - l, t - b, cx, cy, z, { c: o.tint ?? '#ffffff', rough: 0.85, glow: o.self ?? 0 }, { up: 0.12, ...o });
    }
  }
}

// ---------- 막힌 것 ----------
/** 막힌 칸의 앞면 (z = 0). 한 칸 = 24점. 그림은 칸 크기 그대로여야 한다 */
export function face(c: DressCtx, b: SolidBox, a: Art, o: Put = {}) {
  flat(c, a.uv, b.w, b.h, b.cx, b.cy, 0, { c: o.tint ?? '#ffffff', rough: 0.7, glow: o.self ?? 0.05 }, { up: 0.75, ...o });
  if (a.lit) flat(c, a.lit, b.w, b.h, b.cx, b.cy, 0.35, { c: '#ffffff', rough: 0.6, glow: a.glow, blink: o.blink ?? 0 }, o);
}
/** 막힌 것의 몸통 (앞면 뒤의 옆면 · 윗면) 과 발밑 그늘, 밝은 앞 모서리 */
export function body(c: DressCtx, b: SolidBox, side: string, top: string, depth = 62, lip = '#c3cbe8') {
  const z = -depth / 2 - 0.4;
  c.kit.slab(b.w - 0.2, b.h - 0.2, depth, b.cx, b.cy, z, { c: side, rough: 0.75 }, 16);
  c.kit.plane(b.w, depth, b.cx, b.y0 + b.h + 0.15, z, { c: top, rough: 0.5 }, 16, { rx: -Math.PI / 2 });
  c.kit.box(b.w, 1.5, 1.4, b.cx, b.y0 + b.h - 0.75, 0.5, { c: lip, rough: 0.5, glow: 0.18 });
}
/** 바닥에 닿는 그늘 (x 가운데, 폭 w, 깊이 z0 ~ z1): 앞쪽 끝만 점무늬로 푼다. 누운 면이라 세로 점 수를 눌린 만큼 줄여 화면의 점과 맞춘다 */
export function shade(c: DressCtx, x: number, w: number, z0: number, z1: number, y = c.floorY) {
  const W = Math.max(4, Math.round(w / unit((z0 + z1) / 2))), H = Math.max(3, Math.round((z1 - z0) * 0.27));
  const uv = c.atlas.draw(W, H, q => { const i = new Ink(q, W, H), K = '#07060f'; i.r(1, 0, W - 2, H - 2, K); for (let k = 0; k < W; k += 2) i.p(k, H - 2, K);
    for (let k = 1; k < W; k += 4) i.p(k, H - 1, K); });
  c.sign.decal(uv, w, z1 - z0, x, y + 0.25, (z0 + z1) / 2, 0, { rx: -Math.PI / 2, rough: 1 });
}

// ---------- 빛 ----------
/** 비스듬한 빛줄기: 위 (x0, y0) 폭 w0 → 아래 (x1, y1) 폭 w1 */
export function shaft(c: DressCtx, x0: number, y0: number, w0: number, x1: number, y1: number, w1: number, z: number, color: string, power: number, blink = 0, dz = 0) {
  const n = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const t = j / n, u = i / n, w = w0 + (w1 - w0) * t;
    pos.push(x0 + (x1 - x0) * t + (u - 0.5) * w, y0 + (y1 - y0) * t, z + dz * t); uv.push(u, 1 - t); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.uv = true;
  c.glow.add(g, { c: color, rough: 1, glow: power, blink });
}
/** 옆으로 쏘는 빛줄기 (영사기 · 조명): 폭을 빛의 방향과 직각으로 잡는다 */
export function ray(c: DressCtx, x0: number, y0: number, w0: number, x1: number, y1: number, w1: number, z: number, color: string, power: number, blink = 0, z1 = z) {
  const L = Math.hypot(x1 - x0, y1 - y0); c.glow.at((x0 + x1) / 2, (y0 + y1) / 2, 0, () => shaft(c, 0, L / 2, w0, 0, -L / 2, w1, z, color, power, blink, z1 - z),
    { rz: Math.atan2(x1 - x0, y0 - y1) });
}
/** 둥근 번짐. rx 를 주면 눕힌다 (바닥에 고인 빛) */
export function bloom(c: DressCtx, x: number, y: number, z: number, w: number, h: number, color: string, power: number, blink = 0, o: Opt = {}) {
  const g = new THREE.PlaneGeometry(w, h); g.userData.uv = true; c.glow.add(g, { c: color, rough: 0, glow: power, blink }, x, y, z, o);
}
/** 바닥에 고인 빛 */
export const pool = (c: DressCtx, x: number, w: number, color: string, power: number, blink = 0, y = c.floorY, z = -24, d = 170) => bloom(c, x, y + 0.6, z, w, d, color,
  power, blink, { rx: -Math.PI / 2 });

export interface LampOpt { kind: 'tube' | 'pendant' | 'panel' | 'can' | 'spot'; color: string; power?: number; radius?: number; drop?: number; z?: number; w?: number;
  cone?: number; beam?: number; to?: number; broken?: boolean }
/** 천장 등. to = 비추는 자리의 x (비스듬히), broken = 지직거리기만 하는 등 */
export function lamp(c: DressCtx, x: number, o: LampOpt) {
  const z = o.z ?? -14, drop = o.drop ?? 20, y = c.ceilY - drop, w = o.w ?? 58, k = c.kit, bodyM: Mat = { c: '#23263a', rough: 0.5, metal: 0.5 },
    on: Mat = { c: o.color, glow: o.broken ? 1.1 : 4.6, blink: o.broken ? 17 : -1 }, p = o.power ?? 2.4, to = o.to ?? x;
  if (o.kind === 'tube') { for (const s of [-1, 1]) k.box(1.5, drop, 1.5, x + s * w * 0.36, y + drop / 2, z, bodyM);
    k.box(w, 4, 9, x, y + 1, z, bodyM).box(w - 6, 2.7, 5, x, y - 2.2, z, on); }
  else if (o.kind === 'pendant') { k.box(1.5, drop, 1.5, x, y + drop / 2, z, bodyM).box(8, 5, 8, x, y + 1.5, z, bodyM)
    .box(18, 4, 16, x, y - 2.5, z, { c: '#3a3350', rough: 0.5, metal: 0.4 }).box(27, 4, 22, x, y - 6.2, z, { c: '#4a4166', rough: 0.5, metal: 0.4 })
    .box(19, 2.7, 14, x, y - 9.2, z, on); }
  else if (o.kind === 'panel') k.box(w, 3, 34, x, c.ceilY - 1.5, z, bodyM).box(w - 6, 2, 28, x, c.ceilY - 3.6, z, on);
  else if (o.kind === 'can') k.box(13, 8, 13, x, c.ceilY - 4, z, bodyM).box(9, 2, 9, x, c.ceilY - 8.6, z, on);
  else k.box(1.5, drop, 1.5, x, y + drop / 2, z, bodyM).at(x, y, z, () => { k.box(11, 15, 11, 0, -3, 0, bodyM)
    .box(14, 3, 13, 0, -10, 0, { c: '#34384f', rough: 0.5, metal: 0.5 }).box(9, 2, 9, 0, -12, 0, on); }, { rz: Math.atan2(to - x, y - c.floorY) });
  if (o.broken) { bloom(c, x, y - 2, z + 6, w + 30, 34, o.color, 0.12, -1); return; }
  const ly = (o.kind === 'panel' || o.kind === 'can' ? c.ceilY - 8 : y - 12), len = o.kind === 'tube' || o.kind === 'panel' ? w : 0, h = ly - c.floorY,
    L = Math.hypot(to - x, h), cone = o.cone ?? 0.45;
  c.light({ x, y: ly, z, color: o.color, power: p, radius: o.radius ?? 430, group: 'lamp', size: len, dir: [(to - x) / L, -h / L, 0.06], cone });
  c.light({ x, y: ly, z, color: o.color, power: p * 0.3, radius: 170, group: 'lamp', size: len, dir: [0, 1, 0], cone: 0 }); // 천장에 번지는 빛
  shaft(c, x, ly + 2, len * 0.8 + 12, to, c.floorY, 120 + (1 - cone) * 130, z, o.color, o.beam ?? 0.09, -1);
  bloom(c, x, ly, z + 9, len + 64, 46, o.color, 0.26, -1);
  pool(c, to, 150 + (1 - cone) * 170, o.color, (o.beam ?? 0.09) * 1.1, -1);
}
