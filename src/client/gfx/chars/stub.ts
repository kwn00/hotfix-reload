// 임시 모형 (진짜 모형이 들어오면 지운다)
import * as THREE from 'three';
import { Kit, instantiate, type RigTemplate } from '../kit.ts';
import { actorMaterial } from '../materials.ts';
import type { CharModel } from './types.ts';
import { damp, worldOf } from './pose.ts';

const cache = new Map<string, RigTemplate>();
const COL: Record<string, string> = { player: '#89b4fa', bug: '#f38ba8', npe: '#cba6f7', conflict: '#fab387', debt: '#d8c7a0', legacy: '#7f849c', qa: '#eff1f5', drone: '#f9e2af', merge: '#fab387', monolith: '#45475a', monday: '#1c1220' };
export function makeStub(kind: string): CharModel {
  let t = cache.get(kind);
  if (!t) {
    const k = new Kit(), c = COL[kind] ?? '#ffffff';
    k.bone('hip', null, 0, 24, 0).capsule(7, 16, 0, 12, 0, { c, rough: 0.7 }).sphere(7, 0, 30, 0, { c: '#f5c9a6', rough: 0.6 });
    k.box(3, 2, 2, 6, 31, 3, { c: '#f38ba8', glow: 3 });
    k.rod([-3, 0, 4], [-3, -24, 4], 3, { c: '#313244' }).rod([3, 0, -4], [3, -24, -4], 3, { c: '#313244' });
    k.bone('gun', 'hip', 0, 12, 4).box(18, 4, 3, 12, 0, 0, { c: '#45475a', metal: 0.8, rough: 0.35 }, { r: 0.6 });
    t = k.rig(); cache.set(kind, t);
  }
  const mat = actorMaterial(COL[kind]), r = instantiate(t, mat), root = new THREE.Group(); root.add(r.mesh);
  let yaw = 0;
  return {
    root, mat,
    update(f, dt) { yaw = damp(yaw, f.face > 0 ? 0 : Math.PI, 14, dt); r.mesh.rotation.y = yaw; r.bone.gun.rotation.z = f.aim === null ? -0.5 : f.face > 0 ? -f.aim : f.aim - Math.PI; r.mesh.scale.y = f.crouch ? 0.6 : 1; },
    muzzle(out) { return worldOf(r.bone.gun, 21, 0, 0, out); },
    die(k, dir) { r.mesh.rotation.z = -dir * k * 1.4; },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}
