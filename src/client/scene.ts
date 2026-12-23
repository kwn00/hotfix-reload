// three.js 2.5D 화면. 판정은 하지 않고 snapshot() 이 준 것만 그린다.
// 시뮬레이션 좌표(px, y 아래) → 3D 좌표 (x 그대로, y 위로, z 는 깊이. 사람은 z = 0 에서 움직인다).
// 방은 gfx/room (뼈대 + 꾸밈 + 구운 빛), 사람 · 적은 gfx/chars (뼈대가 있는 모형), 효과는 gfx/fx, 후처리는 gfx/engine.
import * as THREE from 'three';
import type { RoomMsg, SnapMsg, EnemyView } from '../shared/protocol.ts';
import { ENEMY, TILE, TICK, SLOWMO, PLAYER } from '../shared/game.ts';
import { Engine, type Quality } from './gfx/engine.ts';
import { ADD, G, actorMaterial, type ActorMaterial } from './gfx/materials.ts';
import { makeCoffee, makeMagazine, makeSiren } from './gfx/items.ts';
import { Fx } from './gfx/fx.ts';
import { Aim, aimSample } from './gfx/aim.ts';
import { buildRoom, type BuiltRoom } from './gfx/room/shell.ts';
import { dressOf } from './gfx/room/dress.ts';
import { makeFoe, makePlayer } from './gfx/chars/index.ts';
import { IDLE_FRAME, type CharFrame, type CharModel } from './gfx/chars/types.ts';
import { damp } from './gfx/chars/pose.ts';
import { P as PX, ROWS, snap } from './gfx/pixel.ts';
import { cityClock, monday } from './gfx/room/sky.ts';

/** 조준선 최대 길이: 가장 멀리 보는 적의 거리보다 조금 길게 */
const RAY_MAX = Math.max(...Object.values(ENEMY).map(d => d.range)) + 60;
/** 쓰러져 흩어지는 시간(초) */
const DIE_TIME: Partial<Record<string, number>> = { merge: 2.2, monolith: 2.6, monday: 2.4 };
const DIE = 0.9;
/** 적마다의 대표색 (흩어지는 조각 · 신호) */
export const HUE: Record<string, string> = { bug: '#ff5d7d', npe: '#b98cff', conflict: '#ff9a4d', debt: '#d8c7a0', legacy: '#ffb347', qa: '#7dffb0', drone: '#ffe066', merge: '#ff8a3d', monolith: '#4f9fc4', monday: '#ffb98a' };

interface Actor {
  m: CharModel; kind: string; f: CharFrame; id: number;
  x: number; y: number; vx: number; vy: number;
  seen: number; hp: number; laser: Aim; dying: number; dir: 1 | -1; flash: number; spawn: number;
  /** 마지막으로 겨눈 각도 (쏘는 순간에는 조준이 이미 풀려 있다) */
  aim: number;
}

export class Scene3D {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 10, 6000);
  readonly engine: Engine;
  private dyn = new THREE.Group();
  /** 조준선은 모두 여기에 (바닥에 비치지 않게 한 번에 숨긴다) */
  private aims = new THREE.Group();
  readonly fx = new Fx();
  private room: RoomMsg | null = null;
  private built: BuiltRoom | null = null;
  /** 바닥 반사에서 숨길 것 */
  private hide: THREE.Object3D[] = [];
  private tiles = new Uint8Array(0);
  private player: CharModel = makePlayer();
  private pf: CharFrame = { ...IDLE_FRAME };
  private actors = new Map<number, Actor>();
  private last = { x: 0, y: 0, vx: 0, vy: 0, ground: true, init: false };
  private key = new THREE.DirectionalLight(0xffffff, 1.5);
  /** 번쩍이는 빛 (총구 · 경보): 수가 늘 같아야 재질을 다시 만들지 않는다 */
  private flashes: THREE.PointLight[] = [];
  private alarmLight = new THREE.PointLight(0xff3050, 0, 420, 1.2);
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private camInit = false;
  private slow = 0; private shake = 0; private kick = new THREE.Vector2(); private hurt = 0; private lit = 1; private time = 0; private roomT = 0;
  /** 화면 흔들림 세기 (설정, 0~1) */
  shakeScale = 1;
  /**
   * 장면 연출: 카메라를 직접 정한다 (null = 주인공을 따라간다). x · y = 화면 가운데에 둘 시뮬레이션 자리 (y 를 비우면 방 가운데), zoom = 배율 (1 = 보통).
   * cut 이 true 인 프레임에는 부드럽게 옮기지 않고 바로 자른다.
   */
  shot: { x: number; y?: number; zoom: number; cut?: boolean } | null = null;
  private zoom = 1;
  private broken = new Set<number>();
  /** 버리지 않는 조준선 하나: 적이 처음 겨누는 순간에 셰이더를 새로 만들지 않게 붙들어 둔다 */
  private aimSample = aimSample();
  private bulletMesh: THREE.InstancedMesh; private enemyMesh: THREE.InstancedMesh;
  private magGeo = makeMagazine(); private cupGeo = makeCoffee(); private sirenGeo = makeSiren(); private propMat: ActorMaterial = actorMaterial('#f9e2af'); private propDim: ActorMaterial = actorMaterial('#f9e2af');
  private props = new Map<string, { m: THREE.Mesh; fade: number; ring: THREE.Mesh }>();
  private sirens = new Map<string, { m: THREE.Mesh; lamp: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();
  private ringGeo = new THREE.PlaneGeometry(1, 1); private lampGeo = new THREE.SphereGeometry(5.4, 14, 10);
  private dotTex = softDot();

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, this.scene, this.camera);
    this.scene.fog = new THREE.Fog(0x0a0c18, 640, 2600);
    this.scene.background = new THREE.Color(0x05060b);
    const k = this.key; k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0006; k.shadow.normalBias = 1.2; k.shadow.radius = 3;
    const sc = k.shadow.camera; sc.left = -620; sc.right = 620; sc.top = 330; sc.bottom = -330; sc.near = 50; sc.far = 1300;
    this.scene.add(k, k.target, new THREE.HemisphereLight(0xb4c4ff, 0x2a2438, 0.22), this.dyn, this.aims, this.fx.group);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffd27a, 0, 380, 1.3); this.flashes.push(l); this.dyn.add(l); }
    this.dyn.add(this.alarmLight, this.player.root);
    this.propDim.u.uGhost.value = 0.8;
    const bg = new THREE.BoxGeometry(1, 1, 1);
    this.bulletMesh = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 6.2, 3.2) }), 40);
    this.enemyMesh = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0xffffff }), 120);
    for (const m of [this.bulletMesh, this.enemyMesh]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.dyn.add(m); }
    this.enemyMesh.setColorAt(0, this.col.set(0xffffff)); // 색 칸을 미리 만든다 (첫 적 탄에서 셰이더를 다시 만들지 않게)
  }

  setQuality(q: Quality) {
    this.engine.setQuality(q); this.fx.density = this.engine.tier.dust;
    const s = this.engine.tier.shadow; this.key.castShadow = s > 0;
    if (s) { this.key.shadow.mapSize.set(s, s); this.key.shadow.map?.dispose(); this.key.shadow.map = null; }
    // 싸우다가 처음 쓰는 순간에 셰이더를 만들지 않게
    if (!this.lost) for (const o of [this.aimSample, this.fx.group]) this.engine.renderer.compile(o, this.camera, this.scene);
  }
  resize(w: number, h: number) { this.engine.resize(w, h); }
  /** 그래픽 장치가 끊겨 화면이 멈춰 있다 (main.ts 가 판을 멈출 때 본다) */
  get lost() { return this.engine.lost; }

  // ---------- 방 ----------
  /** boss: 이 방의 보스가 아직 있는가. 다시 보기에서 싸움이 끝난 자리로 옮기면 아침놀이 처음부터 꺼져 있어야 한다 */
  setRoom(r: RoomMsg, boss = true) {
    this.room = r; this.tiles = Uint8Array.from(r.tiles, c => Number(c));
    this.forget(); this.broken.clear();
    for (const s of this.sirens.values()) { this.dyn.remove(s.m, s.lamp); s.mat.dispose(); } this.sirens.clear();
    if (this.built) { this.scene.remove(this.built.group); this.built.dispose(); }
    const d = dressOf(r.room), b = buildRoom(r, d), m = d.mood; this.built = b; this.scene.add(b.group); this.hide = [...b.hide, this.aims];
    this.lit = r.dark ? 0 : 1;
    (this.scene.fog as THREE.Fog).color.set(m.fog); (this.scene.background as THREE.Color).set(m.fog).multiplyScalar(0.35);
    this.key.color.set(m.key);
    const g = this.engine.u; g.uExposure.value = m.exposure; g.uLift.value.set(...m.lift); g.uGain.value.set(...m.gain); g.uSat.value = m.sat;
    this.fx.setRoom(m, r.w * TILE, r.h * TILE, b.floorY, { tiles: this.tiles, w: r.w, theme: r.theme, lamps: r.decor.filter(q => q.kind === 'lamp').map(q => q.x) });
    monday.value = boss ? 1 : 0;
  }
  /** 지금까지 그리던 적 · 줍는 것을 효과 없이 치운다. 주인공과 카메라는 다음 프레임에 새 자리에 바로 서고, 0.4초 동안 나오는 적은 빛기둥 없이 선다 */
  private forget() {
    for (const a of this.actors.values()) this.drop(a); this.actors.clear();
    for (const p of this.props.values()) { this.dyn.remove(p.m, p.ring); (p.ring.material as THREE.Material).dispose(); } this.props.clear();
    this.camInit = false; this.last.init = false; this.roomT = 0; this.shake = 0; this.kick.set(0, 0); this.hurt = 0;
  }
  /** 되살아났다: 같은 방을 처음부터 다시 한다. 지난번의 적이 터지거나 새 적이 빛기둥에서 나오지 않는다 (주인공의 조각은 시작 자리에서 모인다) */
  restart() {
    this.forget(); this.fx.clear(); this.stride = 0; this.alarmLight.intensity = 0; for (const l of this.flashes) l.intensity = 0;
    for (const i of this.broken) { const g = this.built?.glass.get(i); if (g) g.visible = true; } this.broken.clear();
  }
  /** 옥상 전광판의 진짜 시각 (다섯 글자까지) */
  cityClock(text: string) { cityClock(text); }

  /** 화면 좌표 → 시뮬레이션 좌표 (z=0 평면) */
  screenToWorld(sx: number, sy: number, w: number, h: number) { const q = this.engine.toWorld(sx / w, sy / h); return { x: q.x, y: -q.y }; }
  private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3(); private mtx = new THREE.Matrix4(); private quat = new THREE.Quaternion(); private scl = new THREE.Vector3(); private zAxis = new THREE.Vector3(0, 0, 1); private col = new THREE.Color();
  /** 조준점: 화면 흔들림을 뺀 시뮬레이션 자리 (흔들려도 겨눈 곳은 그대로다) */
  aimPoint(sx: number, sy: number, w: number, h: number) { const q = this.screenToWorld(sx, sy, w, h); return { x: q.x - this.off.x, y: q.y + this.off.y }; }
  /** 이번 프레임에 흔들림으로 밀린 만큼 (y 위) */
  private off = new THREE.Vector2();
  /** 번쩍임 줄이기 (설정): 경보등 · 다쳤을 때 · 조준선은 깜빡이지 않고, 총구 불빛 · 붉은 화면 · 보스의 마지막은 약하게 */
  calm = false;
  /** 시뮬레이션 좌표 → 화면 좌표(CSS px). 말풍선 · 표시를 붙일 때 */
  worldToScreen(x: number, y: number, w: number, h: number) { const q = this.engine.toScreen(x, -y); return { x: q.u * w, y: q.v * h }; }

  // ---------- 매 프레임 ----------
  draw(prev: SnapMsg | null, s: SnapMsg, t: number, aim: number, dt: number, now: number) {
    if (!this.room || !this.built) return;
    if (prev?.dead && !s.dead) prev = null; // 막 되살아났다: 쓰러진 자리와 잇지 않는다
    const b = this.built, mood = b.dress.mood, lerp = (a: number, c: number) => a + (c - a) * t, pp = prev ?? s;
    const gdt = dt * (s.slowmo ? SLOWMO.world : 1), pdt = dt * (s.slowmo ? SLOWMO.player : 1);
    this.time += gdt; this.roomT += gdt; G.uTime.value = this.time;
    const px = lerp(pp.p.x, s.p.x), py = lerp(pp.p.y, s.p.y), ev = s.events as readonly string[];

    // 불
    this.lit += ((s.lights ? 1 : 0) - this.lit) * Math.min(1, dt * 6); if (Math.abs(this.lit - (s.lights ? 1 : 0)) < 0.004) this.lit = s.lights ? 1 : 0;
    G.uLit.value = this.lit; G.uEnv.value = 0.25 + 0.75 * this.lit;

    // 주인공
    const L = this.last, f = this.pf;
    if (!L.init) { L.x = px; L.y = py; L.vx = L.vy = 0; L.init = true; }
    if (dt > 0) { L.vx = damp(L.vx, (px - L.x) / Math.max(dt, 1e-3) / (pdt / dt), 24, dt); L.vy = damp(L.vy, -(py - L.y) / Math.max(dt, 1e-3) / (pdt / dt), 30, dt); }
    L.x = px; L.y = py;
    f.face = Math.cos(aim) >= 0 ? 1 : -1; f.vx = L.vx; f.vy = L.vy; f.ground = s.p.ground; f.crouch = s.p.crouch; f.aim = aim; f.grab = s.p.melee; f.hp = s.p.hp / PLAYER.hp;
    f.fired = ev.includes('fire') || ev.includes('jam'); f.hurt = ev.includes('hit'); f.alert = 2; f.magIn = s.gun.magIn; f.grip = s.gun.grip; f.open = s.gun.open; f.wall = this.rayLen(px, py - (s.p.crouch ? 18 : 36), aim, 60);
    f.act = ev.includes('eject') ? 'eject' : ev.includes('insert') ? 'insert' : ev.some(e => e === 'rack' || e === 'rack-waste' || e === 'unjam') ? 'rack' : ev.includes('grab') ? 'grab' : null;
    const P = this.player; P.root.position.set(snap(px), snap(-py), 0);
    // 쓰러짐: 무너지고 → 조각으로 흩어지고 → 되살아나면 조각이 다시 모인다
    if (s.dead) { this.deadT += dt; P.die(Math.min(1, this.deadT / 0.9), this.deadDir, pdt, this.time); this.gather = 1; }
    else { this.deadT = 0; this.gather = Math.max(0, this.gather - dt / 0.35); P.update(f, pdt, this.time); }
    if (f.hurt) { const q = prev?.bullets.filter(k => k.enemy).sort((a, c) => Math.hypot(a.x - px, a.y - py) - Math.hypot(c.x - px, c.y - py))[0]; this.deadDir = (q?.vx ?? -f.face) > 0 ? 1 : -1; }
    const pu = P.mat.u; pu.uDissolve.value = s.dead ? Math.max(0, Math.min(1, (this.deadT - 0.75) / 0.5)) : this.gather * 0.9; pu.uFlash.value.set(1, 0.35, 0.4, s.p.hurt && !s.dead ? (this.calm ? 0.28 : Math.floor(now / 90) % 2 ? 0.5 : 0) : 0);
    b.baker.probe(px, -py + 34, 0, this.lit, pu.uCube.value); pu.uRim.value.set(mood.rim).multiplyScalar(mood.rimPower * (0.4 + 0.6 * this.lit));
    if (s.p.ground && !L.ground) this.fx.dust(px, -py, 8);
    if (s.p.ground && !s.dead && Math.abs(L.vx) > 60) { this.stride += Math.abs(L.vx) * pdt; if (this.stride > 48) { this.stride = 0; this.fx.step(px, -py, L.vx > 0 ? 1 : -1); } }
    L.ground = s.p.ground;

    this.drawFoes(prev, s, lerp, gdt, dt, now, ev);
    this.drawBullets(s, t);
    this.drawProps(s, dt, now);

    // 유리
    for (const i of s.broken) if (!this.broken.has(i)) { this.broken.add(i); const g = b.glass.get(i); if (g) { g.visible = false; this.fx.shatter(g.position.x, g.position.y, TILE, px < g.position.x ? 1 : -1); } }
    if (this.broken.size > s.broken.length) { const now2 = new Set(s.broken); for (const i of this.broken) if (!now2.has(i)) { this.broken.delete(i); const g = b.glass.get(i); if (g) g.visible = true; } }
    // 문 · 스위치 표시등
    if (b.door) { const lock = !!s.boss; b.door.glow.color.set(lock ? '#ff4060' : '#a6e3a1').multiplyScalar(lock ? 1.6 + 0.8 * Math.sin(now / 240) : 2.4); }
    for (const w of b.switches) w.color.set(s.lights ? '#a6e3a1' : '#f9e2af').multiplyScalar(3);

    // 총구 화염 · 맞은 자리
    for (const q of s.flashes) {
      const l = this.flashes.find(x => x.intensity < 6) ?? this.flashes[0]; l.color.setHex(q.enemy ? 0xff7a4a : 0xffcf80); l.intensity = (q.enemy ? 420 : 900) * (this.calm ? 0.33 : 1);
      if (q.enemy) { const a = this.nearest(q.x, q.y); const at = (a ? a.m.muzzle(this.tmp) : this.tmp.set(q.x, -q.y, 0)).setZ(0); if (a) a.f.fired = true; l.position.copy(at).setZ(at.z + 22); this.fx.muzzle(at.x, at.y, at.z, a ? a.f.aim ?? a.aim : 0, true); }
      else { const at = P.muzzle(this.tmp).setZ(0); l.position.copy(at).setZ(at.z + 22); this.fx.muzzle(at.x, at.y, at.z, aim, false); this.fx.casing(at.x - Math.cos(aim) * 7, at.y + Math.sin(aim) * 7 + 2, 2, f.face); this.kick.set(-Math.cos(aim) * 5, Math.sin(aim) * 5); this.shake = Math.max(this.shake, 2.4); }
    }
    for (const i of s.impacts) {
      const near = this.nearest(i.x, i.y), a = Math.atan2(py - 36 - i.y, px - i.x);
      const kind = ev.includes('ricochet') && near ? 'armor' : near && Math.abs(near.x - i.x) < 40 ? 'body' : this.glassNear(i.x, i.y) ? 'glass' : 'wall';
      const foe = prev?.bullets.some(q => q.enemy && passes(q, i.x, i.y)) ?? false;
      this.fx.impact(i.x, -i.y, 2, Math.cos(a), -Math.sin(a), kind, near ? HUE[near.kind] : undefined, !foe);
    }
    if (f.hurt) { this.fx.impact(px, -py + 34, 2, -this.deadDir, 0, 'body', '#89b4fa'); this.shake = 11; this.hurt = this.calm ? 0.35 : 1; }
    if (ev.includes('boss-down')) this.shake = 18;
    for (const l of this.flashes) l.intensity *= Math.pow(1e-12, gdt);
    this.hurt = Math.max(s.p.hp <= 1 && !s.dead ? 0.16 + 0.05 * Math.sin(now / 320) : 0, this.hurt - dt * 1.8);

    // 월요일 아침이 데려온 아침놀은 돌려보내면 꺼진다
    monday.value = damp(monday.value, s.boss ? 1 : 0, 1.2, dt);
    this.fx.slow = this.slow; this.fx.calm = this.calm; this.fx.update(gdt, this.time, this.lit, this.camLook);
    this.slow += ((s.slowmo ? 1 : 0) - this.slow) * Math.min(1, dt * 7);
    this.moveCamera(px, py, aim, dt, mood.keyPower);
    const g = this.engine.u; g.uSlow.value = this.slow; g.uHurt.value = this.hurt;
    this.engine.bloom = 0.5 + 0.3 * this.slow;
    this.engine.render(mood.reflect > 0 ? { y: b.floorY, k: mood.reflect, hide: this.hide } : null);
  }
  private stride = 0; private deadT = 0; private gather = 0; private deadDir: 1 | -1 = -1;

  private nearest(x: number, y: number): Actor | null {
    let best: Actor | null = null, bd = 90; for (const a of this.actors.values()) { if (a.dying > 0.12) continue; const d = Math.hypot(a.x - x, a.y - ENEMY[a.kind as never as keyof typeof ENEMY].h * 0.6 - y); if (d < bd) { bd = d; best = a; } } return best;
  }
  private glassNear(x: number, y: number) { const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); return this.broken.has(ty * (this.room?.w ?? 0) + tx) || this.tiles[ty * (this.room?.w ?? 0) + tx] === 4; }

  private drawFoes(prev: SnapMsg | null, s: SnapMsg, lerp: (a: number, b: number) => number, gdt: number, dt: number, now: number, ev: readonly string[]) {
    const b = this.built!, mood = b.dress.mood, seen = new Set<number>(), before = new Map((prev?.enemies ?? []).map(e => [e.id, e]));
    for (const e of s.enemies) {
      seen.add(e.id);
      let a = this.actors.get(e.id); if (!a) { a = this.spawn(e); this.actors.set(e.id, a); if (this.roomT > 0.4) this.fx.warp(e.x, -e.y, ENEMY[e.kind].h, HUE[e.kind], false); } // 나중에 나온 적: 빛기둥에서 나온다
      const p0 = before.get(e.id) ?? e, far = Math.hypot(p0.x - e.x, p0.y - e.y) > 60, x = far ? e.x : lerp(p0.x, e.x), y = far ? e.y : lerp(p0.y, e.y), f = a.f, d = ENEMY[e.kind];
      if (dt > 0 && !far) { const k = Math.max(gdt, 1e-3); a.vx = damp(a.vx, (x - a.x) / k, 16, dt); a.vy = damp(a.vy, -(y - a.y) / k, 16, dt); }
      a.x = x; a.y = y;
      f.face = e.dir; f.vx = a.vx; f.vy = a.vy; f.aim = e.aim; f.alert = e.aim !== null ? 2 : e.alert ? 1 : 0; f.hurt = e.hp < a.hp; f.hp = e.hp; f.vuln = e.vuln; f.grab = e.grabbed; f.summon = !!d.boss && ev.includes('summon');
      if (e.kind === 'monday' && f.phase !== e.phase && (e.phase === 'warp' || e.phase === 'appear')) this.fx.warp(x, -y, d.h, '#ffb98a'); f.phase = e.phase;
      if (f.hurt) a.flash = 1; a.hp = e.hp; if (e.aim !== null) a.aim = e.aim;
      a.m.root.position.set(snap(x), snap(-y), 0);
      a.m.update(f, gdt, this.time); f.fired = false;
      a.seen = damp(a.seen, e.seen ? 1 : 0, 12, dt); a.spawn = Math.min(1, a.spawn + dt * 3); a.flash = Math.max(0, a.flash - dt * 7);
      const u = a.m.mat.u, vis = a.seen > 0.99 ? 1 : a.seen;
      u.uGhost.value = 1 - vis; u.uFade.value = a.spawn * e.fade; // 시야선 밖이면 흐리게 (materials.ts)
      u.uDissolve.value = e.fade < 1 ? 0.75 * (1 - e.fade) : 0; u.uFlash.value.set(1, 1, 1, a.flash * 0.85);
      (a.m.root.children[0] as THREE.Mesh).castShadow = vis > 0.6;
      b.baker.probe(x, -y + d.h * 0.5, 0, this.lit, u.uCube.value); u.uRim.value.set(mood.rim).multiplyScalar(mood.rimPower * (0.45 + 0.55 * this.lit));
      if (e.aim === null) a.laser.group.visible = false;
      else { const from = a.m.muzzle(this.tmp).setZ(0); a.laser.update(from, e.aim, e.wind, vis, now, this.calm, q => this.rayLen(from.x, -from.y, q)); }
    }
    for (const [id, a] of this.actors) if (!seen.has(id)) {
      const D = DIE_TIME[a.kind] ?? DIE;
      if (a.dying === 0) { a.dir = this.last.x < a.x ? 1 : -1; const d = ENEMY[a.kind as keyof typeof ENEMY]; this.fx.burst(a.x, -a.y, d.w * 1.6, d.h, HUE[a.kind] ?? '#ffffff', a.dir, a.kind === 'monolith' ? 40 : d.boss ? 160 : 42); a.laser.group.visible = false; a.flash = 1; if (!ev.includes('boss-down')) this.shake = Math.max(this.shake, 4); }
      a.dying += gdt / D; a.flash = Math.max(0, a.flash - dt * 9);
      if (a.dying >= 1) { this.drop(a); this.actors.delete(id); continue; }
      a.m.die(a.dying, a.dir, gdt, this.time);
      const u = a.m.mat.u; u.uGhost.value = 0; u.uFade.value = 1; u.uDissolve.value = Math.max(0, (a.dying - 0.22) / 0.78); u.uFlash.value.set(1, 1, 1, a.flash * 0.8);
    }
  }
  private spawn(e: EnemyView): Actor {
    const m = makeFoe(e.kind); m.mat.u.uEdge.value.set(HUE[e.kind] ?? '#89dceb');
    const laser = new Aim(ENEMY[e.kind]);
    this.dyn.add(m.root); this.aims.add(laser.group);
    return { m, kind: e.kind, id: e.id, f: { ...IDLE_FRAME, face: e.dir }, x: e.x, y: e.y, vx: 0, vy: 0, seen: e.seen ? 1 : 0, hp: e.hp, laser, dying: 0, dir: 1, flash: 0, spawn: 0, aim: e.dir > 0 ? 0 : Math.PI };
  }
  private drop(a: Actor) { this.dyn.remove(a.m.root); this.aims.remove(a.laser.group); a.laser.dispose(); a.m.dispose(); }

  private drawBullets(s: SnapMsg, t: number) {
    const ahead = t * TICK * (s.slowmo ? SLOWMO.world : 1); let n = 0, k = 0;
    for (const q of s.bullets) {
      const a = Math.atan2(-q.vy, q.vx); this.quat.setFromAxisAngle(this.zAxis, a); this.tmp.set(q.x + q.vx * ahead, -(q.y + q.vy * ahead), 5);
      if (q.enemy) { if (k >= 120) continue; this.mtx.compose(this.tmp, this.quat, this.scl.set(PX * 9, PX * 3, PX * 3)); this.enemyMesh.setMatrixAt(k, this.mtx); this.enemyMesh.setColorAt(k, this.col.setRGB(5, 0.7, 0.75).multiplyScalar(q.seen ? 1 : 0.3)); k++; }
      else { if (n >= 40) continue; this.mtx.compose(this.tmp, this.quat, this.scl.set(PX * 34, PX, PX)); this.bulletMesh.setMatrixAt(n, this.mtx); n++; }
    }
    this.bulletMesh.count = n; this.enemyMesh.count = k; this.bulletMesh.instanceMatrix.needsUpdate = true; this.enemyMesh.instanceMatrix.needsUpdate = true; if (this.enemyMesh.instanceColor) this.enemyMesh.instanceColor.needsUpdate = true;
  }

  /** 바닥의 탄창 · 커피 · 경보기 */
  private drawProps(s: SnapMsg, dt: number, now: number) {
    const seen = new Set<string>();
    const put = (key: string, geo: THREE.BufferGeometry, x: number, y: number, vis: boolean, ring: number, spin: boolean) => {
      seen.add(key); let p = this.props.get(key);
      if (!p) { const m = new THREE.Mesh(geo, this.propMat); m.castShadow = true; const rm = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: ring, map: this.dotTex, transparent: true, opacity: 0, depthWrite: false, ...ADD })); rm.rotation.x = -Math.PI / 2; p = { m, fade: 0, ring: rm }; this.props.set(key, p); this.dyn.add(m, rm); }
      p.fade = damp(p.fade, 1, 12, dt); p.m.scale.setScalar(p.fade > 0.9 ? 1 : p.fade); p.m.material = vis ? this.propMat : this.propDim; p.m.position.set(snap(x), snap(-y + (spin ? 3 + Math.sin(now / 420 + x) * 1.6 : 0)), 4);
      p.ring.position.set(x, -y + 0.7, 4); p.ring.scale.set(52, 30, 1); (p.ring.material as THREE.MeshBasicMaterial).opacity = (0.5 + 0.2 * Math.sin(now / 260 + x)) * p.fade * (vis ? 1 : 0.35);
    };
    for (const g of s.mags) put(`m${g.id}`, this.magGeo, g.x, g.y, g.seen, 0xf9e2af, true);
    for (const it of s.items) put(`i${it.id}`, this.cupGeo, it.x, it.y, it.seen, 0xfab387, false);
    for (const [k, p] of this.props) if (!seen.has(k)) { p.fade -= dt * 5; if (p.fade <= 0) { this.dyn.remove(p.m, p.ring); (p.ring.material as THREE.Material).dispose(); this.props.delete(k); } else p.m.scale.setScalar(p.fade); }
    let ring = false; const keep = new Set<string>();
    for (const a of s.sirens) {
      const key = `${a.x},${a.y}`; keep.add(key); let v = this.sirens.get(key);
      if (!v) { const mat = new THREE.MeshBasicMaterial(), m = new THREE.Mesh(this.sirenGeo, this.propMat), lamp = new THREE.Mesh(this.lampGeo, mat); m.position.set(a.x, -a.y, 0); lamp.position.set(a.x, -a.y + 1, 0); v = { m, lamp, mat }; this.sirens.set(key, v); this.dyn.add(m, lamp); }
      const on = a.alive && a.t >= 0, blink = on && (this.calm || Math.floor(now / 240) % 2 === 0); // 1초에 두 번 남짓 (더 빠르면 눈이 아프다)
      v.mat.color.setRGB(1, 0.12, 0.2).multiplyScalar(!a.alive ? 0.04 : on ? (blink ? 9 : 1.2) : 0.9);
      if (on) { ring = true; this.fx.siren(a.x, -a.y); this.alarmLight.position.set(a.x + Math.cos(now / 160) * 40, -a.y, 50); this.alarmLight.intensity = this.calm ? 200 + 60 * Math.sin(now / 500) : blink ? 520 : 120; }
    }
    void keep; if (!ring) this.alarmLight.intensity *= Math.pow(0.01, dt);
  }

  private moveCamera(px: number, py: number, aim: number, dt: number, keyPower: number) {
    const r = this.room!, W = r.w * TILE, H = r.h * TILE, half = this.engine.viewW / 2;
    const lookX = W <= half * 2 ? W / 2 : Math.max(half, Math.min(W - half, px + Math.cos(aim) * 70)), lookY = -H / 2;
    if (this.shot) { this.drawShot(this.shot, dt, keyPower); return; }
    this.zoom = 1;
    if (!this.camInit) { this.camPos.set(lookX, lookY, 0); this.camInit = true; }
    this.camPos.lerp(this.tmp2.set(lookX, lookY, 0), Math.min(1, dt * 5)); this.camLook.copy(this.camPos);
    this.shake *= Math.pow(0.001, dt); this.kick.multiplyScalar(Math.pow(0.0004, dt));
    // 흔들림은 점 단위로 끊는다
    const sh = this.shake * this.shakeScale, sx = snap((Math.random() - 0.5) * sh + this.kick.x * this.shakeScale), sy = snap((Math.random() - 0.5) * sh + this.kick.y * this.shakeScale);
    this.off.set(sx, sy); const cx = this.camPos.x + sx, cy = this.camPos.y + sy, vh = ROWS * PX;
    // 슬로모션: 주인공 쪽으로 화면을 당긴다 (점이 커질 뿐 뭉개지지 않는다)
    this.engine.look({ cx, cy, eyeX: this.camPos.x, eyeY: lookY + 46, zoom: 1 + 0.16 * this.slow, focusX: Math.max(0.12, Math.min(0.88, (px - cx) / (half * 2) + 0.5)), focusY: Math.max(0.2, Math.min(0.92, (cy + py - 34) / vh + 0.5)) });
    // 캐릭터를 비추는 큰 빛은 카메라를 따라다닌다 (그림자가 떨리지 않게 점 단위로)
    const kx = snap(this.camPos.x);
    this.key.intensity = keyPower * 0.42 * (0.35 + 0.65 * this.lit); // 캐릭터에게는 재질이 더 세게 받는다 (materials.ts)
    this.key.target.position.set(kx, -H * 0.72, -20); this.key.position.set(kx - 260, -H * 0.72 + 520, 470); this.key.target.updateMatrixWorld();
  }

  /** 연출 카메라: 배율은 화면을 당기는 것이라 점이 커질 뿐 뭉개지지 않는다. 방 밖은 보이지 않게 묶는다 */
  private drawShot(q: { x: number; y?: number; zoom: number; cut?: boolean }, dt: number, keyPower: number) {
    const r = this.room!, W = r.w * TILE, H = r.h * TILE, half = this.engine.viewW / 2, k = q.cut || !this.camInit ? 1 : Math.min(1, dt * 3.2);
    this.zoom += (q.zoom - this.zoom) * k; const see = half / this.zoom, seeH = H / 2 / this.zoom;
    const x = W <= see * 2 ? W / 2 : Math.max(see, Math.min(W - see, q.x)), y = Math.max(seeH, Math.min(H - seeH, q.y ?? H / 2));
    if (q.cut || !this.camInit) { this.camPos.set(x, -y, 0); this.camInit = true; } else this.camPos.lerp(this.tmp2.set(x, -y, 0), k);
    this.off.set(0, 0); this.shake *= Math.pow(0.001, dt); const s = this.shake * this.shakeScale, cx = this.camPos.x + snap((Math.random() - 0.5) * s), cy = this.camPos.y + snap((Math.random() - 0.5) * s);
    const vx = Math.max(half, Math.min(Math.max(half, W - half), cx)), wx = W <= half * 2 ? W / 2 : vx;
    // 그리는 창은 방 전체 높이 그대로 두고, 늘릴 때 (cx, cy) 를 가운데로 당긴다
    const f = (c: number, z: number) => (z <= 1.0001 ? 0.5 : (c * z - 0.5) / (z - 1));
    this.camLook.copy(this.camPos);
    this.engine.look({ cx: wx, cy: -H / 2, eyeX: wx, eyeY: -H / 2 + 46, zoom: this.zoom, focusX: f((cx - wx) / (half * 2) + 0.5, this.zoom), focusY: f((-H / 2 - cy) / H + 0.5, this.zoom) });
    const kx = snap(wx); this.key.intensity = keyPower * 0.42 * (0.35 + 0.65 * this.lit);
    this.key.target.position.set(kx, -H * 0.72, -20); this.key.position.set(kx - 260, -H * 0.72 + 520, 470); this.key.target.updateMatrixWorld();
  }

  /** 조준선이 벽에 닿는 길이 (지형은 모두에게 보이는 정보) */
  private rayLen(x: number, y: number, ang: number, max = RAY_MAX) {
    const r = this.room!, cx = Math.cos(ang), cy = Math.sin(ang);
    for (let d = 0; d < max; d += 5) { const tx = Math.floor((x + cx * d) / TILE), ty = Math.floor((y + cy * d) / TILE); if (tx < 0 || ty < 0 || tx >= r.w || ty >= r.h) return d; const v = this.tiles[ty * r.w + tx]; if (v === 1 || v === 2) return d; }
    return max;
  }
}

/** 이 탄이 한 틱 동안 날아갈 길이 그 자리를 지나는가 */
function passes(q: SnapMsg['bullets'][number], x: number, y: number) {
  const dx = q.vx * TICK, dy = q.vy * TICK, k = Math.max(0, Math.min(1, ((x - q.x) * dx + (y - q.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x + dx * k - x, q.y + dy * k - y) < 12;
}
/** 가운데가 밝고 둥글게 옅어지는 점 */
function softDot() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}
