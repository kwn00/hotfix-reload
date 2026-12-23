// 브라우저에 남기는 것: 하던 판 · 올리지 못한 기록 · 최고 기록 · 사건 기록 · 배운 것. 저장이 막혀 있어도 게임은 된다.
import { checkLog, REPLAY_VERSION, type ReplayLog } from '../../shared/replay.ts';
import type { RunSummary, Verify } from '../story/index.ts';

export const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
export const set = (k: string, v: string | null): boolean => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; }
};
export const getJson = <T>(k: string, d: T, ok: (x: unknown) => boolean): T => {
  try { const x = JSON.parse(get(k) ?? 'null') as unknown; return ok(x) ? (x as T) : d; } catch { return d; }
};

export const K = {
  run: 'hr-run', owner: 'hr-run-owner', pending: 'hr-pending', best: 'hr-best-record', bestSplits: 'hr-best-splits', bestRules: 'hr-best-rules', oldScore: 'hr-best',
  last: 'hr-last-report', cleared: 'hr-cleared', cookie: 'hr-cookie-seen', codex: 'hr-codex', learned: 'hr-guide-learned', cards: 'hr-cards-seen',
  practice: 'hr-practice-done', story: 'hr-prologue-seen', skip: 'hr-skip-story', player: 'hr-player', name: 'hr-name', filed: 'hr-filed',
  count: 'hr-count', next: 'hr-count-next', wonTrail: 'hr-count-won', played: 'hr-played', // 이름 없이 세기 (trail.ts)
} as const;

/** 잃으면 곤란한 작은 값(열쇠 · 이름): 저장이 막혀 있으면 이 탭이 떠 있는 동안만 기억한다 */
const tab = new Map<string, string>();
export const keep = (k: string, v: string) => { if (set(k, v)) tab.delete(k); else tab.set(k, v); };
export const kept = (k: string): string | null => tab.get(k) ?? get(k);

const KEY = /^[\w-]{22}$/;
/**
 * 순위에서 '나'를 가리키는 열쇠 (128비트가 넘는 알 수 없는 글자, base64url 22자). 서버에는 헤더 X-Player 로만 보내고 화면 · 주소 · 본문에 넣지 않는다.
 * token = 지금 올리는 판의 토큰: 열쇠가 없으면 그 서명의 앞부분을 열쇠로 삼는다. 구경만 하는 사람에게는 만들지 않는다.
 * 무작위로 만들지 않는 까닭: 탭 두 개가 남은 기록 하나를 함께 올리면 서로 다른 열쇠가 되어, 저장소에 남지 않은 쪽이 그 줄의 임자가 될 수 있다
 */
export function player(token?: string): string | null {
  const k = kept(K.player); if (k && KEY.test(k)) return k; if (token === undefined) return null;
  const sig = (token.split('.')[1] ?? '').slice(0, 22); if (KEY.test(sig)) { keep(K.player, sig); return sig; }
  const n = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); keep(K.player, n); return n;
}
/** 이 열쇠로 서버에 저장된 완주가 있는가: 있어야 이름을 보낸다 */
export const hasFiled = () => kept(K.filed) === '1';
export const setFiled = (on: boolean) => { if (on !== hasFiled()) keep(K.filed, on ? '1' : '0'); };

const nums = (x: unknown) => Array.isArray(x) && x.every(v => typeof v === 'number' || v === null);
export const best = () => { const v = Number(get(K.best)); return Number.isFinite(v) && v > 0 ? v : 0; };
export const bestSplits = () => getJson<number[]>(K.bestSplits, [], nums);
/** 서버가 확인한 완주 기록만 넣는다. 새 최고 기록이면 true */
export function saveBest(record: number, splits: readonly number[]): boolean {
  if (!(record > 0) || (best() > 0 && record >= best())) return false;
  set(K.best, String(Math.round(record))); set(K.bestSplits, JSON.stringify(splits)); set(K.bestRules, String(REPLAY_VERSION)); return true;
}
/** 순위가 생기기 전(0.6.0 까지)에 확인받은 최고 기록. 그 뒤의 것이면 0: 순위에 안 보여도 '순위가 생기기 전 판'이라고 하지 않게 */
export const bestBefore = () => (get(K.bestRules) === null ? best() : 0);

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

/** 서버에 저장되지 않은 완주 기록. startedAt = 판 토큰을 받은 때 (판마다 다르다) */
export interface Pending { token: string; log: ReplayLog; sum: RunSummary; startedAt: number }
/** 판 토큰은 시작한 지 24시간 동안 유효하다. 그보다 오래되면 올려도 소용없다 */
export const PENDING_LIMIT = 23.9 * 60 * 60 * 1000;
export const PENDING_MAX = 3;
/** 적어 둔 글 → 아직 올릴 수 있는 기록들. 0.6.0 의 하나짜리 모양도 읽는다. 앱 버전이 아니라 규칙 번호(checkLog)를 본다 */
export function readPending(text: string | null, now: number): Pending[] {
  try {
    const j = JSON.parse(text ?? 'null') as unknown;
    return (Array.isArray(j) ? j as unknown[] : [j]).filter((x): x is Pending => {
      const p = x as Pending | null; return !!p && typeof p.token === 'string' && now - p.startedAt < PENDING_LIMIT && typeof p.sum?.record === 'number' && checkLog(p.log) === null;
    });
  } catch { return []; }
}
/** 저장소에 들어가지 못한 기록 (저장이 막혔거나 꽉 참): 이 탭이 떠 있는 동안만 들고 있는다 */
let loose: Pending[] = [];
export function pendings(now = Date.now()): Pending[] {
  const l = readPending(get(K.pending), now); return [...l, ...loose.filter(p => now - p.startedAt < PENDING_LIMIT && !l.some(q => q.token === p.token))];
}
const slowest = (l: Pending[]) => l.reduce((a, b) => (b.sum.record > a.sum.record ? b : a));
/** 목록을 적는다. 자리가 모자라면 느린 것부터 이 탭에만 둔다 (버리지는 않는다. 그 전에 적힌 글은 저장소에 그대로 있다) */
function writePending(l: Pending[]) {
  loose = []; if (!l.length) { set(K.pending, null); return; }
  while (l.length && !set(K.pending, JSON.stringify(l))) { const p = slowest(l); loose.push(p); l = l.filter(q => q !== p); }
}
/**
 * 올리지 못한 기록에 넣는다 (같은 판이면 바꾼다). 셋이 넘으면 가장 느린 것을 버린다.
 * 그것이 지금 올리는 중(busy)이면 답이 올 때까지 넷을 둔다: 올리는 데 실패하면 다시 이 함수로 와서 그때 버린다
 */
export function keepPending(p: Pending, busy: (token: string) => boolean) {
  let l = [...pendings().filter(q => q.token !== p.token), p];
  while (l.length > PENDING_MAX) { const s = slowest(l); if (busy(s.token)) break; l = l.filter(q => q !== s); }
  writePending(l);
}
/** 끝난 것 하나만 지운다 */
export const dropPending = (token: string) => writePending(pendings().filter(p => p.token !== token));

/** 지난 보고서: 타이틀의 한 줄 요약 + 다시 펴 보는 데 필요한 것 (예전 것에는 요약만 있다) */
export interface LastReport {
  record: number; deaths: number; coffee: string;
  /** at = 판을 시작한 때: 늦게 온 답이 이 판의 것인지 가린다 (0.6.0 이 적은 것에는 없다) */
  full?: { sum: RunSummary; mergeAt: number | null; monolithAt: number | null; verify: Verify; date: string; before: number[]; at?: number };
}
export function readLast(text: string | null): LastReport | null {
  try {
    const j = JSON.parse(text ?? 'null') as LastReport | null; if (typeof j?.record !== 'number') return null;
    const f = j.full, n = (...v: unknown[]) => v.every(x => typeof x === 'number');
    return f && n(f.sum?.record, f.sum?.deaths, f.sum?.kills) && nums(f.sum.splits) && nums(f.before) && typeof f.date === 'string' ? j : { ...j, full: undefined };
  } catch { return null; }
}
