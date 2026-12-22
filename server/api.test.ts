// API 만 이 프로세스에 띄워서 본다: 완주 확인의 답에 붙는 순위 · 다시 올리기 · 천천히 보내는 요청 · 이름. 고장 난 저장소는 여기서 끼운다.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../src/shared/releases.ts';
import { playerId } from './board.ts';
import { readToken } from './runs.ts';
import { MemoryStore } from './store.ts';
import { hold, newKey, result, serveApi, tokenFor, win } from './testkit.ts';

const W = win(101), Q = win(202), quiet = (t: TestContext) => t.mock.method(console, 'error', () => {});

test('완주를 올리면 순위가 답에 붙고, 순위에 내 줄이 생긴다. 응답에 열쇠 · 해시 · 판 번호가 없다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), a = newKey(), b = newKey(), ta = tokenFor(W.seed), tb = tokenFor(Q.seed), texts: string[] = [];
  try {
    assert.deepEqual((await s.board()).body, { total: 0, rows: [], near: [], me: null, before: null });
    const r1 = await s.finish(ta, W.log, { key: a }), me = { place: 1, record: W.result.record, name: null, hidden: null };
    assert.equal(r1.status, 200); assert.deepEqual(r1.body, { ok: true, saved: true, ...W.result, board: { me, total: 1 } });
    const r2 = await s.finish(tb, Q.log, { key: b, ip: '2.2.2.2' }), [fast, slow] = [W.result, Q.result].sort((x, y) => x.record - y.record); assert.equal(r2.body.board.total, 2); assert.equal(r2.body.board.me.place, Q.result === fast ? 1 : 2);
    const bd = await s.board(a); assert.deepEqual(bd.body.rows.map((r: any) => [r.place, r.name, r.record, r.kills, r.deaths, r.me]), [fast, slow].map((r, i) => [i + 1, null, r.record, r.kills, r.deaths, r === W.result ? true : undefined]));
    assert.deepEqual(bd.body.rows[0].acts, [fast.splits[4], fast.splits[9] - fast.splits[4], fast.splits[14] - fast.splits[9]]); assert.match(bd.body.rows[0].day, /^\d{4}-\d\d-\d\d$/);
    // 열쇠 없이 올리면 저장은 되고 순위에는 없다
    const r3 = await s.finish(tokenFor(W.seed), W.log, { ip: '3.3.3.3' }); assert.deepEqual([r3.body.saved, r3.body.board], [true, null]); assert.equal((await s.board()).body.total, 2);
    texts.push(r1.text, r2.text, r3.text, bd.text, (await s.name(a, '푸딩')).text, (await s.board()).text);
    for (const x of texts) { for (const no of [a, b, playerId(a)!, playerId(b)!, readToken(ta)!.rid, readToken(tb)!.rid, ta]) assert.ok(!x.includes(no)); assert.ok(!/"(seed|rid|player|token|nameAt|at)"/.test(x), x); }
  } finally { s.close(); }
});

test('답을 못 받고 다시 올리면 저장된 결과와 순위를 준다: 본문을 읽지 않고, 비어 있던 임자를 채운다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), key = newKey(), other = newKey(), token = tokenFor(W.seed), rid = readToken(token)!.rid;
  try {
    const first = await s.finish(token, W.log); assert.equal(first.body.board, null); await s.board(); assert.equal(st.get(rid)!.player, null);
    const again = await s.call('POST', '/api/run/finish', { token, key, body: '{ 읽지 않는 본문' }); assert.equal(again.status, 200); assert.deepEqual(again.body, { ...first.body, board: { me: { place: 1, record: W.result.record, name: null, hidden: null }, total: 1 } });
    assert.equal(st.get(rid)!.player, playerId(key)); const steal = await s.finish(token, W.log, { key: other }); assert.deepEqual([steal.status, steal.body.saved, steal.body.board], [200, true, null]); assert.equal(st.get(rid)!.player, playerId(key));
  } finally { s.close(); }
});

test('저장 실패 → 다시 올리기 → 저장됨: 그 사이에 확인된 기록이라고 하지 않는다', async t => {
  quiet(t); let down = true; const no = () => { if (down) throw new Error('down'); };
  class Down extends MemoryStore { override async saved(...a: Parameters<MemoryStore['saved']>) { no(); return super.saved(...a); } override async bests(...a: Parameters<MemoryStore['bests']>) { no(); return super.bests(...a); } override async rename(...a: Parameters<MemoryStore['rename']>) { no(); return super.rename(...a); } }
  const s = await serveApi(new Down()), key = newKey(), token = tokenFor(W.seed);
  try {
    for (let i = 0; i < 2; i++) { const r = await s.finish(token, W.log, { key }); assert.deepEqual([r.status, r.body.ok, r.body.saved, r.body.record, r.body.board], [200, true, false, W.result.record, null]); }
    const b = await s.board(key); assert.equal(b.status, 503); assert.ok(b.body.error); assert.equal((await s.name(key, '푸딩')).status, 503);
    down = false; const r = await s.finish(token, W.log, { key }); assert.deepEqual([r.status, r.body.saved, r.body.board], [200, true, { me: { place: 1, record: W.result.record, name: null, hidden: null }, total: 1 }]);
    down = true; assert.equal((await s.board(key)).body.total, 1, 'DB 가 다시 죽어도 있는 사본을 준다');
  } finally { s.close(); }
});

test('순위를 세지 못해도 저장은 된 것이고, 낡은 순위를 이번 순위라고 하지 않는다', async t => {
  quiet(t); let down = false; class NoBoard extends MemoryStore { override async bests(...a: Parameters<MemoryStore['bests']>) { if (down) throw new Error('down'); return super.bests(...a); } }
  const s = await serveApi(new NoBoard()), key = newKey();
  try { await s.finish(tokenFor(W.seed), W.log, { key }); down = true; const r = await s.finish(tokenFor(Q.seed), Q.log, { key }); assert.deepEqual([r.status, r.body.saved, r.body.board], [200, true, null]); assert.equal((await s.board(key)).body.me.record, W.result.record); } finally { s.close(); }
});

test('본문을 천천히 보내는 요청은 남을 막지 못하고, 제때 다 보내지 못하면 다시 올려 달라고 한다', async () => {
  const s = await serveApi(new MemoryStore(), { bodyMs: 400 }), held = Array.from({ length: 8 }, (_, i) => hold(s.port, tokenFor(W.seed), `9.9.9.${i}`));
  try {
    await new Promise(r => setTimeout(r, 60)); assert.equal((await s.finish(tokenFor(W.seed), W.log, { ip: '2.2.2.2' })).status, 200, '남은 바로 된다');
    const same = await s.finish(tokenFor(W.seed), W.log, { ip: '9.9.9.0' }); assert.deepEqual([same.status, same.body.ok], [429, false], '한 주소는 하나씩');
    held[1].drop(); await new Promise(r => setTimeout(r, 30)); assert.equal((await s.finish(tokenFor(W.seed), W.log, { ip: '9.9.9.1' })).status, 200, '끊으면 바로 풀린다');
    await new Promise(r => setTimeout(r, 450)); for (const h of [held[0], ...held.slice(2)]) assert.match(h.text(), /^HTTP\/1\.1 503 [\s\S]*"ok":false/); assert.equal((await s.finish(tokenFor(W.seed), W.log, { ip: '9.9.9.0' })).status, 200);
  } finally { for (const h of held) h.drop(); s.close(); }
});

test('거절과 요청 제한', async () => {
  const s = await serveApi(new MemoryStore()), post = (o: Parameters<typeof s.call>[2]) => s.call('POST', '/api/run/finish', o), said = (r: { status: number; body: any }) => { assert.equal(r.body.ok, false); assert.ok(typeof r.body.error === 'string'); return r.status; };
  try {
    assert.equal(said(await post({})), 400); assert.equal(said(await post({ token: tokenFor(1), body: '{', ip: '4.1.1.1' })), 400); assert.equal(said(await post({ token: tokenFor(1), body: `"${'x'.repeat(1024 * 1024)}"`, ip: '4.1.1.2' })), 400); assert.equal(said(await post({ token: tokenFor(1), body: 'null', ip: '4.1.1.3' })), 400);
    assert.equal((await s.call('POST', '/api/board')).status, 405); assert.equal((await s.call('GET', '/api/board/name')).status, 405); assert.equal((await s.call('POST', '/api/nope')).status, 404);
    const many = await Promise.all(Array.from({ length: 24 }, () => s.call('GET', '/api/board', { ip: '5.5.5.5' }))); assert.deepEqual([many.filter(r => r.status === 200).length >= 20, many.some(r => r.status === 429)], [true, true]);
    const start = await s.call('POST', '/api/run/start'); assert.deepEqual([start.status, start.body.version, Object.keys(start.body)], [200, APP_VERSION, ['token', 'seed', 'version']]);
  } finally { s.close(); }
});

test('이름: 완주한 사람만 적고, 까닭을 알려 주고, 모양이 틀린 것은 횟수에 세지 않는다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), key = newKey(), id = playerId(key)!, why = async (n: unknown, k = key) => { const r = await s.name(k, n); return [r.status, r.body.why]; };
  try {
    assert.deepEqual(await why('푸딩'), [409, 'none']); assert.deepEqual((await s.name(key, null)).body, { me: null }); assert.deepEqual(await why('푸딩', 'short'), [409, 'none']); // 열쇠가 없으면 완주도 없다
    await st.claim({ rid: 'r', seed: 1, startedAt: 0, version: '0.7.0', replayVersion: 3 }); await st.complete('r', result({}), null, id);
    const s2 = await serveApi(st); // 횟수를 새로 센다
    try {
      const say = async (n: unknown) => s2.name(key, n), w = async (n: unknown) => { const r = await say(n); return [r.status, r.body.why]; };
      for (let i = 0; i < 3; i++) { assert.deepEqual(await w(''), [400, 'empty']); assert.deepEqual(await w('열글자가넘는긴이름이요'), [400, 'long']); assert.deepEqual(await w('<b>'), [400, 'chars']); assert.deepEqual(await w(undefined), [400, 'chars']); }
      assert.deepEqual((await say('  푸딩 ')).body, { me: { place: 1, record: 200_000, name: '푸딩', hidden: null } }); assert.equal((await s2.board(key)).body.rows[0].name, '푸딩'); assert.deepEqual(await w('나'), [400, 'bad']);
      st.hide(id, 'name'); assert.deepEqual((await say('푸 딩')).body.me, { place: 1, record: 200_000, name: null, hidden: 'name' }); assert.deepEqual((await say(null)).body.me, { place: 1, record: 200_000, name: null, hidden: 'name' });
      assert.deepEqual((await say('젤리')).body.me, { place: 1, record: 200_000, name: '젤리', hidden: null }); assert.equal((await say('사탕')).status, 429);
      const big = await s2.call('POST', '/api/board/name', { key, body: { name: '가', x: 'x'.repeat(2000) } }); assert.equal(big.status, 400);
    } finally { s2.close(); }
  } finally { s.close(); }
});
