// 화면에 그릴 것: 시뮬레이션 상태에서 화면에 필요한 것을 골라 낸다.
// - 탄 수는 점검(git status)할 때만 담는다 (직접 세는 게임)
// - 벽 · 책상 너머의 적 · 탄 · 탄창도 담되, 주인공 시야선 밖이면 seen=false 로 표시한다 (화면은 살짝 흐리게 그린다)
// 판정과 점수 검증은 서버가 입력 기록을 다시 돌려서 한다 (replay.ts).
import { State, Alarm, Enemy, EnemyKind, CHECK_TIME, ENEMY, visible, clear, pEye, score, recordTime, bossOf, interactTarget } from './game.ts';
import { ROOMS, type BossKind, type Theme } from './level.ts';
import { GunEvent } from './gun.ts';

export interface RoomMsg {
  t: 'room'; room: number; rooms: number; name: string; w: number; h: number;
  tiles: string;   // 0 빈칸, 1 벽, 2 책상, 3 문, 4 유리
  decor: { kind: 'lamp' | 'rack' | 'window'; x: number; y: number }[];
  /** 막 (1~3) · 막의 첫 방이면 제목 카드 문구 · 어두운 방인가 · 보스 */
  act: number; intro: string | null; dark: boolean; boss: BossKind | null;
  /** 배경 */
  theme: Theme;
  /** 전등 스위치 자리 (벽에 붙은 판) */
  switches: { x: number; y: number }[];
}
export interface AmmoView { chamber: number; mag: number | null; slots: (number | null)[]; grip: number | null }
/**
 * seen: 주인공에게 또렷이 보이는가 (시야선 밖이거나 어두운 방에서 멀면 화면이 살짝 흐리게 그린다)
 * vuln: 맞힐 수 있는가 (모놀리스는 통풍구가 열렸을 때만) · fade: 순간이동 중의 보이는 정도 (월요일 아침)
 */
export interface EnemyView { id: number; kind: EnemyKind; x: number; y: number; dir: 1 | -1; aim: number | null; grabbed: boolean; seen: boolean; vuln: boolean; fade: number;
  /** 남은 체력 (0~1. 맞았을 때 번쩍이고 비틀거리게) · 나를 알아챘는가 · 보스의 행동 단계 */
  hp: number; alert: boolean; phase: Enemy['phase'];
  /** 쏘기까지 얼마나 겨눴는가 (0~1, 쏘는 중이면 1) · 보스 단계의 남은 시간(초) */
  wind: number; left: number }
export interface SnapMsg {
  t: 'snap';
  p: { x: number; y: number; vy: number; ground: boolean; crouch: boolean; face: 1 | -1; hp: number; hurt: boolean; melee: boolean };
  aim: number; dead: boolean; slowmo: boolean; meter: number;
  enemies: EnemyView[];
  /** 보이는 탄. vx · vy 는 날아가는 방향 · 속도 (화면이 방향대로 돌리고, 틱 사이를 이어 그린다) */
  bullets: { id: number; x: number; y: number; vx: number; vy: number; enemy: boolean; seen: boolean }[];
  mags: { id: number; x: number; y: number; seen: boolean }[];
  items: { id: number; kind: 'coffee'; x: number; y: number; seen: boolean }[];
  /** 경보기: 부서졌는지, 울리는 중이면 남은 시간 (아니면 -1) */
  sirens: { id: number; x: number; y: number; alive: boolean; t: number }[];
  /** 방의 불 · 깨진 유리 타일 번호 */
  lights: boolean; broken: number[];
  /** 이 방의 보스 (살아 있으면) */
  boss: { name: string; hp: number; max: number } | null;
  /** 기록 시간 (걸린 시간 + 재시도 × 10초, 밀리초) */
  record: number;
  flashes: { x: number; y: number; enemy: boolean }[];
  impacts: { x: number; y: number }[];
  /**
   * 총의 보이는 상태: 탄창이 꽂혔는지, 슬라이드가 뒤로 멈췄는지, 걸렸는지(배출구에 탄피가 낌), 칸마다 탄창이 있는지, 손에 쥐었는지.
   * 탄 수는 없다 (뒤로 멈춘 슬라이드는 실제 권총처럼 탄창이 비었다는 것을 보여 준다)
   */
  gun: { magIn: boolean; open: boolean; jammed: boolean; slots: boolean[]; grip: boolean; busy: number };
  alarm: Alarm;
  /** 지금 E 로 할 수 있는 일과 그 자리 (없으면 null) */
  prompt: { kind: 'door' | 'locked' | 'switch' | 'mag'; x: number; y: number } | null;
  ammo: AmmoView | null;
  checking: number;
  events: GunEvent[]; log: string[];
  room: number; kills: number; deaths: number; time: number; won: boolean; score: number;
}

export function roomMsg(s: State): RoomMsg {
  let tiles = ''; for (let i = 0; i < s.map.w * s.map.h; i++) tiles += s.map.tiles[i];
  const def = ROOMS[s.room];
  return { t: 'room', room: s.room, rooms: ROOMS.length, name: def.name, w: s.map.w, h: s.map.h, tiles, decor: s.map.decor,
    act: def.act, intro: def.intro ?? null, dark: !!def.dark, boss: def.boss ?? null, theme: def.theme ?? 'office', switches: s.map.switches };
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

export function snapshot(s: State): SnapMsg {
  const g = s.gun, p = s.p, eye = pEye(p);
  // 또렷이 보이는가: 시야선 안이고, 불이 꺼졌으면 가까이(220px) 있거나 총을 쏘는 중일 때
  const near = (x: number, y: number) => s.lights || Math.abs(x - p.x) + Math.abs(y - p.y) < 220;
  const sees = (x: number, y: number) => near(x, y) && clear(s.map, eye.x, eye.y, x, y);
  return {
    t: 'snap',
    p: { x: p.x, y: p.y, vy: p.vy, ground: p.onGround, crouch: p.crouch, face: p.face, hp: p.hp, hurt: p.invuln > 0, melee: p.melee > 0 },
    aim: r2(s.aim), dead: s.dead > 0, slowmo: s.slowmo, meter: r2(s.meter),
    enemies: s.enemies.filter(e => e.hp > 0).map(e => ({
      id: e.id, kind: e.kind, x: r1(e.x), y: r1(e.y), dir: e.dir,
      aim: e.aimT > 0 || e.burst > 0 ? r2(e.aimAng) : null, grabbed: p.melee > 0 && p.meleeTarget === e.id,
      seen: visible(s, e) && (near(e.x, e.y) || e.burst > 0),
      vuln: e.kind === 'monolith' ? e.phase === 'vent' : !(e.kind === 'monday' && (e.phase === 'warp' || e.phase === 'appear')),
      fade: e.kind !== 'monday' ? 1 : e.phase === 'warp' ? r2(Math.max(0, e.phaseT / 0.6)) : e.phase === 'appear' ? r2(1 - Math.max(0, e.phaseT / 0.4)) : 1,
      hp: r2(e.hp / ENEMY[e.kind].hp), alert: e.sees || e.heard > 0, phase: e.phase,
      wind: e.burst > 0 ? 1 : e.aimT > 0 ? r2(1 - e.aimT / ENEMY[e.kind].telegraph) : 0, left: e.kind === 'monolith' ? r2(Math.max(0, e.phaseT)) : 0,
    })),
    bullets: s.bullets.map(b => ({ id: b.id, x: r1(b.x), y: r1(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy), enemy: b.enemy, seen: sees(b.x, b.y) })),
    mags: s.mags.map(m => ({ id: m.id, x: m.x, y: m.y, seen: sees(m.x, m.y - 6) })),
    items: s.items.map(it => ({ id: it.id, kind: it.kind, x: it.x, y: it.y, seen: sees(it.x, it.y - 8) })),
    sirens: s.sirens.map(a => ({ id: a.id, x: a.x, y: a.y, alive: a.alive, t: a.alive && !a.fired && a.t >= 0 ? r2(a.t) : -1 })),
    lights: s.lights, broken: [...s.broken],
    boss: (() => { const b = bossOf(s); return b ? { name: ENEMY[b.kind].label, hp: b.hp, max: ENEMY[b.kind].hp } : null; })(),
    record: recordTime(s),
    flashes: s.flashes.map(f => ({ x: r1(f.x), y: r1(f.y), enemy: f.enemy })),
    impacts: s.impacts.map(i => ({ x: r1(i.x), y: r1(i.y) })),
    gun: { magIn: g.mag !== null, open: g.open, jammed: g.jammed, slots: g.slots.map(v => v !== null), grip: g.grip !== null, busy: r2(g.busy) },
    alarm: s.alarm,
    prompt: (() => { const t = s.dead > 0 || s.won ? null : interactTarget(s); return t && { kind: t.kind, x: t.x, y: t.y }; })(),
    ammo: s.checkHold >= CHECK_TIME ? { chamber: g.chamber ? 1 : 0, mag: g.mag, slots: [...g.slots], grip: g.grip } : null,
    checking: r2(Math.min(1, s.checkHold / CHECK_TIME)),
    // 적 총소리는 벽 너머에서도 들린다 (소리일 뿐 위치는 아니다)
    events: s.events, log: s.log.map(l => l.text),
    room: s.room, kills: s.kills, deaths: s.deaths, time: Math.floor(s.time), won: s.won, score: score(s),
  };
}
