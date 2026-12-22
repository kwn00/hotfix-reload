// 빛 굽기: 방의 등 · 모니터 · 간판이 벽과 물건에 비추는 빛을 방에 들어올 때 한 번 계산해 꼭짓점에 적는다.
// 빛이 몇 개든 그릴 때의 비용은 같다. 벽 · 발판이 빛을 가리므로 그늘도 생긴다 (단면이 같은 방이라 2차원으로 가림을 본다).
// 캐릭터는 움직이므로 매 프레임 그 자리의 주변광을 같은 빛 목록에서 구한다 (probe).
import * as THREE from 'three';
import { TILE } from '../../shared/level.ts';

/** 방 안의 빛 하나. group: lamp = 천장 등(스위치로 꺼짐), on = 늘 켜져 있음 */
export interface Practical {
  x: number; y: number; z: number; color: string | number; power: number;
  /** 닿는 거리 (px) */
  radius: number;
  group: 'lamp' | 'on';
  /** 가로로 긴 빛의 길이 (그늘이 부드러워진다) */
  size?: number;
  /** 비추는 방향과 퍼짐 (없으면 사방). cone: 1 = 좁음, 0 = 반구 */
  dir?: [number, number, number]; cone?: number;
}

interface L { x: number; y: number; z: number; r: number; g: number; b: number; R: number; lamp: boolean; size: number; dx: number; dy: number; dz: number; cone: number }

export class Baker {
  private lights: L[] = [];
  /**
   * tiles: 방의 타일 (0 빈칸, 1 벽 …), backZ: 뒷벽의 z, ambient: 빛이 닿지 않는 곳의 밑바탕 밝기 (선형)
   */
  constructor(private tiles: Uint8Array, private w: number, private h: number, private backZ: number, practicals: readonly Practical[], private ambient: [number, number, number] = [0.02, 0.022, 0.035]) {
    const c = new THREE.Color();
    for (const p of practicals) {
      c.set(p.color); const d = p.dir ?? [0, 0, 0], n = Math.hypot(...d) || 1;
      this.lights.push({ x: p.x, y: p.y, z: p.z, r: c.r * p.power, g: c.g * p.power, b: c.b * p.power, R: p.radius, lamp: p.group === 'lamp', size: p.size ?? 0, dx: d[0] / n, dy: d[1] / n, dz: d[2] / n, cone: p.dir ? p.cone ?? 0 : -1 });
    }
  }
  /** 세계 좌표(y 위)의 그 자리가 벽 속인가 */
  private wall(x: number, y: number) {
    const tx = Math.floor(x / TILE), ty = Math.floor(-y / TILE);
    return tx < 0 || ty < 0 || tx >= this.w || ty >= this.h ? true : this.tiles[ty * this.w + tx] === 1;
  }
  /** 두 점 사이가 벽에 막히지 않았는가 (가까운 끝 4px 는 보지 않는다) */
  private open(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 11);
    for (let i = 1; i < n; i++) { const t = i / n; if ((1 - t) * d < 3) break; if (this.wall(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false; }
    return true;
  }
  private atten(l: L, d: number) { const w = 1 - (d / l.R) ** 4; return w <= 0 ? 0 : (w * w) / (1 + (d / (l.R * 0.22)) ** 2); }
  private spot(l: L, ux: number, uy: number, uz: number) {
    if (l.cone < 0) return 1;
    const c = -(ux * l.dx + uy * l.dy + uz * l.dz); // u 는 받는 곳 → 빛
    const t = Math.min(1, Math.max(0, (c - l.cone + 0.35) / 0.55)); return t * t * (3 - 2 * t);
  }
  /** 구석 그늘: 벽 · 바닥이 만나는 곳이 살짝 어둡다 */
  private ao(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    let a = 1;
    for (const d of [7, 18, 38]) {
      const px = x + nx * d, py = y + ny * d, pz = z + nz * d;
      let s = pz - this.backZ;
      const tx = Math.floor(px / TILE), ty = Math.floor(-py / TILE);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const xx = tx + i, yy = ty + j;
        if (xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && this.tiles[yy * this.w + xx] !== 1) continue;
        const cx = Math.max(xx * TILE, Math.min(px, (xx + 1) * TILE)), cy = Math.max(-(yy + 1) * TILE, Math.min(py, -yy * TILE));
        s = Math.min(s, Math.hypot(px - cx, py - cy));
      }
      a -= Math.max(0, d - s) / d * 0.24;
    }
    return Math.max(0.2, a);
  }
  /** 도형의 꼭짓점마다 빛을 적는다 (aBakeL = 천장 등, aBakeP = 늘 켜진 빛 + 밑바탕). 세계 좌표로 합쳐진 도형이어야 한다 */
  bake(g: THREE.BufferGeometry) {
    const p = g.attributes.position, n = g.attributes.normal, N = p.count;
    const bl = new Float32Array(N * 3), bp = new Float32Array(N * 3);
    // 같은 자리 · 같은 방향의 꼭짓점은 한 번만 계산한다
    const memo = new Map<string, number>();
    for (let i = 0; i < N; i++) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const key = `${px.toFixed(1)},${py.toFixed(1)},${pz.toFixed(1)},${nx.toFixed(1)},${ny.toFixed(1)},${nz.toFixed(1)}`;
      const had = memo.get(key);
      if (had !== undefined) { for (let k = 0; k < 3; k++) { bl[i * 3 + k] = bl[had * 3 + k]; bp[i * 3 + k] = bp[had * 3 + k]; } continue; }
      memo.set(key, i);
      const x = px + nx * 2.5, y = py + ny * 2.5, z = pz + nz * 2.5;
      const ao = this.ao(px, py, pz, nx, ny, nz);
      let r = 0, gg = 0, b = 0, R = this.ambient[0], GG = this.ambient[1], B = this.ambient[2];
      for (const l of this.lights) {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= l.R) continue;
        const ux = dx / d, uy = dy / d, uz = dz / d;
        // 살짝 감싸는 빛 (뒷면도 완전히 까맣지 않게)
        const ndl = Math.max(0, (nx * ux + ny * uy + nz * uz + 0.18) / 1.18);
        if (ndl <= 0) continue;
        let I = ndl * this.atten(l, d) * this.spot(l, ux, uy, uz);
        if (I < 0.002) continue;
        // 긴 빛은 세 곳에서 재어 그늘의 가장자리를 부드럽게
        if (l.size > 0) { let v = 0; for (const o of [-0.42, 0, 0.42]) if (this.open(l.x + o * l.size, l.y, x, y)) v++; I *= v / 3; }
        else if (!this.open(l.x, l.y, x, y)) I = 0;
        if (l.lamp) { r += l.r * I; gg += l.g * I; b += l.b * I; } else { R += l.r * I; GG += l.g * I; B += l.b * I; }
      }
      bl[i * 3] = r * ao; bl[i * 3 + 1] = gg * ao; bl[i * 3 + 2] = b * ao;
      bp[i * 3] = R * ao; bp[i * 3 + 1] = GG * ao; bp[i * 3 + 2] = B * ao;
    }
    g.setAttribute('aBakeL', new THREE.BufferAttribute(bl, 3));
    g.setAttribute('aBakeP', new THREE.BufferAttribute(bp, 3));
    return g;
  }
  /** 그 자리의 주변광을 여섯 방향(+x −x +y −y +z −z)으로 구한다. lit: 천장 등이 켜진 정도 */
  probe(x: number, y: number, z: number, lit: number, out: THREE.Vector3[]) {
    const a = this.ambient;
    for (let k = 0; k < 6; k++) out[k].set(a[0] * 1.6, a[1] * 1.6, a[2] * 1.6);
    for (const l of this.lights) {
      const k0 = l.lamp ? lit : 1; if (k0 <= 0.01) continue;
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= l.R) continue;
      const ux = dx / d, uy = dy / d, uz = dz / d;
      const I = k0 * this.atten(l, d) * this.spot(l, ux, uy, uz);
      if (I < 0.003 || !this.open(l.x, l.y, x, y)) continue;
      const add = (i: number, c: number) => { const w = Math.max(0, c * 0.85 + 0.15) * I; out[i].x += l.r * w; out[i].y += l.g * w; out[i].z += l.b * w; };
      add(0, ux); add(1, -ux); add(2, uy); add(3, -uy); add(4, uz); add(5, -uz);
    }
  }
}
