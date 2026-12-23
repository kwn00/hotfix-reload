import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGAIN, Guide, hides, Junk, LEARNED, past, RELOOT, STAY, STUCK_FALLS, type Hint } from './guide.ts';
import { clear, eChest, ENEMY, enterRoom, IDLE, interactTarget, makeEnemy, mulberry32, newGame, pGun, solid, step, TICK, TILE, visible, type Enemy, type EnemyKind, type Input, type State } from '../shared/game.ts';
import { BOSS_KINDS, ROOMS, parseRoom, T_DOOR } from '../shared/level.ts';
import { glassVariants, reach } from '../shared/levelcheck.ts';
import { roomMsg, snapshot } from '../shared/protocol.ts';
import { NO_INPUT, type TickInput } from '../shared/runner.ts';
import { Session } from './session.ts';

const dt = 1 / 30;
const hint = (g: Guide, s: State, ev: string[] = [], level: 'full' | 'short' | 'off' = 'full') => g.update(snapshot(s), ev, dt, roomMsg(s), level);
const quiet = (s: State) => { s.enemies = []; return s; };
/** 방 r 의 바닥 tx 칸에 서 있는 판. 적은 없다 */
const stand = (r: number, tx: number) => {
  const s = newGame(1); if (r) enterRoom(s, r); s.mags = []; s.sirens = []; s.lights = true; s.p.x = tx * TILE; s.p.y = 11 * TILE; return quiet(s);
};
const aim = (s: State, kind: EnemyKind, x: number, aimT = 0.5) => {
  s.enemies = [makeEnemy(s, kind, x, 11 * TILE, { aimT, aimAng: 3.14, dir: x > s.p.x ? -1 : 1 })]; return s.enemies[0];
};

test('총이 막혔을 때: 지금 눌러야 할 키 하나를 말한다', () => {
  const s = quiet(newGame(1)), g = new Guide(); s.mags = [];
  assert.equal(hint(g, s), null);
  s.gun.jammed = true; assert.deepEqual(hint(g, s)!.keys, ['Space']); s.gun.jammed = false;
  s.gun.mag = 0; s.gun.chamber = false; s.gun.open = true;
  assert.deepEqual(hint(g, s, ['fire', 'slide-lock'])!.keys, ['R']);
  s.gun.mag = null; assert.deepEqual(hint(g, s, ['eject'])!.keys, ['1', '2']);
  s.gun.slots[0] = null; s.gun.grip = 8; assert.deepEqual(hint(g, s, ['grab'])!.keys, ['F']);
  s.gun.grip = null; s.gun.mag = 8; const r = hint(g, s, ['insert'])!; assert.deepEqual(r.keys, ['Space']); assert.equal(r.tone, 'warn');
  s.gun.open = false; s.gun.chamber = true; assert.equal(hint(g, s, ['rack']), null, '당겼으면 당기라는 말은 곧바로 사라진다'); assert.equal(g.done.rack, 1);
  s.gun.mag = null; s.gun.slots = [null, null, null, null]; s.mags = [{ id: 90, x: 500, y: 352, rounds: 3 }]; assert.equal(hint(g, s)!.id, 'floor');
});

test('약실에 탄이 남았을 수 있으면 당기라고 단정하지 않는다', () => {
  const s = quiet(newGame(1)), g = new Guide();
  const h = hint(g, s, ['insert'])!; assert.match(h.text, /비었다면/); assert.equal(h.tone, 'info');
});

test('새로 꽂고 당기지 않은 채 한참 뒤에 쏴도: 새 탄창을 빼라고 하지 않고 당기라고 한다', () => {
  const s = quiet(newGame(1)), g = new Guide(), say = (ev: string[] = [], n = 1) => {
    let h = hint(g, s, ev, 'short'); for (let i = 1; i < n; i++) h = hint(g, s, [], 'short'); return h;
  };
  s.gun.chamber = false; say(['insert']); assert.equal(say([], 150), null, '4초 뒤에는 조용하다');
  const h = say(['dry'])!; assert.deepEqual(h.keys, ['Space']); assert.equal(h.tone, 'warn'); assert.deepEqual(say([], 150)!.keys, ['Space'], '당길 때까지 남는다');
  assert.equal(say(['rack']), null); assert.deepEqual(say(['dry'])!.keys, ['R'], '다 쓴 탄창이면 빼라고 한다');
});

test('빼기 전에 쥐었다: 꽂힌 탄창부터 빼라고 한다. 주워서 손에 들어온 것은 재촉하지 않는다', () => {
  const s = quiet(newGame(1)), g = new Guide(); s.gun.grip = 8; assert.equal(hint(g, s, ['pickup']), null);
  const h = hint(g, s, ['grab'])!; assert.deepEqual(h.keys, ['R']); assert.equal(h.tone, 'info'); assert.equal(hint(g, s, ['mag-in'])!.tone, 'warn');
  s.gun.mag = null; assert.deepEqual(hint(g, s, ['eject'])!.keys, ['F']);
});

test('숙이라는 말은 숙이면 정말 가려질 때만: 책상이 적과 나 사이에 있어야 한다', () => {
  // 1F 로비: 6번 칸이 한 칸짜리 책상
  const s = stand(1, 5.2), g = new Guide(); aim(s, 'bug', 12 * TILE); const h = hint(g, s)!; assert.equal(h.id, 'cover'); assert.deepEqual(h.keys, ['S']);
  s.p.crouch = true; s.enemies[0].aimT = 0; s.enemies[0].heard = 6; for (let i = 0; i < 90; i++) assert.equal(hint(g, s)?.id, 'cover', '가려져 있는 동안은 그대로 둔다');
  s.p.crouch = false; const back = new Guide(), t = stand(1, 7.8); aim(t, 'bug', 12 * TILE); assert.notEqual(hint(back, t)!.id, 'cover', '책상이 등 뒤면 가려지지 않는다');
  // 겨누는 적 가운데 하나라도 숙인 몸을 볼 수 있으면 숙이라고 하지 않는다
  const two = stand(1, 5.2); two.enemies = [makeEnemy(two, 'bug', 12 * TILE, 352, { aimT: 0.5 }), makeEnemy(two, 'bug', 2 * TILE, 352, { aimT: 0.5 })];
  assert.notEqual(hint(new Guide(), two)!.id, 'cover');
  assert.ok(hides(roomMsg(s), { kind: 'bug', x: 12 * TILE, y: 352 }, { x: 5.2 * TILE, y: 352 }));
  assert.ok(!hides(roomMsg(s), { kind: 'bug', x: 12 * TILE, y: 352 }, { x: 7.8 * TILE, y: 352 }));
});

/** 안내대로 움직이는 사람: 안내가 뜨거나 바뀌면 0.33초 뒤에 그 키를 누른다. obey 가 거짓이면 가만히 서 있는다 */
function duel(room: number, i: number, x: number, y: number, seed: number, obey: boolean) {
  const s = newGame(seed); if (room) enterRoom(s, room); s.lights = true; s.meter = 1; s.mags = []; s.items = []; s.sirens = []; const e = s.enemies[i]; s.enemies = [e];
  Object.assign(s.p, { x, y }); Object.assign(e, { cd: 0.4, alert: 0, spawnT: 99, dir: x < e.x ? -1 : 1 });
  const g = new Guide(), m = roomMsg(s), ids: string[] = [], todo: { t: number; h: Hint | null }[] = []; let held: string[] = [], key = '', now = false, n = 0;
  for (let t = 0; t < 400; t++) {
    let jump = false; while (todo.length && todo[0].t <= t) { const h = todo.shift()!.h; jump ||= h?.id === 'evade'; held = !h || h.id === 'evade' ? [] : h.keys; }
    const on = (k: string) => held.includes(k), inp: Input = {
      ...IDLE, aim: e.x > s.p.x ? 0 : Math.PI, jump, crouch: on('S'), mx: +on('D') - +on('A'), slowmo: on('Shift'), melee: on('V') && Math.abs(e.x - s.p.x) < 38
    };
    step(s, obey ? inp : IDLE, TICK); const h = g.update(snapshot(s), s.events, TICK, m), k = h ? h.id + h.keys : '';
    if (h?.id === 'evade' ? h.now && !now : k !== key) todo.push({ t: t + 10, h }); if (h && !ids.includes(h.id)) ids.push(h.id); key = k; now = !!h?.now;
    n += s.events.filter(q => q === 'enemy-fire').length; if (s.p.hp < 2) return { hit: true, ids };
    if (!s.enemies.length || (n >= ENEMY[e.kind].shots && !s.bullets.some(b => b.enemy))) break; if (n && e.burst <= 0) e.cd = 9;
  }
  return { hit: false, ids };
}

test('피하라는 안내는 정말이다: 모든 방의 적마다, 겨눠지는 자리에서 안내대로 하면 맞지 않는다', () => {
  const tally: Record<string, [number, number]> = {}, kinds: Partial<Record<EnemyKind, number>> = {}; let seed = 1;
  for (let r = 0; r < 15; r++) {
    const s = newGame(1); if (r) enterRoom(s, r);
    s.enemies.forEach((e: Enemy, i) => {
      for (let x = 60 + (i * 29) % 70; x < (s.map.w - 1) * TILE - 16; x += 74) for (let y = 4 * TILE; y <= 11 * TILE; y += TILE) {
        const c = eChest(e), body = [2, 30, 54].some(u => solid(s.map, x - 9, y - u) || solid(s.map, x + 9, y - u)); if (body || !solid(s.map, x, y + 2)) continue;
        if (Math.hypot(x - c.x, y - 40 - c.y) > ENEMY[e.kind].range - 8 || !clear(s.map, c.x, c.y - 8, x, y - 40)) continue;
        if (!duel(r, i, x, y, ++seed, false).hit) continue; const q = duel(r, i, x, y, seed, true); if (q.ids.length !== 1) continue;
        const v = (tally[q.ids[0]] ??= [0, 0]); v[0] += +q.hit; v[1]++; kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
      }
    });
  }
  const rate = (id: string) => tally[id][0] / tally[id][1], all = JSON.stringify(tally);
  assert.ok(tally.evade[1] > 200 && rate('evade') < 0.1, all); assert.ok(tally.cover[1] > 30 && rate('cover') === 0, all);
  assert.ok(tally.seize[1] > 60 && rate('seize') === 0, all);
  assert.ok(tally.back[1] > 5 && rate('back') === 0, all); assert.ok(rate('side') < 0.2, all); assert.ok((tally.duck?.[0] ?? 0) === 0, all);
  assert.equal(Object.keys(kinds).length, 10, '적 열 가지를 모두 만났다');
});

test('뛰라는 말: 하얗게 깜빡이기 직전까지만 키를 밝히고, 천천히 겨누는 적은 때가 돼서야 말한다', () => {
  const s = stand(1, 7.8), g = new Guide(); aim(s, 'debt', 12 * TILE, 0.95); assert.equal(hint(g, s), null, '너무 이르다: 뛰어도 쏘기 전에 내려온다');
  s.enemies[0].aimT = 0.6; const h = hint(g, s)!; assert.deepEqual([h.id, h.keys, h.now], ['evade', ['W'], true]); s.enemies[0].aimT = 0.1; assert.equal(hint(g, s)!.now, false);
  // 넓게 퍼지는 탄: 사거리 밖으로 나갈 수 있으면 적의 반대쪽 키 하나만
  const far = stand(4, 40); aim(far, 'conflict', 49 * TILE, 0.85); assert.deepEqual(hint(new Guide(), far)!.keys, ['A']);
  aim(far, 'conflict', 31 * TILE, 0.85); assert.deepEqual(hint(new Guide(), far)!.keys, ['D']);
});

test('맞은 것은 피한 것으로 세지 않는다. 연사는 맞지 않았을 때 한 번만 센다', () => {
  // 1F 오픈 오피스에서 NPE 앞에 가만히 서 있는다
  const s = newGame(1), g = new Guide(); enterRoom(s, 2); s.p.x = 7.7 * TILE; let fired = 0, hit = 0;
  for (let i = 0; i < 150 && !s.dead; i++) {
    step(s, IDLE, TICK); fired += s.events.filter(e => e === 'enemy-fire').length; hit += +s.events.includes('hit'); hint(g, s, s.events);
  }
  assert.ok(fired >= 3 && hit > 0); assert.equal(g.done.evade ?? 0, 0);
  const p = stand(1, 7.8), k = new Guide(); aim(p, 'npe', 12 * TILE); hint(k, p); hint(k, p, ['enemy-fire']); hint(k, p, ['enemy-fire']); hint(k, p, ['enemy-fire']);
  assert.equal(k.done.evade ?? 0, 0, '아직 모른다');
  p.enemies[0].aimT = 0; for (let i = 0; i < 40; i++) hint(k, p); assert.equal(k.done.evade, 1);
  // 넓은 탄은 따로 센다: 버그를 세 번 피했어도 보스 앞에서는 다시 알려 준다
  k.done.evade = LEARNED; aim(p, 'npe', 12 * TILE); for (let i = 0; i < 60; i++) hint(k, p); assert.equal(hint(k, p), null); aim(p, 'conflict', 12 * TILE); assert.ok(hint(k, p));
});

test('깜빡이지 않는다: 한 번 띄운 피하는 법은 1.2초는 남고, 쏜 적이 나를 보고 있으면 다음 조준까지 이어진다', () => {
  const s = stand(1, 7.8), g = new Guide(), e = aim(s, 'bug', 12 * TILE); assert.equal(hint(g, s)!.id, 'evade'); s.enemies = []; let n = 0; while (hint(g, s)) n++;
  assert.ok(n * dt > STAY - 0.1 && n * dt < 1.5, String(n * dt));
  // 급하지 않은 말도 까닭이 곧바로 사라져도 1.2초는 읽을 수 있다
  s.enemies = [makeEnemy(s, 'bug', s.p.x + 60, 352, { dir: 1 })]; const calm = new Guide(); assert.equal(hint(calm, s)!.id, 'melee'); s.enemies = []; n = 0;
  while (hint(calm, s)?.id === 'melee') n++; assert.ok(n * dt > STAY - 0.1, String(n * dt));
  s.enemies = [e]; const t: (string | undefined)[] = []; const k = new Guide(); s.p.invuln = 999; e.cd = 0; e.aimT = 0; k.done = {};
  for (let i = 0; i < 240; i++) { step(s, IDLE, TICK); t.push(hint(k, s, s.events.filter(q => q !== 'enemy-fire'))?.id); } const from = t.indexOf('evade');
  assert.ok(from >= 0 && t.slice(from).every(x => x === 'evade'), t.join());
});

test('경보기가 울리면: 배웠어도, 도움말을 줄였어도 쏘라고 한다. 총이 막혔으면 총부터', () => {
  const s = stand(7, 28), g = new Guide(); s.sirens = [{ id: 9, x: 32.5 * TILE, y: 240, alive: true, t: 2.4, fired: false }]; aim(s, 'bug', 24 * TILE);
  for (const v of ['full', 'short'] as const) { const h = hint(g, s, [], v)!; assert.equal(h.id, 'siren'); assert.deepEqual(h.keys, ['클릭']); }
  assert.equal(hint(new Guide(), s, [], 'off'), null);
  s.gun.jammed = true; assert.equal(hint(g, s)!.id, 'jam'); s.gun.jammed = false; s.sirens[0].alive = false; assert.notEqual(hint(g, s)?.id, 'siren');
});

test('뺀 빈 탄창은 줍기를 권하지 않는다. 장전하는 동안에는 남은 탄창을 먼저 쓴다', () => {
  const s = stand(1, 8), j = new Junk(), at = { x: s.p.x, y: s.p.y }, look = () => { const v = snapshot(s); j.frame(v); return j.worth(v, at); },
    drop = (id: number) => s.mags.push({ id, ...at, rounds: 0 });
  drop(1); look(); assert.ok(look(), '바닥의 탄창은 줍는다'); s.gun.open = true; s.gun.mag = 0; look(); s.gun.mag = null; drop(2); assert.equal(look(), false, '장전하는 동안');
  assert.ok(!j.has(1) && j.has(2)); s.gun.mag = 8; assert.equal(look(), false, '아직 당기지 않았다'); s.gun.open = false; assert.ok(look()); s.mags = s.mags.filter(m => m.id === 2); assert.equal(look(), false, '빈 탄창뿐이다');
  s.gun.mag = null; drop(3); look(); assert.ok(!j.has(3), '닫힌 총에서 뺀 것은 비었는지 모른다'); s.gun.slots = [null, null, null, null]; assert.ok(look(), '남은 탄창이 없으면 줍는다');
  s.mags = s.mags.filter(m => m.id === 2); const g = new Guide(); s.gun.mag = 0; s.gun.open = true; s.mags = []; hint(g, s); s.gun.mag = null; drop(4);
  assert.notDeepEqual(hint(g, s, ['eject'])!.keys, ['E'], '방금 버린 빈 탄창을 주우라고 하지 않는다');
});

test('세 번 해낸 것은 다시 말하지 않는다. 총이 막힌 채 오래 멈춰 있으면 다시 말한다', () => {
  const s = quiet(newGame(1)), g = new Guide(); for (let i = 0; i < LEARNED; i++) hint(g, s, ['unjam']);
  s.gun.jammed = true; assert.equal(hint(g, s), null);
  for (let i = 0; i < 130; i++) hint(g, s); assert.equal(hint(g, s)!.id, 'jam');
});

test('도움말 줄이기: 막혔을 때만은 총 이야기만, 끔은 아무 말도 하지 않는다', () => {
  const s = stand(1, 7.8); aim(s, 'bug', 12 * TILE);
  assert.equal(hint(new Guide(), s, [], 'short'), null); assert.ok(hint(new Guide(), s, [], 'full'));
  s.gun.jammed = true; assert.ok(hint(new Guide(), s, [], 'short')); assert.equal(hint(new Guide(), s, [], 'off'), null);
});

test('방탄 · 모놀리스에 튕기면 까닭을 말한다', () => {
  const s = quiet(newGame(1)); s.enemies = [makeEnemy(s, 'legacy', s.p.x + 300, s.p.y)];
  assert.equal(hint(new Guide(), s, ['ricochet'])!.id, 'armor'); enterRoom(s, 9); assert.equal(hint(new Guide(), s, ['ricochet'])!.id, 'vent');
});

/** 총 · 칸 · 손이 모두 비었고 바닥에도 탄창이 없다 */
const broke = (s: State) => { s.gun = { ...s.gun, chamber: false, mag: null, grip: null, slots: [null, null, null, null], open: true }; s.checkpoint = { ...s.gun, slots: [...s.gun.slots] }; s.mags = []; return s; };

test('탄창이 하나도 없을 때: 정말 할 수 있는 것만 말한다. 보스와 드론은 붙잡으라고 하지 않는다', () => {
  for (const kind of BOSS_KINDS) {
    const s = newGame(1); enterRoom(s, ROOMS.findIndex(r => r.boss === kind)); broke(s); const b = s.enemies[0], h = hint(new Guide(), s)!;
    assert.deepEqual([h.text, h.keys], ['탄창이 없어요. 쓰러지면 바닥의 탄창이 다시 놓여요', []]);
    // 말대로다: 코앞에서 V 를 눌러도 붙잡히지 않고, 쓰러졌다 되살아나면 탄창이 처음 수만큼 놓인다
    Object.assign(s.p, { x: b.x - 30, y: b.y, hp: 1, invuln: 0 }); step(s, { ...IDLE, melee: true }, TICK); assert.equal(s.p.melee, 0); assert.equal(b.hp, ENEMY[kind].hp);
    s.dead = TICK / 2; step(s, IDLE, TICK); assert.equal(s.mags.length, parseRoom(ROOMS[s.room]).mags.length); assert.equal(hint(new Guide(), s)!.id, 'floor', '되살아나면 주우라고 한다');
    // 부른 버그는 붙잡힌다. 드론은 아니다
    broke(s); s.enemies.push(makeEnemy(s, 'drone', s.p.x + 300, 200)); assert.deepEqual(hint(new Guide(), s)!.keys, []);
    s.enemies.push(makeEnemy(s, 'bug', s.p.x + 30, s.p.y)); const v = hint(new Guide(), s)!; assert.deepEqual(v.keys, ['V']); assert.match(v.text, /졸개/); step(s, { ...IDLE, melee: true }, TICK); assert.ok(s.p.melee > 0);
  }
  // 보통 방: 적이 있으면 제압, 없거나 드론뿐이면 문 (언제나 열려 있다)
  const s = broke(stand(1, 20)); assert.deepEqual(hint(new Guide(), s)!.keys, ['D']); s.enemies = [makeEnemy(s, 'drone', 900, 200)]; assert.deepEqual(hint(new Guide(), s)!.keys, ['D']);
  s.enemies = [makeEnemy(s, 'bug', 1200, 352)]; assert.deepEqual(hint(new Guide(), s)!.keys, ['V']);
  // 급하지 않은 말이라 피하는 법을 가리지 않는다. 막혔을 때만(short)에도 나온다
  const t = broke(stand(1, 7.8)); aim(t, 'bug', 12 * TILE); assert.equal(hint(new Guide(), t)!.id, 'evade'); assert.equal(hint(new Guide(), t, [], 'short')!.id, 'bare');
});

test('보스방 앞문: 바닥의 탄창과 빈 칸이 보이면 챙기라고 한다. 탄이 넉넉해도 모자라도 똑같다', () => {
  const at = (r: number, near = true) => { const s = newGame(1); enterRoom(s, r); s.enemies = []; const m = roomMsg(s), d = m.tiles.indexOf('3'); s.p.x = near ? (d % m.w) * TILE - 90 : 100; s.p.y = (Math.floor(d / m.w) + 2) * TILE; return s; };
  const all = (r: number) => { const s = at(r); return hint(new Guide(), s)?.id === 'stock'; };
  assert.deepEqual(ROOMS.map((_, r) => (all(r) ? r + 1 : 0)).filter(Boolean), [4, 9, 14], '보스방의 앞방에서만');
  const s = at(3), g = new Guide(), h = hint(g, s)!; assert.equal(h.text, '다음 방은 이길 때까지 못 나가요. 남은 탄창을 챙겨요');
  // 탄 수는 무엇이든 같다 (빈손 · 가득 · 바닥에 빈 탄창)
  for (const n of [0, 1, 8]) { s.gun = { ...s.gun, chamber: n > 0, mag: n, slots: [n, n, null, null] }; for (const m of s.mags) m.rounds = n; assert.deepEqual(hint(new Guide(), s), h); }
  s.gun.slots = [8, 8, 8, 8]; assert.equal(hint(new Guide(), s), null, '넣을 칸이 없다'); s.gun.slots = [8, null, null, null];
  // 방금 내가 뺀 빈 탄창만 남았으면 말하지 않는다
  s.mags = []; const j = new Guide(); s.gun.open = true; s.gun.mag = 0; hint(j, s); s.gun.mag = null; s.mags = [{ id: 77, x: s.p.x, y: s.p.y, rounds: 0 }]; hint(j, s, ['eject']); s.gun.mag = 8; s.gun.open = false; s.gun.chamber = true; hint(j, s, ['insert']);
  for (let i = 0; i < 90; i++) assert.notEqual(hint(j, s, i ? [] : ['rack'])?.id, 'stock');
  // 급한 것이 먼저다 · 줄이거나 끈 사람에게는 말하지 않는다 · 문에서 멀면 조용해진 뒤에
  const t = at(8); t.gun.jammed = true; assert.equal(hint(new Guide(), t)!.id, 'jam'); t.gun.jammed = false; for (const v of ['short', 'off'] as const) assert.equal(hint(new Guide(), t, [], v), null);
  const near = t.p.x; aim(t, 'bug', near - 200); assert.equal(hint(new Guide(), t)!.tone, 'danger'); const far = at(8, false), k = new Guide(); assert.equal(hint(k, far), null); for (let i = 0; i < 80; i++) hint(k, far); assert.equal(hint(k, far)!.id, 'stock');
  // 그 보스를 한 번 이기면 그 앞문에서는 그만 말한다. 그 보스방에서 막히면 다시 말한다
  const b = newGame(1), w = new Guide(); enterRoom(b, 4); hint(w, b, ['boss-down']); assert.equal(hint(w, at(3)), null); w.reset(); assert.equal(hint(w, at(8))!.id, 'stock');
  w.again(STUCK_FALLS, 'bug', roomMsg(b), [true]); w.reset(); assert.equal(hint(w, at(3))!.id, 'stock');
});

test('갈 수 없는 자리의 탄창은 주우라고도 챙기라고도 하지 않는다: 방마다 자리에서 자리로 물리로 갈 수 있는지와 past 가 같다 (지도를 고치면 past 도 고친다)', () => {
  const lost: number[] = [];
  ROOMS.forEach((def, r) => {
    const maps = glassVariants(parseRoom(def)).map(v => v.map), cell = new Map<string, { x: number; y: number }>(); // 유리는 쏘면 깨진다: 하나라도 닿는 모양이 있으면 갈 수 있는 자리다
    for (const q of maps.slice(0, 2).flatMap(m => reach(m).points)) { const k = `${Math.floor(q.x / 160)} ${Math.round(q.y)}`; if (!cell.has(k)) cell.set(k, q); }
    const spots = [...cell.values()], door = maps[0].tiles.indexOf(T_DOOR), from = [{ x: (door % maps[0].w) * TILE - 40, y: (Math.floor(door / maps[0].w) + 2) * TILE }, ...spots]; let n = 0, all: boolean = false;
    for (const [i, p] of from.entries()) {
      // 문에서 모든 자리에 닿으면 어디서나 닿는다 (모든 자리에서 문까지 갈 수 있는 것은 level.test.ts 가 본다)
      const go: { x: number; y: number }[][] = all ? [] : maps.slice(0, 2).map(m => reach({ ...m, start: p }).points);
      for (const m of [...maps[0].mags, ...spots]) { const can: boolean = all || go.some(l => l.some(q => Math.abs(q.x - m.x) < 26 && Math.abs(q.y - m.y) < 20)); if (!can) n++; assert.equal(past(r, p, m), !can, `${r + 1}번 방 ${(p.x / TILE).toFixed(1)}칸 ${Math.round(p.y)} → ${(m.x / TILE).toFixed(1)}칸 ${Math.round(m.y)}`); }
      if (!i) all = !n;
    }
    if (n) lost.push(r + 1);
  });
  assert.deepEqual(lost, [6, 14]);
  const s = newGame(1); enterRoom(s, 13); s.enemies = []; Object.assign(s.p, { x: 53 * TILE, y: 352 }); s.gun.slots = [8, null, null, null]; const put = (x: number, y: number) => { s.mags = [{ id: 1, x: x * TILE, y, rounds: 5 }]; };
  put(40, 352); assert.equal(hint(new Guide(), s)!.id, 'stock'); for (const [x, y] of [[16, 352], [27, 224], [35, 224]]) { put(x, y); assert.equal(hint(new Guide(), s), null, `${x}칸`); }
  s.gun = { ...s.gun, chamber: false, mag: null, open: true, slots: [null, null, null, null] }; assert.equal(hint(new Guide(), s)!.id, 'bare', '바닥에서 주우라고도 하지 않는다');
  const t = broke(stand(5, 42)); t.mags = [{ id: 1, x: 24.5 * TILE, y: 352, rounds: 5 }]; assert.equal(hint(new Guide(), t)!.id, 'bare'); t.mags[0].x = 40 * TILE; assert.equal(hint(new Guide(), t)!.id, 'floor');
});

test('이어서 돌아와도 내가 뺀 빈 탄창은 챙기라고 하지 않는다: 판이 되살아나는 동안 함께 센다', () => {
  const s = new Session(5, null), st = s.runner.state, go = (n: number, i: Partial<TickInput> = {}) => { for (let k = 0; k < n; k++) s.tick({ ...NO_INPUT, ...i }); };
  st.enemies = []; for (let k = 0; k < 60 && !(st.gun.open && !st.gun.chamber); k++) { go(1, { fire: true }); go(12); if (st.gun.jammed) { go(1, { act: 'rack' }); go(20); } } assert.ok(st.gun.open); st.mags = []; go(1); go(1, { act: 'eject' }); go(5); assert.equal(st.mags.length, 1); assert.ok(s.junk.has(st.mags[0].id));
  const g = new Guide(), w = new Junk(); w.reset(s.junk); assert.ok(w.has(st.mags[0].id)); g.reset(0, s.junk); assert.notEqual(hint(g, st)?.id, 'floor'); assert.equal(hint(new Guide(), { ...st, gun: { ...st.gun, slots: [null, null, null, null] } } as State)!.id, 'floor', '모르면 주우라고 한다');
  w.reset(); assert.ok(!w.has(st.mags[0].id)); assert.ok(s.junk.has(st.mags[0].id), '베낀 것이라 서로 건드리지 않는다');
});

test('같은 방에서 두 번째 쓰러지면: 꺼진 피하는 법이 다시 켜지고, 되살아난 뒤 한 줄을 더 말한다', () => {
  const s = stand(1, 7.8), g = new Guide(), m = roomMsg(s), slots = [true, true, false, false], teach = () => { for (const id of ['evade', 'wide', 'armor', 'slow', 'melee', 'insert', 'door']) g.done[id] = LEARNED; };
  const aimed = (level: 'full' | 'short' | 'off' = 'full') => { aim(s, 'bug', 12 * TILE); const h = hint(g, s, [], level); s.enemies = []; return h?.id; };
  teach(); g.again(1, 'bug', m, slots); assert.equal(hint(g, s), null, '한 번은 아무 말도 더하지 않는다'); assert.equal(aimed(), undefined);
  g.again(2, 'npe', m, slots); const h = hint(g, s)!; assert.deepEqual([h.id, h.text, h.tone, h.now], ['again', AGAIN.npe.text, 'info', undefined]);
  assert.equal(aimed(), 'evade'); assert.deepEqual([g.done.evade, g.done.insert], [0, LEARNED], '저장되는 배운 것도 되돌아간다. 장전은 그대로');
  // 4초 동안. 급한 말(걸림 · 경보기 · 피하기)이 먼저고, 가려진 동안은 기다렸다가 10초가 지나면 버린다
  g.again(3, 'npe', m, slots); let n = 0; while (hint(g, s)?.id === 'again') n++; assert.ok(n * dt > 3.8 && n * dt < 4.2, String(n * dt));
  g.again(3, 'npe', m, slots); s.gun.jammed = true; for (let i = 0; i < 60; i++) assert.equal(hint(g, s)!.id, 'jam'); s.gun.jammed = false; assert.equal(hint(g, s)!.id, 'again');
  s.sirens = [{ id: 9, x: 300, y: 240, alive: true, t: 2.4, fired: false }]; for (let i = 0; i < 260; i++) assert.equal(hint(g, s)!.id, 'siren'); s.sirens = []; assert.equal(hint(g, s), null);
  // 피하는 법이 뜨면 곧바로 비켜 주고, 읽을 만큼 보였으면 그 뒤에 되풀이하지 않는다
  g.again(2, 'bug', m, slots); for (let i = 0; i < 50; i++) hint(g, s); assert.equal(aimed(), 'evade'); for (let i = 0; i < 60; i++) hint(g, s); assert.equal(hint(g, s), null);
  // 줄인 사람(막혔을 때만): 막힌 것이니 한 줄도 피하는 법도 나오고, 그 방을 나가면 다시 조용하다. 끈 사람에게는 아무것도
  g.again(2, 'bug', m, slots); assert.equal(hint(g, s, [], 'short')!.id, 'again'); assert.equal(aimed('short'), 'evade'); g.reset(0); assert.equal(aimed('short'), undefined);
  g.again(2, 'bug', m, slots); assert.equal(hint(g, s, [], 'off'), null); assert.equal(aimed('off'), undefined);
  // 이어서 하기: 막힌 방으로 돌아오면 피하는 법은 켜지고, 되살아난 것은 아니므로 한 줄은 없다
  teach(); g.reset(0); assert.equal(aimed(), undefined); g.reset(2); assert.equal(hint(g, s), null); assert.equal(aimed(), 'evade');
  // 다시 세 번 피하면 꺼진다
  for (let k = 0; k < LEARNED; k++) { aim(s, 'bug', 12 * TILE); hint(g, s); s.enemies[0].aimT = 0; hint(g, s, ['enemy-fire']); for (let i = 0; i < 40; i++) hint(g, s); } assert.equal(g.done.evade, LEARNED); assert.equal(aimed(), undefined);
});

test('보스방에서 되살아나면: 두 번째는 탄창, 세 번째부터는 그 보스를 상대하는 법', () => {
  for (const [r, kind] of [[4, 'merge'], [9, 'monolith'], [14, 'monday']] as const) {
    const s = newGame(1); enterRoom(s, r); s.enemies = []; const m = roomMsg(s), say = (n: number, slots = [true, true, false, false]) => { const g = new Guide(); g.again(n, 'bug', m, slots); return hint(g, s)?.text; };
    assert.deepEqual([say(1), say(2), say(3), say(9)], [undefined, RELOOT.text, AGAIN[kind].text, AGAIN[kind].text]); assert.equal(say(2, [true, true, true, true]), AGAIN[kind].text, '넣을 칸이 없으면 탄창 이야기는 하지 않는다');
    // 말대로 해도 되는가: 빈손으로 들어서 가장 가까운 탄창까지 가서 줍는 동안 한 번도 맞지 않는다
    for (let seed = 1; seed <= 8; seed++) {
      const t = newGame(seed); broke(t); enterRoom(t, r); let got = false, hits = 0;
      for (let k = 0; k < 300 && !got; k++) { const wall = [8, 16].some(w => solid(t.map, t.p.x + 9 + w, t.p.y - 4)); step(t, { ...IDLE, mx: 1, jump: wall && t.p.onGround, interact: interactTarget(t)?.kind === 'mag' }, TICK); got = (t.events as string[]).includes('pickup'); hits += +(t.events as string[]).includes('hit'); }
      assert.ok(got && !hits, `${kind} ${seed}`);
    }
  }
});

/** 한 줄마다의 뜻: 그 말을 그대로 따라 하는 흉내. 글과 흉내가 따로 놀지 않게 글도 본다 */
const WAYS = { jump: /하얗게 깜빡이면 뛰어요$/, far: /멀리.*못 쏴요/, grab: /다가가서 제압/, duck: /숙이면.*탄이 지나가면 일어나/ } as const, FAR: Partial<Record<EnemyKind, number>> = { conflict: 380, merge: 490 };
type Way = keyof typeof WAYS | 'early' | null;
/**
 * 적 하나(보스는 부르는 졸개까지)와 끝까지 싸운다: 말을 따르는 것 말고는 똑같이 겨누고 쏜다. 조준은 서툴고, 탄은 넉넉하고, 쓰러지지 않는다 (맞은 수를 센다).
 * 보고 누르기까지 0.2 ~ 0.32초, 열에 하나는 놓친다. stay = 그 자리에서 움직이지 않는다
 */
function brawl(room: number, i: number, x: number, seed: number, way: Way, stay: boolean) {
  const s = newGame(seed), q = mulberry32(seed * 31 + 7); enterRoom(s, room); s.lights = true; s.mags = []; s.items = []; s.sirens = []; const main = s.enemies[i]; s.enemies = [main]; Object.assign(s.p, { x, y: 11 * TILE });
  const left = (e: Enemy) => (e.burst > 0 ? 0 : e.aimT > 0 ? e.aimT : 9), free = (dir: number) => ![4, 40].some(u => [8, 16, 24].some(w => solid(s.map, s.p.x + dir * (w + 9), s.p.y - u))), plan = new Map<number, number>();
  let hits = 0, next = 90, aimed = 0, duck = false, t = 0;
  for (; t < 1500 && main.hp > 0; t++) {
    s.p.hp = 2; s.dead = 0; Object.assign(s.gun, { chamber: true, mag: 8, open: false, jammed: false });
    const p = s.p, near = s.enemies.filter(e => e !== main && visible(s, e) && Math.abs(e.x - p.x) < 450).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0], f = near ?? main, c = eChest(f), g = pGun(p), dx = f.x - p.x, md = Math.abs(main.x - p.x), dir = Math.sign(main.x - p.x) || 1;
    const inp: Input = { ...IDLE, aim: dx > 0 ? 0 : Math.PI };
    if (way === 'jump' || way === 'early') for (const e of s.enemies) {
      const l = left(e), tel = ENEMY[e.kind].telegraph; if (l >= 9) { plan.delete(e.id); continue; } if (!plan.has(e.id)) plan.set(e.id, q() < 0.9 ? 0.2 + q() * 0.12 : 0);
      const r = plan.get(e.id)!; if (r && p.onGround && l <= (way === 'jump' ? 0.5 : tel) - r) { inp.jump = true; plan.set(e.id, 0); }
    }
    aimed = main.phase === 'charge' || main.phase === 'fire' ? aimed + 1 : 0; duck = way === 'duck' && (aimed > 12 || (duck && s.bullets.some(b => b.enemy && (p.x - b.x) * b.vx > 0))); inp.crouch = duck;
    const keep = way === 'far' ? FAR[main.kind]! : 240, hop = () => { inp.mx = dir; if (!free(dir) && p.onGround) inp.jump = true; };
    if (way === 'grab') { if (md < 36 && Math.abs(main.y - p.y) < 24) inp.melee = true; else hop(); } else if (!stay) { if (md < keep && free(-dir)) inp.mx = -dir; else if (md > keep + 70 || !visible(s, main)) hop(); }
    if (way !== 'grab' && !duck && !(inp.mx && f === main) && t > next && visible(s, f)) { inp.fire = true; inp.mx = 0; inp.aim = Math.atan2(c.y - g.y + (q() + q() + q() - 1.5) * 110, dx); next = t + 14 + Math.floor(q() * 8); }
    step(s, inp, TICK); hits += s.events.filter(e => e === 'hit').length;
  }
  return { hits, won: main.hp <= 0 };
}

test('되살아난 뒤의 한 줄은 정말이다: 적마다, 그 말대로 하는 흉내가 그러지 않는 흉내보다 훨씬 덜 맞는다', () => {
  const sum: Record<string, { n: number; hits: number; won: number }> = {}, run = (kind: EnemyKind, way: Way, name: string, room: number, i: number, x: number, seed: number, stay: boolean) => {
    const b = brawl(room, i, x, seed, way, stay), v = (sum[`${kind} ${name}`] ??= { n: 0, hits: 0, won: 0 }); v.n++; v.hits += b.hits; v.won += +b.won;
  };
  const wayOf = (kind: EnemyKind) => (Object.keys(WAYS) as (keyof typeof WAYS)[]).filter(w => WAYS[w].test(AGAIN[kind].text));
  for (const k of Object.keys(AGAIN) as EnemyKind[]) assert.equal(wayOf(k).length, 1, `${k}: 흉내가 없는 말 ${AGAIN[k].text}`);
  ROOMS.forEach((def, r) => {
    if (!r) return; const s = newGame(1); enterRoom(s, r);
    s.enemies.forEach((e, i) => {
      // 움직이지 않는 적(두 보스 · QA 봇)은 보이는 자리마다 서서, 그 밖은 왼쪽 180 ~ 420px 에서 시작해 거리를 맞추며 싸운다
      const still = !ENEMY[e.kind].speed, spots = e.kind === 'monolith' ? [37.4, 39.4, 41.4, 45.3] : e.kind === 'monday' ? [10, 14, 21, 30, 42] : e.kind === 'merge' ? [30] : still ? [560, 460, 360, 260].map(d => (e.x - d) / TILE) : [420, 340, 260, 180].map(d => (e.x - d) / TILE), many = def.boss ? 4 : 1;
      for (const tx of spots) { const x = tx * TILE; if (x < 48 || [2, 30, 54].some(u => solid(s.map, x - 9, 352 - u) || solid(s.map, x + 9, 352 - u))) continue;
        for (let k = 0; k < many; k++) for (const [way, name] of [[null, '그냥'], [wayOf(e.kind)[0], '말대로'], ...(e.kind === 'debt' || e.kind === 'qa' ? [['early', '서둘러'] as const] : [])] as const) run(e.kind, way, name, r, i, x, r * 1000 + i * 50 + k, still);
      }
    });
  });
  const all = JSON.stringify(sum);
  for (const k of Object.keys(AGAIN)) {
    const a = sum[`${k} 그냥`], b = sum[`${k} 말대로`]; assert.ok(a.hits >= 12 && b.hits < a.hits * 0.55, `${k} ${all}`); assert.ok(b.won >= a.won * 0.75, `${k}: 덜 맞는 대신 이기지 못하는 말은 하지 않는다 ${all}`);
  }
  assert.ok(sum['legacy 말대로'].won > sum['legacy 그냥'].won * 4, all); // 앞에서 쏘아서는 끝나지 않는다
  // '기다렸다가': 천천히 겨누는 적은 보자마자 뛰면 쏘기 전에 내려온다
  for (const k of ['debt', 'qa']) { assert.match(AGAIN[k as 'qa'].text, /기다렸다가/); assert.ok(sum[`${k} 서둘러`].hits > sum[`${k} 말대로`].hits * 1.5, all); }
  // 글에 적은 사실
  for (const [k, n] of [['npe', '세'], ['drone', '두'], ['monday', '세']] as const) assert.ok(AGAIN[k].text.startsWith(`${n} 발`) && ENEMY[k].shots === (n === '세' ? 3 : 2)); assert.ok(ENEMY.legacy.armored);
});
