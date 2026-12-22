// 이야기 진행: 스냅샷과 사건을 보고 채널의 대사를 고르고, 가까이 간 소품을 읽어 주고, 사건 기록을 연다.
// 시뮬레이션은 읽기만 한다. DOM 을 쓰지 않는다 (node 로 시험한다). 저장소는 밖에서 넣어 준다.
//
// 차례: 보스 > 경보 > 첫 걸림 · 첫 빈 총 > 체력 1 · 쓰러짐 > 방 입장 > 소품을 읽은 뒤 > 처음 보는 적 > 나머지. 한 줄 2.6초.
// 들킨 상태면 4초까지 미뤘다가 버린다. MUST 는 버리지 않고 조용해질 때까지 기다린다.
// 경보 · 첫 걸림 · 첫 빈 총 · 체력 1 · 쓰러짐은 '지금 당장의 일'이라 들킨 상태에서도 바로 말한다 (경보는 들켰을 때만 울리고 3초 만에 끝난다).
// 보스의 half 는 엄폐할 틈을 4초까지 기다렸다가, 그래도 조용해지지 않으면 말한다 (보스전은 끝날 때까지 들킨 상태일 수 있다).
// 보스의 down 은 누구보다 먼저, 뜸 없이 1.5초 간격으로 말한다 (문까지 몇 초면 간다). 그래도 못다 한 줄은 leftover() 로 꺼내 장면으로 보여 준다.
// 나래는 '연결이 끊겼습니다'(enter.14) 뒤로는 말하지 않는다.
import { ROOMS, TILE, parseRoom } from '../../shared/level.ts';
import type { SnapMsg } from '../../shared/protocol.ts';
import type { ChatLine } from '../contracts.ts';
import { fill, valuesOf } from './clock.ts';
import { NAMETAG, RICOCHET } from './data-text.ts';
import { PROPS, type PropDef } from './data-props.ts';
import { CHAT } from './text.ts';

/** 한 줄의 간격(초) · 서둘러야 하는 말의 간격 */
export const LINE_TIME = 2.6, QUICK_TIME = 1.5, HOLD_TIME = 4, TAG_TIME = 2.2;
/** 소품: 이 거리(px) 안에 서면 읽히고, 이만큼 멀어지면 덮는다 */
const NEAR = 26, FAR = 44;
/** 화면에 들어오는 가로 거리 (px) */
const SIGHT = 330;
const RANK = { down: 82, boss: 80, siren: 70, gun: 60, body: 50, enter: 40, read: 30, first: 20, etc: 10 } as const;
type Rank = keyof typeof RANK;
/** 버리지 않고 조용해질 때 꼭 보이는 것 (이야기의 뼈대) */
export const MUST: ReadonlySet<string> = new Set(['enter.01', 'enter.05', 'enter.13', 'enter.14', 'read.ctrl.history', 'read.exec.order', 'read.exec.slide', 'read.roof.rule',
  ...['merge', 'monolith', 'monday'].flatMap(b => [`boss.${b}.half`, `boss.${b}.down`])]);
/** 이야기를 꺼도 남는 것 (놓치면 다치거나 쏘지 못하는 안내) */
const PLAY: ReadonlySet<string> = new Set(['siren.ring', 'gun.jam', 'gun.slidelock']);

interface Block {
  id: string; lines: ChatLine[]; i: number; rank: number; must: boolean;
  /** 들킨 채 기다린 시간 · 그만큼 지나면: 버림 · 그래도 말함 · 계속 기다림 */
  held: number; limit: number; then: 'drop' | 'say' | 'wait';
  /** 말하기 전에 뜸 들이는 시간 · 다음 줄까지의 간격 · 이 말을 꺼내게 한 적의 번호 */
  delay: number; pace: number; foe?: number;
}
export interface StoryStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
const RUNS = 'hr-story-runs', TAGS = 'hr-story-tags';

export class Director {
  /** 지금 가까이에서 읽고 있는 소품 (없으면 null). (x, y) = 소품 칸의 바닥 가운데 (시뮬레이션 좌표) */
  reading: { id: string; title: string; lines: string[]; x: number; y: number } | null = null;
  /** 처음 본 적의 이름표 (브라우저마다 종류별로 한 번, 2.2초). id = 스냅샷의 적 번호 */
  tag: { id: number; kind: string; name: string; tip: string; left: number } | null = null;
  /** 나래가 끊겼는가 (옥상 단말기 사용법을 읽었거나 옥상에 왔다): 나래의 줄 대신 자동 답장이 나온다 */
  offline = false;
  private on = true; private queue: Block[] = []; private gap = 0; private wait = LINE_TIME; private last = 0; private record = 0;
  private said = new Set<string>(); private met = new Set<string>(); private known: Set<string>; private missed = new Set<number>(); private room = -1; private runs = 0;
  private prev: SnapMsg | null = null; private near: { p: PropDef; t: number; told: boolean } | null = null;
  private hint: string | null = null;

  constructor(private emit: (l: ChatLine) => void, private meet: (codexId: string) => void, private store: StoryStore | null = null) { this.runs = this.count();
    this.known = new Set((this.load(TAGS) ?? '').split(',').filter(Boolean)); }

  /** 이야기 켜기 · 끄기. 끄면 채널 · 소품 · 이름표가 나오지 않는다 (경보와 첫 걸림 · 첫 빈 총의 안내만 남는다) */
  setEnabled(on: boolean) { this.on = on; if (!on) { this.queue = []; this.reading = null; this.near = null; this.tag = null; } }

  /** 새 판. 이어서 하기면 room = 하던 방: 지나온 방의 이야기는 이미 들은 것으로 친다 */
  reset(room = 0) {
    this.reading = null; this.tag = null; this.offline = room >= 14; this.queue = []; this.gap = this.last = this.record = 0; this.said.clear(); this.met.clear();
    this.missed.clear(); this.room = -1; this.prev = null; this.near = null; this.hint = null;
    if (room === 0) { this.runs = this.count(); this.save(RUNS, String(this.runs + 1)); return; }
    this.runs = Math.max(0, this.count() - 1); // 하던 판과 같은 변형
    for (let r = 0; r <= room; r++) this.said.add(enterId(r));
    for (let r = 0; r < room; r++) {
      const m = parseRoom(ROOMS[r]);
      for (const p of PROPS) if (p.room === r) this.said.add(`read.${p.id}`);
      for (const e of m.enemies) { this.said.add(`first.${e.kind}`);
        if (ROOMS[r].boss === e.kind) for (const k of ['half', 'down']) this.said.add(`boss.${e.kind}.${k}`); }
      if (m.alarms.length) for (const k of ['ring', 'again', 'off', 'reinforce']) this.said.add(`siren.${k}`);
      if (m.switches.length) for (const k of ['on', 'off']) this.said.add(`light.${k}`);
    }
  }

  /** 방에 들어왔다. attempt = 이 방에서 몇 번째 시도인가 (0 = 처음) */
  enter(room: number, _attempt: number) {
    if (room === this.room) return; // 다시 시도: 입장 대사를 되풀이하지 않는다
    // 지난 방에서 못다 한 말: 꼭 보여야 하는 것은 새 방의 입장 대사보다 먼저, 나머지는 버린다 (보스의 마지막 말은 leftover 가 이미 꺼냈다)
    this.queue = this.queue.filter(b => b.must && !b.id.startsWith('boss.')); for (const b of this.queue) b.rank = RANK.enter + 1;
    // 옥상에서는 곧 나래가 끊긴다: 나래의 마지막 말('배터리 1%야')은 들킨 채로도 서둘러 먼저 한다
    if (room === 14) for (const b of this.queue) if (b.id === 'enter.13' || b.id === 'read.roof.rule') Object.assign(b, { ...NOW, rank: RANK.enter + 2, pace: QUICK_TIME });
    this.room = room; this.prev = null; this.near = null; this.reading = null; this.tag = null;
    if (room >= 14) this.offline = true;
    for (const id of { 0: ['box', 'hotfix', 'channel'], 1: ['window'], 8: ['lift'], 14: ['terminal'] }[room] ?? []) this.unlock(id);
    this.push(enterId(room), 'enter', { delay: 0.8 });
  }

  /** 보스의 마지막 말 가운데 아직 하지 못한 줄을 꺼내 간다 (없으면 빈 목록). 방을 나서거나 완주할 때 그 방을 무대로 한 컷으로 보여 준다 */
  leftover(): ChatLine[] {
    const b = this.queue.find(q => q.id.startsWith('boss.') && q.id.endsWith('.down')); if (!b) return [];
    this.queue = this.queue.filter(q => q !== b); return b.lines.slice(b.i).map(l => this.told(l));
  }
  /** 새 시스템 문구가 있으면 한 번 돌려준다 (레거시 · 모놀리스에게 처음 튕겼을 때) */
  takeHint(): string | null { const h = this.hint; this.hint = null; return h; }
  /** 이야기 장면의 컷을 봤다 (Shot.id). 건너뛰었어도 본 것으로 친다 */
  saw(shotId: string | undefined) {
    const by: Record<string, string[]> = { 'act1.end.1': ['maru'], 'act1.end.2': ['clock'], 'act2.end.3': ['narae'], 'end.6': ['mag.after', 'clock.after', 'han'],
      'cookie.1': ['monday.after'], 'cookie.2': ['sin'] };
    for (const id of by[shotId ?? ''] ?? []) this.unlock(id);
  }

  /** 틱을 돌린 프레임마다. events = 이번 프레임까지 쌓인 시뮬레이션 사건 */
  frame(s: SnapMsg, events: readonly string[], dt: number) {
    if (s.room !== this.room) this.enter(s.room, 0);
    this.record = s.record;
    this.look(s); this.react(s, events); this.read(s, dt);
    if (this.tag && ((this.tag.left -= dt) <= 0 || !s.enemies.some(e => e.id === this.tag!.id))) this.tag = null;
    this.talk(s, dt); this.prev = s;
  }

  // ---------- 무엇에 반응하는가 ----------
  /** 처음 또렷이 본 적: 이름표 · 대사 · 도감 */
  private look(s: SnapMsg) {
    for (const e of s.enemies) {
      if (!e.seen || Math.abs(e.x - s.p.x) > SIGHT) continue;
      this.unlock(e.kind);
      if (e.kind === 'merge' || e.kind === 'monolith' || e.kind === 'monday') continue; // 소개 카드는 방에 들어설 때 띄운다
      const t = NAMETAG[e.kind];
      if (t && this.on && !this.tag && !this.known.has(e.kind)) { this.tag = { id: e.id, kind: e.kind, ...t, left: TAG_TIME }; this.known.add(e.kind);
        this.save(TAGS, [...this.known].join(',')); }
      if (!this.missed.has(e.id)) this.push(`first.${e.kind}`, 'first', { delay: 0.3, foe: e.id });
    }
  }
  private react(s: SnapMsg, events: readonly string[]) {
    const ev = new Set(events), was = this.prev, boss = ROOMS[s.room]?.boss;
    if (ev.has('siren')) { this.unlock('siren'); if (!this.push('siren.ring', 'siren', NOW)) this.push('siren.again', 'siren', NOW); }
    if (ev.has('siren-off') && was?.sirens.some(a => a.t >= 0 && !s.sirens.some(b => b.id === a.id && b.alive))) {
      this.queue = this.queue.filter(b => !b.id.startsWith('siren.r')); this.push('siren.off', 'siren'); }
    // 도와줄 봇이 이미 왔으면 '쏴!' 는 늦었다
    if (ev.has('reinforce')) { this.queue = this.queue.filter(b => b.id !== 'siren.ring' && b.id !== 'siren.again'); this.push('siren.reinforce', 'siren', NOW); }
    if (ev.has('switch')) { this.unlock('switch'); this.push(s.lights ? 'light.on' : 'light.off', 'etc'); }
    if (ev.has('jam')) this.push('gun.jam', 'gun', NOW);
    if (ev.has('slide-lock')) this.push('gun.slidelock', 'gun', NOW);
    if (ev.has('heal')) { this.unlock('coffee'); this.push('item.coffee', 'etc', { delay: 0.6 }); }
    if (ev.has('pickup')) this.unlock('mag');
    if (ev.has('glass')) this.unlock('glass');
    if (s.ammo) this.unlock('status');
    if (s.slowmo) this.unlock('focus');
    if (ev.has('ricochet')) { const k = boss === 'monolith' ? 'monolith' : 'legacy'; if (this.once(`ricochet.${k}`)) this.hint = RICOCHET[k]; }
    if (ev.has('dead')) {
      this.unlock('snapshot'); this.queue = this.queue.filter(b => b.must || b.rank === RANK.enter || b.rank === RANK.read);
      // 마지막 말을 다 하기 전에 쓰러졌으면 보스도 되살아난다: 다시 쓰러뜨렸을 때 처음부터 한다
      this.queue = this.queue.filter(b => b.rank !== RANK.down || !this.said.delete(b.id));
      if (s.deaths === 1 || s.deaths === 3 || s.deaths === 7) this.push(`death.${s.deaths}`, 'body', { ...NOW, delay: 0.5 });
    } else if (ev.has('hit') && s.p.hp === 1) this.push('hp.1', 'body', NOW);
    // 보스: 체력이 절반 이하가 된 순간 · 쓰러진 직후
    if (boss && s.boss && was?.boss && s.boss.hp <= s.boss.max / 2 && was.boss.hp > s.boss.max / 2) {
      // '읽은 사람 1' 은 '읽은 사람 0' 다음에 와야 한다
      for (const b of this.queue) if (boss === 'monday' && b.id === 'enter.14') Object.assign(b, { rank: RANK.boss + 1, limit: 0, then: 'say' });
      this.push(`boss.${boss}.half`, 'boss', { limit: HOLD_TIME, then: 'say' });
    }
    if (boss && ev.has('boss-down')) {
      // 쓰러진 뒤에는 맞지 않는 말(방 입장 · 절반)을 버린다. 다만 옥상의 '읽은 사람 0 → 1' 은 이 게임의 가장 중요한 순간이라 마지막 말 앞에 이어 붙인다
      const stale = (b: Block) => b.id === enterId(s.room) || b.id === `boss.${boss}.half`,
        rest = boss === 'monday' ? this.queue.filter(stale).flatMap(b => b.lines.slice(b.i)) : [];
      this.queue = this.queue.filter(b => !stale(b));
      if (this.push(`boss.${boss}.down`, 'down', { ...NOW, pace: QUICK_TIME })) this.queue.at(-1)!.lines.unshift(...rest);
    }
  }
  /** 소품: 가까이 서 있는 동안 읽힌다. 대사는 읽고 난 뒤 (0.9초 머물렀거나 지나쳤을 때) */
  private read(s: SnapMsg, dt: number) {
    if (!this.on || s.dead) { this.near = null; this.reading = null; return; }
    // 같은 층에 서 있거나, 그 층에서 뛰어오른 동안
    const far = (p: PropDef) => { const up = (p.row + 1) * TILE - s.p.y; return up < -20 || up > (s.p.ground ? 20 : 100) ? 1e9 : Math.abs(s.p.x - (p.col + 0.5) * TILE); };
    let best: PropDef | null = null, bd = NEAR; for (const p of PROPS) if (p.room === s.room) { const d = far(p); if (d <= bd) { bd = d; best = p; } }
    const n = this.near, tell = (q: { p: PropDef; told: boolean }) => { if (q.told) return; q.told = true; this.push(`read.${q.p.id}`, 'read');
      if (q.p.id === 'roof.rule') this.cut(); if (q.p.id === 'exec.order') this.unlock('clock.after'); };
    if (n && best !== n.p && (best || far(n.p) > FAR)) { tell(n); this.near = null; }
    if (best && !this.near) { this.near = { p: best, t: 0, told: false }; if (best.id.startsWith('note.')) this.unlock('notes'); }
    if (this.near) { const q = this.near; q.t += dt; if (q.t >= 0.9) tell(q); }
    const p = this.near?.p;
    if (p?.id !== this.reading?.id) this.reading = p ? { id: p.id, title: p.title, lines: [...p.lines], x: (p.col + 0.5) * TILE, y: (p.row + 1) * TILE } : null;
  }

  /** 나래의 배터리가 다 됐다: 줄 서 있던 나래의 말 가운데 뼈대가 아닌 것은 버린다 */
  private cut() { this.offline = true; this.queue = this.queue.filter(b => b.must || !b.lines.some(l => l.who === 'narae')); }

  // ---------- 말하기 ----------
  /** 이번 판에 처음이면 true */
  private once(id: string) { if (this.said.has(id)) return false; this.said.add(id); return true; }
  private unlock(id: string) { if (this.met.has(id)) return; this.met.add(id); this.meet(id); }
  /** 대사 묶음을 줄 세운다. 한 판에 한 번. 줄을 세웠으면 true */
  private push(id: string, rank: Rank, o: Partial<Pick<Block, 'limit' | 'then' | 'delay' | 'pace' | 'foe'>> = {}): boolean {
    if ((!this.on && !PLAY.has(id)) || this.said.has(id)) return false;
    const lines = [...this.pick(id)]; if (!lines.length) return false;
    this.said.add(id); const must = MUST.has(id);
    this.queue.push({ id, lines, i: 0, rank: RANK[rank], must, held: 0, limit: HOLD_TIME, then: must ? 'wait' : 'drop', delay: 0, pace: LINE_TIME, ...o }); return true;
  }
  /** 변형을 고른다: 나래가 끊긴 뒤면 .auto, 3막의 커피, 판 수로 돌려 쓰는 /a /b */
  private pick(id: string): ChatLine[] {
    if (this.offline && id !== 'read.roof.rule') {
      if (CHAT[`${id}.auto`]) return CHAT[`${id}.auto`];
      const all = this.variant(id), rest = all.filter(l => l.who !== 'narae');
      return rest.length < all.length && rest.every(l => l.who === 'sin') ? [] : rest; // 대꾸할 사람이 없는 혼잣말은 하지 않는다
    }
    if (id === 'item.coffee' && this.room >= 10) return CHAT['item.coffee.act3'];
    return this.variant(id);
  }
  private variant(id: string): ChatLine[] { const v = ['a', 'b', 'c'].filter(k => CHAT[`${id}/${k}`]); return CHAT[v.length ? `${id}/${v[this.runs % v.length]}` : id] ?? []; }

  private told(l: ChatLine): ChatLine { return { who: l.who, text: fill(l.text, valuesOf(this.record)) }; }
  private say(b: Block) {
    const l = b.lines[b.i++]; if (l === CUT_LINE) this.queue = this.queue.filter(q => q === b || !q.lines.some(k => k.who === 'narae')); // 남은 나래의 말은 버린다
    this.gap = this.wait = b.pace; this.last = b.rank; this.emit(this.told(l));
  }
  private talk(s: SnapMsg, dt: number) {
    this.gap = Math.max(0, this.gap - dt);
    const hot = s.alarm === 'alarmed' && !s.dead, late = (b: Block) => hot && b.held >= b.limit,
      top = (a: Block[]) => a.reduce<Block | null>((x, y) => (x && x.rank >= y.rank ? x : y), null);
    for (const b of this.queue) { b.delay -= dt; if (hot) b.held += dt; }
    this.queue = this.queue.filter(b => {
      if (b.then !== 'drop' || !late(b)) return true;
      // 한 줄도 못 했으면 다음에 다시 기회를 준다 (적은 다른 적을 만났을 때)
      if (b.i === 0 && /^(first|read)\./.test(b.id)) { this.said.delete(b.id); if (b.foe !== undefined) this.missed.add(b.foe); }
      return false;
    });
    const ready = this.queue.filter(b => b.delay <= 0 && (!hot || (b.then === 'say' && late(b)))), going = top(ready.filter(b => b.i > 0)); let b = top(ready); if (!b) return;
    // 하던 말은 끝까지 한다. 더 급한 '지금 당장의 일'만 끼어든다
    const barge = b.then === 'say' && b.i === 0; if (going && b !== going && !(barge && b.rank > going.rank)) b = going;
    if (this.gap > 0 && !(barge && b.i === 0 && b.rank > this.last && this.gap < this.wait - 0.5)) return;
    this.say(b); if (b.i >= b.lines.length) this.queue = this.queue.filter(o => o !== b);
  }

  // ---------- 저장 ----------
  private count() { return Math.max(0, Math.floor(Number(this.load(RUNS)) || 0)); }
  private load(k: string) { try { return this.store?.getItem(k) ?? null; } catch { return null; } }
  private save(k: string, v: string) { try { this.store?.setItem(k, v); } catch { /* 저장하지 못해도 이야기는 나온다 */ } }
}
/** '나래 님의 연결이 끊겼습니다' */
const CUT_LINE = CHAT['enter.14'][0];
const enterId = (room: number) => `enter.${String(room).padStart(2, '0')}`;
/** 지금 당장의 일: 들킨 상태에서도 바로 말한다 */
const NOW = { limit: 0, then: 'say' } as const;
