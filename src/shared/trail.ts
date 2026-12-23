// 이름 없이 세기: 화면이 보내고 서버가 받는 자국 하나의 모양. 정한 것과 까닭은 docs/design/trail-0.9.md.
// 화면이 보낸 값이라 어림으로만 쓴다: 기록 · 순위 · 게임 화면에 넣지 않는다.
import { ROOMS } from './level.ts';
import { REPLAY_VERSION } from './replay.ts';

/** 판이 닿은 자리: 시작을 누름 · 장전 연습 · 첫 장면과 서버 기다림. 0 부터는 방 번호, 방의 수와 같으면 끝까지 깸 */
export const AT = { pressed: -3, practice: -2, intro: -1, won: ROOMS.length } as const;
/** 한 방에서 [걸린 초, 쓰러진 횟수, 주운 탄창 수] */
export type RoomTrail = [secs: number, falls: number, picks: number];
/** first: 이 브라우저에서 처음 하는 판인가 (첫 방에 든 적이 없다) · rec: 판 토큰이 있는가 · ticks: 판이 나아간 틱 */
export interface Trail { id: string; v: number; app: string; first: boolean; rec: boolean; at: number; ticks: number; rooms: RoomTrail[] }
/** 게임을 연 화면: 보통 · 작은 화면 안내 · 3D 를 못 켬 */
export const OPENS = ['play', 'small', 'nogl'] as const;
export type Open = (typeof OPENS)[number];

/** 세기 시작한 규칙 번호 */
const FIRST_RULES = 3, MAX_SECS = 7200, MAX_COUNT = 999;
const int = (x: unknown, from: number, to: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= from && x <= to;

/** 받은 것이 자국의 모양이면 돌려준다. 너무 큰 수는 거절하지 않고 자른다 (한 칸 때문에 그 판을 잃지 않게) */
export function readTrail(x: unknown): Trail | null {
  if (!x || typeof x !== 'object') return null; const t = x as Record<string, unknown>, { id, v, app, first, rec, at, ticks, rooms } = t;
  if (typeof id !== 'string' || !/^[\w-]{16}$/.test(id) || !int(v, FIRST_RULES, REPLAY_VERSION) || typeof app !== 'string' || !/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(app)) return null;
  if (typeof first !== 'boolean' || typeof rec !== 'boolean' || !int(at, AT.pressed, AT.won) || !int(ticks, 0, 2 ** 31 - 1)) return null;
  if (!Array.isArray(rooms) || rooms.length !== Math.max(0, Math.min(at + 1, ROOMS.length))) return null;
  const out: RoomTrail[] = [];
  for (const r of rooms) {
    if (!Array.isArray(r) || r.length !== 3 || !r.every(n => int(n, 0, 2 ** 31 - 1))) return null;
    out.push([Math.min(r[0], MAX_SECS), Math.min(r[1], MAX_COUNT), Math.min(r[2], MAX_COUNT)]);
  }
  return { id, v, app, first, rec, at, ticks, rooms: out };
}
