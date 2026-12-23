// 판 기록 저장소.
// - saved: 이미 끝난 판이면 저장된 결과. 다시 올린 판에 같은 답을 주고, 임자가 비어 있으면 이때 채운다
// - claim: 판 번호를 찜한다. 처음이거나 찜만 하고 끝나지 않은 판이면 true (저장하기 전에 서버가 꺼진 판도 다시 올릴 수 있게)
// - complete: 검증 결과와 입력 기록(압축)을 남긴다. 먼저 끝난 결과는 덮지 않는다. 나중에 규칙이 바뀌어도 기록으로 다시 검증할 수 있게 한다
// - bests · rename: 순위와 이름. 순위를 세는 것은 board.ts 다 (두 저장소가 같은 함수로 센다)
// - walk · sweep · trails: 이름 없이 세기 (trail.ts). 화면이 보낸 값이라 판 기록(runs)과 따로 두고 잇지 않는다
// - film: 다시 보기에 줄 판 하나. 기록은 이때만, 그 판 하나만 읽는다 (순위를 읽을 때는 건드리지 않는다: 2천 명이면 16MB 다)
// DATABASE_URL 이 있으면 PostgreSQL, 없으면 메모리(서버가 재시작되면 사라짐).
import pg from 'pg';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Film } from '../src/shared/board.ts';
import { checkLog, type ReplayLog, type RunResult } from '../src/shared/replay.ts';
import { sameKey } from '../src/shared/names.ts';
import { AT } from '../src/shared/trail.ts';
import { day } from './board.ts';
import { asks, merged, spans, type OpenRow, type TrailRow, type TrailSums } from './trail.ts';

/** version: 판을 시작한 게임 버전 */
export interface RunStart { rid: string; seed: number; startedAt: number; version: string; replayVersion: number }
/** 가림: 'name' = 이름만, 'all' = 순위에서 뺌 */
export type Hidden = 'name' | 'all' | null;
/** 한 사람의 가장 빠른 판. rid · version(시작한 버전) · player · at · nameAt 은 줄을 세우고 판을 찾는 데만 쓰고 밖으로 내보내지 않는다 */
export interface Best {
  rid: string; version: string; player: string; record: number; deaths: number; kills: number; splits: (number | null)[] | null; at: number;
  name: string | null; nameAt: number | null; hidden: Hidden;
}
/** list: 빠른 순서. before: 순위가 생기기 전에 끝낸, 임자를 모르는 판 */
export interface Bests { list: Best[]; before: { count: number; best: number } | null }

export interface RunStore {
  readonly kind: 'memory' | 'postgres';
  saved(rid: string, player: string | null): Promise<RunResult | null>;
  claim(run: RunStart): Promise<boolean>;
  /** log: 완주한 판만 (아니면 null). 돌려주는 값: 이번에 적었는가 (다른 서버가 먼저 끝냈으면 false) */
  complete(rid: string, result: RunResult, log: ReplayLog | null, player: string | null): Promise<boolean>;
  bests(rules: number, limit: number): Promise<Bests>;
  /** 되살려 볼 수 있는 완주. 모르는 판 · 순위에서 뺀 사람의 판 · 기록이 없거나 읽을 수 없는 판이면 null */
  film(rid: string): Promise<Film | null>;
  /** 이름을 적는다. null = 뺀다 (언제나 된다). 돌려주는 값: 적힌 뒤의 그 사람 (행이 없으면 null). 그 규칙의 저장된 완주가 없어 적지 못했으면 false */
  rename(player: string, name: string | null, rules: number): Promise<Person | null | false>;
  /** 모은 세기를 한꺼번에 적는다. 같은 판이면 더 나아간 소식만 남고(merged), 연 횟수는 더한다 */
  walk(trails: readonly TrailRow[], opens: readonly OpenRow[]): Promise<void>;
  /** before(날짜)보다 오래된 세기를 지운다. 판 기록이 아니라서 지워도 된다 */
  sweep(before: string): Promise<void>;
  /** 감추기 전의 셈. today: 한국 날짜 */
  trails(rules: number, today: string): Promise<TrailSums>;
  close(): Promise<void>;
}

/** 순위표가 없던 마지막 버전. 그 뒤의 임자 없는 판은 열쇠를 보내지 않은 것이지 '순위가 생기기 전'이 아니다 */
const BEFORE_BOARD = '0.6.0';

export interface Person { name: string | null; hidden: Hidden }
/** 이름을 바꾸는 규칙. moved: 이름을 적은 때를 지금으로 고친다 (같은 이름을 다시 보내면 차례를 잃지 않는다) */
function renamed(was: Person, name: string | null): Person & { moved: boolean } {
  const same = name !== null && was.name !== null && sameKey(name) === sameKey(was.name);
  // 가린 이름은 빼 달라고 해도 적어 둔다: 지우면 뺐다가 같은 이름을 바로 다시 적을 수 있다 (남에게는 어차피 보이지 않는다)
  if (was.hidden === 'name' && (name === null || same)) return { ...was, moved: false };
  return { name, hidden: was.hidden === 'name' ? null : was.hidden, moved: name !== null && !same };
}

/**
 * 푼 기록의 크기 한도. 받는 본문(1MB, api.ts)을 다시 적으면 많아야 2.5배쯤이 된다: 한 항목이 둘로 늘고 각도의 글자가 길어진다.
 * 압축은 천 배까지 불어나므로, 한도 없이 풀면 1MB 짜리 행 하나가 512MB 서버를 죽일 수 있다
 */
const MAX_LOG = 3 * 1024 * 1024;
const packLog = (log: ReplayLog) => gzipSync(Buffer.from(JSON.stringify(log)));
/** 적어 둔 글은 남이 보낸 것이다: 0.6.0 의 서버는 받은 글을 그대로 적었다. 검사하고 아는 것만 새로 담는다 */
function unpackLog(gz: Buffer): ReplayLog | null {
  let why: string | null = '풀 수 없어요'; // 오류의 글에는 기록의 조각이 들 수 있어 로그에 남기지 않는다
  try { const l = JSON.parse(gunzipSync(gz, { maxOutputLength: MAX_LOG }).toString()) as ReplayLog; why = checkLog(l); if (why === null) return { v: l.v, ticks: l.ticks, e: l.e }; } catch { /* 아래로 */ }
  console.error('[db] 적어 둔 기록을 읽지 못했어요', why); return null;
}
const asFilm = (seed: number, record: number, gz: Buffer): Film | null => { const log = unpackLog(gz); return log && { seed, record, log }; };

interface MemRun { start: RunStart; result?: RunResult; gz: Buffer | null; player: string | null; at: number }
export class MemoryStore implements RunStore {
  readonly kind = 'memory';
  private runs = new Map<string, MemRun>();
  private people = new Map<string, Person & { nameAt: number | null }>();
  constructor(private now = () => Date.now()) {}

  private person(id: string) { let p = this.people.get(id); if (!p) this.people.set(id, p = { name: null, nameAt: null, hidden: null }); return p; }
  async saved(rid: string, player: string | null) {
    const r = this.runs.get(rid); if (!r?.result) return null;
    if (r.player === null && player !== null) { r.player = player; if (r.result.won) this.person(player); }
    return r.result;
  }
  async claim(run: RunStart) {
    const r = this.runs.get(run.rid); if (r) return !r.result;
    this.runs.set(run.rid, { start: run, gz: null, player: null, at: 0 }); return true;
  }
  async complete(rid: string, result: RunResult, log: ReplayLog | null, player: string | null) {
    const r = this.runs.get(rid); if (!r || r.result) return false;
    Object.assign(r, { result, gz: log && packLog(log), player, at: this.now() }); if (result.won && player) this.person(player);
    return true;
  }
  async bests(rules: number, limit: number): Promise<Bests> {
    const m = new Map<string, Best>(), order = (a: Best, b: Best) => a.record - b.record || a.at - b.at || (a.player < b.player ? -1 : 1); let before = null as Bests['before'];
    for (const { start, result: r, player, at } of this.runs.values()) {
      if (!r?.won || start.replayVersion !== rules) continue;
      if (!player) { if (start.version === BEFORE_BOARD) before = { count: (before?.count ?? 0) + 1, best: Math.min(before?.best ?? Infinity, r.record) }; continue; }
      const { name = null, nameAt = null, hidden = null } = this.people.get(player) ?? {}, was = m.get(player);
      const b: Best = { rid: start.rid, version: start.version, player, record: r.record, deaths: r.deaths, kills: r.kills, splits: r.splits, at, name, nameAt, hidden };
      if (!was || order(b, was) < 0) m.set(player, b);
    }
    return { list: [...m.values()].sort(order).slice(0, limit), before };
  }
  async film(rid: string) {
    const r = this.runs.get(rid); if (!r?.result?.won || !r.gz || (r.player !== null && this.people.get(r.player)?.hidden === 'all')) return null;
    return asFilm(r.start.seed, r.result.record, r.gz);
  }
  async rename(player: string, name: string | null, rules: number) {
    if (name !== null && ![...this.runs.values()].some(r => r.player === player && r.result?.won && r.start.replayVersion === rules)) return false;
    const p = name === null ? this.people.get(player) : this.person(player); if (!p) return null;
    const { moved, ...next } = renamed(p, name); Object.assign(p, next, moved ? { nameAt: this.now() } : {});
    return { name: p.name, hidden: p.hidden };
  }
  private steps = new Map<string, TrailRow>(); private opened = new Map<string, OpenRow>();
  async walk(trails: readonly TrailRow[], opens: readonly OpenRow[]) {
    for (const r of trails) { const was = this.steps.get(r.id); this.steps.set(r.id, was ? merged(was, r) : r); }
    for (const o of opens) { const k = `${o.day} ${o.kind}`; this.opened.set(k, { ...o, n: o.n + (this.opened.get(k)?.n ?? 0) }); }
  }
  async sweep(before: string) { for (const m of [this.steps, this.opened]) for (const [k, r] of m) if (r.day < before) m.delete(k); }
  async trails(rules: number, today: string): Promise<TrailSums> {
    const d = spans(today), all = [...this.steps.values()].filter(t => t.v === rules), since = all.reduce<string | null>((x, t) => (x === null || t.day < x ? t.day : x), null);
    const opens = { play: 0, small: 0, nogl: 0 }; for (const o of this.opened.values()) if (o.day >= d.month) opens[o.kind] += o.n;
    const wins = [...this.runs.values()].filter(r => r.result?.won && r.start.replayVersion === rules).map(r => day(r.start.startedAt));
    const old = [...this.steps.values()].reduce((x, t) => (t.v < rules && t.day > x ? t.day : x), ''), began = [...this.opened.values()].map(o => o.day).filter(x => x >= old).reduce((x, y) => (x === null || y < x ? y : x), since);
    return {
      since, began, opens, pressed: all.filter(t => t.first && t.day >= d.month).length, asks: asks(all.filter(t => t.first && t.day <= d.settled)),
      sent: all.filter(t => t.at === AT.won && t.rec && t.day <= d.landed).length, saved: since === null ? 0 : wins.filter(x => x >= since).length,
    };
  }
  async close() {}
  /** 시험용 */
  get(rid: string) { return this.runs.get(rid); }
  /** 시험용: 운영자가 SQL 로 가리는 것과 같다 */
  hide(player: string, hidden: Hidden) { this.person(player).hidden = hidden; }
}

/*
 * PostgreSQL (Neon). Friday Deploy 의 store-postgres.ts 와 같은 원칙:
 * - 만들 때 접속하지 않는다. 테이블은 첫 사용 때 만들고, 실패하면 다음 사용 때 다시 시도한다
 *   (무료 DB 는 한동안 안 쓰면 잠들었다가 느리게 깨어난다. 그동안에도 게임 서버는 떠 있어야 한다).
 * - Neon 의 풀링 주소(PgBouncer)는 접속 매개변수 statement_timeout 을 거부하므로, 모든 작업을 트랜잭션으로 감싸
 *   그 안에서 SET LOCAL 로 시간 제한을 건다. 세션 단위 기능은 쓰지 않는다.
 * - 쿼리는 전부 매개변수로 보낸다.
 * - TLS: 주소의 sslmode=require 를 그대로 두면 pg 가 인증서 검증을 켠 채로 접속한다.
 */
const CREATE = `CREATE TABLE IF NOT EXISTS runs (
  rid            text        PRIMARY KEY,
  seed           integer     NOT NULL,
  version        text        NOT NULL,
  replay_version integer     NOT NULL,
  started_at     timestamptz NOT NULL,
  claimed_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  score          integer,
  won            boolean,
  room           integer,
  kills          integer,
  deaths         integer,
  time_s         integer,
  ticks          integer,
  log_gz         bytea
)`;
/** 그 뒤에 더한 것. 예전 행은 그대로 읽힌다 (값은 NULL). 기본값이 없어 표를 다시 쓰지 않는다 */
const MIGRATE = [
  'ALTER TABLE runs ADD COLUMN IF NOT EXISTS record_ms integer', // 0.5
  'ALTER TABLE runs ADD COLUMN IF NOT EXISTS player text', // 0.7: 임자(열쇠의 해시). NULL = 0.6.0 까지의 판, 또는 열쇠 없이 올린 판
  'ALTER TABLE runs ADD COLUMN IF NOT EXISTS splits integer[]', // 0.7: 방을 나갈 때마다의 기록 시간
  `CREATE TABLE IF NOT EXISTS players (
  id         text        PRIMARY KEY,
  name       text,
  name_at    timestamptz,
  hidden     text        CHECK (hidden IN ('name', 'all')),
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  // 0.9: 이름 없이 세기 (docs/design/trail-0.9.md). 화면이 보낸 값이라 runs 와 따로 둔다. id 는 화면이 판마다 뽑은 번호라 runs · players 와 이을 것이 없고, 날짜만 적는다
  `CREATE TABLE IF NOT EXISTS trails (
  id             text       PRIMARY KEY,
  day            date       NOT NULL,
  version        text       NOT NULL,
  replay_version integer    NOT NULL,
  at             smallint   NOT NULL,
  first          boolean    NOT NULL,
  rec            boolean    NOT NULL,
  ticks          integer    NOT NULL,
  secs           smallint[] NOT NULL,
  falls          smallint[] NOT NULL,
  picks          smallint[] NOT NULL
)`,
  'CREATE TABLE IF NOT EXISTS opens (day date NOT NULL, kind text NOT NULL, n integer NOT NULL, PRIMARY KEY (day, kind))',
];
/** 이주의 차례 잠금 번호 · 오래된 세기를 지우는 잠금 번호 (아무 수나. 바꾸지 않는다) */
const MIGRATE_LOCK = 7070001, SWEEP_LOCK = 7070002;
const BESTS = `SELECT b.*, p.name, (extract(epoch FROM p.name_at) * 1000)::float8 AS name_at, p.hidden FROM (
  SELECT DISTINCT ON (player) rid, version, player, record_ms, deaths, kills, splits, finished_at FROM runs
  WHERE replay_version = $1 AND won AND player IS NOT NULL AND record_ms IS NOT NULL ORDER BY player, record_ms, finished_at
) b LEFT JOIN players p ON p.id = b.player ORDER BY b.record_ms, b.finished_at, b.player COLLATE "C" LIMIT $2`;
const FILM = `SELECT r.seed, r.record_ms, r.log_gz FROM runs r LEFT JOIN players p ON p.id = r.player
  WHERE r.rid = $1 AND r.won AND r.log_gz IS NOT NULL AND r.record_ms IS NOT NULL AND p.hidden IS DISTINCT FROM 'all'`;

/**
 * trail.ts 의 merged 와 같은 규칙: 배포가 겹쳐 꺼지는 서버가 옛 소식을 나중에 적어도 새것을 덮지 않는다.
 * 번호 차례로 넣는다: 두 서버가 같은 판들을 서로 다른 차례로 붙들고 기다리다 멎지 않게 (OPENED 도 언제나 이 뒤에, 날짜 · 화면 차례로)
 */
const WALK = `INSERT INTO trails AS t (id, day, version, replay_version, at, first, rec, ticks, secs, falls, picks)
  SELECT id, day, app, v, at, first, rec, ticks, secs, falls, picks FROM jsonb_to_recordset($1::jsonb)
    AS x(id text, day date, app text, v integer, at smallint, first boolean, rec boolean, ticks integer, secs smallint[], falls smallint[], picks smallint[]) ORDER BY id
  ON CONFLICT (id) DO UPDATE SET rec = excluded.rec, at = excluded.at, ticks = excluded.ticks, secs = excluded.secs, falls = excluded.falls, picks = excluded.picks
  WHERE (excluded.at, excluded.ticks) > (t.at, t.ticks)`;
const OPENED = `INSERT INTO opens AS o (day, kind, n) SELECT day, kind, n FROM jsonb_to_recordset($1::jsonb) AS x(day date, kind text, n integer) ORDER BY day, kind
  ON CONFLICT (day, kind) DO UPDATE SET n = o.n + excluded.n`;
/** trail.ts 의 asks 와 같은 셈: 줄마다 바탕과 그런 판 */
const ASKS = `WITH t AS (SELECT at, coalesce(falls[at + 1], 0) AS here, falls, picks FROM trails WHERE replay_version = $1 AND first AND day <= $2::date),
  s AS (SELECT at, here, at BETWEEN 2 AND 4 AND here >= 3 AS stuck, CASE WHEN at BETWEEN 2 AND 4 AND here >= 3 THEN (SELECT sum(x) FROM unnest(picks) x) * 100 < 34 * ((SELECT sum(x) FROM unnest(falls) x) + cardinality(falls)) END AS bare FROM t)
  SELECT ARRAY[count(*), count(*) FILTER (WHERE at < 0), count(*) FILTER (WHERE at >= 0), count(*) FILTER (WHERE at IN (0, 1) AND here < 3), count(*) FILTER (WHERE at >= 2), count(*) FILTER (WHERE stuck),
    count(*) FILTER (WHERE stuck), count(*) FILTER (WHERE bare), count(*) FILTER (WHERE at >= 2), count(*) FILTER (WHERE at BETWEEN 2 AND ${AT.won - 1} AND here < 3),
    count(*) FILTER (WHERE at >= 10), count(*) FILTER (WHERE at BETWEEN 10 AND ${AT.won - 1} AND here >= 3)]::int[] AS n FROM s`;
/**
 * saved: 세기 시작한 날부터 시작해 저장된 완주. 최근 것도 센다: 시작을 누른 날과 정말 시작한 날이 달라(며칠 뒤에 와서 깸 · 자정을 걸침) 잘 저장된 완주가 이틀 동안 사라진 것처럼 보이지 않게.
 * began: 0번 줄의 4주를 세는 첫날. 첫 자국이 아니라 게임을 처음 연 날부터 센다: 아무도 시작을 누르지 않으면 자국이 없다. 옛 규칙의 때에 연 것은 뺀다 (opens 에는 규칙 번호가 없다)
 */
const AROUND = `WITH t AS (SELECT day, at, first, rec FROM trails WHERE replay_version = $1), f AS (SELECT min(day) AS day FROM t)
  SELECT (SELECT day::text FROM f) AS since, least((SELECT day FROM f), (SELECT min(day) FROM opens WHERE day >= coalesce((SELECT max(day) FROM trails WHERE replay_version < $1), '-infinity')))::text AS began, (SELECT count(*)::int FROM t WHERE first AND day >= $2::date) AS pressed, (SELECT count(*)::int FROM t WHERE at = ${AT.won} AND rec AND day <= $3::date) AS sent,
    (SELECT count(*)::int FROM runs, f WHERE won AND replay_version = $1 AND (started_at AT TIME ZONE 'Asia/Seoul')::date >= f.day) AS saved`;

export class PostgresStore implements RunStore {
  readonly kind = 'postgres';
  private pool: pg.Pool;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.pool = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 10_000, query_timeout: 15_000 });
    // 쉬고 있는 연결이 끊겨도(Neon 이 잠듦) 서버가 죽지 않게
    this.pool.on('error', err => console.error('[db] 쉬던 연결 오류', err.message));
  }

  private async tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect(); let broken = false;
    // 빌려 쓰는 동안 연결이 끊기면 pg 는 쿼리를 거절하고 'error' 도 낸다. 듣는 이가 없으면 서버가 통째로 죽는다
    const onError = () => { broken = true; }; c.on('error', onError);
    try {
      await c.query('BEGIN');
      await c.query("SET LOCAL statement_timeout = '10s'");
      const r = await fn(c);
      await c.query('COMMIT');
      return r;
    } catch (e) {
      // DB 가 답한 오류가 아니면(끊김 · 답 없음) 그 연결은 버린다: 되돌리기를 기다리느라 늦어지고, 고장 난 연결을 다음 사람이 받는다
      if (!broken && e instanceof pg.DatabaseError) await c.query('ROLLBACK').catch(onError); else broken = true;
      throw e;
    } finally { c.off('error', onError); c.release(broken); }
  }

  private ensure(): Promise<void> {
    this.ready ??= this.tx(async c => {
      // 표를 붙든 예전 서버가 있으면 오래 줄 서지 않는다 (뒤에 온 쿼리까지 모두 막힌다). 빈 DB 에 서버 둘이 함께 처음 오면 하나씩 한다
      await c.query("SET LOCAL lock_timeout = '3s'"); await c.query('SELECT pg_advisory_xact_lock($1)', [MIGRATE_LOCK]);
      await c.query(CREATE); for (const q of MIGRATE) await c.query(q);
    }).catch(e => { this.ready = null; throw e; });
    return this.ready;
  }

  async saved(rid: string, player: string | null): Promise<RunResult | null> {
    await this.ensure();
    return this.tx(async c => {
      const x = (await c.query('SELECT won, room, kills, deaths, time_s, score, ticks, record_ms, splits, player FROM runs WHERE rid = $1 AND finished_at IS NOT NULL', [rid])).rows[0];
      if (!x) return null;
      const filled = player !== null && x.player === null && (await c.query('UPDATE runs SET player = $2 WHERE rid = $1 AND player IS NULL', [rid, player])).rowCount === 1;
      if (filled && x.won) await this.join(c, player);
      return { won: x.won, room: x.room, kills: x.kills, deaths: x.deaths, time: x.time_s, score: x.score, ticks: x.ticks, record: x.record_ms, splits: x.splits ?? [] };
    });
  }
  /** 이름을 적지 않아도 사람의 행을 만든다 (이름 없는 줄도 가릴 수 있게) */
  private join(c: pg.PoolClient, player: string) { return c.query('INSERT INTO players (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [player]); }

  async claim(run: RunStart): Promise<boolean> {
    await this.ensure();
    return this.tx(async c => {
      // 끝나지 않은 행은 다시 찜한다. 처음 찜한 때(claimed_at)는 덮지 않는다
      const r = await c.query(
        `INSERT INTO runs (rid, seed, version, replay_version, started_at) VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0))
         ON CONFLICT (rid) DO UPDATE SET rid = excluded.rid WHERE runs.finished_at IS NULL`,
        [run.rid, run.seed, run.version, run.replayVersion, run.startedAt]);
      return r.rowCount === 1;
    });
  }

  async complete(rid: string, res: RunResult, log: ReplayLog | null, player: string | null): Promise<boolean> {
    await this.ensure();
    const gz = log && packLog(log);
    return this.tx(async c => {
      const r = await c.query(
        `UPDATE runs SET finished_at = now(), score = $2, won = $3, room = $4, kills = $5, deaths = $6, time_s = $7, ticks = $8, log_gz = $9, record_ms = $10, splits = $11, player = $12
         WHERE rid = $1 AND finished_at IS NULL`,
        [rid, res.score, res.won, res.room, res.kills, res.deaths, res.time, res.ticks, gz, res.record, res.splits, player]);
      if (r.rowCount !== 1) return false;
      if (res.won && player) await this.join(c, player);
      return true;
    });
  }

  async bests(rules: number, limit: number): Promise<Bests> {
    await this.ensure();
    return this.tx(async c => {
      const { rows } = await c.query(BESTS, [rules, limit]);
      const b = (await c.query('SELECT count(*)::int AS count, min(record_ms) AS best FROM runs WHERE replay_version = $1 AND won AND player IS NULL AND version = $2 AND record_ms IS NOT NULL', [rules, BEFORE_BOARD])).rows[0];
      return {
        list: rows.map(x => ({ rid: x.rid, version: x.version, player: x.player, record: x.record_ms, deaths: x.deaths, kills: x.kills, splits: x.splits, at: +x.finished_at, name: x.name, nameAt: x.name_at, hidden: x.hidden })),
        before: b.count ? { count: b.count, best: b.best } : null,
      };
    });
  }

  async film(rid: string): Promise<Film | null> {
    await this.ensure();
    const x = await this.tx(async c => (await c.query(FILM, [rid])).rows[0]);
    return x ? asFilm(x.seed, x.record_ms, x.log_gz) : null;
  }

  async rename(player: string, name: string | null, rules: number): Promise<Person | null | false> {
    await this.ensure();
    return this.tx(async c => {
      if (name !== null) {
        if (!(await c.query('SELECT 1 FROM runs WHERE player = $1 AND won AND replay_version = $2 AND record_ms IS NOT NULL LIMIT 1', [player, rules])).rowCount) return false;
        await this.join(c, player);
      }
      const was = (await c.query('SELECT name, hidden FROM players WHERE id = $1 FOR UPDATE', [player])).rows[0] as Person | undefined; if (!was) return null;
      const p = renamed(was, name);
      await c.query('UPDATE players SET name = $2, hidden = $3, name_at = CASE WHEN $4 THEN now() ELSE name_at END WHERE id = $1', [player, p.name, p.hidden, p.moved]);
      return { name: p.name, hidden: p.hidden };
    });
  }

  async walk(trails: readonly TrailRow[], opens: readonly OpenRow[]): Promise<void> {
    await this.ensure();
    const rows = trails.map(({ rooms, ...t }) => ({ ...t, secs: rooms.map(r => r[0]), falls: rooms.map(r => r[1]), picks: rooms.map(r => r[2]) }));
    await this.tx(async c => { if (rows.length) await c.query(WALK, [JSON.stringify(rows)]); if (opens.length) await c.query(OPENED, [JSON.stringify(opens)]); });
  }
  async sweep(before: string): Promise<void> {
    await this.ensure();
    await this.tx(async c => { // 두 서버가 함께 지우지 않는다: 먼저 온 쪽이 하고, 다른 쪽은 기다리지 않고 지나친다
      if ((await c.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [SWEEP_LOCK])).rows[0].ok) for (const t of ['trails', 'opens']) await c.query(`DELETE FROM ${t} WHERE day < $1::date`, [before]);
    });
  }
  async trails(rules: number, today: string): Promise<TrailSums> {
    await this.ensure(); const d = spans(today);
    return this.tx(async c => {
      const n = (await c.query(ASKS, [rules, d.settled])).rows[0].n as number[], x = (await c.query(AROUND, [rules, d.month, d.landed])).rows[0];
      const opens = { play: 0, small: 0, nogl: 0 }; for (const o of (await c.query('SELECT kind, sum(n)::float8 AS n FROM opens WHERE day >= $1::date GROUP BY kind', [d.month])).rows) if (Object.hasOwn(opens, o.kind)) opens[o.kind as keyof typeof opens] = o.n;
      return { ...x, opens, asks: Array.from({ length: n.length / 2 }, (_, i): [number, number] => [n[i * 2], n[i * 2 + 1]]) };
    });
  }

  async close() { await this.pool.end(); }
}

export function openStore(url = process.env.DATABASE_URL?.trim()): RunStore {
  if (!url) { console.warn('[db] DATABASE_URL 이 없어 판 기록을 메모리에만 둡니다 (서버가 재시작되면 사라짐)'); return new MemoryStore(); }
  return new PostgresStore(url);
}
