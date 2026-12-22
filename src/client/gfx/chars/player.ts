// 주인공: 후드티 + 헤드폰의 온콜 개발자. 픽셀 그림 조각(머리 · 몸 · 팔 · 다리 · 총)을 뼈에 붙여 움직인다.
// 키 42점(56px), 숙이면 22점. 총 높이는 판정과 같다: 서서 27점(36px), 숙여서 13.5점(18px).
import * as THREE from 'three';
import { Kit, instantiate, type RigTemplate } from '../kit.ts';
import { actorMaterial } from '../materials.ts';
import { P } from '../pixel.ts';
import type { CharModel } from './types.ts';
import { damp, ik2, Spring, worldOf } from './pose.ts';

const HEAD = [
  '...hhhhhh...',
  '..hhhhhhhh..',
  '.hhhhhhhhhh.',
  '.hHhhhhhhhh.',
  '.hHddhhhsss.',
  '.HdDDdssssss',
  '.HdaDdsskss.',
  '.HdDDdsskss.',
  '..HddssssSs.',
  '...HSsssss..',
  '....SSSss...',
];
const TORSO = [
  '...VbbbbV...',
  '..bbvvvvbb..',
  '.VbbvvvvbbV.',
  '.Vbbbvvbbbb.',
  '.VbbbbwbbbB.',
  '.VbbbbbbbbB.',
  '.VBbbbbbbbB.',
  '.VBbbbbbbBB.',
  '.VBBbbbbbBV.',
  '.VBBVVVVBBV.',
  '..BBBBBBBB..',
  '..VBBBBBBV..',
  '..VVVVVVVV..',
];
const ARM_U = ['.bb.', 'bbbB', 'bbbB', 'bbBB', 'bbBB', '.BB.'];
const ARM_L = ['.BB.', 'bbBB', 'bbBB', 'VVVV', '.ss.', 'sssS', '.sS.'];
const LEG_U = ['.jjj.', 'jjjjJ', 'jjjjJ', 'jjjJJ', 'jjjJJ', '.jjJ.', '.jJJ.'];
const LEG_L = ['.jjJ.', '.jjJ.', '.jJJ.', '.jJJ.', '.JJJ.', 'wwwl..', 'wwwwwl', 'llllll'];
const GUN = ['mmmmmmmmm', 'dDDDDDDDd', '.dd.d....', '.dd......', '.dd......'];

let T: RigTemplate | null = null;
function template() {
  if (T) return T;
  const k = new Kit(), leg = (n: string, z: number, pal?: Record<string, string>) => { k.joint(`${n}1`, 'hip', 0, 0, z).pix(LEG_U, 2.5, 0.5, { d: 4, pal }); k.joint(`${n}2`, `${n}1`, 0, -6.5, 0).pix(LEG_L, 2.5, 0.5, { d: 4, pal }); };
  const arm = (n: string, z: number, pal?: Record<string, string>) => { k.joint(`${n}1`, 'chest', 0, 10, z).pix(ARM_U, 2, 1, { d: 3, pal }); k.joint(`${n}2`, `${n}1`, 0, -5, 0).pix(ARM_L, 2, 0.5, { d: 3, pal }); };
  const far = { b: '#5a7fd6', B: '#3d5aa8', V: '#2f4688', j: '#33497a', J: '#26365c', s: '#d99a78', S: '#b87d5e', w: '#bac2de', l: '#8f97b5' };
  k.joint('hip', null, 0, 14); leg('lb', -3, far); k.joint('chest', 'hip', 0, 0); arm('ab', -4, far);
  k.on('chest').pix(TORSO, 6, 13, { d: 7 });
  k.joint('head', 'chest', 0.5, 13).pix(HEAD, 6, 10.5, { d: 8, glow: { a: 3 }, blink: 3 });
  leg('lf', 3); arm('af', 4); k.joint('gun', 'chest', 0, 10, 2).pix(GUN, 1.5, 2, { d: 2, rough: 0.35, metal: 0.7 });
  return (T = k.rig());
}

export function makePlayer(): CharModel {
  const mat = actorMaterial('#89b4fa'), r = instantiate(template(), mat), root = new THREE.Group(), b = r.bone; root.add(r.mesh);
  let yaw = 0, ph = 0, cr = 0, run = 0; const rec = new Spring(0, 420, 26);
  return {
    root, mat,
    update(f, dt) {
      yaw = damp(yaw, f.face > 0 ? 0 : Math.PI, 26, dt); r.mesh.rotation.y = yaw; cr = damp(cr, f.crouch ? 1 : 0, 22, dt); run = damp(run, f.ground ? Math.min(1, Math.abs(f.vx) / 110) : 0, 18, dt);
      ph += Math.abs(f.vx) * dt / 34 * (f.vx * f.face >= 0 ? 1 : -1); const hop = Math.abs(Math.sin(ph * Math.PI * 2)) * run * 1.2;
      const hip = 14 - cr * 7.5 - hop * 0.5; b.hip.position.y = hip * P; b.chest.rotation.z = -0.05 * run - cr * 0.12; if (f.fired) rec.kick(9); rec.step(0, dt);
      (['lf', 'lb'] as const).forEach((n, i) => { const a = (ph + i * 0.5) * Math.PI * 2, fx = f.ground ? Math.cos(a) * 7 * run + (i ? -2.4 : 2.4) * (1 - run) - cr * (i ? 3 : -2) : (i ? -4 : 3), fy = f.ground ? Math.max(0, -Math.sin(a)) * 4.5 * run : 3 + (f.vy > 0 ? 3 : 0); const [u, l] = ik2(fx, fy - hip + 1, 6.5, 6.5, 1); b[`${n}1`].rotation.z = u; b[`${n}2`].rotation.z = l; });
      const aim = f.aim === null ? -0.7 : f.face > 0 ? -f.aim : f.aim - Math.PI, a = Math.atan2(Math.sin(aim), Math.cos(aim)), gy = (cr * 13.5 + (1 - cr) * 27) - hip, reach = 11 - rec.x, gx = Math.cos(a) * reach, gz = gy + Math.sin(a) * reach;
      b.gun.position.set(gx * P, gz * P, 2 * P); b.gun.rotation.z = a + rec.x * 0.05 - b.chest.rotation.z;
      for (const [n, dx] of [['af', 0], ['ab', 2]] as const) { const [u, l] = ik2(gx + dx * Math.cos(a), gz - 10 + dx * Math.sin(a) - 1, 5, 6, -1); b[`${n}1`].rotation.z = u; b[`${n}2`].rotation.z = l; }
      b.head.rotation.z = a * 0.35; b.head.position.y = 13 * P;
    },
    muzzle(out) { return worldOf(b.gun, 8 * P, 0.5 * P, 0, out); },
    die(k, dir) { r.mesh.rotation.z = -dir * Math.min(1, k * 2.2) * 1.5; },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}
