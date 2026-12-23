// 복구 순위: 서버와 화면이 주고받는 모양 (docs/design/leaderboard-0.7.md · replay-0.8.md).
// 열쇠 · 해시 · 판 번호는 어디에도 담지 않는다. 시드는 다시 보기의 답(Film)에만 담는다.
import type { ReplayLog } from './replay.ts';

/** 순위에 보이는 줄의 수 */
export const BOARD_TOP = 100;
/** 막의 마지막 방 번호: 막마다의 시간을 나누는 자리 */
export const ACT_END = [4, 9, 14] as const;
export type Acts = [number | null, number | null, number | null];
/** 방마다의 기록(splits)에서 막마다 걸린 시간. 비어 있는 막은 null */
export function actTimes(splits: readonly (number | null | undefined)[]): Acts {
  let from: number | null = 0; return ACT_END.map(i => { const at = splits[i] ?? null, v = at !== null && from !== null ? at - from : null; from = at; return v; }) as Acts;
}

/** 한 사람의 가장 빠른 판 */
export interface BoardRow {
  /** 나보다 빠른 줄 수 + 1. 같은 기록은 같은 순위 (1, 1, 3) */
  place: number;
  /** null = 이름을 적지 않았거나 이름이 가려짐 */
  name: string | null;
  /** 같은 이름을 나중에 적은 사람: 2, 3 … (이름 뒤에 흐린 '(2)') */
  dup?: number;
  record: number; deaths: number; kills: number;
  /** 막마다 걸린 시간(ms). 모르면 null */
  acts: Acts | null;
  /** 끝낸 날 (한국 날짜, YYYY-MM-DD). 몇 시였는지는 알려 주지 않는다 */
  day: string;
  me?: true;
  /** 다시 보기를 청할 때 쓰는 값. 없으면 볼 수 없는 판이다 (0.7.0 까지의 판은 본인에게만 붙는다) */
  film?: string;
}
/** GET /api/board/film 의 답: 그 판을 그대로 되살리는 데 필요한 것. record 는 되살린 결과와 견주는 값 */
export interface Film { seed: number; record: number; log: ReplayLog }
/**
 * 내 자리. name 은 남에게 보이는 것과 같다: 이름이 가려졌으면(hidden 'name') null 이고 dup 도 없다.
 * hidden 이 'all' 이면 순위에서 빠져 place 가 null 이다
 */
export interface BoardMe { place: number | null; record: number; name: string | null; dup?: number; hidden: null | 'name' | 'all' }
export interface Board {
  /** 순위에 있는 사람(브라우저) 수 */
  total: number;
  /** 위에서부터 BOARD_TOP 줄까지 */
  rows: BoardRow[];
  /** 내가 rows 밖이면 내 둘레의 줄(나 포함), 아니면 [] */
  near: BoardRow[];
  /** 저장된 완주가 없으면 null */
  me: BoardMe | null;
  /** 순위가 생기기 전(0.6.0)에 끝낸, 임자를 모르는 판. 없으면 null */
  before: { count: number; best: number } | null;
}
/** 완주 확인의 답에 붙는 것. 순위를 제때 세지 못했으면 null */
export type FinishBoard = { me: BoardMe; total: number } | null;
/** 이름이 안 되는 까닭. none = 저장된 완주가 아직 없음 */
export type NameWhy = 'empty' | 'long' | 'chars' | 'bad' | 'none';
