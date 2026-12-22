// 방의 뼈대: 타일 지도 → 벽 · 바닥 · 천장 · 발판 · 기둥 · 책상 · 등. 건물을 세로로 자른 단면처럼 보인다.
// 판정은 타일(32px 칸)이므로, 막힌 것의 앞모습은 반드시 그 칸에 꼭 맞아야 한다 (보이는 대로 막힌다).
import * as THREE from 'three';
import { TILE } from '../../../shared/level.ts';
import type { RoomMsg } from '../../../shared/protocol.ts';
import { Atlas, Kit, type Mat } from '../kit.ts';
import { Baker, type Practical } from '../bake.ts';
import { glowMaterial, OVER, staticMaterial } from '../materials.ts';
import { surface } from './surfaces.ts';
import { BACK_Z, FRONT_Z, SOLID_Z, type Dress, type DressCtx, type SolidBox } from './types.ts';
import { buildSky } from './sky.ts';
import { buildReadables } from './readables.ts';

/** 단면(잘린 면)의 색: 거의 검정. 안쪽의 밝은 방에 눈이 가게 한다 */
const CUT: Mat = { c: '#08080d', rough: 0.95 };
const EDGE: Mat = { c: '#3a3d55', rough: 0.6 };

/** 이어진 막힌 칸들 (타일 단위) */
export interface Seg { x: number; y: number; w: number; h: number }
/** 방 안의 벽 타일을 쓰임새로 나눈다: 허공의 발판 · 바닥에서 솟은 기둥 · 천장에서 내려온 벽 */
export function classify(r: { w: number; h: number }, t: Uint8Array) {
  const wall = (x: number, y: number) => t[y * r.w + x] === 1;
  const kind = new Map<number, 'platform' | 'column' | 'hang'>();
  for (let y = 1; y < r.h - 1; y++) for (let x = 1; x < r.w - 1; x++) {
    if (!wall(x, y)) continue;
    let up = y; while (up > 0 && wall(x, up)) up--;
    if (up === 0 && wall(x, 0)) { kind.set(y * r.w + x, 'hang'); continue; }
    let a = x, b = x; while (a > 1 && wall(a - 1, y)) a--; while (b < r.w - 2 && wall(b + 1, y)) b++;
    kind.set(y * r.w + x, b - a >= 2 ? 'platform' : wall(x, y + 1) ? 'column' : 'platform');
  }
  const take = (k: string): Seg[] => {
    const out: Seg[] = [], done = new Set<number>();
    for (let y = 1; y < r.h - 1; y++) for (let x = 1; x < r.w - 1; x++) {
      const i = y * r.w + x; if (kind.get(i) !== k || done.has(i)) continue;
      const is = (xx: number, yy: number) => xx < r.w - 1 && yy < r.h - 1 && kind.get(yy * r.w + xx) === k && !done.has(yy * r.w + xx);
      let w = 1, h = 1;
      if (k === 'platform') while (is(x + w, y)) w++;
      else { while (is(x, y + h)) h++; for (;;) { let ok = true; for (let j = 0; j < h; j++) if (!is(x + w, y + j)) ok = false; if (!ok || is(x + w, y + h)) break; w++; } }
      for (let j = 0; j < h; j++) for (let q = 0; q < w; q++) done.add((y + j) * r.w + x + q);
      out.push({ x, y, w, h });
    }
    return out;
  };
  return { platforms: take('platform'), columns: take('column'), hangs: take('hang') };
}
/** 책상 칸을 가로로 이어 묶는다. tall = 두 칸 높이 */
export function deskRuns(r: { w: number; h: number }, t: Uint8Array) {
  const out: { x: number; y: number; w: number; tall: boolean }[] = [], d = (x: number, y: number) => t[y * r.w + x] === 2;
  for (let x = 0; x < r.w; x++) for (let y = 0; y < r.h; y++) if (d(x, y) && !d(x, y + 1)) {
    const tall = d(x, y - 1), last = out[out.length - 1];
    if (last && last.y === y && last.x + last.w === x && last.tall === tall) last.w++; else out.push({ x, y, w: 1, tall });
  }
  return out;
}

export interface BuiltRoom {
  group: THREE.Group; baker: Baker; dress: Dress;
  /** 유리 타일 번호 → 판 */
  glass: Map<number, THREE.Mesh>;
  /** 문(들): 발밑 가운데 자리 · 상태를 알리는 빛나는 재질 */
  door: { x: number; y: number; glow: THREE.MeshBasicMaterial } | null;
  switches: THREE.MeshBasicMaterial[];
  floorY: number;
  /** 바닥 반사를 그릴 때 숨길 것 */
  hide: THREE.Object3D[];
  dispose(): void;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
const plainGlass = () => (glassMat ??= new THREE.MeshStandardMaterial({ color: 0xa8d8ea, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide, ...OVER }));

/** 막는 유리의 앞면: 한 칸(24점)에 꼭 맞는 그림. 밝은 윗날 · 옆날과 비스듬한 빛 줄 */
let faceMat: THREE.MeshBasicMaterial | null = null;
function glassFace() {
  if (faceMat) return faceMat;
  const N = 24, d = new Uint8Array(N * N * 4), put = (x: number, y: number, c: number, a: number) => d.set([c >> 16, (c >> 8) & 255, c & 255, a], ((N - 1 - y) * N + x) * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = (x + y) % N, shine = q < 4 ? 40 : q === 6 ? 30 : 0;
    if (y < 1) put(x, y, 0xe4f6ff, 200); else if (y < 2) put(x, y, 0x9cc8dc, 120);
    else if (x === 0 || x === N - 1) put(x, y, 0xa8dcf0, 110); else put(x, y, shine ? 0xd8f0ff : 0x7fb4cc, 22 + shine);
  }
  const map = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); map.magFilter = map.minFilter = THREE.NearestFilter; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  return (faceMat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...OVER }));
}

let paneMat: THREE.MeshStandardMaterial | null = null;
/** 창의 유리: 하늘의 검정이 뜨지 않게 아주 옅게 */
const paneGlass = () => (paneMat ??= Object.assign(plainGlass().clone(), { opacity: 0.07 }));

export function buildRoom(r: RoomMsg, dress: Dress): BuiltRoom {
  const tiles = Uint8Array.from(r.tiles, c => Number(c));
  const W = r.w * TILE, H = r.h * TILE, floorY = -(r.h - 1) * TILE, ceilY = -TILE, D = FRONT_Z - BACK_Z, MZ = (FRONT_Z + BACK_Z) / 2;
  const group = new THREE.Group(), hide: THREE.Object3D[] = [], trash: { dispose(): void }[] = [];
  const lights: Practical[] = [];
  const kits = new Map<string, Kit>();
  const K = (name: string) => { let k = kits.get(name); if (!k) { k = new Kit(); kits.set(name, k); } return k; };
  const plain = K('plain'), glow = new Kit(), sign = new Kit(), glass = new Kit(), atlas = new Atlas();
  let seed = 1000 + r.room * 77; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const tile = (x: number, y: number) => (x < 0 || y < 0 || x >= r.w || y >= r.h ? 1 : tiles[y * r.w + x]);
  const ctx: DressCtx = { r, W, H, floorY, ceilY, kit: plain, sign, surf: K, glow, glass, atlas, light: p => { lights.push(p); }, rnd, tile, tx: c => c * TILE, ty: row => -(row + 1) * TILE };
  const seg = classify(r, tiles), open = !!dress.ceiling.open;
  const wallC: Mat = { c: dress.wall.color, rough: 0.85 }, trim: Mat = { c: dress.wall.trim, rough: 0.55, metal: 0.2 };

  // ---------- 뒷벽 (창은 뚫는다) ----------
  const wins = dress.windows ?? (dress.sky ? r.decor.filter(d => d.kind === 'window').map(d => ({ x: Math.round((d.x - 24) / 16) * 16, y: 176, w: 48, h: 80 })) : []);
  if (!open) {
    const wk = K(`wall:${dress.wall.kind}`), C = 16, hh = ceilY - floorY;
    const inWin = (x: number, y: number) => wins.some(w => x + 1 > w.x && x + C - 1 < w.x + w.w && y + 1 > w.y && y + C - 1 < w.y + w.h);
    for (let y = 0; y < hh; y += C) {
      let run = -1;
      for (let x = 0; x <= W; x += C) {
        const solid = x < W && !inWin(x, y);
        if (solid && run < 0) run = x;
        if (!solid && run >= 0) { wk.plane(x - run, C, (run + x) / 2, floorY + y + C / 2, BACK_Z, wallC, C); run = -1; }
      }
    }
    // 걸레받이 · 띠
    plain.box(W, 9, 3, W / 2, floorY + 4.5, BACK_Z + 1.5, trim).box(W, 5, 5, W / 2, ceilY - 2.5, BACK_Z + 2.5, trim);
    // 허리 띠는 창이 있는 곳에서 끊는다
    let from = 0; for (const [a, b] of [...wins.filter(w => w.y < 102 && w.y + w.h > 98).map(w => [w.x, w.x + w.w]), [W, W]].sort((p, q) => p[0] - q[0])) { if (a > from) plain.box(a - from, 2, 2, (from + a) / 2, floorY + 100, BACK_Z + 1, trim); from = Math.max(from, b); }
    for (const w of wins) {
      const cx = w.x + w.w / 2, cy = floorY + w.y + w.h / 2, F: Mat = { c: '#191a26', rough: 0.45, metal: 0.6 };
      for (const s of [-1, 1]) plain.box(4, w.h + 6, 16, cx + s * (w.w / 2 + 1), cy, BACK_Z - 4, F).box(w.w + 6, 4, 16, cx, cy + s * (w.h / 2 + 1), BACK_Z - 4, F);
      plain.box(w.w + 14, 3, 14, cx, floorY + w.y - 3, BACK_Z + 6, trim, { r: 0.8 });
      const n = Math.max(1, Math.round(w.w / (w.w > 100 ? 96 : 48))); for (let i = 1; i < n; i++) plain.box(2.4, w.h, 6, w.x + (w.w * i) / n, cy, BACK_Z - 6, F);
      glass.plane(w.w, w.h, cx, cy, BACK_Z - 7, { c: '#9cc6e8' });
    }
  }
  if (dress.sky) { const sky = buildSky(dress.sky, W, H, open); group.add(sky.group); trash.push(sky); if (!open) for (const w of wins) lights.push({ x: w.x + w.w / 2, y: floorY + w.y + w.h / 2, z: BACK_Z + 6, color: sky.light, power: sky.power * (w.w * w.h) / 9000, radius: 300, group: 'on', dir: [0, -0.35, 1], cone: 0.05 }); }

  // ---------- 바닥 · 천장 · 옆벽 ----------
  const fm: Mat = { c: dress.floor.color, rough: dress.floor.rough };
  K(`floor:${dress.floor.kind}`).plane(W, D, W / 2, floorY, MZ, fm, 16, { rx: -Math.PI / 2 });
  plain.plane(W + 1200, 160, W / 2, floorY - 80, FRONT_Z, CUT).box(W, 1.6, 1.2, W / 2, floorY - 0.8, FRONT_Z + 0.4, EDGE);
  if (!open) {
    K('wall:panel').plane(W, D, W / 2, ceilY, MZ, { c: dress.ceiling.color, rough: 0.9 }, 24, { rx: Math.PI / 2 });
    plain.plane(W + 1200, 400, W / 2, ceilY + 200, FRONT_Z, CUT).box(W - TILE * 2, 1.2, 1.2, W / 2, ceilY + 0.6, FRONT_Z + 0.4, EDGE);
    const wk = K(`wall:${dress.wall.kind}`), hh = ceilY - floorY;
    wk.plane(D, hh, TILE, (floorY + ceilY) / 2, MZ, wallC, 16, { ry: Math.PI / 2 });
    plain.plane(700, hh, TILE - 350, (floorY + ceilY) / 2, FRONT_Z, CUT).box(1.2, hh, 1.2, TILE + 0.2, (floorY + ceilY) / 2, FRONT_Z + 0.4, EDGE);
    // 오른쪽 벽: 문이 있는 줄은 비운다
    for (let y = 1; y < r.h - 1; y++) if (tile(r.w - 1, y) !== 3) wk.plane(D, TILE, W - TILE, -(y * TILE + TILE / 2), MZ, wallC, 16, { ry: -Math.PI / 2 });
    plain.plane(700, hh, W - TILE + 350, (floorY + ceilY) / 2, FRONT_Z, CUT).box(1.2, hh, 1.2, W - TILE - 0.2, (floorY + ceilY) / 2, FRONT_Z + 0.4, EDGE);
  } else {
    // 옥상: 난간벽
    for (const x of [TILE / 2, W - TILE / 2]) K('wall:concrete').slab(TILE, 64, D, x, floorY + 32, MZ, { c: '#3a3d52', rough: 0.9 });
    K('wall:concrete').slab(W, 40, 14, W / 2, floorY + 20, BACK_Z, { c: '#34374c', rough: 0.9 });
    plain.box(W, 3, 18, W / 2, floorY + 41, BACK_Z, trim, { r: 1 });
  }

  // ---------- 방 안의 막힌 것 ----------
  const px = (s: Seg) => ({ x0: s.x * TILE, y1: -s.y * TILE, w: s.w * TILE, h: s.h * TILE, cx: (s.x + s.w / 2) * TILE, cy: -(s.y + s.h / 2) * TILE });
  const own = (kind: SolidBox['kind'], s: Seg, tall = false) => { const q = px(s); return dress.solid?.(ctx, { kind, tall, tx: s.x, ty: s.y, x0: q.x0, y0: q.y1 - q.h, w: q.w, h: q.h, cx: q.cx, cy: q.cy }) ?? false; };
  for (const s of seg.platforms) if (!own('platform', s)) platform(dress.platform, px(s), K, plain, trim);
  for (const s of seg.columns) if (!own('column', s)) column(dress.column, px(s), K, plain, rnd);
  for (const s of seg.hangs) {
    if (own('hang', s)) continue;
    const q = px(s);
    const hd = SOLID_Z - BACK_Z, hz = (SOLID_Z + BACK_Z) / 2;
    K(`wall:${dress.wall.kind}`).slab(q.w, q.h, hd, q.cx, q.cy, hz, wallC, 16);
    plain.box(q.w - 0.4, q.h, 1, q.cx, q.cy, SOLID_Z + 0.2, CUT).box(q.w + 2, 3, hd, q.cx, q.cy - q.h / 2 + 1.5, hz, trim).box(q.w, 1.2, 1.4, q.cx, q.cy - q.h / 2 + 0.4, SOLID_Z + 0.6, EDGE);
  }
  deskRuns(r, tiles).forEach((d, i) => { if (!own('desk', { x: d.x, y: d.tall ? d.y - 1 : d.y, w: d.w, h: d.tall ? 2 : 1 }, d.tall)) desk(dress.desk, d, i, ctx, trim); });

  // ---------- 천장 등 ----------
  for (const d of r.decor) if (d.kind === 'lamp') {
    const x = d.x, y = open ? floorY + 168 : ceilY, c = dress.lampColor, on: Mat = { c, glow: 5, blink: -1 }, body: Mat = { c: '#20222f', rough: 0.5, metal: 0.6 };
    let ly = y - 8, len = 56;
    if (dress.lamp === 'panel') { plain.box(60, 3, 34, x, y - 1.5, -14, body, { r: 1 }).box(54, 1.6, 28, x, y - 3.4, -14, on); }
    else if (dress.lamp === 'tube') { ly = y - 26; for (const s of [-22, 22]) plain.rod([x + s, y, -14], [x + s, y - 20, -14], 0.6, body, 5); plain.box(62, 4, 14, x, y - 21, -14, body, { r: 1.4 }); for (const z of [-18, -10]) plain.cyl(1.5, 1.5, 56, x, y - 24, z, on, { rz: Math.PI / 2, seg: 8 }); }
    else if (dress.lamp === 'pendant') { ly = y - 52; len = 20; plain.rod([x, y, -14], [x, y - 36, -14], 0.7, body, 5).lathe([[2, 14], [5, 12], [13, 3], [15, 0], [14, 0], [12, 2.4]], x, y - 50, -14, { c: '#2a2438', rough: 0.35, metal: 0.7 }).sphere(5, x, y - 47, -14, on, { seg: 10 }); }
    else if (dress.lamp === 'spot') { ly = y - 16; len = 0; plain.box(48, 2.4, 4, x, y - 1.2, -14, body).cyl(4.4, 5.2, 12, x, y - 9, -14, body, { rx: 0.1 }).cyl(4, 4, 1, x, y - 15.6, -14, on, { rx: 0.1 }); }
    else { ly = y - 4; len = 30; plain.rod([x, floorY, BACK_Z + 16], [x, y, BACK_Z + 16], 2.2, body, 8).box(34, 15, 7, x, y, BACK_Z + 20, body, { r: 1.6, rx: 0.5 }).box(30, 11, 1, x, y - 2, BACK_Z + 24, on, { rx: 0.5 }); }
    const flood = dress.lamp === 'flood', z = flood ? BACK_Z + 34 : -14;
    lights.push({ x, y: ly, z, color: c, power: dress.lampPower, radius: 430, group: 'lamp', size: len, dir: flood ? [0, -0.7, 0.7] : [0, -1, 0.06], cone: 0.12 });
    beam(glow, x, ly, z, len * 0.8 + 10, 190, ly - floorY, c, 0.075, -1);
    halo(glow, x, ly - 2, z + 8, len + 90, 60, c, 0.2, -1);
  }

  // ---------- 방마다의 꾸밈 ----------
  dress.build(ctx);
  buildReadables(ctx, r.room);

  // ---------- 유리 · 스위치 · 문 ----------
  // 유리는 한 칸을 꽉 채운다 (보이는 대로 막힌다). 깨지면 상자와 윗날이 사라지고 얇은 틀만 남아 지나갈 수 있게 보인다
  const glassTiles = new Map<number, THREE.Mesh>(), gb = BACK_Z + 44, gz = (SOLID_Z + gb) / 2;
  const gg = new THREE.BoxGeometry(TILE - 2, TILE, SOLID_Z - gb), gf = new THREE.PlaneGeometry(TILE, TILE); trash.push(gg, gf);
  const switches: THREE.MeshBasicMaterial[] = [], frame: Mat = { c: '#23253a', rough: 0.4, metal: 0.7 };
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === 4) {
    const x = i % r.w, y = Math.floor(i / r.w), cx = x * TILE + TILE / 2, m = new THREE.Mesh(gg, plainGlass()), f = new THREE.Mesh(gf, glassFace());
    m.renderOrder = 3; m.position.set(cx, -(y * TILE + TILE / 2), gz); f.renderOrder = 4; f.position.z = SOLID_Z - gz; m.add(f);
    group.add(m); glassTiles.set(i, m);
    if (tile(x, y + 1) !== 4) plain.box(TILE, 3, SOLID_Z - gb + 2, cx, -(y + 1) * TILE + 1.5, gz, frame, { r: 0.8 });
    if (tile(x, y - 1) === 4) continue;
    let n = 1; while (tile(x, y + n) === 4) n++;
    for (const z of [gb, SOLID_Z]) for (const s of [-1, 1]) plain.box(3, n * TILE, 3, cx + s * (TILE / 2 - 1.5), -(y + n / 2) * TILE, z, frame, { r: 0.6 });
  }
  for (const w of r.switches) {
    plain.box(13, 20, 3, w.x, -w.y, BACK_Z + 1.5, { c: '#c6cbe0', rough: 0.45 }, { r: 1 }).box(6, 9, 3, w.x, -w.y + 1, BACK_Z + 3.4, { c: '#eef0fa', rough: 0.35 }, { r: 0.8, rx: 0.2 });
    const m = new THREE.MeshBasicMaterial({ color: 0xa6e3a1 }); switches.push(m); trash.push(m);
    const g = new THREE.BoxGeometry(3, 2.4, 1); trash.push(g); const lamp = new THREE.Mesh(g, m); lamp.position.set(w.x, -w.y - 7, BACK_Z + 3.4); group.add(lamp);
    halo(glow, w.x, -w.y, BACK_Z + 5, 70, 70, '#f9e2af', 0.22);
    lights.push({ x: w.x, y: -w.y, z: BACK_Z + 14, color: '#f9e2af', power: 0.35, radius: 110, group: 'on' });
  }
  let door: BuiltRoom['door'] = null;
  for (let y = 0; y < r.h && !door; y++) if (tile(r.w - 1, y) === 3) {
    let n = 1; while (tile(r.w - 1, y + n) === 3) n++;
    const x = W - TILE, by = -(y + n) * TILE, hh = n * TILE, m = new THREE.MeshBasicMaterial({ color: 0xa6e3a1 }); trash.push(m);
    doorway(x, by, hh, plain);
    const add = (w: number, h: number, d: number, px0: number, py: number, pz: number) => { const g = new THREE.BoxGeometry(w, h, d); trash.push(g); const o = new THREE.Mesh(g, m); o.position.set(px0, py, pz); group.add(o); };
    add(1.4, hh - 6, 2.2, x - 1.6, by + hh / 2, -40); add(1.4, hh - 6, 2.2, x - 1.6, by + hh / 2, 34); add(1.4, 2.2, 76, x - 1.6, by + hh - 3, -3);
    door = { x: x + 4, y: by, glow: m };
    lights.push({ x: x - 12, y: by + hh * 0.6, z: 6, color: '#a6e3a1', power: 1.1, radius: 230, group: 'on' });
    halo(glow, x - 6, by + hh / 2, 0, 130, 150, '#a6e3a1', 0.1);
  }

  // ---------- 굽고 합친다 ----------
  const baker = new Baker(tiles, r.w, r.h, BACK_Z, lights, dress.mood.ambient);
  const put = (k: Kit, mat: THREE.Material, bake: boolean, order = 0) => {
    if (k.empty) return null;
    const g = k.build(); if (bake) baker.bake(g); trash.push(g);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = bake; m.renderOrder = order; m.matrixAutoUpdate = false; group.add(m); return m;
  };
  for (const [name, k] of kits) {
    const [a, b] = name.split(':');
    const m = put(k, a === 'plain' ? surface('plain') : surface(b as never, a === 'floor'), true);
    if (a === 'floor' && m) hide.push(m);
  }
  if (!sign.empty) { const sm = staticMaterial({ map: atlas.texture(), alphaTest: 0.35, side: THREE.DoubleSide }); trash.push(sm); put(sign, sm, true); }
  trash.push(atlas);
  put(glass, paneGlass(), false, 2);
  const gm = glowMaterial(); trash.push(gm); const gl = put(glow, gm, false, 4); if (gl) hide.push(gl);

  return { group, baker, dress, glass: glassTiles, door, switches, floorY, hide, dispose() { for (const t of trash) t.dispose(); group.clear(); } };
}

type Px = { x0: number; y1: number; w: number; h: number; cx: number; cy: number };
type KitOf = (name: string) => Kit;

/** 허공의 발판. 윗면 y1 과 좌우 · 두께(한 칸)가 판정과 같다 */
function platform(kind: Dress['platform'], q: Px, K: KitOf, plain: Kit, trim: Mat) {
  const top = q.y1, z0 = BACK_Z, z1 = SOLID_Z, d = z1 - z0, mz = (z0 + z1) / 2, lip: Mat = { c: '#8a90b4', rough: 0.45, metal: 0.4 };
  const steel: Mat = { c: '#2b2e42', rough: 0.45, metal: 0.75 };
  if (kind === 'shelf') {
    // 책장 위: 칸막이 선반 (속이 찬 칸으로 보이게 책 · 상자를 채운다)
    K('wall:wood').slab(q.w, 4, d, q.cx, top - 2, mz, { c: '#8a5f42', rough: 0.55 }, 16).slab(q.w, 3, d, q.cx, top - 30.5, mz, { c: '#6d4a35', rough: 0.6 }, 16);
    plain.box(q.w - 2, 26, 2, q.cx, top - 17, z1 - 26, { c: '#2a1f1c', rough: 0.9 });
    for (let x = q.x0 + 2; x < q.x0 + q.w - 3;) { const w = 3 + ((x * 7) % 5), h = 15 + ((x * 13) % 9); plain.box(w - 0.5, h, 16, x + w / 2, top - 29 + h / 2, z1 - 14, { c: ['#7a3b4b', '#3c5a80', '#5b6b45', '#8a7340', '#4a4468', '#94939f'][Math.floor(x * 3.7) % 6], rough: 0.8 }, { r: 0.4 }); x += w; }
    for (let x = q.x0; x <= q.x0 + q.w; x += q.w / Math.max(1, Math.round(q.w / 96))) plain.box(3, 32, 40, Math.min(q.x0 + q.w - 1.5, Math.max(q.x0 + 1.5, x)), top - 16, z1 - 21, { c: '#5f402e', rough: 0.6 });
  } else if (kind === 'grate') {
    for (const z of [z0 + 8, z1 - 3]) plain.box(q.w, 9, 4, q.cx, top - 6, z, steel, { r: 0.8 });
    for (let x = q.x0 + 4; x < q.x0 + q.w; x += 7) plain.box(1.6, 2, d - 8, x, top - 1.2, mz, { c: '#4a4f6e', rough: 0.4, metal: 0.8 });
    plain.box(q.w, 1.6, d - 6, q.cx, top - 3, mz, { c: '#12131c', rough: 0.9 });
    // 아래: 전선 묶음을 실은 받침 (한 칸 두께를 채운다)
    plain.box(q.w, 2, 60, q.cx, top - 30, z1 - 34, steel, { r: 0.6 });
    for (let i = 0; i < 6; i++) plain.cyl(2.6, 2.6, q.w - 4, q.cx, top - 25 + (i % 2) * 5, z1 - 10 - i * 9, { c: ['#2c5a88', '#7a3550', '#2f6a50', '#6a5a2a'][i % 4], rough: 0.6 }, { rz: Math.PI / 2, seg: 7 });
    for (let x = q.x0 + 12; x < q.x0 + q.w; x += 64) plain.box(4, 31, 4, x, top - 15.5, z1 - 3, steel);
  } else if (kind === 'duct') {
    plain.box(q.w, 31, d - 40, q.cx, top - 15.8, z1 - (d - 40) / 2, { c: '#7d86a0', rough: 0.38, metal: 0.85 }, { r: 2 });
    for (let x = q.x0 + 20; x < q.x0 + q.w; x += 44) plain.box(3, 32, d - 38, x, top - 16, z1 - (d - 40) / 2, { c: '#959db6', rough: 0.4, metal: 0.8 }, { r: 0.8 });
  } else {
    const c = kind === 'ledge' ? '#4b4e66' : '#3b3f58';
    K('wall:concrete').slab(q.w, 14, d, q.cx, top - 7, mz, { c, rough: 0.85 }, 16);
    plain.box(q.w, 17, 6, q.cx, top - 22.5, z1 - 6, steel, { r: 0.8 }).box(q.w, 2, 16, q.cx, top - 31, z1 - 9, steel).box(q.w, 17, 6, q.cx, top - 22.5, z0 + 20, steel);
    for (let x = q.x0 + 16; x < q.x0 + q.w; x += 48) plain.box(3, 17, d - 30, x, top - 22.5, mz, steel);
    if (kind === 'mezz') for (const x of [q.x0 + 10, q.x0 + q.w - 10]) plain.rod([x, top - 30, z0 + 24], [x, top - 30 + 22, z0 + 2], 2, steel, 6);
  }
  // 디디는 앞 모서리: 어디까지가 발판인지 한눈에
  plain.box(q.w, 1.8, 2.4, q.cx, top - 0.9, z1 + 0.4, lip, { r: 0.5 }).box(q.w, 0.8, 1, q.cx, top - 3, z1 + 0.6, trim);
}

/** 바닥에서 솟은 기둥 (엄폐물). 앞모습이 칸에 꼭 맞는다 */
function column(kind: Dress['column'], q: Px, K: KitOf, plain: Kit, rnd: () => number) {
  const z0 = -84, z1 = SOLID_Z, d = z1 - z0, mz = (z0 + z1) / 2, lip: Mat = { c: '#8a90b4', rough: 0.45, metal: 0.4 };
  if (kind === 'rack') {
    plain.box(q.w, q.h, d, q.cx, q.cy, mz, { c: '#1a1c28', rough: 0.4, metal: 0.7 }, { r: 1.2 });
    const n = Math.floor((q.h - 6) / 7);
    for (let i = 0; i < n; i++) {
      const y = q.cy - q.h / 2 + 6 + i * 7;
      plain.box(q.w - 6, 5.6, 2, q.cx, y, z1 + 0.6, { c: i % 3 === 1 ? '#262a3c' : '#2f3449', rough: 0.35, metal: 0.8 }, { r: 0.5 });
      for (let k = 0; k < 3; k++) plain.box(1.5, 1.3, 1, q.cx - q.w / 2 + 6 + k * 3.4, y, z1 + 1.8, { c: k === 0 ? '#a6e3a1' : rnd() > 0.8 ? '#fab387' : '#74c7ec', glow: 3.5, blink: 2 + rnd() * 9 });
      plain.box(q.w * 0.36, 2.6, 0.8, q.cx + q.w * 0.18, y, z1 + 1.8, { c: '#0c0d14', rough: 0.9 });
    }
  } else if (kind === 'cabinet') {
    plain.box(q.w, q.h, d - 20, q.cx, q.cy, mz + 10, { c: '#6b7390', rough: 0.5, metal: 0.45 }, { r: 1.4 });
    for (let y = 0; y < q.h - 4; y += 16) plain.box(q.w - 4, 14, 2, q.cx, q.cy - q.h / 2 + 8.5 + y, z1 + 0.5, { c: '#79829f', rough: 0.45, metal: 0.45 }, { r: 0.8 }).box(9, 2, 2, q.cx, q.cy - q.h / 2 + 12 + y, z1 + 2, { c: '#d5daec', rough: 0.3, metal: 0.8 }, { r: 0.6 });
  } else if (kind === 'crate') {
    for (let y = 0; y < q.h; y += TILE) {
      const cy = q.cy - q.h / 2 + TILE / 2 + y;
      K('wall:wood').box(q.w - 1, TILE - 1, d - 30, q.cx, cy, mz + 15, { c: '#9a744f', rough: 0.8 }, { r: 1 });
      for (const s of [-1, 1]) plain.box(q.w, 4, 3, q.cx, cy + s * 14, z1 + 0.4, { c: '#7a5a3c', rough: 0.8 }, { r: 0.6 }).box(4, TILE, 3, q.cx + s * (q.w / 2 - 2), cy, z1 + 0.6, { c: '#7a5a3c', rough: 0.8 }, { r: 0.6 });
    }
  } else if (kind === 'vent') {
    plain.box(q.w, q.h, d - 16, q.cx, q.cy, mz + 8, { c: '#6e7692', rough: 0.45, metal: 0.7 }, { r: 2 });
    for (let y = 6; y < q.h - 5; y += 5) plain.box(q.w - 8, 2.4, 2, q.cx, q.cy - q.h / 2 + y, z1 + 0.4, { c: '#1a1c28', rough: 0.8 }, { rx: 0.5 });
  } else {
    K('wall:concrete').slab(q.w, q.h, d, q.cx, q.cy, mz, { c: '#4a4d64', rough: 0.88 }, 16);
  }
  plain.box(q.w, 1.8, 2.4, q.cx, q.cy + q.h / 2 - 0.9, z1 + 0.6, lip, { r: 0.5 });
}

/** 책상 한 줄 (막힌 칸). 윗면 높이 · 좌우가 판정과 같다. tall 이면 위 칸까지 막는다 */
function desk(kind: Dress['desk'], d: { x: number; y: number; w: number; tall: boolean }, i: number, c: DressCtx, trim: Mat) {
  const { kit: k, sign, atlas, glow, rnd } = c;
  const x0 = d.x * TILE, w = d.w * TILE, cx = x0 + w / 2, by = -(d.y + 1) * TILE, top = by + TILE, z0 = -62, z1 = SOLID_Z, dz = z1 - z0, mz = (z0 + z1) / 2;
  const tops: Record<Dress['desk'], Mat> = { office: { c: '#c8b79c', rough: 0.45 }, meeting: { c: '#6d4a38', rough: 0.3 }, console: { c: '#2a2e42', rough: 0.4, metal: 0.5 }, counter: { c: '#d9dcea', rough: 0.25 }, exec: { c: '#4a2c22', rough: 0.22 }, crate: { c: '#8d6a48', rough: 0.8 } };
  const T = tops[kind], leg: Mat = { c: '#23263a', rough: 0.5, metal: 0.6 };
  k.box(w - 0.5, 4, dz, cx, top - 2, mz, T, { r: 1 });
  k.box(w - 4, TILE - 5, 3, cx, by + (TILE - 5) / 2, z1 - 3, { c: kind === 'office' ? '#4b5170' : leg.c, rough: 0.7, metal: kind === 'office' ? 0 : 0.3 }, { r: 0.8 }); // 앞판: 숙이면 몸이 가려진다
  for (const s of [-1, 1]) k.box(3, TILE - 4, dz - 6, cx + s * (w / 2 - 2.5), by + (TILE - 4) / 2, mz, leg, { r: 0.6 });
  k.box(w, 1.6, 2, cx, top - 0.8, z1 + 0.6, { c: '#aeb4d4', rough: 0.4, metal: 0.3 }, { r: 0.4 });
  if (d.tall) {
    // 두 칸 엄폐물: 파티션 + 서류함 더미 (위 칸을 꽉 채운다)
    k.box(w - 1, TILE, 5, cx, top + TILE / 2, z1 - 6, { c: '#3e4460', rough: 0.9 }, { r: 1 }).box(w, 2.4, 7, cx, top + TILE - 1.2, z1 - 6, trim, { r: 0.6 });
    for (let x = x0 + 9; x < x0 + w - 6; x += 17) k.box(14, 20 + rnd() * 9, 30, x + 2, top + 13, z1 - 26, { c: ['#a98a62', '#8f98b8', '#c9cede'][Math.floor(rnd() * 3)], rough: 0.8 }, { r: 0.8 });
    return;
  }
  // 모니터: 화면에는 저마다의 창이 떠 있다
  const cols = ['#89b4fa', '#a6e3a1', '#94e2d5', '#f38ba8', '#cba6f7'], n = Math.max(1, Math.round(w / 40));
  for (let j = 0; j < n; j++) {
    const mx = x0 + (w * (j + 0.5)) / n, col = cols[(i * 3 + j) % 5];
    const uv = atlas.draw(19, 12, (q, a, b) => screenArt(q, a, b, col, i * 5 + j, rnd));
    k.box(27, 17.5, 2.2, mx, top + 14.5, -34, { c: '#12131c', rough: 0.35, metal: 0.4 }, { r: 0.8 }).box(3, 6, 2, mx, top + 3.5, -35.5, leg).box(11, 1, 7, mx, top + 0.6, -34, leg, { r: 0.4 });
    sign.decal(uv, 25, 15.6, mx, top + 14.6, -32.7, 1.5);
    k.box(15, 1, 6, mx - 1, top + 0.8, -16, { c: '#1b1d2b', rough: 0.6 }, { r: 0.4 });
    glow.add(Object.assign(new THREE.PlaneGeometry(70, 54), { userData: { uv: true } }), { c: col, rough: 0, glow: 0.12 }, mx, top + 14, -30);
    c.light({ x: mx, y: top + 15, z: -26, color: col, power: 0.75, radius: 150, group: 'on', dir: [0, -0.15, 1], cone: 0 });
  }
}

/** 모니터 화면 그림 (점 하나 = 1픽셀): 코드 · 그래프 · 오류 창 */
export function screenArt(c: CanvasRenderingContext2D, w: number, h: number, col: string, kind: number, rnd: () => number) {
  const R = (x: number, y: number, a: number, b: number, f: string) => { c.fillStyle = f; c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(a)), Math.max(1, Math.round(b))); };
  R(0, 0, w, h, '#10131f'); R(0, 0, w, 1, col);
  if (kind % 3 === 0) { for (let y = 3; y < h - 1; y += 2) { let x = 1 + Math.floor(rnd() * 3) * 2; while (x < w - 3) { const l = 1 + Math.floor(rnd() * 5); R(x, y, Math.min(l, w - 1 - x), 1, rnd() > 0.72 ? '#f9e2af' : rnd() > 0.45 ? col : '#7f849c'); x += l + 1; if (rnd() > 0.62) break; } } }
  else if (kind % 3 === 1) { let v = h * 0.4; for (let x = 1; x < w - 1; x++) { v = Math.max(3, Math.min(h - 2, v + (rnd() - 0.45) * 3)); R(x, v, 1, 1, col); R(x, v + 1, 1, h - v - 2, '#1f2740'); } R(w - 5, 2, 4, 1, '#e64553'); }
  else { const x = Math.floor(w * 0.15), a = Math.floor(w * 0.7), y = Math.floor(h * 0.25); R(x, y, a, h * 0.6, '#313244'); R(x, y, a, 2, '#e64553'); R(x + 1, y + 3, a * 0.6, 1, '#cdd6f4'); R(x + 1, y + 5, a * 0.4, 1, '#7f849c'); R(x + a - 4, y + h * 0.6 - 2, 3, 1, col); }
}

function doorway(x: number, y: number, h: number, k: Kit) {
  const steel: Mat = { c: '#2a2d40', rough: 0.4, metal: 0.75 };
  // 문 안쪽: 어두운 통로 + 미닫이 강철문
  k.box(1, h, 80, x + 30, y + h / 2, -3, { c: '#050608', rough: 1 });
  k.box(6, h, 72, x + 5, y + h / 2, -3, { c: '#3b4058', rough: 0.35, metal: 0.8 }, { r: 1 });
  for (const s of [-1, 1]) k.box(1, h * 0.36, 26, x + 1.6, y + h * 0.58, -3 + s * 17, { c: '#23273a', rough: 0.5, metal: 0.7 }).box(12, h + 6, 6, x + 4, y + h / 2 + 2, -3 + s * 41, steel, { r: 1 });
  k.box(12, 7, 90, x + 4, y + h + 3, -3, steel, { r: 1 });
  // 문 둘레의 벽
  k.box(3, h, BACK_Z * -1 - 46, x + 2, y + h / 2, (BACK_Z - 46) / 2, { c: '#23263a', rough: 0.8 }).box(3, h, FRONT_Z - 40, x + 2, y + h / 2, (FRONT_Z + 40) / 2, { c: '#23263a', rough: 0.8 });
}

/** 위에서 아래로 퍼지는 빛줄기 */
export function beam(k: Kit, x: number, y: number, z: number, wTop: number, wBot: number, h: number, c: string, power: number, blink = 0) {
  const g = new THREE.PlaneGeometry(1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setXY(i, p.getX(i) * (t ? wTop : wBot), t ? 0 : -h); }
  // 사다리꼴에서 무늬 좌표가 틀어지지 않게 잘게 나눈다
  const n = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const v = 1 - j / n, u = i / n, w = wBot + (wTop - wBot) * v; pos.push((u - 0.5) * w, -h * (1 - v), 0); uv.push(u, v); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.deleteAttribute('normal'); g.computeVertexNormals(); g.userData.uv = true;
  k.add(g, { c, rough: 1, glow: power, blink }, x, y, z);
}
/** 둥글게 번지는 빛 */
export function halo(k: Kit, x: number, y: number, z: number, w: number, h: number, c: string, power: number, blink = 0) {
  const g = new THREE.PlaneGeometry(w, h); g.userData.uv = true; k.add(g, { c, rough: 0, glow: power, blink }, x, y, z);
}
