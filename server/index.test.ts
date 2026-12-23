// 진짜 서버를 띄워서 본다: 이상한 요청 하나로 프로세스가 죽지 않는가, 운영 설정에서도 순위가 읽히는가, DB 가 끊겼다 이어져도 완주가 남는가, 꺼질 때 모은 세기를 적는가.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { APP_VERSION } from '../src/shared/releases.ts';
import { playerId } from './board.ts';
import { caller, hold, newKey, noDb, schema, signedToken, spawnServer, win, wire } from './testkit.ts';

/** 주소를 고치지 않고 그대로 보낸다 (fetch 는 '//' · '/%' 를 다듬거나 거절한다) */
const raw = (port: number, line: string, more = '') => new Promise<number>((ok, no) => {
  let t = ''; const c = net.connect(port, '127.0.0.1', () => c.write(`${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n${more}\r\n`));
  c.setTimeout(5000, () => c.destroy(new Error('답이 없다'))); c.on('data', d => { t += d; }); c.on('error', no); c.on('close', () => ok(Number(/^HTTP\/1\.1 (\d+)/.exec(t)?.[1] ?? 0)));
});

test('읽을 수 없는 주소에는 400 을 주고, 서버는 계속 떠 있다', { timeout: 30_000 }, async () => {
  const s = await spawnServer({}), { port } = s;
  try {
    for (const u of ['/%', '//', '/%c0%ae%c0%ae/etc/passwd', '/api/%', '/assets/%E0%A4%A']) assert.equal(await raw(port, `GET ${u}`), 400, u);
    for (const u of ['/%00', '/..%2f..%2fetc%2fpasswd', '/../../etc/passwd', '/nope.js']) assert.equal(await raw(port, `GET ${u}`), 404, u);
    assert.equal(await raw(port, 'OPTIONS *'), 405); assert.equal(await raw(port, 'GET /api/run/start'), 405);
    assert.equal(await raw(port, 'POST /api/run/finish', 'Content-Length: 0\r\n'), 400); // 토큰이 없다
    assert.equal(await raw(port, 'GET /api/board', 'X-Player: \x01\r\n'), 400); assert.equal(await raw(port, 'GET /api/board', 'X-Player: ../../etc\r\n'), 200);
    assert.equal(await raw(port, 'GET /healthz'), 200); assert.ok(s.alive());
  } finally { await s.stop(); }
});

test('운영 설정: 같은 사이트의 GET 에는 Origin 이 없어도 순위가 읽히고, 바꾸는 요청에는 Origin 이 있어야 한다', { timeout: 30_000 }, async () => {
  const s = await spawnServer({ NODE_ENV: 'production', SESSION_SECRET: 'lab' }), site = caller(s.port, `http://127.0.0.1:${s.port}`), bare = caller(s.port), evil = caller(s.port, 'https://evil.example'), w = win(303), key = newKey(), { rid, token } = signedToken('lab', w.seed, '0.6.0');
  try {
    assert.deepEqual((await site.call('GET', '/healthz')).body, { ok: true, version: APP_VERSION, store: 'memory' });
    for (const c of [bare, evil]) { assert.equal((await c.finish(token, w.log, { key })).status, 403); assert.equal((await c.name(key, '푸딩')).status, 403); }
    // 본문을 보내다 끊는 것으로 죽지 않는다
    const h = hold(s.port, token, '7.7.7.7'); await new Promise(r => setTimeout(r, 30)); h.drop();
    const r = await site.finish(token, w.log, { key }); assert.deepEqual([r.status, r.body.saved, r.body.record, r.body.board.me.place], [200, true, w.result.record, 1]);
    const b = await site.board(key), n = await site.name(key, '푸딩'), again = await site.board(); assert.equal(b.status, 200); assert.equal(b.body.me.record, w.result.record); assert.equal(again.body.rows[0].name, '푸딩'); assert.equal(again.body.me, null);
    // 다시 보기도 같은 사이트의 GET 이다. 0.6.0 에 시작한 판이라 임자에게만 준다
    const id = b.body.rows[0].film, f = await site.film(id, { key }), no = await site.film(id); assert.equal(f.status, 200); assert.deepEqual(f.body, { seed: w.seed, record: w.result.record, log: w.log }); assert.equal(no.status, 404); assert.ok(!('film' in again.body.rows[0]));
    for (const x of [r, b, n, again, f, no]) { assert.match(x.type!, /json/); for (const no of [key, playerId(key)!, rid, token]) assert.ok(!x.text.includes(no)); }
    assert.ok(s.alive());
  } finally { await s.stop(); }
});

test('DB 가 끊겼다 이어져도 완주를 잃지 않는다: 저장 실패 → 다시 올리기 → 저장됨 → 서버가 다시 떠도 같은 답', { timeout: 30_000, skip: noDb }, async () => {
  const db = await schema(), w = await wire(db.url), env = { DATABASE_URL: w.url, SESSION_SECRET: 'lab' }, W = win(12), key = newKey(), { rid, token } = signedToken('lab', W.seed, '0.6.0'); let s = await spawnServer(env);
  const row = async () => (await db.raw.query('SELECT version, won, record_ms, player, finished_at IS NOT NULL AS done FROM runs WHERE rid = $1', [rid])).rows[0], want = { ...W.result, ok: true, saved: true, board: { me: { place: 1, record: W.result.record, name: null, hidden: null }, total: 1 } };
  try {
    assert.equal((await caller(s.port).board()).status, 200); w.cut(); // 표를 만든 뒤 끊긴다
    const r = await caller(s.port).finish(token, W.log, { key }); assert.deepEqual([r.status, r.body.saved, r.body.record, r.body.board], [200, false, W.result.record, null]); assert.equal(await row(), undefined);
    // 찜만 하고 서버가 꺼진 것과 같은 행
    await db.raw.query("INSERT INTO runs (rid, seed, version, replay_version, started_at) VALUES ($1, $2, '0.6.0', 3, now())", [rid, W.seed]);
    w.join(); assert.deepEqual((await caller(s.port).finish(token, W.log, { key })).body, want); assert.deepEqual(await row(), { version: '0.6.0', won: true, record_ms: W.result.record, player: playerId(key), done: true });
    await s.stop(); s = await spawnServer(env); const c = caller(s.port); assert.deepEqual((await c.finish(token, 0, { key })).body, want); const b = (await c.board(key)).body; assert.deepEqual(b.me, want.board.me); assert.deepEqual((await c.film(b.rows[0].film, { key })).body, { seed: W.seed, record: W.result.record, log: W.log });
    w.cut(); assert.equal((await c.film(b.rows[0].film, { key })).status, 503); w.join(); assert.equal((await c.film(b.rows[0].film, { key })).status, 200); assert.ok(s.alive());
  } finally { await s.stop(); w.close(); await db.drop(); }
});

/** 본문의 반만 보내고 기다리는 요청. end 를 부르면 마저 보내고 답을 받는다 */
function half(port: number, path: string, body: unknown, head: Record<string, string> = {}) {
  const t = Buffer.from(JSON.stringify(body)), n = t.length >> 1; let q!: http.ClientRequest;
  const r = new Promise<{ status: number; text: string }>((ok, no) => { q = http.request({ port, host: '127.0.0.1', path, method: 'POST', headers: { ...head, 'Content-Length': t.length } }, r => { let x = ''; r.on('data', d => { x += d; }); r.on('end', () => ok({ status: r.statusCode!, text: x })); }); q.on('error', no); });
  q.write(t.subarray(0, n)); return { end: () => { q.end(t.subarray(n)); return r; } };
}
test('이름 없이 세기: 모으는 동안 DB 를 건드리지 않고, 끄는 신호를 받으면 하던 완주 확인을 마치고 그사이에 온 것까지 적고 끝난다', { timeout: 30_000, skip: noDb }, async () => {
  const db = await schema(), s = await spawnServer({ DATABASE_URL: db.url, SESSION_SECRET: 'lab' }), c = caller(s.port), W = win(202), { rid, token } = signedToken('lab', W.seed, '0.9.0'), rows = async (q: string) => (await db.raw.query(q)).rows;
  const trail = (id: string, at: number) => ({ id: id.repeat(16), v: 3, app: '0.9.0', first: true, rec: true, at, ticks: at * 9, rooms: Array(at + 1).fill([5, 1, 2]) });
  try {
    // 답은 언제나 같고, 아는 말만 센다. Render 의 점검(on 없음)과 추적 거부는 세지 않는다
    const plain = (await c.call('GET', '/healthz')).text; for (const q of ['?on=play', '?on=play', '?on=small', '?on=nogl', '?on=', '?on=x', '?on=PLAY', '?off=play', '?on=toString']) { const r = await c.call('GET', `/healthz${q}`); assert.deepEqual([r.status, r.text], [200, plain]); }
    assert.equal((await c.call('GET', '/healthz?on=play', { head: { 'Sec-GPC': '1' } })).text, plain); assert.equal((await c.call('GET', '/healthz?on=play', { head: { DNT: '1' } })).text, plain); assert.equal((await c.call('POST', '/healthz?on=play')).text, plain);
    const flood = await Promise.all(Array.from({ length: 40 }, () => c.call('GET', '/healthz?on=small', { ip: '8.8.8.8' }))); assert.ok(flood.every(r => r.status === 200 && r.text === plain), '넘쳐도 답은 같다');
    assert.equal((await c.call('POST', '/api/run/trail', { body: trail('a', 3) })).status, 204); assert.deepEqual(await rows("SELECT to_regclass('trails') AS t, to_regclass('runs') AS r"), [{ t: null, r: null }], '아직 DB 를 건드리지 않았다');
    const late = half(s.port, '/api/run/trail', trail('b', 1)), fin = half(s.port, '/api/run/finish', { log: W.log }, { 'X-Run-Token': token }); await new Promise(r => setTimeout(r, 50)); await c.call('GET', '/healthz');
    const end = s.term(); await new Promise(r => setTimeout(r, 200)); const [l, f] = await Promise.all([late.end(), fin.end()]); assert.equal(l.status, 204); const b = JSON.parse(f.text); assert.deepEqual([f.status, b.saved, b.record], [200, true, W.result.record], '하던 확인을 끊지 않는다');
    const { code, ms } = await end; assert.equal(code, 0); assert.ok(ms < 10_000, `${ms}ms`);
    assert.deepEqual(await rows('SELECT left(id, 1) AS id, at, first, rec, secs, falls, picks FROM trails ORDER BY id'), [{ id: 'a', at: 3, first: true, rec: true, secs: [5, 5, 5, 5], falls: [1, 1, 1, 1], picks: [2, 2, 2, 2] }, { id: 'b', at: 1, first: true, rec: true, secs: [5, 5], falls: [1, 1], picks: [2, 2] }]);
    assert.deepEqual(await rows('SELECT kind, n FROM opens ORDER BY kind'), [{ kind: 'nogl', n: 1 }, { kind: 'play', n: 2 }, { kind: 'small', n: 31 }]); assert.deepEqual(await rows(`SELECT won FROM runs WHERE rid = '${rid}'`), [{ won: true }]); assert.equal(s.errors(), '');
  } finally { await s.stop(); await db.drop(); }
});
