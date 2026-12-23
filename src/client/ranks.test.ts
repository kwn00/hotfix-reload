// 화면의 데이터: 기록 올리기 · 올리지 못한 기록 · 열쇠 · 이름 · 순위. 브라우저의 저장소와 서버를 흉내 내어 모든 갈래를 본다.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { Board, BoardMe, Film } from '../shared/board.ts';
import { inputsOf, replay } from '../shared/replay.ts';
import { NO_INPUT } from '../shared/runner.ts';
import { playerId } from '../../server/board.ts';
import { MemoryStore } from '../../server/store.ts';
import { serveApi, tokenFor, win } from '../../server/testkit.ts';
import { Session } from './session.ts';
import { ClockMarks } from './story/index.ts';
import { dozing, startRun, wake } from './ui/net.ts';
import { fetchBoard, fetchFilm, myName, putName, sendName, serverUp, type MyName } from './ui/ranks.ts';
import { best, bestBefore, claimRun, get, hasFiled, K, keep, keepPending, ownsRun, pendings, player, saveBest, set, setFiled, type Pending } from './ui/store.ts';
import { lastReport, lateText, sending, sendLeft, Verdict } from './ui/verdict.ts';

type Answer = readonly [status: number, body: unknown] | 'down' | 'hang';
interface Call { url: string; at: number; head: Record<string, string>; body: string }
const T0 = 1_700_000_000_000, FIN = '/api/run/finish', NAME = '/api/board/name', BOARD = '/api/board';
/** answers = 주소마다 차례로 줄 답 (마지막 것을 되풀이). room = 저장소에 들어가는 글자 수 (0 이면 저장이 막힌 것). go = 시간을 흘린다(초) */
function browser(t: TestContext, answers: Record<string, Answer[]> = {}, room = Infinity) {
  const m = new Map<string, string>(), calls: Call[] = [], live = { now: 0, most: 0 }, size = { room };
  const g = globalThis as { localStorage?: unknown; fetch: unknown }, was = [g.localStorage, g.fetch], put = (value: unknown) => Object.defineProperty(g, 'localStorage', { configurable: true, value });
  put({
    getItem: (k: string) => { if (!size.room) throw new Error('막힘'); return m.get(k) ?? null; }, removeItem: (k: string) => { m.delete(k); },
    setItem: (k: string, v: string) => { let n = v.length; for (const [a, b] of m) if (a !== k) n += b.length; if (n > size.room) throw new Error('꽉 참'); m.set(k, v); },
  });
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 });
  t.mock.method(AbortSignal, 'timeout', (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; });
  g.fetch = async (url: string, o: { headers?: Record<string, string>; body?: string; signal?: AbortSignal } = {}) => {
    calls.push({ url, at: (Date.now() - T0) / 1000, head: o.headers ?? {}, body: o.body ?? '' }); const l = answers[url] ?? ['down'], a = l.length > 1 ? l.shift()! : l[0];
    live.most = Math.max(live.most, ++live.now); await new Promise(f => setImmediate(f)); live.now--;
    if (a === 'down') throw new TypeError('fetch failed');
    if (a === 'hang') { live.now++; await new Promise((_, no) => o.signal!.addEventListener('abort', () => { live.now--; no(new Error('timeout')); })); }
    const [status, body] = a as [number, unknown];
    return { status, ok: status === 200, headers: { get: () => (typeof body === 'string' ? 'text/html' : 'application/json') }, json: async () => { if (typeof body === 'string') throw new SyntaxError('글이 아님'); return body; } };
  };
  // 이 탭에만 남은 것이 다음 시험으로 넘어가지 않게
  t.after(() => { size.room = Infinity; for (const k of [K.player, K.name, K.filed]) keep(k, ''); put(was[0]); g.fetch = was[1]; });
  const go = async (sec = 0) => { for (let i = 0; i <= sec * 2; i++) { for (let k = 0; k < 12; k++) await new Promise(f => setImmediate(f)); if (i < sec * 2) t.mock.timers.tick(500); } };
  return { calls, answers, live, size, go, to: (u: string) => calls.filter(c => c.url === u) };
}
/** n 틱을 한 판 (틱이 곧 기록 시간이다) */
function played(token: string | null, n: number) { const s = new Session(4, token, Date.now()); for (let i = 0; i < n; i++) s.tick(NO_INPUT); return s; }
const ms = (n: number) => played(null, n).snap.record;
const me = (record: number, o: Partial<BoardMe> = {}): BoardMe => ({ place: 2, record, name: null, hidden: null, ...o });
const good = (n: number, o: object = {}) => [200, { ok: true, saved: true, won: true, record: ms(n), kills: 1, deaths: 0, time: 1, score: 1, board: null, ...o }] as const;
const board = (o: Partial<Board> = {}) => [200, { total: 7, rows: [], near: [], me: null, before: null, ...o }] as const;
const no = (status: number, error: string) => [status, { ok: false, error }] as const;
/** 끝난 판의 뒤처리를 시작한다. said = 달라질 때마다 [확인, 순위] */
function finish(token: string | null, n: number) {
  const said: string[] = [], late: string[] = []; const v = new Verdict(played(token, n), new ClockMarks(), x => { said.push(`${v.verify}/${v.rank.state}`); if (x) late.push(lateText(x)); }); return { v, said, late };
}
const left = () => pendings().map(p => p.token);
const pend = (token: string, record: number, at = Date.now()): Pending => ({ token, log: played(null, 1).recorder.log(), sum: { record, time: 0, deaths: 0, kills: 0, splits: [], verified: false }, startedAt: at });

test('판의 주인: 이어서 한 탭만 저장할 수 있다. 저장이 비어 있으면 다툴 일이 없다', t => {
  browser(t); assert.ok(ownsRun()); claimRun(); assert.ok(ownsRun()); set(K.owner, '다른 탭'); assert.ok(!ownsRun()); claimRun(); assert.ok(ownsRun());
});

test('열쇠: 완주를 올릴 때 만들고 그 뒤로 같은 것을 쓴다. 헤더로만 보낸다. 구경만 하면 만들지 않는다', async t => {
  const net = browser(t, { [FIN]: [good(30)], [BOARD]: [board({ me: me(ms(30)) })] });
  await fetchBoard(); await putName('푸딩'); assert.equal(player(), null); assert.deepEqual(net.calls[0].head, {}); finish(null, 30); await net.go(1); assert.equal(player(), null);
  finish('k1', 30); await net.go(1); const k = player()!; assert.match(k, /^[A-Za-z0-9_-]{22}$/); assert.equal(get(K.player), k); assert.equal(Buffer.from(k, 'base64url').length, 16); // 서명이 없는 토큰이면 무작위
  finish('k2', 30); await net.go(1); for (const c of net.to(FIN)) assert.equal(c.head['X-Player'], k);
  assert.equal(net.to(BOARD).at(-1)!.head['X-Player'], k); for (const c of net.calls) assert.ok(!c.url.includes(k) && !c.body.includes(k));
  set(K.player, '망가진 열쇠'); assert.equal(player(), null); assert.match(player('k')!, /^[\w-]{22}$/); assert.notEqual(player(), k);
  // 탭 두 개가 남은 기록 하나를 함께 올려도 같은 열쇠다: 어느 쪽이 먼저 닿든, 저장소에 어느 것이 남든 내 줄이다
  const token = tokenFor(7), other = tokenFor(7); set(K.player, null); const one = player(token)!; set(K.player, null); assert.equal(player(token), one); assert.match(one, /^[\w-]{22}$/); assert.ok(playerId(one)); assert.equal(player(other), one, '한 번 정하면 바꾸지 않는다'); set(K.player, null); assert.notEqual(player(other), one);
});

test('완주 뒤: 저장됐고 순위도 왔으면 끝. 순위가 없으면 한 번 더 묻고, 이 판이 아직 안 들어간 순위는 믿지 않는다', async t => {
  const net = browser(t, { [FIN]: [good(30, { board: { me: me(ms(30)), total: 5 } }), good(20)], [BOARD]: [board({ me: me(ms(20), { place: 1 }) }), board({ me: me(ms(30)) }), board(), 'down', [503, { error: 'x' }]] });
  const a = finish('a', 30); assert.deepEqual([a.v.verify, a.v.rank.state, sending(), left()], ['checking', 'wait', true, ['a']]); await net.go(1);
  assert.deepEqual([a.v.verify, a.v.canRetry, a.v.newBest, sending(), left(), hasFiled()], ['ok', false, true, false, [], true]); assert.deepEqual(a.v.rank, { state: 'ok', me: me(ms(30)), total: 5 });
  assert.equal(net.to(BOARD).length, 0); assert.deepEqual(a.said, ['ok/ok']); assert.equal(a.late[0], '지난 판이 확인됐어요. 내 가장 빠른 복구예요! 지금 2위예요.'); assert.equal(best(), ms(30));
  const b = finish('b', 20); await net.go(1); assert.deepEqual(b.said, ['ok/wait', 'ok/ok']); assert.deepEqual(b.v.rank, { state: 'ok', me: me(ms(20), { place: 1 }), total: 7 });
  for (let i = 0; i < 4; i++) { const c = finish(`c${i}`, 20); await net.go(1); assert.deepEqual([c.v.verify, c.v.rank.state, c.v.canRetry], ['ok', 'later', false]); }
  assert.equal(net.to(BOARD).length, 5);
});

test('다시 시도: 2 · 6 · 15 · 30 · 60초. "확인하는 중"(503)도 닿지 않는 것도 같다. 그래도 안 되면 남겨 둔다', async t => {
  const busy = no(503, '아직 확인하는 중이에요'), net = browser(t, { [FIN]: [busy, 'down', [502, '<html>'], [404, '<html>'], [200, '<html>깨는 중'], busy] });
  const { v } = finish('a', 30); await net.go(120); assert.deepEqual(net.to(FIN).map(c => c.at), [0, 2, 8, 23, 53, 113]);
  assert.deepEqual([v.verify, v.rank.state, v.canRetry, v.why, left(), hasFiled(), best()], ['failed', 'none', true, '아직 확인하는 중이에요', ['a'], false, 0]); assert.equal(lastReport()?.verify, 'failed');
  net.answers[FIN] = [good(30)]; const was = net.calls.length; v.retry(); v.retry(); assert.deepEqual([v.verify, v.rank.state, v.why], ['checking', 'wait', '']); // 두 번 눌러도 한 번만
  await net.go(1); assert.equal(net.to(FIN).length, was + 1); assert.deepEqual([v.verify, v.newBest, left()], ['ok', true, []]); assert.equal(lastReport()?.verify, 'ok');
});

test('답이 없으면 25초에 끊고 다시 올린다', async t => {
  const net = browser(t, { [FIN]: ['hang', good(30, { board: { me: me(ms(30)), total: 1 } })] }), { v } = finish('a', 30); await net.go(24); assert.equal(net.calls.length, 1);
  await net.go(4); assert.deepEqual([net.calls.length, v.verify, v.rank.state], [2, 'ok', 'ok']);
});

test('거절(우리 서버의 400): 다시 올릴 수 없고 목록에서 지운다. 다른 판은 그대로 둔다', async t => {
  const net = browser(t, { [FIN]: [no(400, '너무 오래된 판이에요')] }); keepPending(pend('옛', 9), () => false);
  const { v } = finish('a', 30); await net.go(1); assert.deepEqual([v.verify, v.rank.state, v.canRetry, v.why, left(), net.calls.length], ['failed', 'none', false, '너무 오래된 판이에요', ['옛'], 1]); v.retry(); assert.equal(net.calls.length, 1);
});

test('확인됐지만 저장하지 못한 판: 끝난 일이 아니다. 남겨 두고, 다시 올려 저장되면 순위까지 나온다', async t => {
  const net = browser(t, { [FIN]: [good(30, { saved: false }), 'down', good(30, { saved: false }), good(30, { board: { me: me(ms(30)), total: 3 } })], [BOARD]: ['down'] });
  const { v } = finish('a', 30); await net.go(1); const state = () => [v.verify, v.rank.state, v.canRetry, v.newBest, left(), hasFiled()];
  assert.deepEqual(state(), ['ok-unsaved', 'unsaved', true, true, ['a'], false]); assert.equal(best(), ms(30)); assert.equal(net.to(BOARD).length, 0); assert.equal(lastReport()?.verify, 'ok-unsaved');
  // 한 번 확인된 판은 다시 올리다 닿지 않아도 '확인하지 못함'이 되지 않는다. 타이틀에서 올려도 보고서가 함께 바뀐다
  assert.equal(await Promise.race([sendLeft(false, () => {}), net.go(1).then(() => '?')]), '아직 올리지 못했어요. 잠시 뒤에 다시 해 주세요 (서버에 닿지 못했어요)'); assert.deepEqual(state(), ['ok-unsaved', 'unsaved', true, true, ['a'], false]);
  void sendLeft(false, () => {}).then(x => assert.match(x, /저장하지 못했어요/)); await net.go(1); assert.deepEqual(state(), ['ok-unsaved', 'unsaved', true, true, ['a'], false]);
  v.retry(); await net.go(1); assert.deepEqual(state(), ['ok', 'ok', false, true, [], true]); assert.equal(lastReport()?.verify, 'ok');
});

test('0.6.0 서버로 되돌린 동안: 409 "이미"는 도착한 것으로 읽고, 순위는 나중에', async t => {
  const net = browser(t, { [FIN]: ['down', no(409, '이미 올린 판이에요')], [BOARD]: [[405, { error: 'POST 만 받아요' }]] }), { v } = finish('a', 30); await net.go(3);
  assert.deepEqual([v.verify, v.rank.state, v.newBest, left()], ['ok', 'later', true, []]);
  // 0.7 의 토큰은 버전이 달라 받지 않는다: 지우지 않고 들고 있다가, 다시 앞으로 가면 올린다
  net.answers[FIN] = [no(409, '게임이 업데이트됐어요. 새로고침한 뒤 다시 해 주세요')]; keepPending(pend('b', ms(9)), () => false); const back = sendLeft(true, () => {}); await net.go(10); assert.equal(await back, ''); assert.deepEqual(left(), ['b']);
  net.answers[FIN] = [good(9)]; const again = sendLeft(true, () => {}); await net.go(1); assert.match(await again, /^확인됐어요/); assert.deepEqual(left(), []);
});

test('순위가 생기기 전의 최고 기록만 그렇게 부른다: 0.7 에서 확인받은 기록은 순위에 안 보여도 아니다', t => {
  browser(t); assert.equal(bestBefore(), 0); set(K.best, '300000'); assert.equal(bestBefore(), 300_000); assert.ok(!saveBest(310_000, [])); assert.equal(bestBefore(), 300_000); assert.ok(saveBest(290_000, [])); assert.deepEqual([best(), bestBefore()], [290_000, 0]);
});

test('서버가 끝까지 못 깬 판이라고 하면 최고 기록 · 순위에 넣지 않는다', async t => {
  const net = browser(t, { [FIN]: [good(30, { won: false })] }), { v } = finish('a', 30); await net.go(1); assert.deepEqual([v.verify, v.rank.state, v.newBest, best(), left(), net.to(BOARD).length], ['ok', 'none', false, 0, [], 0]);
});

test('올리지 못한 기록은 셋까지: 넘치면 가장 느린 것을 버린다. 그것이 지금 올리는 중이면 답이 올 때까지 둔다', async t => {
  const net = browser(t, { [FIN]: ['down'] }), idle = () => false; for (const [k, r] of [['a', 30], ['b', 50], ['c', 40]] as const) keepPending(pend(k, r), idle);
  keepPending(pend('d', 20), idle); assert.deepEqual(left(), ['a', 'c', 'd']); keepPending(pend('d', 25), idle); assert.deepEqual(left(), ['a', 'c', 'd']); // 같은 판은 바꾼다
  keepPending(pend('e', 90), idle); assert.deepEqual(left(), ['a', 'c', 'd']); keepPending(pend('e', 90), k => k === 'e'); assert.deepEqual(left(), ['a', 'c', 'd', 'e']);
  keepPending(pend('b', 1), k => k === 'e'); assert.equal(left().length, 5); keepPending(pend('b', 1), idle); assert.deepEqual(left(), ['a', 'd', 'b']);
  // 진짜 흐름: 느린 판을 올리는 동안에는 넷, 끝내 닿지 못하면 그때 가장 느린 것을 버린다. 보고서를 펴 둔 동안에는 그래도 다시 올릴 수 있다
  const { v } = finish('f', 60); assert.equal(left().length, 4); await net.go(120); assert.deepEqual(left(), ['a', 'd', 'b']); assert.deepEqual([v.verify, v.canRetry], ['failed', true]);
  net.answers[FIN] = [good(60)]; v.retry(); await net.go(1); assert.equal(v.verify, 'ok'); assert.deepEqual(left(), ['a', 'd', 'b']);
});

test('저장소가 꽉 차면 느린 것부터 이 탭에만 둔다: 떠 있는 동안에는 목록에 있고, 자리가 나면 다시 적는다', t => {
  const net = browser(t), one = JSON.stringify([pend('a', 1)]).length, disk = () => JSON.parse(get(K.pending) ?? '[]').map((p: Pending) => p.token), idle = () => false; net.size.room = one * 2 + 20;
  keepPending(pend('a', 30), idle); keepPending(pend('b', 50), idle); assert.deepEqual(disk(), ['a', 'b']); keepPending(pend('c', 20), idle); assert.deepEqual(disk(), ['a', 'c']); assert.deepEqual(left(), ['a', 'c', 'b']);
  net.size.room = Infinity; keepPending(pend('a', 30), idle); assert.deepEqual(disk().sort(), ['a', 'b', 'c']);
});

test('저장이 막힌 브라우저: 열쇠 · 이름 · 올리지 못한 기록이 이 탭 동안에는 있다', async t => {
  const net = browser(t, { [FIN]: ['down'], [NAME]: [[200, { me: me(1, { name: '푸딩' }) }]] }, 0), { v } = finish('a', 30); await net.go(120); assert.deepEqual([v.verify, left()], ['failed', ['a']]);
  const k = player(); assert.match(k!, /^[\w-]{22}$/); assert.equal((await putName('푸딩')).kind, 'kept'); net.answers[FIN] = [good(30, { board: { me: me(ms(30)), total: 1 } })];
  void sendLeft(true, () => {}); await net.go(1); assert.deepEqual([v.verify, left(), hasFiled(), myName()], ['ok', [], true, { name: '푸딩', waiting: false, refused: null }]);
  assert.equal(new Set(net.calls.map(c => c.head['X-Player'])).size, 1); assert.equal(player(), k); assert.equal(v.rank.me?.name, '푸딩');
});

test('타이틀: 남은 기록을 하나씩 올린다. 0.6.0 이 남긴 하나도, 여럿이어도. 올라간 것만 지운다', async t => {
  const net = browser(t, { [FIN]: [good(30, { board: { me: me(ms(30), { place: 4 }), total: 9 } })], [BOARD]: ['down'] }), shown: string[] = [];
  set(K.pending, JSON.stringify({ ...pend('옛', ms(30)), version: '0.6.0' })); const say = sendLeft(true, () => shown.push(`${sending()}`)); assert.equal(sendLeft(true, () => {}), say); // 이미 하는 중이면 그것을 함께 기다린다
  await net.go(1); assert.equal(await say, '확인됐어요. 내 가장 빠른 복구예요! 지금 4위예요.'); assert.deepEqual(shown, ['true', 'false']); assert.equal(get(K.pending), null); assert.equal(net.calls.length, 1);
  for (const [k, r] of [['a', 40], ['b', 50], ['c', 60]] as const) keepPending(pend(k, ms(r)), () => false);
  net.answers[FIN] = [good(40, { board: { me: me(ms(30), { place: 5 }), total: 9 } }), no(400, '판 길이가 이상해요'), good(60, { saved: false })]; net.calls.length = 0; net.live.most = 0; const all = sendLeft(true, () => {}); await net.go(4);
  assert.deepEqual(net.to(FIN).map(c => c.head['X-Run-Token']), ['a', 'b', 'c']); assert.equal(net.live.most, 1); assert.deepEqual(left(), ['c']); assert.equal(await all, '확인됐어요. 내 가장 빠른 기록은 지금 5위예요.');
  for (const [k, n] of [['d', 25], ['e', 45]] as const) keepPending(pend(k, ms(n)), () => false); net.answers[FIN] = [good(60, { saved: false }), good(25, { board: { me: me(ms(25), { place: 1 }), total: 9 } }), good(45, { board: { me: me(ms(25), { place: 1 }), total: 9 } })];
  const two = sendLeft(true, () => {}); await net.go(1); assert.equal(await two, '기록 2개가 확인됐어요. 내 가장 빠른 복구예요! 지금 1위예요.'); assert.deepEqual(left(), ['c']);
  // 뒤의 판이 더 빠르면 앞의 판이 받은 순위는 이미 옛것이다
  for (const [k, n] of [['f', 22], ['g', 18]] as const) keepPending(pend(k, ms(n)), () => false); net.answers[FIN] = [good(60, { saved: false }), good(22, { board: { me: me(ms(22), { place: 9 }), total: 9 } }), good(18, { board: { me: me(ms(18), { place: 1 }), total: 9 } })];
  const up = sendLeft(true, () => {}); await net.go(1); assert.equal(await up, '기록 2개가 확인됐어요. 내 가장 빠른 복구예요! 지금 1위예요.'); assert.deepEqual(left(), ['c']);
  net.answers[FIN] = ['down']; net.calls.length = 0; const auto = sendLeft(true, () => {}); await net.go(10); assert.equal(await auto, ''); assert.deepEqual(net.calls.length, 3); // 저절로 한 것은 못 올려도 말하지 않는다
  net.calls.length = 0; const hand = sendLeft(false, () => {}); await net.go(1); assert.match(await hand, /아직 올리지 못했어요/); assert.equal(net.calls.length, 1); assert.deepEqual(left(), ['c']);
});

test('늦은 확인: 다음 판을 끝낸 뒤에 와도 지난 보고서 · 최고 기록 · 두 판의 상태가 섞이지 않는다', async t => {
  const net = browser(t, { [FIN]: [no(503, '바빠요'), good(20, { board: { me: me(ms(20), { place: 1 }), total: 2 } }), good(30, { board: { me: me(ms(20), { place: 1 }), total: 2 } })] });
  const a = finish('a', 30); await net.go(1); const b = finish('b', 20); assert.deepEqual(left(), ['a', 'b']); await net.go(0); assert.deepEqual([a.v.verify, b.v.verify, left()], ['checking', 'ok', ['a']]); assert.equal(lastReport()!.sum.record, ms(20));
  await net.go(3); assert.deepEqual([a.v.verify, a.v.newBest, b.v.newBest, best(), left()], ['ok', false, true, ms(20), []]); assert.deepEqual([lastReport()!.sum.record, lastReport()!.verify], [ms(20), 'ok']);
  // 새 판을 기록 없이 끝낸 뒤에 와도 그 보고서는 그대로다
  net.answers[FIN] = ['down', good(10)]; const c = finish('c', 10); await net.go(1); finish(null, 15); assert.equal(lastReport()!.verify, 'offline'); await net.go(3); assert.equal(c.v.verify, 'ok'); assert.deepEqual([lastReport()!.verify, lastReport()!.sum.record], ['offline', ms(15)]);
});

test('지난 보고서를 펴 둔 동안 확인되면 그 자리에서 바뀐다. 순위는 말하지 않는다', async t => {
  const net = browser(t, { [FIN]: ['down'] }), { v } = finish('a', 30); await net.go(120); const f = lastReport()!; assert.deepEqual([f.verify, f.canRetry, f.rank.state, f.sum.verified], ['failed', false, 'none', false]);
  net.answers[FIN] = [good(30)]; const job = sendLeft(true, () => {}); assert.equal(f.verify, 'checking'); await net.go(1); await job; assert.deepEqual([f.verify, f.rank.state, f.sum.verified, f.sum.record], ['ok', 'none', true, ms(30)]);
  assert.ok(f.report().head.length); assert.deepEqual([v.verify, v.sum.verified, v.canRetry, v.newBest], ['ok', true, false, true]); // 타이틀에서 올려도 그 판의 결과가 함께 바뀐다
});

test('타이틀에서 올리려는 판을 이미 올리는 중이면 기다린다: 같은 판을 두 번 보내지 않는다', async t => {
  const net = browser(t, { [FIN]: ['hang'] }), { v } = finish('a', 30); await net.go(1); const job = sendLeft(true, () => {}); await net.go(1); assert.equal(net.calls.length, 1);
  net.answers[FIN] = [good(30, { board: { me: me(ms(30)), total: 1 } })]; await net.go(30); assert.equal(await job, ''); assert.deepEqual([v.verify, net.to(FIN).length], ['ok', 2]);
});

const named = (name: string | null, waiting = false, refused: MyName['refused'] = null): MyName => ({ name, waiting, refused });
test('이름: 모양이 틀리면 적지 않는다. 저장된 완주가 없으면 적어만 두고, 완주가 저장된 뒤에 저절로 한 번 보낸다', async t => {
  const net = browser(t, { [FIN]: [good(30, { saved: false }), good(30, { board: { me: me(ms(30)), total: 4 } })], [NAME]: [[200, { me: me(ms(30), { name: '푸딩', dup: 2 }) }]] });
  assert.deepEqual(await putName('가나다라마바사아자차카'), { kind: 'no', why: 'long' }); assert.deepEqual(await putName('<b>'), { kind: 'no', why: 'chars' }); assert.deepEqual(await putName('  '), { kind: 'no', why: 'empty' }); assert.deepEqual(myName(), named(null));
  assert.deepEqual(await putName(' 푸딩 '), { kind: 'kept' }); assert.deepEqual(myName(), named('푸딩', true)); await sendName(); assert.equal(net.calls.length, 0);
  const a = finish('a', 30); await net.go(1); assert.equal(net.to(NAME).length, 0); assert.equal(a.v.verify, 'ok-unsaved'); // 저장되기 전에는 보내지 않는다
  a.v.retry(); await net.go(1); assert.deepEqual(net.to(NAME).map(c => [c.body, c.head['X-Player']]), [['{"name":"푸딩"}', player()]]); assert.deepEqual(myName(), named('푸딩'));
  assert.deepEqual(a.v.rank, { state: 'ok', me: me(ms(30), { name: '푸딩', dup: 2 }), total: 4 }); assert.equal(a.late.length, 2); // 이름이 닿은 것은 '판이 확인됐다'가 아니다
  // 이미 닿은 이름은 다음 완주 때도, 타이틀에서도 다시 보내지 않는다 (가려진 이름이 되살아나지 않게)
  finish('b', 30); await net.go(1); void sendLeft(true, () => {}); await net.go(1); assert.equal(net.to(NAME).length, 1);
});

test('확인된 뒤 저절로 보낸 이름이 거절되면 펴 둔 보고서가 안다. 보내는 동안은 보내는 중이라고 한다', async t => {
  const net = browser(t, { [FIN]: [good(30, { board: { me: me(ms(30), { name: '앞' }), total: 4 } })], [NAME]: [[400, { error: 'x', why: 'bad' }]] }), who = () => a.v.report().head[1][1];
  await putName('욕'); const seen: string[] = [], a = finish('a', 30); assert.equal(who(), '욕 (신입, 그날 온콜)'); const f = a.said.push.bind(a.said); a.said.push = (...x) => { seen.push(`${a.v.naming}/${myName().refused}`); return f(...x); };
  await net.go(1); assert.deepEqual(seen, ['true/null', 'false/bad']); assert.equal(who(), '앞 (신입, 그날 온콜)'); assert.equal(a.late.length, 1);
});

test('순위 창이 받은 새 순위로 상자의 숫자도 맞춘다. 이 판이 아직 안 들어간 순위로는 바꾸지 않는다', async t => {
  const net = browser(t, { [FIN]: [good(30)], [BOARD]: [[503, { error: 'x' }], board({ me: me(ms(40)) }), board({ me: me(ms(30), { place: 5 }) }), board({ me: me(ms(30), { place: 6 }), total: 8 })] }), a = finish('a', 30); await net.go(1);
  assert.equal(a.v.rank.state, 'later'); await fetchBoard(); assert.equal(a.v.rank.state, 'later'); await fetchBoard(); assert.deepEqual([a.v.rank.state, a.v.rank.me?.place, a.v.rank.total], ['ok', 5, 7]);
  await fetchBoard(); assert.deepEqual([a.v.rank.me?.place, a.v.rank.total], [6, 8]); const n = a.said.length; await fetchBoard(); assert.equal(a.said.length, n); assert.equal(a.late.length, 2);
});

test('이름: 닿지 않으면 4초 만에 적어 두고 다음에 보낸다. 거절되면 직접 적은 것은 되돌리고, 저절로 보낸 것은 까닭을 남긴다', async t => {
  const net = browser(t, { [NAME]: ['hang'] }), ask = async (x: string | null, sec = 1) => { const p = putName(x); await net.go(sec); return p; }, auto = async () => { const p = sendLeft(true, () => {}); await net.go(1); await p; }; player('k'); setFiled(true);
  const p = putName('가'); await net.go(3); assert.deepEqual(myName(), named('가', true)); await net.go(2); assert.deepEqual(await p, { kind: 'kept' }); assert.deepEqual(myName(), named('가', true));
  for (const a of ['down', [503, { error: 'x' }], [502, '<html>'], [403, { error: 'x' }], [200, '<html>']] as Answer[]) { net.answers[NAME] = [a]; assert.deepEqual(await ask('가'), { kind: 'kept' }); } assert.deepEqual(myName(), named('가', true));
  net.answers[NAME] = [[429, { error: 'x' }]]; assert.deepEqual(await ask('나'), { kind: 'busy' }); assert.deepEqual(myName(), named('나', true));
  net.answers[NAME] = [[200, { me: me(1, { name: '나' }) }]]; await auto(); assert.deepEqual(myName(), named('나')); const n = net.calls.length; await auto(); assert.equal(net.calls.length, n);
  net.answers[NAME] = [[400, { error: 'x', why: 'bad' }]]; assert.deepEqual(await ask('욕'), { kind: 'no', why: 'bad' }); assert.deepEqual(myName(), named('나')); await auto(); assert.equal(net.calls.length, n + 1);
  net.answers[NAME] = ['down']; await ask('욕'); net.answers[NAME] = [[400, { error: 'x', why: 'bad' }]]; await auto(); assert.deepEqual(myName(), named('욕', false, 'bad')); const m = net.calls.length; await auto(); assert.equal(net.calls.length, m); // 거절된 것도 다시 보내지 않는다
  net.answers[NAME] = [[200, { me: me(1) }]]; assert.deepEqual(await ask(null), { kind: 'ok', me: me(1) }); assert.deepEqual(myName(), named(null)); assert.equal(net.calls.at(-1)!.body, '{"name":null}');
  // 서버가 '저장된 완주가 없다'고 하면 다음 완주 때까지 적어만 둔다. 보낸 적이 없는 이름을 빼는 것은 서버와 상관없다
  net.answers[NAME] = [[409, { error: 'x', why: 'none' }]]; assert.deepEqual(await ask('다'), { kind: 'kept' }); assert.deepEqual([myName(), hasFiled()], [named('다', true), false]); const k = net.calls.length; await auto(); assert.deepEqual(await ask(null), { kind: 'ok', me: null }); assert.deepEqual(myName(), named(null)); assert.equal(net.calls.length, k);
});

test('이름: 잇따라 바꾸면 적은 차례대로 보내고 마지막 것이 남는다', async t => {
  const net = browser(t, { [NAME]: [[200, { me: me(1, { name: '가' }) }], [200, { me: me(1, { name: '나' }) }]] }); player('k'); setFiled(true);
  const a = putName('가'), b = putName('나'), c = putName('나'); await net.go(1); assert.deepEqual([(await a).kind, (await b).kind, (await c).kind], ['kept', 'ok', 'ok']); assert.deepEqual(net.calls.map(x => x.body), ['{"name":"나"}']); assert.equal(net.live.most, 1); assert.deepEqual(myName(), named('나'));
  net.answers[NAME] = ['hang']; const d = putName('다'); await net.go(1); const e = putName('라'); net.answers[NAME] = [[200, { me: me(1, { name: '라' }) }]]; await net.go(5); assert.deepEqual([(await d).kind, (await e).kind], ['kept', 'ok']); assert.deepEqual(myName(), named('라'));
});

test('적어 둔 이름이 망가졌으면 없는 것으로 본다', t => { browser(t); for (const x of ['', '{', '1', '[]', 'null', '{"name":7}', '{"name":"<b>"}']) { set(K.name, x); assert.equal(myName().name, null, x); assert.equal(myName().waiting, false); } });

test('순위 청하기: 답의 갈래. 내 줄이 오면 이름을 보낼 수 있다', async t => {
  const net = browser(t), ask = async (a: Answer, sec = 1) => { net.answers[BOARD] = [a]; const p = fetchBoard(); await net.go(sec); return p; };
  for (const a of ['down', [404, '<html>'], [405, { error: 'POST 만 받아요' }], [500, { error: 'x' }], [503, '<html>'], [200, '<html>'], [200, null], [200, {}], [200, { total: 1, rows: [] }]] as Answer[]) assert.deepEqual(await ask(a), { kind: 'offline' }, JSON.stringify(a));
  assert.deepEqual(await ask([503, { error: 'x' }]), { kind: 'db' }); assert.deepEqual(await ask([429, { error: 'x' }]), { kind: 'busy' });
  assert.deepEqual(await ask(board({ before: undefined })), { kind: 'ok', board: { total: 7, rows: [], near: [], me: null, before: null } }); assert.equal(hasFiled(), false);
  const at = Date.now(), p = ask('hang', 16); void p.then(() => assert.equal(Date.now() - at, 16_000)); assert.deepEqual(await p, { kind: 'offline' });
  const r = await ask(board({ me: me(5, { hidden: 'all', place: null }) })); assert.equal(r.kind === 'ok' && r.board.me?.hidden, 'all'); assert.equal(hasFiled(), true);
});

test('다시 볼 판 청하기: 답의 갈래. 받은 것은 모양을 보고, 틀 수 없는 판은 넘기지 않는다', async t => {
  const id = 'a_-b/&?c', url = `/api/board/film?id=${encodeURIComponent(id)}`, net = browser(t), ask = async (a: Answer, sec = 1) => { net.answers[url] = [a]; const p = fetchFilm(id); await net.go(sec); return p; };
  const log = win(12).log, film: Film = { seed: 12, record: ms(9), log }, with_ = (o: object) => [200, { ...film, ...o }] as const;
  assert.deepEqual(await ask([200, { ...film, extra: '모르는 값' }]), { kind: 'ok', film }); assert.deepEqual(net.calls[0].head, {}); player('k'); assert.equal((await ask([200, film])).kind, 'ok'); assert.equal(net.calls.at(-1)!.head['X-Player'], player());
  // 앞단의 404 · 503 은 우리 서버의 말이 아니다: 순위가 바뀌었다고 하지 않는다
  for (const a of ['down', [404, '<html>'], [404, {}], [503, '<html>'], [500, { error: 'x' }], [200, '<html>'], [405, { error: 'x' }]] as Answer[]) assert.deepEqual(await ask(a), { kind: 'offline' }, JSON.stringify(a));
  assert.deepEqual(await ask([404, { error: 'x' }]), { kind: 'gone' }); assert.deepEqual(await ask([503, { error: 'x' }]), { kind: 'db' }); assert.deepEqual(await ask([429, { error: 'x' }]), { kind: 'busy' });
  const bad = [with_({ seed: 1.5 }), with_({ seed: '12' }), with_({ seed: undefined }), with_({ record: 0 }), with_({ record: null }), with_({ log: null }), with_({ log: { ...log, v: log.v + 1 } }), with_({ log: { ...log, e: [[1, 5, 0, 0, 0]] } }), with_({ log: { ...log, ticks: 1 } }), [200, null], [200, {}]] as Answer[];
  for (const a of bad) assert.deepEqual(await ask(a), { kind: 'bad' }, JSON.stringify(a).slice(0, 80));
  const at = Date.now(), p = ask('hang', 16); void p.then(() => assert.equal(Date.now() - at, 16_000)); assert.deepEqual(await p, { kind: 'offline' });
});

test('서버가 깨었는가: 이미 보낸 것을 기다리고, 새로 깨우지 않는다', async t => {
  const net = browser(t, { '/healthz': ['hang', 'down', [200, '<html>'], [200, { ok: true }]], '/api/run/start': [[200, { token: 't', seed: 1 }]], [BOARD]: [board()] }), seen: string[] = [], knock = () => wake(s => seen.push(s));
  void knock(); let up: boolean | null = null; void serverUp().then(x => { up = x; }); await net.go(70); assert.equal(up, null); await net.go(6); assert.equal(up, false); assert.equal(net.calls.length, 1);
  for (const want of [false, false, true]) { void knock(); const p = serverUp(); await net.go(1); assert.equal(await p, want); } assert.deepEqual(seen, ['waking', 'offline', 'waking', 'offline', 'waking', 'offline', 'waking', 'ready']); assert.equal(await serverUp(), true);
  // 처음에 닿지 않았어도 나중에 우리 서버가 대답하면 깨어 있는 것이다
  net.answers['/healthz'] = ['down']; await Promise.all([knock(), net.go(1)]); assert.equal(await serverUp(), false); await startRun(new AbortController().signal); assert.equal(await serverUp(), true);
  await Promise.all([knock(), net.go(1)]); assert.equal(await serverUp(), false); await fetchBoard(); assert.equal(await serverUp(), true); assert.equal(net.to('/healthz').length, 6);
});

test('한동안 말을 걸지 않았으면 잠들었을 수 있다: 대답할 때마다 다시 세고, 깨우는 중에는 또 깨우지 않는다', async t => {
  const net = browser(t, { '/healthz': [[200, { ok: true }], 'hang'], [BOARD]: [board()] }), min = 60_000, after = (n: number) => dozing(Date.now() + n * min);
  await Promise.all([wake(() => { /* */ }), net.go(1)]); assert.deepEqual([after(0), after(13.9), after(14.1)], [false, false, true]); t.mock.timers.setTime(Date.now() + 14.1 * min); assert.ok(dozing()); await fetchBoard(); assert.ok(!dozing()); assert.ok(after(14.1));
  void wake(() => { /* */ }); assert.ok(!after(20)); await net.go(76); assert.ok(after(20)); await fetchBoard();
});

test('진짜 서버와: 완주 → 저장 실패 → 다시 올림 → 순위 · 이름, 답을 잃은 완주, 가려진 이름', async t => {
  const store = new MemoryStore(), api = await serveApi(store), m = new Map<string, string>(), g = globalThis as { localStorage?: unknown; fetch: typeof fetch }, was = [g.localStorage, g.fetch] as const; let lose = 0, calls: string[] = [];
  const put = (value: unknown) => Object.defineProperty(g, 'localStorage', { configurable: true, value }); put({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });
  g.fetch = async (u, o) => { calls.push(String(u)); const r = await was[1](`http://127.0.0.1:${api.port}${String(u)}`, o); if (lose > 0 && u === FIN) { lose--; await r.arrayBuffer(); throw new TypeError('답을 잃음'); } return r; };
  t.after(() => { api.close(); put(was[0]); g.fetch = was[1]; }); t.mock.method(console, 'error', () => { /* 일부러 낸 저장 실패 */ });
  const play = (n: number) => { const w = win(n), s = new Session(w.seed, tokenFor(w.seed), Date.now() - 600_000); for (const i of inputsOf(w.log)) { s.tick(i); if (s.won) break; } return { s, w }; };
  const until = async (f: () => boolean) => { for (let i = 0; i < 900 && !f(); i++) await new Promise(r => setTimeout(r, 10)); assert.ok(f(), '끝나지 않았다'); };
  const slow = play(12), fast = play(303); assert.ok(slow.w.result.record > fast.w.result.record); assert.deepEqual(slow.s.splits, slow.w.result.splits);
  const complete = store.complete.bind(store); store.complete = async () => { throw new Error('끊김'); }; assert.deepEqual(await putName('푸딩'), { kind: 'kept' });
  const a = new Verdict(slow.s, new ClockMarks(), () => {}); await until(() => !sending()); assert.deepEqual([a.verify, a.rank.state, a.canRetry, left().length], ['ok-unsaved', 'unsaved', true, 1]); assert.ok(!calls.includes(NAME));
  store.complete = complete; const line = await sendLeft(true, () => {}); assert.equal(line, '확인됐어요. 지금 1위예요.'); await until(() => a.rank.me?.name === '푸딩'); assert.deepEqual([a.verify, a.rank.state, a.rank.total, a.rank.me?.place, left().length], ['ok', 'ok', 1, 1, 0]); assert.equal(a.sum.record, slow.w.result.record);
  // 서버는 저장했는데 답을 잃었다: 다시 올리면 저장된 결과와 순위가 온다. 가려진 이름은 다음 완주에도 되살아나지 않는다
  store.hide(playerId(player())!, 'name'); lose = 1; calls = []; const b = new Verdict(fast.s, new ClockMarks(), () => {}); await until(() => b.rank.state === 'ok'); assert.deepEqual(calls, [FIN, FIN]); assert.deepEqual([b.verify, b.newBest, b.rank.me?.record, b.rank.me?.place, b.rank.me?.name, b.rank.me?.hidden], ['ok', true, fast.w.result.record, 1, null, 'name']);
  assert.deepEqual(await putName('밤샘'), { kind: 'ok', me: { place: 1, record: fast.w.result.record, name: '밤샘', hidden: null } }); assert.equal(b.rank.me?.name, '밤샘'); const r = await fetchBoard(); assert.ok(r.kind === 'ok' && r.board.rows.length === 1 && r.board.rows[0].me && r.board.rows[0].name === '밤샘');
  // 내 줄의 판을 받아 되살리면 순위에 적힌 시간에 끝난다. 순위에 없는 판이면 '그사이 바뀜'
  const f = await fetchFilm(r.board.rows[0].film!); assert.ok(f.kind === 'ok' && f.film.record === fast.w.result.record); assert.deepEqual(replay(f.film.seed, f.film.log), fast.w.result); assert.deepEqual(await fetchFilm('x'.repeat(16)), { kind: 'gone' });
  assert.deepEqual(await putName('시발'), { kind: 'no', why: 'bad' }); assert.equal(myName().name, '밤샘'); assert.equal((await putName(null)).kind, 'ok'); assert.equal(b.rank.me?.name, null);
});
