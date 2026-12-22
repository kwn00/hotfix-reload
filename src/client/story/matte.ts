// 방으로 세울 수 없는 장면(손목 · 엘리베이터 안 · 건물 밖 …)의 배경 그림판. 화면의 점과 같은 크기의 점으로 직접 찍고,
// 3D 화면의 번짐 · 색 보정 · 점무늬를 그대로 거친다. 사람(npc.ts)은 이 앞에 선다.
import * as THREE from 'three';
import { EYE } from '../gfx/engine.ts';
import { P } from '../gfx/pixel.ts';
import { FONT } from '../gfx/room/act2-text.ts';

/** 그림판의 크기(점). 배율 2 로 16:9 화면을 채운다 (더 넓으면 stage.ts 의 cover 가 그만큼 당긴다). FLOOR = 사람이 서는 바닥의 줄 (카메라가 row 8.5 를 볼 때 row 10 의 바닥) */
export const MW = 384, MH = 156, FLOOR = MH / 2 + 48;
type Rgb = readonly [number, number, number];
const seen = new Map<string, Rgb>();
const rgb = (c: string): Rgb => { let v = seen.get(c); if (!v) { const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; seen.set(c, v); } return v; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 숫자판 글자 (3 × 5) */
const ROWS5: Record<string, number[]> = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7],
  6: [7, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], ':': [0, 2, 0, 2, 0], '.': [0, 0, 0, 0, 2], '-': [0, 0, 7, 0, 0], '%': [5, 1, 2, 4, 5],
  '/': [1, 1, 2, 4, 4], $: [3, 6, 2, 3, 6], _: [0, 0, 0, 0, 7], ' ': [0, 0, 0, 0, 0],
  A: [2, 5, 7, 5, 5], F: [7, 4, 6, 4, 4], I: [7, 2, 2, 2, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6],
    T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7] };

/** 점을 찍는 붓. (0, 0) 은 왼쪽 위. glow 0~1 = 스스로 빛나는 정도 (0.5 이상이면 번진다) */
export class Paint {
  readonly px: Uint8Array;
  constructor(readonly w = MW, readonly h = MH) { this.px = new Uint8Array(w * h * 4); }
  copy(o: Paint) { this.px.set(o.px); return this; }
  /** 지운다 (투명) */
  wipe() { this.px.fill(0); return this; }
  set(x: number, y: number, c: string | Rgb, glow = 0) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const v = typeof c === 'string' ? rgb(c) : c, i = (y * this.w + x) * 4; this.px[i] = v[0]; this.px[i + 1] = v[1]; this.px[i + 2] = v[2];
    this.px[i + 3] = 1 + Math.round(glow * 254); }
  /** 이미 칠한 점을 밝힌다 */
  add(x: number, y: number, r: number, g: number, b: number) { const i = (Math.round(y) * this.w + Math.round(x)) * 4; this.px[i] = Math.max(0, Math.min(255, this.px[i] + r));
    this.px[i + 1] = Math.max(0, Math.min(255, this.px[i + 1] + g)); this.px[i + 2] = Math.max(0, Math.min(255, this.px[i + 2] + b)); }
  rect(x: number, y: number, w: number, h: number, c: string, glow = 0) { x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, glow); return this; }
  /** 여러 단계의 색을 점무늬로 이어 칠한다. f(가로 0~1, 세로 0~1, x, y) = 단계 (0 = 첫 색 … 1 = 마지막 색, 음수면 건너뛴다) */
  shade(x: number, y: number, w: number, h: number, ramp: readonly string[], f: (u: number, v: number, x: number, y: number) => number, glow = 0) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = f(i / w, j / h, x + i, y + j); if (k < 0) continue;
      const q = Math.min(0.9999, k) * (ramp.length - 1), n = Math.floor(q + (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] + 0.5) / 16);
      this.set(x + i, y + j, ramp[Math.min(ramp.length - 1, n)], glow); }
    return this;
  }
  /** 이미 칠한 곳에 빛을 더한다 (가운데에서 퍼지는 점무늬 세 단) */
  light(cx: number, cy: number, rx: number, ry: number, c: string, power: number) {
    const v = rgb(c); for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(this.h, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx));
      x < Math.min(this.w, cx + rx); x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry); if (d >= 1) continue;
      const k = Math.floor((1 - d) * 4 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) / 4 * power, i = (y * this.w + x) * 4; if (k <= 0) continue;
      for (let n = 0; n < 3; n++) this.px[i + n] = Math.min(255, this.px[i + n] * (1 + k * 0.6) + v[n] * k * 0.45);
    }
    return this;
  }
  dark(k: number) { for (let i = 0; i < this.px.length; i += 4) { this.px[i] *= k; this.px[i + 1] *= k; this.px[i + 2] *= k; } return this; }
  disc(cx: number, cy: number, r: number, c: string, glow = 0) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c, glow); return this; }
  line(x0: number, y0: number, x1: number, y1: number, c: string, w = 1, glow = 0) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
    for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    if (Math.abs(x1 - x0) > Math.abs(y1 - y0)) this.set(x, y + k, c, glow); else this.set(x + k, y, c, glow); } return this; }
  /** 속을 채운 다각형 */
  poly(pts: readonly [number, number][], c: string, glow = 0) {
    const ys = pts.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs: number[] = [];
      pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a[1] <= y + 0.5 !== b[1] <= y + 0.5) xs.push(a[0] + ((y + 0.5 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < xs[i + 1]; x++) this.set(x, y, c, glow); }
    return this;
  }
  /** 글자 격자를 s 배로 찍는다 */
  grid(rows: readonly string[], pal: Record<string, string>, x: number, y: number, s = 1, glow = 0) {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.rect(x + i * s, y + j * s, s, s, c, glow); } }); return this; }
  /** 숫자판: 0~9 : . - % / $ _ */
  num(text: string, x: number, y: number, s: number, c: string, glow = 1) {
    for (const ch of text) { const g = ROWS5[ch];
    if (g) g.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row & (4 >> i)) this.rect(x + i * s, y + j * s, s, s, c, glow); });
    x += (ch === ':' || ch === '.' ? 3 : 4) * s; } return this; }
  /** 2막 벽시계의 굵은 글자 (act2-text.ts 의 'B'). cx = 가운데 */
  big(text: string, cx: number, y: number, s: number, c: string, glow = 1) {
    const g = [...text].map(ch => FONT.B.g.get(ch)).filter(v => !!v); let x = Math.round(cx - (g.reduce((a, v) => a + v.a * s, 0) - s) / 2);
    for (const v of g) { v.r.forEach((row, j) => { for (let i = 0; i < 12; i++) if ((row >> i) & 1) this.rect(x + i * s, y + j * s, s, s, c, glow); });
      x += v.a * s; } return this; }
  /** 글처럼 보이는 줄 */
  scribble(x: number, y: number, w: number, c: string, seed: number, glow = 0) { let i = 0, q = seed * 7 + 3;
    while (i < w) { q = (q * 13 + 7) % 31; const l = Math.min(w - i, 2 + (q % 5)); this.rect(x + i, y, l, 1, c, glow); i += l + 1; } return this; }
}

/** 장면의 그림 하나. still = 한 번만 그리는 바탕, live = 매번 덧그리는 것 (초당 12번) */
export interface SetDef {
  still(p: Paint): void; live?(p: Paint, t: number, k: number): void;
  /** 사람을 비추는 빛: 여섯 방향(+x −x +y −y +z −z) · 가장자리 빛 */
  cube: readonly [number, number, number][]; rim: string;
  /** 화면 전체 대신 방 안의 한 자리에 붙이는 그림: x = 가운데(px), up = 밑변의 높이(바닥에서 px), z = 깊이, w · h = 점 */
  at?: { x: number; up: number; z: number; w: number; h: number };
}
/** 점 그림을 붙인 판. flat = 원근 없이 찍는다 (사람과 같은 방식: 그림의 점이 화면의 점과 맞는다). 아니면 깊이 z 에서 점이 맞게 키운다 */
export class Board {
  readonly mesh: THREE.Mesh; private tex: THREE.DataTexture;
  constructor(readonly paint: Paint, flat: boolean, z = 0) {
    const u = flat ? P : (P * (EYE - z)) / EYE; this.tex = new THREE.DataTexture(paint.px, paint.w, paint.h); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
    const geo = new THREE.PlaneGeometry(paint.w * u, paint.h * u), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { t: { value: this.tex } }, fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * viewMatrix * w; ${flat ? 'vec4 f = projectionMatrix * viewMatrix * vec4( w.xy, 0.0, 1.0 ); gl_Position.xy = f.xy / f.w * gl_Position.w;' : ''} }`,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ vec4 c = texture2D( t, vUv ); if ( c.a <= 0.0 ) discard; float g = ( c.a * 255.0 - 1.0 ) / 254.0; gl_FragColor = vec4( c.rgb * ( 0.92 + g * 1.7 ), 1.0 ); }' }));
    this.mesh.frustumCulled = false; this.mesh.position.z = z;
  }
  update() { this.tex.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.tex.dispose(); }
}
export class Matte {
  readonly board: Board; private base: Paint; private last = -1;
  constructor(readonly def: SetDef) {
    const a = def.at, w = a?.w ?? MW, h = a?.h ?? MH; this.base = new Paint(w, h); def.still(this.base); this.board = new Board(new Paint(w, h), !a, a?.z ?? 90);
    this.frame(0, 0);
  }
  get mesh() { return this.board.mesh; }
  frame(t: number, k: number) { const n = Math.floor(t * 12); if (n === this.last) return; this.last = n; const p = this.board.paint; p.copy(this.base);
    this.def.live?.(p, t, k); this.board.update(); }
  dispose() { this.board.dispose(); }
}

/** 배포하기 전의 1F 사무실: 책상 줄의 모니터와 노트북에 떠 있는 '99%' 를 보통 화면으로 덮는다. [가운데 x, 바닥에서 밑변까지(px), 깊이, 점 너비 · 높이] (자리는 gfx/room/act1-office.ts) */
const SCREENS = [[262, 44.2, -91.2, 32, 13], [332, 44.2, -91.2, 22, 13], [426, 44.2, -91.2, 22, 13], [496, 44.2, -91.2, 22, 13],
  [430, 36.3, -39.2, 13, 8], [686, 36.3, -39.2, 13, 8], [942, 36.3, -39.2, 13, 8]] as const;
export const idleScreens = (): Board[] => SCREENS.map(([x, up, z, w, h], n) => {
  const p = new Paint(w, h).rect(0, 0, w, h, '#151b3e', 0.3).rect(0, 0, w, 1, '#5a74c8', 0.4), rows = Math.floor((h - 3) / 2); // 쓰다 만 글
  for (let i = 0; i < rows; i++) { const l = Math.round((w - 6) * (0.55 + ((n * 5 + i * 3) % 5) / 11));
    p.scribble(2 + (i % 3 ? 2 : 0), 2 + i * 2, l, i % 3 ? '#54679f' : '#8296d4', n * 3 + i, 0.4); }
  const b = new Board(p, false, z); b.mesh.position.set(x, -352 + up + (h * P * (EYE - z)) / EYE / 2, z); b.update(); return b;
});

const DAY: Record<string, string> = { 금: 'FRI', 토: 'SAT', 일: 'SUN', 월: 'MON' };
/** 뒷벽에 크게 그려진 시계의 자리 (밑변 가운데 · 색). 방 그림의 숫자판을 덮는다. big = 요일 없이 굵은 숫자로 (3F 입구) */
const FACE: Record<number, { x: number; up: number; z: number; w: number; h: number; ink: string; dim: string; bg: string; big?: boolean }> = {
  4: { x: 1150, up: 230.7, z: -105.4, w: 68, h: 28, ink: '#ffb464', dim: '#c98a5a', bg: '#0f0a12' },
  5: { x: 400, up: 200.3, z: -113, w: 75, h: 27, ink: '#d4f4ff', dim: '#d4f4ff', bg: '#090f17', big: true },
  9: { x: 1476, up: 205.2, z: -57, w: 72, h: 27, ink: '#e2d8ff', dim: '#a89ad8', bg: '#0e1a28' },
};
/** 벽시계의 살아 있는 숫자: 판이 도는 동안에도, 장면에서도 wallClock 의 글자를 그대로 보여 준다 */
export class RoomClock {
  private b: Board | null = null; private room = -1; private text = '';
  constructor(private scene: THREE.Scene) {}
  /** room 의 벽시계에 '토 03:12' 를 보인다. 벽시계가 없는 방이면 치운다 */
  show(room: number, text: string) {
    const f = FACE[room];
    if (room !== this.room) { this.hide(); this.room = room;
      if (f) { this.b = new Board(new Paint(f.w, f.h), false, f.z); this.b.mesh.position.set(f.x, -352 + f.up + (f.h * P * (EYE - f.z)) / EYE / 2, f.z);
      this.scene.add(this.b.mesh); } }
    if (!f || !this.b || text === this.text) return; this.text = text; const p = this.b.paint, [day, time] = text.split(' ');
    p.wipe().rect(0, 0, f.w, f.h, f.bg); if (f.big) p.big(time ?? '', f.w / 2, -3, 2, f.ink, 0.6);
    else p.num(DAY[day] ?? '', 4, 11, 1, f.dim, 0.5).num(time ?? '', 19, 7, 2, f.ink, 0.62);
    for (let y = 1; y < f.h; y += 3) for (let x = 0; x < f.w; x++) p.add(x, y, -8, -8, -8); this.b.update();
  }
  hide() { if (this.b) { this.scene.remove(this.b.mesh); this.b.dispose(); this.b = null; } this.room = -1; this.text = ''; }
}
