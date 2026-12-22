// 지금 도움이 될 한 줄: 보이는 상태(snapshot)와 사건만 보고 고른다. 숨긴 탄 수는 쓰지 않는다. DOM 을 쓰지 않는다 (node 로 시험한다).
// 스스로 세 번 해낸 것은 다시 말하지 않는다. 단, 총이 막힌 채 한참 멈춰 있으면 다시 알려 준다.
import type { RoomMsg, SnapMsg } from '../shared/protocol.ts';
import { ENEMY, TILE } from '../shared/game.ts';

export type Tone = 'info' | 'warn' | 'danger';
export interface Hint { id: string; text: string; keys: string[]; tone: Tone }
export type Verbosity = 'full' | 'short' | 'off';
/** 이만큼 해냈으면 배운 것으로 본다 */
export const LEARNED = 3;
/** 배운 뒤에도 총이 막힌 채 이만큼(초) 지나면 다시 말한다 */
const STUCK = 4;
/** 책상이 이 안에 있으면 숨을 수 있다 (px) */
const NEAR_DESK = 90;
/** 사건 → 배운 것 */
const DONE: Record<string, string[]> = {
  unjam: ['jam'], eject: ['eject', 'dry'], grab: ['grab'], insert: ['insert'], rack: ['rack', 'open'], pickup: ['floor'], takedown: ['melee', 'armor'], door: ['door']
};

/** 문은 어느 쪽인가 (가장 가까운 문 타일. 없으면 오른쪽으로 본다) */
function doorSide(r: RoomMsg, x: number): 'A' | 'D' { const i = r.tiles.indexOf('3'); return i >= 0 && ((i % r.w) + 0.5) * TILE < x ? 'A' : 'D'; }

/** 발 옆 가까이에 숨을 책상이 있는가 */
export function deskNear(r: Pick<RoomMsg, 'w' | 'tiles'> | null, x: number, y: number): boolean {
  if (!r) return false;
  const ty = Math.floor((y - 4) / TILE), a = Math.max(0, Math.floor((x - NEAR_DESK) / TILE)), b = Math.min(r.w - 1, Math.floor((x + NEAR_DESK) / TILE));
  for (let tx = a; tx <= b; tx++) if (r.tiles[ty * r.w + tx] === '2') return true;
  return false;
}

export class Guide {
  /** 해낸 횟수 (화면이 저장해 두었다가 다음에 다시 넣는다) */
  done: Record<string, number> = {};
  private need: 'rack' | 'dry' | 'open' | null = null;
  private stuck = 0; private stuckId = ''; private armor: '' | 'legacy' | 'monolith' = ''; private armorT = 0; private rackT = 0;
  private wasSlow = false; private wasCheck = false; private threat = 0; private last: Hint | null = null; private hold = 0; private calm = 0; private fresh = false;

  /** 새 판 · 새 방 · 다시 시작: 하던 말은 잊는다 (배운 것은 그대로) */
  reset() { this.need = null; this.stuck = 0; this.armor = ''; this.threat = 0; this.last = null; this.hold = 0; this.calm = 0; this.fresh = false; }
  private add(id: string) { this.done[id] = Math.min(99, (this.done[id] ?? 0) + 1); }
  private known(id: string) { return (this.done[id] ?? 0) >= LEARNED; }

  update(s: SnapMsg, events: readonly string[], dt: number, room: RoomMsg | null, level: Verbosity = 'full'): Hint | null {
    this.learn(s, events, dt);
    const h = s.dead || s.won || level === 'off' ? null : this.choose(s, room, dt, level);
    // 급하지 않은 말은 잠깐(1.2초) 남겨 둔다: 한 틱마다 바뀌면 읽을 수 없다
    this.hold = Math.max(0, this.hold - dt);
    if (h?.id !== this.last?.id) { if (!h && this.last?.tone === 'info' && this.hold > 0 && !s.dead) return this.last; this.hold = 1.2; }
    return (this.last = h);
  }

  private learn(s: SnapMsg, events: readonly string[], dt: number) {
    for (const e of events) {
      for (const id of DONE[e] ?? []) this.add(id);
      if (e === 'insert') { this.need = 'rack'; this.rackT = 0; }
      else if (e === 'dry') this.need = this.need ?? 'dry';
      // 방금 뒤로 멈춤: 그 순간 탄창은 반드시 비어 있다 (당기기 뒤에 오면 당기기보다 나중에 본다)
      else if (e === 'slide-lock') this.need = 'open';
      else if (e === 'rack' || e === 'rack-waste' || e === 'unjam' || e === 'fire' || e === 'eject') this.need = null;
      if (e === 'ricochet') { this.armor = s.enemies.some(q => q.kind === 'monolith') ? 'monolith' : 'legacy'; this.armorT = 3; }
      if (e === 'hit') this.threat = 0;
      if (e === 'enemy-fire' && this.threat > 0) { this.threat = 0; this.add('dodge'); } // 겨눠졌는데 맞지 않았다
      if (e === 'pickup') this.fresh = true;
    }
    if (s.dead) { this.need = null; this.armor = ''; }
    if (s.slowmo && !this.wasSlow) this.add('slow'); this.wasSlow = s.slowmo;
    if (s.ammo && !this.wasCheck) { this.add('check'); this.fresh = false; } this.wasCheck = !!s.ammo;
    this.armorT -= dt; if (this.armorT <= 0) this.armor = '';
    this.rackT += dt; if (this.need === 'rack' && this.rackT > 4 && !s.gun.open) this.need = null;
    const aimed = s.enemies.some(e => e.aim !== null && e.seen); if (aimed) this.threat = 0.4; else this.threat = Math.max(0, this.threat - dt);
    this.calm = s.enemies.some(e => e.aim !== null || e.alert) ? 0 : this.calm + dt;
  }

  private choose(s: SnapMsg, room: RoomMsg | null, dt: number, level: Verbosity): Hint | null {
    const g = this.gunHint(s);
    if (g?.id !== this.stuckId) { this.stuckId = g?.id ?? ''; this.stuck = 0; } else this.stuck += dt;
    if (g && (!this.known(g.id) || this.stuck > STUCK)) return g;
    if (this.armor === 'monolith') return { id: 'vent', text: '방패에 튕겨요. 통풍구가 열릴 때만 맞아요', keys: [], tone: 'warn' };
    if (this.armor === 'legacy' && !this.known('armor')) return { id: 'armor', text: '앞이 단단해요. 뒤에서 쏘거나 붙어서 제압해요', keys: ['V'], tone: 'warn' };
    if (level !== 'full') return null;
    const p = s.p, aims = s.enemies.filter(e => e.aim !== null && e.seen);
    if (aims.length >= 2 && s.meter > 0.35 && !s.slowmo && !this.known('slow')) return { id: 'slow', text: '여럿이 겨눠요. 누르는 동안 시간이 느려져요', keys: ['Shift'], tone: 'danger' };
    if (aims.length && !this.known('dodge')) {
      const spread = aims.some(e => ENEMY[e.kind].pellets > 1), desk = p.ground && deskNear(room, p.x, p.y);
      if (desk) return p.crouch ? null : { id: 'cover', text: '책상 뒤에서 숙이면 조준이 풀려요', keys: ['S'], tone: 'danger' };
      return spread ? {
        id: 'fan', text: '탄이 넓게 퍼져요. 부채꼴 밖으로 나가요', keys: ['A', 'D'], tone: 'danger'
      } : { id: 'dodge', text: '쏘는 순간 숙이거나 뛰어서 피해요', keys: ['S', 'W'], tone: 'danger' };
    }
    if (
      !this.known('melee') && s.enemies.some(
        e => !ENEMY[e.kind].boss && !ENEMY[e.kind].flying && !e.alert && e.aim === null && Math.abs(e.x - p.x) < 80 && Math.abs(e.y - p.y) < 24
      )
    ) return { id: 'melee', text: '아직 나를 못 봤어요. 붙어서 제압해요', keys: ['V'], tone: 'info' };
    if (this.fresh && this.calm > 1 && !this.known('check')) return { id: 'check', text: '꾹 누르면 남은 탄이 보여요', keys: ['Q'], tone: 'info' };
    if (room && !s.enemies.length && this.calm > 2.5 && !this.known('door') && !s.prompt) return {
      id: 'door', text: '조용해졌어요. 다음 문으로 가요', keys: [doorSide(room, p.x)], tone: 'info'
    };
    return null;
  }

  /** 총이 바로 쏠 수 없는 상태일 때 할 일 */
  private gunHint(s: SnapMsg): Hint | null {
    const g = s.gun, h = (id: string, text: string, keys: string[], tone: Tone = 'warn'): Hint => ({ id, text, keys, tone });
    if (g.jammed) return h('jam', '총이 걸렸어요. 슬라이드를 당겨요', ['Space'], 'danger');
    if (!g.magIn) {
      if (g.grip) return h('insert', '쥔 탄창을 총에 꽂아요', ['F']);
      const have = g.slots.flatMap((v, i) => (v ? [String(i + 1)] : []));
      if (have.length) return h('grab', '새 탄창을 손에 쥐어요', have.slice(0, 2));
      return s.mags.length ? h('floor', '탄창이 없어요. 바닥에서 주워요', ['E']) : h('floor', '탄창이 없어요. 붙어서 제압할 수 있어요', ['V']);
    }
    // 꽂은 뒤: 슬라이드가 열려 있으면 반드시 당겨야 하고, 닫혀 있으면 약실에 탄이 남았을 수 있다 (당기면 한 발을 버린다)
    if (this.need === 'rack') return g.open ? h('rack', '꽂기만 하면 안 나가요. 슬라이드를 당겨요', ['Space']) : h('rack', '약실이 비었다면 슬라이드를 당겨요', ['Space'], 'info');
    if (this.need === 'open') return h('eject', '탄을 다 썼어요. 빈 탄창을 빼요', ['R']);
    // 다시 시작해 열린 총이 돌아오면 꽂힌 탄창에 탄이 있는지 알 수 없다. 당겨 보면 안다
    if (g.open) return h('open', '슬라이드가 열려 있어요. 당겨 봐요', ['Space']);
    if (this.need === 'dry') return h('dry', '찰칵. 다 썼다면 탄창을 빼요', ['R']);
    return null;
  }
}
