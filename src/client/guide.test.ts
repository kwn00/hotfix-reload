import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deskNear, Guide, LEARNED } from './guide.ts';
import { enterRoom, makeEnemy, newGame, type State } from '../shared/game.ts';
import { roomMsg, snapshot } from '../shared/protocol.ts';

const dt = 1 / 30;
const hint = (g: Guide, s: State, ev: string[] = [], level: 'full' | 'short' | 'off' = 'full') => g.update(snapshot(s), ev, dt, roomMsg(s), level);
const quiet = (s: State) => { s.enemies = []; return s; };

test('총이 막혔을 때: 지금 눌러야 할 키 하나를 말한다', () => {
  const s = quiet(newGame(1)), g = new Guide(); s.mags = [];
  assert.equal(hint(g, s), null);
  s.gun.jammed = true; assert.deepEqual(hint(g, s)!.keys, ['Space']); s.gun.jammed = false;
  s.gun.mag = 0; s.gun.chamber = false; s.gun.open = true;
  assert.deepEqual(hint(g, s, ['fire', 'slide-lock'])!.keys, ['R']);
  s.gun.mag = null; assert.deepEqual(hint(g, s, ['eject'])!.keys, ['1', '2']);
  s.gun.slots[0] = null; s.gun.grip = 8; assert.deepEqual(hint(g, s, ['grab'])!.keys, ['F']);
  s.gun.grip = null; s.gun.mag = 8; const r = hint(g, s, ['insert'])!; assert.deepEqual(r.keys, ['Space']); assert.equal(r.tone, 'warn');
  s.gun.open = false; s.gun.chamber = true; assert.equal(hint(g, s, ['rack'])?.id === 'rack' && g.done.rack === 0, false);
  s.gun.mag = null; s.gun.slots = [null, null, null, null]; assert.equal(hint(g, s)!.id, 'floor');
});

test('약실에 탄이 남았을 수 있으면 당기라고 단정하지 않는다', () => {
  const s = quiet(newGame(1)), g = new Guide();
  const h = hint(g, s, ['insert'])!; assert.match(h.text, /비었다면/); assert.equal(h.tone, 'info');
});

test('피하는 법: 책상 가까이면 숙이기, 트인 곳이면 쏘는 순간, 넓게 퍼지는 탄이면 부채꼴 밖', () => {
  const s = quiet(newGame(1)), g = new Guide(), aim = (kind: 'bug' | 'conflict', x: number) => { s.enemies = [makeEnemy(s, kind, x, s.p.y, { aimT: 0.5, aimAng: 3.14 })]; };
  aim('bug', s.p.x + 120); assert.equal(hint(g, s)!.id, 'dodge'); assert.doesNotMatch(hint(g, s)!.text, /책상/);
  aim('conflict', s.p.x + 120); assert.equal(hint(g, s)!.id, 'fan');
  s.p.x = 13.6 * 32; assert.ok(deskNear(roomMsg(s), s.p.x, s.p.y)); aim('bug', s.p.x - 200);
  const h = hint(g, s)!; assert.equal(h.id, 'cover'); assert.deepEqual(h.keys, ['S']);
  s.p.crouch = true; assert.notEqual(hint(g, s)?.id, 'dodge');
});

test('세 번 해낸 것은 다시 말하지 않는다. 총이 막힌 채 오래 멈춰 있으면 다시 말한다', () => {
  const s = quiet(newGame(1)), g = new Guide(); for (let i = 0; i < LEARNED; i++) hint(g, s, ['unjam']);
  s.gun.jammed = true; assert.equal(hint(g, s), null);
  for (let i = 0; i < 130; i++) hint(g, s); assert.equal(hint(g, s)!.id, 'jam');
});

test('도움말 줄이기: 막혔을 때만은 총 이야기만, 끔은 아무 말도 하지 않는다', () => {
  const s = quiet(newGame(1)); s.enemies = [makeEnemy(s, 'bug', s.p.x + 120, s.p.y, { aimT: 0.5, aimAng: 3.14 })];
  assert.equal(hint(new Guide(), s, [], 'short'), null); assert.ok(hint(new Guide(), s, [], 'full'));
  s.gun.jammed = true; assert.ok(hint(new Guide(), s, [], 'short')); assert.equal(hint(new Guide(), s, [], 'off'), null);
});

test('방탄 · 모놀리스에 튕기면 까닭을 말한다', () => {
  const s = quiet(newGame(1)); s.enemies = [makeEnemy(s, 'legacy', s.p.x + 300, s.p.y)];
  assert.equal(hint(new Guide(), s, ['ricochet'])!.id, 'armor'); enterRoom(s, 9); assert.equal(hint(new Guide(), s, ['ricochet'])!.id, 'vent');
});
