// 서버와 이야기하기: 깨어 있는지 보기 · 판 시작 · 기록 올리기(다시 시도 포함). 순위와 이름은 ranks.ts.
import type { BoardMe, FinishBoard } from '../../shared/board.ts';
import type { ReplayLog } from '../../shared/replay.ts';
import { APP_VERSION } from '../../shared/releases.ts';
import type { Open } from '../../shared/trail.ts';
import { player } from './store.ts';

export type ServerState = 'ready' | 'waking' | 'offline';
/** 서버가 깨어 있는가: 마지막으로 두드린 것의 답 */
let up: Promise<boolean> = Promise.resolve(false);
/** 이미 보낸 wake() 가 끝날 때까지 기다린다 (새로 깨우지 않는다). 깨어 있으면 바로 true */
export const serverUp = (): Promise<boolean> => up;
/** 우리 서버가 마지막으로 대답한 때 (아직 없으면 0) · 지금 깨우고 있는가 */
let heard = 0, waking = false;
/** 우리 서버가 대답했다 */
export const alive = () => { heard = Date.now(); up = Promise.resolve(true); };
/** 마지막 대답이 오래되어 서버가 다시 잠들었을 수 있는가. 무료 서버는 15분 동안 접속이 없으면 잠든다 */
export const dozing = (now = Date.now()) => !waking && heard > 0 && now - heard > 14 * 60_000;
/** 무료 서버는 쉬다가 깨어나는 데 1분쯤 걸린다. 화면이 뜨자마자, 그리고 완주가 가까워지면 미리 깨운다. open = 게임을 연 횟수에 더할 것 (처음 두드릴 때 한 번. trail.ts 의 opened) */
export function wake(on: (s: ServerState) => void, open?: Open): Promise<boolean> {
  waking = true; on('waking'); return up = knock(open).then(ok => { waking = false; if (ok) heard = Date.now(); on(ok ? 'ready' : 'offline'); return ok; });
}
export async function knock(open?: Open): Promise<boolean> {
  try { const r = await fetch(open ? `/healthz?on=${open}` : '/healthz', { signal: AbortSignal.timeout(75_000) }); return r.ok && (r.headers.get('content-type') ?? '').includes('json'); } catch { return false; }
}

export type Start = { kind: 'ok'; token: string; seed: number; /** 토큰을 받은 때 */ at: number } | { kind: 'old' } | { kind: 'offline' };
/** 서버가 시드를 정하고 서명한 판 토큰을 준다. 받지 못해도 플레이는 할 수 있다 (기록만 남지 않는다) */
export async function startRun(signal: AbortSignal): Promise<Start> {
  try {
    const r = await fetch('/api/run/start', { method: 'POST', signal });
    if (!r.ok) return { kind: 'offline' };
    const j = await r.json() as { token?: unknown; seed?: unknown; version?: unknown };
    // 서버가 새 버전이면 이 화면(옛 버전)의 규칙이 다를 수 있다: 새로고침을 권한다
    if (typeof j.version === 'string' && j.version !== APP_VERSION) return { kind: 'old' };
    if (typeof j.token === 'string' && Number.isInteger(j.seed)) { alive(); return { kind: 'ok', token: j.token, seed: j.seed as number, at: Date.now() }; }
  } catch { /* 서버 없이 */ }
  return { kind: 'offline' };
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
export function isMe(x: unknown): x is BoardMe { const m = x as BoardMe | null; return !!m && num(m.record) && (m.place === null || num(m.place)) && (m.name === null || typeof m.name === 'string'); }

/** saved = DB 에 저장까지 됐는가. board = 내 자리 (못 셌거나 저장하지 못했으면 null) */
export interface Verified { won: boolean; record: number; kills: number; deaths: number; time: number; score: number; saved: boolean; board: FinishBoard }
export type Upload = { kind: 'ok'; result: Verified } | { kind: 'dup' } | { kind: 'retry'; why: string } | { kind: 'refused'; why: string };
/**
 * 서버의 답 → 다음에 할 일. 거절은 우리 서버의 JSON({ ok: false, error: 글 })인 4xx 뿐이다: 앞단(Render)의 404 · HTML 을 거절로 읽으면 멀쩡한 기록을 지운다.
 * 429 와 408 은 우리 서버가 말해도 '잠시 뒤 다시'다. '업데이트됐어요'(409)도 그렇다: 서버를 0.6.0 으로 되돌린 동안의 답이고, 다시 앞으로 가면 받는다. resent = 다시 보낸 것인가 (0.6.0 서버는 먼저 도착한 판에 409 '이미'를 준다)
 */
export function outcome(status: number, body: unknown, resent: boolean): Upload {
  const j = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>, ours = j.ok === false && typeof j.error === 'string';
  if (status === 200 && j.ok === true && num(j.record)) {
    const n = (k: string) => (num(j[k]) ? j[k] as number : 0), b = j.board as FinishBoard | undefined;
    return { kind: 'ok', result: { won: j.won === true, record: j.record, kills: n('kills'), deaths: n('deaths'), time: n('time'), score: n('score'), saved: j.saved !== false,
      board: b && num(b.total) && isMe(b.me) ? { me: b.me, total: b.total } : null } };
  }
  const why = ours ? (j.error as string).slice(0, 80) : `서버 응답 ${status}`;
  if (!ours || status < 400 || status >= 500 || status === 429 || status === 408 || (status === 409 && why.includes('업데이트'))) return { kind: 'retry', why };
  return status === 409 && resent && why.includes('이미') ? { kind: 'dup' } : { kind: 'refused', why };
}
async function once(token: string, log: ReplayLog, resent: boolean): Promise<Upload> {
  try {
    const r = await fetch('/api/run/finish', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Run-Token': token, 'X-Player': player(token)! }, body: JSON.stringify({ log }), signal: AbortSignal.timeout(25_000)
    });
    let j: unknown = null; try { j = await r.json(); } catch { /* 글이 아닌 답 */ }
    return outcome(r.status, j, resent);
  } catch { return { kind: 'retry', why: '서버에 닿지 못했어요' }; }
}
/** 다시 올리는 사이(ms): 자던 서버가 깨어나는 1분을 넘긴다 */
const WAITS = [2000, 6000, 15_000, 30_000, 60_000] as const;
/** 올리고, 안 되면(닿지 않음 · 바쁨 · 아직 확인하는 중) 쉬었다가 다시 올린다. 그래도 안 되면 retry 를 돌려준다 */
export async function upload(token: string, log: ReplayLog, resent = false, waits: readonly number[] = WAITS): Promise<Upload> {
  let r = await once(token, log, resent);
  for (const ms of waits) { if (r.kind !== 'retry') break; await new Promise(f => setTimeout(f, ms)); r = await once(token, log, true); }
  if (r.kind !== 'retry') alive(); return r;
}
