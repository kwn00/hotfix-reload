// 브라우저에 남기는 것: 하던 판 · 올리지 못한 기록 · 최고 기록 · 사건 기록 · 배운 것. 저장이 막혀 있어도 게임은 된다.
import type { ReplayLog } from '../../shared/replay.ts';
import type { RunSummary, Verify } from '../story/index.ts';

export const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
export const set = (k: string, v: string | null): boolean => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; }
};
export const getJson = <T>(k: string, d: T, ok: (x: unknown) => boolean): T => {
  try { const x = JSON.parse(get(k) ?? 'null') as unknown; return ok(x) ? (x as T) : d; } catch { return d; }
};

export const K = {
  run: 'hr-run', owner: 'hr-run-owner', pending: 'hr-pending', best: 'hr-best-record', bestSplits: 'hr-best-splits', oldScore: 'hr-best',
  last: 'hr-last-report', cleared: 'hr-cleared', cookie: 'hr-cookie-seen', codex: 'hr-codex', learned: 'hr-guide-learned', cards: 'hr-cards-seen',
  practice: 'hr-practice-done', story: 'hr-prologue-seen', skip: 'hr-skip-story',
} as const;

const nums = (x: unknown) => Array.isArray(x) && x.every(v => typeof v === 'number' || v === null);
export const best = () => { const v = Number(get(K.best)); return Number.isFinite(v) && v > 0 ? v : 0; };
export const bestSplits = () => getJson<number[]>(K.bestSplits, [], nums);
/** 서버가 확인한 완주 기록만 넣는다. 새 최고 기록이면 true */
export function saveBest(record: number, splits: readonly number[]): boolean {
  if (!(record > 0) || (best() > 0 && record >= best())) return false;
  set(K.best, String(Math.round(record))); set(K.bestSplits, JSON.stringify(splits)); return true;
}

/** 이름 묶음 (만난 것 · 본 카드): 한 번 넣으면 지워지지 않는다 */
export class NameSet {
  private all: Set<string>;
  constructor(private key: string) { this.all = new Set(getJson<string[]>(key, [], x => Array.isArray(x) && x.every(v => typeof v === 'string'))); }
  has(k: string) { return this.all.has(k); }
  /** 처음이면 true */
  add(k: string): boolean { if (this.all.has(k)) return false; this.all.add(k); set(this.key, JSON.stringify([...this.all])); return true; }
}

/** 이 탭의 이름. 한 판은 한 탭만 쓴다: 다른 탭이 이어서 하면 이 탭의 판은 그만둔다 (둘이 번갈아 저장하면 죽음이 지워지고 옛 진행이 새 진행을 덮는다) */
const TAB = Math.random().toString(36).slice(2, 12);
export const claimRun = () => { set(K.owner, TAB); };
/** 저장된 판의 주인이 이 탭인가 (저장이 막혀 있으면 다툴 일도 없다) */
export const ownsRun = () => { const o = get(K.owner); return o === null || o === TAB; };

/** 서버로 올리지 못한 완주 기록. startedAt = 판 토큰을 받은 때 */
export interface Pending { token: string; log: ReplayLog; sum: RunSummary; startedAt: number; version: string }
/** 판 토큰은 시작한 지 24시간 동안 유효하다. 그보다 오래되면 올려도 소용없다 */
export const PENDING_LIMIT = 23.9 * 60 * 60 * 1000;
export function readPending(text: string | null, version: string, now: number): Pending | null {
  try {
    const j = JSON.parse(text ?? 'null') as Pending | null;
    return j && typeof j.token === 'string' && j.version === version && now - j.startedAt < PENDING_LIMIT && typeof j.log === 'object' && j.log !== null &&
      typeof j.sum?.record === 'number' ? j : null;
  } catch { return null; }
}

/** 지난 보고서: 타이틀의 한 줄 요약 + 다시 펴 보는 데 필요한 것 (예전 것에는 요약만 있다) */
export interface LastReport {
  record: number; deaths: number; coffee: string;
  full?: { sum: RunSummary; mergeAt: number | null; monolithAt: number | null; verify: Verify; date: string; before: number[] };
}
export function readLast(text: string | null): LastReport | null {
  try {
    const j = JSON.parse(text ?? 'null') as LastReport | null; if (typeof j?.record !== 'number') return null;
    const f = j.full, n = (...v: unknown[]) => v.every(x => typeof x === 'number');
    return f && n(f.sum?.record, f.sum?.deaths, f.sum?.kills) && nums(f.sum.splits) && nums(f.before) && typeof f.date === 'string' ? j : { ...j, full: undefined };
  } catch { return null; }
}
