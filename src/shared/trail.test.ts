import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APP_VERSION } from './releases.ts';
import { REPLAY_VERSION } from './replay.ts';
import { AT, readTrail, type Trail } from './trail.ts';

const ok: Trail = { id: 'abcdefghijkl_-09', v: REPLAY_VERSION, app: APP_VERSION, first: true, rec: true, at: 1, ticks: 900, rooms: [[8, 0, 1], [7, 2, 0]] };

test('자국: 정해진 것만 받는다', () => {
  assert.deepEqual(readTrail({ ...ok, name: '누구', token: 'x' }), ok, '모르는 값은 버린다');
  assert.deepEqual(readTrail({ ...ok, at: AT.pressed, ticks: 0, rooms: [] })?.at, -3);
  assert.equal(readTrail({ ...ok, at: AT.won, rooms: Array.from({ length: 15 }, () => [1, 0, 0]) })?.rooms.length, 15);
  const bad: Record<string, unknown>[] = [{ id: 'short' }, { id: 'abcdefghijkl_-0<' }, { v: 2 }, { v: REPLAY_VERSION + 1 }, { app: '0.9' }, { app: '<b>' }, { first: null }, { first: -1 }, { rec: 1 }, { at: 16 }, { at: -4 }, { at: 1.5 }, { at: 2 }, { ticks: -1 }, { rooms: [[8, 0], [7, 2, 0]] }, { rooms: [[8, 0, -1], [7, 2, 0]] }, { rooms: 'x' }];
  for (const b of bad) assert.equal(readTrail({ ...ok, ...b }), null, JSON.stringify(b));
  for (const x of [null, undefined, 'x', 3, []]) assert.equal(readTrail(x), null);
});

test('자국: 너무 큰 수는 거절하지 않고 자른다', () => {
  assert.deepEqual(readTrail({ ...ok, rooms: [[90_000, 5000, 5000], [1, 0, 0]] })?.rooms[0], [7200, 999, 999]);
});
