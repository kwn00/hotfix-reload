import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, roomMsg } from './protocol.ts';
import { newGame, step, enterRoom, IDLE, TICK, CHECK_TIME, Enemy } from './game.ts';

const enemy = (over: Partial<Enemy>): Enemy =>
  ({ id: 1, kind: 'bug', x: 0, y: 0, vy: 0, hp: 1, dir: -1, alert: 9, aimT: 0, aimAng: Math.PI, cd: 99, burst: 0, burstT: 0, sees: false, heard: 0, hunt: 0, turnT: 0, phase: '', phaseT: 0, spawnT: 8, summoned: false, anchor: 0, hits: 0, ...over });

test('스냅샷에 탄 수는 점검할 때만 담긴다 (주운 탄창의 탄 수도 없다)', () => {
  const s = newGame(1);
  step(s, IDLE, TICK);
  const snap = snapshot(s);
  assert.equal(snap.ammo, null);
  for (const m of snap.mags) assert.equal('rounds' in m, false);
  const json = JSON.stringify(snap);
  assert.doesNotMatch(json, /rounds|chamber|"mag":\d/);
  // 걸림 · 슬라이드 멈춤은 보이는 상태다 (걸리는 순간 탄피가 배출구에 끼어 보이고, 멈춘 슬라이드는 눈에 보인다)
  assert.deepEqual({ open: snap.gun.open, jammed: snap.gun.jammed }, { open: false, jammed: false });
  for (let t = 0; t < CHECK_TIME + 0.1; t += TICK) step(s, { ...IDLE, check: true }, TICK);
  assert.deepEqual(snapshot(s).ammo, { chamber: 1, mag: 8, slots: [8, 8, null, null], grip: null });
});

test('E 안내에는 종류와 자리만 있다: 바닥 탄창 · 문 · 잠긴 문 · 스위치. 쓰러진 동안에는 없다', () => {
  const s = newGame(1), at = (x: number, y = s.p.y) => {
    s.p.x = x; s.p.y = y; const q = snapshot(s); assert.doesNotMatch(JSON.stringify(q), /rounds/); return q.prompt;
  };
  assert.equal(at(s.p.x), null); const m = s.mags[0]; assert.ok(m.rounds >= 3);
  const p = at(m.x, m.y)!; assert.equal(p.kind, 'mag'); assert.deepEqual(Object.keys(p).sort(), ['kind', 'x', 'y'], '탄창의 탄 수가 딸려 나오지 않는다');
  const door = (s.map.w - 1) * 32 - 10; assert.equal(at(door)!.kind, 'door'); s.dead = 1; assert.equal(at(door), null); assert.equal(at(m.x, m.y), null); s.dead = 0;
  enterRoom(s, 4); assert.equal(at((s.map.w - 1) * 32 - 10)!.kind, 'locked', '보스가 살아 있다'); s.enemies = []; assert.equal(at((s.map.w - 1) * 32 - 10)!.kind, 'door');
  enterRoom(s, 5); const w = s.map.switches[0], q = at(w.x)!; assert.deepEqual(q, { kind: 'switch', x: w.x, y: w.y });
});

test('벽 너머의 적 · 탄도 스냅샷에 있되, 시야선 밖이면 seen=false 로 표시된다', () => {
  const s = newGame(1);
  const tx = Math.floor(s.p.x / 32) + 3;
  for (let y = 0; y < s.map.h; y++) s.map.tiles[y * s.map.w + tx] = 1;
  s.enemies = [enemy({ id: 1, x: (tx + 3) * 32, y: s.p.y }), enemy({ id: 2, x: s.p.x + 50, y: s.p.y })];
  s.bullets = [{ id: 7, x: (tx + 2) * 32, y: s.p.y - 30, vx: 0, vy: 0, life: 1, enemy: true }];
  const snap = snapshot(s);
  assert.deepEqual(snap.enemies.map(e => [e.id, e.seen]), [[1, false], [2, true]]);
  assert.deepEqual(snap.bullets.map(b => [b.id, b.seen]), [[7, false]]);
});

test('방 정보에는 지형만 있고 적 배치는 없다', () => {
  const s = newGame(1);
  const json = JSON.stringify(roomMsg(s));
  assert.doesNotMatch(json, /enem|bug|npe|start/);
});
