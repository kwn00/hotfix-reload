// 보스용 픽셀 화판: 보스는 크고 모양이 계속 바뀌므로(케이블 · 시계판 · 셔터 · 반으로 찢어짐), 매 프레임 점 격자에 직접 그린다.
// 그림 조각(sprite) · 관(tube) · 점을 뒤에서 앞으로 겹쳐 그린 뒤, 채워진 점만 메시 하나로 만든다 (그리기 호출 1).
// 점은 화면의 점 격자와 정확히 맞고, 재질은 다른 캐릭터와 같다 (맞으면 번쩍 · 흩어짐 · 외곽선 · 가려진 신호가 그대로 된다).
// 좌표는 '점': x 오른쪽(= 보는 쪽), y 위, 발 가운데가 (0, 0). 점 (x, y) 는 [x, x+1] × [y, y+1] 을 채운다.
import * as THREE from 'three';
import { ADD, actorMaterial, type ActorMaterial } from '../materials.ts';
import { P, PAL } from '../pixel.ts';

export type Rgb = readonly [number, number, number];
const _c = new THREE.Color(),
  _hex = new Map<string, Rgb>();
/** '#rrggbb' → 선형 색 */
export function rgb(h: string): Rgb {
  let v = _hex.get(h);
  if (!v) {
    _c.set(h);
    v = [_c.r, _c.g, _c.b];
    _hex.set(h, v);
  }
  return v;
}
export const ramp = (...h: string[]) => h.map(rgb);

/** 화면 전용 난수 (시뮬레이션과 상관없다). 같은 씨앗이면 같은 값 */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export interface Sprite {
  w: number;
  h: number;
  ax: number;
  ay: number;
  /** 칸 → 점 번호 (-1 = 빈칸) */
  map: Int16Array;
  /** 점마다의 자리 · 색 · 빛남 · 면의 기울기 */
  x: Int16Array;
  y: Int16Array;
  c: Rgb[];
  g: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  /** 둘레의 빈칸 (안쪽 선을 그을 자리) */
  bx: number[];
  by: number[];
}
/** 글자 격자 → 그림 조각. (ax, ay) = 원점에 올 점 (왼쪽 위가 0, 0). glow = 빛나는 글자, round = 가장자리의 둥근 정도 */
export function sprite(rows: readonly string[], ax: number, ay: number, o: { pal?: Record<string, string>; glow?: Record<string, number>; round?: number } = {}): Sprite {
  const h = rows.length,
    w = Math.max(...rows.map(r => r.length)),
    pal = o.pal ? { ...PAL, ...o.pal } : PAL,
    k = o.round ?? 0.85;
  const at = (x: number, y: number) => {
    const c = rows[y]?.[x];
    return c === undefined || c === '.' || c === ' ' ? '' : c;
  };
  const map = new Int16Array(w * h).fill(-1),
    xs: number[] = [],
    ys: number[] = [],
    c: Rgb[] = [],
    g: number[] = [],
    nx: number[] = [],
    ny: number[] = [],
    bx: number[] = [],
    by: number[] = [];
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      const ch = at(x, y);
      if (!ch) {
        if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
          bx.push(x - ax);
          by.push(ay - y - 1);
        }
        continue;
      }
      const col = pal[ch];
      if (!col) throw new Error(`팔레트에 없는 글자: ${ch}`);
      let tx = 0,
        ty = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++)
          if (!at(x + i, y + j)) {
            tx += i;
            ty -= j;
          }
      map[y * w + x] = xs.length;
      xs.push(x - ax);
      ys.push(ay - y - 1);
      c.push(rgb(col));
      g.push(o.glow?.[ch] ?? 0);
      nx.push((tx / 14) * k);
      ny.push((ty / 14) * k);
    }
  return { w, h, ax, ay, map, x: Int16Array.from(xs), y: Int16Array.from(ys), c, g: Float32Array.from(g), nx: Float32Array.from(nx), ny: Float32Array.from(ny), bx, by };
}

/** flip = 좌우 뒤집기, rot = 돌리기(라디안), line = 둘레의 어두운 선 (0 = 없음, 작을수록 짙다) */
export interface StampOpt {
  flip?: boolean;
  rot?: number;
  line?: number;
}
/** band = 주름의 간격(점), wide = 주름 하나의 폭 (없으면 번갈아 칠한다), phase = 주름을 밀기 */
export interface TubeOpt {
  band?: number;
  wide?: number;
  glow?: number;
  line?: number;
  phase?: number;
  tight?: number;
}

/** 관의 한 점 (u: 0 → 1). 돌려주는 값은 [x, y, 방향 x, 방향 y] */
export function along(p: readonly number[], u: number, t = 0.5): [number, number, number, number] {
  const m = p.length / 2 - 1,
    q = Math.min(m - 1e-4, Math.max(0, u * m)),
    s = Math.floor(q),
    a = q - s,
    g = (i: number, k: number) => p[Math.max(0, Math.min(m, i)) * 2 + k];
  const e = (k: number) => {
    const p0 = g(s, k),
      p1 = g(s + 1, k),
      m0 = (p1 - g(s - 1, k)) * t,
      m1 = (g(s + 2, k) - p0) * t,
      a2 = a * a,
      a3 = a2 * a;
    return [
      (2 * a3 - 3 * a2 + 1) * p0 + (a3 - 2 * a2 + a) * m0 + (3 * a2 - 2 * a3) * p1 + (a3 - a2) * m1,
      (6 * a2 - 6 * a) * (p0 - p1) + (3 * a2 - 4 * a + 1) * m0 + (3 * a2 - 2 * a) * m1,
    ];
  };
  const [x, dx] = e(0),
    [y, dy] = e(1),
    l = Math.hypot(dx, dy) || 1;
  return [x, y, dx / l, dy / l];
}

const POOL_GEO = new THREE.PlaneGeometry(1, 1);
let _pool: THREE.DataTexture | null = null;
function poolTex() {
  if (_pool) return _pool;
  const n = 48,
    d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2)),
        a = (1 - r) * (1 - r) * (1 + r) * 255;
      d.set([a, a, a, 255], (y * n + x) * 4);
    }
  _pool = new THREE.DataTexture(d, n, n);
  _pool.magFilter = _pool.minFilter = THREE.LinearFilter;
  _pool.needsUpdate = true;
  return _pool;
}

let _look = new Int16Array(4096);

export class Ink {
  readonly mesh: THREE.Mesh;
  readonly mat: ActorMaterial;
  /** 보는 쪽: -1 이면 모든 그림을 좌우로 뒤집는다 (뒤집히면 안 되는 글자는 잠깐 1 로 두고 그린다) */
  face: 1 | -1 = 1;
  /** 칸마다: 채워졌는가 · 색 · 빛남 · 면의 기울기 (…2 는 remap 할 때 바꿔 쓰는 짝) */
  private on: Uint8Array;
  private c: Float32Array;
  private g: Float32Array;
  private n: Float32Array;
  private on2: Uint8Array;
  private c2: Float32Array;
  private g2: Float32Array;
  private n2: Float32Array;
  /** 관을 그릴 때: 칸마다 가장 가까운 곳까지의 거리 · 방향 · 길이. ver 가 v 와 다르면 지난 관의 값이다 */
  private best: Float32Array;
  private bn: Float32Array;
  private ver: Int32Array;
  private v = 0;
  private hit: Int32Array;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private am: THREE.BufferAttribute;
  private geo = new THREE.BufferGeometry();

  /** w × h 점짜리 화판. 바닥 아래(y < 0)는 그리지 않는다 */
  constructor(
    readonly w: number,
    readonly h: number,
    edge: string,
    readonly cap = 3400,
  ) {
    const n = w * h;
    this.on = new Uint8Array(n);
    this.c = new Float32Array(n * 3);
    this.g = new Float32Array(n);
    this.n = new Float32Array(n * 2);
    this.on2 = new Uint8Array(n);
    this.c2 = new Float32Array(n * 3);
    this.g2 = new Float32Array(n);
    this.n2 = new Float32Array(n * 2);
    this.best = new Float32Array(n);
    this.bn = new Float32Array(n * 3);
    this.ver = new Int32Array(n);
    this.hit = new Int32Array(n);
    const dyn = (k: number) => new THREE.BufferAttribute(new Float32Array(cap * 4 * k), k).setUsage(THREE.DynamicDrawUsage),
      ix = new Uint32Array(cap * 6);
    for (let i = 0; i < cap; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    this.pos = dyn(3);
    this.nor = dyn(3);
    this.col = dyn(3);
    this.am = dyn(4);
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('normal', this.nor);
    this.geo.setAttribute('color', this.col);
    this.geo.setAttribute('aMat', this.am);
    this.geo.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mat = actorMaterial(edge);
    this.mat.shadowSide = THREE.DoubleSide; // 얇은 판 한 장이라 앞면으로 그림자를 만든다
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.poolMat?.dispose();
  }

  private poolMat: THREE.MeshBasicMaterial | null = null;
  private poolMesh: THREE.Mesh | null = null;
  /** 바닥에 번지는 빛 웅덩이. 처음 부를 때 만든다 (k = 세기, w = 폭 px) */
  pool(root: THREE.Object3D, c: Rgb, k: number, w: number) {
    if (!this.poolMesh) {
      this.poolMat = new THREE.MeshBasicMaterial({ map: poolTex(), transparent: true, depthWrite: false, ...ADD });
      this.poolMesh = new THREE.Mesh(POOL_GEO, this.poolMat);
      this.poolMesh.rotation.x = -Math.PI / 2;
      this.poolMesh.position.set(0, 0.8, 4);
      root.add(this.poolMesh);
    }
    const u = this.mat.u;
    k *= u.uFade.value * (1 - u.uGhost.value) * (1 - u.uDissolve.value);
    this.poolMesh.visible = k > 0.01;
    this.poolMat!.color.setRGB(c[0] * k, c[1] * k, c[2] * k);
    this.poolMesh.scale.set(w, w * 0.42, 1);
  }

  private odd = false;
  /** 이번 프레임에 다시 그릴까: 두 프레임에 한 번이면 충분하다 (손으로 찍은 애니메이션 같고 값도 싸다). 쏘거나 맞은 순간은 바로 */
  due(now: boolean) {
    this.odd = !this.odd;
    return now || this.odd;
  }
  clear(face: 1 | -1 = 1) {
    this.on.fill(0);
    this.face = face;
  }
  /** 화판의 칸 번호 (밖이면 -1) */
  private at(x: number, y: number) {
    const X = (this.face > 0 ? x : -1 - x) + (this.w >> 1),
      i = y * this.w + X;
    return X < 0 || y < 0 || X >= this.w || y >= this.h ? -1 : i;
  }
  has(x: number, y: number) {
    const i = this.at(x, y);
    return i >= 0 && this.on[i] > 0;
  }

  put(x: number, y: number, c: Rgb, glow = 0, nx = 0, ny = 0) {
    const i = this.at(x, y);
    if (i < 0) return;
    this.on[i] = 1;
    this.c[i * 3] = c[0];
    this.c[i * 3 + 1] = c[1];
    this.c[i * 3 + 2] = c[2];
    this.g[i] = glow;
    this.n[i * 2] = nx * this.face;
    this.n[i * 2 + 1] = ny;
  }
  erase(x: number, y: number) {
    const i = this.at(x, y);
    if (i >= 0) this.on[i] = 0;
  }
  /** 이미 그려진 점을 어둡게 (겹친 조각 사이의 안쪽 선) */
  dim(x: number, y: number, k: number) {
    const i = this.at(x, y);
    if (i < 0 || !this.on[i]) return;
    this.c[i * 3] *= k;
    this.c[i * 3 + 1] *= k;
    this.c[i * 3 + 2] *= k * 1.15;
    this.g[i] *= k;
  }

  /** 그림 조각을 찍는다. 돌릴 때는 칸마다 점을 다시 고른다 (점이 비스듬해지지 않는다) */
  stamp(s: Sprite, x: number, y: number, o: StampOpt = {}) {
    x = Math.round(x);
    y = Math.round(y);
    const f = o.flip ? -1 : 1,
      line = o.line ?? 0.22,
      one = (i: number, px: number, py: number, nx: number, ny: number) => this.put(px, py, s.c[i], s.g[i], nx, ny);
    if (!o.rot) {
      if (line > 0 && line < 1) for (let i = 0; i < s.bx.length; i++) this.dim(x + (f > 0 ? s.bx[i] : -1 - s.bx[i]), y + s.by[i], line);
      for (let i = 0; i < s.x.length; i++) one(i, x + (f > 0 ? s.x[i] : -1 - s.x[i]), y + s.y[i], s.nx[i] * f, s.ny[i]);
      return;
    }
    // 돌린 뒤의 테두리 상자를 구하고, 칸마다 원래 그림의 어느 점인지 거꾸로 찾는다
    const cs = Math.cos(o.rot),
      sn = Math.sin(o.rot),
      xl = f > 0 ? -s.ax : s.ax - s.w,
      yl = s.ay - s.h;
    let i0 = 99,
      i1 = -99,
      j0 = 99,
      j1 = -99;
    for (let q = 0; q < 4; q++) {
      const a = xl + (q & 1) * s.w,
        b = yl + (q >> 1) * s.h,
        u = a * cs - b * sn,
        w = a * sn + b * cs;
      i0 = Math.min(i0, u);
      i1 = Math.max(i1, u);
      j0 = Math.min(j0, w);
      j1 = Math.max(j1, w);
    }
    i0 = Math.floor(i0) - 2;
    j0 = Math.floor(j0) - 2;
    const W = Math.ceil(i1) + 3 - i0,
      H = Math.ceil(j1) + 3 - j0,
      m = _look.length < W * H ? (_look = new Int16Array(W * H)) : _look;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = i + i0 + 0.5,
          b = j + j0 + 0.5,
          u = Math.floor((a * cs + b * sn) * f) + s.ax,
          w = s.ay - 1 - Math.floor(b * cs - a * sn);
        m[j * W + i] = u < 0 || w < 0 || u >= s.w || w >= s.h ? -1 : s.map[w * s.w + u];
      }
    if (line > 0 && line < 1)
      for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
          const q = j * W + i;
          if (m[q] < 0 && (m[q - 1] >= 0 || m[q + 1] >= 0 || m[q - W] >= 0 || m[q + W] >= 0)) this.dim(x + i + i0, y + j + j0, line);
        }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const q = m[j * W + i];
        if (q >= 0) {
          const a = s.nx[q] * f,
            b = s.ny[q];
          one(q, x + i + i0, y + j + j0, a * cs - b * sn, a * sn + b * cs);
        }
      }
  }

  /** 점들을 부드럽게 잇는 관(케이블). p = [x0, y0, x1, y1, …], 굵기 r0 → r1, 색은 어두운 것부터 밝은 것까지 4단 */
  tube(p: readonly number[], r0: number, r1: number, col: readonly Rgb[], o: TubeOpt = {}) {
    const m = p.length / 2 - 1,
      v = ++this.v,
      { ver, best, bn, hit } = this,
      hw = this.w >> 1,
      F = this.face;
    let cnt = 0,
      len = 0,
      lx = p[0],
      ly = p[1];
    const P1 = (i: number, a: number) => p[Math.max(0, Math.min(m, i)) * 2 + a];
    for (let s = 0; s < m; s++) {
      const x0 = P1(s, 0),
        y0 = P1(s, 1),
        x1 = P1(s + 1, 0),
        y1 = P1(s + 1, 1),
        t = o.tight ?? 0.5,
        n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (r0 > 1.5 ? 0.8 : 0.55)));
      const ax = (x1 - P1(s - 1, 0)) * t,
        ay = (y1 - P1(s - 1, 1)) * t,
        bx = (P1(s + 2, 0) - x0) * t,
        by = (P1(s + 2, 1) - y0) * t;
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          u2 = u * u,
          u3 = u2 * u,
          a = 2 * u3 - 3 * u2 + 1,
          b = u3 - 2 * u2 + u,
          c = -2 * u3 + 3 * u2,
          d = u3 - u2;
        const x = a * x0 + b * ax + c * x1 + d * bx,
          y = a * y0 + b * ay + c * y1 + d * by,
          R = r0 + (r1 - r0) * ((s + u) / m);
        len += Math.hypot(x - lx, y - ly);
        lx = x;
        ly = y;
        // 이 점 둘레의 칸마다 관의 겉에서 얼마나 떨어졌는지 잰다 (안쪽 고리라 칸 번호를 직접 센다)
        const xa = Math.max(-hw, Math.floor(x - R - 1)),
          xb = Math.min(hw - 1, Math.floor(x + R + 1)),
          ya = Math.max(0, Math.floor(y - R - 1)),
          yb = Math.min(this.h - 1, Math.floor(y + R + 1)),
          far = (R + 1) * (R + 1),
          iR = 1 / Math.max(R, 1);
        for (let cy = ya; cy <= yb; cy++) {
          const dy = cy + 0.5 - y,
            dy2 = dy * dy,
            row = cy * this.w + hw;
          for (let cx = xa; cx <= xb; cx++) {
            const dx = cx + 0.5 - x,
              d2 = dx * dx + dy2;
            if (d2 >= far) continue;
            const j = row + (F > 0 ? cx : -1 - cx);
            if (ver[j] !== v) {
              ver[j] = v;
              best[j] = 9;
              hit[cnt++] = j;
            }
            const q = Math.sqrt(d2) - R;
            if (q < best[j]) {
              best[j] = q;
              bn[j * 3] = dx * iR * F;
              bn[j * 3 + 1] = dy * iR;
              bn[j * 3 + 2] = len;
            }
          }
        }
      }
    }
    const line = o.line ?? 0.25;
    for (let i = 0; i < cnt; i++) {
      const j = this.hit[i],
        q = this.best[j];
      if (q > 0) {
        if (this.on[j] && q < 0.75 && line < 1) {
          this.c[j * 3] *= line;
          this.c[j * 3 + 1] *= line;
          this.c[j * 3 + 2] *= line * 1.15;
          this.g[j] *= line;
        }
        continue;
      }
      const nx = this.bn[j * 3],
        ny = this.bn[j * 3 + 1],
        l = nx * -0.42 + ny * 0.82;
      let k = l > 0.42 ? 3 : l > -0.02 ? 2 : l > -0.5 ? 1 : 0;
      if (o.band) {
        const w = o.band,
          e = (((this.bn[j * 3 + 2] + (o.phase ?? 0)) % w) + w) % w;
        if (e < (o.wide ?? w / 2)) k = Math.max(0, k - 1);
      }
      const c = col[Math.min(k, col.length - 1)];
      this.on[j] = 1;
      this.c[j * 3] = c[0];
      this.c[j * 3 + 1] = c[1];
      this.c[j * 3 + 2] = c[2];
      this.g[j] = o.glow ?? 0;
      this.n[j * 2] = nx * 0.8;
      this.n[j * 2 + 1] = ny * 0.8;
    }
  }

  /** 곧은 줄 (한 점 굵기) */
  seg(x0: number, y0: number, x1: number, y1: number, c: Rgb, glow = 0) {
    x0 = Math.floor(x0);
    y0 = Math.floor(y0);
    x1 = Math.floor(x1);
    y1 = Math.floor(y1);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c, glow);
  }
  rect(x: number, y: number, w: number, h: number, c: Rgb, glow = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, glow);
  }
  /** 빛이 번져 물든 자리: 가까울수록 점무늬가 촘촘하다. top 보다 위는 건드리지 않는다 */
  light(x: number, y: number, r: number, c: Rgb, k: number, glow = 0.5, top = 999) {
    for (let j = Math.floor(y - r); j <= Math.min(top, y + r); j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        const q = this.at(i, j);
        if (q < 0 || !this.on[q] || this.g[q] > 0.9) continue;
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - y) / r;
        if (d >= 1) continue;
        const a = (1 - d) * k,
          st = Math.floor(a * 4 + (BAYER[((j & 3) << 2) | (i & 3)] + 0.5) / 16) / 4;
        if (st <= 0) continue;
        const m = Math.min(0.75, st * 0.8),
          b = q * 3;
        this.c[b] += (c[0] * 0.8 - this.c[b]) * m;
        this.c[b + 1] += (c[1] * 0.8 - this.c[b + 1]) * m;
        this.c[b + 2] += (c[2] * 0.8 - this.c[b + 2]) * m;
        this.g[q] = Math.max(this.g[q], glow * st);
      }
  }
  /** remap 안에서: 옮기기 전 그림에 그 점이 있었는가 */
  held(x: number, y: number) {
    const i = this.at(x, y);
    return i >= 0 && this.on2[i] > 0;
  }
  /** 그린 것을 통째로 다시 배치한다: 칸 (x, y) 에 올 원래 칸을 out 에 적고 true (없으면 false). 찢기 · 접기 · 기울이기 */
  remap(f: (x: number, y: number, out: [number, number]) => boolean) {
    const o: [number, number] = [0, 0];
    [this.on, this.on2] = [this.on2, this.on];
    [this.c, this.c2] = [this.c2, this.c];
    [this.g, this.g2] = [this.g2, this.g];
    [this.n, this.n2] = [this.n2, this.n];
    this.on.fill(0);
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const X = i - (this.w >> 1),
          x = this.face > 0 ? X : -1 - X;
        if (!f(x, j, o)) continue;
        const s = this.at(Math.floor(o[0]), Math.floor(o[1]));
        if (s < 0 || !this.on2[s]) continue;
        const d = j * this.w + i;
        this.on[d] = 1;
        this.g[d] = this.g2[s];
        for (let k = 0; k < 3; k++) this.c[d * 3 + k] = this.c2[s * 3 + k];
        this.n[d * 2] = this.n2[s * 2];
        this.n[d * 2 + 1] = this.n2[s * 2 + 1];
      }
  }

  /** 채워진 점을 메시로 옮긴다 (옆으로 똑같은 점은 하나로 잇는다) */
  flush() {
    const { w, h, on, c, g, n } = this,
      p = this.pos.array as Float32Array,
      N = this.nor.array as Float32Array,
      C = this.col.array as Float32Array,
      A = this.am.array as Float32Array,
      hx = w >> 1;
    let q = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w && q < this.cap;) {
        const s = j * w + i;
        if (!on[s]) {
          i++;
          continue;
        }
        let e = i + 1;
        while (e < w) {
          const t = j * w + e;
          if (!on[t] || g[t] !== g[s] || c[t * 3] !== c[s * 3] || c[t * 3 + 1] !== c[s * 3 + 1] || n[t * 2] !== n[s * 2] || n[t * 2 + 1] !== n[s * 2 + 1]) break;
          e++;
        }
        const x0 = (i - hx) * P,
          x1 = (e - hx) * P,
          y0 = j * P,
          y1 = y0 + P,
          nx = n[s * 2],
          ny = n[s * 2 + 1],
          L = 1 / Math.sqrt(nx * nx + ny * ny + 1),
          a = q * 12,
          b = q * 16;
        p[a] = x0;
        p[a + 1] = y0;
        p[a + 3] = x1;
        p[a + 4] = y0;
        p[a + 6] = x1;
        p[a + 7] = y1;
        p[a + 9] = x0;
        p[a + 10] = y1;
        for (let k = 0; k < 4; k++) {
          const o = a + k * 3;
          N[o] = nx * L;
          N[o + 1] = ny * L;
          N[o + 2] = L;
          C[o] = c[s * 3];
          C[o + 1] = c[s * 3 + 1];
          C[o + 2] = c[s * 3 + 2];
          const r = b + k * 4;
          A[r] = 0.85;
          A[r + 2] = g[s];
        }
        q++;
        i = e;
      }
    this.geo.setDrawRange(0, q * 6);
    for (const [t, k] of [
      [this.pos, 12],
      [this.nor, 12],
      [this.col, 12],
      [this.am, 16],
    ] as const) {
      t.clearUpdateRanges();
      t.addUpdateRange(0, Math.max(1, q) * k);
      t.needsUpdate = true;
    }
  }
}
