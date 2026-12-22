// 서버와 이야기하기: 깨어 있는지 보기 · 판 시작 · 기록 올리기(다시 시도 포함).
import type { ReplayLog } from '../../shared/replay.ts';
import { APP_VERSION } from '../../shared/releases.ts';

export type ServerState = 'ready' | 'waking' | 'offline';
/** 무료 서버는 쉬다가 깨어나는 데 1분쯤 걸린다. 화면이 뜨자마자 한 번 불러 미리 깨운다 */
export async function wake(on: (s: ServerState) => void): Promise<void> {
  on('waking');
  try {
    const r = await fetch('/healthz', { signal: AbortSignal.timeout(75_000) }), ok = r.ok && (r.headers.get('content-type') ?? '').includes('json');
    on(ok ? 'ready' : 'offline');
  } catch { on('offline'); }
}

export type Start = { kind: 'ok'; token: string; seed: number; /** 토큰을 받은 때 */ at: number } | { kind: 'old' } | { kind: 'offline' };
/** 서버가 시드를 정하고 서명한 판 토큰을 준다. 받지 못해도 플레이는 할 수 있다 (기록만 남지 않는다) */
export async function startRun(signal: AbortSignal): Promise<Start> {
  try {
    const r = await fetch('/api/run/start', { method: 'POST', signal });
    if (!r.ok) return { kind: 'offline' };
    const j = await r.json() as { token?: unknown; seed?: unknown; version?: unknown };
    // 서버가 새 버전이면 이 화면(옛 버전)으로 한 판은 확인받을 수 없다: 새로고침을 권한다
    if (typeof j.version === 'string' && j.version !== APP_VERSION) return { kind: 'old' };
    if (typeof j.token === 'string' && Number.isInteger(j.seed)) return { kind: 'ok', token: j.token, seed: j.seed as number, at: Date.now() };
  } catch { /* 서버 없이 */ }
  return { kind: 'offline' };
}

export interface Verified { won: boolean; record: number; kills: number; deaths: number; time: number; score: number; saved: boolean }
export type Upload = { kind: 'ok'; result: Verified } | { kind: 'dup' } | { kind: 'retry'; why: string } | { kind: 'refused'; why: string };
/** 서버의 답 → 다음에 할 일. 429 · 503 은 잠시 뒤 다시, 그 밖의 4xx 는 다시 보내도 같다. resent = 다시 보낸 것인가 (먼저 보낸 것이 도착해 있었을 수 있다) */
export function outcome(status: number, body: unknown, resent: boolean): Upload {
  const j = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>, why = typeof j.error === 'string' ? j.error.slice(0, 80) : `서버 응답 ${status}`;
  if (status === 200 && j.ok === true && typeof j.record === 'number') {
    const n = (k: string) => (typeof j[k] === 'number' ? (j[k] as number) : 0);
    return { kind: 'ok', result: { won: j.won === true, record: j.record, kills: n('kills'), deaths: n('deaths'), time: n('time'), score: n('score'), saved: j.saved !== false } };
  }
  if (status === 409 && resent && why.includes('이미')) return { kind: 'dup' };
  return status === 429 || status >= 500 || status === 0 ? { kind: 'retry', why } : { kind: 'refused', why };
}
async function once(token: string, log: ReplayLog, resent: boolean): Promise<Upload> {
  try {
    const r = await fetch(
      '/api/run/finish',
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Run-Token': token }, body: JSON.stringify({ log }), signal: AbortSignal.timeout(25_000) }
    );
    let j: unknown = null; try { j = await r.json(); } catch { /* 글이 아닌 답 */ }
    return outcome(r.status, j, resent);
  } catch { return { kind: 'retry', why: '서버에 닿지 못했어요' }; }
}
/** 올리고, 안 되면 2 · 6 · 15초 뒤에 다시 올린다. 그래도 안 되면 retry 를 돌려준다 (단추로 다시 올린다) */
export async function upload(token: string, log: ReplayLog, resent = false, waits: readonly number[] = [2000, 6000, 15000]): Promise<Upload> {
  let r = await once(token, log, resent);
  for (const ms of waits) { if (r.kind !== 'retry') break; await new Promise(f => setTimeout(f, ms)); r = await once(token, log, true); }
  return r;
}
