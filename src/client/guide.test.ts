import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Guide, hides, Junk, LEARNED, STAY, type Hint } from './guide.ts';
import { clear, eChest, ENEMY, enterRoom, IDLE, makeEnemy, newGame, solid, step, TICK, TILE, type Enemy, type EnemyKind, type Input, type State } from '../shared/game.ts';
import { roomMsg, snapshot } from '../shared/protocol.ts';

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
  s.gun.mag = null; s.gun.slots = [null, null, null, null]; assert.equal(hint(g, s)!.id, 'floor');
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
  assert.deepEqual(hint(g, s, ['eject'])!.keys, ['V'], '방금 버린 빈 탄창을 주우라고 하지 않는다');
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
