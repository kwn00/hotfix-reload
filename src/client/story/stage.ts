// 이야기 장면 진행: 컷마다 무대(방 하나, 또는 그려 둔 그림판)를 세워 게임 화면 그대로 그리고, 대사를 한 줄씩 넘긴다.
// 진짜 판은 건드리지 않는다: 새 상태에서 방 모양만 뽑아 만든 가짜 스냅샷을 그린다. 끝나면 화면을 원래대로 돌려놓는다 (다음 방은 부르는 쪽이 setRoom 으로 세운다).
import * as THREE from 'three';
import { enterRoom, newGame, TILE, type EnemyKind } from '../../shared/game.ts';
import { roomMsg, snapshot, type EnemyView, type RoomMsg, type SnapMsg } from '../../shared/protocol.ts';
import type { Scene3D } from '../scene.ts';
import type { ChatLine, Shot } from '../contracts.ts';
import { clamp, smooth } from '../gfx/chars/pose.ts';
import { Matte, RoomClock } from './matte.ts';
import { Npc } from './npc.ts';
import { SETS } from './sets.ts';

/** 화면(scene.ts)이 감춰 둔 것 가운데 장면에 필요한 것: 그 자리의 빛 · 세워 둔 적 치우기 · 경보 불빛 */
interface Inside {
  built: { group: THREE.Object3D; baker: { probe(x: number, y: number, z: number, lit: number, out: THREE.Vector3[]): void };
    dress: { mood: { rim: string; rimPower: number } } } | null;
  actors: Map<number, unknown>; drop(a: unknown): void; alarmLight: THREE.PointLight; player: { root: THREE.Object3D }; lit: number;
}
const rooms = new Map<number, { msg: RoomMsg; snap: SnapMsg }>();
function roomOf(n: number) {
  let r = rooms.get(n);
  if (!r) { const s = newGame(1); if (n) enterRoom(s, n);
    r = { msg: roomMsg(s), snap: { ...snapshot(s), enemies: [], mags: [], items: [], bullets: [], boss: null, prompt: null, events: [], flashes: [], impacts: [], log: [] } };
    rooms.set(n, r); }
  return r;
}
const mid = (tile: number) => (tile + 0.5) * TILE;

export class Stage {
  active = false;
  /** 지금 그림 속 화면에 보일 글. 한 줄씩 올라오거나(대사 없는 컷), 숫자가 차오르거나(… 99%), 시계가 도는 동안 바뀐다 */
  screen: string[] = [];
  /** 크게 보여 줄 벽시계 글자 (도는 벽시계가 있는 컷에서만). done = 다 돌았다 */
  clock: { text: string; done: boolean } | null = null;
  /** 이 이름의 컷에서는 open() 이 불릴 때까지 다음 컷으로 넘어가지 않는다 (프롤로그 4장에서 서버를 기다린다) · 넘기려다 막혔는가 */
  gate: string | null = null; stuck = false;
  private shots: Shot[] = []; private at = -1; private li = 0; private t = 0; private room = -1; private cast: { m: Npc; x: number; y: number; pose: string }[] = [];
  private matte: Matte | null = null; private wall: RoomClock;
  private base = { exposure: 1, sat: 1, gain: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3() }; private foeSeq = 0; private fade = 0.25;

  constructor(private scene: Scene3D, private on: { line(l: ChatLine | null, index: number): void; shot(s: Shot, index: number, total: number): void; end(): void }) {
    this.wall = new RoomClock(scene.scene); }
  private get in() { return this.scene as unknown as Inside; }
  /** 지금 컷 (없으면 null) */
  get shot(): Shot | null { return this.active ? this.shots[this.at] ?? null : null; }

  play(shots: Shot[]) {
    if (this.active) this.clear();
    this.shots = shots; this.room = -1; this.at = -1; this.stuck = false; this.active = shots.length > 0;
    if (this.active) this.cut(0); else this.on.end();
  }
  /** 다음 줄. 마지막 줄이면 다음 컷, 마지막 컷이면 끝 (글이 다 안 나왔으면 화면이 먼저 다 보여 주고 부른다) */
  next() {
    const s = this.shot; if (!s) return;
    if (this.li + 1 < s.lines.length) { this.li++; this.on.line(s.lines[this.li], this.li); return; }
    if (this.gate !== null && s.id === this.gate) { this.stuck = true; return; }
    this.on.line(null, -1); if (this.at + 1 < this.shots.length) this.cut(this.at + 1); else this.finish();
  }
  /** 기다리던 것이 왔다. 이미 넘기려고 했으면 바로 다음 컷으로 간다 */
  open() { this.gate = null; if (this.stuck) { this.stuck = false; this.next(); } }
  /** 모두 건너뛴다 */
  skip() { if (!this.active) return; this.on.line(null, -1); this.finish(); }

  private finish() { this.clear(); this.active = false; this.on.end(); }
  /** 무대를 치운다: 사람 · 그림판 · 카메라 · 색을 원래대로 */
  private clear() {
    const S = this.scene, I = this.in; for (const c of this.cast) { S.scene.remove(c.m.root); c.m.dispose(); } this.cast = [];
    if (this.matte) { S.scene.remove(this.matte.mesh); this.matte.dispose(); this.matte = null; }
    this.wall.hide(); if (I.built) I.built.group.visible = true; I.player.root.visible = true; I.alarmLight.intensity = 0; S.shot = null; this.screen = []; this.clock = null;
    this.grade(1); S.engine.u.uFade.value = 1;
  }
  /** 화면 전체를 덮은 그림판인가 (방 안에 붙인 그림은 아니다) */
  private get full() { return !!this.matte && !this.matte.def.at; }
  /** 색 보정을 이 방의 것으로 (k = 밝기 배수) */
  private grade(k: number) { const u = this.scene.engine.u, b = this.base; if (this.room < 0) return; u.uExposure.value = b.exposure * k; u.uSat.value = b.sat;
    u.uGain.value.copy(b.gain); u.uLift.value.copy(b.lift); }

  private cut(i: number) {
    const s = this.shots[i], old = this.shots[this.at], S = this.scene, I = this.in, u = S.engine.u, same = !!old && old.room === s.room && old.set === s.set && this.room >= 0;
    this.clear(); this.at = i; this.li = 0; this.t = 0; this.fade = same ? 0 : 0.28;
    if (this.room !== s.room) { S.setRoom(roomOf(s.room).msg); this.room = s.room;
      this.base = { exposure: u.uExposure.value, sat: u.uSat.value, gain: u.uGain.value.clone(), lift: u.uLift.value.clone() }; }
    else { for (const a of I.actors.values()) I.drop(a); I.actors.clear(); }
    I.lit = s.lights ?? !roomOf(s.room).msg.dark ? 1 : 0; this.foeSeq += 100;
    const def = s.set ? SETS[s.set] : undefined;
    if (def) {
      this.matte = new Matte(def); const m = this.matte.mesh, a = def.at; S.scene.add(m);
      if (a) m.position.set(a.x, -352 + a.up + (m.geometry as THREE.PlaneGeometry).parameters.height / 2, a.z);
      else { m.position.set(mid(s.cam.x), -((s.cam.row ?? 8.5) + 0.5) * TILE, 90); if (I.built) I.built.group.visible = false; I.player.root.visible = false; }
    }
    for (const c of s.cast ?? []) { const m = new Npc(c.id, c.pose ?? 'stand', c.face ?? 1);
      this.cast.push({ m, x: mid(c.x), y: ((c.row ?? 10) + 1) * TILE, pose: c.pose ?? 'stand' }); S.scene.add(m.root); }
    this.live(s); this.on.shot(s, i, this.shots.length); this.on.line(s.lines[0] ?? null, s.lines.length ? 0 : -1);
  }

  /** 그림 속 화면의 글 · 도는 시계 */
  private live(s: Shot) {
    const all = s.screen ?? [], q = clamp((this.t - 0.6) / (s.fx === 'rewind' ? 2.2 : 1.2), 0, 1); this.clock = s.clock ? { text: s.clock(q), done: q >= 1 } : null;
    const n = s.lines.length ? all.length : Math.min(all.length, 1 + Math.floor(this.t / 0.9)), up = Math.min(99, Math.floor(99 * smooth(this.t / 1.8)));
    this.screen = all.slice(0, n)
      .map((l, i) => (this.clock && !this.clock.done && i === 0 && l.startsWith('벽시계') ? `벽시계 · ${this.clock.text}` : l.replace(/… 99%$/, `… ${up}%`)));
  }

  /** 매 프레임: 무대를 그린다 (scene.draw 까지 부른다) */
  frame(dt: number, now: number) {
    const s = this.shot; if (!s) return;
    this.t += dt; const S = this.scene, I = this.in, u = S.engine.u, r = roomOf(s.room), k = smooth(this.t / s.time), a = s.cam, b = a.to ?? a, row = a.row ?? 5.5,
      dark = this.effects(s);
    S.shot = { x: mid(a.x + (b.x - a.x) * k), y: mid(row + ((b.row ?? row) - row) * k), zoom: a.zoom * (b.zoom / a.zoom) ** k, cut: true };
    const h = s.hero, face = h?.face ?? 1, x = h ? mid(h.x) + (h.walk ?? 0) * Math.min(this.t, s.time) : -4000, y = ((h?.row ?? 10) + 1) * TILE,
      aim = h?.aim ?? (face > 0 ? 0.5 : Math.PI - 0.5);
    const snap: SnapMsg = { ...r.snap, p: { ...r.snap.p, x, y, ground: true, crouch: !!h?.crouch, face, hp: 2, hurt: false }, aim, lights: (s.lights ?? r.snap.lights) && !dark,
      slowmo: s.fx === 'rewind' && !this.full && this.t > 0.6 && this.t < 2.8, enemies: (s.foes ?? []).map((f, i) => this.foe(f, i)) };
    if (s.fx === 'blackout') I.lit = snap.lights ? 1 : 0;
    for (const c of this.cast) {
      const m = c.m, q = m.mat.u, set = this.full ? this.matte!.def : null; m.frame(this.t, c.pose);
      m.root.position.set(Math.round(c.x / (4 / 3)) * (4 / 3), -c.y, this.full ? 100 : c.pose === 'chair' || c.pose === 'back' ? 26 : 6); // 뒷모습은 책상 앞에 선다
      if (set) { set.cube.forEach((v, i) => q.uCube.value[i].set(...v)); q.uRim.value.set(set.rim); }
      else if (I.built) { const w = I.built.dress.mood; I.built.baker.probe(c.x, -c.y + 34, 0, I.lit, q.uCube.value);
        q.uRim.value.set(w.rim).multiplyScalar(w.rimPower * (0.4 + 0.6 * I.lit)); }
    }
    this.matte?.frame(this.t, k); this.live(s); if (this.clock) this.wall.show(this.room, this.clock.text);
    u.uFade.value = this.fade > 0 ? clamp(this.t / this.fade, 0, 1) : 1;
    S.draw(null, snap, 1, aim, dt, now); I.player.root.visible = !this.full;
  }
  private foe(f: NonNullable<Shot['foes']>[number], i: number): EnemyView {
    const fly = f.kind === 'drone', vent = f.phase === 'vent';
    return { id: 1e6 + this.foeSeq + i, kind: f.kind as EnemyKind, x: mid(f.x), y: ((f.row ?? 10) + (fly ? 0.8 : 1)) * TILE, dir: f.face ?? -1, aim: f.aim ?? null,
      grabbed: false, seen: true, vuln: f.kind !== 'monolith' || vent, fade: 1, hp: 1, alert: f.aim !== undefined, phase: (f.phase ?? '') as EnemyView['phase'], wind: 0,
      left: 0 };
  }
  /** 화면 효과. 불이 나간 순간이면 true */
  private effects(s: Shot): boolean {
    const t = this.t, S = this.scene, I = this.in, u = S.engine.u, L = I.alarmLight, cy = -mid((s.cam.row ?? 5.5) - 2);
    if (this.full) { u.uExposure.value = 1; u.uSat.value = 1.06; u.uGain.value.set(1, 1, 1); u.uLift.value.set(0, 0, 0.004); } else this.grade(1);
    const red = (power: number) => { L.position.set(mid(s.cam.x), cy, 60); L.intensity = power; };
    if (s.fx === 'flash') u.uExposure.value *= 1 + 7 * Math.max(0, 1 - t / 0.35);
    if (s.fx === 'alarm') red(Math.floor(t * 2.6) % 2 ? 90 : 620);
    if (s.fx === 'sunrise') { const k = smooth(t / (s.time + 1)); u.uExposure.value *= 0.62 + 0.5 * k; u.uGain.value.multiply(new THREE.Vector3(1 + 0.1 * k, 1, 1 - 0.1 * k)); }
    if (s.fx === 'blackout') { // 깜빡, 깜빡, 꺼짐. 그 뒤 붉은 비상등이 한 번 돈다
      const off = t > 0.5 && !(t > 0.62 && t < 0.72) && !(t > 0.86 && t < 0.9); if (off) u.uExposure.value *= t > 1.5 ? 0.42 : 0.2;
      if (t > 1.5) red(760 * Math.max(0, Math.sin(Math.min(1, (t - 1.5) / 1.3) * Math.PI))); return off;
    }
    return false;
  }
}
