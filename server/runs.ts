// 판 토큰과 기록 검증.
// - 시작: 서버가 시드를 정하고, {판 번호, 시드, 시작 시각} 에 서명한 토큰을 준다 (화면이 시드를 바꿔 치지 못하게)
// - 끝: 화면이 토큰과 입력 기록을 보내면, 서버가 같은 시드로 처음부터 다시 돌려 점수를 직접 계산한다.
//   화면이 보낸 점수는 믿지 않는다. 기록을 조작하면 결과가 달라질 뿐이다.
// - 다시 올리기: 저장까지 끝난 판이면 저장된 결과를 그대로 준다. 저장하지 못한 판은 몇 번이고 다시 올릴 수 있다
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { checkLog, ReplayCursor, REPLAY_VERSION, type ReplayLog, type RunResult } from '../src/shared/replay.ts';
import { APP_VERSION } from '../src/shared/releases.ts';
import type { RunStore } from './store.ts';
import { TICK } from '../src/shared/game.ts';

/** 서명 키. SESSION_SECRET 이 없으면 서버가 뜰 때마다 새로 만든다 (그러면 재시작 전에 시작한 판은 검증할 수 없다) */
const SECRET = process.env.SESSION_SECRET?.trim() || randomBytes(32).toString('hex');
/**
 * 토큰 유효 시간 (판을 시작한 때부터): 하루. 쉬었다가 다음 날 이어서 해도 기록이 남는다.
 * 길어도 안전하다: 같은 판을 두 번 올리는 것은 판 번호(claim)가, 지나치게 긴 판은 틱 수 검사가 막는다. 화면의 기한(session.ts · ui/store.ts)은 이보다 짧아야 한다
 */
export const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/** ver: 판을 시작한 게임 버전 (DB 에 적는다. 다시 돌릴 수 있는가는 앱 버전이 아니라 기록의 규칙 번호로 본다: checkLog) */
interface TokenBody { rid: string; seed: number; iat: number; ver?: string }

const sign = (data: string) => createHmac('sha256', SECRET).update(data).digest('base64url');

/** 시험용: ver 를 null 로 주면 버전 없는 토큰 (0.4 까지의 서버가 준 것과 같은 모양), seed 를 주면 그 시드의 판 */
export function issueRun(now = Date.now(), ver: string | null = APP_VERSION, seed = randomInt(2 ** 31)): { token: string; seed: number; version: string } {
  const body: TokenBody = { rid: randomBytes(9).toString('base64url'), seed, iat: now, ...(ver === null ? {} : { ver }) };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  return { token: `${data}.${sign(data)}`, seed: body.seed, version: ver ?? '' };
}

export function readToken(token: unknown): TokenBody | null {
  if (typeof token !== 'string' || token.length > 300) return null;
  const [data, mac] = token.split('.');
  if (!data || !mac) return null;
  const want = Buffer.from(sign(data)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const b = JSON.parse(Buffer.from(data, 'base64url').toString()) as TokenBody;
    if (typeof b.rid !== 'string' || !Number.isInteger(b.seed) || !Number.isInteger(b.iat)) return null;
    return b;
  } catch { return null; }
}

/** 지금 돌리는 중인 판 번호. 끝난 판인지는 DB 가 안다 (메모리 목록만 믿으면, 저장하지 못한 판을 다시 올려도 '이미 올린 판'이라고 하게 된다) */
const running = new Set<string>();

/** saved: DB 에 저장했는지 (못 했으면 false. 점수는 검증했지만 남지 않았으니 화면이 들고 있다가 다시 올린다) · changed: 순위의 사본에 이 판이 없을 수 있다 */
export interface Finished { ok: true; result: RunResult; saved: boolean; changed: boolean }
export interface Refused { ok: false; status: number; error: string }
export type FinishResult = Finished | Refused;
/** 저장된 완주면 언제나 사본을 버린다: 저장은 됐는데 답만 끊겼거나 다른 서버가 저장했으면, 이 서버의 사본에는 그 판이 없다 */
const finished = (result: RunResult): Finished => ({ ok: true, result, saved: true, changed: result.won });

/** 본문을 읽기 전에 토큰부터 확인한다 (가짜 토큰으로 큰 본문을 보내 메모리를 쓰게 하지 못하게) */
export function precheckToken(token: unknown, now = Date.now()): { ok: true } | Refused {
  const t = readToken(token);
  if (!t) return { ok: false, status: 400, error: '판 토큰이 올바르지 않아요' };
  if (now - t.iat > TOKEN_TTL_MS) return { ok: false, status: 400, error: '너무 오래된 판이에요' };
  // 버전이 없는 토큰은 0.4 까지의 서버가 준 것이라 받지 않는다. 앱 버전이 다른 것은 받는다: 그림만 바뀐 배포에 하던 판이 죽지 않게
  if (typeof t.ver !== 'string') return { ok: false, status: 409, error: '게임이 업데이트됐어요. 새로고침한 뒤 다시 해 주세요' };
  if (running.has(t.rid)) return { ok: false, status: 503, error: '아직 확인하는 중이에요. 잠시 뒤에 다시 올려 주세요' };
  return { ok: true };
}

/** 이미 끝난 판이면 저장된 결과 (본문을 읽기 전에 본다). 아니면 null. DB 에 닿지 못하면 reject */
export async function savedRun(store: RunStore, token: unknown, player: string | null = null): Promise<Finished | null> {
  const t = readToken(token), s = t && await store.saved(t.rid, player);
  return s && finished(s);
}

/** 한 번에 돌리는 틱 수. 그 사이사이에 다른 요청(화면 파일 · healthz)을 받는다 (0.1 CPU 에서 약 0.1초 분량) */
const CHUNK = 3000;
const yieldNow = () => new Promise<void>(r => setImmediate(r));

/** player: 임자 (열쇠의 해시). db: false 면 저장하지 않고 검증만 한다 (방금 DB 에 닿지 못해 또 기다릴 까닭이 없을 때) */
export async function finishRun(store: RunStore, token: unknown, log: unknown, { player = null, now = Date.now(), db = true }: { player?: string | null; now?: number; db?: boolean } = {}): Promise<FinishResult> {
  const pre = precheckToken(token, now);
  if (!pre.ok) return pre;
  const t = readToken(token)!;
  const bad = checkLog(log);
  if (bad) return { ok: false, status: 400, error: bad };
  const l = log as ReplayLog;
  // 실제 시간보다 빨리 끝낼 수는 없다 (틱은 1/30초. 일시정지한 시간은 틱에 들어가지 않으므로 기록이 더 짧을 수만 있다)
  if (l.ticks * TICK * 1000 > now - t.iat + 15_000) return { ok: false, status: 400, error: '판 길이가 실제 시간보다 길어요' };
  running.add(t.rid); // 같은 판을 동시에 여러 번 돌리지 않게
  try {
    /** 다른 요청 · 다른 서버가 먼저 끝낸 판: 저장된 것이 진짜다 */
    const first = async (): Promise<FinishResult> => { const s = await store.saved(t.rid, player); return s ? finished(s) : { ok: false, status: 409, error: '이미 올린 판이에요' }; };
    if (db) {
      try { if (!(await store.claim({ rid: t.rid, seed: t.seed, startedAt: t.iat, version: t.ver!, replayVersion: REPLAY_VERSION }))) return await first(); }
      catch (e) { db = false; console.error('[db] 판 번호를 찜하지 못했어요', (e as Error).message); }
    }
    const c = new ReplayCursor(t.seed, l);
    while (!c.run(CHUNK)) await yieldNow();
    const result = c.result();
    if (db) {
      // 받은 글이 아니라 다시 돌리며 새로 적은 기록을 남긴다. 끝까지 깨지 못한 판의 입력은 남기지 않는다
      try { return await store.complete(t.rid, result, result.won ? c.clean() : null, player) ? { ok: true, result, saved: true, changed: result.won } : await first(); }
      catch (e) { console.error('[db] 결과를 저장하지 못했어요', (e as Error).message); }
    }
    return { ok: true, result, saved: false, changed: false };
  } finally { running.delete(t.rid); }
}
