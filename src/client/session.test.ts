import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESUME_LIMIT_MS, readSaved, resume, Session } from './session.ts';
import { replay } from '../shared/replay.ts';
import { NO_INPUT, type TickInput } from '../shared/runner.ts';

/** 이리저리 움직이며 쏘고 장전하는 입력 */
function play(s: Session, n: number, seed = 5) {
  let q = seed; const r = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  for (let i = 0; i < n && !s.won; i++) {
    const a = r(), inp: TickInput = { ...NO_INPUT, mx: a > 0.35 ? 1 : a < 0.1 ? -1 : 0, aim: r() * 6 - 3, jump: r() > 0.96, crouch: r() > 0.9, fire: r() > 0.88, interact: r() > 0.8, slowmo: r() > 0.9,
      act: r() > 0.93 ? (['eject', 'grab1', 'insert', 'rack'] as const)[Math.floor(r() * 4)] : null };
    s.tick(inp);
  }
}

test('이어서 하기: 저장한 기록으로 되살린 판은 하던 판과 똑같고, 이어서 해도 서버의 검증과 같다', () => {
  const a = new Session(4242, 'tok'); play(a, 1400);
  const text = JSON.stringify(a.save('1.2.3', 1000)), v = readSaved(text, '1.2.3', 2000)!;
  assert.ok(v);
  const b = resume(v);
  assert.deepEqual(b.snap, a.snap); assert.deepEqual(b.stats, a.stats); assert.deepEqual(b.splits, a.splits);
  assert.deepEqual(b.recorder.log(), a.recorder.log());
  play(a, 600, 77); play(b, 600, 77);
  assert.deepEqual(b.snap, a.snap);
  const r = replay(4242, b.recorder.log());
  assert.equal(r.score, b.snap.score); assert.equal(r.record, b.snap.record); assert.equal(r.kills, b.snap.kills);
});

test('저장한 판을 버리는 때: 버전이 다름 · 너무 오래됨 · 모양이 틀림', () => {
  const a = new Session(1, null); play(a, 30);
  const t = JSON.stringify(a.save('1.0.0', 0));
  assert.ok(readSaved(t, '1.0.0', 10)); assert.equal(readSaved(t, '1.0.1', 10), null); assert.equal(readSaved(t, '1.0.0', RESUME_LIMIT_MS + 1), null);
  for (const bad of [null, '', '{', '{}', '[]', JSON.stringify({ ...JSON.parse(t), log: { v: 1 } }), JSON.stringify({ ...JSON.parse(t), seed: 'x' })]) assert.equal(readSaved(bad, '1.0.0', 10), null);
});

test('방을 나갈 때마다 그때까지의 기록 시간을 적는다', () => {
  const a = new Session(9, null), s = a.runner.state;
  for (let i = 0; i < 60; i++) a.tick(NO_INPUT);
  s.p.x = (s.map.w - 1) * 32 - 12; a.tick({ ...NO_INPUT, interact: true });
  assert.equal(s.room, 1); assert.equal(a.splits.length, 1); assert.ok(Math.abs(a.splits[0] - 2000) < 60, String(a.splits[0]));
  assert.equal(a.room.room, 1); assert.equal(a.prev, null);
});
