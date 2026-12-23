// 지금 도움이 될 한 줄: 보이는 상태(snapshot)와 사건만 보고 고른다. 숨긴 탄 수는 쓰지 않는다. DOM 을 쓰지 않는다 (node 로 시험한다).
// 스스로 세 번 해낸 것은 다시 말하지 않는다. 단, 총이 막힌 채 한참 멈춰 있으면 다시 알려 준다.
// 피하는 법은 시뮬레이션에서 정말 통하는 것만 말한다 (guide.test.ts 가 적마다 안내대로 움직여 본다). 조준은 쏘는 틱까지 나를 따라온다:
// - 뛰기: 쏘기 0.45 ~ 0.2초 전에 뛴다. 떠오른 나를 겨눈 탄이 머리 위로 지나간다. 조준선은 쏘기 0.5초 전부터 하얗게 깜빡이므로(aim.ts), 그것을 보고 바로 뛰면 맞는 때가 된다.
// - 숙이기: 앞을 가려 주는 책상이 있을 때만. 트인 곳에서 숙이면 숙인 몸을 겨눈다.
// - 넓게 퍼지는 탄: 사거리 밖까지 물러날 수 있을 때만 물러나라고 한다.
// 막힌 사람(같은 방에서 두 번 쓰러짐)에게는 꺼진 말을 다시 켜고, 되살아난 뒤에 한 줄을 더 말한다 (docs/design/trail-0.9.md 의 '막힌 사람 돕기').
import type { EnemyView, RoomMsg, SnapMsg } from '../shared/protocol.ts';
import { ENEMY, MELEE, PLAYER, SLOWMO, TILE, type EnemyKind } from '../shared/game.ts';
import { ROOMS } from '../shared/level.ts';

export type Tone = 'info' | 'warn' | 'danger';
/** now: 바로 지금 눌러야 하는 때 (키를 밝힌다) */
export interface Hint { id: string; text: string; keys: string[]; tone: Tone; now?: boolean }
export type Verbosity = 'full' | 'short' | 'off';
/** 이만큼 해냈으면 배운 것으로 본다 */
export const LEARNED = 3;
/** 한 번 띄운 글은 이만큼(초) 남긴다: 더 급한 말이 생기거나, 시킨 일을 해냈을 때만 먼저 바꾼다 */
export const STAY = 1.2;
/** 쏜 적이 아직 나를 보고 있으면 피하는 법을 이만큼 더 둔다 (다음에 겨눌 때까지 껐다 켰다 하지 않게) */
const FIGHT = 3.2;
/** 배운 뒤에도 총이 막힌 채 이만큼(초) 지나면 다시 말한다 */
const STUCK = 4;
/** 뛰라고 말하기 시작하는 때: 쏘기까지 남은 시간(초). 머리 위가 낮으면 금방 내려오므로 더 늦게 뛴다 */
const JUMP = [[150, 0.7], [120, 0.58], [0, 0.42]] as const, LATE = 0.2;
/** 집중하면 몸이 두 배로 빨라서 (세계의 시간으로) 더 늦게 뛴다 */
const JUMP_SLOW = 0.34;
/** 안내를 보고 움직이기까지 걸리는 시간 (초) */
const REACT = 0.33;
/** 머지 지옥의 부채꼴은 이 거리에서만 뛰어서 피해진다 (px) · 모놀리스는 이만큼 떨어져서 숙이면 탄 사이로 빠진다 */
const MERGE_JUMP = [120, 210] as const, GAP = 340;
/** 사건 → 배운 것 */
const DONE: Record<string, string[]> = {
  unjam: ['jam'], eject: ['eject', 'dry', 'swap'], grab: ['grab'], insert: ['insert'], rack: ['rack', 'open'], pickup: ['floor'], takedown: ['melee', 'armor'], door: ['door']
};
/** 급한 차례: 총 > 경보기 > 튕긴 까닭 > 피하기 > 그 밖 */
const RANK: Record<string, number> = {
  siren: 3, armor: 2, vent: 2, seize: 1, slow: 1, cover: 1, back: 1, duck: 1, far: 1, side: 1, low: 1, evade: 1, melee: 0, check: 0, door: 0, again: 0, stock: 0
};
/** 같은 방에서 이만큼 쓰러졌으면 막힌 것으로 본다 */
export const STUCK_FALLS = 2;
/** 막히면 다시 가르치는 것 · 되살아난 뒤의 한 줄을 보여 주는 시간과 기다려 주는 시간(초): 더 급한 말이 있으면 그동안 미룬다 */
const RELEARN = ['evade', 'wide', 'armor', 'slow', 'melee'], NOTE = 4, NOTE_WAIT = 10;
type Line = Pick<Hint, 'text' | 'keys'>;
/**
 * 되살아난 뒤의 한 줄: 나를 쓰러뜨린 적(보스방에서는 그 보스)을 상대하는 법.
 * 그대로 따라 하는 흉내가 그러지 않는 것보다 덜 맞는 말만 적는다: 고치면 guide.test.ts 의 흉내도 함께 고친다.
 * 안내의 '~해요'는 나에게 시키는 말로 읽힌다: 적의 버릇은 누가 하는지 드러나게 적는다 ('세 발을 잇달아 쏴요'는 세 발을 쏘라는 말이 된다)
 * 재 보고 버린 말: 모놀리스 앞에서 '숨어 있다가 통풍구가 열리면'(내가 보이지 않으면 겨누지 않아 영영 열리지 않는다) · '뛰어요'(서 있는 것보다 더 맞는다)
 */
export const AGAIN: Record<EnemyKind, Line> = {
  bug: { text: '붉은 선이 하얗게 깜빡이면 뛰어요', keys: ['W'] },
  npe: { text: '세 발이 잇달아 날아와요. 하얗게 깜빡이면 뛰어요', keys: ['W'] },
  conflict: { text: '적이 넓게 쏘지만 멀리는 못 쏴요. 떨어져서 싸워요', keys: [] },
  debt: { text: '적이 천천히 겨눠요. 기다렸다가 하얗게 깜빡이면 뛰어요', keys: ['W'] },
  legacy: { text: '앞은 튕겨요. 바짝 다가가서 제압해요', keys: ['V'] },
  qa: { text: '적이 오래 겨눠요. 기다렸다가 하얗게 깜빡이면 뛰어요', keys: ['W'] },
  drone: { text: '두 발이 잇달아 날아와요. 하얗게 깜빡이면 뛰어요', keys: ['W'] },
  merge: { text: '보스는 아주 멀리까지는 못 쏴요. 계속 물러나면서 쏴요', keys: [] },
  monolith: { text: '멀리서 숙이면 안 맞아요. 탄이 지나가면 일어나 쏴요', keys: ['S'] },
  monday: { text: '세 발이 잇달아 날아와요. 하얗게 깜빡이면 뛰어요', keys: ['W'] },
};
/** 보스방에서 두 번째로 되살아났을 때. '가까운 것부터': 보스 곁의 탄창까지 모두 모으고 싸우는 흉내는 오히려 더 쓰러졌다 */
export const RELOOT: Line = { text: '노란 탄창이 다시 놓였어요. 가까운 것부터 주워요', keys: ['E'] };
/**
 * 이제 갈 수 없는 자리의 탄창인가: 6번 방은 발판에서 오른쪽 바닥으로, 14번 방은 발판에서 내려오거나 31번 칸의 두 칸 책상을 넘으면 왼쪽과 발판 위로 돌아가지 못한다.
 * 나머지 방은 어디서나 모든 자리에 닿는다. 지도를 고치면 guide.test.ts 가 물리로 견줘 알려 준다
 */
export const past = (room: number, p: { x: number; y: number }, m: { x: number; y: number }) =>
  room === 5 ? p.x > 27.3 * TILE && p.y > 8 * TILE && (m.x < 27.3 * TILE || m.y < 8 * TILE)
    : room === 13 && (p.x > 38 * TILE || (p.x > 32 * TILE && p.y > 8 * TILE)) && (m.x < 32 * TILE || m.y < 8 * TILE);
/** 겨눠지는 사이사이에 끼어들지 않는 말: 피하는 법이 잠깐 비어도 이것으로 바꾸지 않는다 (싸우는 동안 두 말이 번갈아 깜빡인다) */
const PATIENT = new Set(['again', 'stock', 'bare']);
const ofGun = (h: Hint) => !(h.id in RANK), rank = (h: Hint) => RANK[h.id] ?? (h.tone === 'info' ? 0 : 4);

type Map2 = Pick<RoomMsg, 'w' | 'tiles'>;
/** 문은 어느 쪽인가 (가장 가까운 문 타일. 없으면 오른쪽으로 본다) */
function doorSide(r: RoomMsg, x: number): 'A' | 'D' { const i = r.tiles.indexOf('3'); return i >= 0 && ((i % r.w) + 0.5) * TILE < x ? 'A' : 'D'; }
/** 문 앞인가 (여섯 칸 안. 문에 닿은 뒤에 말하면 읽기 전에 E 를 누른다) */
function atDoor(r: RoomMsg, p: { x: number; y: number }) { const i = r.tiles.indexOf('3'), dx = ((i % r.w) + 0.5) * TILE - p.x, dy = (Math.floor(i / r.w) + 2) * TILE - p.y; return i >= 0 && Math.abs(dx) < 6 * TILE && Math.abs(dy) < TILE; }
const tile = (r: Map2, x: number, y: number) => r.tiles[Math.floor(y / TILE) * r.w + Math.floor(x / TILE)] ?? '1';
/** 두 점 사이에 눈과 탄을 막는 것(벽 · 책상)이 없는가 (game.ts 의 clear 와 같은 규칙) */
function open(r: Map2, x0: number, y0: number, x1: number, y1: number) {
  const n = Math.ceil(Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / 6);
  for (let i = 1; i < n; i++) { const t = tile(r, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); if (t === '1' || t === '2') return false; }
  return true;
}
type Foe = Pick<EnemyView, 'kind' | 'x' | 'y'>;
/** 적의 눈에서 내 가슴까지 트였는가 (up = 가슴 높이: 서면 40, 숙이면 16) */
const line = (r: Map2, e: Foe, p: { x: number; y: number }, up: number) => open(r, e.x, e.y - ENEMY[e.kind].h * 0.7 - 8, p.x, p.y - up);
/** 여기서 숙이면 이 적에게서 가려지는가: 서면 보이고, 숙이면 (몸이 조금 비켜 있어도) 막힌다 */
export function hides(r: Map2 | null, e: Foe, p: { x: number; y: number }): boolean {
  return !!r && [-6, 0, 6].every(d => !line(r, e, { x: p.x + d, y: p.y }, 16)) && !line(r, e, p, 21);
}
/** 그쪽으로 걸어갈 수 있는 거리 (벽 · 책상 · 유리 앞까지, px) */
function walkway(r: Map2 | null, p: { x: number; y: number }, dir: number, max: number): number {
  if (!r) return max; let d = 0;
  for (; d < max; d += 8) { const x = p.x + dir * (d + PLAYER.w / 2 + 8); if ([4, 36].some(up => '124'.includes(tile(r, x, p.y - up)))) break; }
  return d;
}
/** 피하는 법의 갈래: 넓게 퍼지는 탄인가 */
const wayOf = (e: EnemyView) => (ENEMY[e.kind].pellets > 1 ? 'wide' : 'evade');
/** 발에서 머리 위 천장까지 (px, 200 까지만 본다) */
function headroom(r: Map2 | null, p: { x: number; y: number }): number {
  if (!r) return 200;
  for (let up = PLAYER.stand + 8; up < 200; up += 8) {
    if ([-9, 8].some(d => '124'.includes(tile(r, p.x + d, p.y - up)))) return Math.floor((up - 1) / TILE) * TILE;
  }
  return 200;
}
/** 머리 위가 트인 데로 나가는 키 (가까운 쪽. 비슷하면 적의 반대쪽) */
function outside(r: Map2 | null, p: { x: number; y: number }, back: number): string[] {
  for (let d = 16; r && d < 420; d += 16) for (const dir of [back, -back]) {
    if (walkway(r, p, dir, d) >= d && headroom(r, { x: p.x + dir * d, y: p.y }) >= 150) return [dir > 0 ? 'D' : 'A'];
  }
  return [];
}
/** 쏘기까지 남은 시간(초). 쏘는 중이면 0 */
export const left = (e: EnemyView) => (1 - e.wind) * ENEMY[e.kind].telegraph;

/** 지금 이 자리에서 뛰면 되는 때: 쏘기까지 남은 시간(초)이 [부터, 까지] 사이 */
export function jumpTime(r: Map2 | null, p: { x: number; y: number }, slow = false): readonly [number, number] {
  const up = headroom(r, p); return slow ? [JUMP_SLOW, LATE / 2] : [JUMP.find(([v]) => up >= v)![1], LATE];
}
/** 바닥의 탄창 가운데 '방금 내가 뺀 빈 탄창'을 가려낸다: 슬라이드가 뒤로 멈춘 채 뺀 것은 비었다 (눈에 보이는 것만으로 안다) */
export class Junk {
  private ids = new Set<number>(); private magIn = true; private open = false; private empty = false; private seen = new Set<number>();
  /** from: 이어서 돌아온 방에서 이미 가려낸 것 (Session 이 되살리는 동안 함께 센다) */
  reset(from?: Junk) { this.ids = new Set(from?.ids); this.seen = new Set(from?.seen); this.magIn = from?.magIn ?? true; this.open = from?.open ?? false; this.empty = from?.empty ?? false; }
  frame(s: Pick<SnapMsg, 'gun' | 'mags' | 'p'>) {
    const g = s.gun; if (g.magIn && !this.magIn) this.empty = false; // 새로 꽂았다: 당겨 보기 전에는 모른다
    if (g.magIn && g.open && !this.open) this.empty = true;
    if (!g.magIn && this.magIn) {
      if (this.empty) for (const m of s.mags) if (!this.seen.has(m.id) && Math.abs(m.x - s.p.x) < 40) this.ids.add(m.id); // 발치에 새로 생긴 것
      this.empty = false;
    }
    if (!g.open) this.empty = false; this.magIn = g.magIn; this.open = g.open; this.seen = new Set(s.mags.map(m => m.id));
  }
  has(id: number) { return this.ids.has(id); }
  /** 그 자리(손이 닿는 곳)에 E 안내를 띄울 만한 탄창이 있는가: 뺀 빈 탄창뿐이면 아니고, 장전하는 동안 쓸 탄창이 남아 있어도 줍기를 권하지 않는다 */
  worth(s: Pick<SnapMsg, 'gun' | 'mags'>, at: { x: number; y: number }): boolean {
    const g = s.gun; if (!s.mags.some(m => !this.ids.has(m.id) && Math.abs(m.x - at.x) < 30 && Math.abs(m.y - at.y) < 24)) return false;
    return !((!g.magIn || g.open || g.grip) && (g.grip || g.slots.some(Boolean)));
  }
}

export class Guide {
  /**
   * 해낸 횟수 (화면이 저장해 두었다가 다음에 다시 넣는다).
   * 피하기는 한 줄로 오는 탄(evade)과 넓게 퍼지는 탄(wide)을 따로 센다 (예전의 'dodge' 는 맞아도 늘던 값이라 쓰지 않는다)
   */
  done: Record<string, number> = {};
  private need: 'rack' | 'dry' | 'open' | null = null; private sure = false; private freshMag = false; private swap = false; private tried = false;
  private stuck = 0; private stuckId = ''; private armor: '' | 'legacy' | 'monolith' = ''; private armorT = 0; private rackT = 0; private junk = new Junk();
  private wasSlow = false; private wasCheck = false; private calm = 0; private fresh = false;
  /** 날아오는 탄이 닿기까지 기다리는 시간 · 맞은 뒤 세지 않는 시간 · 그 탄의 모양 */
  private shot = 0; private hurt = 0; private way: 'evade' | 'wide' = 'evade'; private shotWay: 'evade' | 'wide' = 'evade';
  /** 띄워 둔 말 · 띄운 지 얼마 · 까닭이 사라진 지 얼마 (초) */
  private last: Hint | null = null; private age = 0; private off = 0;
  /** 이 방에서 막혔는가 · 되살아난 뒤의 한 줄 (left = 더 보여 줄 시간, wait = 이만큼 지나면 버린다) */
  private fell = false; private note: Line & { left: number; wait: number } | null = null;

  /**
   * 새 판 · 새 방 · 되살아남 · 이어서 하기: 하던 말은 잊는다. falls = 이 방에서 쓰러진 횟수 (이어서 돌아왔으면 그때까지의 수. 새 방은 0).
   * 배운 것은 그대로지만, 막힌 방이면 피하는 법을 0 으로 되돌린다: 탄이 세 번 빗나간 것은 배운 것이 아니었다.
   * 화면이 저장하는 done 을 고치므로 다음 방과 다음 판까지 이어지고, 다시 세 번 해내면 꺼진다 (그 방에서만 끝까지 켜 두는 것도 재 봤지만 덜 쓰러지지 않았다)
   */
  reset(falls = 0, junk?: Junk) {
    this.fell = falls >= STUCK_FALLS; if (this.fell) for (const id of RELEARN) this.done[id] = 0;
    this.note = null; this.need = null; this.sure = this.freshMag = this.swap = this.tried = false; this.stuck = 0; this.armor = ''; this.shot = this.hurt = 0;
    this.last = null; this.age = this.off = this.calm = 0; this.fresh = false; this.junk.reset(junk);
  }
  /**
   * 되살아났다: 두 번째부터 한 줄을 더 말한다. by = 나를 쓰러뜨린 적(모르면 null) · slots = 허리의 칸.
   * 보스방은 두 번째에 탄창(넣을 칸이 있을 때), 그 뒤로는 보스: 절반은 졸개에게 쓰러지므로 누구에게 쓰러졌는지는 보지 않는다
   */
  again(falls: number, by: EnemyKind | null, room: RoomMsg, slots: readonly boolean[]) {
    this.reset(falls); if (!this.fell) return; if (room.boss) this.done[`stock${room.room}`] = 0;
    this.note = { ...(!room.boss ? AGAIN[by ?? 'bug'] : falls === STUCK_FALLS && slots.some(v => !v) ? RELOOT : AGAIN[room.boss]), left: NOTE, wait: NOTE_WAIT };
  }
  private add(id: string) { this.done[id] = Math.min(99, (this.done[id] ?? 0) + 1); }
  private known(id: string) { return (this.done[id] ?? 0) >= LEARNED; }

  update(s: SnapMsg, events: readonly string[], dt: number, room: RoomMsg | null, level: Verbosity = 'full'): Hint | null {
    this.learn(s, events, dt);
    if (s.dead || s.won || level === 'off') return (this.last = null);
    const h = this.keep(this.choose(s, room, dt, level), s, dt, room);
    if (h?.id !== this.last?.id || h?.text !== this.last?.text || String(h?.keys) !== String(this.last?.keys)) this.age = 0;
    return (this.last = h);
  }

  /** 새로 고른 말로 바꿀지, 띄워 둔 말을 더 둘지 */
  private keep(h: Hint | null, s: SnapMsg, dt: number, room: RoomMsg | null): Hint | null {
    const l = this.last, n = h && PATIENT.has(h.id) ? null : h; this.age += dt; if (n) this.off = 0; else this.off += dt;
    if (!l) return h;
    const a = rank(l), b = h ? rank(h) : -1, stay = { ...l, now: false }, young = this.age < STAY;
    // 총 · 경보기: 해냈으면 곧바로 다음 것으로 (끝난 일을 계속 시키지 않는다)
    if (ofGun(l) || a >= 3 || b > a) return h;
    if (h && h.id === l.id) return young && h.id !== 'seize' && h.text + h.keys !== l.text + l.keys ? { ...stay, now: h.now } : h;
    if (a === 1) {
      const p = s.p, aims = s.enemies.filter(e => e.aim !== null);
      if (l.id === 'slow' && s.slowmo && n) return n; // 눌렀다
      if ((l.id === 'low' || l.id === 'seize') && n?.id === 'evade' && n.now) return n; // 나왔다 · 떨어졌다
      if (l.id === 'cover') {
        // 숙인 채 가려져 있는 동안은 그대로 둔다 (지우면 일어서라는 말처럼 보인다). 가려지지 않게 됐으면 바로 바꾼다
        if (n && aims.some(e => !hides(room, e, p))) return n;
        if (p.crouch && !n && this.off < 8 && s.enemies.some(e => e.alert && hides(room, e, p) && room && line(room, e, p, 40))) return stay;
      }
      if (!n && this.off < (s.enemies.some(e => e.alert && e.seen) ? FIGHT : STAY)) return stay;
    }
    return young ? stay : h;
  }

  private learn(s: SnapMsg, events: readonly string[], dt: number) {
    this.junk.frame(s);
    // 쏜 탄이 닿을 때까지 기다렸다가, 맞지 않았으면 한 번 피한 것으로 친다 (연사는 묶어서 한 번)
    const world = dt * (s.slowmo ? SLOWMO.world : 1); this.hurt = Math.max(0, this.hurt - world);
    if (this.shot > 0 && (this.shot -= world) <= 0) this.add(this.shotWay);
    for (const e of events) {
      for (const id of DONE[e] ?? []) this.add(id);
      if (e === 'insert') { this.need = 'rack'; this.rackT = 0; this.sure = false; this.freshMag = true; }
      // 새로 꽂고 당기지 않았으면 헛방은 '빈 탄창'이 아니라 '빈 약실'이다
      else if (e === 'dry') { if (this.freshMag) { this.need = 'rack'; this.sure = true; } else this.need = this.need ?? 'dry'; }
      // 방금 뒤로 멈춤: 그 순간 탄창은 반드시 비어 있다 (당기기 뒤에 오면 당기기보다 나중에 본다)
      else if (e === 'slide-lock') this.need = 'open';
      else if (e === 'rack' || e === 'rack-waste' || e === 'unjam' || e === 'fire' || e === 'jam' || e === 'eject') { this.need = null; this.freshMag = this.sure = false; }
      if (e === 'grab') this.swap = true; if (e === 'mag-in') this.tried = true;
      if (e === 'ricochet') { this.armor = s.enemies.some(q => q.kind === 'monolith') ? 'monolith' : 'legacy'; this.armorT = 3; }
      if (e === 'hit') { this.shot = 0; this.hurt = STAY; }
      if (e === 'enemy-fire' && this.shot <= 0 && this.hurt <= 0) { this.shot = STAY; this.shotWay = this.way; }
      if (e === 'pickup') this.fresh = true;
      if (e === 'boss-down') this.done[`stock${s.room}`] = LEARNED; // 한 번 이긴 보스의 앞문에서는 다시 말하지 않는다
    }
    let w = -1; for (const e of s.enemies) if (e.aim !== null && e.wind > w) { w = e.wind; this.way = wayOf(e); }
    if (s.dead) { this.need = null; this.armor = ''; this.shot = 0; }
    if (!s.gun.grip || !s.gun.magIn) this.swap = this.tried = false;
    if (s.slowmo && !this.wasSlow) this.add('slow'); this.wasSlow = s.slowmo;
    if (s.ammo && !this.wasCheck) { this.add('check'); this.fresh = false; } this.wasCheck = !!s.ammo;
    this.armorT -= dt; if (this.armorT <= 0) this.armor = '';
    this.rackT += dt; if (this.need === 'rack' && this.rackT > 4 && !s.gun.open && !this.sure) this.need = null;
    this.calm = s.enemies.some(e => e.aim !== null || e.alert) ? 0 : this.calm + dt;
  }

  private choose(s: SnapMsg, room: RoomMsg | null, dt: number, level: Verbosity): Hint | null {
    if (this.note && (this.note.wait -= dt) <= 0) this.note = null;
    const g = this.gunHint(s, room);
    if (g?.id !== this.stuckId) { this.stuckId = g?.id ?? ''; this.stuck = 0; } else this.stuck += dt;
    const say = g && (!this.known(g.id) || (this.stuck > STUCK && (g.id !== 'swap' || this.tried))) ? g : null, soft = say?.tone === 'info' ? say : null;
    if (say && !soft) return say;
    // 3초 안에 쏴야 한다: 울리는 동안은 언제나 말한다 (배웠어도, 도움말을 줄였어도)
    if (s.sirens.some(a => a.t >= 0)) return { id: 'siren', text: '벽의 빨간 경보기를 쏴요', keys: ['클릭'], tone: 'danger' };
    if (this.armor === 'monolith') return { id: 'vent', text: '방패에 튕겨요. 통풍구가 열릴 때만 맞아요', keys: [], tone: 'warn' };
    if (this.armor === 'legacy' && !this.known('armor')) return { id: 'armor', text: '앞이 단단해요. 뒤에서 쏘거나 붙어서 제압해요', keys: ['V'], tone: 'warn' };
    const all = level === 'full'; if (!all && !this.fell) return soft; // '막혔을 때만': 같은 방에서 두 번 쓰러진 것도 막힌 것이다
    // 급하지 않은 총 이야기(당겨도 되고 안 당겨도 되는 것)는 피하고 나서 한다
    const p = s.p, aims = s.enemies.filter(e => e.aim !== null), d = (aims.length ? this.danger(s, aims, room) : null) ?? soft;
    if (d) { if (d !== soft && this.note && this.note.left < NOTE - STAY) this.note = null; return d; } // 읽을 만큼 보여 줬으면 피한 뒤에 되풀이하지 않는다
    if (
      all &&
      !this.known('melee') && s.enemies.some(
        e => !ENEMY[e.kind].boss && !ENEMY[e.kind].flying && !e.alert && e.aim === null && Math.abs(e.x - p.x) < 80 && Math.abs(e.y - p.y) < 24
      )
    ) return { id: 'melee', text: '아직 나를 못 봤어요. 붙어서 제압해요', keys: ['V'], tone: 'info' };
    if (this.note && (this.note.left -= dt) > 0) return { id: 'again', text: this.note.text, keys: this.note.keys, tone: 'info' };
    this.note = null; if (!all) return null;
    if (room && this.stock(s, room)) return { id: 'stock', text: '다음 방은 이길 때까지 못 나가요. 남은 탄창을 챙겨요', keys: [], tone: 'warn' };
    if (this.fresh && this.calm > 1 && !this.known('check')) return { id: 'check', text: '꾹 누르면 남은 탄이 보여요', keys: ['Q'], tone: 'info' };
    if (room && !s.enemies.length && this.calm > 2.5 && !this.known('door') && !s.prompt) return {
      id: 'door', text: '조용해졌어요. 다음 문으로 가요', keys: [doorSide(room, p.x)], tone: 'info'
    };
    return null;
  }

  /**
   * 보스방 앞문에서 탄창을 챙기라고 할 때인가. 보스방에서는 되돌아올 수 없고, 쓰러져도 총은 들어올 때의 것으로 돌아간다.
   * 화면에 보이는 것(바닥의 탄창 · 빈 칸)만 본다: 탄이 넉넉해도 모자라도 똑같이 뜬다. 방금 내가 뺀 빈 탄창과 이제 갈 수 없는 자리의 것은 세지 않는다
   */
  private stock(s: SnapMsg, room: RoomMsg): boolean {
    return !!ROOMS[room.room + 1]?.boss && !this.known(`stock${room.room + 1}`) && s.gun.slots.some(v => !v) && s.mags.some(m => !this.junk.has(m.id) && !past(room.room, s.p, m))
      && (atDoor(room, s.p) || (!s.enemies.length && this.calm > 2.5));
  }

  /** 겨눠졌을 때: 지금 이 자리에서 정말 통하는 것 하나 */
  private danger(s: SnapMsg, aims: EnemyView[], room: RoomMsg | null): Hint | null {
    const p = s.p, h = (id: string, text: string, keys: string[], now = false): Hint => ({ id, text, keys, tone: 'danger', now });
    if (p.ground && aims.every(e => hides(room, e, p)) && !aims.every(e => this.known(wayOf(e)))) {
      return h('cover', '여기서 숙이면 가려져서 안 맞아요', ['S'], !p.crouch);
    }
    if (aims.length >= 2 && s.meter > 0.35 && !s.slowmo && !this.known('slow')) {
      return h('slow', '여럿이 겨눠요. 누르는 동안 시간이 느려져요 (C 도 돼요)', ['Shift']);
    }
    // 가장 먼저 쏠 적부터 피한다
    const e = aims.reduce((a, b) => (left(b) < left(a) ? b : a)); if (this.known(wayOf(e))) return null;
    const d = ENEMY[e.kind], dx = e.x - p.x, dist = Math.sqrt(dx * dx + (e.y - d.h * 0.7 - p.y + 40) ** 2), t = left(e);
    const to = dx > 0 ? 'D' : 'A', away = dx > 0 ? 'A' : 'D', near = Math.abs(dx);
    // 코앞에서는 뛰어도 맞는다. 붙잡으면 쏘지 못한다 (팔이 닿을 만큼 다가갈 틈이 있을 때)
    if (!d.boss && !d.flying && Math.abs(e.y - p.y) < 24 && near < MELEE.reach + Math.min(32, (t - REACT) * PLAYER.speed)) {
      return h('seize', '바로 앞이에요. 붙어서 제압하면 못 쏴요', near < MELEE.reach - 6 ? ['V'] : [to, 'V'], true);
    }
    const free = (dir: number, max = 420) => walkway(room, p, dir, max), back = dx > 0 ? -1 : 1;
    // 머리 위에서 내려 쏘면 옆으로 걷기만 해도 빗나간다 (바로 위에 붙어 있으면 그럴 틈이 없다)
    if (e.y < p.y - 40 && near < (p.y - e.y) * 0.9) {
      if (dist < 130) return h('far', '이 거리에서는 피하기 어려워요. 더 멀리서 싸워요', free(back) > 60 ? [away] : []);
      const go = free(back, 200) > 190 ? away : free(-back, 200) > 190 ? to : null;
      if (go) return h('side', '위에서 겨눠요. 옆으로 계속 걸어요', [go], true);
    }
    const lone = d.pellets === 1;
    if (!lone) {
      if (e.kind === 'monolith' && dist > GAP) return h('duck', '멀리서는 숙이면 탄 사이로 지나가요', ['S'], !p.crouch);
      // 사거리 밖(모놀리스는 탄 사이가 벌어지는 곳)까지 갈 수 있으면 물러난다. 집중하면 같은 시간에 두 배를 간다
      const far = (e.kind === 'monolith' ? GAP + 20 : d.range) + 12, room2 = free(back), v = PLAYER.speed;
      const go = Math.max(0, t - REACT * (s.slowmo ? SLOWMO.world : 1)), m = Math.min(s.meter / SLOWMO.drain * SLOWMO.world, go);
      const run = go * v, slow = m * v * SLOWMO.player / SLOWMO.world + (go - m) * v;
      const steady = this.last?.id === 'back' && t > 0; // 이미 물러나는 중: 재는 값이 흔들려도 말을 바꾸지 않는다
      if (dist + (s.slowmo ? slow : run) > far && room2 > far - dist) return h('back', '넓게 퍼져요. 멀리 물러나요', s.slowmo ? ['Shift', away] : [away], true);
      if (!s.slowmo && dist + slow > far && room2 > far - dist) return h('back', '넓게 퍼져요. 시간을 늦추고 멀리 물러나요', ['Shift', away], true);
      if (steady) return { ...this.last!, now: false };
      if (e.kind === 'monolith' || (e.kind === 'merge' && (dist < MERGE_JUMP[0] || dist > MERGE_JUMP[1]))) {
        return h('far', '이 거리에서는 피하기 어려워요. 더 멀리서 싸워요', room2 > 60 ? [away] : []);
      }
    }
    const on = this.last?.id === 'evade' ? { ...this.last, now: false } : null; if (!p.ground) return on;
    // 머리 위가 낮으면 제대로 뛰지 못한다: 느린 한 발만 늦게 뛰어 피하고, 나머지는 트인 데로 나가야 한다
    const up = headroom(room, p), slug = lone && d.shots === 1 && !d.bulletSpeed;
    if (up < 96 || (up < 120 && !slug)) return h('low', '머리 위가 낮아서 못 뛰어요. 트인 데로 나가요', outside(room, p, back));
    // 천천히 겨누는 적은 뛸 때가 돼서야 말한다 (보자마자 뛰면 쏘기 전에 내려온다). 이제 뛰어도 늦었으면 말을 꺼내지 않는다
    const [from, late] = jumpTime(room, p, s.slowmo);
    return t > from || t <= late || (!on && t < from - 0.28) ? on : h('evade', '붉은 선이 하얗게 깜빡이면 뛰어요', ['W'], true);
  }

  /** 총이 바로 쏠 수 없는 상태일 때 할 일 */
  private gunHint(s: SnapMsg, room: RoomMsg | null): Hint | null {
    const g = s.gun, h = (id: string, text: string, keys: string[], tone: Tone = 'warn'): Hint => ({ id, text, keys, tone });
    if (g.jammed) return h('jam', '총이 걸렸어요. 슬라이드를 당겨요', ['Space'], 'danger');
    if (!g.magIn) {
      if (g.grip) return h('insert', '쥔 탄창을 총에 꽂아요', ['F']);
      const have = g.slots.flatMap((v, i) => (v ? [String(i + 1)] : []));
      if (have.length) return h('grab', '새 탄창을 손에 쥐어요', have.slice(0, 2));
      if (s.mags.some(m => !this.junk.has(m.id) && !past(s.room, s.p, m))) return h('floor', '탄창이 없어요. 바닥에서 주워요', ['E']);
      // 주울 것도 없다: 할 수 있는 것만 말한다 (보스와 드론은 붙잡히지 않는다). 급하지 않은 말이라 피하는 법이 먼저다
      if (s.enemies.some(e => !ENEMY[e.kind].boss && !ENEMY[e.kind].flying)) return h('bare', s.boss ? '탄창이 없어요. 졸개는 붙어서 제압할 수 있어요' : '탄창이 없어요. 붙어서 제압할 수 있어요', ['V'], 'info');
      return s.boss ? h('bare', '탄창이 없어요. 쓰러지면 바닥의 탄창이 다시 놓여요', [], 'info') : h('bare', '탄창이 없어요. 문은 열려 있어요', room ? [doorSide(room, s.p.x)] : [], 'info');
    }
    // 꽂은 뒤: 슬라이드가 열려 있으면 반드시 당겨야 하고, 닫혀 있으면 약실에 탄이 남았을 수 있다 (당기면 한 발을 버린다)
    if (this.need === 'rack') {
      return g.open || this.sure ? h('rack', '꽂기만 하면 안 나가요. 슬라이드를 당겨요', ['Space']) : h('rack', '약실이 비었다면 슬라이드를 당겨요', ['Space'], 'info');
    }
    if (this.need === 'open') return h('eject', '탄을 다 썼어요. 빈 탄창을 빼요', ['R']);
    // 빼기 전에 새 탄창부터 쥐었다 (주워서 손에 들어온 것은 아니다)
    if (g.grip && (this.swap || this.tried)) return h('swap', '바꾸려면 꽂힌 탄창부터 빼요', ['R'], this.tried ? 'warn' : 'info');
    // 다시 시작해 열린 총이 돌아오면 꽂힌 탄창에 탄이 있는지 알 수 없다. 당겨 보면 안다
    if (g.open) return h('open', '슬라이드가 열려 있어요. 당겨 봐요', ['Space']);
    if (this.need === 'dry') return h('dry', '찰칵. 다 썼다면 탄창을 빼요', ['R']);
    return null;
  }
}
