// 적 셋: 레거시 코드(플로피 방패를 든 녹슨 기사) · QA 봇(삼각대 저격 카메라) · 핫픽스 드론.
// 모두 손으로 찍은 점 그림을 뼈에 붙인 것이다. 몸은 점 격자에 딱 맞춰 옮기고, 기울일 때는 돌리지 않고 줄마다 밀어(shear)
// 점이 뭉개지지 않게 한다. 총만은 조준 각도 그대로 돌린다. 총의 축은 판정과 같은 높이(키의 7할)를 지난다.
import * as THREE from 'three';
import { ENEMY, type EnemyKind } from '../../../shared/game.ts';
import { Kit, instantiate, type RigInstance, type RigTemplate } from '../kit.ts';
import { actorMaterial } from '../materials.ts';
import { P } from '../pixel.ts';
import type { CharFrame, CharModel } from './types.ts';
import { clamp, damp, ik2, lerp, smooth, Spring, worldOf } from './pose.ts';

// ---------- 도구 ----------
type PixOpt = NonNullable<Parameters<Kit['pix']>[3]>;
const R = Math.round, TAU = Math.PI * 2;
/** 쓰러지는 데 걸리는 시간(초): 화면(scene.ts)이 k 를 0 → 1 로 올리는 시간과 같다 */
const DIE = 0.9;

/** 그림 조각을 온몸 그림의 자리(왼쪽 x, 위쪽 y. 단위는 점, 발밑 가운데가 0)로 놓는다. 뼈는 조각의 가운데(또는 px, py 점)에 생긴다 */
class Sheet {
  readonly k = new Kit();
  private abs = new Map<string, [number, number]>();
  constructor(private pal: Record<string, string>) {}
  part(name: string, parent: string | null, rows: readonly string[], x: number, top: number, o: PixOpt & { px?: number; py?: number } = {}) {
    const w = Math.max(...rows.map(r => r.length)), p = (parent && this.abs.get(parent)) || [0, 0];
    const jx = x + (o.px ?? w >> 1), jy = top - (o.py ?? rows.length >> 1);
    this.abs.set(name, [jx, jy]); this.k.joint(name, parent, jx - p[0], jy - p[1]);
    return this.over(name, rows, x, top, o);
  }
  /** 이미 있는 뼈에 그림을 더 얹는다 */
  over(name: string, rows: readonly string[], x: number, top: number, o: PixOpt = {}) {
    const [jx, jy] = this.abs.get(name)!;
    this.k.on(name).pix(rows, jx - x, top - jy, { ...o, pal: { ...this.pal, ...o.pal } });
    return this;
  }
}

/** 뼈를 쉴 때의 자리에서 (dx, dy)점 옮기고, 줄마다 kx(가로) · ky(세로) 만큼 밀어 기울인다 */
function lay(r: RigInstance, n: string, dx: number, dy: number, kx = 0, ky = 0) {
  const b = r.bone[n], q = r.rest[n]; b.matrixAutoUpdate = false;
  b.matrix.set(1, kx, 0, q.x + R(dx) * P, ky, 1, 0, q.y + R(dy) * P, 0, 0, 1, q.z, 0, 0, 0, 1); b.matrixWorldNeedsUpdate = true;
}
/** 그림 갈아 끼우기: 보일 것만 크기 1 */
const show = (b: THREE.Bone, on: boolean) => { b.scale.setScalar(on ? 1 : 1e-4); };
/** 총구 끝 (축에서 len점 앞). 캐릭터는 원근 없이 z = 0 에 찍히므로 깊이를 0 으로 돌려줘야 조준선이 총구에서 어긋나지 않는다 */
const tipOf = (gun: THREE.Bone, len: number, out: THREE.Vector3) => worldOf(gun, len * P, 0, 0, out).setZ(0);
/** 시뮬레이션의 조준 각도 → 오른쪽을 보는 그림 안에서의 각도 (위가 +) */
const local = (aim: number, face: number) => { const a = face > 0 ? -aim : aim - Math.PI; return Math.atan2(Math.sin(a), Math.cos(a)); };

/** 돌아서기: 좌우로 뒤집힌 그림으로 넘어가되, 그 사이는 몸이 실제로 도는 것처럼 좁아졌다 넓어진다 */
class Flip {
  private k = -1;
  constructor(private mesh: THREE.Object3D, private time: number) {}
  /** 돌아가는 정도(0 = 멈춤, 1 = 한가운데)를 돌려준다 */
  step(face: number, dt: number) {
    const to = face > 0 ? 0 : 1; if (this.k < 0) this.k = to;
    this.k = to > this.k ? Math.min(to, this.k + dt / this.time) : Math.max(to, this.k - dt / this.time);
    const a = smooth(this.k) * Math.PI, back = a > Math.PI / 2;
    this.mesh.scale.x = back ? -1 : 1; this.mesh.rotation.y = back ? a - Math.PI : a;
    return Math.sin(a);
  }
}

/** 총 겨누기: 쉬는 각도 ↔ 조준 각도. 다 들면(k = 1) 조준 각도와 정확히 같다. 쏜 뒤에는 잠깐 그대로 들고 있는다 */
class Aim {
  k = 0; a = 0; t = 0; last = 0; private hold = 0;
  constructor(private raise: number, private keep: number) {}
  step(f: CharFrame, rest: number, dt: number) {
    if (f.aim !== null) { this.last = local(f.aim, f.face); this.hold = this.keep; this.t += dt; } else { this.hold -= dt; this.t = 0; }
    if (f.grab) this.hold = 0;
    this.k = clamp(this.k + (this.hold > 0 ? dt : -dt * 0.5) / this.raise, 0, 1);
    return (this.a = lerp(rest, this.last, smooth(this.k)));
  }
}

/** 쓰러질 때 떨어져 나가는 조각들: at 초 뒤에 (vx, vy)로 튀어 올라 spin 만큼 돌며 떨어지고, 바닥에서 h점 높이에 눕는다 */
interface Piece { at: number; vx: number; vy: number; spin: number; h: number }
class Pieces {
  private from: Record<string, [number, number, number]> | null = null;
  constructor(private r: RigInstance, private list: Record<string, Piece>) {}
  /** 처음 부를 때의 자세에서 이어서 떨어진다 */
  private start() {
    const from: Record<string, [number, number, number]> = {};
    for (const n of Object.keys(this.list)) {
      const b = this.r.bone[n], e = b.matrix.elements;
      if (!b.matrixAutoUpdate) { b.position.set(e[12], e[13], e[14]); b.matrixAutoUpdate = true; }
      from[n] = [b.position.x, b.position.y, b.rotation.z];
    }
    return from;
  }
  step(time: number, dir: number) {
    const from = (this.from ??= this.start()), G = 980;
    for (const [n, p] of Object.entries(this.list)) {
      const b = this.r.bone[n], [x, y, a] = from[n], land = p.h * P, past = Math.max(0, time - p.at);
      const fall = (p.vy + Math.sqrt(p.vy * p.vy + 2 * G * Math.max(0, y - land))) / G, t = Math.min(past, fall), slide = Math.min(0.05, (past - t) * 0.4);
      b.position.x = R((x + p.vx * dir * (t + slide)) / P) * P;
      b.position.y = R(Math.max(Math.min(y, land), y + p.vy * t - G * t * t / 2) / P) * P;
      b.rotation.z = a - p.spin * dir * t / Math.max(0.01, fall);
    }
  }
}

// ---------- 레거시 코드 ----------
const STEEL = {
  1: '#1e1e31', 2: '#3a3f5c', 3: '#5f6888', 4: '#8c97b1', 5: '#ccd5e3', 6: '#4a282c', 7: '#8c4b35', 8: '#c27540', 9: '#e0a263', k: '#0f0e17',
  a: '#ff9a3a', A: '#c8481c', W: '#ffe2a0', b: '#434c6b', B: '#2f3551', v: '#67729a', t: '#dccba6', T: '#a8916f', i: '#5b4a42',
};
const L_HEAD = [
  '....34443.....',
  '..344555543...',
  '.34455554443..',
  '.344444444432.',
  '.334448744432.',
  '12222222222221',
  '231kkkkkkkkkk1',
  '7331kkkkkkkkk1',
  '78344354443421',
  '273434k4k4k32.',
  '1773344444332.',
  '187723k3k3k21.',
  '.1177223322k..',
  '...kkkkkkk....',
];
const L_EYE = [['aWa', 'AaA'], ['.aaWWa', 'AAaaaA'], ['aaaaWWa', 'AAaaaaA']];
const L_TORSO = [
  '....kkkkkkkk...',
  '..3k123333321..',
  '.38kk1344444321',
  '.3kkk1345544432',
  '78777k344444332',
  '3kkkkk344448732',
  '78777k334487732',
  '3kkkkk123877321',
  '78777k12334321.',
  '3kkkkk11233321.',
  '77767kk111111..',
  '.3kkkk1789871..',
  '.27767k1233321.',
  '..2kk13444332..',
  '...2k12348732..',
  '.....1237721...',
  '......11221....',
];
const L_TUBE = ['.AAaA31', 'AaaWa43', 'AaaWa32', '.AAA.21'];
const L_TUBE_OFF = ['.233231', '2k..243', '2.4..32', '.23k.21'];
const L_PAULD = ['...34443..', '.33455543.', '3344555443', '3444444432', '2344444332', '1789998771', 'k123333321', 'k.122221.k', '..kkkkkk..'];
const L_LEG = [
  '..2333..', '..2443..', '..2443..', '..1332..', 'k134431.', 'k1554431', 'k1344321', '.k12221.',
  '.k35432.', '.k34432.', '.k38432.', '.k78732.', 'k2344432', 'k33333321', 'k11111111',
];
const L_SHIELD = [
  'k4444544443.',
  'k4v3455b3b43',
  'k4b35kk5b342',
  'k4b35kk5bb32',
  'k4b35kk5bb32',
  'k4b344444832',
  'k4b233333782',
  'k4bbbbbbb873',
  'k4bvbbbbbbB3',
  'k4bbvbbbbbB3',
  'k4BBBvBBBBB3',
  'k4tttttttTB3',
  'k4tiiiiitTB3',
  'k4tttttttTB3',
  'k3tiiiittTB3',
  'k3tttttTTTB3',
  'k3tiiiitTTB3',
  'k3TTTTTTTTB3',
  'k37BBBBBkkB7',
  'k3877BB8kk87',
  '.k3987799887',
  '..k22222222.',
];
const L_GUN = [
  '.........9...9....99',
  '...88777794459445955',
  '.8898733393339333943',
  '88879822292229222922',
  '8877.k2119111911192.',
  '887..k7..........99.',
  '77..................',
];
const L_ARM_U = ['.33.', '2442', '2442', '2332', '1221', '.11.'];
const L_ARM_L = ['3443', '2442', '1331', '6876', '6776', '1661', '.11.'];
const RIBBON = [['lnR', 'lnR', 'lnR', 'lnR'], ['lnR', 'nkE', 'lnR', 'lnR'], ['lnR', 'lnR', '3332', '9.9.']];
const DROOP = [-0.42, 0.5, -0.3];
const PLUME = [['..788', '.8877', '87776', '766..'], ['..87', '.877', '877.', '76..'], ['.87', '87.', '7..']];

let LT: RigTemplate | null = null;
function legacyRig() {
  if (LT) return LT;
  const s = new Sheet(STEEL), iron = { metal: 0.25, rough: 0.6 }, cable = { l: '#7c86a8', n: '#4d5474', R: '#9a4448', E: '#6a2c38' };
  const far = { 2: '#2a2c48', 3: '#434a6a', 4: '#5c6685', 5: '#79849f', 7: '#5e3530', 8: '#7a4a38' };
  s.part('lb', null, L_LEG, -5, 15, { d: 5, z: -4, px: 3, py: 15, pal: far });
  s.part('lf', null, L_LEG, -2, 15, { d: 5, z: 1, px: 3, py: 15, ...iron });
  s.part('body', null, L_TORSO, -8, 29, { d: 7, ...iron });
  s.over('body', ['ttt', 'tiT', 'tTT'], -6, 15, { d: 1, z: 3.4 }); // 등에 붙은 쪽지: '미안하다. 급했다.'
  for (let i = 0; i < 3; i++) {
    s.part(`t${i}`, 'body', L_TUBE, -13, 27 - i * 5, { d: 4, z: 1, glow: { a: 1.15, W: 2, A: 0.9 } });
    s.part(`x${i}`, 'body', L_TUBE_OFF, -13, 27 - i * 5, { d: 4, z: 1 });
    s.part(`c${i}`, i ? `c${i - 1}` : 'body', RIBBON[i], -9, 14 - i * 4, { d: 2, z: -0.5, px: 1, py: 0, pal: cable });
  }
  s.part('head', 'body', L_HEAD, -5, 42, { d: 10, ...iron });
  PLUME.forEach((q, i) => s.part(`p${i}`, i ? `p${i - 1}` : 'head', q, [-6, -9, -11][i], [44, 42, 39][i], { d: 3, px: [4, 3, 2][i], py: i ? 0 : 2 }));
  L_EYE.forEach((q, i) => s.part(`e${i}`, 'head', q, 2 - i, 36, { d: 2, z: 4.6, glow: { a: 1 + i * 0.2, W: 1.4 + i * 0.4, A: 0.7 } }));
  s.part('shield', null, L_SHIELD, 1, 25, { d: 3, z: 7, metal: 0.2 });
  s.part('gun', null, L_GUN, -4, 31, { d: 3, px: 6, py: 2, metal: 0.3, rough: 0.5 });
  s.part('au', null, L_ARM_U, -2, 28, { d: 3, px: 2, py: 0 });
  s.part('al', null, L_ARM_L, -2, 22, { d: 3, px: 2, py: 0 });
  s.part('pauld', 'body', L_PAULD, -6, 31, { d: 4, z: 10, ...iron });
  return (LT = s.k.rig());
}

function makeLegacy(): CharModel {
  const mat = actorMaterial('#ffb347'), r = instantiate(legacyRig(), mat), root = new THREE.Group(), b = r.bone; root.add(r.mesh);
  const flip = new Flip(r.mesh, 0.46), aim = new Aim(0.2, 0.55);
  const rec = new Spring(0, 260, 20), hit = new Spring(0, 190, 13), sway = new Spring(0, 60, 5), dip = new Spring(0, 160, 18);
  let ph = Math.random(), walk = 0, hp = 1, was = 1, age = 0, held = 0;
  const fall = new Pieces(r, { // 방패부터 다리까지 하나씩 떨어진다
    shield: { at: 0, vx: 26, vy: 40, spin: 1.5, h: 6 }, gun: { at: 0.02, vx: 60, vy: 90, spin: -2.6, h: 2 }, head: { at: 0.05, vx: 62, vy: 130, spin: 4.6, h: 6 },
    au: { at: 0.1, vx: 20, vy: 20, spin: 2, h: 3 }, al: { at: 0.1, vx: 34, vy: 40, spin: 3, h: 3 }, pauld: { at: 0.12, vx: 46, vy: 60, spin: 2.4, h: 3 },
    body: { at: 0.2, vx: 16, vy: 0, spin: 1.5, h: 7 }, lb: { at: 0.3, vx: -6, vy: 30, spin: -1.4, h: 4 }, lf: { at: 0.34, vx: 8, vy: 30, spin: 1.5, h: 4 },
  });
  return {
    root, mat,
    update(f, dt, t) {
      const mid = flip.step(f.face, dt), go = f.vx * f.face; age += dt;
      if (f.face !== was) { was = f.face; sway.kick(26); dip.kick(-60); }
      if (f.hurt) { hit.kick(-5); sway.kick(-40); }
      if (f.fired) { rec.kick(130); hit.kick(-3.4); }
      hp = Math.min(hp, f.hp); held = damp(held, f.grab ? 1 : 0, 26, dt); // 붙잡히면 뒤로 젖혀져 버둥댄다
      rec.step(0, dt); hit.step(0, dt); dip.step(0, dt); sway.step(-go * 0.12, dt);
      walk = damp(walk, Math.min(1, Math.abs(f.vx) / 9), 9, dt); ph += go * dt / 18;

      // 몸: 숨쉬기 · 디딜 때마다 내려앉기 · 기울기
      const breathe = Math.sin(t * 1.9) > 0.2 ? 0 : -1, plant = walk * Math.max(0, Math.cos(ph * TAU * 2)), struggle = held * (0.24 + 0.05 * Math.sin(age * 40));
      const lean = hit.x * 0.55 + 0.05 * walk + (f.alert ? 0.04 : 0) + mid * 0.06 - struggle;
      const bx = Math.sin(ph * TAU) * 0.8 * walk, by = breathe * (1 - walk) - plant * 1.2 - mid * 1.4 + clamp(dip.x, -2, 0);
      const at = (y: number) => bx + lean * (y - 13); // 기운 몸에서 그 높이의 자리
      lay(r, 'body', at(21), by, lean);

      // 발: 디딘 발은 땅에 붙고, 뒷발은 거의 들지 못하고 끌려온다
      for (const [n, o, home, up] of [['lf', 0, -2.1, 2.4], ['lb', 0.5, 2.7, 0.9]] as const) {
        const u = (((ph + o) % 1) + 1) % 1, swing = (u - 0.62) / 0.38, fx = swing < 0 ? lerp(4.6, -4.6, u / 0.62) : lerp(-4.6, 4.6, smooth(swing));
        const x = fx * walk + home * (1 - walk), y = swing < 0 ? 0 : Math.sin(swing * Math.PI) * up * walk;
        lay(r, n, x, y + (n === 'lf' && mid > 0.05 ? mid * 1.6 : 0), (bx - R(x)) / 13);
      }

      // 투구 · 눈: 알아채면 고개를 들고, 겨누면 총 쪽으로 숙인다
      const nod = f.alert === 2 ? -1 : f.alert, eye = f.alert === 2 ? (aim.t > 0.7 ? 2 : 1) : f.alert;
      lay(r, 'head', f.alert === 2 ? 1 : 0, nod - mid); for (let i = 0; i < 3; i++) show(b[`e${i}`], i === eye);
      mat.u.uGlow.value = damp(mat.u.uGlow.value, f.alert === 2 ? 1.25 : 1, 10, dt);

      // 등: 진공관은 남은 체력만큼만 켜져 있다. 전선과 투구 장식은 늦게 따라온다
      const flicker = hit.x < -0.12 && Math.floor(age * 30) % 2 === 1;
      for (let i = 0; i < 3; i++) {
        const on = i === 2 || hp > (2 - i) / 3 + 0.02; show(b[`t${i}`], on && !flicker); show(b[`x${i}`], !on);
        b[`c${i}`].rotation.z = DROOP[i] + clamp(sway.x * 0.03 + Math.sin(t * 1.7 - i * 0.8) * 0.06, -0.35, 0.35);
        b[`p${i}`].rotation.z = clamp(sway.x * 0.04 + Math.sin(t * 2.3 - i) * 0.09, -0.6, 0.6);
      }

      // 총: 쉴 때는 방패 뒤에 숨기고, 겨눌 때는 방패 위에 얹는다
      const a = aim.step(f, -1.05, dt), k = smooth(aim.k), kick = clamp(rec.x, 0, 5), up = k > 0.4, fit = (v: number) => (k > 0.98 ? v : R(v));
      const gx = fit(lerp(1, 2, k) + at(29) - Math.cos(a) * kick), gy = fit(lerp(24, 29, k) + by * (1 - k) - Math.sin(a) * kick);
      b.gun.position.set(gx * P, gy * P, (up ? 9.6 : 4.4) * P); b.gun.rotation.z = a + (f.aim === null ? kick * 0.09 : 0);
      const sx = at(27) - 1, sy = 27 + by, [u, l] = ik2(gx + Math.sin(a) * 2.5 - sx, gy - Math.cos(a) * 2.5 - sy, 5, 5.4, -1);
      b.au.position.set(sx * P, sy * P, (up ? 8.8 : 3.4) * P); b.au.rotation.z = u;
      b.al.position.set((sx + Math.sin(u) * 5) * P, (sy - Math.cos(u) * 5) * P, (up ? 9.2 : 3.8) * P); b.al.rotation.z = u + l;

      // 방패: 알아채면 치켜들고, 걸을 때는 땅에 끌린다
      lay(r, 'shield', at(14) + (f.alert === 2 ? 1 : 0) - mid * 3 + hit.x * 4, (f.alert ? 1 : 0) + by * 0.5 - plant * 0.4 - held * 2, lean * 0.6);
    },
    muzzle(out) { return tipOf(b.gun, 13, out); },
    die(k, dir, dt) {
      flip.step(was, dt); mat.u.uGlow.value = Math.max(0.1, 1 - k * 2.4);
      if (k > 0.08) for (let i = 0; i < 3; i++) { show(b[`t${i}`], false); show(b[`x${i}`], true); }
      fall.step(k * DIE, dir * was);
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

// ---------- QA 봇 ----------
const CHINA = {
  1: '#2b2c44', 2: '#6a7197', 3: '#a4adca', 4: '#d5dbeb', 5: '#ffffff', k: '#12121c', K: '#1f2033', d: '#34364f', D: '#4c5070', m: '#6d7396', n: '#9aa2c2',
  b: '#5f93f0', B: '#2f55b8', v: '#a9cbff', W: '#ffffff', c: '#7df0b4', q: '#ff4a68', o: '#fab387',
};
const Q_HEAD = [
  '....mmmmmm......',
  '...m......D.....',
  '..344444444433..',
  '.35555555554443k',
  '35555554444kkkkk',
  '355554444kk.....',
  '34444444kk......',
  '3bbbb444kk......',
  '3BBBB443kk......',
  '23333333kkk.....',
  '.23333332kkkkkk.',
  '..22222222kkkk..',
];
const RING = ['..DmmD..', '.mkkkkD.', 'mkkkkkkD', 'mkkkkkkD', 'nkkkkkkD', 'nkkkkkkD', '.mkkkkD.', '..nDDD..'];
const IRIS = [
  ['.vvbb.', 'vWkkbB', 'vkkkkB', 'bkkkkB', 'bbkkBB', '.BBBB.'],
  ['......', '.vvb..', '.vWkB.', '.bkkB.', '..BB..', '......'],
  ['..DD..', '.DDDD.', 'DDvbDD', 'DDbBDD', '.DDDD.', '..DD..'],
  ['..vv..', '.vWWv.', 'vWWWWv', 'vWWWWv', '.vWWv.', '..vv..'],
];
const Q_BODY = [
  '...DnmD...',
  '...DnmD...',
  '...DnmD...',
  '...DnmD...',
  '...DnmD...',
  '.24555442.',
  '2455554432',
  '35kkkkkk43',
  '34kKKKKk43',
  '34kKKKKk43',
  '34kKKKKk43',
  '34kKKKKk43',
  '34kkkkkk42',
  '3444444332',
  '.23333332.',
  '..DnnmmD..',
  '...DmmD...',
];
const Q_PASS = ['...c', 'c.c.', '.c..'], Q_FAIL = ['q..q', '.qq.', '.qq.', 'q..q'];
const Q_LEG_F = [
  '.44......', '.453.....', '..453....', '..443....', '...432...', '...DmD...', '....nm...',
  '....nmD..', '.....nm..', '.....nmD.', '......nm.', '.....3332', '.....DDDD',
];
const Q_LEG_M = ['344', '344', '343', '342', 'DmD', '.nm', '.nm', '.nm', '.nm', '.nm', '.nm', '3332', 'DDDD'];
const Q_GUN = [
  '........DDDDDDD................',
  '.......kvnmmmmDb...............',
  '........DDDDDDD................',
  '.55......D..D..............nnno',
  '55555555555555544nnnnnnnnnnmmmo',
  '4444444444433333mmmmmmmmmmmDDDo',
  '.33...DD.DDD...............DDDo',
  '......DD..DD...................',
];
const Q_SLIP = ['5555', '5qq5', '5555', '5q55', '5qq5', '5555', '4444'];

let QT: RigTemplate | null = null;
function qaRig() {
  if (QT) return QT;
  const s = new Sheet(CHINA), far = { 3: '#7f88a8', 4: '#9aa3c0', m: '#4c5070', D: '#34364f' };
  s.part('lm', null, Q_LEG_M, -1, 13, { d: 3, z: -3, px: 1, py: 0, pal: far });
  s.part('hub', null, Q_BODY, -5, 28, { d: 8, px: 5, py: 16 });
  s.part('lb', null, Q_LEG_F.map(l => [...l.padEnd(9, '.')].reverse().join('')), -9, 13, { d: 3, z: 1, px: 7, py: 0 });
  s.part('lf', null, Q_LEG_F, 0, 13, { d: 3, z: 1, px: 1, py: 0 });
  s.part('ok', 'hub', Q_PASS, -2, 20, { d: 1, z: 4.4, glow: { c: 1.3 } });
  s.part('no', 'hub', Q_FAIL, -2, 20, { d: 1, z: 4.4, glow: { q: 1.7 } });
  s.part('slip', 'hub', Q_SLIP, 3, 16, { d: 1, z: 4.8, glow: { 5: 0.35 } });
  s.part('head', 'hub', Q_HEAD, -7, 39, { d: 9 });
  s.part('ring', 'head', RING, 1, 36, { d: 3, z: 4 });
  IRIS.forEach((e, i) => s.part(`i${i}`, 'ring', e, 2, 35, { d: 1, z: 5.6, glow: { b: 1, v: 1.2, W: i === 3 ? 3.4 : 1.7, B: 0.7 } }));
  s.part('rec', 'head', ['qq', 'qq'], -5, 38, { d: 2, z: 4, glow: { q: 1.4 }, blink: 5 });
  s.part('gun', null, Q_GUN, -10, 32, { d: 3, z: 9, px: 10, py: 5, metal: 0.1, rough: 0.5, glow: { v: 1.4 } });
  s.over('gun', ['.DD.', 'DmmD', 'DmDD', '.DD.'], -2, 29, { d: 2, z: 10.6 });
  return (QT = s.k.rig());
}

function makeQa(): CharModel {
  const mat = actorMaterial('#7dffb0'), r = instantiate(qaRig(), mat), root = new THREE.Group(), b = r.bone; root.add(r.mesh);
  const flip = new Flip(r.mesh, 0.2), aim = new Aim(0.16, 0.5), rec = new Spring(0, 220, 17), hit = new Spring(0, 260, 14);
  const drop = new Pieces(r, { gun: { at: 0.04, vx: 24, vy: 70, spin: 2.6, h: 2 } }), seed = Math.random() * 9;
  let was = 1, wake = 0, held = 0;
  const lens = (n: number) => IRIS.forEach((_, i) => show(b[`i${i}`], i === n));
  return {
    root, mat,
    update(f, dt, t) {
      was = f.face; flip.step(f.face, dt); wake = f.alert ? Math.min(1, wake + dt / 0.35) : 0; held = damp(held, f.grab ? 1 : 0, 26, dt);
      if (f.fired) { rec.kick(150); hit.kick(-1.4); }
      if (f.hurt) hit.kick(-5);
      rec.step(0, dt); hit.step(0, dt);
      const kick = clamp(rec.x, 0, 6), sink = kick > 2 ? -1 : 0, lean = hit.x * 0.5 - held * (0.2 + 0.06 * Math.sin(t * 42)), scan = Math.sin(t * 0.9 + seed);
      lay(r, 'hub', 0, sink, lean); for (const n of ['lm', 'lb', 'lf']) lay(r, n, 0, sink);

      // 머리: 쉴 때는 렌즈가 먼저, 고개가 나중에 좌우를 훑는다. 알아채면 번쩍 든다
      lay(r, 'head', (f.alert ? 0 : R(Math.sin(t * 0.9 + seed - 0.4) * 0.8)) - (kick > 1.5 ? 1 : 0), f.alert === 1 && wake < 1 ? 1 : 0);
      lay(r, 'ring', f.alert ? 1 : scan * 1.6, 0);

      // 겨누는 동안 조리개가 닫히다가 쏘기 직전에 하얗게 번쩍인다. 가슴의 판정은 합격 → 불합격
      const no = f.aim !== null, p = aim.t / ENEMY.qa.telegraph;
      lens(!no ? (kick > 0.6 ? 3 : 0) : p > 0.84 ? 3 : p > 0.42 ? 2 : p > 0.1 ? 1 : 0);
      show(b.ok, !no); show(b.no, no && (p > 0.84 || Math.floor(aim.t * (4 + aim.t * 5)) % 4 < 3)); show(b.slip, false);

      const a = aim.step(f, 0, dt), rest = (1 - aim.k) * (sink - (!f.alert && scan > 0.55 ? 1 : 0));
      b.gun.position.set((lean * 15 - Math.cos(a) * kick) * P, (27 + rest - Math.sin(a) * kick) * P, 0); b.gun.rotation.z = a + (no ? 0 : kick * 0.03);
    },
    muzzle(out) { return tipOf(b.gun, 21, out); },
    // 다리 하나가 꺾이고 → 그쪽으로 넘어가고 → 불합격 쪽지를 뱉는다
    die(k, dir, dt) {
      flip.step(was, dt); const T = k * DIE, side = dir * was, [bad, good] = side > 0 ? ['lf', 'lb'] : ['lb', 'lf'];
      const buck = smooth(T / 0.16), over = clamp((T - 0.07) / 0.34, 0, 1), tip = over * over, hop = Math.sin(clamp((T - 0.41) / 0.14, 0, 1) * Math.PI) * 0.08;
      const turn = (n: string, rot: number, x: number, down: number) => {
        const q = b[n]; q.matrixAutoUpdate = true; q.rotation.z = rot * side; q.position.set(r.rest[n].x + x * side * P, r.rest[n].y - down * P, 0);
      };
      turn(bad, buck * 1.35, 0, buck * 2 + tip * 7); turn(good, -tip * 1.1, 0, tip * 9); turn('lm', -tip * 0.9, 0, tip * 9);
      turn('hub', hop - tip * 1.5, tip * 5, buck * 2 + tip * 5);
      drop.step(T, side); lens(T < 0.06 ? 3 : T < 0.3 ? 2 : -1); show(b.ok, false); show(b.no, T < 0.5 && Math.floor(T * 22) % 2 === 0);
      const out = clamp((T - 0.1) / 0.3, 0, 1); show(b.slip, out > 0); b.slip.position.x = r.rest.slip.x + R(out * 5) * P;
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

// ---------- 핫픽스 드론 ----------
const HAZARD = {
  2: '#9c6426', 3: '#d9a038', 4: '#f5c443', 5: '#ffe484', k: '#191822', d: '#2e324a', D: '#4a5170', m: '#6f7899', l: '#a9b3cd', w: '#eef3ff',
  q: '#ff3b5c', E: '#a01c38', W: '#ffe0e0',
};
const D_HULL = [
  '...455kk555...',
  '..555kk555554.',
  '.555kk5555kkkk',
  '.44kk4444kkkkk',
  '34kk444kkkkkkk',
  '3kk444kk3kkkkk',
  '.k333kk3333k3.',
  '..2222222222..',
];
const D_ARM = ['.m.', 'dlm', 'dmD', '.d.'];
const D_EYE = [['.q.', 'qWq', '.q.'], ['EqE', 'qWq', 'EqE'], ['E..', '...', '..E']];
const ROTOR = [['.llwwwwll.'], ['...wwww...'], ['ll.lwwl.ll']];
const D_GUN = ['.lmm......', 'lmmmkmmmm3', 'mDDDkDDDD2', '.Ddd......'];

let DT: RigTemplate | null = null;
function droneRig() {
  if (DT) return DT;
  const s = new Sheet(HAZARD);
  s.part('hull', null, D_HULL, -7, 12, { d: 9, px: 7, py: 5 });
  s.over('hull', D_ARM, -8, 12, { d: 4, z: 1 }); s.over('hull', D_ARM, 5, 12, { d: 4, z: -3 });
  D_EYE.forEach((e, i) => s.part(`e${i}`, 'hull', e, 3, 9, { d: 1, z: 4.8, glow: { q: 1.1, W: 2.2, E: 0.7 } }));
  for (const [n, x] of [['a', -12], ['b', 1]] as const) {
    s.part(n, 'hull', ['m'], x + 5, 13, { d: 2 });
    ROTOR.forEach((q, i) => s.part(`${n}${i}`, n, q, x, 14, { d: 3, glow: { w: 0.35, l: 0.15 } }));
  }
  s.part('gun', null, D_GUN, -2, 5, { d: 3, z: 6, px: 2, py: 2, rough: 0.5 });
  return (DT = s.k.rig());
}

function makeDrone(): CharModel {
  const mat = actorMaterial('#ffe066'), r = instantiate(droneRig(), mat), root = new THREE.Group(), b = r.bone; root.add(r.mesh);
  const flip = new Flip(r.mesh, 0.16), aim = new Aim(0.12, 0.25), rec = new Spring(0, 300, 18), tilt = new Spring(0, 90, 11), seed = Math.random() * 9;
  let was = 1, spin = Math.random() * 3, age = 0;
  /** 날개 그림을 번갈아 보인다 (잔상). 왼쪽 · 오른쪽은 한 장씩 어긋난다 */
  const blades = (n: string, frame: number) => { for (let i = 0; i < 3; i++) show(b[`${n}${i}`], i === frame % 3); };
  const eye = (n: number) => { for (let i = 0; i < 3; i++) show(b[`e${i}`], i === n); };
  return {
    root, mat,
    update(f, dt, t) {
      was = f.face; flip.step(f.face, dt); spin += dt * (f.alert ? 26 : 18); const n = Math.floor(spin); blades('a', n); blades('b', n + 1); eye(f.alert === 2 ? 1 : 0);
      if (f.fired) rec.kick(70);
      if (f.hurt) tilt.kick(4);
      // 빠를수록 나아가는 쪽으로 숙인다 (가장 많이 18도)
      rec.step(0, dt); tilt.step(clamp(-f.vx * f.face / 80, -1, 1) * 0.32, dt);
      const kick = clamp(rec.x, 0, 3), y = (Math.sin(t * 3.1 + seed) > 0 ? 1 : 0) + kick * 0.4;
      lay(r, 'hull', 0, y, 0, tilt.x);
      // 총은 쉴 때 배 밑으로 접혀 있다가 겨눌 때 쑥 나온다
      const a = aim.step(f, 0, dt), back = kick + (1 - smooth(aim.k)) * 4;
      b.gun.position.set(-Math.cos(a) * back * P, (3 + R(y) - Math.sin(a) * back) * P, 0); b.gun.rotation.z = a;
    },
    muzzle(out) { return tipOf(b.gun, 8, out); },
    // 뒤쪽 날개가 떨어져 날아가고, 몸은 맴돌며 떨어진다
    die(k, dir, dt) {
      const T = k * DIE, side = dir * was; age += dt; flip.step(was, dt);
      b.a.position.set(r.rest.a.x - 30 * T - 90 * T * T, r.rest.a.y + 150 * T - 180 * T * T, 0); b.a.rotation.z = T * 14; blades('a', 0); blades('b', Math.floor(age * 16));
      lay(r, 'hull', 0, 0, 0, -0.36 - 0.25 * Math.sin(T * 22)); b.gun.position.y = (3 - T * 4) * P; b.gun.rotation.z = -0.9 - T * 2;
      eye(T < 0.08 ? 1 : Math.floor(age * 24) % 2 ? -1 : 2);
      r.mesh.rotation.y += smooth(T / 0.3) * T * 13; r.mesh.rotation.z = -side * T * 0.9;
      r.mesh.position.set(R((side * T * 34 + Math.sin(T * 12) * 7) / P) * P, R((26 * T - 170 * T * T) / P) * P, 0);
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

export const foes2: Partial<Record<EnemyKind, () => CharModel>> = { legacy: makeLegacy, qa: makeQa, drone: makeDrone };
