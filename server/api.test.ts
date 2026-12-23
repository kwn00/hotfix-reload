// API 만 이 프로세스에 띄워서 본다: 완주 확인의 답에 붙는 순위 · 다시 올리기 · 천천히 보내는 요청 · 이름 · 다시 보기. 고장 난 저장소는 여기서 끼운다.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { APP_VERSION } from '../src/shared/releases.ts';
import { filmId, playerId } from './board.ts';
import { replay } from '../src/shared/replay.ts';
import { readToken } from './runs.ts';
import { MemoryStore } from './store.ts';
import { hold, newKey, result, serveApi, tokenFor, win } from './testkit.ts';

const W = win(101), Q = win(202), quiet = (t: TestContext) => t.mock.method(console, 'error', () => {});

test('완주를 올리면 순위가 답에 붙고, 순위에 내 줄이 생긴다. 응답에 열쇠 · 해시 · 판 번호가 없다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), a = newKey(), b = newKey(), ta = tokenFor(W.seed, '0.8.0'), tb = tokenFor(Q.seed), texts: string[] = [];
  try {
    assert.deepEqual((await s.board()).body, { total: 0, rows: [], near: [], me: null, before: null });
    const r1 = await s.finish(ta, W.log, { key: a }), me = { place: 1, record: W.result.record, name: null, hidden: null };
    assert.equal(r1.status, 200); assert.deepEqual(r1.body, { ok: true, saved: true, ...W.result, board: { me, total: 1 } });
    const r2 = await s.finish(tb, Q.log, { key: b, ip: '2.2.2.2' }), [fast, slow] = [W.result, Q.result].sort((x, y) => x.record - y.record); assert.equal(r2.body.board.total, 2); assert.equal(r2.body.board.me.place, Q.result === fast ? 1 : 2);
    const bd = await s.board(a); assert.deepEqual(bd.body.rows.map((r: any) => [r.place, r.name, r.record, r.kills, r.deaths, r.me]), [fast, slow].map((r, i) => [i + 1, null, r.record, r.kills, r.deaths, r === W.result ? true : undefined]));
    assert.deepEqual(bd.body.rows[0].acts, [fast.splits[4], fast.splits[9] - fast.splits[4], fast.splits[14] - fast.splits[9]]); assert.match(bd.body.rows[0].day, /^\d{4}-\d\d-\d\d$/);
    // 열쇠 없이 올리면 저장은 되고 순위에는 없다
    const r3 = await s.finish(tokenFor(W.seed), W.log, { ip: '3.3.3.3' }); assert.deepEqual([r3.body.saved, r3.body.board], [true, null]); assert.equal((await s.board()).body.total, 2);
    texts.push(r1.text, r2.text, r3.text, bd.text, (await s.name(a, '푸딩')).text, (await s.board()).text); assert.ok(bd.body.rows.some((x: any) => x.film === filmId(readToken(ta)!.rid)));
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

test('저장은 됐는데 답만 끊겼거나 다른 서버가 저장한 판을 다시 올리면, 그 판이 든 순위를 준다', async t => {
  quiet(t); let cut = false; class Lost extends MemoryStore { override async complete(...a: Parameters<MemoryStore['complete']>) { const ok = await super.complete(...a); if (cut) throw new Error('COMMIT 의 답이 끊김'); return ok; } }
  const st = new Lost(), s = await serveApi(st), key = newKey(), token = tokenFor(Q.seed);
  try {
    await s.finish(tokenFor(W.seed), W.log, { key, ip: '2.2.2.2' }); assert.equal((await s.board(key)).body.me.record, W.result.record); cut = true;
    const lost = await s.finish(token, Q.log, { key }); assert.deepEqual([lost.body.saved, lost.body.board], [false, null]);
    const r = await s.finish(token, Q.log, { key }), best = Math.min(W.result.record, Q.result.record); assert.deepEqual([r.body.saved, r.body.board.me.place, r.body.board.me.record], [true, 1, best]); assert.ok(Q.result.record === best, '새 판이 더 빠르다'); assert.equal((await s.board(key)).body.me.record, best);
  } finally { s.close(); }
});

test('검증은 차례로 하고 끝난 자리는 비운다: 넷까지 기다리고, 넘치면 다시 올려 달라고 하고, 그 뒤로도 계속 받는다', async () => {
  const s = await serveApi(new MemoryStore());
  try {
    const all = await Promise.all(Array.from({ length: 9 }, (_, i) => s.finish(tokenFor(W.seed), W.log, { ip: `7.7.7.${i}` }))); assert.deepEqual([...new Set(all.map(r => r.status))].sort(), [200, 503]); assert.ok(all.filter(r => r.status === 200).length >= 4);
    for (let i = 0; i < 6; i++) assert.equal((await s.finish(tokenFor(W.seed), W.log, { ip: `7.7.8.${i}` })).status, 200);
  } finally { s.close(); }
});

test('큰 본문을 여럿이 붙들고 있어도 받아 두는 합에는 한도가 있고, 놓으면 풀린다', async () => {
  const s = await serveApi(new MemoryStore(), { maxHeld: 300_000 }), held = Array.from({ length: 4 }, (_, i) => hold(s.port, tokenFor(W.seed), `9.9.8.${i}`, 90_000));
  try {
    await new Promise(r => setTimeout(r, 150)); assert.equal(held.filter(h => /^HTTP\/1\.1 503 /.test(h.text())).length, 1, '넘친 하나만'); for (const h of held) h.drop(); await new Promise(r => setTimeout(r, 50));
    const again = Array.from({ length: 3 }, (_, i) => hold(s.port, tokenFor(W.seed), `9.9.7.${i}`, 90_000)); await new Promise(r => setTimeout(r, 150)); assert.ok(again.every(h => h.text() === ''), '모두 놓으면 다시 셋을 받는다'); for (const h of again) h.drop();
  } finally { for (const h of held) h.drop(); s.close(); }
});

test('잘게 나뉘어 온 본문도 그대로 읽는다', async () => {
  const s = await serveApi(new MemoryStore()), text = Buffer.from(JSON.stringify({ note: '한글 · 조각', log: W.log }));
  const send = (sizes: (i: number) => number) => new Promise<{ status: number; body: any }>((ok, no) => {
    const q = http.request({ port: s.port, host: '127.0.0.1', path: '/api/run/finish', method: 'POST', headers: { 'X-Run-Token': tokenFor(W.seed), 'Transfer-Encoding': 'chunked' } }, r => { let t = ''; r.on('data', d => { t += d; }); r.on('end', () => ok({ status: r.statusCode!, body: JSON.parse(t) })); }); q.on('error', no);
    for (let at = 0, i = 0; at < text.length; i++) { const n = sizes(i); q.write(text.subarray(at, at + n)); at += n; } q.end();
  });
  try { for (const f of [() => 1, (i: number) => 1 + (i * 7919) % 5000, () => 1 << 20]) { const r = await send(f); assert.deepEqual([r.status, r.body.record], [200, W.result.record]); } } finally { s.close(); }
});

test('이름은 보낸 차례대로 적는다: 늦게 적히던 앞의 이름이 새 이름을 덮지 않고, 앞의 것이 실패해도 다음 것은 된다', async t => {
  quiet(t); const go: ((e?: Error) => void)[] = []; class Slow extends MemoryStore { override async rename(...a: Parameters<MemoryStore['rename']>) { if (a[1] === '오타' || a[1] === '고장') await new Promise<void>((ok, no) => go.push(e => (e ? no(e) : ok()))); return super.rename(...a); } }
  const st = new Slow(), s = await serveApi(st), key = newKey(), other = newKey(), wait = () => new Promise(r => setTimeout(r, 40));
  try {
    await s.finish(tokenFor(W.seed), W.log, { key }); await s.finish(tokenFor(Q.seed), Q.log, { key: other });
    const a = s.name(key, '오타'); await wait(); const b = s.name(key, '푸딩'); await wait(); assert.equal((await s.name(other, '젤리')).body.me.name, '젤리', '남은 기다리지 않는다'); go[0](); assert.equal((await a).status, 200); assert.equal((await b).body.me.name, '푸딩'); assert.equal((await s.board(key)).body.me.name, '푸딩');
    const c = s.name(key, '고장'); await wait(); const d = s.name(key, null); await wait(); go[1](new Error('down')); assert.equal((await c).status, 503); assert.equal((await d).body.me.name, null);
  } finally { s.close(); }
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
    assert.equal((await s.call('POST', '/api/board')).status, 405); assert.equal((await s.call('GET', '/api/board/name')).status, 405); assert.equal((await s.call('POST', '/api/board/film')).status, 405); assert.equal((await s.call('POST', '/api/nope')).status, 404);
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

test('다시 보기: 순위의 줄에서 받은 값으로 그 판의 시드와 기록을 받고, 되살리면 같은 기록이다. 다른 것은 새지 않는다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), a = newKey(), b = newKey(), t = tokenFor(W.seed, '0.8.0'), rid = readToken(t)!.rid;
  try {
    await s.finish(t, W.log, { key: a }); const id = (await s.board()).body.rows[0].film; assert.match(id, /^[A-Za-z0-9_-]{16}$/);
    for (const key of [undefined, a, b]) { const f = await s.film(id, { key }); assert.equal(f.status, 200); assert.deepEqual(f.body, { seed: W.seed, record: W.result.record, log: W.log }); assert.deepEqual(replay(f.body.seed, f.body.log), W.result); for (const no of [a, b, playerId(a)!, rid, t, '"player"', '"rid"', '"token"', '"version"']) assert.ok(!f.text.includes(no)); }
    // 받는 쪽이 풀 수 있을 때만 압축해서 보낸다
    const get = (h: Record<string, string>) => new Promise<{ size: number; zip?: string; cache?: string }>((ok, no) => { http.get({ port: s.port, host: '127.0.0.1', path: `/api/board/film?id=${id}`, headers: h }, q => { let size = 0; q.on('data', d => { size += d.length; }); q.on('end', () => ok({ size, zip: q.headers['content-encoding'], cache: q.headers['cache-control'] })); }).on('error', no); });
    const zip = await get({ 'Accept-Encoding': 'gzip, deflate, br' }), plain = await get({}); assert.deepEqual([zip.zip, zip.cache, plain.zip], ['gzip', 'no-store', undefined]); assert.ok(zip.size < 6000 && plain.size > zip.size * 3, `${zip.size} · ${plain.size}`);
  } finally { s.close(); }
});

test('다시 보기: 알리기 전(0.7.0 까지)의 판은 임자에게만 준다. 값을 알아도 남에게는 모르는 판과 같은 답이다', async () => {
  const s = await serveApi(new MemoryStore()), key = newKey(), other = newKey(), t = tokenFor(W.seed, '0.7.0'), id = filmId(readToken(t)!.rid);
  try {
    await s.finish(t, W.log, { key }); const mine = (await s.board(key)).body.rows[0]; assert.equal(mine.film, id); for (const k of [undefined, other]) assert.ok(!('film' in (await s.board(k)).body.rows[0]));
    assert.equal((await s.film(id, { key })).body.seed, W.seed); const nope = await s.film('A'.repeat(16)); for (const k of [undefined, other]) { const r = await s.film(id, { key: k }); assert.deepEqual([r.status, r.text], [404, nope.text]); }
  } finally { s.close(); }
});

test('다시 보기: 더 빠른 판으로 바뀐 옛 판 · 순위에서 뺀 사람의 판 · 모르는 값은 404 이고, 뺀 것은 사본이 낡았어도 바로 듣는다', async () => {
  const st = new MemoryStore(), s = await serveApi(st), key = newKey(), [fast, slow] = [W, Q].sort((x, y) => x.result.record - y.result.record), ts = tokenFor(slow.seed, '0.8.0'), tf = tokenFor(fast.seed, '0.8.0'), old = filmId(readToken(ts)!.rid), now = filmId(readToken(tf)!.rid);
  try {
    for (const q of ['', '?id=', '?id=..%2f..%2fetc', '?id=1', `?id=${old}&id=${now}`, `?film=${old}`]) assert.equal((await s.call('GET', `/api/board/film${q}`)).status, 404, q);
    await s.finish(ts, slow.log, { key }); assert.equal((await s.film(old, { ip: '2.2.2.2' })).body.record, slow.result.record);
    await s.finish(tf, fast.log, { key }); assert.equal((await s.film(old, { ip: '2.2.2.2', key })).status, 404); assert.equal((await s.film(now, { ip: '2.2.2.2' })).body.record, fast.result.record);
    st.hide(playerId(key)!, 'all'); assert.equal((await s.board()).body.rows.length, 1, '순위의 사본은 아직 모른다'); for (const k of [undefined, key]) assert.equal((await s.film(now, { ip: '2.2.2.2', key: k })).status, 404);
    assert.equal((await s.board()).body.rows.length, 0, '낡은 것을 알았으니 순위도 다시 읽는다');
  } finally { s.close(); }
});

test('다시 보기: DB 가 죽거나 대답하지 않으면 503 이고, 낡은 순위에 없는 판을 없는 판이라고 하지 않는다', async t => {
  quiet(t); let mode: 'ok' | 'down' | 'hang' = 'ok'; const gate = async () => { if (mode === 'down') throw new Error('down'); if (mode === 'hang') await new Promise(() => { /* 답이 없다 */ }); };
  class Sick extends MemoryStore { override async film(...a: Parameters<MemoryStore['film']>) { await gate(); return super.film(...a); } override async bests(...a: Parameters<MemoryStore['bests']>) { await gate(); return super.bests(...a); } }
  const s = await serveApi(new Sick(), { filmMs: 400 }), key = newKey(), tok = tokenFor(W.seed, '0.8.0'), id = filmId(readToken(tok)!.rid);
  try {
    mode = 'hang'; const from = Date.now(); assert.equal((await s.film(id)).status, 503); assert.ok(Date.now() - from < 2000);
    mode = 'ok'; const u = await serveApi(new Sick(), { filmMs: 400 });
    try {
      await u.finish(tok, W.log, { key }); assert.equal((await u.film(id)).status, 200); for (const m of ['down', 'hang'] as const) { mode = m; const r = await u.film(id); assert.deepEqual([r.status, typeof r.body.error], [503, 'string'], m); }
      mode = 'down'; const t2 = tokenFor(Q.seed, '0.8.0'); await u.finish(t2, Q.log, { key: newKey(), ip: '3.3.3.3' }); assert.equal((await u.board()).body.total, 1, '낡은 순위'); assert.equal((await u.film(filmId(readToken(t2)!.rid))).status, 503); mode = 'ok';
    } finally { u.close(); }
  } finally { s.close(); }
});

test('다시 보기: 주소마다 한 번에 열 번까지, 다른 요청의 횟수는 쓰지 않는다', async () => {
  const s = await serveApi(new MemoryStore());
  try { const many = await Promise.all(Array.from({ length: 12 }, () => s.film('A'.repeat(16), { ip: '6.6.6.6' }))); assert.deepEqual([many.filter(r => r.status === 404).length, many.filter(r => r.status === 429).length], [10, 2]); assert.equal((await s.call('GET', '/api/board', { ip: '6.6.6.6' })).status, 200); assert.equal((await s.film('A'.repeat(16), { ip: '6.6.6.7' })).status, 404); } finally { s.close(); }
});

test('이름이 없는 사람이 빼기를 되풀이해도 순위를 다시 읽지 않는다. 적혔는데 답만 끊긴 뒤에 다시 보내면 다시 읽는다', async t => {
  quiet(t); let reads = 0, cut = false;
  class Count extends MemoryStore { override async bests(...a: Parameters<MemoryStore['bests']>) { reads++; return super.bests(...a); } override async rename(...a: Parameters<MemoryStore['rename']>) { const r = await super.rename(...a); if (cut) throw new Error('COMMIT 의 답이 끊김'); return r; } }
  const s = await serveApi(new Count()), key = newKey();
  try {
    await s.finish(tokenFor(W.seed), W.log, { key }); await s.board(); const was = reads;
    assert.deepEqual((await s.name(key, null)).body.me, { place: 1, record: W.result.record, name: null, hidden: null }); assert.deepEqual((await s.name(newKey(), null)).body, { me: null }); await s.board(); assert.equal(reads, was);
    assert.equal((await s.name(key, '푸딩')).body.me.name, '푸딩'); assert.equal(reads, was + 1); cut = true; assert.equal((await s.name(key, null)).status, 503); cut = false;
    assert.equal((await s.name(key, null)).body.me.name, null); assert.equal((await s.board()).body.rows[0].name, null);
  } finally { s.close(); }
});
