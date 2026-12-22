// 졸개 넷: 버그(딱정벌레) · NPE(가슴이 뚫린 유령) · Merge Conflict(둘이 붙은 몸) · 기술 부채(서류 더미를 진 옛 PC).
// 점으로 찍은 조각을 뼈에 붙여 움직인다. 돌아설 때는 종이를 뒤집듯 좌우로 접으므로, 앞쪽 팔은 늘 앞에 있다.
// 총은 언제나 판정과 같은 높이(키의 70%)의 어깨점을 지나는 직선 위에 있다: 겨누면 총열 · 조준선 · 탄길이 한 줄이 된다.
import * as THREE from 'three';
import type { EnemyKind } from '../../../shared/game.ts';
import { Kit, instantiate, type RigInstance, type RigTemplate } from '../kit.ts';
import { actorMaterial, type ActorMaterial } from '../materials.ts';
import { P } from '../pixel.ts';
import type { CharFrame, CharModel } from './types.ts';
import { clamp, damp, ik2, lerp, smooth, Spring, worldOf } from './pose.ts';

type Rows = readonly string[];
type Bones = Record<string, THREE.Bone>;
type PixOpt = Parameters<Kit['pix']>[3];
const { sin, cos, abs, max, round, floor, PI } = Math, TAU = PI * 2;

// ---------- 도우미 ----------
/** 점 격자에 맞춰 놓는다 (돌지 않는 조각은 이래야 그림이 그대로 찍힌다) */
const put = (b: THREE.Bone, x: number, y: number) => { b.position.x = round(x) * P; b.position.y = round(y) * P; };
/** 점보다 잘게 놓는다 (팔 · 총처럼 도는 것) */
const set = (b: THREE.Bone, x: number, y: number) => { b.position.x = x * P; b.position.y = y * P; };
const show = (b: THREE.Bone, on: boolean) => { b.scale.setScalar(on ? 1 : 1e-4); };
/** 계단처럼 끊은 값 (손으로 그린 장면처럼) */
const step = (v: number, n: number) => round(v * n) / n;
/** 0 → 1 로 떠올랐다가 돌아오는 봉우리 */
const bump = (k: number) => sin(clamp(k, 0, 1) * PI);
/** 되풀이해도 늘 같은 어수선함 (−1~1) */
const jit = (n: number) => { const v = sin(n * 127.1 + 3.7) * 43758.5; return (v - floor(v)) * 2 - 1; };
/** 팔다리 한 짝을 목표에 닿게 굽힌다 */
const reach = (b: Bones, n: string, x: number, y: number, l1: number, l2: number, bend: 1 | -1, turn = 0) => {
  const [u, l] = ik2(x, y, l1, l2, bend); b[`${n}1`].rotation.z = u - turn; b[`${n}2`].rotation.z = l;
};

/** 다리 한 짝: (x, y) 는 발목의 자리. 발바닥은 바닥과 나란하고, 들린 발은 발끝이 처진다 (pitch) */
const legTo = (b: Bones, n: string, x: number, y: number, l1: number, l2: number, pitch = 0, turn = 0) => {
  reach(b, n, x, y, l1, l2, 1, turn); b[`${n}3`].rotation.z = -b[`${n}1`].rotation.z - b[`${n}2`].rotation.z - turn - pitch;
};
/** 쓰러지는 몸에 딸려 가지 않고 바닥에 남는 것: (x, y) 는 발밑 기준 (앞이 +), rot 은 제 각도 */
const pin = (mesh: THREE.Object3D, b: THREE.Bone, x: number, y: number, rot: number) => {
  const w = mesh.scale.x > 0 ? 1 : -1, a = -mesh.rotation.z, vx = w * x * P - mesh.position.x, vy = y * P - mesh.position.y;
  b.position.x = w * (vx * cos(a) - vy * sin(a)); b.position.y = vx * sin(a) + vy * cos(a); b.rotation.z = w * a + rot;
};

let seq = 0;
/** 모든 졸개가 함께 쓰는 몸의 상태: 돌아서기 · 걸음 · 겨누기 · 놀람 · 반동 · 비틀거림 · 붙잡힘 */
class Body {
  t = (seq++ * 1.7) % 9;
  /** 걸음의 자리(바퀴)와 걷는 정도 */
  ph = 0; walk = 0;
  /** 겨눈 정도(0~1)와 총의 각도 (몸 기준. 0 = 앞, 위가 +) */
  aim = 0; ang: number; ready = 0;
  /** 알아챈 순간(1 → 0) · 붙잡힌 정도 · 쏜 뒤 흐른 시간 */
  jolt = 0; grab = 0; shot = 9;
  readonly rec = new Spring(0, 520, 26); readonly hit = new Spring(0, 240, 15);
  private c = 1; private last = 0; private was = false; private hold = 0;
  constructor(private stride: number, private low: number, private mid: number, private kick = 1) { this.ang = low; }
  step(f: CharFrame, dt: number, mesh: THREE.Object3D) {
    this.t += dt;
    this.c += clamp(f.face - this.c, -dt * 20, dt * 20); mesh.scale.x = abs(this.c) < 0.25 ? 0.25 * f.face : step(this.c, 4);
    this.walk = damp(this.walk, clamp(abs(f.vx) / 14, 0, 1), 16, dt); this.ph += (f.vx * f.face * dt) / this.stride;
    this.jolt = max(0, this.jolt - dt / 0.35); if (f.alert > 0 && !this.was) this.jolt = 1; this.was = f.alert > 0;
    this.ready = damp(this.ready, f.alert > 0 ? 1 : 0, 9, dt); this.grab = damp(this.grab, f.grab ? 1 : 0, 26, dt);
    if (f.aim !== null) { const a = f.face > 0 ? -f.aim : f.aim - PI; this.last = Math.atan2(sin(a), cos(a)); }
    this.shot += dt; if (f.fired) { this.shot = 0; this.hold = 0.3; this.rec.kick(150 * this.kick); }
    this.hold = max(0, this.hold - dt); this.aim = clamp(this.aim + (f.aim !== null || this.hold > 0 ? dt / 0.09 : -dt / 0.22), 0, 1);
    this.ang = lerp(lerp(this.low, this.mid, this.ready), this.last, smooth(this.aim));
    if (f.hurt) this.hit.kick(130); this.rec.step(0, dt); this.hit.step(0, dt);
  }
}
/** 쓰러질 때: 돌아서던 중이었어도 한쪽을 또렷이 보게 하고, 그 쪽(1 · −1)을 돌려준다 */
const faceOf = (mesh: THREE.Object3D) => { const w = mesh.scale.x > 0 ? 1 : -1; mesh.scale.x = w; return w; };
/** 발자리: 디딘 발은 뒤로 밀리고, 뜬 발은 앞으로 넘어온다 */
const foot = (ph: number, i: number, amp: number, lift: number): [number, number] => { const a = (ph + i * 0.5) * TAU; return [cos(a) * amp, max(0, -sin(a)) * lift]; };

/** 납작한 상자: 앞뒤 순서만 남기고 두께를 눌러, 그림자가 발밑에 붙고 겹쳐 선 둘의 조각이 섞이지 않게 한다 */
const FLAT = 0.35;
class Paper extends Kit {
  override joint(name: string, parent: string | null, x: number, y: number, z = 0) { return super.joint(name, parent, x, y, z * FLAT); }
  override pix(rows: Rows, ax: number, ay: number, o: PixOpt = {}) { return super.pix(rows, ax, ay, { ...o, d: (o.d ?? 3) * FLAT, z: (o.z ?? 0) * FLAT }); }
}
/** 뒤쪽 팔다리도 바닥 면에 묻히지 않게 몸 전체를 앞으로 당겨 둔다 */
const FRONT = 12 * FLAT * P;
/** 겹쳐 선 졸개끼리 앞뒤를 가르는 깊이 (카메라 깊이 단위. 7500 ≈ 16px. 자리 · 그림자는 그대로다) */
const LAYER = 7500;
const cache = new Map<string, RigTemplate>();
function rig(kind: string, hue: string, build: (k: Kit) => void): { r: RigInstance; b: Bones; mat: ActorMaterial; root: THREE.Group } {
  let t = cache.get(kind); if (!t) { const k = new Paper(); build(k); t = k.rig(); cache.set(kind, t); }
  const mat = actorMaterial(hue), r = instantiate(t, mat), root = new THREE.Group(); root.add(r.mesh);
  r.mesh.position.z = FRONT; mat.polygonOffset = true; mat.polygonOffsetUnits = -LAYER * (seq % 4);
  return { r, b: r.bone, mat, root };
}
/** 총을 어깨점 (0, py) 에서 각도 a 로 d 만큼 떨어진 곳에 놓는다 */
const hold = (g: THREE.Bone, py: number, a: number, d: number, tilt = 0): [number, number] => {
  const x = cos(a) * d, y = py + sin(a) * d; set(g, x, y); g.rotation.z = a + tilt; return [x, y];
};
/** 총구. 조준선 · 화염은 원근이 있는 재질이라, 사람 평면(z = 0)에 둬야 그림의 총구와 겹친다 */
const tip = (g: THREE.Bone, x: number, y: number, out: THREE.Vector3) => { worldOf(g, x * P, y * P, 0, out).z = 1; return out; };
/** 총 기준의 한 점 (손이 쥐는 자리) */
const grip = (gx: number, gy: number, a: number, x: number, y: number): [number, number] => [gx + cos(a) * x - sin(a) * y, gy + sin(a) * x + cos(a) * y];

// ============================================================ 버그
// 두 발로 선 딱정벌레. 등은 반들거리는 붉은 돔, 놀라거나 겨누면 날개딱지가 벌어진다. 키 37점, 총 높이 26점.
const BUG_PAL = {
  1: '#ffe0e4', 2: '#ff8093', 3: '#f0486a', 4: '#bd2a57', 5: '#7f1a48', 6: '#451034',
  7: '#ffbf96', 8: '#d07d74', 9: '#a13a63', 0: '#5c1d47', e: '#ffd9c7', f: '#e08aa0',
};
const BUG_WING = [
  '......33334..',
  '....33333334.',
  '...3322333344',
  '..33211233334',
  '..32112333334',
  '.332123333344',
  '.332233355534',
  '.333333555534',
  '4333333555534',
  '4333333355344',
  '4335533333344',
  '4355553333345',
  '.355553333445',
  '.44553333445.',
  '..443333445..',
  '...4444455...',
];
const BUG_BODY = [
  '....5558....',
  '...55587778.',
  '..5555877777',
  '..5555877777',
  '.55555888888',
  '.55555877777',
  '.55555877777',
  '.55555888888',
  '.55555877777',
  '.55555877777',
  '.55555888888',
  '.5555587777.',
  '..55558777..',
  '..5555888...',
  '...555588...',
  '....5555....',
];
const BUG_HEAD = [
  '....9999....',
  '..99999999..',
  '.9922999999.',
  '.9229999999.',
  '999999999990',
  '999999999990',
  '099999999900',
  '.0999999990.',
  '..000990000.',
  '...00..880..',
  '........88..',
];
const EYE_N = ['.www.', 'wwwww', 'wwwkk', 'wwwkk', '.www.'], EYE_F = ['.ww.', 'wwww', 'wwkk', 'wwkk', '.ww.'];
const EYE_NW = ['.wwww.', 'wwwwww', 'wwwkkw', 'wwwkkw', 'wwwwww', '.wwww.'], EYE_FW = ['.www.', 'wwwww', 'wwkkw', 'wwkkw', 'wwwww', '.www.'];
const LID_N = ['005...', '00005.', '.00000'], LID_F = ['.500', '0000', '000.'];
const BUG_GUN = ['.lllllllll', 'mDDDDDDDDm', 'dDDDDDD...', '.DD.D.....', '.DD.......', '.dD.......'];

function buildBug(k: Kit) {
  const px = (rows: Rows, ax: number, ay: number, o: PixOpt = {}) => k.pix(rows, ax, ay, { d: 3, pal: BUG_PAL, rough: 0.4, ...o });
  const dark = { ...BUG_PAL, 9: '#6f2450', 0: '#451638' };
  const leg = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 'hip', x, 0, z); px(['99.', '990', '990', '900', '.00'], 1.5, 0.5, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -4.5, 0); px(['99', '99', '90', '90', '90'], 1, 0.5, { pal }); k.joint(`${n}3`, `${n}2`, 0, -4.5, 0);
    px(['.99.', '9990', '0000'], 1.5, 1, { pal });
  };
  const arm = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 'body', x, 11, z); px(['99', '99', '90', '90', '00'], 1, 0.5, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -4.5, 0); px(['99', '99', '90', '90', '99', '90'], 1, 0.5, { pal });
  };
  k.joint('hip', null, 0, 10); leg('lb', -3, -7, dark);
  k.joint('body', 'hip', 0, 0);
  k.joint('fly', 'body', -3, 13, -8);
  px(['eee....', 'eeeee..', 'effeee.', '.effeee', '..effee', '...effe', '....eff', '.....ee'].map(s => [...s].reverse().join('')), 6, 1, { rough: 0.9, d: 2 });
  k.joint('wf', 'body', 1, 14, -4); px(BUG_WING, 11, 1, { pal: { ...BUG_PAL, 1: '#ff8093', 2: '#f0486a', 3: '#bd2a57', 4: '#8f2050', 5: '#5a1440' } });
  arm('ab', 4, -5, dark); k.joint('cb', 'body', 4, 7, -5); px(['99....', '.999..', '...99.', '...9.9'], 0.5, 1, { pal: dark });
  k.on('body'); px(BUG_BODY, 5, 15, { d: 4 });
  k.joint('wn', 'body', 0, 14, 4); px(BUG_WING, 11, 1);
  k.joint('head', 'body', 1, 12, 6); px(BUG_HEAD, 5, 10, { d: 4, round: 0.45, rough: 0.6 });
  k.joint('ef', 'head', 6, 5, 3).pix(EYE_F, 2, 2.5, { d: 2, round: 0, glow: { w: 0.5 } });
  k.joint('en', 'head', 1, 5, 3).pix(EYE_N, 2.5, 2.5, { d: 2, round: 0, glow: { w: 0.5 } });
  k.joint('efw', 'head', 6, 5, 4).pix(EYE_FW, 2.5, 3, { d: 2, round: 0, glow: { w: 0.4 } });
  k.joint('enw', 'head', 1, 5, 4).pix(EYE_NW, 3, 3, { d: 2, round: 0, glow: { w: 0.4 } });
  k.joint('lf', 'head', 6, 8, 6); px(LID_F, 2, 1, { d: 2 }); k.joint('ln', 'head', 1, 8, 6); px(LID_N, 3, 1, { d: 2 });
  for (const [n, x, z, pal] of [['tb', 5, -2, dark], ['tf', 1, 1, BUG_PAL]] as const) {
    k.joint(`${n}1`, 'head', x, 9, z); px(['9', '9', '9', '9', '9'], 0.5, 4.5, { pal, d: 2 }); k.joint(`${n}2`, `${n}1`, 0, 4, 0);
    px(['33', '33', '9.', '9.', '9.'], 0.5, 4.5, { pal, d: 2 });
  }
  leg('lf_', 2, 6, BUG_PAL);
  k.joint('cf', 'body', 3, 6, 8); px(['99....', '.990..', '..990.', '...999', '...9.9'], 0.5, 1);
  k.joint('gun', null, 9, 26, 9).pix(BUG_GUN, 2, 1, { d: 2, rough: 0.5, metal: 0.2, round: 0.3 });
  arm('af', 3, 10, BUG_PAL);
}

function makeBug(): CharModel {
  const { r, b, mat, root } = rig('bug', '#ff5d7d', buildBug), s = new Body(17, -1.05, -0.5), G26 = 26;
  let wing = 0;
  const wings = (w: number, buzz: number) => { b.wn.rotation.z = -w * 0.62; b.wf.rotation.z = -w * 1.15; show(b.fly, w > 0.25); b.fly.rotation.z = 0.5 - w * 0.5 + buzz * 0.22; };
  const limbs = (hx: number, hy: number, bx: number, by: number, a: number, d: number, tilt: number) => {
    const [gx, gy] = hold(b.gun, G26, a, d, tilt), [ax, ay] = grip(gx, gy, a + tilt, 0, -2), [cx, cy] = grip(gx, gy, a + tilt, 1, -3);
    reach(b, 'af', ax - (hx + bx + 3), ay - (hy + by + 11), 4.5, 5, -1); reach(b, 'ab', cx - (hx + bx + 4), cy - (hy + by + 11), 4.5, 5, -1);
  };
  return {
    root, mat,
    update(f, dt) {
      s.step(f, dt, r.mesh); r.mesh.position.set(0, 0, FRONT); r.mesh.rotation.z = 0;
      const t = s.t, g = s.grab, j = s.jolt, hop = bump(1 - j) * (j > 0 ? 3 : 0), run = s.walk, breathe = sin(t * 3.1);
      const sway = sin(s.ph * TAU * 2), hit = clamp(s.hit.x, -2, 7), aimed = smooth(s.aim);
      const hx = -hit * 0.5 - g * 2, hy = 10 + (run > 0.3 ? round(abs(sway) * 1.2) : 0) - (j > 0.8 ? 2 : 0) + hop + g * 3;
      put(b.hip, hx, hy); const bx = -aimed - hit * 0.4 - s.rec.x * 0.25 + run, by = breathe > 0.2 ? 0 : -0.6; put(b.body, bx, by);
      wing = damp(wing, max(aimed * 0.75, j > 0 ? 1 : 0, g, clamp(hit / 4, 0, 1), s.shot < 0.12 ? 1 : 0) + (run > 0.3 ? 0.12 * abs(sway) : 0), 20, dt);
      wings(wing, sin(t * 90));
      // 머리: 놀라면 번쩍 들고, 겨누면 눈을 부라린다
      put(b.head, 1 + (j > 0.2 ? 0 : run) - hit * 0.3 + g * jit(floor(t * 20)), 12 + (breathe > 0.55 ? 0.6 : 0) + (j > 0.1 ? 1 : 0));
      const wide = j > 0.05 || g > 0.4 || s.hit.x > 1.2, blink = !wide && t % 3.7 < 0.11, angry = s.aim > 0.5 && !wide;
      show(b.en, !wide && !blink); show(b.ef, !wide && !blink); show(b.enw, wide); show(b.efw, wide); show(b.ln, angry || blink); show(b.lf, angry || blink);
      const ln = blink ? 6 : 8; b.ln.position.y = ln * P; b.lf.position.y = ln * P;
      // 더듬이: 겨누는 동안 바르르 떤다 (14번/초)
      const q = aimed * (s.shot > 0.15 ? 1 : 0), tr = sin(t * TAU * 14) * 0.2 * q, idle = sin(t * 2.2) * 0.1, flop = run * sway * 0.16 + hit * 0.09 + s.rec.x * 0.05;
      b.tf1.rotation.z = 0.5 + idle + tr + flop - j * 0.35; b.tf2.rotation.z = 0.35 + idle - tr * 2 + flop * 1.6 - j * 0.5 + q * 0.3;
      b.tb1.rotation.z = -0.42 + idle - tr + flop - j * -0.3; b.tb2.rotation.z = -0.3 + idle + tr * 2 + flop * 1.6 + j * 0.45 - q * 0.3;
      // 가운데 다리 둘은 허공을 긁는다
      const cl = t * (g > 0.3 || j > 0 ? 34 : run > 0.3 ? 20 : aimed > 0.5 ? 16 : 5); b.cf.rotation.z = sin(cl) * 0.4 - 0.1; b.cb.rotation.z = sin(cl + 2) * 0.4 + 0.15;
      for (const [i, n, x, z] of [[0, 'lf_', 2, 2.5], [1, 'lb', -3, -2.5]] as const) {
        const [fx, fy] = foot(s.ph, i, 3.4, 3), kick = g * sin(t * 40 + i * 2) * 3;
        legTo(b, n, lerp(z, fx, run) + kick - x * 0.2 - hx, lerp(0, fy, run) + 2 - round(hy) + g * 2, 4.5, 4.5, fy * 0.16 * run + g * 0.5);
      }
      limbs(round(hx), round(hy), round(bx), round(by), s.ang + g * sin(t * 30) * 0.6 + hit * 0.12, 9.5 - s.rec.x * 0.9 - (1 - aimed) * 2.5, s.rec.x * 0.06);
      mat.u.uGlow.value = 1 + aimed * 0.25;
    },
    muzzle(out) { return tip(b.gun, 8, 0, out); },
    // 뒤집혀 등딱지 위에서 흔들리며 다리를 버둥거린다
    die(k, dir, dt) {
      s.t += dt; const e = smooth(k / 0.24), w = max(0, 1 - max(0, k - 0.2) * 1.5), rock = sin(k * 26) * 0.14 * w * e, t = s.t, back = faceOf(r.mesh);
      r.mesh.rotation.z = back * (e * PI * 0.5 + rock); r.mesh.position.set((dir * e * 7 + back * e * 12) * P, (e * 14 + abs(rock) * 14 + bump(k / 0.24) * 5) * P, FRONT);
      wings(e * 0.35, 0); mat.u.uGlow.value = max(0, 1 - k * 4); show(b.en, false); show(b.ef, false); show(b.enw, true); show(b.efw, true); show(b.ln, false);
      show(b.lf, false);
      (['lf_', 'lb'] as const).forEach((n, i) => { const a = sin(t * 34 + i * 2.4) * w; legTo(b, n, 5 + a * 2.5, -3 + a * 3.5 + i * 2, 4.5, 4.5, 0.7 + a * 0.6); });
      (['cf', 'cb'] as const).forEach((n, i) => { b[n].rotation.z = sin(t * 38 + i * 2) * 0.8 * w; });
      (['af', 'ab'] as const).forEach((n, i) => { reach(b, n, 6 + sin(t * 30 + i * 3) * 3 * w, 3 + cos(t * 33 + i) * 3 * w, 4.5, 5, -1); });
      b.tf1.rotation.z = 0.7 + rock * 2; b.tb1.rotation.z = -0.2 + rock * 2; const u = clamp(k / 0.36, 0, 1);
      pin(r.mesh, b.gun, 11 + u * 9 + dir * back * u * 4, 26 + bump(u) * 9 - u * 24, u * TAU * 1.5);
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

// ============================================================ NullPointerException
// 가운데가 뚫린 유령. 머리는 빗금 그은 0, 가슴의 구멍으로 뒤가 보인다. 몸이 가로 띠로 나뉘어 있어 글리치처럼 어긋난다.
// 자세는 12장/초로 끊긴다 (자리와 조준만 부드럽다). 키 34점, 총 높이 24점.
const NPE_PAL = { 1: '#f6ebff', 2: '#dcc2ff', 3: '#b98cf5', 4: '#8a5fd6', 5: '#5d3da6', 6: '#38246e', 7: '#1a1038', 8: '#ff9fe0', 9: '#f5c2e7' };
const NPE_HEAD = [
  '...........8.',
  '...22333348..',
  '.22233333844.',
  '.22377777844.',
  '2237777787744',
  '2277777877744',
  '2277778777744',
  '3377778777745',
  '3377787777745',
  '3377877777745',
  '.34877777445.',
  '.4844444555..',
  '.8..55555....',
  '8............',
];
const NPE_TORSO = [
  '...2233344...',
  '.22233333444.',
  '2223.....3445',
  '223.......445',
  '23.........45',
  '23.........45',
  '23.........45',
  '33.........45',
  '334.......455',
  '.3344...4455.',
  '..334444455..',
  '....34455....',
];
/** 구멍 둘레를 도는 끊어진 고리 */
const NPE_RING = [
  '....888....',
  '..8.....8..',
  '.8.......8.',
  '...........',
  '8.........8',
  '8.........8',
  '8..........',
  '...........',
  '.8.......8.',
  '..8........',
  '....888....',
];
const NPE_GUN = ['...n......l..', 'lllllllllll..', 'mDDDDDDDDDnnn', 'dDDdDDdDD....', '.DD.dDD......', '.DD..DD......', '......DD.....'];

function buildNpe(k: Kit) {
  const px = (rows: Rows, ax: number, ay: number, o: PixOpt = {}) => k.pix(rows, ax, ay, { d: 3, pal: NPE_PAL, rough: 0.75, round: 0.6, ...o });
  const far = { ...NPE_PAL, 2: '#8a5fd6', 3: '#6d49b8', 4: '#5d3da6', 5: '#38246e' };
  const leg = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 'hip', x, 0, z); px(['33.', '334', '334', '34.', '34.', '34.'], 1, 0.5, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -5, 0); px(['34', '34', '34', '45', '45', '45'], 1, 0.5, { pal }); k.joint(`${n}3`, `${n}2`, 0, -5, 0);
    px(['34.', '445', '555'], 1, 1, { pal });
  };
  const arm = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 't0', x, -1, z); px(['33', '34', '34', '34', '45', '45'], 1, 0.5, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -5, 0); px(['34', '34', '34', '45', '45', '22', '23'], 1, 0.5, { pal });
  };
  /** 그림을 가로 띠로 잘라 뼈마다 나눠 붙인다 */
  const bands = (rows: Rows, name: string, cuts: number[], x: number, z: number, o: PixOpt = {}) => cuts.forEach((c, i) => {
    const end = cuts[i + 1] ?? rows.length; k.joint(`${name}${i}`, null, 0, 0, z); px(rows.slice(c, end), x, 0, o);
  });
  k.joint('hip', null, 0, 11); leg('lb', -1.5, -6, far); leg('lf', 1.5, 3, NPE_PAL);
  bands(NPE_TORSO, 't', [0, 4, 8], 6.5, 0);
  bands(NPE_HEAD, 'h', [0, 5, 9], 6.5, 3, { round: 0.4 });
  k.joint('eyes', 'h1', 0, 0, 3).pix(['ww.....', 'ww...ww', 'ww...ww', '.....ww'], 3.5, 0, { d: 2, round: 0, glow: { w: 0.55 } });
  k.joint('eyew', 'h1', 0, 0, 3).pix(['www......', 'www...www', 'www...www', 'www...www', '......www'], 4.5, 1, { d: 2, round: 0, glow: { w: 0.55 } });
  // 구멍 둘레를 도는 끊어진 고리
  k.joint('ring', null, 0, 18, 2).pix(NPE_RING, 5.5, 5.5, { d: 2, round: 0, pal: NPE_PAL, glow: { 8: 0.6 } });
  arm('ab', 1, -7, far);
  k.joint('gun', null, 9, 24, 8).pix(NPE_GUN, 2, 2.5, { d: 2, rough: 0.5, metal: 0.2, round: 0.3 });
  arm('af', -1, 11, NPE_PAL);
  for (let i = 0; i < 5; i++) k.joint(`s${i}`, null, 0, 0, -9).pix(i % 2 ? ['34', '45'] : ['334', '445'], 1, 1, { d: 2, pal: NPE_PAL, round: 0 });
}

function makeNpe(): CharModel {
  const { r, b, mat, root } = rig('npe', '#b98cff', buildNpe), s = new Body(30, -0.95, -0.4, 0.5);
  let acc = 1, spin = 0, spd = 0, lean = 0, frame = 0, from: [THREE.Bone, number, number][] | null = null;
  /** 한 장의 그림: 띠마다의 어긋남까지 정해 두고, 다음 장까지 그대로 둔다 */
  const pose = (lx: number, hy: number, slip: (i: number) => number) => {
    const at = (y: number) => lx * y / 24; put(b.hip, at(0), hy);
    const ty = hy + 12; ([0, 4, 8] as const).forEach((c, i) => put(b[`t${i}`], at(ty - hy - c) + slip(i), ty - c));
    const hh = hy + 24, hx = round(at(19)) + 1; ([0, 5, 9] as const).forEach((c, i) => put(b[`h${i}`], hx + slip(i + 3), hh - c)); // 머리는 한 덩이로 기운다
    put(b.ring, at(6), hy + 6);
  };
  return {
    root, mat,
    update(f, dt) {
      s.step(f, dt, r.mesh); r.mesh.position.set(0, 0, FRONT); r.mesh.rotation.z = 0; r.mesh.scale.y = 1;
      const aimed = smooth(s.aim), j = s.jolt, g = s.grab; acc += dt * 12;
      spd = damp(spd, 1.2 + aimed * 26 + g * 20, 4, dt); spin += spd * dt; b.ring.rotation.z = step(spin / TAU, 24) * TAU;
      lean = damp(lean, s.walk * 10 + aimed * 3 + 2 - (j > 0 ? 8 : 0) - g * 7 - s.hit.x * 1.4, 18, dt);
      if (acc >= 1 || f.fired || f.hurt || (j > 0.95)) {
        acc = acc >= 2 ? 0 : acc % 1; frame++; const t = s.t, run = s.walk, fl = jit(frame);
        // 이따금, 그리고 맞거나 놀라면 띠가 어긋난다
        const heavy = j > 0.3 || g > 0.3 || abs(s.hit.x) > 1.2, glitch = heavy || fl > 0.72 || (aimed > 0.5 && fl > 0.2);
        const float = round(sin(t * 2.4) * 0.8), bob = run > 0.3 ? round(abs(sin(s.ph * TAU)) * 1.6) : float;
        pose(lean, 11 + bob + (j > 0.4 ? 2 : 0) + g * 2, i => (glitch ? round(jit(frame * 7 + i) * (heavy ? 2.4 : 1.2)) : 0));
        ([['lf', 0, 1.5, 3.5], ['lb', 1, -1.5, -3]] as const).forEach(([n, i, x, z]) => {
          const [fx, fy] = foot(s.ph, i, 6.5, 5); legTo(b, n, lerp(z, fx, run) + g * jit(frame + i) * 4 - x, lerp(0, fy, run) + 2 - (11 + bob), 5, 5, fy * 0.14 * run);
        });
        const wide = heavy, blink = !wide && frame % 41 < 2; show(b.eyes, !wide && !blink); show(b.eyew, wide);
        const dx = blink ? 0 : aimed > 0.5 ? 1 : 0; b.eyes.position.x = dx * P;
        // 몸에서 떨어져 나온 조각들이 뒤에 남는다
        for (let i = 0; i < 5; i++) {
          const q = b[`s${i}`]; show(q, jit(frame * 3 + i * 11) > (run > 0.3 || heavy ? -0.5 : 0.35));
          put(q, -8 - run * 4 - abs(jit(frame + i * 5)) * 5 + lean * 0.3, 4 + i * 6 + jit(frame * 2 + i) * 2);
        }
      }
      const [gx, gy] = hold(b.gun, lerp(18, 24, aimed), s.ang + g * sin(s.t * 28) * 0.7, 8.5 - s.rec.x * 0.5, s.rec.x * 0.03);
      const a = b.gun.rotation.z, sx = b.t0.position.x / P, sy = b.t0.position.y / P - 1;
      const [ax, ay] = grip(gx, gy, a, 0, -3), [cx, cy] = grip(gx, gy, a, 5, -4);
      // 철사 같은 팔은 닿지 않으면 늘어난다
      for (const [n, x, y] of [['af', ax - sx + 1, ay - sy], ['ab', cx - sx - 1, cy - sy]] as const) {
        const q = max(1, Math.hypot(x, y) / 10.6); reach(b, n, x / q, y / q, 5, 6, -1); b[`${n}1`].scale.setScalar(q);
      }
      mat.u.uGlow.value = 1 + aimed * 0.6 + (s.shot < 0.08 ? 1 : 0);
    },
    muzzle(out) { return tip(b.gun, 11, 0, out); },
    // 제 가슴의 구멍 속으로 접혀 들어간다
    die(k, dir) {
      from ??= ['h0', 'h1', 'h2', 't0', 't1', 't2', 'hip', 'gun', 's0', 's1', 's2', 's3', 's4'].map(n => [b[n], b[n].position.x, b[n].position.y]);
      const e = smooth(k / 0.3), q = e * e, cx = b.ring.position.x, cy = b.ring.position.y;
      faceOf(r.mesh); r.mesh.position.x = dir * e * 5 * P; show(b.eyes, false); show(b.eyew, k < 0.2); mat.u.uGlow.value = 1.6 + e * 2;
      b.ring.rotation.z = step(k * 5, 24) * TAU; b.ring.scale.setScalar(max(1e-4, k < 0.3 ? 1 + e * 0.5 : 1.5 * (1 - smooth((k - 0.3) / 0.25))));
      const near = smooth(e * 1.25); from.forEach(([o, x, y], i) => {
        set(o, lerp(x, cx, near) / P, lerp(y, cy, near) / P); o.scale.setScalar(max(1e-4, 1 - q)); o.rotation.z += (i % 2 ? 1 : -1) * q * 0.2;
      });
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

// ============================================================ Merge Conflict
// 두 사람이 톱니 이음새로 붙은 몸. 앞쪽 반은 주황(HEAD), 뒤쪽 반은 탁한 초록(theirs). 코가 서로 반대쪽을 보는 두 머리가 다툰다.
// 한 방 맞으면 이음새가 벌어지고, 죽으면 둘로 갈라져 쓰러진다. 키 40점, 총 높이 28점.
const MINE = { 1: '#ffd0a0', 2: '#ff9d52', 3: '#df6b2c', 4: '#a8442a', 5: '#6b2a2c', 6: '#fff0d0', 7: '#6e1f22' };
const THEIRS = { 1: '#b9d9a8', 2: '#76b57c', 3: '#4b8f68', 4: '#30675c', 5: '#234a52', 6: '#eaf7d8', 7: '#1d4540' };
/** 몸 전체(18 × 17)를 한 번에 그리고, 톱니 선에서 둘로 가른다 */
const CON_BODY = [
  '....1222.12222....',
  '..12222222222223..',
  '.1222222222222233.',
  '122222222222222334',
  '122222222222222334',
  '122262222222622334',
  '122622222222262334',
  '226222222222226334',
  '222622222222262334',
  '.22262222222622344',
  '.2222222222222334.',
  '.2222222222222334.',
  '..32222222222334..',
  '..55555555555555..',
  '..33333333333344..',
  '..33333333333344..',
  '...333333333344...',
];
const TEETH = [-1, 0, 1, 2, 1, 0];
const HEAD_MINE = [
  '..........66',
  '.........61.',
  '...1222.331.',
  '..122222233.',
  '.1222222222.',
  '.12222222222',
  '.25522222552',
  '.22552225522',
  '.222222222222',
  '.222222222222',
  '.3277777777.',
  '.326767676..',
  '..377777773.',
  '..433333334.',
];
const HEAD_THEIRS = [
  '66..........',
  '.16.........',
  '.133.2221...',
  '.332222221..',
  '.2222222221.',
  '222222222221',
  '222222222222',
  '222222222222',
  '222222222222',
  '122222222222',
  '.2222222223.',
  '.3277777733.',
  '..322223333.',
  '...4333344..',
];
const SHOTGUN = ['.....lllllllllll', 'ooo.nnnnnnnnnnnn', 'OOOODDDDDmmmmmm.', 'uOOODDDDuOOOOOu.', 'uu..dD..uuuuuu..', '....DD..........'];

function buildConflict(k: Kit) {
  const half = (mine: boolean) => CON_BODY.map((s, y) => { const c = 9 + TEETH[y % 6]; return mine ? '.'.repeat(c) + 'w' + s.slice(c + 1) : s.slice(0, c - 1) + 'w'; });
  for (const [h, pal, z, sx] of [['b', THEIRS, -4, -1], ['a', MINE, 0, 1]] as const) {
    const px = (rows: Rows, ax: number, ay: number, o: PixOpt = {}) => k.pix(rows, ax, ay, { d: 3, pal: { ...pal, w: '#fff3c4' }, rough: 0.8, round: 0.6, ...o });
    k.joint(h, null, 0, 10, z);
    k.joint(`${h}l1`, h, sx * 4.5, 1, -2); px(['.333.', '33334', '33334', '33344', '.334.', '.344.'], 2.5, 0.5);
    k.joint(`${h}l2`, `${h}l1`, 0, -5, 0); px(['.334.', '.334.', '.344.', '.344.', '.555.'], 2.5, 0.5); k.joint(`${h}l3`, `${h}l2`, 0, -5, 0);
    px(['5554..', '555554', '444444'], 2.5, 1);
    k.joint(`${h}t`, h, 0, 0, 0); px(half(h === 'a'), 9, 17, { glow: { w: 0.6 }, d: 4 });
    k.joint(`${h}h`, h, sx * 4.5, 15.5, 2);
    if (h === 'a') px(HEAD_MINE, 5.5, 12.5); else px(HEAD_THEIRS, 6.5, 12.5);
    // 눈은 고개를 돌려도 보이게 앞뒤로 두껍게
    const look = { d: 5, round: 0, pal: { k: '#1a0f1c', ...pal }, glow: { w: 0.45 } };
    const eye = (n: string, rows: Rows, x: number, y: number) => k.joint(n, `${h}h`, x, y, 0).pix(rows, 0, 0, look);
    if (h === 'a') { eye('ae', ['www.www', 'wwk.wwk'], -2.5, 5.5); eye('aew', ['www.www', 'www.www', 'wwk.wwk', 'www.www'], -2.5, 7); }
    else { eye('be', ['444.444', 'kww.kww', 'kww.kww'], -4.5, 6.5); eye('bew', ['www.www', 'www.www', 'kww.kww', 'www.www'], -4.5, 7.5); }
  }
  // 이음새에서 튀는 번개 (벌어졌을 때만)
  const spark = [['ww...', '.www.', '...ww'], ['...ww', '.www.', 'ww...'], ['.w...', '.www.', '..www']];
  spark.forEach((rows, i) => k.joint(`z${i}`, null, 0, 12 + i * 5, -2).pix(rows, 2.5, 1.5, { d: 2, round: 0, pal: { w: '#fff3c4' }, glow: { w: 2 } }));
  const arm = (n: string, par: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, par, x, 13, z).pix(['.33.', '3333', '3334', '3344', '.34.', '.44.'], 2, 1, { d: 3, pal, round: 0.6 });
    k.joint(`${n}2`, `${n}1`, 0, -5, 0).pix(['.33.', '3334', '3344', '5555', '.12.', '1222', '.22.'], 2, 0.5, { d: 3, pal, round: 0.6 });
  };
  k.joint('gun', null, 6, 28, 7).pix(SHOTGUN, 5, 1, { d: 2, rough: 0.5, metal: 0.2, round: 0.3 });
  arm('ba', 'b', -6, 14, THEIRS); arm('aa', 'a', 7, 11, MINE);
}

function makeConflict(): CharModel {
  const { r, b, mat, root } = rig('conflict', '#ff9a4d', buildConflict), s = new Body(25, -0.95, -0.4, 1.7);
  let gap = 0, torn = false; const tear = new Spring(0, 160, 9);
  const eyes = (wide: boolean, shut: boolean) => { show(b.ae, !wide && !shut); show(b.aew, wide); show(b.be, !wide); show(b.bew, wide); };
  return {
    root, mat,
    update(f, dt) {
      s.step(f, dt, r.mesh); r.mesh.position.set(0, 0, FRONT); r.mesh.rotation.z = 0;
      const t = s.t, g = s.grab, j = s.jolt, run = s.walk, aimed = smooth(s.aim), hit = s.hit.x, hop = bump(1 - j) * (j > 0 ? 2.4 : 0);
      if (f.hp <= 0.5 && !torn) { torn = true; tear.kick(70); }
      gap = tear.step(torn ? 3.4 : 0, dt) + g * 1.2 + abs(jit(floor(t * 24))) * (torn ? 0.5 : 0) + (torn ? 0 : max(0, hit) * 0.2);
      // 두 반쪽은 서로 어긋나게 숨 쉬고 걷는다
      const bob = [0, 1].map(i => run > 0.3 ? abs(sin(s.ph * TAU + i * 1.3)) * 1.6 : sin(t * 2.3 + i * 2.6) * 0.7), sh = torn ? 1.5 : 0;
      const mid = round(-hit * 0.55 - s.rec.x * 0.18 + aimed * 0.6 - g * 2), G = round(gap), A = mid + Math.ceil(G / 2), B = mid - floor(G / 2);
      const AY = round(10 + bob[0] + hop), BY = round(10 + bob[1] + hop - sh); put(b.a, A, AY); put(b.b, B, BY);
      b.a.rotation.z = -clamp(gap - 1, 0, 3) * 0.025; b.b.rotation.z = clamp(gap - 1, 0, 3) * 0.035;
      ([['a', 0, 4.5, A, AY, 5], ['b', 1, -4.5, B, BY, -5]] as const).forEach(([h, i, x, X, Y, rest]) => {
        const [fx, fy] = foot(s.ph, i, 4.6, 3.6);
        legTo(b, `${h}l`, lerp(rest - x, fx - x * 0.6, run) - X * 0.5, lerp(0, fy, run) + g * abs(sin(t * 22 + i)) * 3 + 2 - (Y + 1), 5, 5, fy * 0.13 * run, b[h].rotation.z);
      });
      // 다툼: 번갈아 상대를 돌아보며 윽박지른다. 겨눌 때만 한마음이다
      const beat = t % 4.4, talk = run < 0.3 && aimed < 0.1 && j <= 0 && g < 0.2;
      const aTurn = talk && beat > 0.5 && beat < 1.9, bTurn = talk && beat > 2.4 && beat < 3.8, yap = floor(t * 9) % 2;
      const both = aimed > 0.3 || j > 0;
      b.ah.rotation.y = aTurn ? PI : 0; b.bh.rotation.y = bTurn || both ? PI : 0;
      put(b.ah, 4.5 + (aTurn ? -1 : 0) - hit * 0.3 + s.rec.x * 0.1, 15.5 + (aTurn ? yap : 0) - (bTurn ? 1 : 0) + (j > 0.1 ? 1 : 0) + jit(floor(t * 22)) * g * 1.4);
      put(b.bh, -4.5 + (bTurn ? 1 : 0) - hit * 0.4, 15.5 + (bTurn ? yap : 0) - (aTurn ? 1 : 0) + (j > 0.1 ? 1 : 0) - sh * 0.4 + jit(floor(t * 22) + 5) * g * 1.4);
      eyes(j > 0.05 || g > 0.4 || hit > 1.2, t % 3.1 < 0.1);
      const zap = floor(t * 16); for (let i = 0; i < 3; i++) {
        const q = b[`z${i}`]; show(q, gap > 1.6 && jit(zap * 3 + i) > (torn ? -0.1 : 0.6)); put(q, (A + B) / 2, 13 + i * 5 + jit(zap + i) * 2);
      }
      // 산탄총은 HEAD 가 들고, theirs 는 겨눌 때만 거든다 (평소에는 손가락질)
      const a = s.ang + g * sin(t * 26) * 0.5, [gx, gy] = hold(b.gun, lerp(23, 28, aimed), a, 7 - s.rec.x * 0.95 - (1 - aimed) * 1.5, s.rec.x * 0.05), tt = b.gun.rotation.z;
      const [hx, hy] = grip(gx, gy, tt, 0, -2), [px, py] = grip(gx, gy, tt, 6, -1.5), poke = bTurn ? 5 + yap * 2 : 0;
      reach(b, 'aa', hx - (A + 7), hy - (AY + 13), 5, 6, -1, b.a.rotation.z);
      const mix = max(aimed, s.ready * 0.7, g);
      reach(b, 'ba', lerp(-3 + poke + (run > 0.3 ? sin(s.ph * TAU) * 3 : 0), px - (B - 6), mix), lerp(bTurn ? -2 : -9, py - (BY + 13), mix), 5, 6, -1, b.b.rotation.z);
      mat.u.uGlow.value = 1 + aimed * (0.5 + 0.4 * sin(t * 30)) + (torn ? 0.3 : 0);
    },
    muzzle(out) { return tip(b.gun, 11, 0, out); },
    // 이음새가 끝까지 찢어져 양쪽으로 쓰러진다
    die(k, dir, dt) {
      s.t += dt; const e = smooth(k / 0.42), q = e * e, t = s.t; eyes(k < 0.3, k >= 0.3); if (k >= 0.3) { show(b.be, false); }
      b.a.rotation.z = -q * 1.5; b.b.rotation.z = smooth((k - 0.04) / 0.42) ** 2 * 1.5; const c = dir * faceOf(r.mesh) * e * 3;
      const thud = bump((k - 0.42) / 0.12) * 2; set(b.a, 2 + e * 7 + c, 10 + q * 1.5 + bump(k / 0.3) * 3 + thud);
      set(b.b, -2 - e * 7 + c, 10 + q * 1.5 + bump(k / 0.3) * 2 + thud);
      for (const [n, d] of [['a', 1], ['b', -1]] as const) { b[`${n}l1`].rotation.z = d * (0.3 + q * 0.5); b[`${n}l2`].rotation.z = -0.5 * q; b[`${n}l3`].rotation.z = -0.4 * q; }
      b.aa1.rotation.z = 1.2 + q; b.aa2.rotation.z = 0.6; b.ba1.rotation.z = -1.4 - q; b.ba2.rotation.z = -0.5; b.ah.rotation.z = -q * 0.4; b.bh.rotation.z = q * 0.4;
      for (let i = 0; i < 3; i++) { show(b[`z${i}`], k < 0.3 && jit(floor(t * 24) + i * 3) > -0.4); put(b[`z${i}`], c, 14 + i * 6); b[`z${i}`].scale.x = 1 + e * 2.5; }
      const u = clamp(k / 0.45, 0, 1); pin(r.mesh, b.gun, 8 + c + u * 9, 26 + bump(u) * 8 - u * 23, -0.3 - u * TAU + 0.3 * u);
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

// ============================================================ 기술 부채
// 묶은 서류 더미를 몸으로 진 옛 베이지 PC. 호박색 화면에 이자가 끝없이 오르고, 발목에는 쇠공을 끈다.
// 느리고 무겁게 디딘다. 맞을 때마다 화면에 금이 가고, 죽으면 화면이 가로줄로 꺼진 뒤 앞으로 엎어진다. 키 43점, 총 높이 30점.
const DEBT_PAL = {
  1: '#f4e6bf', 2: '#d6c394', 3: '#ab9569', 4: '#7a6646', 5: '#544339',
  6: '#ddd0ae', 7: '#b9a67d', 8: '#776449', 9: '#96502f', 0: '#5c2f28', x: '#26150c', X: '#3d2410', y: '#ffb454', Y: '#b8702a',
};
const MONITOR = [
  '......1111111111111111.',
  '.....112222222222222222',
  '...33122222222222222223',
  '.3333122xxxxxxxxxxxxx23',
  '3333322xxxxxxxxxxxxxx23',
  '3444322xxxxxxxxxxxxxx23',
  '3444322xxxxxxxxxxxxxx23',
  '4333322xxxxxxxxxxxxxx23',
  '4444322xxxxxxxxxxxxxx23',
  '4333322xxxxxxxxxxxxxx33',
  '4444322xxxxxxxxxxxxxx33',
  '4444322xxxxxxxxxxxxxx33',
  '.444422xxxxxxxxxxxxxx33',
  '..444322xxxxxxxxxxxx233',
  '....43222222222222y2233',
  '.....333333333333333333',
  '......4444444444444444.',
];
const PAPERS = [
  '....66666666666666....',
  '..6666666666666666677.',
  '..7777777777777777778.',
  '..88888888888888888888',
  '.666666666666666666667',
  '.777777777777777777778',
  '8888888888888888888888',
  '6666666666666666666677',
  '.77777777777777777778.',
  '.88888888888888888888.',
  '6666666666666666666667',
  '7777777777777777777778',
  '.88888888888888888888.',
  '..666666666666666667..',
  '..777777777777777778..',
  '...8888888888888888...',
];
const CANNON = ['......mmmmmmm.', '.nllllllllllln', 'mmmmmmmDDDDDDm', 'DDDmmDDddddddD', '9dDDDDDmDDDD..', '99.dDd........', '999...........', '.90...........'];
/** 맞을 때마다 늘어나는 금: 깨진 자리는 까맣게 죽고, 유리 모서리만 희다 */
const CRACK = { l: '#dfe9f5', X: '#0c0709' };
const CRACK_TOP = ['XXXXXX', '.lXXXX', '..XXXX', '..lXXX', '...XlX', '..X..X'];
const CRACK_BIG = [
  '..X......X...',
  '...X....X....',
  'XX..X..X.....',
  '..XXXlX......',
  '....lXlXXXXXX',
  '...XXlX......',
  '..X..X.X.....',
  '.X...X..X....',
  'XX....X..XX..',
];
const BALL = ['..DDDD..', '.DnnmDD.', 'DnlnmmDd', 'DnnmmDDd', 'DmmmDDdd', 'DDmDDDdd', '.DDDDdd.', '..dddd..'];
/** 7조각 숫자 (3 × 5): 위 · 오른위 · 오른아래 · 아래 · 왼아래 · 왼위 · 가운데 */
const BAR = ['yyy'], POLE = ['y', 'y', 'y'], SEG: [number, number, Rows][] = [[0, 0, BAR], [2, 0, POLE], [2, -2, POLE], [0, -4, BAR], [0, -2, POLE], [0, 0, POLE], [0, -2, BAR]];
const DIGIT = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];

function buildDebt(k: Kit) {
  const px = (rows: Rows, ax: number, ay: number, o: PixOpt = {}) => k.pix(rows, ax, ay, { d: 3, pal: DEBT_PAL, rough: 0.9, round: 0.5, ...o });
  const far = { ...DEBT_PAL, 2: '#a08c68', 3: '#83704f', 4: '#5f5140', 5: '#40352f', 6: '#a08c68', 7: '#83704f', 8: '#5f5140' };
  const leg = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 'hip', x, 0, z); px(['.33333.', '3333334', '3333344', '3333344', '.33344.'], 3.5, 1, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -3.5, 0); px(['.33344.', '.33344.', '.DnDDD.', '.33344.'], 3.5, 0.5, { pal }); k.joint(`${n}3`, `${n}2`, 0, -3.5, 0);
    px(['.33344..', '33333344', '44444444', '55555555'], 3.5, 1, { pal });
  };
  const arm = (n: string, x: number, z: number, pal: Record<string, string>) => {
    k.joint(`${n}1`, 'body', x, 12, z); px(['.333.', '33334', '33334', '33344', '33344', '.344.'], 2.5, 1.5, { pal });
    k.joint(`${n}2`, `${n}1`, 0, -5, 0); px(['.334.', '33344', '66677', '77788', '55555', '45555', '.455.'], 2.5, 1, { pal });
  };
  k.joint('hip', null, 0, 9);
  // 쇠공과 사슬
  k.joint('ball', null, -17, 4, -12).pix(BALL, 4, 4, { d: 4, rough: 0.5, metal: 0.2, round: 0.8 });
  for (let i = 0; i < 4; i++) k.joint(`c${i}`, null, 0, 0, -11).pix(i % 2 ? ['nm', 'mD'] : ['nnm', 'mDD'], 1, 1, { d: 2, round: 0, rough: 0.5 });
  leg('lb', -5, -8, far); k.joint('body', 'hip', 0, 1); arm('ab', 7, -7, far);
  k.on('body'); px(PAPERS, 11, 16, { d: 6 });
  px(['90', '90', '90', '90', '90', '90', '90', '90', '90', '90', '90', '90', '90', '90', '90'], 1, 16, { x: -5, z: 4, d: 2 });
  px(['99999999999999999999.', '000000000000000000000'], 10, 9, { z: 4, d: 2 }); px(['1221', '2442', '2442', '1221'], 2, 10, { x: -4, z: 5.5, d: 2, round: 0 });
  // 삐져나온 종이 몇 장
  k.joint('p0', 'body', -9, 14, -4); px(['.6666.', '667766', '766667', '.7777.'], 5, 2); k.joint('p1', 'body', 9, 5, -4); px(['66666.', '677766', '.66667'], 1, 1.5);
  k.joint('head', 'body', 0, 15, 8); px(MONITOR, 12, 17, { d: 6, round: 0.35 });
  // "나중에" 라고 적힌 쪽지들
  const memo = { N: '#e59fb4', M: '#a85c80', C: '#8fc4c0', A: '#4d8288' };
  px(['NNNN', 'NMMN', 'NNNN', 'NMNN', '.NNN'], 0, 0, { x: -12, y: -10, z: 4, d: 1, round: 0, pal: { ...DEBT_PAL, ...memo } }); k.on('body');
  px(['CCCC', 'CAAC', 'CCCC', 'CCC.'], 0, 0, { x: 4, y: -7, z: 6, d: 1, round: 0, pal: { ...DEBT_PAL, ...memo } });
  k.on('head');
  // 화면 (머리 기준 그림의 7~20칸, 위에서 4~12줄): 눈 · 이자 숫자 · 금
  const lit = { d: 1, round: 0, pal: DEBT_PAL, glow: { y: 1.1, Y: 0.6 } };
  k.joint('eye', 'head', 1, 11, 4).pix(['yy.......yy', '.yyy...yyy.', '..yy...yy..'], 5, 1, lit);
  k.joint('eyew', 'head', 1, 11, 4).pix(['yyy...yyy', 'yyy...yyy', 'yyy...yyy'], 4, 1.5, lit);
  k.joint('eyex', 'head', 1, 11, 4).pix(['y.y...y.y', '.y.....y.', 'y.y...y.y'], 4, 1.5, lit);
  k.joint('num', 'head', 1, 8, 4);
  for (let d = 0; d < 3; d++) {
    k.joint(`d${d}`, 'num', -5 + d * 4, 0, 0); SEG.forEach(([x, y, rows], i) => k.joint(`d${d}${i}`, `d${d}`, x, y, 0).pix(rows, 0, 0, { ...lit, d: 0.6, glow: { y: 0.8 } }));
  }
  k.joint('line', 'head', 1, 8, 5).pix(['wwwwwwwwwwwww'], 6.5, 0.5, { d: 1, round: 0, glow: { w: 2 } });
  const crack = { d: 1, round: 0, pal: CRACK, glow: { l: 0.35 } };
  k.joint('k0', 'head', 8, 13, 6).pix(CRACK_TOP, 5, 0, crack);
  k.joint('k1', 'head', -5, 12, 6).pix(CRACK_BIG, 0, 0, crack);
  leg('lf', 4, 5, DEBT_PAL);
  k.joint('gun', null, 9, 30, 12).pix(CANNON, 2, 2.5, { d: 3, pal: DEBT_PAL, rough: 0.5, metal: 0.2, round: 0.4 });
  arm('af', -7, 17, DEBT_PAL);
  for (let i = 0; i < 6; i++) k.joint(`f${i}`, null, 0, 0, 18).pix(['6666', '6776', '7667'], 2, 1.5, { d: 1, pal: DEBT_PAL, round: 0 });
}

function makeDebt(): CharModel {
  const { r, b, mat, root } = rig('debt', '#d8c7a0', buildDebt), s = new Body(26, -0.75, -0.3, 1.5);
  let sum = 100 + (seq * 37) % 500, bx = -17, stomp = 0, side = 0; const squash = new Spring(0, 300, 17), sheets = new Spring(0, 90, 6);
  const digits = (n: number, on: boolean) => {
    for (let d = 0; d < 3; d++) { const m = DIGIT[floor(n / 10 ** (2 - d)) % 10]; for (let i = 0; i < 7; i++) show(b[`d${d}${i}`], on && (m >> i & 1) === 1); }
  };
  const face = (n: 'eye' | 'eyew' | 'eyex' | '') => { for (const e of ['eye', 'eyew', 'eyex']) show(b[e], e === n); };
  const chain = (hx: number, hy: number) => {
    for (let i = 0; i < 4; i++) { const k = (i + 0.6) / 4.2; put(b[`c${i}`], lerp(bx + 4, hx, k), max(1, lerp(4, hy, k) - sin(k * PI) * 2.5)); }
  };
  for (let i = 0; i < 6; i++) show(b[`f${i}`], false); show(b.line, false);
  return {
    root, mat,
    update(f, dt) {
      s.step(f, dt, r.mesh); r.mesh.position.set(0, 0, FRONT); r.mesh.rotation.z = 0;
      // 글자가 뒤집히지 않게: 왼쪽을 보면 숫자판만 다시 돌린다
      const flip = r.mesh.scale.x < 0; b.num.rotation.y = flip ? PI : 0; b.num.position.x = (flip ? 2 : 1) * P;
      const t = s.t, g = s.grab, j = s.jolt, run = s.walk, aimed = smooth(s.aim), hit = s.hit.x;
      // 디딜 때마다 온몸이 눌린다
      const beat = floor(s.ph * 2); if (beat !== side) { side = beat; if (run > 0.3) { squash.kick(-38); sheets.kick(22); } }
      if (f.hurt) { squash.kick(-50); sheets.kick(60); } if (j === 1) squash.kick(46); if (f.fired) sheets.kick(40);
      squash.step(0, dt); sheets.step(0, dt); stomp = clamp(squash.x, -2.4, 2.4);
      const breath = sin(t * 1.7), roll = run * sin(s.ph * TAU) * 1.2, lean = run * 1 - aimed * 1 - hit * 0.45 - s.rec.x * 0.35 - g * 1.5;
      const hy = 9 + (run > 0.3 ? round(abs(sin(s.ph * TAU)) * 1.4) : 0) + g * 1; put(b.hip, lean * 0.4 + roll * 0.4, hy);
      put(b.body, lean * 0.5, 1 + (stomp < -1 ? -1 : 0));
      put(b.head, lean * 0.6 + roll * 0.6 + g * jit(floor(t * 18)) * 1.4, 15 + (breath > 0.3 ? 1 : 0) + round(stomp * 0.9) + (j > 0.2 ? 1 : 0));
      b.p0.rotation.z = 0.35 + sheets.x * 0.09 + breath * 0.05; b.p1.rotation.z = -0.2 - sheets.x * 0.08 - breath * 0.05;
      const X = round(lean * 0.4 + roll * 0.4), heel = [0, 0];
      ([['lf', 0, 4, 1], ['lb', 1, -5, -1]] as const).forEach(([n, i, x, d]) => {
        const [fx, fy] = foot(s.ph, i, 4.8, 3.4), tx = lerp(d * 0.6, fx, run) - X + g * sin(t * 20 + i * 2), ty = lerp(0, fy, run) + 3 - hy;
        legTo(b, n, tx, ty, 3.5, 3.5, fy * 0.1 * run); if (i) { heel[0] = x + X + tx; heel[1] = hy + ty + 1; }
      });
      bx = damp(bx, heel[0] - 11, 7, dt); put(b.ball, bx, 4); b.ball.rotation.z = step(bx / 4, 3); chain(heel[0] - 1, heel[1]);
      // 화면: 이자는 늘 오르고, 겨누면 미친 듯이 돈다
      sum += dt * (aimed > 0.5 ? 640 : j > 0 ? 300 : 9); const dying = f.hp < 0.4, drop = dying && jit(floor(t * 11)) > 0.62;
      const wide = j > 0.05 || hit > 1.2 || g > 0.4; face(drop ? '' : g > 0.4 || hit > 1.6 ? 'eyex' : wide || (t % 4.3 > 4.2) ? 'eyew' : 'eye'); digits(floor(sum), !drop);
      show(b.k0, f.hp < 0.8); show(b.k1, f.hp < 0.5);
      const a = s.ang + g * sin(t * 18) * 0.35, [gx, gy] = hold(b.gun, lerp(21, 30, aimed), a, 13 - s.rec.x * 0.9 + (1 - aimed) * 2.5, s.rec.x * 0.05), tt = b.gun.rotation.z;
      const HX = X + round(lean * 0.5), HY = hy + 1, [cx, cy] = grip(gx, gy, tt, -1, -3), sw = run * cos(s.ph * TAU) * 3.5;
      // 총은 뒤쪽 한 손으로 든다. 앞쪽 팔은 무겁게 늘어져 흔들리고, 겨누면 주먹을 쥐고 버틴다
      reach(b, 'ab', cx - (HX + 7), cy - (HY + 12), 5.5, 6, -1);
      reach(b, 'af', lerp(-1 + sw, 5, max(aimed, s.ready * 0.6)) + g * sin(t * 25) * 5, lerp(-10.5 + abs(sw) * 0.3, -6, max(aimed, s.ready * 0.6)) + g * 7 + stomp * 0.6, 5, 6, -1);
      mat.u.uGlow.value = drop ? 0.4 : 1 + aimed * 0.45 * (floor(t * 14) % 2) + (s.shot < 0.1 ? 0.6 : 0);
    },
    muzzle(out) { return tip(b.gun, 12, 0, out); },
    die(k, dir) {
      // 화면이 가로줄 하나로 꺼진 뒤, 앞으로 천천히 엎어진다
      const off = clamp(k / 0.16, 0, 1), e = smooth((k - 0.1) / 0.34), fwd = faceOf(r.mesh); face(''); digits(0, false);
      show(b.line, k < 0.24); b.line.scale.set(k < 0.24 ? max(0.08, 1 - max(0, off - 0.45) * 1.8) : 1e-4, k < 0.05 ? 5 : 1, 1); mat.u.uGlow.value = 1.5;
      r.mesh.rotation.z = -fwd * e * e * 1.5; r.mesh.position.set(fwd * e * 6 * P, (e * e * 11 + bump((k - 0.44) / 0.16) * 2) * P, FRONT);
      pin(r.mesh, b.ball, bx, 4, 0); for (let i = 0; i < 4; i++) pin(r.mesh, b[`c${i}`], bx + 5 + i * (2 + e), max(1, 2 - e), 0);
      const u = clamp(k / 0.3, 0, 1); pin(r.mesh, b.gun, 15 + u * 5, lerp(28, 3, u * u), -0.4 - u * 5.9); b.af1.rotation.z = 1 + e * 1.4; b.ab1.rotation.z = 1.3 + e * 1.2;
      for (let i = 0; i < 6; i++) {
        const q = b[`f${i}`], u = k * 1.5; show(q, k > 0.04);
        pin(r.mesh, q, jit(i) * 8 + (jit(i + 9) * 22 + dir * fwd * 8) * u, max(1, 20 + jit(i + 4) * 7 + (30 + jit(i + 2) * 12) * u - 46 * u * u), jit(i + 6) * 9 * k);
      }
    },
    dispose() { mat.dispose(); r.mesh.skeleton.dispose(); },
  };
}

export const foes1: Partial<Record<EnemyKind, () => CharModel>> = { bug: makeBug, npe: makeNpe, conflict: makeConflict, debt: makeDebt };
