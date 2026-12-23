// PostgreSQL 저장소 테스트. TEST_DATABASE_URL 이 있을 때만 돈다 (예: postgres://user@127.0.0.1:5432/testdb). 시험마다 스키마를 따로 만들고 지운다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync, gzipSync } from 'node:zlib';
import { mulberry32 } from '../src/shared/game.ts';
import { inputsOf, Recorder, REPLAY_VERSION, replay, type ReplayLog } from '../src/shared/replay.ts';
import { Ranking } from './board.ts';
import { MemoryStore, PostgresStore, type RunStore } from './store.ts';
import { noDb, result, schema, win, wire } from './testkit.ts';

const skip = noDb, run = (rid: string, o = {}) => ({ rid, seed: 42, startedAt: Date.now() - 5000, version: '0.7.0', replayVersion: REPLAY_VERSION, ...o });

test('PostgreSQL: 결과와 압축한 기록을 저장하고, 끝난 판은 다시 찜할 수 없고, 저장된 결과를 그대로 읽는다', { skip }, async () => {
  const db = await schema(), st = new PostgresStore(db.url), row = async (rid: string) => (await db.raw.query('SELECT * FROM runs WHERE rid = $1', [rid])).rows[0];
  try {
    assert.equal(await st.saved('r1', 'P'), null); assert.equal(await st.claim(run('r1')), true); const { claimed_at } = await row('r1');
    assert.equal(await st.claim(run('r1')), true, '찜만 하고 끝나지 않은 판은 다시 찜할 수 있다'); assert.deepEqual((await row('r1')).claimed_at, claimed_at); assert.equal(await st.saved('r1', 'P'), null); assert.equal((await row('r1')).player, null);
    const log = { v: REPLAY_VERSION, ticks: 10, e: [[1, 0, 0, 0, 0]] as [number, number, number, number, number][] }, r = result({ splits: [100, 200], kills: 3 });
    assert.equal(await st.complete('r1', r, log, 'P'), true); const x = await row('r1');
    assert.deepEqual([x.score, x.kills, x.seed, x.record_ms, x.version, x.splits, x.player], [r.score, 3, 42, r.record, '0.7.0', [100, 200], 'P']); assert.deepEqual(JSON.parse(gunzipSync(x.log_gz).toString()), log);
    assert.equal(await st.complete('r1', result({ kills: 9 }), log, 'Q'), false, '먼저 끝난 결과는 덮지 않는다'); assert.deepEqual(await row('r1'), x);
    // 서버가 재시작돼도 남아 있다
    const st2 = new PostgresStore(db.url); assert.equal(await st2.claim(run('r1')), false); assert.deepEqual(await st2.saved('r1', 'Q'), r); assert.equal((await row('r1')).player, 'P'); await st2.close();
    // 임자가 비어 있으면 채운다. 끝까지 깨지 못한 판은 기록도 사람의 행도 남기지 않는다
    await st.claim(run('r2')); await st.complete('r2', r, log, null); await st.saved('r2', null); assert.equal((await row('r2')).player, null); await st.saved('r2', 'Q'); assert.equal((await row('r2')).player, 'Q');
    await st.claim(run('r3')); await st.complete('r3', result({ won: false }), null, 'L'); assert.equal((await row('r3')).log_gz, null);
    assert.deepEqual((await db.raw.query('SELECT id, name, hidden FROM players ORDER BY id')).rows, [{ id: 'P', name: null, hidden: null }, { id: 'Q', name: null, hidden: null }]);
    await assert.rejects(db.raw.query("UPDATE players SET hidden = 'nmae' WHERE id = 'P'"), /check/, '잘못 적은 가림은 DB 가 거절한다');
  } finally { await st.close(); await db.drop(); }
});

/** 0.6.0 서버가 쓰던 문장 그대로 (git show v0.6.0:server/store.ts) */
const OLD = {
  create: `CREATE TABLE IF NOT EXISTS runs (rid text PRIMARY KEY, seed integer NOT NULL, version text NOT NULL, replay_version integer NOT NULL, started_at timestamptz NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz, score integer, won boolean, room integer, kills integer, deaths integer, time_s integer, ticks integer, log_gz bytea)`,
  migrate: 'ALTER TABLE runs ADD COLUMN IF NOT EXISTS record_ms integer',
  claim: 'INSERT INTO runs (rid, seed, version, replay_version, started_at) VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0)) ON CONFLICT (rid) DO NOTHING',
  complete: 'UPDATE runs SET finished_at = now(), score = $2, won = $3, room = $4, kills = $5, deaths = $6, time_s = $7, ticks = $8, log_gz = $9, record_ms = $10 WHERE rid = $1',
};
test('PostgreSQL: 0.6.0 의 표를 이주해도 예전 행은 그대로이고, 0.6.0 서버가 이주한 표에 계속 읽고 쓴다', { skip }, async () => {
  const db = await schema(), st = new PostgresStore(db.url);
  const old = async (rid: string, version: string, rules: number, record: number | null, won: boolean | null) => {
    assert.equal((await db.raw.query(OLD.claim, [rid, 7, version, rules, Date.now() - 9000])).rowCount, 1);
    if (won !== null) await db.raw.query(OLD.complete, [rid, 1000, won, won ? 14 : 3, 60, 1, 200, 6000, Buffer.from('gz'), record]);
  };
  const cols = 'rid, seed, version, replay_version, started_at, claimed_at, finished_at, score, won, room, kills, deaths, time_s, ticks, log_gz, record_ms', dump = async () => (await db.raw.query(`SELECT ${cols}, xmin::text FROM runs ORDER BY rid`)).rows;
  try {
    await db.raw.query(OLD.create); await db.raw.query(OLD.migrate);
    await old('a', '0.6.0', 3, 300_000, true); await old('b', '0.6.0', 3, 280_000, true); await old('c', '0.6.0', 3, null, null); await old('d', '0.6.0', 3, 90_000, false); await old('e', '0.5.1', 2, 100_000, true); await old('f', '0.4.1', 1, null, true);
    const was = await dump(), b = await st.bests(REPLAY_VERSION, 100); // 첫 사용: 이주
    assert.deepEqual(await dump(), was, '한 행도 다시 쓰지 않는다'); assert.deepEqual(b, { list: [], before: { count: 2, best: 280_000 } });
    // 배포가 겹치는 동안 · 0.6.0 으로 되돌렸을 때
    await db.raw.query(OLD.create); await db.raw.query(OLD.migrate); await old('g', '0.6.0', 3, 270_000, true); assert.equal((await db.raw.query(OLD.claim, ['g', 7, '0.6.0', 3, 0])).rowCount, 0);
    assert.deepEqual((await st.bests(REPLAY_VERSION, 100)).before, { count: 3, best: 270_000 });
    // 0.6.0 에서 찜만 하고 저장하지 못한 판도, 끝났는데 답을 못 받은 판도 다시 올리면 내 줄이 된다. 열쇠 없이 올린 새 판은 '순위가 생기기 전'이 아니다
    assert.equal(await st.claim(run('c', { version: '0.6.0' })), true); assert.equal(await st.complete('c', result({ record: 260_000 }), null, 'P'), true);
    assert.deepEqual(await st.saved('g', 'Q'), { won: true, room: 14, kills: 60, deaths: 1, time: 200, score: 1000, ticks: 6000, record: 270_000, splits: [] });
    await st.claim(run('n')); await st.complete('n', result({ record: 1000 }), null, null);
    const now = await st.bests(REPLAY_VERSION, 100); assert.deepEqual(now.list.map(x => [x.player, x.record, x.splits]), [['P', 260_000, []], ['Q', 270_000, null]]); assert.deepEqual(now.before, { count: 2, best: 280_000 });
  } finally { await st.close(); await db.drop(); }
});

test('PostgreSQL: 빈 DB 에 서버 여럿이 동시에 처음 와도 모두 된다', { skip }, async () => {
  for (let n = 0; n < 4; n++) {
    const db = await schema(), all = Array.from({ length: 4 }, () => new PostgresStore(db.url));
    try { assert.deepEqual(await Promise.all(all.map((s, i) => s.claim(run(`r${i}`)))), [true, true, true, true]); } finally { await Promise.all(all.map(s => s.close())); await db.drop(); }
  }
});

test('두 저장소에 같은 일을 시키면 순위 · 이름 · 가림이 똑같다', { skip }, async () => {
  let t = 0; const db = await schema(), a = new MemoryStore(() => (t = Math.max(Date.now(), t + 1))), b = new PostgresStore(db.url), rnd = mulberry32(7), pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
  const people = ['A', 'b', 'C', 'd', 'E', 'f', '-g', '_H'], names = ['푸딩', '푸 딩', 'Pud', 'pud', '젤리', null], seen = new Set<string>(), log = (n: number): ReplayLog => ({ v: REPLAY_VERSION, ticks: 1000 + n, e: [[1, 1, 0, n % 128, 0], [n, -1, 3.1416, 0, 2]] }), view = async (s: RunStore, p: string) => { const v = new Ranking(await s.bests(REPLAY_VERSION, 100)).view(p); return { ...v, rows: v.rows.map(r => ({ ...r, day: '' })), near: [] }; };
  try {
    const both = async <T>(f: (s: RunStore) => Promise<T>, what: string) => { const x = await f(a), y = await f(b); assert.deepEqual(y, x, what); return x; };
    for (let i = 0; i < 500; i++) {
      const k = rnd(), rid = `r${Math.floor(rnd() * 90)}`, p = pick(people), who = pick([p, p, p, null]);
      if (k < 0.3) { const r = run(rid, { version: pick(['0.6.0', '0.7.0', '0.8.0', '0.8.0']), replayVersion: pick([REPLAY_VERSION, REPLAY_VERSION, REPLAY_VERSION, 2]) }); await both(s => s.claim(r), `claim ${rid}`); }
      else if (k < 0.65) { const r = result({ won: rnd() < 0.8, record: 1000 * (1 + Math.floor(rnd() * 12)), kills: i, splits: pick([[], [1, 2, 3]]) }); const l = r.won && rnd() < 0.9 ? log(i) : null; await both(s => s.complete(rid, r, l, who), `complete ${rid}`); }
      else if (k < 0.75) await both(s => s.saved(rid, who), `saved ${rid}`);
      else if (k < 0.8) { const f = await both(s => s.film(rid), `film ${rid}`); seen.add(f ? 'film' : 'no film'); }
      else if (k < 0.92) { const n = pick(names); await both(s => s.rename(p, n, REPLAY_VERSION), `rename ${p} ${n}`); }
      else if (i > 100) { const h = pick(['name', 'all', null] as const); if ((await db.raw.query('UPDATE players SET hidden = $2 WHERE id = $1', [p, h])).rowCount) a.hide(p, h); }
      if (i % 4 === 0) {
        const q = pick(people), v = await view(a, q); assert.deepEqual(await view(b, q), v, `${i}번째 뒤`);
        // 줄에 붙은 값으로 찾은 판이 그 줄의 판이고, 뺀 사람의 판은 줄에도 없고 DB 도 주지 않는다
        const all = await a.bests(REPLAY_VERSION, 100), k = new Ranking(all), row = v.rows.find(r => r.film), f = row && k.film(row.film!, q); if (row) { assert.equal(f!.record, row.record); const x = await both(s => s.film(f!.rid), 'film 줄'); if (x) assert.equal(x.record, row.record); }
        for (const x of all.list) if (x.hidden === 'all') assert.equal(await both(s => s.film(x.rid), '뺀 사람'), null);
        for (const [k, yes] of Object.entries({ dup: v.rows.some(r => r.dup), tie: v.rows.some((r, j) => r.place !== j + 1), before: v.before, name: v.me?.hidden === 'name', all: v.me?.hidden === 'all' })) if (yes) seen.add(k);
      }
    }
    assert.deepEqual([...seen].sort(), ['all', 'before', 'dup', 'film', 'name', 'no film', 'tie'], '여러 경우가 섞였다');
  } finally { await b.close(); await db.drop(); }
});

for (const kind of ['메모리', 'PostgreSQL']) test(`이름 (${kind}): 완주가 있어야 적고, 빼는 것은 언제나 되고, 가린 이름은 다른 이름을 적어야 풀린다`, { skip: kind === 'PostgreSQL' && skip }, async () => {
  const db = kind === '메모리' ? null : await schema(), st = db ? new PostgresStore(db.url) : new MemoryStore(), R = REPLAY_VERSION, me = async () => { const b = (await st.bests(R, 9)).list.find(x => x.player === 'P')!; return [b.name, b.hidden, b.nameAt] as const; };
  const hide = async (h: 'name' | 'all' | null) => { if (db) await db.raw.query('UPDATE players SET hidden = $1', [h]); else (st as MemoryStore).hide('P', h); }, later = () => new Promise(r => setTimeout(r, 3));
  try {
    assert.equal(await st.rename('P', '푸딩', R), false); assert.equal(await st.rename('P', null, R), null, '모르는 사람'); await st.claim(run('a')); await st.complete('a', result({}), null, 'P');
    assert.equal(await st.rename('P', '푸딩', R + 1), false, '다른 규칙의 완주는 치지 않는다'); assert.deepEqual(await me(), [null, null, null]);
    assert.deepEqual(await st.rename('P', null, R), { name: null, hidden: null }); assert.deepEqual(await st.rename('P', '푸딩', R), { name: '푸딩', hidden: null }); const [name, , at] = await me(); assert.equal(name, '푸딩'); assert.ok(at! > 0);
    await later(); await st.rename('P', '푸 딩', R); assert.deepEqual(await me(), ['푸 딩', null, at], '같은 이름을 다시 보내면 차례를 잃지 않는다');
    await hide('name'); await st.rename('P', '푸딩', R); await st.rename('P', null, R); assert.deepEqual(await st.rename('P', '푸딩', R), { name: '푸 딩', hidden: 'name' }); assert.deepEqual(await me(), ['푸 딩', 'name', at], '뺐다가 다시 적어도 되살아나지 않는다');
    await later(); await st.rename('P', '젤리', R); const now = await me(); assert.deepEqual(now.slice(0, 2), ['젤리', null]); assert.ok(now[2]! > at!);
    await hide('all'); await st.rename('P', '캐러멜', R); assert.deepEqual((await me()).slice(0, 2), ['캐러멜', 'all'], '순위에서 뺀 것은 저절로 풀리지 않는다');
    await hide(null); await st.rename('P', null, R); assert.deepEqual((await me()).slice(0, 2), [null, null]);
  } finally { await st.close(); await db?.drop(); }
});

for (const kind of ['메모리', 'PostgreSQL']) test(`다시 보기 (${kind}): 완주의 기록을 그대로 돌려주고, 그 기록은 같은 결과로 되살아난다. 못 깬 판 · 뺀 사람의 판 · 모르는 판은 null 이다`, { skip: kind === 'PostgreSQL' && skip }, async () => {
  const db = kind === '메모리' ? null : await schema(), st = db ? new PostgresStore(db.url) : new MemoryStore(), w = win(303), hide = async (h: 'name' | 'all' | null) => { if (db) await db.raw.query('UPDATE players SET hidden = $1', [h]); else (st as MemoryStore).hide('P', h); };
  try {
    assert.equal(await st.film('a'), null); await st.claim(run('a', { seed: w.seed })); assert.equal(await st.film('a'), null, '찜만 한 판'); await st.complete('a', w.result, w.log, 'P');
    const f = (await st.film('a'))!; assert.deepEqual(f, { seed: w.seed, record: w.result.record, log: w.log }); assert.deepEqual(replay(f.seed, f.log), w.result);
    await hide('name'); assert.ok(await st.film('a')); await hide('all'); assert.equal(await st.film('a'), null); await hide(null); assert.ok(await st.film('a'));
    await st.claim(run('b')); await st.complete('b', result({ won: false }), w.log, 'P'); await st.claim(run('c')); await st.complete('c', result({}), null, 'P'); await st.claim(run('d')); await st.complete('d', result({}), w.log, null);
    assert.equal(await st.film('b'), null, '끝까지 깨지 못한 판'); assert.equal(await st.film('c'), null, '기록이 없는 완주'); assert.ok(await st.film('d'), '임자가 없는 판을 가리는 것은 순위(board.ts)의 일이다');
    // 받는 한도(1MB)를 꽉 채운 기록은 다시 적으면 두 배가 넘는다: 저장한 판을 못 읽는 일이 없게
    const full = { v: REPLAY_VERSION, ticks: 172_000, e: Array.from({ length: 86_000 }, () => [2, 0, 3, 4, 0] as [number, number, number, number, number]) }, rec = new Recorder(); for (const i of inputsOf(full)) rec.add(i); const long = rec.log(), size = JSON.stringify(long).length;
    assert.ok(JSON.stringify(full).length < 1024 * 1024 + 2000 && size > 2.2 * 1024 * 1024, String(size)); await st.claim(run('e')); await st.complete('e', result({}), long, 'Q'); assert.equal((await st.film('e'))?.log.e.length, long.e.length);
  } finally { await st.close(); await db?.drop(); }
});
test('PostgreSQL: 0.6.0 이 받은 대로 적은 기록에서는 아는 것만 꺼내고, 이상한 기록은 풀다가 메모리를 쓰지 않고 버린다', { skip }, async t => {
  const said = t.mock.method(console, 'error', () => {}), db = await schema(), st = new PostgresStore(db.url), w = win(12); let n = 0;
  const old = async (body: unknown) => { const rid = `o${n++}`; await st.claim(run(rid, { version: '0.6.0', seed: w.seed })); await db.raw.query(OLD.complete, [rid, 1000, true, 14, 60, 1, 200, 6000, Buffer.isBuffer(body) ? body : gzipSync(typeof body === 'string' ? body : JSON.stringify(body)), 250_000]); return st.film(rid); };
  try {
    await st.bests(REPLAY_VERSION, 1);
    const e = [...w.log.e, [1, 1, 0, 0, 0], [0, 1, 0, 0, 0]], junk = await old({ note: 'x'.repeat(1000), ticks: w.log.ticks + 500, seed: 9, name: '남이 적은 글', e, v: 3, __proto__: 1 });
    assert.deepEqual(junk, { seed: w.seed, record: 250_000, log: { v: 3, ticks: w.log.ticks + 500, e } }); assert.deepEqual(Object.keys(junk!.log), ['v', 'ticks', 'e']); assert.equal(replay(junk!.seed, junk!.log).record, w.result.record, '이긴 뒤에 붙은 입력은 결과를 바꾸지 않는다'); assert.equal(said.mock.callCount(), 0);
    for (const bad of [Buffer.from('gz'), gzipSync('{'), 'null', '[]', '{}', { ...w.log, v: 2 }, { ...w.log, ticks: 1 }, { ...w.log, e: [[1, 0, 'x', 0, 0]] }, { ...w.log, e: [[1, 0, 0, 0, 0, 7]] }]) assert.equal(await old(bad), null, JSON.stringify(bad).slice(0, 60));
    assert.equal(await old({ ...w.log, note: 'x'.repeat(1024 * 1024) }) !== null, true, '받는 한도만큼의 군더더기'); assert.equal(said.mock.callCount(), 9);
    const bomb = gzipSync(Buffer.alloc(200 * 1024 * 1024, 32)), was = process.memoryUsage().rss; assert.equal(await old(bomb), null); assert.ok(process.memoryUsage().rss - was < 100 * 1024 * 1024, '200MB 를 다 풀지 않는다');
    for (const c of said.mock.calls) assert.ok(!/JSON|note|Unexpected/.test(c.arguments.join(' ')));
  } finally { await st.close(); await db.drop(); }
});

test('PostgreSQL: 쿼리 중에 연결이 끊겨도 프로세스가 죽지 않고, 이어지면 다시 된다', { skip }, async () => {
  const db = await schema(), w = await wire(db.url), st = new PostgresStore(w.url);
  try {
    await st.claim(run('a')); await db.raw.query('BEGIN'); await db.raw.query('LOCK TABLE runs IN ACCESS EXCLUSIVE MODE');
    const p = assert.rejects(st.claim(run('b'))); await new Promise(r => setTimeout(r, 50)); w.cut(); await p; await db.raw.query('ROLLBACK');
    await assert.rejects(st.claim(run('b'))); w.join(); assert.equal(await st.claim(run('b')), true);
  } finally { await st.close(); w.close(); await db.drop(); }
});
test('PostgreSQL: 처음 쓸 때 DB 가 죽어 있었어도 이어지면 된다', { skip }, async () => {
  const db = await schema(), w = await wire(db.url), st = new PostgresStore(w.url);
  try { w.cut(); await assert.rejects(st.claim(run('a'))); w.join(); assert.equal(await st.claim(run('a')), true); } finally { await st.close(); w.close(); await db.drop(); }
});
test('PostgreSQL: DB 에 닿지 못하면 reject 한다', async () => {
  const st = new PostgresStore('postgres://nobody@127.0.0.1:1/none');
  await assert.rejects(st.claim(run('x'))); await assert.rejects(st.saved('x', null)); await assert.rejects(st.bests(REPLAY_VERSION, 1)); await assert.rejects(st.film('x')); await st.close();
});
