// 시험용 봇: 무적인 플레이어가 실제 총 규칙(탄 수 · 직접 장전 · 탄창 줍기)대로 싸우며 15개 방을 끝까지 가 본다.
// 길은 레벨 검사 도구(reach)로 이미 확인하므로, 싸울 곳 · 탄창 · 문으로는 갈 수 있는 자리 중 가까운 곳으로 옮겨 간다.
// 보는 것: 보스를 쓰러뜨릴 수 있는지, 탄이 모자라 막히는 방이 없는지, 방마다 걸리는 시간.
import { newGame, step, IDLE, TICK, visible, eChest, pGun, clear, enterRoom, bossOf, PLAYER, type State, type Input, type Enemy } from './game.ts';
import { ROOMS, TILE, T_DOOR } from './level.ts';
import { reach } from './levelcheck.ts';
import { totalRounds } from './gun.ts';

export interface RoomRun { room: number; name: string; cleared: boolean; seconds: number; roundsLeft: number; magsLeft: number; why?: string }

const canHit = (s: State, e: Enemy) => {
  if (e.kind === 'monolith' && e.phase !== 'vent') return false;
  if (e.kind === 'monday' && (e.phase === 'warp' || e.phase === 'appear')) return false;
  // 레거시 코드: 등 뒤에 있거나 위에서 내리꽂을 때만
  if (e.kind === 'legacy') { const dx = s.p.x - e.x, dy = (e.y - 40) - (s.p.y - 36); return dx * e.dir < 0 || Math.abs(dy) > Math.abs(dx) * 1.2; }
  return true;
};

export function playAll(seed = 7, maxSecondsPerRoom = 240): RoomRun[] {
  const s = newGame(seed);
  const out: RoomRun[] = [];
  for (let room = 0; room < ROOMS.length; room++) {
    if (s.room !== room) enterRoom(s, room);
    const pts = reach(s.map).points;
    const t0 = s.time;
    let cleared = false, why: string | undefined, stuck = 0;
    for (let t = 0; t < maxSecondsPerRoom * 30 && !cleared; t++) {
      s.p.invuln = 99; s.p.hp = PLAYER.hp;
      const g = s.gun, inp: Input = { ...IDLE };
      const foes = s.enemies.filter(e => e.hp > 0);
      const gun = pGun(s.p);
      // 쏠 수 있는 적: 보이고, 총구에서 막힘이 없고, 맞힐 수 있는 때
      const targets = foes.filter(e => visible(s, e) && clear(s.map, gun.x, gun.y, eChest(e).x, eChest(e).y) && canHit(s, e))
        .sort((a, b) => Math.abs(a.x - s.p.x) - Math.abs(b.x - s.p.x));
      // 레거시 코드가 사선을 막고 있으면(앞쪽 방패) 그 너머의 적은 노리지 않는다
      const shield = (e: Enemy) => foes.some(l => l.kind === 'legacy' && l !== e && (l.x - gun.x) * (e.x - gun.x) > 0 && Math.abs(l.x - gun.x) < Math.abs(e.x - gun.x) && Math.abs((l.y - 30) - gun.y) < 40 && !canHit(s, l));
      const tg = targets.find(e => !shield(e));
      // 가까운 레거시 코드는 근접 제압
      const nearLegacy = foes.find(l => l.kind === 'legacy' && Math.abs(l.x - s.p.x) < 38 && Math.abs(l.y - s.p.y) < 20);
      if (nearLegacy && s.p.melee <= 0 && g.busy <= 0) { inp.aim = nearLegacy.x > s.p.x ? 0 : Math.PI; inp.melee = true; }
      if (tg) { const c = eChest(tg); inp.aim = Math.atan2(c.y - gun.y, c.x - gun.x); }
      // 총 다루기 (봇은 탄 수를 안다)
      if (g.busy <= 0) {
        if (g.jammed) inp.act = 'rack';
        else if (!g.chamber && g.mag !== null && g.mag > 0) inp.act = 'rack';
        else if (!g.chamber && g.mag !== null && g.mag === 0) inp.act = 'eject';
        else if (!g.chamber && g.mag === null && g.grip !== null) inp.act = 'insert';
        else if (!g.chamber && g.mag === null && g.grip === null) {
          let best = -1; g.slots.forEach((v, i) => { if (v !== null && v > 0 && (best < 0 || v > (g.slots[best] ?? 0))) best = i; });
          if (best >= 0) inp.act = (['grab1', 'grab2', 'grab3', 'grab4'] as const)[best];
          else if (g.slots.some(v => v === 0)) { /* 빈 탄창만 남음 */ }
        } else if (tg && g.chamber) inp.fire = true;
      }
      const out0 = totalRounds(g) === 0 && !s.mags.some(m => pts.some(q => Math.abs(q.x - m.x) < 20 && Math.abs(q.y - m.y) < 24));
      // 할 일이 없으면 옮겨 간다: 탄이 떨어졌으면 탄창으로, 적이 남았으면 적 가까이, 다 끝났으면 문으로
      if (!tg && !inp.melee && s.p.melee <= 0 && g.busy <= 0 && !inp.act) {
        const need = totalRounds(g) - (g.chamber ? 1 : 0) <= 0 || g.slots.every(v => v === null || v === 0) && (g.mag ?? 0) === 0;
        // 손이 닿는 탄창 (갈 수 있는 자리 가까이 있는 것)
        const reachable = s.mags.filter(m => m.rounds > 0 && pts.some(q => Math.abs(q.x - m.x) < 20 && Math.abs(q.y - m.y) < 24)); // 빈 탄창(내가 버린 것)은 줍지 않는다
        // 사선을 막는 레거시 코드가 있으면 먼저 그쪽으로 (근접 제압하러)
        const blocker = foes.find(l => l.kind === 'legacy' && targets.some(e => e !== l && shield(e)));
        const low = totalRounds(g) < 9 && reachable.length > 0 && (g.slots.includes(null) || g.grip === null);
        const target = (need || low) && reachable.length ? reachable[0]
          : blocker ?? (foes.length ? foes.reduce((a, b) => (Math.abs(a.x - s.p.x) < Math.abs(b.x - s.p.x) ? a : b)) : null);
        if (target) {
          // 그 자리에서 보이는 갈 수 있는 자리 (없으면 가장 가까운 자리)
          const cand = pts.filter(q => Math.abs(q.x - target.x) < 420).sort((a, b) => Math.abs(a.x - target.x) + Math.abs(a.y - target.y) - Math.abs(b.x - target.x) - Math.abs(b.y - target.y));
          // 싸울 자리: 적과 150px 넘게 떨어지고, 실제로 쏠 때와 같은 기준(눈에 보이고 총구에서 막힘 없음)으로 쏠 수 있는 자리
          const shootable = (q: { x: number; y: number }) => {
            if (!('kind' in target)) return false;
            const e = target as Enemy, c = eChest(e), h = e.kind === 'drone' ? 18 : 50;
            return clear(s.map, q.x, q.y - 48, e.x, e.y - h + 6) && clear(s.map, q.x, q.y - 36, c.x, c.y);
          };
          const good = cand.filter(q => Math.abs(q.x - target.x) > 150 && shootable(q));
          const fightAt = good.length ? good[stuck % good.length] : undefined;
          // 레거시 코드는 등 뒤 자리를 고른다
          const behind = 'kind' in target && target.kind === 'legacy'
            ? (target === blocker ? cand.find(q => Math.abs(q.x - target.x) > 22 && Math.abs(q.x - target.x) < 34 && Math.abs(q.y - target.y) < 8)
              : cand.filter(q => (q.x - target.x) * (target as Enemy).dir < -60).find(q => clear(s.map, q.x, q.y - 48, target.x, target.y - 30)))
            : undefined;
          const pick = ((need || low) && reachable.length) ? cand[0] : behind ?? fightAt ?? cand[stuck % Math.max(1, cand.length)];
          if (pick) { s.p.x = pick.x; s.p.y = pick.y; s.p.vy = 0; }
          if ((need || low) && reachable.length) inp.interact = true;
          stuck++;
        } else if (reachable.length && (g.slots.includes(null) || g.grip === null)) {
          // 나가기 전에 손이 닿는 탄창을 줍는다
          const m = reachable[0];
          const q = pts.filter(q => Math.abs(q.x - m.x) < 20 && Math.abs(q.y - m.y) < 24)[0];
          s.p.x = q.x; s.p.y = q.y; inp.interact = true; stuck++;
        } else if (!bossOf(s)) {
          // 문으로
          const door = pts.find(q => { const tx = Math.floor((q.x + 13) / TILE), ty = Math.floor((q.y - 20) / TILE); return s.map.tiles[ty * s.map.w + tx] === T_DOOR || s.map.tiles[ty * s.map.w + tx - 1] === T_DOOR; })
            ?? pts.reduce((a, b) => (a.x > b.x ? a : b));
          s.p.x = door.x; s.p.y = door.y; inp.interact = true;
        }
      }
      if (out0 && foes.some(e => !e.summoned)) { why = '탄이 모자람'; break; }
      const before = s.room;
      step(s, inp, TICK);
      if (s.won || s.room !== before) cleared = true;
    }
    out.push({ room, name: ROOMS[room].name, cleared, seconds: Math.round(s.time - t0), roundsLeft: totalRounds(s.gun), magsLeft: s.gun.slots.filter(v => v !== null).length, why: cleared ? undefined : why ?? '시간 안에 못 끝냄' });
    if (!cleared) break;
  }
  return out;
}
