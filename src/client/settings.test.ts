import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality, DEFAULTS, parseSettings, volumesOf } from './settings.ts';

test('설정: 비었거나 망가진 글은 처음 값, 알 수 있는 값만 받아 범위에 맞춘다', () => {
  for (const bad of [null, '', '{', '[]', '3', 'null']) assert.deepEqual(parseSettings(bad), DEFAULTS);
  const s = parseSettings(JSON.stringify({ master: 250, sfx: -4, music: 33, amb: 'x', quality: 'ultra', cross: 3, crouch: 'toggle', slow: 1, mute: true, 모름: 1 }));
  assert.deepEqual([s.master, s.sfx, s.music, s.amb, s.quality, s.cross, s.crouch, s.slow, s.mute], [100, 0, 35, DEFAULTS.amb, 'auto', 3, 'toggle', 'hold', true]);
  assert.deepEqual(parseSettings(JSON.stringify(s)), s);
  assert.equal(volumesOf(s).music, 35); assert.equal(parseSettings('{"story":false}').story, false);
});

test('화질 자동: 느린 채로 2초가 지나야 한 단계씩 내리고, 빨라져도 올리지 않는다', () => {
  const q = new AutoQuality(); let down = 0;
  for (let i = 0; i < 60; i++) if (q.add(30)) down++;
  assert.equal(down, 0); for (let i = 0; i < 10; i++) if (q.add(30)) down++;
  assert.equal(down, 1); assert.equal(q.level, 'medium');
  for (let i = 0; i < 600; i++) q.add(8); assert.equal(q.level, 'medium');
  for (let i = 0; i < 400; i++) q.add(40); assert.equal(q.level, 'low');
  const r = new AutoQuality(); for (let i = 0; i < 40; i++) r.add(900); assert.equal(r.level, 'high');
});

test('화질 자동: 싸우는 중에 낮음으로 내려야 하면 쉬는 틈까지 미룬다 (보통으로는 바로 내린다)', () => {
  const q = new AutoQuality(), slow = (n: number, fighting: boolean) => { let k = 0; for (let i = 0; i < n; i++) if (q.add(40, fighting)) k++; return k; };
  assert.equal(slow(50, true), 1); assert.equal(q.level, 'medium');
  assert.equal(slow(400, true), 0); assert.equal(q.level, 'low'); // 정해졌지만 아직 바꾸라고 하지 않는다
  assert.equal(q.add(8, true), false); assert.equal(q.add(8, false), true); assert.equal(q.add(8, false), false);
});
