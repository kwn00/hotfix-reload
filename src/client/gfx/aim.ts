// 조준선: 적이 쏘기 전에 "어디로 · 어떤 모양으로 · 언제" 쏠지 보여 준다.
// 한 발 · 연사 = 띠 하나, 산탄 = 실제 퍼지는 각도의 부채꼴, 저격 = 두 줄이 하나로 모인다. 쏠 때가 다가올수록 굵고 밝아지고, 마지막에는 하얗게 깜빡인다.
import * as THREE from 'three';
import type { EnemyDef } from '../../shared/game.ts';
import { ADD } from './materials.ts';
import { P } from './pixel.ts';

const RAYS = 12;
/** 마지막 이만큼(초) 동안 하얗게 깜빡인다: 이때 피하면 된다 */
export const LAST_CALL = 0.22;
const lineGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
const mat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, ...ADD });

export class Aim {
  readonly group = new THREE.Group();
  private lines: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private fan: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private sniper: boolean;
  constructor(private d: EnemyDef) {
    this.sniper = !d.boss && d.telegraph >= 1.5;
    for (let i = 0; i < (this.sniper || d.pellets > 1 ? 2 : 1); i++) { const m = new THREE.Mesh(lineGeo, mat()); m.renderOrder = 6; this.lines.push(m); this.group.add(m); }
    if (d.pellets > 1) {
      const g = new THREE.BufferGeometry(), idx: number[] = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage));
      for (let i = 0; i < RAYS; i++) idx.push(0, i + 1, i + 2); g.setIndex(idx);
      const m = mat(); m.side = THREE.DoubleSide; this.fan = new THREE.Mesh(g, m); this.fan.frustumCulled = false; this.fan.renderOrder = 5; this.group.add(this.fan);
    }
    this.group.visible = false;
  }
  /** from = 총구(세계 좌표), ang = 시뮬레이션 각도, wind = 겨눈 정도 (0~1), vis = 또렷이 보이는 정도, ray = 그 각도로 막힐 때까지의 거리 */
  update(from: THREE.Vector3, ang: number, wind: number, vis: number, now: number, ray: (a: number) => number) {
    const d = this.d, left = (1 - wind) * d.telegraph, call = left < LAST_CALL && wind < 1, k = 0.45 + 0.55 * vis;
    this.group.visible = true;
    const blink = call && Math.floor(now / 45) % 2 === 0, r = blink ? 6 : 3.4, g = blink ? 5.4 : 0.32, b = blink ? 5.4 : 0.62, reach = d.range * 1.4;
    const put = (m: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, a: number, w: number, o: number) => { m.position.set(from.x, from.y, 1); m.rotation.z = -a; m.scale.set(Math.min(ray(a), reach), w, 1); m.material.color.setRGB(r, g, b); m.material.opacity = o * k; };
    if (this.fan) {
      const p = this.fan.geometry.attributes.position as THREE.BufferAttribute; p.setXYZ(0, from.x, from.y, 1);
      for (let i = 0; i <= RAYS; i++) { const a = ang + (i / RAYS - 0.5) * d.spread, l = Math.min(ray(a), reach); p.setXYZ(i + 1, from.x + Math.cos(a) * l, from.y - Math.sin(a) * l, 1); }
      p.needsUpdate = true; this.fan.material.color.setRGB(blink ? 1.6 : 1.1, blink ? 1.2 : 0.1, blink ? 1.2 : 0.2); this.fan.material.opacity = (0.03 + 0.09 * wind) * k;
      put(this.lines[0], ang - d.spread / 2, P, 0.35 + 0.5 * wind); put(this.lines[1], ang + d.spread / 2, P, 0.35 + 0.5 * wind);
    } else if (this.sniper) {
      const o = (1 - Math.min(1, wind / 0.85)) * 0.09; put(this.lines[0], ang - o, P * (wind > 0.85 ? 2 : 1), 0.3 + 0.65 * wind); put(this.lines[1], ang + o, P, o > 0 ? 0.3 + 0.65 * wind : 0);
    } else put(this.lines[0], ang, P * (d.boss ? 2 : wind > 0.55 ? 2 : 1), 0.35 + 0.6 * wind);
  }
  dispose() { for (const m of this.lines) m.material.dispose(); if (this.fan) { this.fan.geometry.dispose(); this.fan.material.dispose(); } }
}
