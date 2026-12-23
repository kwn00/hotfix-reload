// 소리 신호: 이전 · 지금 스냅샷과 사건을 견줘 "무슨 소리를 어디서 얼마나 크게" 를 정한다. 소리를 내지는 않는다 (node 로 시험한다).
// 사건이 없는 것(발소리 · 착지 · 조준 예고 · 보스 단계)은 스냅샷의 변화로 안다.
// 남은 탄 수는 보지도 넘기지도 않는다: 화면에 보이는 것(슬라이드 멈춤 · 걸림)으로만 소리가 달라진다.
import type { AudioFrame } from '../contracts.ts';
import type { EnemyView, RoomMsg, SnapMsg } from '../../shared/protocol.ts';
import { ENEMY, SLOWMO, type EnemyKind } from '../../shared/game.ts';
import { TILE } from '../../shared/level.ts';
import type { SoundId, Space } from './synth.ts';

/** gun = 내 총(묻히지 않게 따로 간다) · foe = 적 · body = 내 몸 · prop = 물건 · ui = 버튼 */
export type Bus = 'gun' | 'foe' | 'body' | 'prop' | 'ui';
export interface Cue {
  sound: SoundId; bus: Bus; gain: number; pan: number;
  /** 지금부터 몇 초 뒤 · 이보다 높은 소리는 거른다(Hz, 0 = 거르지 않음) · 재생 속도 */
  delay: number; lowpass: number; rate: number;
  /** 소리가 너무 많으면 작은 것부터 버린다 */
  prio: number;
  /** 도중에 끊을 수 있는 소리의 이름표 */
  tag?: string;
  /** 변형을 골라야 할 때 (없으면 아무거나) */
  variant?: number;
}
export interface Hum { gain: number; pan: number; muffled: boolean }
export interface Sounds {
  cues: Cue[];
  /** 이 이름표의 소리를 바로 끊는다 */
  stops: string[];
  /** 떠 있는 드론의 웅웅거림 (가장 가까운 것 하나) */
  drone: Hum | null;
  /** 음악을 살짝 눌러 두어야 하는가 (경보가 우는 동안) */
  siren: boolean;
}

// ---------- 방 → 바닥 · 울림 · 환경 ----------
export type Surface = 'Carpet' | 'Hard' | 'Metal' | 'Gravel';
const PANTRY = 0, CONTROL = 7, STAIR = 11;
type Place = Pick<RoomMsg, 'room' | 'theme'>;
export const surfaceOf = (r: Place | null): Surface =>
  (!r ? 'Hard' : r.theme === 'roof' ? 'Gravel' : r.theme === 'server' ? 'Metal' : r.room === PANTRY || r.room === STAIR ? 'Hard' : 'Carpet');
export const spaceOf = (r: Place | null): Space => (!r ? 'office' : r.theme === 'roof' ? 'roof' : r.theme === 'server' ? 'server' : r.room === STAIR ? 'stair' : 'office');
export type Ambient = 'night' | 'pantry' | 'office' | 'dark' | 'server' | 'control' | 'stair' | 'roof';
export const ambientOf = (r: Pick<RoomMsg, 'room' | 'theme' | 'dark'> | null): Ambient =>
  (!r ? 'night' : r.theme === 'roof' || r.theme === 'server' ? r.theme
    : r.room === PANTRY ? 'pantry' : r.room === CONTROL ? 'control' : r.room === STAIR ? 'stair' : r.dark ? 'dark' : 'office');

// ---------- 크기 · 자리 ----------
export const MUFFLE = 1400;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 듣는 사람(주인공)에서 본 좌우 · 거리에 따른 크기 */
export function place(p: { x: number; y: number }, x: number, y: number) {
  const dx = x - p.x, d = Math.sqrt(dx * dx + (y - p.y) * (y - p.y));
  return { pan: clamp(dx / 520, -0.85, 0.85), gain: 1 / (1 + (d / 380) ** 1.6) };
}

/** 적마다 쏘는 소리 · 쓰러지는 소리 · 크기 */
const SHOT: Record<EnemyKind, readonly [SoundId, number]> = {
  bug: ['bugShot', 0.9], npe: ['npeShot', 0.85], conflict: ['spreadShot', 0.75], debt: ['debtShot', 0.9], legacy: ['legacyShot', 0.9], qa: ['qaShot', 1], drone: ['droneShot', 0.8],
  merge: ['spreadShot', 1], monolith: ['coreShot', 1], monday: ['mondayShot', 1],
};
const DOWN: Record<EnemyKind, SoundId> = {
  bug: 'killSmall', npe: 'killSmall', conflict: 'killBig', debt: 'killBig', legacy: 'killBig', qa: 'killSmall', drone: 'killDrone',
  merge: 'killBig', monolith: 'killBig', monday: 'killBig',
};
const HEAVY = new Set<EnemyKind>(['debt', 'legacy', 'merge']);

// 총의 시간 (rig.ts CYCLE 과 같다): 반동으로 물러남 · 돌아옴, 손으로 당김 · 잡음. 멈춤쇠에 걸릴 때 · 덜 닫힐 때는 갈 길이 짧아 일찍 닿는다
const CYCLE = { back: 0.045, fwd: 0.08, pull: 0.09, hold: 0.12 };
export const GUN_AT = {
  back: CYCLE.back, fwd: CYCLE.back + CYCLE.fwd, lock: CYCLE.back + CYCLE.fwd * Math.sqrt(2 / 11), jam: CYCLE.back + CYCLE.fwd * Math.sqrt(7 / 11),
  pulled: CYCLE.pull, rackFwd: CYCLE.pull + CYCLE.hold + CYCLE.fwd, rackLock: CYCLE.pull + CYCLE.hold + CYCLE.fwd * Math.sqrt(2 / 11),
};
/** 예고음은 쏘기 이만큼(초) 전에 울린다: 조준선이 하얗게 깜빡이기 시작하는 때(gfx/aim.ts 의 LAST_CALL)와 같다 */
export const TELL_LEAD = 0.5;
/** 경보 간격: 남은 시간이 줄수록 촘촘하다 (남은 시간 → 다음 소리까지, 초) */
export const sirenGap = (left: number) => 0.13 + 0.15 * clamp(left / 3, 0, 1);

interface Seen { kind: EnemyKind; x: number; y: number; hp: number; alert: boolean; phase: string; aiming: boolean; told: boolean; walked: number }
const seen = (e: EnemyView): Seen => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, alert: e.alert, phase: e.phase, aiming: false, told: false, walked: 0 });

/** 매 프레임 update() 를 부른다. 같은 스냅샷을 여러 번 보여 주어도 소리가 겹치지 않는다 (스스로 지난 모습을 기억한다) */
export class CueTracker {
  private room = -1;
  private foes = new Map<number, Seen>();
  private bullets = new Map<number, number>();
  private p: SnapMsg['p'] | null = null;
  private dead = false; private slow = false; private broken = 0;
  private impacts: unknown = null;
  private walked = 0; private still = 0; private vy = 0; private sirenNext = -1; private sirenHigh = 0; private heartT = 0; private spotT = 0;
  private out: Cue[] = []; private stops: string[] = [];

  reset() { this.room = -1; this.p = null; this.foes.clear(); this.bullets.clear(); this.dead = this.slow = false; this.walked = 0; this.sirenNext = -1; this.heartT = 0; }

  private say(sound: SoundId, bus: Bus, gain: number, prio: number, o: Partial<Cue> = {}) {
    this.out.push({ sound, bus, gain, prio, pan: 0, delay: 0, lowpass: 0, rate: 1, ...o });
  }
  /** 자리가 있는 소리: 좌우 · 거리 · 벽 너머면 먹먹하게 */
  private from(s: SnapMsg, at: { x: number; y: number }, seen: boolean, sound: SoundId, bus: Bus, gain: number, prio: number, o: Partial<Cue> = {}) {
    const q = place(s.p, at.x, at.y);
    this.say(sound, bus, gain * q.gain * (seen ? 1 : 0.8), prio, { pan: q.pan, lowpass: seen ? 0 : MUFFLE, ...o });
  }

  update(f: AudioFrame): Sounds {
    this.out = []; this.stops = [];
    const { s, room } = f, live = f.mode === 'play' || f.mode === 'practice';
    if (!s || f.mode === 'title') { if (this.p) this.reset(); return { cues: this.out, stops: this.stops, drone: null, siren: false }; }
    // 방이 바뀌었거나 다시 시작했으면 지난 모습과 견주지 않는다
    const back = this.dead && !s.dead;
    const fresh = !this.p || this.room !== s.room || back;
    if (fresh) {
      this.stopAll(); this.foes.clear(); this.bullets.clear(); this.p = null; this.walked = 0; this.sirenNext = -1; this.impacts = s.impacts;
      this.broken = s.broken.length; this.vy = 0;
      if (back && live) this.say('restore', 'body', 0.8, 6);
    }
    const world = s.slowmo ? SLOWMO.world : 1, slowRate = s.slowmo ? 0.6 : 1;
    this.events(f, s, room, slowRate);
    this.body(f, s, room, live);
    if (live) { this.enemies(f, s, world, slowRate); this.near(s); this.siren(s, world, slowRate); this.state(f, s); }
    else this.note(s);
    this.room = s.room; this.p = { ...s.p }; this.dead = s.dead; this.slow = s.slowmo; this.broken = s.broken.length; this.impacts = s.impacts;
    return { cues: this.out, stops: this.stops, drone: live && !s.dead ? this.hum(s) : null, siren: this.sirenNext >= 0 };
  }

  private stopAll() { for (const id of this.foes.keys()) this.stops.push(`aim${id}`); if (this.sirenNext >= 0) this.stops.push('siren'); this.stops.push('charge'); }

  // ---------- 사건 ----------
  private events(f: AudioFrame, s: SnapMsg, room: RoomMsg | null, rate: number) {
    // 슬로모션이면 총도 주인공처럼 느리게 움직인다 (rig.ts 와 같다)
    const k = s.slowmo ? 1 / SLOWMO.player : 1, own = s.slowmo ? 0.85 : 1, locks = f.events.includes('slide-lock');
    const gun = (id: SoundId, gain: number, delay = 0, prio = 8) => this.say(id, 'gun', gain, prio, { delay: delay * k, rate: own });
    const hands = (id: SoundId, gain: number, delay = 0) => this.say(id, 'body', gain, 6, { delay: delay * k, rate: own });
    const hard = surfaceOf(room) !== 'Carpet';
    const gone = this.gone(s);
    let shots = 0, foeShots = 0, glass = 0;
    for (const e of f.events) switch (e) {
      case 'fire': case 'jam': {
        const t = shots++ * 0.14, jam = e === 'jam';
        this.say('shot', 'gun', 1, 10, { delay: t * k, rate: s.slowmo ? 0.88 : 1 });
        gun('slideBack', 0.42, t + GUN_AT.back);
        if (jam) gun('slideJam', 0.7, t + GUN_AT.jam); else if (locks) gun('slideLock', 0.62, t + GUN_AT.lock); else gun('slideFwd', 0.5, t + GUN_AT.fwd);
        if (!jam) this.say(hard ? 'casing' : 'casingSoft', 'prop', 0.5, 1, { delay: (t + GUN_AT.back + 0.46) * k, rate: own, pan: -0.12 * s.p.face });
        break;
      }
      case 'dry': case 'jammed': gun('dry', 0.75); break;
      case 'slide-open': gun('dry', 0.38); break;
      case 'eject': gun('magOut', 0.8); this.say('magDrop', 'prop', hard ? 0.6 : 0.4, 3, { delay: 0.28 * k, rate: own, lowpass: hard ? 0 : 1800 }); break;
      case 'insert': gun('magIn', 0.8); break;
      case 'rack': case 'rack-waste': case 'unjam':
        if (e === 'unjam') gun('rackScrape', 0.6);
        gun('rackBack', 0.8);
        if (locks) gun('slideLock', 0.8, GUN_AT.rackLock); else gun('slideFwd', 0.85, GUN_AT.rackFwd);
        if (e === 'rack-waste') this.say('round', 'prop', hard ? 0.7 : 0.45, 3, { delay: (GUN_AT.pulled + 0.42) * k, rate: own, lowpass: hard ? 0 : 2200 });
        if (e === 'unjam') this.say(hard ? 'casing' : 'casingSoft', 'prop', 0.6, 2, { delay: (GUN_AT.pulled + 0.42) * k, rate: own });
        break;
      case 'grab': hands('magGrab', 0.85); break;
      case 'stow': this.say('magGrab', 'body', 0.75, 6, { rate: own * 0.88 }); break;
      case 'hand-full': case 'empty-slot': case 'no-slot': case 'no-mag': case 'no-grip': case 'mag-in': hands('pat', 0.7); break;
      case 'pickup': hands('pickup', 0.8); break;
      case 'hit': this.say('hurt', 'body', 1, 10); break;
      case 'dead': this.say('dead', 'ui', 1, 10); this.stopAll(); break;
      case 'takedown': this.say('takedown', 'body', 0.95, 9, { rate: own }); break;
      case 'kill': {
        // 보스가 쓰러지는 소리는 boss-down 이 낸다
        const g = f.events.includes('boss-down') ? null : gone.shift();
        if (g) this.from(s, g, true, DOWN[g.kind], 'foe', 1, 7, { rate }); else if (g === undefined) this.say('killSmall', 'foe', 0.7, 7, { rate });
        break;
      }
      case 'boss-down': { const g = gone.find(x => ENEMY[x.kind].boss); this.say('bossDown', 'foe', 1, 10, { pan: g ? place(s.p, g.x, g.y).pan * 0.6 : 0 }); break; }
      case 'enemy-fire': this.foeShot(s, foeShots++, rate); break;
      case 'ricochet': this.at(s, s.impacts, 'ricochet', 'prop', 0.8, 5, rate); break;
      case 'glass': {
        const i = s.broken[this.broken + glass++], w = room?.w ?? 0;
        const at = i !== undefined && w ? { x: (i % w + 0.5) * TILE, y: (Math.floor(i / w) + 0.5) * TILE } : s.impacts[0] ?? s.p;
        this.from(s, at, true, 'glass', 'prop', 1, 5, { rate, delay: glass * 0.012 }); break;
      }
      case 'heal': hands('coffee', 0.5); break;
      case 'switch': this.say(s.lights ? 'switchOn' : 'switchOff', 'prop', 0.9, 6); break;
      case 'siren-off': this.at(s, s.sirens.filter(a => !a.alive), 'sirenOff', 'prop', 1.1, 8, rate); this.stops.push('siren'); this.sirenNext = -1; break;
      case 'reinforce': this.say('reinforce', 'foe', 0.9, 8); break;
      case 'locked': this.say('locked', 'prop', 0.75, 6); break;
      case 'door': this.say('door', 'prop', 0.8, 8); break;
      case 'warp': { const b = s.enemies.find(x => x.kind === 'monday'); if (b) this.from(s, b, true, 'warpOut', 'foe', 1, 8, { rate }); break; }
      case 'summon': {
        const n = s.enemies.reduce<EnemyView | null>((a, x) => (!this.foes.has(x.id) && (!a || x.id > a.id) ? x : a), null);
        if (n) this.from(s, n, true, 'summon', 'foe', 0.9, 7, { rate }); else this.say('summon', 'foe', 0.5, 7, { rate }); break;
      }
      default: break;
    }
    // 벽 · 책상에 박힌 탄 (유리 · 튕김 · 적에게 맞은 자리는 이미 소리가 있다)
    if (s.impacts !== this.impacts) {
      let n = 0;
      for (const i of s.impacts) if (n < 3 && this.wall(room, i)) this.from(s, i, true, 'impact', 'prop', 0.8, 1, { rate, delay: n++ * 0.01 });
    }
  }
  /** 막힌 칸 안이나 바로 곁인가 (탄은 벽 안으로 조금 들어가 멈춘다) */
  private wall(room: RoomMsg | null, i: { x: number; y: number }) {
    if (!room) return false;
    const t = room.tiles[Math.floor(i.y / TILE) * room.w + Math.floor(i.x / TILE)];
    return t === '1' || t === '2';
  }
  /** 목록에서 주인공에게 가장 가까운 자리에서 소리를 낸다 (자리를 모르면 가운데) */
  private at(s: SnapMsg, list: readonly { x: number; y: number }[], sound: SoundId, bus: Bus, gain: number, prio: number, rate: number) {
    const i = list.reduce<{ x: number; y: number } | null>((a, b) => (!a || Math.abs(b.x - s.p.x) < Math.abs(a.x - s.p.x) ? b : a), null);
    if (i) this.from(s, i, true, sound, bus, gain, prio, { rate }); else this.say(sound, bus, gain * 0.6, prio, { rate });
  }
  /** 지난번에는 있었는데 이번에 없는 적 (쓰러졌거나 사라졌다). 가까운 것부터 */
  private gone(s: SnapMsg): Seen[] {
    const now = new Set(s.enemies.map(e => e.id));
    return [...this.foes].filter(([id]) => !now.has(id)).map(([, v]) => v).sort((a, b) => Math.abs(a.x - s.p.x) - Math.abs(b.x - s.p.x));
  }
  /** 적의 총소리: 총구 화염이 있으면 그 자리의 적, 없으면 쏘는 중인 가장 가까운 적 */
  private foeShot(s: SnapMsg, n: number, rate: number) {
    const flash = s.flashes.filter(x => x.enemy)[n];
    const far = (e: EnemyView, x: number, y: number) => Math.abs(e.x - x) + Math.abs(e.y - 40 - y);
    const near = (l: readonly EnemyView[], x: number, y: number) => l.reduce<EnemyView | null>((a, e) => (!a || far(e, x, y) < far(a, x, y) ? e : a), null);
    const e = flash ? near(s.enemies, flash.x, flash.y) : near(s.enemies.filter(q => q.wind >= 1), s.p.x, s.p.y) ?? near(s.enemies, s.p.x, s.p.y);
    const [sound, g] = SHOT[e?.kind ?? 'bug'];
    this.from(s, flash ?? e ?? s.p, e?.seen ?? true, sound, 'foe', g, 7, { rate, delay: n * 0.03 });
  }

  // ---------- 몸 ----------
  private body(f: AudioFrame, s: SnapMsg, room: RoomMsg | null, live: boolean) {
    const p = s.p, q = this.p;
    if (!q || s.dead || !(live || f.mode === 'scene')) return;
    const dx = Math.abs(p.x - q.x), surf = surfaceOf(room);
    if (p.ground && dx < 60) {
      this.walked += dx;
      // 숙이면 살금살금 (작고 잦다)
      const stride = p.crouch ? 26 : 42;
      if (this.walked >= stride) { this.walked %= stride; this.say(`step${surf}`, 'body', p.crouch ? 0.32 : 0.8, 2, { rate: s.slowmo ? 0.8 : 1 }); }
      // 0.15초 넘게 서 있으면 다음 첫걸음이 금방 난다 (틱 사이의 프레임은 움직임이 0 이므로 시간으로 잰다)
      this.still = dx < 0.01 ? this.still + f.dt : 0;
      if (this.still > 0.15) this.walked = stride * 0.6;
    }
    if (p.ground && !q.ground && this.vy > 300) {
      const g = clamp(this.vy / 1000, 0.3, 1); this.walked = 0;
      this.say('land', 'body', g, 4); this.say(`step${surf}`, 'body', g, 3, { delay: 0.012 });
    }
    if (!p.ground && q.ground && p.vy < -300) this.say('jump', 'body', 0.6, 3, { rate: s.slowmo ? 0.8 : 1 });
    if (!p.ground) this.vy = p.vy;
    if (p.melee && !q.melee) this.say('grapple', 'body', 0.8, 6, { rate: s.slowmo ? 0.8 : 1 });
  }

  // ---------- 적의 변화 ----------
  /** 소리를 내지 않는 동안(멈춤 · 카드 · 다시 보기의 4배속 · 방 옮기기): 지금 모습만 적어 둔다. 적지 않으면 다시 들리는 순간 그사이의 일이 한꺼번에 소리로 난다 */
  private note(s: SnapMsg) {
    this.foes = new Map(s.enemies.map(e => { const was = this.foes.get(e.id); return [e.id, was ? { ...was, x: e.x, y: e.y, hp: e.hp, alert: e.alert, phase: e.phase } : seen(e)]; }));
    this.bullets.clear(); if (this.sirenNext < 0) return;
    const left = s.dead ? [] : s.sirens.filter(a => a.alive && a.t >= 0).map(a => a.t); if (left.length) this.sirenNext = Math.min(this.sirenNext, ...left); else { this.stops.push('siren'); this.sirenNext = -1; }
  }
  private enemies(f: AudioFrame, s: SnapMsg, world: number, rate: number) {
    this.spotT = Math.max(0, this.spotT - f.dt);
    const next = new Map<number, Seen>();
    for (const e of s.enemies) {
      const was = this.foes.get(e.id), d = ENEMY[e.kind], q = was ? { ...was } : seen(e);
      if (was) {
        if (e.hp < was.hp) this.from(s, { x: e.x, y: e.y - d.h * 0.6 }, true, 'foeHit', 'foe', 1, 6, { rate });
        // 들켰다: 여럿이 한꺼번에 알아채도 한 번만
        if (e.alert && !was.alert && !d.boss && this.spotT <= 0) { this.from(s, e, e.seen, 'spot', 'foe', 0.65, 6, { rate }); this.spotT = 0.4; }
        // 무거운 적의 발소리
        q.walked += Math.abs(e.x - was.x);
        if (HEAVY.has(e.kind) && q.walked > 34) { q.walked = 0; this.from(s, e, e.seen, 'foeStep', 'foe', 0.55, 2, { rate }); }
        if (e.phase !== was.phase) this.phase(s, e, rate);
      }
      this.aim(s, e, q, d.telegraph, world, rate);
      q.x = e.x; q.y = e.y; q.hp = e.hp; q.alert = e.alert; q.phase = e.phase;
      next.set(e.id, q);
    }
    for (const [id, v] of this.foes) if (!next.has(id) && v.aiming) this.stops.push(`aim${id}`);
    this.foes = next;
  }
  /** 조준: 저격수는 조준하는 내내 가늘게, 누구든 쏘기 0.5초 전(조준선이 하얗게 깜빡이는 때)에 또렷하게 알린다 (눈으로 못 본 적을 피할 수 있게) */
  private aim(s: SnapMsg, e: EnemyView, q: Seen, telegraph: number, world: number, rate: number) {
    const aiming = e.aim !== null && e.wind < 1, tag = `aim${e.id}`;
    if (!aiming) { if (q.aiming && e.wind < 1) this.stops.push(tag); q.aiming = false; q.told = false; return; }
    const left = (1 - e.wind) * telegraph;
    if (!q.aiming && e.kind === 'qa' && left > 0.6) this.from(s, e, e.seen, 'qaAim', 'foe', 0.8, 8,
      { tag, rate: clamp(1.6 / (left / world), 0.3, 1.1), lowpass: e.seen ? 0 : 2600 });
    q.aiming = true;
        if (!q.told && e.kind !== 'monolith' && left <= TELL_LEAD + 0.05 * world) {
      q.told = true; this.from(s, e, e.seen, 'aimTell', 'foe', 0.9, 9, { tag, rate, delay: Math.max(0, (left - TELL_LEAD) / world), lowpass: e.seen ? 0 : 3200 });
    }
  }
  private phase(s: SnapMsg, e: EnemyView, rate: number) {
    if (e.kind === 'monolith') {
      if (e.phase === 'charge') this.from(s, e, true, 'charge', 'foe', 1.1, 9, { rate, tag: 'charge' });
      else if (e.phase === 'vent') this.from(s, e, true, 'ventOpen', 'foe', 1.1, 9, { rate });
      else if (e.phase === 'cool') this.from(s, e, true, 'ventClose', 'foe', 1, 8, { rate });
    } else if (e.kind === 'monday' && e.phase === 'appear') this.from(s, e, true, 'warpIn', 'foe', 1, 8, { rate });
  }
  private hum(s: SnapMsg): Hum | null {
    let best: Hum | null = null;
    for (const e of s.enemies) if (e.kind === 'drone') { const q = place(s.p, e.x, e.y); if (!best || q.gain > best.gain) best = { gain: q.gain, pan: q.pan, muffled: !e.seen }; }
    return best;
  }
  /** 적의 탄이 머리 옆을 스치고 지나감 */
  private near(s: SnapMsg) {
    const next = new Map<number, number>(); let n = 0;
    for (const b of s.bullets) if (b.enemy) {
      const dx = b.x - s.p.x, was = this.bullets.get(b.id);
      if (was !== undefined && was * dx < 0 && n < 2 && Math.abs(b.y - (s.p.y - 40)) < 70 && !s.p.hurt) this.say('whiz', 'prop', 0.55, 4,
        { pan: clamp(dx / 120, -0.6, 0.6), rate: s.slowmo ? 0.6 : 1, delay: n++ * 0.03 });
      next.set(b.id, dx);
    }
    this.bullets = next;
  }

  // ---------- 경보 · 심장 · 집중 ----------
  /** 경보음은 남은 시간을 따라간다: 줄수록 촘촘하고, 부서지거나 시간이 다 되면 바로 끊긴다 */
  private siren(s: SnapMsg, world: number, rate: number) {
    const a = s.sirens.reduce<SnapMsg['sirens'][number] | null>((m, x) => (x.alive && x.t >= 0 && (!m || x.t < m.t) ? x : m), null);
    if (!a || s.dead) { if (this.sirenNext >= 0) { this.stops.push('siren'); this.sirenNext = -1; } return; }
    if (this.sirenNext < 0) { this.sirenNext = a.t; this.sirenHigh = 0; }
    // 다음 소리까지 0.05초 안이면 예약한다 (프레임이 고르지 않아도 박자가 맞게)
    while (this.sirenNext > 0 && a.t - this.sirenNext <= 0.05 * world) {
      this.from(s, a, true, 'siren', 'prop', 0.62, 8, { tag: 'siren', variant: this.sirenHigh, rate, delay: Math.max(0, (a.t - this.sirenNext) / world) });
      this.sirenHigh ^= 1; this.sirenNext = Math.max(0, this.sirenNext - sirenGap(this.sirenNext));
    }
  }
  private state(f: AudioFrame, s: SnapMsg) {
    if (s.slowmo && !this.slow) this.say('slowIn', 'ui', 0.9, 7);
    if (!s.slowmo && this.slow && !s.dead) { this.say('slowOut', 'ui', 0.8, 7); if (s.meter < 0.02) this.say('focusOut', 'ui', 0.8, 7); }
    // 심장: 체력이 한 칸 남았거나 집중하는 동안. 집중이 바닥나 가면 빨라진다
    const low = s.p.hp <= 1 && !s.dead;
    if (!low && !s.slowmo || s.dead) { this.heartT = 0.25; return; }
    this.heartT -= f.dt;
    if (this.heartT <= 0) { this.heartT += 60 / (s.slowmo && s.meter < 0.2 ? 92 : low ? 76 : 58); this.say('heart', 'ui', s.slowmo ? 0.6 : 0.4, 5); }
  }
}
