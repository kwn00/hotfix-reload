// 자세를 만드는 데 쓰는 작은 도구들.
import * as THREE from 'three';

/** 프레임 속도와 상관없이 지금 값을 목표로 부드럽게 옮긴다 (rate 가 클수록 빠르다) */
export const damp = (v: number, to: number, rate: number, dt: number) => to + (v - to) * Math.exp(-rate * dt);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };

/** 용수철: 튀었다가 제자리로 (반동 · 관성으로 흔들리는 것) */
export class Spring {
  v = 0;
  constructor(public x = 0, private k = 180, private c = 14) {}
  step(target: number, dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-(this.x - target) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
  kick(v: number) { this.v += v; }
}

/**
 * 두 마디 팔다리를 목표에 닿게 굽힌다 (옆모습 평면 안에서, z 축으로 돌린다).
 * 마디는 쉴 때 아래(−y)로 뻗어 있다고 본다. 돌려주는 값은 윗마디 · 아랫마디의 z 회전.
 * bend: 1 이면 관절이 +x 쪽으로, −1 이면 −x 쪽으로 튀어나온다 (무릎은 앞, 팔꿈치는 뒤).
 */
export function ik2(dx: number, dy: number, l1: number, l2: number, bend: 1 | -1): [number, number] {
  const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const base = Math.atan2(dx, -dy); // 아래가 0, +x 쪽이 +
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const b = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  return [base + a * bend, -(Math.PI - b) * bend];
}

const _v = new THREE.Vector3();
/** 뼈(또는 물건)의 자기 좌표 한 점을 세계 좌표로 */
export function worldOf(o: THREE.Object3D, x: number, y: number, z: number, out: THREE.Vector3) { o.updateWorldMatrix(true, false); return out.copy(_v.set(x, y, z)).applyMatrix4(o.matrixWorld); }
