// 개발용: 캐릭터 모형을 자세마다 늘어놓고 본다 (게임에는 들어가지 않는다. vite 개발 서버에서만 연다).
// /dev/viewer.html?kinds=player,bug&poses=idle,walk,aim,fire,die50&zoom=1&sil=1
//   zoom = 배율 (1 이면 게임과 같은 크기로, 세로 288점) · x · y = 보는 자리 옮기기(px) · sil=1 이면 한 색 실루엣 · t = 자세를 몇 초 돌린 뒤의 모습인지
import * as THREE from 'three';
import { Engine } from '../src/client/gfx/engine.ts';
import { G } from '../src/client/gfx/materials.ts';
import { P, ROWS, snap } from '../src/client/gfx/pixel.ts';
import { makeFoe, makePlayer } from '../src/client/gfx/chars/index.ts';
import { IDLE_FRAME, type CharFrame, type CharModel } from '../src/client/gfx/chars/types.ts';
import type { EnemyKind } from '../src/shared/game.ts';

const q = new URLSearchParams(location.search);
const ALL = 'player,bug,npe,conflict,debt,legacy,qa,drone,merge,monolith,monday';
const kinds = (q.get('kinds') ?? ALL).split(','), poses = (q.get('poses') ?? 'idle,walk,aim,aimup,fire,hurt,die30,die60').split(','), scale = Number(q.get('zoom') ?? 1), T = Number(q.get('t') ?? 1.2), sil = q.get('sil') === '1';
const big = kinds.some(k => ['merge', 'monolith', 'monday'].includes(k)), CW = Number(q.get('cw') ?? (big ? 120 : 84)), CH = Number(q.get('ch') ?? (big ? 116 : 84));

/** 자세 이름 → 그 순간의 입력. left = 끝까지 남은 시간(초) */
function frameOf(pose: string, left: number, kind: string): CharFrame {
  const f: CharFrame = { ...IDLE_FRAME }, sp = kind === 'player' ? 150 : 60;
  if (kind === 'player') { f.aim = 0; f.alert = 2; }
  switch (pose) {
    case 'alert': f.alert = 1; break;
    case 'walk': f.vx = sp; break;
    case 'back': f.vx = -sp; f.aim = 0; break;
    case 'left': f.face = -1; f.aim = Math.PI; break;
    case 'leftwalk': f.face = -1; f.vx = -sp; f.aim = kind === 'player' ? Math.PI : null; break;
    case 'aim': f.aim = 0; f.alert = 2; break;
    case 'aimup': f.aim = -0.8; f.alert = 2; break;
    case 'aimdown': f.aim = 0.6; f.alert = 2; break;
    case 'fire': f.aim = 0; f.alert = 2; f.fired = left <= 0.05 && left > 0.033; break;
    case 'hurt': f.hurt = left <= 0.09 && left > 0.073; break;
    case 'crouch': f.crouch = true; f.aim = 0; break;
    case 'crouchwalk': f.crouch = true; f.vx = 70; break;
    case 'jump': f.ground = false; f.vy = 320; break;
    case 'fall': f.ground = false; f.vy = -380; break;
    case 'land': f.ground = left < 0.06; f.vy = f.ground ? 0 : -400; break;
    case 'grab': f.grab = left < 0.18; break;
    case 'turn': f.face = left < 0.07 ? -1 : 1; f.aim = kind === 'player' ? (f.face > 0 ? 0 : Math.PI) : null; break;
    case 'eject': f.act = left <= 0.12 && left > 0.103 ? 'eject' : null; f.magIn = left > 0.12; break;
    case 'grip': f.magIn = false; f.grip = true; f.act = left <= 0.2 && left > 0.183 ? 'grab' : null; break;
    case 'insert': f.act = left <= 0.2 && left > 0.183 ? 'insert' : null; f.magIn = left < 0.2; f.grip = left >= 0.2; break;
    case 'rack': f.act = left <= 0.14 && left > 0.123 ? 'rack' : null; break;
    case 'closed': f.vuln = false; f.phase = 'idle'; break;
    case 'charge': f.vuln = false; f.phase = 'charge'; f.aim = 0; f.alert = 2; break;
    case 'vent': f.vuln = true; f.phase = 'vent'; break;
    case 'low': f.hp = 0.25; break;
    case 'warp': f.vuln = false; f.phase = left < 0.3 ? 'warp' : 'stand'; break;
    case 'appear': f.vuln = false; f.phase = left < 0.2 ? 'appear' : 'stand'; break;
  }
  return f;
}

const cv = document.getElementById('v') as HTMLCanvasElement, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 10, 9000);
const eng = new Engine(cv, scene, cam); eng.u.uExposure.value = 1.1;
scene.background = new THREE.Color(sil ? 0x8a8fa8 : Number(q.get('bg') ?? 0x141726));
const key = new THREE.DirectionalLight(0xdfe6ff, 0.65); key.position.set(-300, 520, 470); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.normalBias = 1.2;
const W = poses.length * CW, H = kinds.length * CH, sc = key.shadow.camera; sc.left = -W; sc.right = W; sc.top = H; sc.bottom = -H; sc.far = 3000;
scene.add(key, new THREE.HemisphereLight(0xb4c4ff, 0x2a2438, 0.22));
const models: CharModel[] = [];
kinds.forEach((k, r) => {
  const fl = new THREE.Mesh(new THREE.BoxGeometry(W, 2, 90), new THREE.MeshStandardMaterial({ color: 0x2a2e44, roughness: 0.8 })); fl.position.set(W / 2, -(r + 1) * CH + 9, -10); fl.receiveShadow = true; if (!sil) scene.add(fl);
  poses.forEach((p, c) => {
    const m = k === 'player' ? makePlayer() : makeFoe(k as EnemyKind); models.push(m);
    m.root.position.set(snap((c + 0.5) * CW), snap(-(r + 1) * CH + 10 + (k === 'drone' ? 24 : 0)), 0); scene.add(m.root);
    const u = m.mat.u; [[0.5, 0.55, 0.75], [0.3, 0.3, 0.5], [0.75, 0.8, 1.0], [0.12, 0.12, 0.2], [0.35, 0.38, 0.5], [0.4, 0.35, 0.7]].forEach((v, i) => u.uCube.value[i].set(v[0], v[1], v[2]));
    u.uRim.value.set(0.3, 0.42, 0.75);
    const die = /^die(\d+)$/.exec(p), n = Math.round(T * 60);
    for (let i = n; i >= 0; i--) m.update(frameOf(die ? 'aim' : p, i / 60, k), 1 / 60, (n - i) / 60 + c * 0.13);
    if (die) { const kk = Number(die[1]) / 100; for (let i = 1; i <= 30; i++) m.die((kk * i) / 30, -1, 1 / 60, T + i / 60); if (q.get('dissolve') !== '0') u.uDissolve.value = Math.max(0, (kk - 0.22) / 0.78); }
    if (p === 'ghost') { u.uGhost.value = 1; u.uFade.value = 0.62; }
    if (sil) { u.uFlash.value.set(0.004, 0.004, 0.008, 1); u.uRim.value.set(0, 0, 0); }
    m.root.rotation.y += Number(q.get('yaw') ?? 0);
  });
});
// 게임과 똑같이 세로 288점으로 그린다. zoom 은 보는 배율 (점이 커진다)
function resize() {
  eng.resize(innerWidth, innerHeight); G.uEnv.value = 1; eng.bloom = sil ? 0 : 0.6; const vh = ROWS * P;
  eng.look({ cx: eng.viewW / 2 + Number(q.get('x') ?? 0), cy: -vh / 2 - Number(q.get('y') ?? 0), eyeX: eng.viewW / 2, eyeY: -vh / 2 + 46, zoom: scale, focusX: 0, focusY: 0 });
}
resize(); addEventListener('resize', resize);
let n = 0; const tick = () => { eng.render(null); if (++n < 3) requestAnimationFrame(tick); else { document.title = 'ready'; Object.assign(window, { __ready: true, __info: eng.renderer.info.render }); } }; tick();
