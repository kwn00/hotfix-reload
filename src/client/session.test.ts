import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESUME_LIMIT_MS, readSaved, resume, Session } from './session.ts';
import { replay } from '../shared/replay.ts';
import { NO_INPUT, type TickInput } from '../shared/runner.ts';

/** 이리저리 움직이며 쏘고 장전하는 입력 */
function play(s: Session, n: number, seed = 5, stop = () => false) {
  let q = seed; const r = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  for (let i = 0; i < n && !s.won && !stop(); i++) {
    const a = r(), inp: TickInput = { ...NO_INPUT, mx: a > 0.35 ? 1 : a < 0.1 ? -1 : 0, aim: r() * 6 - 3, jump: r() > 0.96, crouch: r() > 0.9, fire: r() > 0.88, interact: r() > 0.8, slowmo: r() > 0.9,
      act: r() > 0.93 ? (['eject', 'grab1', 'insert', 'rack'] as const)[Math.floor(r() * 4)] : null };
    s.tick(inp);
  }
}

test('이어서 하기: 저장한 기록으로 되살린 판은 하던 판과 똑같고, 이어서 해도 서버의 검증과 같다', () => {
  const a = new Session(4242, 'tok'); play(a, 1400);
  const text = JSON.stringify(a.save()), v = readSaved(text, a.startedAt + 2000)!;
  assert.ok(v); assert.equal(v.token, 'tok'); assert.equal(v.late, false);
  const b = resume(v);
  assert.deepEqual(b.snap, a.snap); assert.deepEqual(b.splits, a.splits);
  assert.deepEqual(b.recorder.log(), a.recorder.log());
  play(a, 600, 77); play(b, 600, 77);
  assert.deepEqual(b.snap, a.snap);
  const r = replay(4242, b.recorder.log());
  assert.equal(r.score, b.snap.score); assert.equal(r.record, b.snap.record); assert.equal(r.kills, b.snap.kills);
});

test('저장한 판을 버리는 때: 규칙 번호가 다름 · 모양이 틀림. 앱 버전은 보지 않는다', () => {
  const a = new Session(1, null, 0); play(a, 30);
  const t = JSON.stringify(a.save()), log = a.recorder.log();
  assert.ok(readSaved(t, 10)); assert.ok(readSaved(JSON.stringify({ version: '0.6.0', ...a.save() }), 10)); // 0.6.0 이 적은 것도 규칙이 같으면 이어서 한다
  assert.equal(readSaved(JSON.stringify({ ...a.save(), log: { ...log, v: log.v + 1 } }), 10), null);
  for (const bad of [null, '', '{', '{}', '[]', JSON.stringify({ ...JSON.parse(t), log: { v: 1 } }), JSON.stringify({ ...JSON.parse(t), seed: 'x' })]) assert.equal(readSaved(bad, 10), null);
});

test('기한은 판을 시작한 때부터 잰다: 저장 · 이어서 하기를 거듭해도 늘지 않고, 지나면 토큰 없이 이어서 한다', () => {
  const T0 = 1_700_000_000_000; let s = new Session(3, 'tok', T0); play(s, 40);
  const read = (now: number) => readSaved(JSON.stringify(s.save()), now)!;
  for (let h = 5; h < 23; h += 5) { const v = read(T0 + h * 3600e3); assert.equal(v.token, 'tok'); s = resume(v); assert.equal(s.startedAt, T0); play(s, 40); }
  assert.equal(read(T0 + RESUME_LIMIT_MS).token, 'tok');
  const late = read(T0 + RESUME_LIMIT_MS + 1); assert.equal(late.token, null); assert.equal(late.late, true); assert.deepEqual(resume(late).snap, s.snap);
  // 한 번 토큰을 뺀 판은 그 뒤로도 기록 없는 판이다. 처음부터 토큰이 없던 판은 '기한이 지남'이 아니다
  s = resume(late); assert.equal(read(T0).token, null); assert.equal(read(T0 + 1e12).late, false);
  // 언제 시작했는지 모르는 저장은 기한이 지난 것으로 본다
  const t = new Session(3, 'tok', T0); play(t, 5); const odd = { ...t.save(), startedAt: undefined }; assert.equal(readSaved(JSON.stringify(odd), T0)!.token, null);
});

test('되살아난 틱에는 앞 모습이 없다 (쓰러진 자리에서 미끄러져 오지 않는다)', () => {
  const a = new Session(9, null), s = a.runner.state; a.tick(NO_INPUT); assert.ok(a.prev);
  s.p.hp = 1; s.p.invuln = 0; s.p.x += 200; s.bullets.push({ id: 1e6, x: s.p.x, y: s.p.y - 20, vx: 0, vy: 0, life: 1, enemy: true });
  a.tick(NO_INPUT); assert.ok(a.snap.dead && a.prev);
  while (a.snap.dead) { assert.ok(a.prev); a.tick(NO_INPUT); }
  assert.equal(a.prev, null); a.tick(NO_INPUT); assert.ok(a.prev);
});

test('방을 나갈 때마다 그때까지의 기록 시간을 적는다', () => {
  const a = new Session(9, null), s = a.runner.state;
  for (let i = 0; i < 60; i++) a.tick(NO_INPUT);
  s.p.x = (s.map.w - 1) * 32 - 12; a.tick({ ...NO_INPUT, interact: true });
  assert.equal(s.room, 1); assert.equal(a.splits.length, 1); assert.ok(Math.abs(a.splits[0] - 2000) < 60, String(a.splits[0]));
  assert.equal(a.room.room, 1); assert.equal(a.prev, null);
});

test('쓰러진 뒤 어느 틱에 저장해도 되감기가 되지 않는다: 이어서 하면 벌점까지 그대로 되살아난다', () => {
  const a = new Session(9, 'tok'); play(a, 4000, 7, () => a.snap.dead); assert.ok(a.snap.dead); assert.equal(a.snap.deaths, 1);
  const saves = [a.save()]; while (a.snap.dead) { a.tick(NO_INPUT); saves.push(a.save()); } assert.ok(saves.length > 10);
  const end = 60; for (let i = 0; i < end; i++) a.tick(NO_INPUT);
  saves.forEach((v, i) => {
    const b = resume(readSaved(JSON.stringify(v), a.startedAt)!); assert.equal(b.snap.deaths, 1); assert.equal(b.snap.record, v.record);
    for (let k = 0; k < saves.length - 1 - i + end; k++) b.tick(NO_INPUT); assert.deepEqual(b.snap, a.snap);
  });
});

test('이름 없이 세는 판: 번호 · 전에 간 방 · 방마다의 셋이 저장과 이어서 하기에서 그대로다', () => {
  const mark = { id: 'abcdefgh_1234567', first: true }, a = new Session(9, 'tok', 1000, mark); play(a, 6000, 7); assert.ok(a.snap.deaths > 1);
  const all = (s: Session, i: 0 | 1 | 2) => s.rooms.reduce((n, r) => n + r[i], 0); assert.equal(all(a, 0), a.runner.ticks); assert.equal(all(a, 1), a.snap.deaths); assert.equal(a.rooms.length, a.room.room + 1);
  const v = readSaved(JSON.stringify(a.save()), 2000)!, b = resume(v); assert.deepEqual(v.count, { ...mark, rooms: a.rooms }); assert.deepEqual([b.mark, b.rooms], [mark, a.rooms]);
  const saved = a.save(), was = structuredClone(saved.count); play(a, 300, 3); play(b, 300, 3); assert.deepEqual(b.rooms, a.rooms); assert.deepEqual(saved.count, was); // 저장한 것은 그 뒤에 바뀌지 않는다
  // 하는 도중에 끄면 저장에서도 사라지고, 세지 않는 판의 저장은 0.8 의 것과 같다
  a.mark = null; assert.ok(!('count' in a.save())); assert.equal(resume(readSaved(JSON.stringify(a.save()), 2000)!).mark, null); assert.equal(new Session(9, null).mark, null);
});
