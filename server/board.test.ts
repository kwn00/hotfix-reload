import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoardCache, COOL_MS, FRESH_MS, playerId, Ranking } from './board.ts';
import type { Best, Bests } from './store.ts';

const AT = Date.UTC(2026, 11, 22, 3);
const one = (player: string, record: number, o: Partial<Best> = {}): Best => ({ player, record, deaths: 0, kills: 70, splits: null, at: AT, name: null, nameAt: null, hidden: null, ...o });
const rank = (list: Best[], before: Bests['before'] = null) => new Ranking({ list, before });

test('순위: 같은 기록은 같은 순위(1, 1, 3), 이름이 없어도 세고, 뺀 사람은 세지 않는다', () => {
  const v = rank([one('a', 100, { name: '푸딩', nameAt: 1 }), one('b', 100), one('x', 150, { hidden: 'all', name: '봇', nameAt: 2 }), one('c', 200, { name: '나쁜말', nameAt: 3, hidden: 'name' })], { count: 2, best: 90 }).view('c');
  assert.deepEqual(v.rows.map(r => [r.place, r.name, r.record, r.me]), [[1, '푸딩', 100, undefined], [1, null, 100, undefined], [3, null, 200, true]]);
  assert.equal(v.total, 3); assert.deepEqual(v.near, []); assert.deepEqual(v.before, { count: 2, best: 90 }); assert.deepEqual(v.me, { place: 3, record: 200, name: null, hidden: 'name' });
});
test('뺀 사람에게는 순위 없이 뺐다고 알리고, 완주가 없는 사람은 null 이다', () => {
  const r = rank([one('a', 100), one('x', 150, { hidden: 'all', name: '봇', nameAt: 2 })]);
  assert.deepEqual(r.view('x').me, { place: null, record: 150, name: '봇', hidden: 'all' }); assert.ok(!r.view('x').rows.some(q => q.me)); assert.deepEqual(r.brief('x'), { me: r.me('x'), total: 1 });
  assert.equal(r.view('z').me, null); assert.equal(r.view(null).me, null); assert.equal(r.brief('z'), null);
});
test('같은 이름은 적은 차례대로 2, 3 이 붙는다. 대소문자 · 빈칸만 다르면 같은 이름이고, 가려진 사람은 세지 않는다', () => {
  const v = rank([one('a', 1, { name: 'Pudding', nameAt: 30 }), one('b', 2, { name: 'pud ding', nameAt: 10 }), one('c', 3, { name: 'pudding', nameAt: 5, hidden: 'name' }), one('d', 4, { name: 'PUDDING', nameAt: 20 }), one('e', 5, { name: 'pudding', nameAt: 1, hidden: 'all' }), one('f', 6, { name: '젤리', nameAt: 40 })]).view('a');
  assert.deepEqual(v.rows.map(r => r.dup), [3, undefined, undefined, 2, undefined]); assert.equal(v.me!.dup, 3); assert.ok(!('dup' in v.rows[1]));
});
test('100줄까지 보이고, 그 밖이면 내 둘레가 따로 온다', () => {
  const r = rank(Array.from({ length: 130 }, (_, i) => one(`p${i}`, 1000 + i)));
  const near = (p: string) => r.view(p).near.map(x => x.place + (x.me ? '*' : ''));
  assert.equal(r.view(null).rows.length, 100); assert.deepEqual(near('p99'), []); assert.equal(r.view('p99').rows[99].me, true);
  assert.deepEqual(near('p100'), ['101*', '102', '103']); assert.deepEqual(near('p115'), ['114', '115', '116*', '117', '118']); assert.deepEqual(near('p129'), ['128', '129', '130*']);
});
test('막마다의 시간과 한국 날짜', () => {
  const splits = Array.from({ length: 15 }, (_, i) => (i + 1) * 1000), v = rank([one('a', 15_000, { splits, at: Date.UTC(2026, 11, 22, 14, 59) }), one('b', 16_000, { at: Date.UTC(2026, 11, 22, 15) })]).view(null);
  assert.deepEqual(v.rows.map(r => [r.acts, r.day]), [[[5000, 5000, 5000], '2026-12-22'], [null, '2026-12-23']]);
});
test('열쇠는 해시로만 남고, 모양이 틀리면 없는 것으로 친다', () => {
  const k = 'A'.repeat(22), id = playerId(k)!; assert.match(id, /^[A-Za-z0-9_-]{22}$/); assert.notEqual(id, k); assert.equal(playerId(k), id); assert.notEqual(playerId('B'.repeat(22)), id);
  for (const x of [undefined, '', 'a'.repeat(21), 'a'.repeat(65), `${'a'.repeat(22)} `, '가'.repeat(22), ['a'.repeat(22)]]) assert.equal(playerId(x), null);
});

/** 답을 손으로 보내는 DB */
function lab() {
  let now = 1_000_000, reads = 0; const wait: { ok: (b: Bests) => void; no: (e: Error) => void }[] = [];
  const c = new BoardCache({ bests: () => { reads++; return new Promise((ok, no) => { wait.push({ ok, no }); }); } }, () => now), tick = () => new Promise<void>(r => setImmediate(r));
  return { c, tick, reads: () => reads, pass: (ms: number) => { now += ms; }, ok: async (...p: string[]) => { wait.shift()!.ok({ list: p.map(x => one(x, 100)), before: null }); await tick(); }, fail: async () => { wait.shift()!.no(new Error('down')); await tick(); } };
}
const total = async (p: Promise<{ r: Ranking; fresh: boolean }>) => { const { r, fresh } = await p; return [r.view(null).total, fresh]; };

test('사본: 여럿이 와도 한 번만 읽고, 쓰기 뒤에는 다시 읽고, 읽는 중에 쓰기가 있었으면 한 번 더 읽는다', async () => {
  const q = lab(), many = [q.c.read(1000), q.c.read(1000), q.c.read(1000)]; await q.ok('a'); assert.deepEqual(await Promise.all(many.map(total)), [[1, true], [1, true], [1, true]]);
  assert.deepEqual(await total(q.c.read(1000)), [1, true]); assert.equal(q.reads(), 1);
  q.c.touch(); const a = q.c.read(1000); q.c.touch(); const b = q.c.read(1000); await q.ok('a'); await q.ok('a', 'b'); assert.deepEqual([await total(a), await total(b)], [[2, true], [2, true]]); assert.equal(q.reads(), 3);
});
test('사본: 5분이 지나면 있는 것을 주고 뒤에서 다시 읽는다', async () => {
  const q = lab(), a = q.c.read(1000); await q.ok('a'); await a;
  q.pass(FRESH_MS + 1); assert.deepEqual(await total(q.c.read(1000)), [1, true]); assert.equal(q.reads(), 2); await q.ok('a', 'b'); assert.deepEqual(await total(q.c.read(1000)), [2, true]); assert.equal(q.reads(), 2);
});
test('사본: DB 가 죽으면 낡은 것, 그것도 없으면 거절하고, 실패한 뒤 5초는 다시 두드리지 않는다', async t => {
  t.mock.method(console, 'error', () => {});
  const q = lab(), a = q.c.read(1000); a.catch(() => {}); await q.fail(); await assert.rejects(a);
  await assert.rejects(q.c.read(1000)); assert.equal(q.reads(), 1); q.pass(COOL_MS + 1); const b = q.c.read(1000); assert.equal(q.reads(), 2); await q.ok('a'); await b;
  q.c.touch(); const c = q.c.read(1000); await q.fail(); assert.deepEqual(await total(c), [1, false]); assert.deepEqual(await total(q.c.read(1000)), [1, false]); assert.equal(q.reads(), 3);
  q.c.touch(); const d = q.c.read(1000); assert.equal(q.reads(), 4, '방금 쓰기가 됐으면 바로 다시 읽는다'); await q.ok('a', 'b'); assert.deepEqual(await total(d), [2, true]);
  q.c.touch(); assert.deepEqual(await total(q.c.read(5)), [2, false], '제때 못 읽으면 낡은 것'); await q.ok('a'); assert.deepEqual(await total(q.c.read(5)), [1, true], '늦게라도 읽은 것은 쓴다');
});
