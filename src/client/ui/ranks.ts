// 복구 순위의 데이터: 순위 청하기 · 이름 보내기. 그리는 일은 하지 않는다 (모양은 src/shared/board.ts).
import type { Board, BoardMe, NameWhy } from '../../shared/board.ts';
import { shapeName } from '../../shared/names.ts';
import { alive, isMe } from './net.ts';
import { hasFiled, K, keep, kept, player, setFiled } from './store.ts';
export { serverUp } from './net.ts';

/** offline: 서버에 닿지 않음(우리 서버가 아닌 답도) · db: 서버는 있는데 순위를 적어 둔 곳이 대답하지 않음(503) · busy: 너무 자주 물음(429) */
export type BoardAnswer = { kind: 'ok'; board: Board } | { kind: 'offline' } | { kind: 'db' } | { kind: 'busy' };
/** 순위가 올 때마다 듣는 곳: 펴 둔 보고서의 '내 자리'가 순위 창과 다른 말을 하지 않게 */
let seen: ((b: Board) => void) | null = null;
export const onBoard = (f: (b: Board) => void) => { seen = f; };
export async function fetchBoard(): Promise<BoardAnswer> {
  try {
    const key = player(), r = await fetch('/api/board', { headers: key ? { 'X-Player': key } : {}, signal: AbortSignal.timeout(15_000) });
    if (r.status === 429) return { kind: 'busy' };
    const j = await r.json() as Partial<Board> & { error?: unknown } | null; if (!j) return { kind: 'offline' };
    if (r.status === 503 && typeof j.error === 'string') return { kind: 'db' }; // 앞단의 503(배포 · 깨는 중)은 글이 아니다: 닿지 않은 것
    if (r.status === 200 && typeof j.total === 'number' && Array.isArray(j.rows) && Array.isArray(j.near)) {
      const me = isMe(j.me) ? j.me : null, board: Board = { total: j.total, rows: j.rows, near: j.near, me, before: j.before ?? null }; alive(); if (me) setFiled(true);
      seen?.(board); return { kind: 'ok', board };
    }
  } catch { /* 아래로 */ }
  return { kind: 'offline' };
}

export interface MyName { name: string | null; /** 서버에 아직 닿지 못함 */ waiting: boolean; /** 서버가 거절한 까닭: name 은 거절된 이름이고, 순위에는 앞의 이름이 그대로 있다 */ refused: NameWhy | null }
/** 브라우저에 적어 둔 이름 */
export function myName(): MyName {
  let n: Partial<MyName> = {}; try { n = JSON.parse(kept(K.name) ?? 'null') as Partial<MyName> | null ?? {}; } catch { /* 없는 것으로 */ }
  const s = shapeName(n.name); return { name: s.ok ? s.name : null, waiting: n.waiting === true, refused: n.refused ?? null };
}
const write = (n: MyName) => keep(K.name, JSON.stringify(n));
/** 보고서의 '쓴 사람'에 찍을 이름. 거절된 이름은 찍지 않는다: 순위에 남아 있는 앞의 이름을 쓴다 (브라우저가 이름을 잊었을 때도) */
export const penName = (m: MyName, me: BoardMe | null): string | null => (m.refused || (m.name === null && !m.waiting) ? me?.name ?? null : m.name);

/** 서버에 아직 닿지 못한 것에 대해 할 말 (BOARD.note 의 이름). 뺀 것은 순위에 아직 이름이 보일 때만 말한다 */
export const unsent = (m: MyName, me: BoardMe | null): 'kept' | 'off' | null => (!m.waiting ? null : m.name !== null ? 'kept' : me?.name ? 'off' : null);

/** 이름이 서버에 닿으면 듣는 곳: 펴 둔 보고서의 '내 자리'를 새 이름으로 바꾼다 */
let heard: ((me: BoardMe) => void) | null = null;
export const onNamed = (f: (me: BoardMe) => void) => { heard = f; };

export type NameResult = { kind: 'ok'; me: BoardMe | null } | { kind: 'kept' } | { kind: 'no'; why: NameWhy } | { kind: 'busy' };
/**
 * 이름을 적는다 (null = 뺀다). 언제나 브라우저에 먼저 적고, 저장된 완주가 있으면 서버로 보낸다.
 * kept = 적어 두었고 나중에 저절로 간다. no = 못 쓰는 이름이라 앞의 것으로 되돌렸다. busy = 너무 자주 바꿨다 (적어 둔 것은 나중에 저절로 간다)
 */
export async function putName(raw: string | null): Promise<NameResult> {
  let name: string | null = null; if (raw !== null) { const s = shapeName(raw); if (!s.ok) return { kind: 'no', why: s.why }; name = s.name; }
  const was = myName(), send = hasFiled(); write({ name, waiting: send || name !== null, refused: null });
  return send ? post(name, () => was) : name === null ? { kind: 'ok', me: null } : { kind: 'kept' };
}
/**
 * 아직 서버에 닿지 못한 이름만 보낸다: 완주가 저장됐을 때, 타이틀에서 서버가 준비됐을 때.
 * 이미 닿은 이름을 다시 보내지 않는다: 운영하는 사람이 가린 이름이 되살아나지 않게
 */
export async function sendName(): Promise<void> {
  const { name, waiting } = myName(); if (waiting && hasFiled()) await post(name, refused => ({ name, waiting: false, refused }));
}

/** 이름은 한 번에 하나씩 보낸다: 먼저 보낸 것이 늦게 닿아 새 이름을 덮지 않게 */
let line: Promise<unknown> = Promise.resolve();
const post = (name: string | null, back: (why: NameWhy) => MyName): Promise<NameResult> => { const job = line.then(() => send(name, back)); line = job; return job; };
const WHY: readonly NameWhy[] = ['empty', 'long', 'chars', 'bad', 'none'];
async function send(name: string | null, back: (why: NameWhy) => MyName): Promise<NameResult> {
  const mine = () => { const n = myName(); return n.waiting && n.name === name; }, key = player();
  // 차례를 기다리는 사이에 다른 이름을 적었거나, 앞의 것이 같은 이름을 이미 보냈다
  if (!mine() || !key) { const n = myName(); return n.refused ? { kind: 'no', why: n.refused } : n.name === name && !n.waiting ? { kind: 'ok', me: null } : { kind: 'kept' }; }
  let status = 0, j: { me?: unknown; why?: unknown } = {};
  try {
    const r = await fetch('/api/board/name', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Player': key }, body: JSON.stringify({ name }), signal: AbortSignal.timeout(4000)
    }); status = r.status; j = await r.json() as typeof j | null ?? {};
  } catch { /* 닿지 않음: 적어 둔 채로 */ }
  if (status === 200 && 'me' in j) {
    alive(); if (mine()) write({ name, waiting: false, refused: null });
    const me = isMe(j.me) ? j.me : null; if (me) heard?.(me); return { kind: 'ok', me };
  }
  if (status === 429) return { kind: 'busy' };
  const why = status >= 400 && status < 500 ? WHY.find(w => w === j.why) : undefined; if (!why) return { kind: 'kept' };
  if (why === 'none') { setFiled(false); return { kind: 'kept' }; } // 저장된 완주가 아직 없다: 다음 완주 뒤에
  if (mine()) write(back(why)); return { kind: 'no', why };
}
