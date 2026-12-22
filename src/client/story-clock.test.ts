import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ClockMarks, coffee, dateText, elapsed, fill, jumpText, realShort, realTime, restartPercent, rewindText, valuesOf, wallAfter, wallClock } from './story/clock.ts';

const M = 60_000;
test('진짜 시각: 금 23:47 + 스톱워치. 자정을 넘기면 토요일', () => {
  assert.equal(realShort(0), '금 23:47'); assert.equal(realShort(12 * M + 59_999), '금 23:59'); assert.equal(realShort(13 * M), '토 00:00');
  assert.equal(realShort(17 * M), '토 00:04');
  assert.equal(realTime(11 * M + 32_400), '금요일 밤 11시 58분'); assert.equal(realTime(13 * M - 1), '금요일 밤 11시 59분'); assert.equal(realTime(17 * M), '토요일 0시 4분');
  assert.equal(realTime(80 * M), '토요일 1시 7분');
});
test('스톱워치를 말로: 초를 언제나 붙인다', () => {
  assert.equal(elapsed(692_400), '11분 32초'); assert.equal(elapsed(540_000), '9분 0초'); assert.equal(elapsed(3_852_000), '1시간 4분 12초'); assert.equal(elapsed(0), '0분 0초');
});
test('커피의 온도 · 날짜 · 글 채우기', () => {
  assert.deepEqual([0, 359_999, 360_000, 540_000, 780_000, 1_200_000, 9e9].map(r => coffee(r)[0]), ['뜨거움', '뜨거움', '딱 좋음', '미지근함', '식음', '차가움', '차가움']);
  assert.equal(dateText(new Date(2026, 11, 22)), '2026년 12월 22일');
  assert.equal(fill('{record} · {deaths}번 · {없는것}', valuesOf(692_400, { deaths: 3 })), '11:32.4 · 3번 · {없는것}');
});
test('벽시계: 1막은 진짜 시각과 같고, 보스가 쓰러질 때마다 1.2초 동안 돌아 뛴다', () => {
  const m = new ClockMarks(), at = (room: number, record: number) => wallClock({ record }, room, m),
    tick = (room: number, record: number, ev: string[] = [], dt = 0.1) => m.frame({ record, room }, ev, dt);
  assert.deepEqual(at(0, 0), { text: '금 23:47', blink: true, strike: false, spin: false }); assert.equal(at(3, 14 * M).text, '토 00:01'); // 1막에서 자정을 넘긴 판
  tick(4, 4 * M); assert.equal(at(4, 4 * M).text, '금 23:51');
  tick(4, 4 * M, ['kill', 'boss-down']); assert.equal(m.mergeAt, 4 * M); const s0 = at(4, 4 * M); assert.equal(s0.spin, true); assert.equal(s0.text, '금 23:51');
  let last = '금 23:51'; for (let i = 0; i < 11; i++) { tick(4, 4 * M + i * 100); const w = at(4, 4 * M); assert.ok(w.text >= last || w.text.startsWith('토'), w.text);
    last = w.text; }
  tick(4, 4 * M + 1300, [], 0.2); assert.deepEqual(at(4, 4 * M + 1300), { text: '토 03:12', blink: true, strike: false, spin: false }); assert.equal(at(4, 6 * M).text, '토 03:12');
  tick(5, 5 * M); assert.equal(at(5, 5 * M).text, '토 03:12'); assert.equal(at(7, 7 * M + 30_000).text, '토 03:14');
  tick(9, 9 * M, ['boss-down']); assert.equal(m.monolithAt, 9 * M); assert.equal(at(9, 9 * M).text, '토 03:16'); tick(9, 9 * M, [], 0.6); const mid = at(9, 9 * M);
  assert.ok(mid.spin && /^[토일월]/.test(mid.text), mid.text);
  tick(9, 9 * M, [], 1); assert.deepEqual(at(9, 9 * M + 5), { text: '월 06:58', blink: false, strike: false, spin: false });
  for (const r of [10, 13]) assert.deepEqual(at(r, 30 * M), { text: '월 06:58', blink: false, strike: false, spin: false }); assert.equal(at(14, 30 * M).strike, true);
});
test('이어서 하기: 방을 나간 때로 시각을 되찾는다', () => {
  const m = new ClockMarks().resume([1, 2, 3, 4, 300_000, 6, 7, 8, 9, 600_000]); assert.equal(m.mergeAt, 300_000); assert.equal(m.monolithAt, 600_000);
  assert.equal(wallClock({ record: 420_000 }, 7, m).text, '토 03:14');
});
test('재시작 표시와 장면 속 시계', () => {
  assert.deepEqual([9, 10, 11, 12, 13, 14].map(restartPercent), [null, 12, 40, 71, 98, 99]);
  assert.equal(rewindText(700_000, 0), '월 06:59'); assert.equal(rewindText(700_000, 1), '금 23:58'); assert.equal(jumpText(4, 240_000, 0), '금 23:51');
  assert.equal(jumpText(4, 240_000, 1), '토 03:12'); assert.equal(jumpText(9, 0, 1), '월 06:58');
  assert.equal(jumpText(9, 541_000, 0), '토 03:12'); assert.equal(jumpText(9, 541_000, 0, 262_000), '토 03:16'); // 2막에 들어선 때를 알면 방에서 보던 시각부터 돈다
  assert.deepEqual([4, 9, 5].map(wallAfter), ['토 03:12', '월 06:58', null]);
});
