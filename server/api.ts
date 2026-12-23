// API: 판 시작 · 완주 확인 · 복구 순위 · 이름 · 다시 보기 · 이름 없이 세기. 주고받는 모양은 src/shared/board.ts · trail.ts 와 docs/design/leaderboard-0.7.md · replay-0.8.md · trail-0.9.md.
// 응답에 열쇠 · 해시 · 판 번호 · 시드를 넣지 않는다 (예외 둘: 판 시작의 답은 시드와 판 번호가 든 토큰을, 다시 보기의 답은 시드를 준다).
import type http from 'node:http';
import { gzipSync } from 'node:zlib';
import type { FinishBoard, NameWhy } from '../src/shared/board.ts';
import { shapeName } from '../src/shared/names.ts';
import { REPLAY_VERSION } from '../src/shared/replay.ts';
import { OPENS, readTrail } from '../src/shared/trail.ts';
import { BoardCache, playerId, within } from './board.ts';
import { badName, NAME_ERRORS } from './names.ts';
import { finishRun, issueRun, precheckToken, savedRun, type Finished } from './runs.ts';
import { addressGroup, clientIp, originAllowed, TokenBucket, uncounted } from './security.ts';
import type { RunStore } from './store.ts';
import { TrailBox } from './trail.ts';

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:",
};
/** 기록 크기 한도: 2시간 판도 넉넉히 들어가는 크기 (10분 판 ≈ 30~50KB) */
const MAX_BODY = 1024 * 1024, MAX_NAME_BODY = 1024, MAX_TRAIL_BODY = 2048;
/** 지금 받고 있는 본문을 모두 더한 한도: 여러 주소가 큰 본문을 붙들고 있어도 512MB 를 넘지 않게. 개수로 막지 않는다 (몇 글자만 보내고 붙드는 주소 몇십 개로 모두의 올리기가 막힌다) */
const MAX_HELD = 32 * 1024 * 1024;
/** 검증을 기다릴 수 있는 수. 넘치면 잠시 뒤에 다시 올려 달라고 한다 (기다리는 기록이 메모리를 쓰므로) */
const MAX_WAITING = 4;
/** 순위를 기다리는 시간: 순위 창과 세기의 표 (화면은 15초를 기다린다) · 완주 확인의 답 (저장은 끝났는데 화면이 25초를 넘겨 실패로 알지 않게) · 이름을 적은 뒤 */
const WAIT = { board: 8000, finish: 2000, name: 4000 };

/** zip: 압축해서 보낸다 (받는 쪽이 풀 수 있는지는 부르는 쪽이 본다). 가볍게 누른다: 보통 판은 0.5KB 커질 뿐이고, 1MB 를 꽉 채운 판에 서버가 멈추는 시간이 반이 된다 (0.1 CPU 에서 1초 → 0.5초) */
export function json(res: http.ServerResponse, status: number, body: unknown, zip = false) {
  const text = JSON.stringify(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(zip ? { 'Content-Encoding': 'gzip' } : {}) });
  res.end(zip ? gzipSync(text, { level: 3 }) : text);
}

type Body = { ok: true; text: string } | { ok: false; why: 'slow' | 'big' | 'bad' };
let held = 0;
/** 본문을 읽는다. 크거나 느리면 그만 모으고 나머지는 흘려보낸다. 해석은 하지 않는다: 큰 글을 한꺼번에 해석하느라 서버가 멈추지 않게, 차례가 온 것만 한다 */
function readBody(req: http.IncomingMessage, max: number, ms: number, maxHeld: number): Promise<Body> {
  return new Promise(ok => {
    // 조각을 모아 두지 않고 하나로 옮겨 적는다: 1바이트씩 백만 조각으로 보내면 글은 1MB 인데 조각의 껍데기가 400MB 를 쓴다
    let size = 0, buf = Buffer.alloc(0);
    const done = (b: Body) => { held -= size; clearTimeout(timer); req.off('data', onData).off('end', onEnd).off('close', onClose); req.resume(); ok(b); };
    const onData = (c: Buffer) => { size += c.length; held += c.length; if (size > max) done({ ok: false, why: 'big' }); else if (held > maxHeld) done({ ok: false, why: 'slow' });
      else { if (size > buf.length) { const b = Buffer.allocUnsafe(Math.min(max, Math.max(size, buf.length * 2, 4096))); buf.copy(b, 0, 0, size - c.length); buf = b; } c.copy(buf, size - c.length); } };
    const onEnd = () => done({ ok: true, text: buf.toString('utf8', 0, size) });
    const onClose = () => done({ ok: false, why: 'bad' }), timer = setTimeout(() => done({ ok: false, why: 'slow' }), ms);
    if (req.destroyed) return onClose(); // 앞의 일을 기다리는 동안 이미 끊겼다
    req.on('data', onData).on('end', onEnd).on('close', onClose);
  });
}

const parse = (t: string): unknown => { try { return JSON.parse(t); } catch { return undefined; } };

/** bodyMs: 본문을 다 보낼 때까지 기다리는 시간 · maxHeld: 한꺼번에 받고 있는 본문의 합 · filmMs: 다시 보기의 판을 찾는 시간 (모두 시험에서만 바꾼다) · trails: 세기를 모으는 상자 (서버가 꺼질 때 적으려고 밖에서 준다) */
export function makeApi(store: RunStore, { bodyMs = 20_000, maxHeld = MAX_HELD, filmMs = WAIT.board, trails = new TrailBox(store) }: { bodyMs?: number; maxHeld?: number; filmMs?: number; trails?: TrailBox } = {}) {
  const board = new BoardCache(store);
  /** 주소마다의 요청 제한: 판 시작 분당 20번, 검증 분당 10번 남짓, 순위 초당 1번, 이름 분당 5번, 다시 보기 분당 10번, 세기 분당 30번 (방마다 · 쓰러질 때마다 온다). sending: 지금 기록을 올리는 중 */
  const buckets = new Map<string, { start: TokenBucket; finish: TokenBucket; board: TokenBucket; name: TokenBucket; film: TokenBucket; trail: TokenBucket; sending: boolean; at: number }>();
  const bucket = (ip: string) => {
    let b = buckets.get(ip);
    if (!b) { b = { start: new TokenBucket(10, 20 / 60), finish: new TokenBucket(5, 10 / 60), board: new TokenBucket(20, 1), name: new TokenBucket(5, 5 / 60), film: new TokenBucket(10, 10 / 60), trail: new TokenBucket(30, 30 / 60), sending: false, at: 0 }; buckets.set(ip, b); }
    b.at = Date.now();
    return b;
  };
  setInterval(() => { const cut = Date.now() - 10 * 60 * 1000; for (const [k, v] of buckets) if (v.at < cut) buckets.delete(k); }, 60_000).unref();
  setInterval(() => trails.tick(), 60_000).unref();
  /** 검증(다시 돌리기)은 CPU 를 쓰므로 한 번에 하나씩 */
  let verifying: Promise<unknown> = Promise.resolve(), waiting = 0;

  async function answer(res: http.ServerResponse, r: Finished, player: string | null) {
    if (r.changed) board.touch();
    let b: FinishBoard = null;
    // 낡은 사본이면 넣지 않는다: 방금 판이 빠진 순위를 이번 순위라고 하지 않게. 화면은 null 이면 순위를 따로 묻는다
    if (r.saved && player) try { const { r: k, fresh } = await board.read(WAIT.finish); b = fresh ? k.brief(player) : null; } catch { /* 저장은 됐다 */ }
    json(res, 200, { ok: true, saved: r.saved, ...r.result, board: b });
  }

  async function finish(req: http.IncomingMessage, res: http.ServerResponse, b: ReturnType<typeof bucket>) {
    const no = (status: number, error: string) => { req.resume(); json(res, status, { ok: false, error }); };
    // 토큰은 헤더로 받아 본문을 읽기 전에 확인한다
    const token = req.headers['x-run-token'], player = playerId(req.headers['x-player']), pre = precheckToken(token);
    if (!pre.ok) return no(pre.status, pre.error);
    if (b.sending) return no(429, '앞서 올린 기록을 아직 확인하고 있어요. 잠시 뒤에 다시 올려 주세요');
    b.sending = true;
    try {
      let db = true, r: Finished | null = null;
      try { r = await savedRun(store, token, player); } catch (e) { db = false; console.error('[db] 끝난 판인지 보지 못했어요', (e as Error).message); }
      if (r) { req.resume(); return await answer(res, r, player); }
      const body = await readBody(req, MAX_BODY, bodyMs, maxHeld);
      // 느린 것은 거절이 아니다(503): 거절이면 화면이 기록을 버린다
      if (!body.ok) return body.why === 'slow' ? no(503, '기록을 제때 받지 못했어요. 잠시 뒤에 다시 올려 주세요') : no(400, body.why === 'big' ? '기록이 너무 커요' : '기록을 읽지 못했어요');
      // 자리는 본문을 다 받은 뒤에 센다: 천천히 보내는 요청이 자리를 붙들지 못하게
      if (waiting >= MAX_WAITING) return no(503, '검증할 기록이 많아요. 잠시 뒤에 다시 올려 주세요');
      waiting++;
      const job = verifying.then(() => finishRun(store, token, (parse(body.text) as { log?: unknown } | null | undefined)?.log, { player, db })).finally(() => { waiting--; });
      verifying = job.catch(() => undefined);
      const f = await job;
      return f.ok ? await answer(res, f, player) : no(f.status, f.error);
    } catch (e) { console.error('[api] 검증', (e as Error).message); return no(500, '검증 중 문제가 생겼어요'); } finally { b.sending = false; }
  }

  /** 한 사람의 이름은 보낸 차례대로 적는다: DB 가 느릴 때 화면이 포기한 앞의 이름이 늦게 적혀 새 이름을 덮지 않게 */
  const naming = new Map<string, Promise<unknown>>();
  function inTurn<T>(player: string, job: () => Promise<T>): Promise<T> {
    const r = (naming.get(player) ?? Promise.resolve()).then(job), tail = r.then(() => undefined, () => undefined).then(() => { if (naming.get(player) === tail) naming.delete(player); });
    naming.set(player, tail); return r;
  }

  async function rename(req: http.IncomingMessage, res: http.ServerResponse, b: ReturnType<typeof bucket>) {
    const no = (why: NameWhy) => json(res, why === 'none' ? 409 : 400, { error: NAME_ERRORS[why], why });
    const player = playerId(req.headers['x-player']), body = await readBody(req, MAX_NAME_BODY, bodyMs, maxHeld), j = body.ok ? parse(body.text) as { name?: unknown } | null | undefined : undefined; if (j === undefined) return json(res, 400, { error: '이름을 읽지 못했어요' });
    const raw = j?.name, n = raw === null ? { ok: true as const, name: null } : shapeName(raw); if (!n.ok) return no(n.why);
    if (!b.name.take()) return json(res, 429, { error: '너무 자주 바꿨어요. 잠시 뒤에 다시 해 주세요' });
    if (n.name !== null && badName(n.name)) return no('bad');
    if (!player) return n.name === null ? json(res, 200, { me: null }) : no('none');
    try {
      // 늦게라도 적히면 사본에 알린다. 화면은 503 이면 같은 이름을 다시 보낸다 (여러 번 보내도 같다)
      if (await within(inTurn(player, () => store.rename(player, n.name, REPLAY_VERSION)).then(p => { if (p) board.named(player, p); return p; }), WAIT.board) === false) return no('none');
      const { r, fresh } = await board.read(WAIT.name); if (!fresh) throw new Error('적은 뒤의 순위를 읽지 못했어요');
      return json(res, 200, { me: r.me(player) });
    } catch (e) { console.error('[api] 이름', (e as Error).message); return json(res, 503, { error: '이름을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요' }); }
  }

  /**
   * 순위에 오른 판의 기록. 지금 순위에 있는 판인지는 사본에서 보고(남이 볼 수 없는 판은 모르는 판과 같은 답을 준다), 기록은 그 판 하나만 DB 에서 읽는다.
   * 순위에서 뺀 사람은 DB 도 함께 본다: SQL 로 뺀 것은 사본에 늦게 닿는다
   */
  async function film(req: http.IncomingMessage, res: http.ServerResponse) {
    const id = new URL(req.url!, 'http://x').searchParams.get('id') ?? '', player = playerId(req.headers['x-player']);
    const find = async () => {
      if (!/^[A-Za-z0-9_-]{16}$/.test(id)) return null;
      const { r, fresh } = await board.read(filmMs), b = r.film(id, player);
      if (b) { const f = await store.film(b.rid); if (!f) board.touch(); return f; } // 사본에는 있는데 줄 수 없다 = 그사이 뺐다: 화면이 곧바로 다시 가져가는 순위에서도 없어지게
      // 방금 올라온 판일 수 있다: 낡은 사본만 보고 없는 판이라고 하지 않는다
      if (!fresh) throw new Error('낡은 순위에는 없는 판이에요'); return null;
    };
    try { const f = await within(find(), filmMs); return f ? json(res, 200, f, /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) : json(res, 404, { error: '지금은 다시 볼 수 없는 판이에요' }); }
    catch (e) { console.error('[api] 다시 보기', (e as Error).message); return json(res, 503, { error: '판을 불러오지 못했어요. 잠시 뒤에 다시 해 주세요' }); }
  }

  /**
   * 이름 없이 세기: 상자에 넣고 바로 답한다 (DB 를 기다리지 않는다. 204 는 '받았다'이지 '적었다'가 아니다).
   * X-Player 와 X-Run-Token 은 붙어 와도 보지 않는다: 누구의 어느 판인지 서버도 모르게. 받은 글은 로그에 남기지 않는다
   */
  async function trail(req: http.IncomingMessage, res: http.ServerResponse) {
    const ok = () => { res.writeHead(204, { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' }); res.end(); }; if (uncounted(req)) { req.resume(); return ok(); }
    const body = await readBody(req, MAX_TRAIL_BODY, bodyMs, maxHeld), t = body.ok ? readTrail(parse(body.text)) : null; if (!t) return json(res, 400, { error: '읽을 수 없는 소식이에요' });
    trails.add(t); ok();
  }
  /** 게임을 연 횟수 (/healthz?on=…). 모르는 말 · 추적 거부 · 넘친 것은 조용히 세지 않는다 */
  function opened(req: http.IncomingMessage, on: string | null) {
    const kind = OPENS.find(k => k === on); if (kind && req.method === 'GET' && !uncounted(req) && bucket(addressGroup(clientIp(req))).trail.take()) trails.open(kind);
  }

  async function handle(req: http.IncomingMessage, res: http.ServerResponse, pathname: string): Promise<void> {
    const b = bucket(addressGroup(clientIp(req)));
    if (pathname === '/api/board') { // 누구나 보는 것이라 Origin 을 보지 않는다 (originAllowed 의 설명)
      if (req.method !== 'GET') return json(res, 405, { error: 'GET 만 받아요' });
      if (!b.board.take()) return json(res, 429, { error: '잠시 뒤에 다시 열어 주세요' });
      try { return json(res, 200, (await board.read(WAIT.board)).r.view(playerId(req.headers['x-player']))); }
      catch { return json(res, 503, { error: '순위를 아직 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요' }); }
    }
    if (pathname === '/api/board/film') { // 여기도 Origin 을 보지 않는다. 다른 사이트의 화면은 답을 읽지 못한다 (허락하는 헤더가 없다)
      if (req.method !== 'GET') return json(res, 405, { error: 'GET 만 받아요' });
      return b.film.take() ? film(req, res) : json(res, 429, { error: '잠시 뒤에 다시 열어 주세요' });
    }
    if (pathname === '/api/trails') { // 만드는 사람이 읽는 표. 게임 화면은 쓰지 않는다. 적은 수는 감춰 준다 (trail.ts 의 table)
      if (req.method !== 'GET') return json(res, 405, { error: 'GET 만 받아요' });
      if (!b.board.take()) return json(res, 429, { error: '잠시 뒤에 다시 열어 주세요' });
      try { return json(res, 200, await trails.read(WAIT.board)); } catch { return json(res, 503, { error: '아직 세지 못했어요. 잠시 뒤에 다시 열어 주세요' }); }
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST 만 받아요' });
    if (!originAllowed(req)) return json(res, 403, { error: '다른 사이트에서 온 요청이에요' });
    if (pathname === '/api/run/start') return b.start.take() ? json(res, 200, issueRun()) : json(res, 429, { error: '잠시 뒤에 다시 시작해 주세요' });
    if (pathname === '/api/run/finish') return b.finish.take() ? finish(req, res, b) : json(res, 429, { ok: false, error: '잠시 뒤에 다시 올려 주세요' });
    if (pathname === '/api/board/name') return rename(req, res, b);
    if (pathname === '/api/run/trail') return b.trail.take() ? trail(req, res) : json(res, 429, { error: '잠시 뒤에 다시 보내 주세요' });
    return json(res, 404, { error: '없는 API 예요' });
  }
  return Object.assign(handle, { opened });
}
