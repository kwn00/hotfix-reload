import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newer } from './news.ts';
import { Culprit, newLines, quiet } from './ui/feed.ts';
import { outcome } from './ui/net.ts';
import { crisp, dotOf, scaleOf } from './ui/px.ts';
import { actTimes } from './ui/result.ts';
import { PENDING_LIMIT, readPending } from './ui/store.ts';
import { makeEnemy, newGame } from '../shared/game.ts';
import { snapshot } from '../shared/protocol.ts';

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

test('기록 올리기: 429 · 5xx 는 다시, 다시 보낸 409 는 이미 도착, 그 밖의 4xx 는 끝', () => {
  const good = { ok: true, saved: true, won: true, record: 5, kills: 1, deaths: 0, time: 5, score: 9 };
  assert.deepEqual(outcome(200, good, false), { kind: 'ok', result: { won: true, record: 5, kills: 1, deaths: 0, time: 5, score: 9, saved: true } });
  for (const st of [429, 500, 503, 0]) assert.equal(outcome(st, null, false).kind, 'retry');
  assert.equal(outcome(409, { error: '이미 올린 판이에요' }, true).kind, 'dup'); assert.equal(outcome(409, { error: '이미 올린 판이에요' }, false).kind, 'refused');
  assert.equal(outcome(409, { error: '게임이 업데이트됐어요' }, true).kind, 'refused'); assert.equal(outcome(400, { error: '너무 오래된 판이에요' }, true).kind, 'refused');
});

test('올리지 못한 기록: 버전이 다르거나 토큰이 다한 것은 버린다', () => {
  const p = JSON.stringify({ token: 't', log: { v: 3, ticks: 1, e: [] }, sum: { record: 1 }, at: 1000, version: '1.0.0' });
  assert.ok(readPending(p, '1.0.0', 2000)); assert.equal(readPending(p, '1.0.1', 2000), null); assert.equal(readPending(p, '1.0.0', 1001 + PENDING_LIMIT), null);
  for (const bad of [null, '', '{', '{}', '[]', '1']) assert.equal(readPending(bad, '1.0.0', 0), null);
});

test('막마다 걸린 시간 · 버전 비교', () => {
  const sp: number[] = []; sp[4] = 100; sp[9] = 250; sp[14] = 600; assert.deepEqual(actTimes(sp), [100, 150, 350]); assert.deepEqual(actTimes([]), [null, null, null]);
  assert.ok(newer('0.6.0', '0.5.9') && newer('0.10.0', '0.9.0')); assert.ok(!newer('0.5.1', '0.5.1') && !newer('0.5.1', '99'));
});
