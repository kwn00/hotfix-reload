import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newer } from './news.ts';
import { Culprit, newLines, quiet } from './ui/feed.ts';
import { outcome } from './ui/net.ts';
import { crisp, dotOf, scaleOf } from './ui/px.ts';
import { actTimes } from '../shared/board.ts';
import { PENDING_LIMIT, readLast, readPending } from './ui/store.ts';
import { makeEnemy, newGame } from '../shared/game.ts';
import { snapshot } from '../shared/protocol.ts';
import { REPLAY_VERSION } from '../shared/replay.ts';

test('글자 크기: 어떤 화면에서도 픽셀 글꼴 제 크기(10 · 12 · 15)의 정수배로 화면의 점에 맞는다', () => {
  for (const dpr of [1, 1.25, 1.5, 2, 3]) for (const h of [600, 700, 810, 1080, 1440, 2160]) for (const want of [12.6, 15.4, 20, 24, 44]) {
    const s = scaleOf(h * 1.78, h), f = crisp(want * s, dpr, 12), em = { Galmuri9: 10, Galmuri11: 12, Galmuri14: 15 }[f.family]!, k = f.px * dpr / em;
    assert.ok(Math.abs(k - Math.round(k)) < 1e-9 && k >= 1, `${h} ${dpr} ${want} → ${f.px}`);
    assert.ok(f.px >= 12 - 1e-9 && f.px / (want * s) < 1.35 && f.px / (want * s) > 0.74, `${want * s} → ${f.px}`);
    assert.ok(Number.isInteger(Math.round(dotOf(s, dpr) * dpr * 1e6) / 1e6));
  }
});

test('로그: 새로 생긴 줄만 골라낸다. 다른 곳에서 말하는 줄은 뺀다', () => {
  assert.deepEqual(newLines(['a', 'b'], ['a', 'b', 'c']), ['c']); assert.deepEqual(newLines(['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'b']), ['b']);
  assert.deepEqual(newLines(['a'], []), []); assert.deepEqual(newLines([], ['a']), ['a']); assert.deepEqual(newLines(['a', 'a'], ['a', 'a', 'a']), ['a']);
  assert.ok(quiet('1F · 로비') && quiet('Segmentation fault (core dumped)') && quiet('되살아났어요')); assert.ok(!quiet('탄창을 주웠어요'));
});

test('쓰러진 까닭: 나를 맞힌 탄을 쏜 적을 찾는다', () => {
  const s = newGame(1), c = new Culprit(); s.enemies = [makeEnemy(s, 'npe', 700, s.p.y), makeEnemy(s, 'qa', 300, s.p.y)];
  s.bullets = [{ id: 900, x: 690, y: s.p.y - 32, vx: -460, vy: 0, life: 1, enemy: true }]; c.tick(snapshot(s), ['enemy-fire']);
  s.bullets[0].x = s.p.x + 20; c.tick(snapshot(s), []); s.bullets = []; c.tick(snapshot(s), ['hit']); assert.equal(c.kind, 'npe'); c.reset(); assert.equal(c.kind, null);
});

test('서버의 답: 우리 서버의 JSON 인 4xx 만 거절이다. 그 밖(429 · 408 · 5xx · 앞단의 404 · HTML)은 모두 다시', () => {
  const good = { ok: true, saved: true, won: true, record: 5, kills: 1, deaths: 0, time: 5, score: 9 }, result = { won: true, record: 5, kills: 1, deaths: 0, time: 5, score: 9, saved: true, board: null };
  const me = { place: 3, record: 5, name: null, hidden: null }, err = (error: string) => ({ ok: false, error });
  assert.deepEqual(outcome(200, good, false), { kind: 'ok', result }); assert.deepEqual(outcome(200, { ...good, saved: false }, false), { kind: 'ok', result: { ...result, saved: false } });
  assert.deepEqual(outcome(200, { ...good, board: { me, total: 9 } }, false), { kind: 'ok', result: { ...result, board: { me, total: 9 } } });
  for (const board of [null, 1, {}, { me }, { me: null, total: 9 }, { me: { ...me, record: 'x' }, total: 9 }]) assert.deepEqual(outcome(200, { ...good, board }, false), { kind: 'ok', result });
  for (const st of [0, 200, 301, 403, 404, 408, 409, 413, 500, 502, 503]) for (const body of [null, '<html>', {}, { error: '우리 모양이 아님' }]) assert.equal(outcome(st, body, true).kind, 'retry', `${st} ${JSON.stringify(body)}`);
  for (const st of [408, 429, 500, 503]) assert.deepEqual(outcome(st, err('아직 확인하는 중이에요'), true), { kind: 'retry', why: '아직 확인하는 중이에요' });
  for (const st of [400, 403, 409, 413]) assert.deepEqual(outcome(st, err('너무 오래된 판이에요'), true), { kind: 'refused', why: '너무 오래된 판이에요' });
  // 0.6.0 서버는 먼저 도착해 있던 판을 다시 올리면 409 '이미'를 준다. 처음 올린 것이면 거절이다
  assert.equal(outcome(409, err('이미 올린 판이에요'), true).kind, 'dup'); assert.equal(outcome(409, err('이미 올린 판이에요'), false).kind, 'refused');
});

test('올리지 못한 기록: 규칙 번호가 다르거나 토큰이 다한 것은 버린다. 0.6.0 의 하나짜리 모양도 읽고, 앱 버전은 보지 않는다', () => {
  const p = { token: 't', log: { v: REPLAY_VERSION, ticks: 1, e: [[1, 0, 0, 0, 0]] }, sum: { record: 1 }, startedAt: 1000 }, read = (x: unknown, now = 2000) => readPending(JSON.stringify(x), now).map(q => q.token);
  assert.deepEqual(read({ ...p, version: '0.6.0' }), ['t']); assert.deepEqual(read([p, { ...p, token: 'u' }]), ['t', 'u']); assert.deepEqual(read([p], 999 + PENDING_LIMIT), ['t']); assert.deepEqual(read([p], 1001 + PENDING_LIMIT), []);
  for (const bad of [null, 1, {}, [], { token: 1 }, { ...p, log: { ...p.log, v: REPLAY_VERSION + 1 } }, { ...p, log: null }, { ...p, sum: null }, { ...p, startedAt: 'x' }]) assert.deepEqual(read([bad, p]), ['t'], JSON.stringify(bad));
  for (const bad of [null, '', '{', '{}', '[]', '1']) assert.deepEqual(readPending(bad, 0), []);
});

test('지난 보고서: 요약만 있는 예전 것은 요약만, 모양이 틀린 것은 다시 펴지 않는다', () => {
  const sum = { record: 5, time: 5, deaths: 1, kills: 2, splits: [1, null, 3], verified: true }, l = { record: 5, deaths: 1, coffee: '식었다' };
  const full = { sum, mergeAt: 1, monolithAt: null, verify: 'ok', date: '2026년 1월 1일', before: [] }, read = (x: unknown) => readLast(JSON.stringify(x));
  assert.deepEqual(read({ ...l, full }), { ...l, full }); assert.equal(read(l)?.record, 5); assert.equal(read(l)?.full, undefined);
  for (const bad of [{ sum: {} }, { sum: null }, { before: 'x' }, { date: 1 }]) {
    const r = read({ ...l, full: { ...full, ...bad } }); assert.equal(r?.record, 5); assert.equal(r?.full, undefined);
  }
  for (const bad of [null, '', '{', '{}', '[]', '1']) assert.equal(readLast(bad), null);
});

test('막마다 걸린 시간 · 버전 비교', () => {
  const sp: number[] = []; sp[4] = 100; sp[9] = 250; sp[14] = 600; assert.deepEqual(actTimes(sp), [100, 150, 350]); assert.deepEqual(actTimes([]), [null, null, null]);
  assert.ok(newer('0.6.0', '0.5.9') && newer('0.10.0', '0.9.0')); assert.ok(!newer('0.5.1', '0.5.1') && !newer('0.5.1', '99'));
});
