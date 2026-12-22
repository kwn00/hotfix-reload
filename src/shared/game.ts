// 사이드뷰 시뮬레이션. 서버만 이것을 돌린다 (화면은 결과만 받는다).
// 좌표: x 오른쪽, y 아래. 사람의 (x, y) 는 발 가운데.
import { Gun, GunEvent, newGun, cloneGun, tick as gunTick, fire, eject, insert, rack, grab, stow, pickupMag } from './gun.ts';
import { ROOMS, TILE, parseRoom, Parsed, EnemyKind, BossKind, T_WALL, T_DESK, T_DOOR, T_GLASS, T_EMPTY } from './level.ts';
// 브라우저에서 돈 판을 서버가 다시 돌려 똑같은 결과를 얻어야 하므로 Math.sin 등 대신 결정적 수학을 쓴다
import { dsin, dcos, datan2, dhypot } from './dmath.ts';

export { TILE };
export type { EnemyKind };
export const TICK = 1 / 30;

export const PLAYER = { w: 18, stand: 56, crouch: 30, speed: 150, crouchSpeed: 70, jump: 600, hp: 2, invuln: 0.8 };
export const GRAVITY = 1800;
export const SLOWMO = { world: 0.3, player: 0.6, drain: 0.3, regen: 0.06, killBonus: 0.15 };
export const AUTO_AIM = 0.12;      // 이 각도(라디안) 안의 보이는 적에게 탄이 붙는다
export const MELEE = { reach: 40, time: 0.4 };
export const CHECK_TIME = 0.6;
export const RESPAWN_TIME = 1.4;
/** 탄에 맞은 적이 쏜 사람 쪽으로 다가오는 시간 (초) */
export const HUNT_TIME = 6;
/** 쫓아올 때의 걸음은 평소보다 빠르다 */
const HUNT_SPEED = 1.7;
export const PLAYER_BULLET = 2600, ENEMY_BULLET = 460;

export interface EnemyDef {
  label: string; hp: number; speed: number; w: number; h: number; telegraph: number; cd: number; shots: number; burstGap: number; pellets: number; spread: number; range: number;
  /** 앞쪽 방탄: 마주 보고 쏜 탄은 튕긴다 (뒤 · 위에서 쏘거나 근접 제압) */
  armored?: boolean;
  /** 돌아서는 데 걸리는 시간 (레거시 코드: 뒤로 돌아가면 한동안 쏘지 못한다) */
  turnDelay?: number;
  /** 날아다닌다 (중력 없음) */
  flying?: boolean;
  /** 보스: 근접 제압이 안 되고, 체력 막대가 보인다 */
  boss?: boolean;
  /** 이 적의 탄 속도 (없으면 ENEMY_BULLET) */
  bulletSpeed?: number;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  bug:      { label: '버그',                  hp: 1, speed: 45, w: 20, h: 50, telegraph: 0.8, cd: 1.6, shots: 1, burstGap: 0,    pellets: 1, spread: 0.04, range: 560 },
  npe:      { label: 'NullPointerException', hp: 1, speed: 90, w: 18, h: 46, telegraph: 0.6, cd: 2.0, shots: 3, burstGap: 0.12, pellets: 1, spread: 0.08, range: 560 },
  conflict: { label: 'Merge Conflict',       hp: 2, speed: 35, w: 24, h: 54, telegraph: 0.9, cd: 2.2, shots: 1, burstGap: 0,    pellets: 5, spread: 0.3,  range: 340 },
  debt:     { label: '기술 부채',              hp: 3, speed: 22, w: 28, h: 58, telegraph: 1.0, cd: 1.4, shots: 1, burstGap: 0,    pellets: 1, spread: 0.05, range: 600 },
  legacy:   { label: '레거시 코드',            hp: 3, speed: 28, w: 26, h: 56, telegraph: 0.9, cd: 1.8, shots: 1, burstGap: 0,    pellets: 1, spread: 0.05, range: 520, armored: true, turnDelay: 1.0 },
  qa:       { label: 'QA 봇',                 hp: 1, speed: 0,  w: 20, h: 52, telegraph: 1.6, cd: 3.0, shots: 1, burstGap: 0,    pellets: 1, spread: 0,    range: 950, bulletSpeed: 820 },
  drone:    { label: '핫픽스 드론',            hp: 1, speed: 80, w: 22, h: 18, telegraph: 0.7, cd: 2.2, shots: 2, burstGap: 0.15, pellets: 1, spread: 0.1,  range: 480, flying: true },
  merge:    { label: '머지 지옥',              hp: 14, speed: 30, w: 48, h: 66, telegraph: 1.0, cd: 2.4, shots: 1, burstGap: 0,   pellets: 7, spread: 0.55, range: 460, boss: true },
  monolith: { label: '모놀리스',               hp: 16, speed: 0, w: 56, h: 84, telegraph: 1.3, cd: 1.5, shots: 2, burstGap: 0.45, pellets: 6, spread: 0.9,  range: 900, boss: true },
  monday:   { label: '월요일 아침',             hp: 18, speed: 0, w: 34, h: 70, telegraph: 0.7, cd: 1.6, shots: 3, burstGap: 0.12, pellets: 1, spread: 0.06, range: 800, boss: true },
};

export interface Enemy {
  id: number; kind: EnemyKind; x: number; y: number; vy: number; hp: number; dir: 1 | -1;
  alert: number;        // 플레이어를 보고 반응하기까지 남은 시간
  aimT: number;         // 조준 중 남은 시간 (0 보다 크면 조준선이 보인다)
  aimAng: number;
  cd: number; burst: number; burstT: number; sees: boolean;
  heard: number;        // 총소리를 들은 뒤 남은 경계 시간
  hunt: number;         // 탄에 맞은 뒤 쏜 사람을 쫓는 남은 시간 (보이지 않아도 다가온다)
  /** 돌아서는 중인 시간 (레거시 코드) */
  turnT: number;
  /** 보스의 행동 단계와 남은 시간 */
  phase: '' | 'idle' | 'charge' | 'fire' | 'vent' | 'cool' | 'stand' | 'warp' | 'appear';
  phaseT: number;
  /** 졸개를 부르기까지 남은 시간 (머지 지옥 · 월요일 아침) */
  spawnT: number;
  /** 보스가 부른 졸개 (처치 수에 들어가지 않는다) */
  summoned: boolean;
  /** 월요일 아침: 지금 선 순간이동 자리 · 그 자리에서 맞은 횟수 */
  anchor: number;
  hits: number;
}
export interface Item { id: number; kind: 'coffee'; x: number; y: number }
/** 경보기: 적이 나를 보면 t 초 뒤 지원 병력이 나온다 (t < 0 이면 아직 안 울림) */
export interface Siren { id: number; x: number; y: number; alive: boolean; t: number; fired: boolean }
export interface Bullet { id: number; x: number; y: number; vx: number; vy: number; life: number; enemy: boolean }
export interface Mag { id: number; x: number; y: number; rounds: number }

export interface Player { x: number; y: number; vy: number; onGround: boolean; crouch: boolean; face: 1 | -1; hp: number; invuln: number; melee: number; meleeTarget: number }

export interface State {
  room: number; map: Parsed;
  p: Player; aim: number;
  gun: Gun; checkpoint: Gun;
  enemies: Enemy[]; bullets: Bullet[]; mags: Mag[];
  items: Item[]; sirens: Siren[];
  /** 깨진 유리 타일 번호 (화면이 그 유리를 지운다) */
  broken: number[];
  /** 방의 불이 켜져 있는가 (어두운 방은 꺼진 채로 시작) */
  lights: boolean;
  /** 내가 쏜 뒤 남은 시간: 어두워도 총구 불빛 때문에 멀리서 보인다 */
  muzzleT: number;
  slowmo: boolean; meter: number;
  kills: number; deaths: number; time: number; roomTime: number;
  roomKills: number;     // 방에 들어올 때의 처치 수 (다시 시작하면 되돌린다: 같은 적을 다시 쓰러뜨려 점수를 불리지 못하게)
  dead: number;          // 쓰러진 뒤 다시 시작하기까지 남은 시간 (0 = 살아 있음)
  won: boolean;
  alarm: Alarm;          // 경계 상태: 적이 나를 보고 있으면 alarmed, 소리를 들었으면 alert
  checkHold: number;
  events: GunEvent[]; log: { text: string; t: number }[];
  nextId: number; rng: () => number;
  /** 화면 연출용: 이번 틱의 총구 화염 / 맞은 자리 */
  flashes: { x: number; y: number; enemy: boolean }[];
  impacts: { x: number; y: number }[];
}

export type Action = 'eject' | 'insert' | 'rack' | 'stow' | 'grab1' | 'grab2' | 'grab3' | 'grab4';
export const ACTION_LIST: readonly Action[] = ['eject', 'insert', 'rack', 'stow', 'grab1', 'grab2', 'grab3', 'grab4'];
export type Alarm = 'calm' | 'alert' | 'alarmed';
/** 클라이언트가 보내는 "의도". 서버는 이것만 받는다. */
export interface Input {
  mx: number;            // -1 ~ 1 좌우
  jump: boolean; crouch: boolean;
  aim: number;           // 조준 각도 (라디안)
  fire: boolean; melee: boolean; act: Action | null;
  slowmo: boolean; check: boolean; interact: boolean;
}
export const IDLE: Input = { mx: 0, jump: false, crouch: false, aim: 0, fire: false, melee: false, act: null, slowmo: false, check: false, interact: false };

export function mulberry32(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- 지형 ----------
export const tileAt = (m: Parsed, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? 1 : m.tiles[ty * m.w + tx]);
/** 몸이 지나갈 수 없는 타일 (벽 · 책상 · 유리) */
const blocks = (t: number) => t === T_WALL || t === T_DESK || t === T_GLASS;
/** 그 자리가 막혔는가 (몸 · 땅 · 탄) */
export const solid = (m: Parsed, x: number, y: number) => blocks(tileAt(m, Math.floor(x / TILE), Math.floor(y / TILE)));
/** 그 자리가 눈을 가리는가 (벽 · 책상. 유리는 너머가 보인다) */
export const opaque = (m: Parsed, x: number, y: number) => { const t = tileAt(m, Math.floor(x / TILE), Math.floor(y / TILE)); return t === T_WALL || t === T_DESK; };

function boxHits(m: Parsed, x: number, y: number, w: number, h: number) {
  const x0 = Math.floor((x - w / 2) / TILE), x1 = Math.floor((x + w / 2 - 0.01) / TILE);
  const y0 = Math.floor((y - h) / TILE), y1 = Math.floor((y - 0.01) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocks(tileAt(m, tx, ty))) return true;
  return false;
}

/** 이동 + 중력. 땅에 닿았으면 true */
function physics(m: Parsed, o: { x: number; y: number; vy: number }, dx: number, w: number, h: number, dt: number): boolean {
  if (dx !== 0 && !boxHits(m, o.x + dx, o.y, w, h)) o.x += dx;
  o.vy = Math.min(1200, o.vy + GRAVITY * dt);
  const dy = o.vy * dt;
  if (!boxHits(m, o.x, o.y + dy, w, h)) { o.y += dy; return false; }
  // 닿을 때까지 붙인다
  if (dy > 0) { o.y = Math.floor((o.y + dy) / TILE) * TILE; o.vy = 0; return true; }
  o.y = Math.ceil((o.y + dy - h) / TILE) * TILE + h; o.vy = 0; return false;
}

/** 두 점 사이에 눈을 가리는 것(벽 · 책상)이 없는가. 유리는 너머가 보인다 */
export function clear(m: Parsed, x0: number, y0: number, x1: number, y1: number) {
  const d = dhypot(x1 - x0, y1 - y0), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) if (opaque(m, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  return true;
}

/** 플레이어의 이동 · 점프 · 숙이기 한 틱. 서버의 판정과 화면의 예측(즉시 반응)이 같은 코드를 쓴다 */
export type Body = { x: number; y: number; vy: number; onGround: boolean; crouch: boolean };
export function movePlayer(m: Parsed, p: Body, inp: { mx: number; jump: boolean; crouch: boolean }, pdt: number) {
  // 숙이기: 일어설 자리가 없으면 숙인 채로
  const wantCrouch = inp.crouch && p.onGround;
  if (!wantCrouch && p.crouch && boxHits(m, p.x, p.y, PLAYER.w, PLAYER.stand)) p.crouch = true; else p.crouch = wantCrouch;
  const speed = p.crouch ? PLAYER.crouchSpeed : PLAYER.speed;
  if (inp.jump && p.onGround && !p.crouch) { p.vy = -PLAYER.jump; p.onGround = false; }
  p.onGround = physics(m, p, Math.max(-1, Math.min(1, inp.mx)) * speed * pdt, PLAYER.w, p.crouch ? PLAYER.crouch : PLAYER.stand, pdt);
}

// 몸의 기준점들
export const pHeight = (p: Player) => (p.crouch ? PLAYER.crouch : PLAYER.stand);
export const pEye = (p: Player) => ({ x: p.x, y: p.y - pHeight(p) + 8 });
export const pGun = (p: Player) => ({ x: p.x, y: p.y - (p.crouch ? 18 : 36) });
const pChest = (p: Player) => ({ x: p.x, y: p.y - (p.crouch ? 16 : 40) });
export const eChest = (e: Enemy) => ({ x: e.x, y: e.y - ENEMY[e.kind].h * 0.7 });

/** 플레이어 눈에 보이는 적인가 (가슴이나 머리 중 하나가 보이면) */
export function visible(s: State, e: Enemy) {
  const eye = pEye(s.p), d = ENEMY[e.kind];
  return clear(s.map, eye.x, eye.y, e.x, e.y - d.h + 6) || clear(s.map, eye.x, eye.y, e.x, e.y - d.h * 0.6);
}

// ---------- 방 ----------
export function enterRoom(s: State, room: number) {
  s.room = room; s.map = parseRoom(ROOMS[room]);
  s.checkpoint = cloneGun(s.gun);
  s.roomKills = s.kills;
  resetRoom(s);
  say(s, ROOMS[room].name);
}

/** 적 하나를 만든다 (방에 놓을 때 · 지원 병력 · 졸개 · 시험) */
export function makeEnemy(s: Pick<State, 'nextId' | 'rng'> & { nextId: number }, kind: EnemyKind, x: number, y: number, over: Partial<Enemy> = {}): Enemy {
  const d = ENEMY[kind];
  const phase: Enemy['phase'] = kind === 'monolith' ? 'idle' : kind === 'monday' ? 'stand' : '';
  return {
    id: s.nextId++, kind, x, y, vy: 0, hp: d.hp, dir: -1, alert: 0, aimT: 0, aimAng: Math.PI, cd: 0.5 + s.rng(), burst: 0, burstT: 0,
    sees: false, heard: 0, hunt: 0, turnT: 0, phase, phaseT: 0, spawnT: kind === 'merge' ? 2 : 8, summoned: false, anchor: 0, hits: 0, ...over,
  };
}

function resetRoom(s: State) {
  // 방을 처음 모양으로 (깨진 유리도 되살아난다)
  const def = ROOMS[s.room];
  s.map = parseRoom(def);
  const m = s.map;
  s.p = { x: m.start.x, y: m.start.y, vy: 0, onGround: true, crouch: false, face: 1, hp: PLAYER.hp, invuln: 0, melee: 0, meleeTarget: 0 };
  s.gun = cloneGun(s.checkpoint);
  s.enemies = m.enemies.map(e => makeEnemy(s, e.kind, e.x, e.y));
  // 월요일 아침은 가장 가까운 순간이동 자리에서 시작한다
  for (const e of s.enemies) if (e.kind === 'monday' && m.anchors.length) {
    let best = 0;
    m.anchors.forEach((a, i) => { if (Math.abs(a.x - e.x) < Math.abs(m.anchors[best].x - e.x)) best = i; });
    e.anchor = best; e.x = m.anchors[best].x; e.y = m.anchors[best].y;
  }
  s.mags = m.mags.map(g => ({ id: s.nextId++, x: g.x, y: g.y, rounds: 3 + Math.floor(s.rng() * 6) })); // 3~8발
  s.items = m.coffees.map(c => ({ id: s.nextId++, kind: 'coffee' as const, x: c.x, y: c.y }));
  s.sirens = m.alarms.map(a => ({ id: s.nextId++, x: a.x, y: a.y, alive: true, t: -1, fired: false }));
  s.broken = []; s.lights = !def.dark; s.muzzleT = 0;
  s.bullets = []; s.dead = 0; s.alarm = 'calm'; s.kills = s.roomKills; s.roomTime = 0; s.slowmo = false; s.meter = Math.max(s.meter, 0.5);
}

export function newGame(seed: number): State {
  const s = {
    room: 0, map: parseRoom(ROOMS[0]), p: null as unknown as Player, aim: 0,
    gun: newGun(), checkpoint: newGun(), enemies: [], bullets: [], mags: [], items: [], sirens: [], broken: [], lights: true, muzzleT: 0,
    slowmo: false, meter: 1, kills: 0, roomKills: 0, deaths: 0, time: 0, roomTime: 0, dead: 0, won: false, alarm: 'calm', checkHold: 0,
    events: [], log: [], nextId: 1, rng: mulberry32(seed), flashes: [], impacts: [],
  } as State;
  enterRoom(s, 0);
  return s;
}

/** 이 방의 보스 (살아 있으면) */
export const bossOf = (s: State) => s.enemies.find(e => ENEMY[e.kind].boss && e.hp > 0) ?? null;

export function say(s: State, text: string) { s.log.push({ text, t: 3 }); if (s.log.length > 4) s.log.shift(); }

const MSG: Partial<Record<GunEvent, string>> = {
  dry: '찰칵. 약실이 비었어요', jam: '총이 걸렸어요! 슬라이드를 당기세요 (Space)', jammed: '걸렸어요! Space',
  'no-mag': '총에 꽂힌 탄창이 없어요', 'mag-in': '이미 꽂혀 있어요. 바꾸려면 먼저 빼요 (R)', 'no-grip': '손에 쥔 탄창이 없어요 (1~4 로 쥐기)',
  'rack-waste': '한 발이 튕겨 나갔어요', 'hand-full': '손에 이미 탄창이 있어요 (G 로 넣기)',
  'empty-slot': '빈 칸이에요', 'no-slot': '넣을 칸이 없어요',
  'slide-lock': '슬라이드가 뒤로 멈췄어요. 탄창이 비었어요', 'slide-open': '슬라이드가 열려 있어요. 새 탄창을 꽂고 Space',
};
/** 보스방의 문구: 잠긴 문 앞에서 E · 보스를 쓰러뜨렸을 때 */
const LOCKED: Record<BossKind, string> = {
  merge: '머지 지옥이 문을 물고 있어요', monolith: '위층 문은 모놀리스가 쥐고 있어요. 먼저 꺼야 해요', monday: '월요일 아침이 문 앞에 있어요. 7시 전에는 안 된대요',
};
const DOWN: Record<BossKind, string> = {
  merge: '머지 지옥을 풀었어요! 문이 열렸어요', monolith: '모놀리스를 껐어요! 문이 열렸어요', monday: '월요일 아침을 돌려보냈어요! 문이 열렸어요',
};
function ev(s: State, e: GunEvent) { if (e === 'busy') return; s.events.push(e); const m = MSG[e]; if (m) say(s, m); }
/**
 * 총 동작을 하고 사건을 알린다. 그 동작으로 슬라이드가 뒤로 멈췄으면 그것도 알린다
 * (새로 멈췄을 때, 그리고 열린 채로 당겼는데 빈 탄창이라 다시 멈췄을 때. 어느 쪽이든 그 순간 탄창은 비어 있다)
 */
function gunEv(s: State, act: (g: Gun) => GunEvent): GunEvent {
  const was = s.gun.open, e = act(s.gun);
  ev(s, e);
  if (s.gun.open && (!was || e === 'rack')) ev(s, 'slide-lock');
  return e;
}

// ---------- 한 틱 ----------
const ACTIONS: Record<Action, (g: Gun) => GunEvent> = {
  eject, insert, rack, stow,
  grab1: g => grab(g, 0), grab2: g => grab(g, 1), grab3: g => grab(g, 2), grab4: g => grab(g, 3),
};

export function step(s: State, inp: Input, dt: number): void {
  s.events = []; s.flashes = []; s.impacts = [];
  if (s.won) return;
  for (const l of s.log) l.t -= dt;
  s.log = s.log.filter(l => l.t > 0);
  s.time += dt;

  if (s.dead > 0) {
    s.slowmo = false;
    s.dead -= dt;
    if (s.dead <= 0) { resetRoom(s); say(s, '되살아났어요'); }
    return;
  }

  // 슬로모션: 게이지가 있을 때만
  s.slowmo = inp.slowmo && s.meter > 0;
  if (s.slowmo) s.meter = Math.max(0, s.meter - SLOWMO.drain * dt); else s.meter = Math.min(1, s.meter + SLOWMO.regen * dt);
  const wdt = dt * (s.slowmo ? SLOWMO.world : 1), pdt = dt * (s.slowmo ? SLOWMO.player : 1);
  s.roomTime += wdt;

  const p = s.p;
  s.muzzleT = Math.max(0, s.muzzleT - wdt);
  s.aim = inp.aim;
  p.face = dcos(inp.aim) >= 0 ? 1 : -1;
  p.invuln = Math.max(0, p.invuln - wdt);
  gunTick(s.gun, pdt);
  s.checkHold = inp.check ? s.checkHold + dt : 0;

  // 근접 격투 중에는 움직이지 못한다
  if (p.melee > 0) {
    p.melee -= pdt;
    if (p.melee <= 0) {
      const t = s.enemies.find(e => e.id === p.meleeTarget && e.hp > 0);
      if (t) { t.hp = 0; kill(s, t, true); }
    }
  } else {
    movePlayer(s.map, p, inp, pdt);

    if (inp.act) gunEv(s, ACTIONS[inp.act]);
    // 빠진 탄창은 발밑(공중이면 아래 바닥)에 떨어진다 (남은 탄 그대로. 다시 주울 수 있다)
    if (s.gun.dropped !== null) {
      const x = p.x + p.face * 6;
      s.mags.push({ id: s.nextId++, x, y: groundBelow(s, x, p.y), rounds: s.gun.dropped }); s.gun.dropped = null;
    }
    if (inp.fire) shoot(s);
    if (inp.melee && s.gun.busy <= 0) tryMelee(s);

    // E: 문 앞이면 문, 스위치 앞이면 불 켜고 끄기, 아니면 바닥의 탄창 줍기 (가장 가까운 것)
    const it = inp.interact ? interactTarget(s) : null;
    if (it?.kind === 'switch') {
      s.lights = !s.lights; s.events.push('switch');
      say(s, s.lights ? '불을 켰어요. 멀리 보이지만, 적도 나를 멀리서 봐요' : '불을 껐어요. 가까운 것만 보여요');
    } else if (it?.kind === 'mag') {
      if (pickupMag(s.gun, it.mag.rounds)) { s.mags = s.mags.filter(g => g !== it.mag); s.events.push('pickup'); say(s, '쓰던 탄창을 주웠어요. 몇 발인지는 몰라요'); }
      else ev(s, 'no-slot');
    }
    // 커피: 지나가면 체력 +1 (가득이면 그대로 둔다)
    for (const it of s.items) if (p.hp < PLAYER.hp && Math.abs(it.x - p.x) < 16 && Math.abs(it.y - p.y) < 28) {
      p.hp++; it.id = -1; s.events.push('heal'); say(s, '따뜻한 커피. 정신이 들어요 (체력 +1)');
    }
    s.items = s.items.filter(it => it.id >= 0);
    // 문 (보스방은 보스를 쓰러뜨려야 열린다)
    if (it?.kind === 'locked') {
      s.events.push('locked'); say(s, LOCKED[bossOf(s)!.kind as BossKind]);
    } else if (it?.kind === 'door') {
      s.events.push('door');
      if (s.room + 1 >= ROOMS.length) { s.won = true; s.slowmo = false; say(s, '롤백 완료. 주말을 지켰어요!'); return; }
      enterRoom(s, s.room + 1);
      return;
    }
  }


  // 탄
  for (const b of s.bullets) {
    // 빠른 탄이 얇은 적을 건너뛰지 않게 잘게 나눠 움직인다 (2600px/s ÷ 30틱 ÷ 8 ≈ 11px)
    const steps = 8, sx = b.vx * wdt / steps, sy = b.vy * wdt / steps;
    for (let i = 0; i < steps && b.life > 0; i++) {
      b.x += sx; b.y += sy;
      const tx = Math.floor(b.x / TILE), ty = Math.floor(b.y / TILE), t = tileAt(s.map, tx, ty);
      // 유리: 탄이 지나가며 깬다
      if (t === T_GLASS) { s.map.tiles[ty * s.map.w + tx] = T_EMPTY; s.broken.push(ty * s.map.w + tx); s.impacts.push({ x: b.x, y: b.y }); s.events.push('glass'); }
      else if (t === T_WALL || t === T_DESK) { b.life = 0; s.impacts.push({ x: b.x, y: b.y }); break; }
      if (b.enemy) {
        const h = pHeight(p);
        if (p.invuln <= 0 && Math.abs(b.x - p.x) < PLAYER.w / 2 + 2 && b.y > p.y - h && b.y < p.y) { b.life = 0; hurt(s); }
      } else {
        for (const a of s.sirens) if (a.alive && Math.abs(b.x - a.x) < 11 && Math.abs(b.y - a.y) < 11) {
          a.alive = false; b.life = 0; s.impacts.push({ x: b.x, y: b.y }); s.events.push('siren-off'); say(s, '경보기를 부쉈어요');
        }
        if (b.life <= 0) break;
        for (const e of s.enemies) {
          const d = ENEMY[e.kind];
          if (e.hp > 0 && Math.abs(b.x - e.x) < d.w / 2 + 2 && b.y > e.y - d.h && b.y < e.y) {
            const r = bulletHits(e, b);
            if (r === 'pass') continue;
            b.life = 0; s.impacts.push({ x: b.x, y: b.y });
            // 맞은 적은(튕겨도) 어디서 날아왔는지 안다: 멀리서 일방적으로 쏘아 끝낼 수 없게
            e.hunt = HUNT_TIME; e.heard = Math.max(e.heard, HUNT_TIME);
            if (r === 'block') { s.events.push('ricochet'); break; }
            e.hp--; e.alert = 0; e.hits++;
            if (e.hp <= 0) kill(s, e, false);
            break;
          }
        }
      }
    }
    b.life -= wdt;
  }
  s.bullets = s.bullets.filter(b => b.life > 0);

  // 적은 이번 틱에 새로 생긴 것(졸개 · 지원 병력)까지 차례로 움직인다
  for (let i = 0; i < s.enemies.length; i++) { const e = s.enemies[i]; if (e.hp > 0) enemyThink(s, e, wdt); }
  s.enemies = s.enemies.filter(e => e.hp > 0);
  s.alarm = s.enemies.some(e => e.sees) ? 'alarmed' : s.enemies.some(e => e.heard > 0) ? 'alert' : 'calm';
  sirenTick(s, wdt);
}

/** 지금 E 를 누르면 무엇을 하는가 (판정과 화면의 안내가 같은 규칙을 쓴다. 상태는 바꾸지 않는다) */
export type Interact = { kind: 'door' | 'locked' | 'switch'; x: number; y: number } | { kind: 'mag'; x: number; y: number; mag: Mag };
export function interactTarget(s: State): Interact | null {
  const p = s.p;
  if (touchingDoor(s)) return { kind: bossOf(s) ? 'locked' : 'door', x: p.x, y: p.y };
  const sw = s.map.switches.find(w => Math.abs(w.x - p.x) < 26 && p.y - pHeight(p) < w.y + 16 && p.y > w.y - 16);
  if (sw) return { kind: 'switch', x: sw.x, y: sw.y };
  let best: Mag | null = null, bd = 30;
  for (const g of s.mags) { const d = Math.abs(g.x - p.x); if (d < bd && Math.abs(g.y - p.y) < 24) { bd = d; best = g; } }
  return best ? { kind: 'mag', x: best.x, y: best.y, mag: best } : null;
}

function touchingDoor(s: State) {
  const p = s.p, m = s.map;
  const tx0 = Math.floor((p.x - PLAYER.w / 2 - 4) / TILE), tx1 = Math.floor((p.x + PLAYER.w / 2 + 4) / TILE);
  const ty0 = Math.floor((p.y - pHeight(p)) / TILE), ty1 = Math.floor((p.y - 1) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (tileAt(m, tx, ty) === T_DOOR) return true;
  return false;
}

export function shoot(s: State) {
  const e0 = gunEv(s, gun => fire(gun, s.rng()));
  if (e0 !== 'fire' && e0 !== 'jam') return;
  const g = pGun(s.p);
  let ang = s.aim;
  // 자동 조준: 조준 방향 가까이에 있는 보이는 적에게 붙인다
  let best = AUTO_AIM;
  for (const e of s.enemies) {
    if (e.hp <= 0 || !visible(s, e)) continue;
    const c = eChest(e), a = datan2(c.y - g.y, c.x - g.x);
    const diff = Math.abs(datan2(dsin(a - s.aim), dcos(a - s.aim)));
    if (diff < best && clear(s.map, g.x, g.y, c.x, c.y)) { best = diff; ang = a; }
  }
  // 경보기도 자동 조준 대상 (근처의 적에게 탄이 끌려가 경보기를 못 맞히지 않게)
  for (const al of s.sirens) {
    if (!al.alive) continue;
    const a = datan2(al.y - g.y, al.x - g.x);
    const diff = Math.abs(datan2(dsin(a - s.aim), dcos(a - s.aim)));
    if (diff < best && clear(s.map, g.x, g.y, al.x, al.y)) { best = diff; ang = a; }
  }
  // 탄은 몸 안(총을 든 자리)에서 출발한다. 총구 앞에서 출발하면 바로 붙어 있는 적을 지나쳐 버린다
  s.bullets.push({ id: s.nextId++, x: g.x, y: g.y, vx: dcos(ang) * PLAYER_BULLET, vy: dsin(ang) * PLAYER_BULLET, life: 1, enemy: false });
  s.flashes.push({ x: g.x + dcos(ang) * 16, y: g.y + dsin(ang) * 16, enemy: false });
  s.muzzleT = 1.2; // 어두워도 총구 불빛 때문에 한동안 멀리서 보인다
  // 총소리를 들은 적은 바로 반응한다
  for (const e of s.enemies) if (Math.abs(e.x - s.p.x) < 400) { e.alert = Math.min(e.alert, 0.15); e.heard = 6; }
}

function tryMelee(s: State) {
  const p = s.p;
  let target: Enemy | null = null;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - p.x;
    // 보스와 드론은 붙잡을 수 없다
    if (ENEMY[e.kind].boss || ENEMY[e.kind].flying) continue;
    if (Math.abs(dx) < MELEE.reach && Math.abs(e.y - p.y) < 24 && Math.sign(dx || p.face) === p.face) { target = e; break; }
  }
  if (!target) return;
  p.melee = MELEE.time; p.meleeTarget = target.id;
  target.aimT = 0; target.cd = MELEE.time + 0.2; target.burst = 0; // 붙잡힌 적은 쏘지 못한다
}

function hurt(s: State) {
  const p = s.p;
  p.hp--; p.invuln = PLAYER.invuln; s.events.push('hit');
  if (p.hp <= 0) { s.dead = RESPAWN_TIME; s.deaths++; s.events.push('dead'); say(s, 'Segmentation fault (core dumped)'); }
}

function kill(s: State, e: Enemy, melee: boolean) {
  s.events.push(melee ? 'takedown' : 'kill');
  s.meter = Math.min(1, s.meter + SLOWMO.killBonus);
  if (ENEMY[e.kind].boss) {
    s.kills++; s.events.push('boss-down'); say(s, DOWN[e.kind as BossKind]);
    // 보스가 부른 졸개는 함께 사라진다
    for (const o of s.enemies) if (o.summoned) o.hp = 0;
    return;
  }
  // 보스가 부른 졸개는 처치 수에 들어가지 않는다 (끝없이 불러 점수를 불리지 못하게). 탄창은 가끔 떨어뜨린다
  if (e.summoned) {
    if (s.rng() < 0.35) s.mags.push({ id: s.nextId++, x: e.x, y: Math.max(e.y, groundBelow(s, e.x, e.y)), rounds: 1 + Math.floor(s.rng() * 4) });
    return;
  }
  s.kills++;
  if (s.rng() < 0.6) s.mags.push({ id: s.nextId++, x: e.x, y: Math.max(e.y, groundBelow(s, e.x, e.y)), rounds: 2 + Math.floor(s.rng() * 5) }); // 60% · 2~6발
}

/** 그 자리 아래의 땅 높이 (날던 드론이 떨어뜨린 탄창이 바닥에 놓이게) */
function groundBelow(s: State, x: number, y: number) {
  let yy = y;
  for (let i = 0; i < 24 && !solid(s.map, x, yy + 2); i++) yy = (Math.floor(yy / TILE) + 1) * TILE;
  return yy;
}

/** 탄이 적에게 닿았을 때: 맞음 · 튕김(방탄) · 지나감(순간이동 중) */
function bulletHits(e: Enemy, b: Bullet): 'hit' | 'block' | 'pass' {
  const d = ENEMY[e.kind];
  if (e.kind === 'monday' && (e.phase === 'warp' || e.phase === 'appear')) return 'pass';
  if (e.kind === 'monolith' && e.phase !== 'vent') return 'block';
  // 앞쪽 방탄: 마주 보고 날아온 탄(위에서 내리꽂는 탄은 제외)은 튕긴다
  if (d.armored && b.vx * e.dir < 0 && Math.abs(b.vy) < Math.abs(b.vx) * 1.2) return 'block';
  return 'hit';
}

/**
 * 경보기: 적에게 들킨 채로(적이 나를 알아챈 뒤) 경보기 가까이에서 경보기와 마주 보면 울리기 시작한다.
 * SIREN.time 초 안에 쏘지 못하면 그 경보기에 딸린 R 자리(가장 가까운 경보기의 것)마다 지원 병력이 한 번 나온다.
 * 울리기 시작한 자리에서는 경보기가 보이므로 바로 쏠 수 있다.
 */
export const SIREN = { time: 3, range: 320 };
function sirenTick(s: State, dt: number) {
  const spotted = s.dead <= 0 && s.enemies.some(e => e.sees && e.alert <= 0);
  const c = pChest(s.p);
  s.sirens.forEach((a, ai) => {
    if (!a.alive || a.fired) return;
    if (a.t < 0 && spotted && dhypot(c.x - a.x, c.y - a.y) < SIREN.range && clear(s.map, a.x, a.y, c.x, c.y)) {
      a.t = SIREN.time; s.events.push('siren'); say(s, `경보가 울려요! ${SIREN.time}초 안에 경보기를 쏘세요`);
    }
    if (a.t < 0) return;
    a.t -= dt;
    if (a.t > 0) return;
    a.fired = true;
    const act = ROOMS[s.room].act;
    let n = 0;
    s.map.spawns.forEach((r, i) => {
      if (sirenOf(s, r) !== ai) return;
      const kind: EnemyKind = act === 1 ? 'bug' : act === 2 ? (i % 2 ? 'bug' : 'npe') : (i % 2 ? 'npe' : 'conflict');
      s.enemies.push(makeEnemy(s, kind, r.x, r.y, { alert: 0.3, heard: 6, dir: r.x > s.p.x ? -1 : 1 }));
      n++;
    });
    if (n) { s.events.push('reinforce'); say(s, '지원 병력이 몰려와요!'); }
  });
}
/** R 자리가 딸린 경보기 (가장 가까운 것. 같으면 앞의 것) */
export function sirenOf(s: Pick<State, 'sirens'>, r: { x: number; y: number }) {
  let best = -1, bd = Infinity;
  s.sirens.forEach((a, i) => { const d = Math.abs(a.x - r.x) + Math.abs(a.y - r.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
function enemyThink(s: State, e: Enemy, dt: number) {
  const d = ENEMY[e.kind], p = s.p;
  e.cd = Math.max(0, e.cd - dt);
  e.heard = Math.max(0, e.heard - dt);
  e.hunt = Math.max(0, e.hunt - dt);
  if (e.kind === 'monday' && monday(s, e, dt)) return;
  if (e.kind === 'monolith') { monolith(s, e, dt); return; }
  const c = eChest(e), target = pChest(p);
  const dist = dhypot(target.x - c.x, target.y - c.y);
  // 어두우면 가까이 와야 본다 (내가 방금 쐈으면 총구 불빛 때문에 멀리서도 보인다)
  const range = d.range * (!s.lights && s.muzzleT <= 0 ? 0.45 : 1);
  const sees = s.dead <= 0 && dist < range && clear(s.map, c.x, c.y - 8, target.x, target.y);
  if (sees && !e.sees) e.alert = Math.max(e.alert, 0.35);
  e.sees = sees;
  if (d.boss && sees) e.heard = 6;
  // 머지 지옥: 졸개(버그)를 부른다
  if (e.kind === 'merge' && (e.heard > 0 || sees)) summon(s, e, dt, 'bug', 3, 6.5, e.x - e.dir * (d.w / 2 + 14), e.y);

  // 연사 중
  if (e.burst > 0) {
    e.burstT -= dt;
    if (e.burstT <= 0) { enemyShot(s, e); e.burst--; e.burstT = d.burstGap; }
    return;
  }
  if (sees) {
    const want = target.x < e.x ? -1 : 1;
    // 레거시 코드: 천천히 돌아선다. 돌아서는 동안은 쏘지 못한다
    if (d.turnDelay && want !== e.dir) {
      e.turnT += dt; e.aimT = 0;
      if (e.turnT >= d.turnDelay) { e.dir = want; e.turnT = 0; }
      return;
    }
    e.turnT = 0; e.dir = want;
    if (e.alert > 0) { e.alert -= dt; return; }
    if (e.aimT > 0) {
      e.aimAng = datan2(target.y - c.y, target.x - c.x);
      e.aimT -= dt;
      if (e.aimT <= 0) { e.burst = d.shots; e.burstT = 0; e.cd = d.cd; }
      return;
    }
    if (e.cd <= 0) { e.aimT = d.telegraph; e.aimAng = datan2(target.y - c.y, target.x - c.x); return; }
    // 쏘기를 기다리는 동안 거리를 맞춘다 (드론은 내 머리 위 옆쪽에 떠 있으려 한다)
    if (d.flying) { fly(s, e, p.x + (e.x < p.x ? -150 : 150), p.y - 120, d.speed * dt); return; }
    const keep = d.range * 0.5;
    const move = Math.abs(target.x - e.x) > keep ? e.dir : 0;
    walk(s, e, move * d.speed * dt);
  } else {
    e.aimT = 0; if (e.hunt <= 0) e.turnT = 0;
    if (d.speed <= 0) return;
    // 맞은 적: 순찰을 그만두고 쏜 사람 쪽으로 온다 (낭떠러지 · 벽에서는 멈춘다)
    if (e.hunt > 0 && !d.flying) {
      const want = p.x < e.x ? -1 : 1;
      if (d.turnDelay && want !== e.dir) { e.turnT += dt; if (e.turnT >= d.turnDelay) { e.dir = want; e.turnT = 0; } return; }
      e.dir = want; walk(s, e, Math.abs(p.x - e.x) > 40 ? e.dir * d.speed * HUNT_SPEED * dt : 0); return;
    }
    if (d.flying) {
      // 순찰: 좌우로 날며 살짝 오르내린다 (벽에서 돈다)
      if (boxHits(s.map, e.x + e.dir * (d.w / 2 + 4), e.y, 4, d.h)) e.dir = (e.dir === 1 ? -1 : 1);
      fly(s, e, e.x + e.dir * 40, e.y + dsin(s.roomTime * 2 + e.id) * 6, d.speed * 0.4 * dt);
      return;
    }
    // 순찰: 벽이나 낭떠러지에서 돈다
    const ahead = e.x + e.dir * (d.w / 2 + 4);
    if (boxHits(s.map, ahead, e.y, 4, d.h) || !solid(s.map, ahead, e.y + 4)) e.dir = (e.dir === 1 ? -1 : 1);
    walk(s, e, e.dir * d.speed * 0.5 * dt);
  }
}

/** 졸개 부르기: 수가 모자라면 시간마다 하나씩 */
function summon(s: State, e: Enemy, dt: number, kind: EnemyKind, max: number, every: number, x: number, y: number) {
  e.spawnT -= dt;
  if (e.spawnT > 0) return;
  e.spawnT = every;
  if (s.enemies.filter(o => o.summoned && o.hp > 0).length >= max) return;
  if (!ENEMY[kind].flying && boxHits(s.map, x, y, ENEMY[kind].w, ENEMY[kind].h)) x = e.x; // 벽 속이면 보스 자리에
  s.enemies.push(makeEnemy(s, kind, x, y, { summoned: true, alert: 0.4, heard: 6, dir: x > s.p.x ? -1 : 1 }));
  s.events.push('summon');
}

/** 날기: 목표 쪽으로 speed 만큼 (벽은 피한다. 중력 없음) */
function fly(s: State, e: Enemy, tx: number, ty: number, speed: number) {
  const d = ENEMY[e.kind];
  const dx = tx - e.x, dy = ty - e.y, len = dhypot(dx, dy);
  if (len < 1) return;
  const mx = dx / len * Math.min(speed, len), my = dy / len * Math.min(speed, len);
  if (!boxHits(s.map, e.x + mx, e.y, d.w, d.h)) e.x += mx;
  if (!boxHits(s.map, e.x, e.y + my, d.w, d.h)) e.y += my;
}

/**
 * 모놀리스: 평소엔 방패(탄이 튕김) → 나를 보면 조준 1.3초 → 부채꼴 탄 두 번 → 통풍구가 3초 열림(이때만 맞음) → 1.5초 쉼
 */
function monolith(s: State, e: Enemy, dt: number) {
  const d = ENEMY[e.kind], c = eChest(e), target = pChest(s.p);
  const sees = s.dead <= 0 && dhypot(target.x - c.x, target.y - c.y) < d.range && clear(s.map, c.x, c.y - 8, target.x, target.y);
  e.sees = sees; if (sees) e.heard = 6;
  e.dir = target.x < e.x ? -1 : 1;
  if (e.burst > 0) {
    e.burstT -= dt;
    if (e.burstT <= 0) { e.aimAng = datan2(target.y - c.y, target.x - c.x); enemyShot(s, e); e.burst--; e.burstT = d.burstGap; }
    if (e.burst <= 0) { e.phase = 'vent'; e.phaseT = 3.5; }
    return;
  }
  e.phaseT -= dt;
  if (e.phase === 'idle') { if (sees) { e.phase = 'charge'; e.phaseT = d.telegraph; e.aimT = d.telegraph; } }
  else if (e.phase === 'charge') {
    e.aimAng = datan2(target.y - c.y, target.x - c.x); e.aimT = Math.max(0, e.phaseT);
    if (e.phaseT <= 0) { e.phase = 'fire'; e.aimT = 0; e.burst = d.shots; e.burstT = 0; }
  } else if (e.phase === 'vent') { if (e.phaseT <= 0) { e.phase = 'cool'; e.phaseT = d.cd; } }
  else if (e.phase === 'cool') { if (e.phaseT <= 0) e.phase = 'idle'; }
}

/**
 * 월요일 아침: 순간이동 자리(T)에 서서 3연사. 4.5초가 지나거나 3번 맞으면 사라졌다(0.6초) 다른 자리에 나타난다(0.4초).
 * 사라지고 나타나는 동안은 맞지 않는다. 체력이 절반 아래면 드론을 부른다. 순간이동 중이면 true (보통의 행동을 건너뛴다)
 */
function monday(s: State, e: Enemy, dt: number): boolean {
  const d = ENEMY[e.kind], anchors = s.map.anchors;
  if (e.hp <= d.hp / 2) summon(s, e, dt, 'drone', 2, 8, e.x, e.y - 130);
  if (e.phase === 'stand') {
    e.phaseT += dt;
    if (anchors.length > 1 && e.burst <= 0 && (e.phaseT >= 4.5 || e.hits >= 3)) { e.phase = 'warp'; e.phaseT = 0.6; e.aimT = 0; s.events.push('warp'); return true; }
    return false;
  }
  e.phaseT -= dt;
  if (e.phase === 'warp' && e.phaseT <= 0) {
    const n = anchors.length;
    e.anchor = (e.anchor + 1 + Math.floor(s.rng() * (n - 1))) % n;
    e.x = anchors[e.anchor].x; e.y = anchors[e.anchor].y;
    e.phase = 'appear'; e.phaseT = 0.4;
  } else if (e.phase === 'appear' && e.phaseT <= 0) {
    e.phase = 'stand'; e.phaseT = 0; e.hits = 0; e.cd = Math.max(e.cd, 0.6); e.alert = 0;
  }
  return true;
}

function walk(s: State, e: Enemy, dx: number) {
  const d = ENEMY[e.kind];
  if (dx !== 0 && !solid(s.map, e.x + Math.sign(dx) * (d.w / 2 + 4), e.y + 4)) dx = 0; // 떨어지지 않는다
  physics(s.map, e, dx, d.w, d.h, TICK);
}

function enemyShot(s: State, e: Enemy) {
  const d = ENEMY[e.kind], c = eChest(e);
  const speed = d.bulletSpeed ?? ENEMY_BULLET;
  const gx = c.x + e.dir * Math.min(14, d.w / 2), gy = c.y;
  for (let i = 0; i < d.pellets; i++) {
    const a = d.pellets > 1 ? e.aimAng + (i / (d.pellets - 1) - 0.5) * d.spread + (s.rng() - 0.5) * 0.06 : e.aimAng + (s.rng() - 0.5) * d.spread * 2;
    s.bullets.push({ id: s.nextId++, x: gx, y: gy, vx: dcos(a) * speed, vy: dsin(a) * speed, life: d.range / speed * 1.4, enemy: true });
  }
  s.flashes.push({ x: gx, y: gy, enemy: true });
  s.events.push('enemy-fire');
}

/** 기록 시간 (순위 기준): 걸린 시간 + 재시도마다 10초. 밀리초 */
export function recordTime(s: State) { return Math.round((s.time + s.deaths * 10) * 1000); }

export function score(s: State) {
  return Math.max(0, s.room * 1000 + s.kills * 100 + (s.won ? 3000 : 0) - s.deaths * 200 - Math.floor(s.time));
}
