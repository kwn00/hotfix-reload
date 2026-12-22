import { test } from 'node:test';
import assert from 'node:assert/strict';
import { issueRun, readToken, finishRun, precheckToken, savedRun, TOKEN_TTL_MS } from './runs.ts';
import { Runner, NO_INPUT } from '../src/shared/runner.ts';
import { Recorder, type Entry, type ReplayLog } from '../src/shared/replay.ts';
import { score } from '../src/shared/game.ts';
import { MemoryStore } from './store.ts';
import { tokenFor, win } from './testkit.ts';
import { RESUME_LIMIT_MS } from '../src/client/session.ts';
import { PENDING_LIMIT } from '../src/client/ui/store.ts';

const mem = () => new MemoryStore();

function play(seed: number, n: number) {
  const r = new Runner(seed), rec = new Recorder();
  for (let t = 0; t < n; t++) { const i = { ...NO_INPUT, mx: 1, fire: t % 20 === 0, aim: 0.05 }; r.tick(i); rec.add(i); }
  return { live: r, log: rec.log() };
}

test('토큰의 시드로 다시 돌린 점수를 돌려준다', async () => {
  const t0 = 1_000_000;
  const { token, seed } = issueRun(t0);
  const { live, log } = play(seed, 300);
  const res = await finishRun(mem(), token, log, { now: t0 + 20_000 });
  assert.ok(res.ok);
  if (res.ok) assert.equal(res.result.score, score(live.state));
});

test('토큰을 고치면 받지 않는다 (시드 바꿔치기)', () => {
  const { token } = issueRun();
  const [data, mac] = token.split('.');
  const body = JSON.parse(Buffer.from(data, 'base64url').toString());
  body.seed = 1;
  const forged = `${Buffer.from(JSON.stringify(body)).toString('base64url')}.${mac}`;
  assert.equal(readToken(forged), null);
  assert.equal(readToken('nope'), null);
});

/** 고장 났다가 낫는 저장소. down 에 든 일만 실패한다 */
class Flaky extends MemoryStore {
  down = new Set<string>(); logs: (ReplayLog | null)[] = []; claims = 0;
  private gate(k: string) { if (this.down.has(k)) throw new Error(`${k} 실패`); }
  override async claim(r: Parameters<MemoryStore['claim']>[0]) { this.gate('claim'); this.claims++; return super.claim(r); }
  override async complete(...a: Parameters<MemoryStore['complete']>) { this.gate('complete'); this.logs.push(a[2]); return super.complete(...a); }
}
const rid = (token: string) => readToken(token)!.rid;

test('실제 시간보다 긴 기록은 받지 않는다', async () => {
  const t0 = 5_000_000, a = issueRun(t0), { log } = play(a.seed, 300); // 10초
  assert.equal((await finishRun(mem(), a.token, log, { now: t0 + 2_000 })).ok, true, '15초 여유 안');
  const b = issueRun(t0), long = play(b.seed, 30 * 60); // 60초
  assert.equal((await finishRun(mem(), b.token, long.log, { now: t0 + 10_000 })).ok, false);
});

test('이미 끝난 판을 다시 올리면 저장된 결과를 돌려주고, 두 번 저장하지 않는다', async () => {
  const w = win(12), st = new Flaky(), token = tokenFor(w.seed);
  assert.equal(await savedRun(st, token), null, '처음 보는 판');
  const first = await finishRun(st, token, w.log); assert.deepEqual(first, { ok: true, result: w.result, saved: true, changed: true });
  assert.deepEqual(await savedRun(st, token), { ok: true, result: w.result, saved: true, changed: false });
  // 토큰만 같고 입력이 다른 것을 보내도 저장된 결과는 그대로다 (서버가 재시작돼도 저장소에 남아 있다)
  assert.deepEqual(await finishRun(st, token, play(w.seed, 60).log), { ok: true, result: w.result, saved: true, changed: false }); assert.equal(st.logs.length, 1);
});

test('찜하기 · 저장하기 가운데 무엇이 실패해도 점수는 검증하고, 다시 올리면 저장된다', async t => {
  t.mock.method(console, 'error', () => {});
  const w = win(101);
  for (const k of ['claim', 'complete']) {
    const st = new Flaky(), token = tokenFor(w.seed); st.down.add(k);
    for (let n = 0; n < 2; n++) assert.deepEqual(await finishRun(st, token, w.log), { ok: true, result: w.result, saved: false, changed: false }, k);
    assert.equal(await savedRun(st, token), null, '저장되지 않은 판을 끝난 판이라고 하지 않는다');
    st.down.clear(); assert.deepEqual(await finishRun(st, token, w.log), { ok: true, result: w.result, saved: true, changed: true }, k); assert.equal(st.get(rid(token))?.result?.record, w.result.record);
  }
  // 방금 DB 에 닿지 못했으면 찜하러 또 기다리지 않는다
  const st = new Flaky(), r = await finishRun(st, tokenFor(w.seed), w.log, { db: false }); assert.ok(r.ok && !r.saved); assert.equal(st.claims, 0);
});

test('다른 서버가 먼저 끝냈으면 그 결과를 돌려준다', async () => {
  const w = win(202), token = tokenFor(w.seed);
  class Late extends MemoryStore { override async complete(id: string, r: typeof w.result, l: ReplayLog | null, p: string | null) { await super.complete(id, { ...r, kills: 1 }, l, 'other'); return super.complete(id, r, l, p); } }
  const st = new Late(), r = await finishRun(st, token, w.log, { player: 'me' }); assert.ok(r.ok && r.saved && r.result.kills === 1); assert.equal(st.get(rid(token))?.player, 'other');
});

test('같은 판을 동시에 올리면 하나만 돌리고, 나머지에는 다시 올려 달라고 한다', async () => {
  const w = win(303), st = new Flaky(), token = tokenFor(w.seed), [a, b] = await Promise.all([finishRun(st, token, w.log), finishRun(st, token, w.log)]);
  assert.ok(a.ok && !b.ok && b.status === 503); assert.equal(st.logs.length, 1); assert.ok(precheckToken(token).ok, '끝난 뒤에는 막지 않는다');
});

test('저장하는 기록은 다시 돌리며 새로 적은 것이고, 끝까지 깨지 못한 판의 기록은 남기지 않는다', async () => {
  const w = win(12), st = new Flaky(), junk = { ...w.log, note: 'x'.repeat(1000), ticks: w.log.ticks + 500, e: [...w.log.e, ...Array.from({ length: 500 }, (): Entry => [1, 1, 0, 0, 0])] };
  const r = await finishRun(st, tokenFor(w.seed), junk); assert.ok(r.ok); assert.deepEqual(r.result, w.result); assert.deepEqual(st.logs[0], w.log);
  const token = tokenFor(7), lost = await finishRun(st, token, play(7, 60).log); assert.ok(lost.ok && lost.saved && !lost.result.won && !lost.changed); assert.equal(st.logs[1], null); assert.ok(st.get(rid(token))?.result);
});

test('임자: 올릴 때 적고, 비어 있으면 다시 올릴 때 채우고, 다른 열쇠로는 바뀌지 않는다', async () => {
  const w = win(12), st = mem(), a = tokenFor(w.seed), b = tokenFor(w.seed);
  await finishRun(st, a, w.log, { player: 'A' }); assert.equal((await savedRun(st, a, 'B'))!.changed, false); assert.equal(st.get(rid(a))?.player, 'A');
  await finishRun(st, b, w.log); assert.equal(st.get(rid(b))?.player, null); assert.equal((await savedRun(st, b))!.changed, false);
  assert.equal((await savedRun(st, b, 'B'))!.changed, true, '순위가 달라진다'); assert.equal(st.get(rid(b))?.player, 'B'); assert.equal((await savedRun(st, b, 'A'))!.changed, false); assert.equal(st.get(rid(b))?.player, 'B');
});

test('앱 버전이 달라도 규칙 번호가 같으면 받고, 판을 시작한 버전을 적는다. 버전이 없는 토큰은 받지 않는다', async () => {
  const w = win(12), st = mem(), old = tokenFor(w.seed, '0.6.0'), next = tokenFor(w.seed, '9.9.9');
  for (const t of [old, next]) assert.ok((await finishRun(st, t, w.log)).ok);
  assert.equal(st.get(rid(old))?.start.version, '0.6.0'); assert.equal(st.get(rid(next))?.start.version, '9.9.9');
  // 0.4 까지의 서버가 준 토큰
  const none = issueRun(Date.now() - 600_000, null, w.seed).token, r = await finishRun(st, none, w.log); assert.ok(!r.ok && r.status === 409 && r.error.includes('업데이트')); assert.equal(precheckToken(none).ok, false);
});

test('예전 형식의 입력 기록(REPLAY_VERSION 이 다름)은 받지 않는다', async () => {
  const t0 = 9_300_000;
  const a = issueRun(t0);
  const log = play(a.seed, 60).log;
  const r = await finishRun(new MemoryStore(), a.token, { ...log, v: 1 }, { now: t0 + 5_000 });
  assert.ok(!r.ok && r.error.includes('업데이트'));
});

test('토큰은 시작한 지 하루 동안 유효하고, 화면은 그보다 먼저 기한이 지난 것으로 본다', () => {
  const t0 = 1_700_000_000_000, { token } = issueRun(t0);
  assert.ok(precheckToken(token, t0 + 20 * 60 * 60 * 1000).ok); assert.ok(precheckToken(token, t0 + TOKEN_TTL_MS).ok);
  const late = precheckToken(token, t0 + TOKEN_TTL_MS + 1); assert.ok(!late.ok && late.status === 400);
  assert.ok(RESUME_LIMIT_MS < PENDING_LIMIT && PENDING_LIMIT < TOKEN_TTL_MS);
});
