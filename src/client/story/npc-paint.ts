// 이야기 장면에 나오는 사람들을 찍는 붓: 점 그림(손으로 찍은 격자)과 팔다리(관절 사이를 점으로 채움)를 판 하나에 겹쳐 찍는다.
// 주인공(gfx/chars/player.ts)과 같은 방식 · 같은 색 단계라 나란히 서도 한 그림으로 보인다. 장면에서만 쓰므로 자세가 바뀔 때만 다시 찍는다.
import * as THREE from 'three';
import { actorMaterial, type ActorMaterial } from '../gfx/materials.ts';
import { P } from '../gfx/pixel.ts';
import { clamp, lerp } from '../gfx/chars/pose.ts';

/** 재료마다 밝음 → 어두움. glow 로 시작하는 것은 스스로 빛난다 */
export const INKS = {
  brown: ['#b58a63', '#83603f', '#5e4334', '#43302f', '#2c2029'], skin: ['#ffe3c6', '#f7c8a4', '#dd9c7c', '#ad6c60', '#7a4650'],
    blue: ['#b8d6ff', '#82aef8', '#5e89e6', '#4366bf', '#314b96', '#26356c'],
  jean: ['#929bc4', '#6570a4', '#485182', '#333a63', '#232748'], pack: ['#a4a8c0', '#6f738f', '#51546e', '#393b54', '#26273c'],
    phones: ['#c2c8dc', '#7a7f9a', '#4a4d66', '#30324a', '#1f2034'],
  shoe: ['#ffffff', '#e4e9f6', '#b6bedb', '#8189b2', '#565c87'], cord: ['#ffc49b', '#f09a68', '#b8644e'], eye: ['#fdf6f0', '#22182b'], glowLed: ['#4fd2f2'],
  green: ['#d8ffcf', '#a6e3a1', '#79c383', '#529868', '#356f55', '#234a42'], black: ['#6a6690', '#423f62', '#2b2945', '#1c1a30'],
    knit: ['#c9a2c4', '#94719c', '#6c5079', '#4b3859', '#33273f'],
  grey: ['#ffffff', '#d3d9ea', '#a3a9c0', '#737a94'], wool: ['#d6a877', '#ad7d50', '#86593b', '#5f3f30', '#402a27'], shirt: ['#fff8e6', '#e6d8bc', '#b7a48e'],
    slack: ['#a5a1b4', '#787489', '#565267', '#3b384b', '#292737'],
  steel: ['#eef2ff', '#b6bfd6', '#7f89a6', '#555e7a', '#363c54'], leather: ['#a9764f', '#7a4f38', '#53352c', '#362422'], mug: ['#c98a58', '#9a5f3a', '#6e4030', '#4a2b27'],
    suit: ['#8a6a94', '#443054', '#251a33', '#100a18'],
  tie: ['#ff7d80', '#d23347', '#7f1a2e'], bell: ['#f2d39a', '#c08a48', '#7a4e2a'], seat: ['#5a6080', '#3d425e', '#2a2e45', '#1c1f30'],
    glowScreen: ['#dff6ff', '#8fd0ff', '#4c86c8'], glowGreen: ['#c8ffc0'], sticker: ['#f3a6cf', '#8fdccb', '#f9e2af'],
} as const;
export type Ink = keyof typeof INKS;
const NAMES = Object.keys(INKS) as Ink[], RGB = NAMES.map(n => INKS[n].map(c => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }));
const NUM = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Ink, number>;
/** 글자 → [재료, 단계]. abc('ABC', 'brown', 'st', 'skin') */
export type Letters = Record<string, [number, number]>;
export function abc(...a: [letters: string, ink: Ink][]): Letters { const o: Letters = {}; for (const [l, k] of a) [...l].forEach((c, i) => { o[c] = [NUM[k], i]; }); return o; }

export const W = 72, H = 64, OX = 34, OY = 14;
export class Brush {
  ramp = new Uint8Array(W * H); tone = new Uint8Array(W * H); part = new Uint8Array(W * H); private dim = new Uint8Array(W * H);
  private cur = 0; private list: number[] = [];
  clear() { this.ramp.fill(0); this.part.fill(0); this.dim.fill(0); this.cur = 0; }
  begin() { this.cur++; this.list.length = 0; }
  dot(x: number, y: number, r: number, t: number) {
    const a = x + OX, b = y + OY; if (a < 1 || b < 1 || a >= W - 1 || b >= H - 1) return;
    const i = b * W + a; this.ramp[i] = r + 1; this.tone[i] = clamp(t, 0, RGB[r].length - 1); if (this.part[i] !== this.cur) { this.part[i] = this.cur; this.list.push(i); }
  }
  /** 조각을 마친다: 이 조각이 덮은 둘레를 k 단 어둡게 해서 겹친 곳이 갈라져 보이게 한다 */
  end(k = 1) {
    if (k) for (const i of this.list) for (const j of [i - 1, i + 1, i - W]) { if (!this.ramp[j] || this.part[j] === this.cur || this.dim[j] === this.cur) continue;
      this.dim[j] = this.cur; this.tone[j] = Math.min(this.tone[j] + k, RGB[this.ramp[j] - 1].length - 1); }
  }
  /** 그림을 찍는다: 그림의 왼쪽 아래에서 (ax, ay) 칸이 (x, y) 에 온다. lean = 맨 윗줄이 앞으로 나가는 만큼 */
  pic(rows: readonly string[], map: Letters, x: number, y: number, ax = 0, ay = 0, o: { lean?: number; shade?: number; k?: number } = {}) {
    this.begin(); const n = rows.length;
    rows.forEach((s, r) => { const dx = Math.round(((o.lean ?? 0) * (n - 1 - r)) / Math.max(1, n - 1));
      for (let c = 0; c < s.length; c++) { const q = map[s[c]]; if (q) this.dot(Math.round(x) - ax + c + dx, Math.round(y) - ay + n - 1 - r, q[0], q[1] + (o.shade ?? 0)); } });
    this.end(o.k ?? 1);
  }
  /** 관절 사이를 채운다: 굵기 ra → rb */
  limb(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, ink: Ink, base: number) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2), m = Math.max(ra, rb) + 1, px = -dy / L, py = dx / L;
    for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++) for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) {
      const qx = x + 0.5 - ax, qy = y + 0.5 - ay, k = clamp((qx * dx + qy * dy) / L2, 0, 1), ex = qx - dx * k, ey = qy - dy * k, r = lerp(ra, rb, k);
      if (ex * ex + ey * ey > r * r) continue;
      const lit = ((ex * px + ey * py) / r) * (py * 0.95 + px * 0.55); this.dot(x, y, NUM[ink], base + (lit > 0.42 ? -1 : lit > -0.3 ? 0 : lit > -0.72 ? 1 : 2));
    }
  }
  /** 두 마디 팔다리. side 1 = 관절이 가는 방향의 왼쪽으로 (무릎), −1 = 오른쪽 (팔꿈치) */
  joint(a: Pt, b: Pt, l1: number, l2: number, side: 1 | -1, r: [number, number, number], ink: Ink, base: number, k = 1) {
    const [ax, ay] = a, [bx, by] = b, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, d = clamp(len, 0.5, l1 + l2 - 0.05), q = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
      h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), ux = dx / len, uy = dy / len;
    const m: Pt = [Math.round((ax + ux * q - uy * h * side) * 2) / 2, Math.round((ay + uy * q + ux * h * side) * 2) / 2];
    this.begin(); this.limb(ax, ay, m[0], m[1], r[0], r[1], ink, base); this.limb(m[0], m[1], bx, by, r[1], r[2], ink, base); this.end(k);
  }
  rect(x: number, y: number, w: number, h: number, ink: Ink, t: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(Math.round(x) + i, Math.round(y) + j, NUM[ink], t); }
}
export type Pt = [number, number];

/** 판에 찍은 것을 보여 주는 메시 하나 (색 · 면의 기울기 · 빛남 세 장) */
export class Canvas {
  readonly root = new THREE.Group(); readonly mat: ActorMaterial; readonly brush = new Brush();
  private map: THREE.DataTexture; private nor: THREE.DataTexture; private emi: THREE.DataTexture; private geo: THREE.PlaneGeometry;
  constructor(edge: string) {
    const tex = (srgb: boolean) => { const t = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    this.map = tex(true); this.nor = tex(false); this.emi = tex(true); this.geo = new THREE.PlaneGeometry(W * P, H * P);
    this.geo.translate((W / 2 - OX) * P, (H / 2 - OY) * P, 0);
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    this.geo.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(16).map((_, i) => (i % 4 ? 0 : 0.85)), 4));
    const m = (this.mat = actorMaterial(edge)); m.map = this.map; m.normalMap = this.nor; m.emissiveMap = this.emi; m.emissive.set(0xffffff); m.emissiveIntensity = 2.2;
    m.alphaTest = 0.5; m.shadowSide = THREE.DoubleSide;
    const mesh = new THREE.Mesh(this.geo, m); mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; this.root.add(mesh);
  }
  upload(face: 1 | -1) {
    const A = this.map.image.data as Uint8Array, N = this.nor.image.data as Uint8Array, E = this.emi.image.data as Uint8Array, b = this.brush; A.fill(0); E.fill(0);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, r = b.ramp[i]; if (!r) continue;
      const q = b.part[i], c = RGB[r - 1][b.tone[i]], X = face > 0 ? x : 2 * OX - 1 - x; if (X < 0 || X >= W) continue; const j = (y * W + X) * 4;
      A[j] = c[0]; A[j + 1] = c[1]; A[j + 2] = c[2]; A[j + 3] = 255;
      let nx = 0, ny = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const k = i + v * W + u;
        if (k < 0 || k >= W * H || !b.ramp[k] || b.part[k] !== q) { nx += u; ny += v; } }
      nx = (nx / 15) * face; ny /= 15; const l = Math.hypot(nx, ny, 1); N[j] = 128 + (nx / l) * 127; N[j + 1] = 128 + (ny / l) * 127; N[j + 2] = 128 + 127 / l; N[j + 3] = 255;
      if (NAMES[r - 1].startsWith('glow')) { E[j] = c[0]; E[j + 1] = c[1]; E[j + 2] = c[2]; E[j + 3] = 255; }
    }
    this.map.needsUpdate = this.nor.needsUpdate = this.emi.needsUpdate = true;
  }
  dispose() { this.mat.dispose(); this.geo.dispose(); this.map.dispose(); this.nor.dispose(); this.emi.dispose(); }
}
