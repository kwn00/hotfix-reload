// 효과: 총구 화염 · 탄 자국 · 불꽃 · 유리 조각 · 먼지. 모두 미리 만들어 둔 것을 돌려 쓴다 (게임 중에 새 메시 · 재질을 만들지 않는다).
import * as THREE from 'three';
import type { Mood } from './room/types.ts';

export type HitKind = 'wall' | 'desk' | 'glass' | 'body' | 'armor';

const N = 700;
export class Fx {
  readonly group = new THREE.Group();
  private bits: THREE.InstancedMesh;
  private p = new Float32Array(N * 3); private v = new Float32Array(N * 3); private life = new Float32Array(N); private max = new Float32Array(N); private size = new Float32Array(N); private grav = new Float32Array(N);
  private next = 0;
  private m = new THREE.Matrix4(); private c = new THREE.Color();

  constructor() {
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
    this.bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bits.frustumCulled = false;
    this.m.makeScale(0, 0, 0); for (let i = 0; i < N; i++) { this.bits.setMatrixAt(i, this.m); this.bits.setColorAt(i, this.c); }
    this.group.add(this.bits);
  }
  /** 방이 바뀌었다: 남은 효과를 지우고 먼지의 색 · 범위를 맞춘다 */
  setRoom(_mood: Mood, _W: number, _H: number, _floorY: number) { this.life.fill(0); }

  private bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string | number, bright: number, grav = 600) {
    const i = this.next; this.next = (this.next + 1) % N;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.life[i] = this.max[i] = life; this.size[i] = size; this.grav[i] = grav;
    this.bits.setColorAt(i, this.c.set(color).multiplyScalar(bright));
  }
  /** 총구 화염. ang 은 시뮬레이션 각도(아래가 +) */
  muzzle(x: number, y: number, z: number, ang: number, enemy: boolean) {
    for (let i = 0; i < 7; i++) { const a = -ang + (Math.random() - 0.5) * 0.7, s = 160 + Math.random() * 380; this.bit(x, y, z, Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.5) * 120, 0.12 + Math.random() * 0.14, 2.2, enemy ? '#ff7a5b' : '#ffd27a', 4); }
  }
  /** 탄이 맞은 자리. (nx, ny) 는 튀어나오는 방향 */
  impact(x: number, y: number, z: number, nx: number, ny: number, kind: HitKind) {
    const col = kind === 'glass' ? '#bfe8ff' : kind === 'armor' ? '#ffe08a' : '#bac2de';
    for (let i = 0; i < 9; i++) this.bit(x, y, z, nx * 160 + (Math.random() - 0.5) * 260, ny * 160 + Math.random() * 200, (Math.random() - 0.5) * 200, 0.25 + Math.random() * 0.35, 1.8, col, kind === 'armor' ? 4 : 1.2);
  }
  /** 유리 한 칸이 깨진다 (가운데 x, y · 크기 h) */
  shatter(x: number, y: number, h: number, dir: 1 | -1) { for (let i = 0; i < 40; i++) this.bit(x, y + (Math.random() - 0.5) * h, -70 + Math.random() * 110, dir * Math.random() * 220 + (Math.random() - 0.5) * 80, Math.random() * 90, (Math.random() - 0.5) * 80, 0.6 + Math.random() * 0.5, 1.5 + Math.random() * 3, '#bfe8ff', 1.4); }
  /** 캐릭터가 픽셀 조각으로 흩어진다 */
  burst(x: number, y: number, w: number, h: number, color: string | number, dir: 1 | -1, n = 40) { for (let i = 0; i < n; i++) this.bit(x + (Math.random() - 0.5) * w, y + Math.random() * h, (Math.random() - 0.5) * 16, dir * Math.random() * 130 + (Math.random() - 0.5) * 60, 30 + Math.random() * 130, (Math.random() - 0.5) * 60, 0.5 + Math.random() * 0.7, 2 + Math.random() * 2, color, 2, -60); }
  /** 권총에서 튀어나온 탄피 */
  casing(x: number, y: number, z: number, dir: 1 | -1) { this.bit(x, y, z, -dir * (40 + Math.random() * 60), 150 + Math.random() * 60, 40 + Math.random() * 40, 0.8, 1.8, '#f9c45a', 1.2, 900); }
  /** 순간이동 · 부르기: 고리와 조각 */
  warp(x: number, y: number, h: number, color: string | number) { this.burst(x, y, 40, h, color, 1, 60); }
  /** 발을 디딜 때 · 떨어져 닿을 때의 먼지 */
  dust(x: number, y: number, n: number) { for (let i = 0; i < n; i++) this.bit(x, y + 1, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 70, Math.random() * 26, (Math.random() - 0.5) * 20, 0.3 + Math.random() * 0.2, 1.6, '#7f849c', 0.5, 60); }
  /** 월드 단위로 매 프레임. dt 는 게임 속 시간(초), lit 은 천장 등이 켜진 정도, cam 은 보는 자리 */
  update(dt: number, _t: number, _lit: number, _cam: THREE.Vector3) {
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { if (this.size[i] > 0) { this.size[i] = 0; this.m.makeScale(0, 0, 0); this.bits.setMatrixAt(i, this.m); } continue; }
      this.life[i] -= dt; this.v[i * 3 + 1] -= this.grav[i] * dt;
      for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt;
      const s = this.size[i] * Math.min(1, Math.max(0, this.life[i] / this.max[i]) * 1.6);
      this.m.makeScale(s, s, s).setPosition(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.bits.setMatrixAt(i, this.m);
    }
    this.bits.instanceMatrix.needsUpdate = true; if (this.bits.instanceColor) this.bits.instanceColor.needsUpdate = true;
  }
}
