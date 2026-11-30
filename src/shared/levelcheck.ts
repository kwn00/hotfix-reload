// 레벨 검사 도구: 방을 실제 물리(movePlayer)로 끝까지 갈 수 있는지, 탄이 모자라지 않은지 등을 본다.
// 테스트(level.test.ts)와 레벨을 만들 때 함께 쓴다.
import { movePlayer, PLAYER, TICK, solid, ENEMY, type Body } from './game.ts';
import { ROOMS, parseRoom, TILE, T_DOOR, type RoomDef, type Parsed } from './level.ts';

type Act = { mx: number; jump: boolean; crouch: boolean; hold: number; release: number };
/** 땅에 선 상태에서 해 볼 수 있는 동작들: 걷기 · 숙여 걷기 · 점프(방향 · 누르는 시간 여러 가지) */
const ACTIONS: Act[] = [];
for (const mx of [-1, 1]) {
  ACTIONS.push({ mx, jump: false, crouch: false, hold: 4, release: 0 });
  ACTIONS.push({ mx, jump: false, crouch: true, hold: 6, release: 0 });
  for (const hold of [0, 4, 8, 14, 22, 40]) ACTIONS.push({ mx, jump: true, crouch: false, hold, release: 40 });
}
ACTIONS.push({ mx: 0, jump: true, crouch: false, hold: 0, release: 40 });

function touchesDoor(m: Parsed, b: Body) {
  const h = b.crouch ? PLAYER.crouch : PLAYER.stand;
  const tx0 = Math.floor((b.x - PLAYER.w / 2 - 4) / TILE), tx1 = Math.floor((b.x + PLAYER.w / 2 + 4) / TILE);
  const ty0 = Math.floor((b.y - h) / TILE), ty1 = Math.floor((b.y - 1) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (m.tiles[ty * m.w + tx] === T_DOOR) return true;
  return false;
}

/** 시작 자리에서 물리로 갈 수 있는 땅 위 자리들 (4px 단위로 묶는다). 문에 닿을 수 있는지도 돌려준다 */
export function reach(m: Parsed, maxStates = 40000): { door: boolean; states: number; points: { x: number; y: number }[] } {
  const key = (b: Body) => `${Math.round(b.x / 4)},${Math.round(b.y)},${b.crouch ? 1 : 0}`;
  const start: Body = { x: m.start.x, y: m.start.y, vy: 0, onGround: true, crouch: false };
  // 시작 자리에서 땅에 내려앉힌다
  for (let i = 0; i < 60 && !start.onGround; i++) movePlayer(m, start, { mx: 0, jump: false, crouch: false }, TICK);
  const seen = new Set([key(start)]), queue = [start], points: { x: number; y: number }[] = [];
  let door = touchesDoor(m, start);
  while (queue.length && seen.size < maxStates) {
    const b0 = queue.shift()!;
    points.push({ x: b0.x, y: b0.y });
    for (const a of ACTIONS) {
      const b = { ...b0 };
      let t = 0, touched = false;
      // 누르는 동안
      for (; t < Math.max(1, a.hold); t++) { movePlayer(m, b, { mx: a.mx, jump: a.jump && t === 0, crouch: a.crouch }, TICK); if (touchesDoor(m, b)) touched = true; }
      // 놓고 내려앉을 때까지
      for (let k = 0; k < a.release && !b.onGround; k++) { movePlayer(m, b, { mx: 0, jump: false, crouch: false }, TICK); if (touchesDoor(m, b)) touched = true; }
      if (!b.onGround) continue;
      if (touched || touchesDoor(m, b)) door = true;
      const k = key(b);
      if (!seen.has(k)) { seen.add(k); queue.push(b); }
    }
  }
  return { door, states: seen.size, points };
}

export interface RoomIssue { room: number; name: string; problem: string }

/** 방 하나의 모양 검사 (물리 검사 제외) */
export function checkShape(def: RoomDef, index: number): string[] {
  const out: string[] = [];
  const m = parseRoom(def);
  if (def.rows.length !== 12) out.push(`높이가 12줄이 아님 (${def.rows.length})`);
  if (!def.rows.every(r => r.length === def.rows[0].length)) out.push('줄 길이가 다름');
  if (def.rows[0].length < 30 || def.rows[0].length > 70) out.push(`폭이 30~70 이 아님 (${def.rows[0].length})`);
  if (def.rows.join('').split('P').length !== 2) out.push('시작 자리 P 가 하나가 아님');
  if (!m.tiles.includes(T_DOOR)) out.push('문 D 가 없음');
  if (!solid(m, m.start.x, m.start.y + 4)) out.push('시작 자리 아래가 바닥이 아님');
  for (const e of m.enemies) {
    if (ENEMY[e.kind].flying) continue;
    if (!solid(m, e.x, e.y + 4)) out.push(`${e.kind} 가 공중에 있음 (${Math.floor(e.x / TILE)},${Math.floor(e.y / TILE) - 1})`);
  }
  for (const g of [...m.mags, ...m.coffees, ...m.spawns, ...m.anchors]) if (!solid(m, g.x, g.y + 4)) out.push(`물건 · 자리가 공중에 있음 (${Math.floor(g.x / TILE)},${Math.floor(g.y / TILE) - 1})`);
  const bosses = m.enemies.filter(e => ENEMY[e.kind].boss);
  if (def.boss && bosses.length !== 1) out.push(`보스방인데 보스 B 가 하나가 아님 (${bosses.length})`);
  if (!def.boss && bosses.length) out.push('보스방이 아닌데 보스가 있음');
  if (def.boss === 'monday' && m.anchors.length < 3) out.push('월요일 아침 방에는 순간이동 자리 T 가 3곳 이상 필요');
  if (m.alarms.length && !m.spawns.length) out.push('경보기 A 가 있는데 지원 병력 자리 R 이 없음');
  if (def.dark && !m.switches.length) out.push('어두운 방인데 스위치 X 가 없음');
  // 경보기 · 스위치는 벽 앞(빈칸)에 둔다
  for (const x of [...m.switches, ...m.alarms]) if (solid(m, x.x, x.y)) out.push('스위치 · 경보기가 벽 속에 있음');
  void index;
  return out;
}

/**
 * 탄 계산 (어림): 적을 모두 쓰러뜨린다고 치고, 들고 시작하는 탄 + 바닥 탄창 + 쓰러뜨린 적이 떨어뜨리는 탄창이
 * 필요한 탄(적 체력 × 1.6, 빗나감 포함)보다 늘 많아야 한다. 방마다 누적으로 본다.
 */
export function ammoBudget(rooms: readonly RoomDef[]): { room: number; balance: number }[] {
  let have = 8 + 1 + 16; // 꽂힌 탄창 8 + 약실 1 + 칸 두 개
  const out: { room: number; balance: number }[] = [];
  rooms.forEach((def, i) => {
    const m = parseRoom(def);
    let need = 0, kills = 0;
    // 빗나감 · 방패에 튕김을 넉넉히: 보통 적은 체력 × 1.8, 레거시는 × 2.5, 모놀리스는 × 2.2
    for (const e of m.enemies) { need += ENEMY[e.kind].hp * (e.kind === 'legacy' ? 2.5 : e.kind === 'monolith' ? 2.2 : 1.8); if (!ENEMY[e.kind].boss) kills++; }
    if (def.boss === 'merge') need += 6 * 1.8; // 보스가 부르는 졸개 (떨어뜨리는 탄은 적다)
    if (def.boss === 'monday') need += 3 * 1.8;
    // 경보기가 울리면 지원 병력 (R 자리마다 하나)
    if (m.alarms.length) { need += m.spawns.length * 1.8; kills += m.spawns.length; }
    // 바닥 탄창 평균 5.5발, 적이 떨어뜨리는 탄창 60% × 평균 4발. 방을 나갈 때 칸이 모자라 버리는 탄은 따지지 않는다
    have += m.mags.length * 5.5 + kills * 0.6 * 4 - need;
    out.push({ room: i, balance: Math.round(have) });
  });
  return out;
}

export function checkAll(rooms: readonly RoomDef[] = ROOMS): RoomIssue[] {
  const issues: RoomIssue[] = [];
  rooms.forEach((def, i) => {
    for (const p of checkShape(def, i)) issues.push({ room: i, name: def.name, problem: p });
    const r = reach(parseRoom(def));
    if (!r.door) issues.push({ room: i, name: def.name, problem: `시작 자리에서 문까지 갈 수 없음 (물리로 가 본 자리 ${r.states}곳)` });
  });
  for (const b of ammoBudget(rooms)) if (b.balance < 0) issues.push({ room: b.room, name: rooms[b.room].name, problem: `탄이 모자랄 수 있음 (누적 ${b.balance}발)` });
  return issues;
}
