// 도형 상자: 작은 도형(모서리를 깎은 상자 · 원통 · 돌려 만든 도형 …)을 모아 메시 하나로 합친다.
// - 색 · 거칠기 · 금속 · 빛남은 꼭짓점에 적는다 (재질 하나로 여러 재료를 그린다 → 그리기 호출이 적다)
// - 뼈(bone)를 만들고 뼈마다 도형을 붙이면 움직이는 캐릭터(SkinnedMesh 하나)가 된다
// 단위는 시뮬레이션과 같은 px. x 오른쪽, y 위, z 는 화면 앞쪽.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { P, PAL } from './pixel.ts';

/** 재료: 색, 거칠기(0 매끈 ~ 1 거침), 금속(0~1), 빛남(0 = 안 빛남, 1 = 제 색으로, 2 이상 = 번짐), 깜빡임 속도(0 = 없음) */
export interface Mat { c: string | number; rough?: number; metal?: number; glow?: number; blink?: number }
/** 놓는 법: r = 모서리 깎기(px), rx · ry · rz = 돌리기(라디안), s = 크기 */
export interface Opt { r?: number; rx?: number; ry?: number; rz?: number; s?: number | [number, number, number]; seg?: number }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

interface BoneDef { name: string; parent: number; x: number; y: number; z: number; wx: number; wy: number; wz: number }

/** 뼈대 원본: 여러 캐릭터가 도형을 함께 쓰고, 뼈만 따로 갖는다 */
export interface RigTemplate { geo: THREE.BufferGeometry; bones: BoneDef[] }
export interface RigInstance { mesh: THREE.SkinnedMesh; bone: Record<string, THREE.Bone>; rest: Record<string, THREE.Vector3> }

export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private bones: BoneDef[] = [];
  private cur = -1;

  // ---------- 자리 ----------
  /** 이 안에서 놓는 것은 모두 (x, y, z) 만큼 옮기고 돌려서 놓는다 */
  at(x: number, y: number, z: number, f: () => void, o: Opt = {}) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(this.mtx(x, y, z, o)));
    try { f(); } finally { this.stack.pop(); }
    return this;
  }
  private mtx(x: number, y: number, z: number, o: Opt) {
    const s = o.s ?? 1;
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0); _q.setFromEuler(_e);
    if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
  }

  // ---------- 뼈 ----------
  /** 뼈를 점 단위 자리로 만든다 (pix 로 그린 캐릭터용) */
  joint(name: string, parent: string | null, x: number, y: number, z = 0) { return this.bone(name, parent, x * P, y * P, z * P); }
  /** 뼈를 만들고(부모 뼈 기준 자리), 이어서 놓는 도형을 그 뼈에 붙인다. 도형의 자리는 뼈의 관절이 원점이다 */
  bone(name: string, parent: string | null, x: number, y: number, z: number) {
    const pi = parent === null ? -1 : this.bones.findIndex(b => b.name === parent);
    if (parent !== null && pi < 0) throw new Error(`뼈가 없어요: ${parent}`);
    const p = pi >= 0 ? this.bones[pi] : null;
    this.bones.push({ name, parent: pi, x, y, z, wx: (p?.wx ?? 0) + x, wy: (p?.wy ?? 0) + y, wz: (p?.wz ?? 0) + z });
    this.cur = this.bones.length - 1;
    return this;
  }
  /** 이미 만든 뼈에 이어 붙인다 */
  on(name: string) { const i = this.bones.findIndex(b => b.name === name); if (i < 0) throw new Error(`뼈가 없어요: ${name}`); this.cur = i; return this; }

  // ---------- 도형 ----------
  /** 어떤 도형이든 더한다 (도형은 이 안에서 바꾸므로 넘긴 뒤에 다시 쓰지 않는다) */
  add(g: THREE.BufferGeometry, m: Mat, x = 0, y = 0, z = 0, o: Opt = {}) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const keepUv = g.userData.uv === true;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && keepUv)) g.deleteAttribute(k);
    g.morphAttributes = {}; g.clearGroups();
    const n = g.attributes.position.count;
    if (!g.index) { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
    _m.multiplyMatrices(this.stack[this.stack.length - 1], this.mtx(x, y, z, o));
    g.applyMatrix4(_m);
    if (_m.determinant() < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    const col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
    _c.set(m.c); // 색은 선형 공간으로 바뀐다
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      mat[i * 4] = m.rough ?? 0.7; mat[i * 4 + 1] = m.metal ?? 0; mat[i * 4 + 2] = m.glow ?? 0; mat[i * 4 + 3] = m.blink ?? 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
    if (!keepUv) planarUv(g);
    if (this.cur >= 0) {
      const b = this.bones[this.cur];
      g.translate(b.wx, b.wy, b.wz);
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = this.cur; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    this.parts.push(g);
    return this;
  }
  /** 상자 (가운데 기준). o.r 만큼 모서리를 둥글게 깎는다 */
  box(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, o: Opt = {}) {
    const r = Math.min(o.r ?? 0, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
    return this.add(r > 0 ? new RoundedBoxGeometry(w, h, d, o.seg ?? 1, r) : new THREE.BoxGeometry(w, h, d), m, x, y, z, o);
  }
  /** 큰 면이 잘게 나뉜 상자: 구운 빛(bake.ts)이 부드럽게 번지도록 cell px 마다 꼭짓점을 둔다 */
  slab(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, cell = 16, o: Opt = {}) {
    const n = (v: number) => Math.max(1, Math.ceil(v / cell));
    return this.add(new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)), m, x, y, z, o);
  }
  /** 앞(+z)을 보는 판. cell 마다 나눈다 (rx: -π/2 면 바닥) */
  plane(w: number, h: number, x: number, y: number, z: number, m: Mat, cell = 0, o: Opt = {}) {
    const n = (v: number) => (cell ? Math.max(1, Math.ceil(v / cell)) : 1);
    return this.add(new THREE.PlaneGeometry(w, h, n(w), n(h)), m, x, y, z, o);
  }
  /** 원통 (가운데 기준, y 방향으로 섬) */
  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, m: Mat, o: Opt = {}) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 14), m, x, y, z, o);
  }
  sphere(r: number, x: number, y: number, z: number, m: Mat, o: Opt = {}) {
    const s = o.seg ?? 14; return this.add(new THREE.SphereGeometry(r, s, Math.max(6, Math.round(s * 0.7))), m, x, y, z, o);
  }
  /** 알약 모양 (y 방향으로 섬. len = 가운데 기둥 길이) */
  capsule(r: number, len: number, x: number, y: number, z: number, m: Mat, o: Opt = {}) {
    return this.add(new THREE.CapsuleGeometry(r, len, 4, o.seg ?? 10), m, x, y, z, o);
  }
  /** 두 점을 잇는 알약 · 막대 */
  rod(a: [number, number, number], b: [number, number, number], r: number, m: Mat, seg = 8, r2 = r) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), len = d.length();
    const g = new THREE.CylinderGeometry(r2, r, len, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const c = va.add(vb).multiplyScalar(0.5);
    return this.add(g, m, c.x, c.y, c.z);
  }
  /** 돌려 만든 도형: [반지름, 높이] 점들을 y 축으로 돌린다 (컵 · 화분 · 등갓) */
  lathe(pts: [number, number][], x: number, y: number, z: number, m: Mat, o: Opt = {}) {
    return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o.seg ?? 16), m, x, y, z, o);
  }
  /** 점들을 부드럽게 잇는 관 (전선 · 배관) */
  tube(pts: [number, number, number][], r: number, m: Mat, seg = 5, len = pts.length * 6) {
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), len, r, seg), m);
  }
  torus(R: number, r: number, x: number, y: number, z: number, m: Mat, o: Opt = {}, arc = Math.PI * 2) {
    return this.add(new THREE.TorusGeometry(R, r, 8, o.seg ?? 20, arc), m, x, y, z, o);
  }
  /** 옆모습을 두께 d 로 밀어 낸 도형 (가운데가 z = 0). bevel = 모서리 깎기 */
  extrude(pts: [number, number][] | THREE.Shape, d: number, x: number, y: number, z: number, m: Mat, bevel = 0, o: Opt = {}, curve = 4) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, d - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve });
    g.translate(0, 0, -(d - bevel * 2) / 2);
    return this.add(g, m, x, y, z, o);
  }
  /** 그림판(atlas)의 한 칸을 붙인 판. glow > 0 이면 화면처럼 빛난다 */
  decal(uv: AtlasRect, w: number, h: number, x: number, y: number, z: number, glow = 0, o: Opt & { tint?: string | number; rough?: number; blink?: number } = {}) {
    const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.setXY(i, uv.u0 + (uv.u1 - uv.u0) * a.getX(i), uv.v0 + (uv.v1 - uv.v0) * a.getY(i));
    g.userData.uv = true;
    return this.add(g, { c: o.tint ?? '#ffffff', rough: o.rough ?? 0.6, glow, blink: o.blink ?? 0 }, x, y, z, o);
  }

  /**
   * 픽셀 그림을 도형으로: 글자 격자(글자 하나 = 점 하나, 색은 PAL)를 두께 d(점)로 쌓는다. 좌표 · 크기는 모두 '점' 단위다.
   * (ax, ay) = 그림의 어느 점이 원점(뼈의 관절)에 오는지. 왼쪽 위가 (0, 0), 아래가 + 다. 예: 팔이면 어깨의 자리.
   * 가장자리로 갈수록 면이 살짝 돌아간 것으로 쳐서(round) 빛을 받으면 둥글게 보인다. glow = 빛나는 글자들과 세기.
   */
  pix(rows: readonly string[], ax: number, ay: number, o: { d?: number; z?: number; round?: number; rough?: number; metal?: number; glow?: Record<string, number>; blink?: number; pal?: Record<string, string>; x?: number; y?: number } = {}) {
    const h = rows.length, w = Math.max(...rows.map(r => r.length)), at = (x: number, y: number) => { const c = rows[y]?.[x]; return c === undefined || c === '.' || c === ' ' ? '' : c; };
    const d = o.d ?? 3, z0 = (o.z ?? 0) - d / 2, z1 = z0 + d, k = o.round ?? 0.85, ox = o.x ?? 0, oy = o.y ?? 0;
    // 가장자리까지의 거리로 면의 기울기를 만든다
    const inside = (x: number, y: number) => (at(x, y) ? 1 : 0), tilt = (x: number, y: number) => { let nx = 0, ny = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const e = 1 - inside(x + i, y + j); nx += i * e; ny -= j * e; } return [nx / 14, ny / 14]; };
    const byMat = new Map<string, { pos: number[]; nor: number[] }>();
    const quad = (c: string, p: number[], n: number[]) => { let m = byMat.get(c); if (!m) { m = { pos: [], nor: [] }; byMat.set(c, m); } for (const i of [0, 1, 2, 0, 2, 3]) { m.pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); m.nor.push(...n); } };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = at(x, y); if (!c) continue;
      const a = x - ax + ox, b = a + 1, t = ay - y - oy, u = t - 1, [tx, ty] = tilt(x, y), L = Math.hypot(tx * k, ty * k, 1), n = [tx * k / L, ty * k / L, 1 / L];
      quad(c, [a, u, z1, b, u, z1, b, t, z1, a, t, z1], n);
      quad(c, [b, u, z0, a, u, z0, a, t, z0, b, t, z0], [n[0], n[1], -n[2]]);
      if (!at(x - 1, y)) quad(c, [a, u, z0, a, u, z1, a, t, z1, a, t, z0], [-1, 0, 0]);
      if (!at(x + 1, y)) quad(c, [b, u, z1, b, u, z0, b, t, z0, b, t, z1], [1, 0, 0]);
      if (!at(x, y - 1)) quad(c, [a, t, z1, b, t, z1, b, t, z0, a, t, z0], [0, 1, 0]);
      if (!at(x, y + 1)) quad(c, [a, u, z0, b, u, z0, b, u, z1, a, u, z1], [0, -1, 0]);
    }
    const pal = o.pal ? { ...PAL, ...o.pal } : PAL;
    for (const [c, m] of byMat) {
      const col = pal[c]; if (!col) throw new Error(`팔레트에 없는 글자: ${c}`);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos.map(v => v * P), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
      this.add(g, { c: col, rough: o.rough ?? 0.85, metal: o.metal ?? 0, glow: o.glow?.[c] ?? 0, blink: o.glow?.[c] ? o.blink ?? 0 : 0 });
    }
    return this;
  }

  get empty() { return this.parts.length === 0; }

  // ---------- 합치기 ----------
  /** 움직이지 않는 메시용으로 합친다 */
  build(): THREE.BufferGeometry {
    const g = this.parts.length ? mergeGeometries(this.parts, false) : new THREE.BufferGeometry();
    if (!g) throw new Error('도형을 합치지 못했어요');
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
  /** 뼈대 원본으로 합친다 (instantiate 로 캐릭터마다 뼈를 만든다) */
  rig(): RigTemplate { return { bones: this.bones, geo: this.build() }; }
}

/** 원본에서 캐릭터 하나를 만든다 */
export function instantiate(t: RigTemplate, mat: THREE.Material): RigInstance {
  const bones = t.bones.map(d => { const b = new THREE.Bone(); b.name = d.name; b.position.set(d.x, d.y, d.z); return b; });
  t.bones.forEach((d, i) => { if (d.parent >= 0) bones[d.parent].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(t.geo, mat);
  bones.forEach((b, i) => { if (t.bones[i].parent < 0) mesh.add(b); });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  const bone: Record<string, THREE.Bone> = {}, rest: Record<string, THREE.Vector3> = {};
  bones.forEach(b => { bone[b.name] = b; rest[b.name] = b.position.clone(); });
  return { mesh, bone, rest };
}

/** 세계 자리로 무늬 좌표를 매긴다 (면이 가장 많이 보는 축으로 비춘다. 64px 에 한 바퀴) */
function planarUv(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) { uv[i * 2] = x / 64; uv[i * 2 + 1] = -z / 64; }
    else if (ax >= az) { uv[i * 2] = z / 64; uv[i * 2 + 1] = y / 64; }
    else { uv[i * 2] = x / 64; uv[i * 2 + 1] = y / 64; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// ---------- 그림판 ----------
export interface AtlasRect { u0: number; v0: number; u1: number; v1: number }
/**
 * 화면 · 간판 · 포스터 · 쪽지 그림을 한 장의 캔버스에 모은다 (방마다 하나).
 * 화면의 점 하나가 4/3px 이므로, 그림도 1px 당 0.75점으로 그려야 점이 맞는다 (props.ts 의 poster 가 맞춰 준다).
 */
export class Atlas {
  readonly cv = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private x = 2; private y = 2; private row = 0;
  private tex: THREE.CanvasTexture | null = null;
  constructor(readonly w = 1024, readonly h = 512) { this.cv.width = w; this.cv.height = h; this.ctx = this.cv.getContext('2d')!; }
  /** w × h 픽셀 칸을 하나 얻어 그린다. 자리가 없으면 마지막 칸을 돌려준다 */
  draw(w: number, h: number, f: (c: CanvasRenderingContext2D, w: number, h: number) => void): AtlasRect {
    if (this.x + w + 2 > this.w) { this.x = 2; this.y += this.row + 4; this.row = 0; }
    if (this.y + h + 2 > this.h) { console.warn('그림판이 가득 찼어요'); return { u0: 0, v0: 0, u1: 0.001, v1: 0.001 }; }
    const { x, y } = this, c = this.ctx;
    c.save(); c.beginPath(); c.rect(x - 1, y - 1, w + 2, h + 2); c.clip(); c.translate(x, y);
    f(c, w, h); c.restore();
    this.x += w + 4; this.row = Math.max(this.row, h);
    if (this.tex) this.tex.needsUpdate = true;
    return { u0: x / this.w, v0: 1 - (y + h) / this.h, u1: (x + w) / this.w, v1: 1 - y / this.h };
  }
  texture() {
    if (!this.tex) { this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; }
    return this.tex;
  }
  dispose() { this.tex?.dispose(); this.tex = null; }
}
