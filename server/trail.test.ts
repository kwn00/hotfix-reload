// 이름 없이 세기: 합치는 규칙 · 표와 감추기 · 모았다가 적기 · API · 두 저장소와 README 의 SQL 이 같은 수를 주는가. 정한 것은 docs/design/trail-0.9.md.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mulberry32 } from '../src/shared/game.ts';
import { REPLAY_VERSION as V } from '../src/shared/replay.ts';
import { AT, readTrail, type RoomTrail, type Trail } from '../src/shared/trail.ts';
import { day } from './board.ts';
import { MemoryStore, PostgresStore, type RunStore } from './store.ts';
import { noDb, result, schema, serveApi, tokenFor, win, wire } from './testkit.ts';
import { ago, asks, COOL_MS, COUNT_MS, LONG_MS, MAX_BOX, merged, QUIET_MS, RETRY_MS, table, TrailBox, yearAgo, type OpenRow, type TrailRow, type TrailSums } from './trail.ts';

const TODAY = '2026-12-27', id = (n: number | string) => String(n).padStart(16, '0'), quiet = (t: TestContext) => t.mock.method(console, 'error', () => {}), idle = () => new Promise(r => setImmediate(r));
/** at 까지 간 판. here: 마지막 방에서 쓰러진 수 */
const trail = (n: number | string, at: number, here = 0, o: Partial<Trail> = {}): Trail => ({ id: id(n), v: V, app: '0.9.0', first: true, rec: true, at, ticks: Math.max(0, at) * 900 + here, rooms: Array.from({ length: Math.max(0, Math.min(at + 1, AT.won)) }, (_, r): RoomTrail => [30, r === at ? here : 0, 1]), ...o });
const row = (n: number | string, at: number, here = 0, o: Partial<TrailRow> = {}): TrailRow => ({ ...trail(n, at, here), day: '2026-12-20', ...o });
const sums = (o: Partial<TrailSums> = {}): TrailSums => ({ since: '2026-11-01', began: '2026-11-01', pressed: 50, opens: { play: 80, small: 20, nogl: 6 }, asks: Array.from({ length: 6 }, (): [number, number] => [30, 6]), sent: 6, saved: 7, ...o });

/** 한 판이 보내는 소식을 차례대로. 끝은 at · 마지막 방에서 쓰러진 수는 rnd 가 정한다. rec 인 판의 몇은 도중에 하루를 넘겨 판 토큰이 빠진다 */
function walk(n: number | string, rnd: () => number, first: boolean, at: number, rec: boolean): Trail[] {
  const out: Trail[] = [], rooms: RoomTrail[] = []; let ticks = 0; const late = rnd() < 0.2 ? Math.floor(rnd() * 16) : 99, say = (at: number, rec: boolean) => out.push({ id: id(n), v: V, app: '0.9.0', first, rec: rec && at < late, at, ticks, rooms: rooms.map((r): RoomTrail => [...r]) });
  for (let a: number = AT.pressed; a <= Math.min(at, AT.won); a++) {
    if (a >= 0 && a < AT.won) rooms.push([0, 0, 0]); say(a, rec && a >= AT.intro); if (a < 0 || a >= AT.won) continue; const r = rooms[a];
    for (let falls = Math.floor(rnd() * (a === at ? 7 : 3)), k = 0; k <= falls; k++) { const s = 1 + Math.floor(rnd() * 60); ticks += s * 30 + Math.floor(rnd() * 30); r[0] += s; r[2] += rnd() < 0.4 ? 1 : 0; if (k < falls) { r[1]++; say(a, rec); } }
  }
  return out;
}

test('받는 모양: 방의 수가 닿은 자리와 맞아야 하고, 큰 수는 자르고, 모르는 것은 담지 않는다', () => {
  for (const at of [-3, -2, -1, 0, 7, 14, 15]) { const x = trail('a', at); assert.deepEqual(readTrail({ ...x, seed: 7, ammo: 3, player: 'k' }), x); }
  assert.deepEqual(readTrail(trail('a', 0, 0, { rooms: [[7201, 1000, 5000]] }))!.rooms, [[7200, 999, 999]]); const x = trail('a', 1);
  for (const o of [{ id: 'a' }, { id: `${id('a').slice(1)}!` }, { v: 2 }, { v: V + 1 }, { app: '0.9' }, { app: '0.9.0-봇' }, { first: -1 }, { first: null }, { rec: 1 }, { at: 16 }, { at: -4 }, { at: 0 }, { at: 2 }, { at: 0.5 }, { ticks: -1 }, { ticks: 2 ** 31 }, { rooms: null }, { rooms: [[1, 2, 3]] }, { rooms: [[1, 2, 3], [1, 2]] }, { rooms: [[1, 2, 3], [1, 2, -1]] }, { rooms: [[1, 2, 3], [1, 2, '3']] }]) assert.equal(readTrail({ ...x, ...o }), null, JSON.stringify(o));
  for (const o of [null, 1, 'x', [], {}]) assert.equal(readTrail(o), null);
});

test('합치기: 어떤 차례로 와도 더 나아간 소식이 남고, 판 토큰도 그 소식의 것이다. 날짜 · 버전 · first 는 먼저 온 것', () => {
  const rnd = mulberry32(3);
  for (let i = 0; i < 200; i++) {
    const all = walk('a', rnd, false, Math.floor(rnd() * 19) - 3, rnd() < 0.7), last = all.at(-1)!, mix = all.map(x => [rnd(), x] as const).sort((x, y) => x[0] - y[0]).map((x, k): TrailRow => ({ ...x[1], day: `2026-12-${20 + (k > 0 ? 1 : 0)}`, app: `0.9.${k}` })), m = mix.reduce(merged);
    assert.deepEqual(m, { ...last, day: '2026-12-20', app: '0.9.0' }); assert.deepEqual(merged(m, mix[0]), m, '다시 와도 같다');
  }
  // 같은 초 안에 멈췄다가 이어 쓰러진 것은 틱으로 가린다
  assert.equal(merged(row('a', 4, 1, { ticks: 9000 }), row('a', 4, 2, { ticks: 9008 })).rooms[4][1], 2); assert.equal(merged(row('a', 4, 2, { ticks: 9008 }), row('a', 4, 1, { ticks: 9000 })).rooms[4][1], 2);
  // 하루를 넘겨 이어서 깬 판: 토큰이 빠졌으니 저장되지 않는 것이 맞다. '올리기의 고장'(7번 줄)으로 세지 않는다. 뒤바뀌어 닿아도 같다
  const day1 = row('a', 9, 0), day2 = row('a', AT.won, 0, { rec: false }); assert.deepEqual([merged(day1, day2).rec, merged(day2, day1).rec, merged(row('a', AT.intro, 0, { rec: false }), day1).rec], [false, false, true]);
});

test('표의 셈: 줄마다 바탕과 그런 판 (문턱의 바로 위아래)', () => {
  const pick = (n: string, falls: number, picks: number) => row(n, 4, 0, { rooms: [[9, 0, picks], [9, 0, 0], [9, 0, 0], [9, 0, 0], [9, falls, 0]] });
  const l = [row(1, -3), row(2, -2), row(3, -1), row(4, 0, 2), row(5, 0, 3), row(6, 1, 0), row(7, 2, 3), row(8, 2, 2), row(9, 4, 9), row(10, 5, 9), row(11, 10, 3), row(12, 14, 2), row(13, 14, 3), row(14, 15), pick('few', 45, 16), pick('enough', 45, 17)];
  // 45번 쓰러지고 다섯 방 = 시도 50번: 16개는 셋에 하나꼴(34%) 아래, 17개는 아니다. 9번 쓰러지고 다섯 방에서 다섯 개(5/14)는 주운 것이다
  assert.deepEqual(asks(l), [[16, 3], [13, 2], [10, 4], [4, 1], [10, 2], [4, 2]]);
});

test('감추기: 바탕이 10 아래면 말하지 않고, 5 아래의 수는 null 이고, 감춘 것마다 까닭이 있고, 다른 줄에서 빼어 알 수 없다', () => {
  const one = (of: number, n: number, i = 2) => table(sums({ asks: sums().asks.map((a, j): [number, number] => (j === i ? [of, n] : a)) }), TODAY).rows[i], b = '바탕이 10 아래예요';
  assert.deepEqual(one(9, 9), { no: 3, what: '3 ~ 5번 방에서 세 번 이상 쓰러지고 멈춤', of: null, n: null, over: null, hidden: { of: b, n: b } });
  assert.deepEqual([one(10, 4), one(10, 5), one(10, 6), one(19, 11), one(19, 12), one(20, 7), one(20, 8), one(33, 13), one(33, 14)].map(r => [r.of, r.n, r.over]), [[10, null, false], [10, 5, false], [10, 6, true], [19, 11, false], [19, 12, true], [20, 7, false], [20, 8, true], [33, 13, false], [33, 14, true]]);
  assert.deepEqual(one(10, 0).hidden, { n: '5 아래예요' }); assert.equal(one(10, 0).n, null, '0 도 감춘다');
  // 1번 줄의 수를 감추면 2번 줄의 바탕(= 1번 줄의 바탕 - 그 수)도 감춘다
  const near = (lost: number) => table(sums({ asks: [[20, lost], [20 - lost, 9], [15, 6], [6, 6], [15, 6], [10, 5]] }), TODAY).rows; assert.deepEqual([near(4)[0].n, near(4)[1].of, near(4)[1].n, near(4)[1].over], [null, null, 9, false]); assert.ok(near(4)[1].hidden.of); assert.deepEqual([near(5)[0].n, near(5)[1].of], [5, 15]);
  const s = table(sums(), TODAY).start; assert.deepEqual(s, { weeks4: true, pressed: 50, over: false, opens: { play: 80, small: 20, nogl: 6 }, hidden: {} });
  const low = table(sums({ pressed: 9, opens: { play: 9, small: 4, nogl: 0 } }), TODAY).start; assert.deepEqual([low.pressed, low.over, low.opens], [null, true, { play: 9, small: null, nogl: null }]); assert.deepEqual(Object.keys(low.hidden).sort(), ['nogl', 'pressed', 'small']);
  assert.deepEqual(table(sums({ opens: { play: 8, small: 1, nogl: 0 } }), TODAY).start.opens, { play: null, small: null, nogl: null });
  // 4주가 차기 전에는 '적다'고 하지 않는다
  assert.deepEqual([ago(TODAY, 27), ago(TODAY, 26)].map(began => { const { weeks4, over } = table(sums({ began, pressed: 3 }), TODAY).start; return [weeks4, over]; }), [[true, true], [false, null]]); assert.equal(table(sums({ began: null }), TODAY).start.over, null); assert.equal(table(sums({ since: null, pressed: 0 }), TODAY).start.over, true, '열기만 하고 아무도 시작하지 않은 4주');
  // 사라진 완주는 하나라도 알린다. 저장된 쪽이 많은 것은 정상이다
  assert.deepEqual([[1, 0], [6, 5], [6, 6], [0, 3]].map(([sent, saved]) => { const { lost, sent: a, saved: b } = table(sums({ sent, saved }), TODAY).wins; return [a, b, lost]; }), [[null, null, true], [6, 5, true], [6, 6, false], [null, null, false]]);
  const rnd = mulberry32(9), num = (n: number) => Math.floor(rnd() * n);
  for (let i = 0; i < 500; i++) {
    const lost = num(12), all = lost + num(30), far = num(all - lost + 1), stuck = num(far + 1), t = table(sums({ pressed: num(20), opens: { play: num(12), small: num(12), nogl: num(12) }, asks: [[all, lost], [all - lost, num(all - lost - far + 1)], [far, stuck], [stuck, num(stuck + 1)], [far, num(far - stuck + 1)], [num(far + 1), 0]], sent: num(9), saved: num(9) }), TODAY);
    for (const r of [...t.rows, t.start, { ...t.start.opens, hidden: t.start.hidden }, t.wins] as any[]) for (const [k, v] of Object.entries(r)) if (['of', 'n', 'pressed', 'play', 'small', 'nogl', 'sent', 'saved'].includes(k)) { assert.equal(v === null, k in r.hidden, k); if (typeof v === 'number') assert.ok(v >= 5); }
    const [a, b] = t.rows; if (a.n === null && a.of !== null) assert.equal(b.of, null);
  }
});

test('날짜: 한국 날짜로 세고, 열두 달 앞은 윤날에도 있는 날이다', () => {
  assert.deepEqual([ago('2026-03-01', 1), ago('2026-01-02', 3), yearAgo('2026-12-27'), yearAgo('2028-02-29')], ['2026-02-28', '2025-12-30', '2025-12-27', '2027-03-01']);
});

/** 적은 것을 세는 저장소. down: 적지 못한다 */
class Lab extends MemoryStore { down = false; hang: Promise<void> | null = null; wrote: number[] = []; counts = 0; swept: string[] = [];
  override async walk(t: readonly TrailRow[], o: readonly OpenRow[]) { await this.hang; if (this.down) throw new Error('down'); this.wrote.push(t.length); return super.walk(t, o); }
  override async sweep(b: string) { this.swept.push(b); return super.sweep(b); }
  override async trails(...a: Parameters<MemoryStore['trails']>) { this.counts++; if (this.down) throw new Error('down'); return super.trails(...a); } }
const T0 = Date.UTC(2026, 11, 26, 16); // 한국은 27일 01시

test('모으기: 10분 조용하면, 또는 처음 것에서 한 시간이 지나면 적는다. 모은 것이 없으면 DB 를 건드리지 않는다', async () => {
  let now = T0; const st = new Lab(), b = new TrailBox(st, () => now), tick = async () => { b.tick(); await idle(); };
  await tick(); await b.flush(); assert.deepEqual([st.wrote, st.swept], [[], []]);
  b.add(trail('a', -3)); now += QUIET_MS - 1; b.add(trail('a', 0)); now += QUIET_MS - 1; await tick(); assert.deepEqual(st.wrote, []); now++; await tick(); assert.deepEqual(st.wrote, [1]); assert.deepEqual(st.swept, ['2025-12-27']); now += LONG_MS; await tick(); assert.deepEqual(st.wrote, [1]);
  for (let m = 0; m < 60; m++) { b.add(trail(`x${m}`, 0)); await tick(); assert.deepEqual(st.wrote, [1]); now += 60_000; } await tick(); assert.deepEqual(st.wrote, [1, 60]); assert.equal(st.swept.length, 1, '하루에 한 번만 지운다');
  b.open('play'); b.open('play'); b.open('small'); now += QUIET_MS; await tick(); assert.deepEqual(st.wrote, [1, 60, 0], '연 횟수만 있어도 적는다'); assert.deepEqual((await st.trails(V, TODAY)).opens, { play: 2, small: 1, nogl: 0 });
  now += 24 * 60 * 60_000; b.open('nogl'); await b.flush(); assert.deepEqual(st.swept, ['2025-12-27', '2025-12-28']);
});

test('모으기: 적지 못하면 들고 있다가 사이를 늘리며 다시 하고, 그사이에 온 것과 합쳐 한 번만 센다', async t => {
  const said = quiet(t); let now = T0; const st = new Lab(), b = new TrailBox(st, () => now), tick = async () => { b.tick(); await idle(); }, tries = () => said.mock.callCount();
  st.down = true; b.add(trail('a', 3, 1)); b.open('play'); now += QUIET_MS; await tick(); assert.deepEqual([tries(), b.size], [1, 1]);
  for (const [i, ms] of [...RETRY_MS, RETRY_MS.at(-1)!].entries()) { b.add(trail('a', 3, i + 2)); now += ms - 1; await tick(); assert.equal(tries(), i + 1); now++; await tick(); assert.equal(tries(), i + 2, `${ms}ms 뒤`); }
  // 적는 동안(답이 늦다) 온 것은 다음 상자에 들어가고, 실패하면 둘이 합쳐진다. 날짜는 처음 것
  let go = () => {}; st.hang = new Promise(ok => { go = ok; }); const f = b.flush(); b.add(trail('a', 4, 0)); b.add(trail('b', 0)); b.open('play'); assert.equal(b.size, 2); now += 24 * 60 * 60_000; go(); await f; assert.equal(b.size, 2);
  st.down = false; st.hang = null; await b.flush(); assert.deepEqual([st.wrote, b.size], [[2], 0]); const s = await st.trails(V, ago(TODAY, -4)); assert.deepEqual([s.since, s.asks[0], s.asks[2], s.opens.play], [TODAY, [2, 0], [1, 0], 2]);
  b.add(trail('c', 0)); now += QUIET_MS; await tick(); assert.deepEqual(st.wrote, [2, 1], '되면 다시 10분을 기다린다');
  for (const c of said.mock.calls) assert.ok(!/0000|0\.9\.0|rooms/.test(c.arguments.join(' ')));
});

test('모으기: 2,000판이 넘으면 새 판은 세지 않지만, 있는 판의 소식은 받는다. DB 가 거절한 값은 로그에 남기지 않는다', async t => {
  const said = quiet(t), st = new Lab(), b = new TrailBox(st); for (let i = 0; i < MAX_BOX + 50; i++) b.add(trail(i, 0)); assert.equal(b.size, MAX_BOX); b.add(trail(7, 9)); b.add(trail(MAX_BOX + 7, 9)); assert.equal(b.size, MAX_BOX);
  // 적는 사이에 가득 찬 새것이 왔어도, 실패하면 한도까지만 든다
  let go = () => {}; const gate = new Promise<void>(ok => { go = ok; }), walk = st.walk.bind(st); st.walk = async () => { await gate; throw Object.assign(new Error('value "비밀" is out of range'), { code: '22003' }); };
  const f = b.flush(); for (let i = 0; i < 100; i++) b.add(trail(`n${i}`, 0)); b.add(trail(8, 9)); assert.equal(b.size, 101); go(); await f; assert.equal(b.size, MAX_BOX); assert.deepEqual(said.mock.calls.map(c => c.arguments), [['[db] 세기를 적지 못했어요', 'SQLSTATE 22003']]);
  st.walk = walk; await b.flush(); assert.deepEqual((await st.trails(V, ago(day(Date.now()), -4))).asks.slice(0, 3), [[MAX_BOX, 0], [MAX_BOX, MAX_BOX - 2], [2, 0]]);
});

test('표는 한 시간에 한 번만 DB 에서 세고, 그사이 여럿이 물어도 하나다. 세지 못하면 있던 것을 주고 잠시 쉰다', async t => {
  quiet(t); let now = T0; const st = new Lab(), b = new TrailBox(st, () => now); await st.walk(Array.from({ length: 12 }, (_, i) => row(i, 3, 4)), []);
  b.add(trail('new', -3)); const all = await Promise.all(Array.from({ length: 20 }, () => b.read(1000))); assert.equal(st.counts, 1); assert.ok(all.every(x => x === all[0])); assert.equal(b.size, 0, '깨운 김에 적는다'); assert.deepEqual([all[0].rows[2].of, all[0].rows[2].n, all[0].start.pressed, all[0].day], [12, 12, 13, TODAY]);
  now += COUNT_MS - 1; await b.read(1000); assert.equal(st.counts, 1); now++; st.down = true; assert.equal(await b.read(1000), all[0]); assert.equal(st.counts, 2); await b.read(1000); now += COOL_MS - 1; await b.read(1000); assert.equal(st.counts, 2); now++; st.down = false; assert.notEqual(await b.read(1000), all[0]); assert.equal(st.counts, 3);
  const c = new TrailBox(Object.assign(new Lab(), { down: true }), () => now); await assert.rejects(c.read(1000)); await assert.rejects(c.read(1000));
});

test('API: 소식을 여러 번 · 뒤바뀌어 보내도 한 판이고 답은 204 다. 열쇠와 판 토큰은 보지 않고, 아무것도 로그에 남기지 않는다', async t => {
  const said = [quiet(t), t.mock.method(console, 'log', () => {}), t.mock.method(console, 'warn', () => {})], st = new MemoryStore(), box = new TrailBox(st), s = await serveApi(st, { trails: box }), say = (body: unknown, o: object = {}) => s.call('POST', '/api/run/trail', { body, ...o });
  try {
    for (const x of [trail('a', 1, 0), trail('a', 4, 3), trail('a', -3), trail('a', 4, 2)]) { const r = await say(x, { key: 'k'.repeat(22), token: 'x.y' }); assert.deepEqual([r.status, r.text], [204, '']); }
    assert.equal(box.size, 1); for (const h of [{ 'Sec-GPC': '1' }, { DNT: '1' }]) assert.deepEqual([(await say(trail('b', 0), { head: h })).status, (await say('{', { head: h })).status], [204, 204]); assert.equal((await say(trail('c', 0), { head: { 'Sec-GPC': '0', DNT: '0' } })).status, 204); assert.equal(box.size, 2, '추적 거부가 붙은 것은 세지 않는다');
    for (const x of ['{', '', 'null', { ...trail('d', 0), at: 1 }, { ...trail('d', 0), id: 'x' }, JSON.stringify(trail('d', 0)) + ' '.repeat(2048)]) assert.equal((await say(x)).status, 400);
    assert.equal((await say(trail('d', 0), { head: { Origin: 'https://evil.example' } })).status, 403); assert.equal((await s.call('GET', '/api/run/trail')).status, 405); assert.equal(box.size, 2);
    const many = await Promise.all(Array.from({ length: 40 }, (_, i) => say(trail(`m${i}`, 0), { ip: '8.8.8.8' }))); assert.deepEqual([many.filter(r => r.status === 204).length, many.filter(r => r.status === 429).length], [30, 10]); assert.equal((await say(trail('e', 0), { ip: '8.8.8.9' })).status, 204);
    await box.flush(); assert.deepEqual((await st.trails(V, ago(day(Date.now()), -4))).asks, [[33, 0], [33, 32], [1, 1], [1, 0], [1, 0], [0, 0]]); assert.ok(said.every(m => m.mock.callCount() === 0));
  } finally { s.close(); }
});

test('API: 표에는 센 것과 까닭만 있고 번호는 없다. DB 가 죽으면 503 이고, 완주 확인과 순위는 세기와 상관없이 된다', async t => {
  quiet(t); const st = new Lab(), s = await serveApi(st), W = win(303);
  try {
    await st.walk(Array.from({ length: 30 }, (_, i) => row(`secret${i}`, i % 15, 4, { day: ago(day(Date.now()), 5) })), []); const r = await s.call('GET', '/api/trails'); assert.equal(r.status, 200); assert.match(r.type!, /json/); assert.ok(!/secret|"id"|"app"/.test(r.text));
    assert.deepEqual(Object.keys(r.body), ['rules', 'day', 'since', 'help', 'rows', 'start', 'wins']); assert.deepEqual(r.body.rows.map((x: any) => x.no), [1, 2, 3, 4, 5, 6]); assert.deepEqual([r.body.rows[2].of, r.body.rows[2].n, r.body.rows[2].over], [26, 6, false]); assert.equal((await s.call('POST', '/api/trails')).status, 405);
    const many = await Promise.all(Array.from({ length: 24 }, () => s.call('GET', '/api/trails', { ip: '5.5.5.5' }))); assert.ok(many.some(r => r.status === 429)); assert.equal(st.counts, 1);
  } finally { s.close(); }
  const sick = Object.assign(new Lab(), { down: true }), u = await serveApi(sick); try { assert.equal((await u.call('POST', '/api/run/trail', { body: trail('a', 3) })).status, 204); const r = await u.call('GET', '/api/trails'); assert.deepEqual([r.status, typeof r.body.error], [503, 'string']); const f = await u.finish(tokenFor(W.seed), W.log); assert.deepEqual([f.status, f.body.saved, f.body.record], [200, true, W.result.record]); } finally { u.close(); }
});

/** 문서에 적은 SQL 을 그대로 꺼낸다 */
const blocks = (file: string) => [...readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]);

test('두 저장소에 같은 소식을 뒤섞어 · 겹쳐 적으면 셈이 같고, README 의 SQL 도 같은 수를 준다 (하루를 빼고 읽어도)', { skip: noDb }, async () => {
  const db = await schema(), mem = new MemoryStore(), less = new MemoryStore(), pg = new PostgresStore(db.url), rnd = mulberry32(11), num = (n: number) => Math.floor(rnd() * n), today = day(Date.now()), bad = ago(today, 6);
  const same = async (what: string) => { for (const d of [today, ago(today, 9), ago(today, -3)]) assert.deepEqual(await pg.trails(V, d), await mem.trails(V, d), `${what} ${d}`); };
  try {
    await same('빈 표'); const news: TrailRow[] = [], final = new Map<string, TrailRow>();
    for (let i = 0; i < 260; i++) { const d = ago(today, num(34)), at = [-3, -2, -1, 0, 1, 2, 3, 4, 4, 4, 4, 7, 10, 12, 14, 15, 15][num(17)]; for (const t of walk(i, rnd, rnd() < 0.8, at, rnd() < 0.8)) news.push({ ...t, day: d }); }
    // 시도 50번에 탄창 16개 · 17개 (문턱의 바로 아래와 바로 위)
    for (const n of [16, 17]) news.push({ ...row(`p${n}`, 4, 45, { rooms: [[9, 0, n], [9, 0, 0], [9, 0, 0], [9, 0, 0], [9, 45, 0]] }), day: ago(today, 8) });
    const mix = [...news, ...news.filter(() => rnd() < 0.5)].map(x => [rnd(), x] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    for (let i = 0; i < mix.length;) { // 상자 하나 = 그사이의 소식을 판마다 합친 것
      const n = 1 + num(200), box = new Map<string, TrailRow>(); for (const r of mix.slice(i, i + n)) { const was = box.get(r.id); box.set(r.id, was ? merged(was, r) : r); } i += n;
      const l = [...box.values()].map(x => [rnd(), x] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]), o: OpenRow[] = (['play', 'small', 'nogl'] as const).filter(() => rnd() < 0.6).map(kind => ({ day: ago(today, num(34)), kind, n: 1 + num(5) }));
      await mem.walk(l, o); await pg.walk(l, o); await less.walk(l.filter(r => r.day !== bad), o.filter(r => r.day !== bad)); if (rnd() < 0.3) await same(`${i}번째 뒤`);
    }
    for (const t of news) final.set(t.id, final.has(t.id) ? merged(final.get(t.id)!, t) : t); // 차례대로 온 것과 끝이 같다
    const rows = (await db.raw.query('SELECT id, day::text, version, at, first, rec, ticks, secs, falls, picks FROM trails ORDER BY id')).rows; assert.deepEqual(rows, [...final.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map(t => ({ id: t.id, day: t.day, version: t.app, at: t.at, first: t.first, rec: t.rec, ticks: t.ticks, secs: t.rooms.map(r => r[0]), falls: t.rooms.map(r => r[1]), picks: t.rooms.map(r => r[2]) })));
    for (let i = 0; i < 40; i++) { const startedAt = Date.now() - (i < 6 ? i * 12 : num(40 * 24)) * 60 * 60_000, start = { rid: `r${i}`, seed: 1, startedAt, version: '0.9.0', replayVersion: rnd() < 0.9 ? V : 2 }, res = result({ won: rnd() < 0.8 }); for (const s of [mem, pg, ...(day(startedAt) === bad ? [] : [less])]) { await s.claim(start); if (i % 7) await s.complete(`r${i}`, res, null, null); } }
    await same('완주까지');

    const block = blocks('README.md').filter(x => x.includes('trails')); assert.equal(block.length, 1);
    for (const [sql, st] of [[block[0], mem], [block[0].replaceAll("DATE '2000-01-01'", `DATE '${bad}'`), less]] as const) {
      const [read, places, days] = (await db.raw.query(sql) as unknown as { rows: Record<string, any>[] }[]).map(r => r.rows), want = await st.trails(V, today), t = table(want, today), cell = (r: Record<string, any>) => [Number(r['그런 판']), r['바탕'] === null ? null : Number(r['바탕'])];
      assert.deepEqual(read.map(cell), [[want.pressed, null], ...want.asks.map(([of, n]) => [n, of]), [want.sent, want.saved]]);
      assert.deepEqual(read.map(r => [r['말할 수 있나'], r['문턱'] === '넘음']), [['예', t.start.over], ...t.rows.map(r => [r.over === null ? '아직' : '예', !!r.over]), ['예', t.wins.lost]]); t.rows.forEach((r, i) => assert.equal(read[i + 1]['물음'], r.what));
      // 자리마다의 합은 표의 바탕과 같다
      const at = (l: string) => places.find(r => r['자리'] === l)!; assert.equal(places.length, 19); assert.equal(Number(at('시작을 누름')['온 판']), want.asks[0][0]); assert.equal(Number(at('1번 방')['온 판']), want.asks[1][0]); assert.equal(Number(at('3번 방')['온 판']), want.asks[2][0]); assert.equal(places.reduce((n, r) => n + Number(r['멈춘 판']), 0), want.asks[0][0]);
      const all = days.reduce((n, r) => n + Number(r['시작']), 0); assert.equal(all, final.size, '날마다의 표는 날을 빼지 않는다'); if (st === mem) assert.equal(days.filter(r => day(Date.parse(r['날']) + 12 * 60 * 60_000) >= ago(today, 27)).reduce((n, r) => n + Number(r['연 횟수']), 0), want.opens.play);
    }
    // 오래된 줄 지우기도 같다
    for (const s of [mem, pg]) await s.sweep(ago(today, 12)); await same('지운 뒤'); assert.equal((await db.raw.query('SELECT count(*)::int AS n FROM trails WHERE day < $1', [ago(today, 12)])).rows[0].n, 0); assert.equal((await db.raw.query('SELECT count(*)::int AS n FROM runs')).rows[0].n, 40, '판 기록은 지우지 않는다');
  } finally { await pg.close(); await db.drop(); }
});

test('0번 줄의 4주는 게임을 처음 연 날부터 센다: 아무도 시작하지 않아도, 첫 자국이 늦어도 말한다. 규칙이 막 바뀌었으면 말하지 않는다', { skip: noDb }, async () => {
  const cases: [string, TrailRow[], OpenRow[], boolean][] = [
    ['열기만 하고 아무도 시작하지 않음', [], [{ day: ago(TODAY, 27), kind: 'play', n: 56 }], true], ['아직 4주가 안 됨', [], [{ day: ago(TODAY, 10), kind: 'play', n: 5 }], false], ['아무것도 없음', [], [], false],
    ['첫 자국이 이틀 늦음', [row(1, 0, 0, { day: ago(TODAY, 25) })], [{ day: ago(TODAY, 27), kind: 'small', n: 1 }], true], ['연 횟수가 없어도 자국으로', [row(1, 0, 0, { day: ago(TODAY, 27) })], [], true],
    // 옛 규칙을 두 달 쓰고 새 규칙이 나간 지 이틀 · 4주 (연 횟수에는 규칙 번호가 없다)
    ['규칙이 바뀐 지 이틀', [row(1, 0, 0, { day: ago(TODAY, 60), v: V - 1 }), row(2, 0, 0, { day: ago(TODAY, 3), v: V - 1 }), row(3, 0, 0, { day: ago(TODAY, 2) })], [{ day: ago(TODAY, 60), kind: 'play', n: 9 }, { day: ago(TODAY, 2), kind: 'play', n: 9 }], false],
    ['규칙이 바뀐 지 4주', [row(1, 0, 0, { day: ago(TODAY, 30), v: V - 1 }), row(3, 0, 0, { day: ago(TODAY, 20) })], [{ day: ago(TODAY, 60), kind: 'play', n: 9 }, { day: ago(TODAY, 28), kind: 'play', n: 9 }], true],
  ];
  for (const [what, rows, opens, want] of cases) {
    const db = await schema(), mem = new MemoryStore(), pg = new PostgresStore(db.url);
    try { for (const st of [mem, pg]) { await st.walk(rows, opens); const x = await st.trails(V, TODAY), t = table(x, TODAY).start; assert.deepEqual([t.weeks4, t.over], [want, want ? true : null], `${what} ${st.kind}`); } assert.deepEqual(await pg.trails(V, TODAY), await mem.trails(V, TODAY), what); } finally { await pg.close(); await db.drop(); }
  }
});

test('7번 줄: 며칠 전에 시작을 눌러 두고 오늘 와서 깬 판은 저장됐으면 사라졌다고 하지 않는다', { skip: noDb }, async () => {
  const db = await schema(), today = day(Date.now()), start = { rid: 'late', seed: 1, startedAt: Date.now(), version: '0.9.0', replayVersion: V };
  try { for (const st of [new MemoryStore(), new PostgresStore(db.url)]) { await st.walk([row('a', AT.won, 0, { day: ago(today, 5) })], []); assert.equal(table(await st.trails(V, today), today).wins.lost, true); await st.claim(start); await st.complete('late', result({ won: true }), null, null); assert.equal(table(await st.trails(V, today), today).wins.lost, false, st.kind); await st.close(); } } finally { await db.drop(); }
});

test('문서에 적은 SQL 은 모두 그대로 돈다', { skip: noDb }, async () => {
  const db = await schema(), st = new PostgresStore(db.url);
  try { await st.claim({ rid: 'a', seed: 1, startedAt: Date.now(), version: '0.9.0', replayVersion: V }); const all = ['README.md', 'docs/design/trail-0.9.md'].flatMap(blocks); assert.ok(all.length >= 2); for (const q of all) await db.raw.query(q); } finally { await st.close(); await db.drop(); }
});

test('PostgreSQL: 배포가 겹쳐 두 서버가 같은 판들을 거꾸로 된 차례로 함께 적어도 멎지 않고, 옛것이 새것을 덮지 않는다', { skip: noDb, timeout: 60_000 }, async () => {
  const db = await schema(), a = new PostgresStore(db.url), b = new PostgresStore(db.url), N = 1500, old = Array.from({ length: N }, (_, i) => row(i, 3, 1, { rec: i % 2 === 0 })), next = old.map((r, i) => row(i, 4, 2, { rec: i % 2 === 1 })).reverse();
  try {
    const opens: OpenRow[] = [{ day: TODAY, kind: 'play', n: 2 }, { day: TODAY, kind: 'small', n: 1 }];
    await b.walk(next.slice(1, 2), []); await a.walk(old.slice(-2, -1), []); // 새 서버가 먼저, 꺼지는 서버가 나중에 (같은 판이다)
    assert.deepEqual((await db.raw.query('SELECT at, falls[5] AS f, rec FROM trails')).rows, [{ at: 4, f: 2, rec: next[1].rec }]);
    for (let k = 0; k < 8; k++) await Promise.all([a.walk(old, opens), b.walk(next, [...opens].reverse()), k % 2 ? a.sweep('2020-01-01') : b.sweep('2020-01-01')]);
    assert.deepEqual((await db.raw.query('SELECT at, falls[5] AS f, rec, count(*)::int AS n FROM trails GROUP BY 1, 2, 3 ORDER BY 3')).rows, [false, true].map(rec => ({ at: 4, f: 2, rec, n: N / 2 }))); assert.deepEqual((await b.trails(V, TODAY)).opens, { play: 32, small: 16, nogl: 0 });
    await Promise.all([a, b].map(s => s.sweep('2026-12-21'))); assert.equal((await db.raw.query('SELECT count(*)::int AS n FROM trails')).rows[0].n, 0); assert.equal((await db.raw.query('SELECT count(*)::int AS n FROM opens')).rows[0].n, 2);
  } finally { await a.close(); await b.close(); await db.drop(); }
});

test('PostgreSQL: 가장 큰 값도 적히고, 끊겼다 이어지면 모아 둔 것이 적힌다', { skip: noDb }, async t => {
  quiet(t); const db = await schema(), w = await wire(db.url), st: RunStore = new PostgresStore(w.url), b = new TrailBox(st), big = readTrail({ ...trail('big', AT.won), ticks: 2 ** 31 - 1, app: '999.999.999', rooms: Array(15).fill([2 ** 31 - 1, 2 ** 31 - 1, 2 ** 31 - 1]) })!;
  try {
    b.add(big); b.open('nogl'); w.cut(); await b.flush(); assert.equal(b.size, 1); w.join(); await b.flush(); assert.equal(b.size, 0); const x = (await db.raw.query('SELECT ticks, secs[15] AS s, falls[1] AS f, picks[15] AS p, day::text, version FROM trails')).rows; assert.deepEqual(x, [{ ticks: 2 ** 31 - 1, s: 7200, f: 999, p: 999, day: day(Date.now()), version: '999.999.999' }]);
    assert.deepEqual((await db.raw.query('SELECT kind, n FROM opens')).rows, [{ kind: 'nogl', n: 1 }]);
  } finally { await st.close(); w.close(); await db.drop(); }
});
