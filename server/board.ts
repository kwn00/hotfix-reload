// 복구 순위를 세고, 센 것을 메모리에 들고 있는다 (docs/design/leaderboard-0.7.md). 다시 보기로 줄 판도 여기서 찾는다 (replay-0.8.md).
// DB 가 원본이다. 사본은 고치지 않고 버린다: 읽는 중의 쓰기 · 가림 · 같은 기록에서 어긋나지 않게.
import { createHash } from 'node:crypto';
import { actTimes, BOARD_TOP, type Board, type BoardMe, type BoardRow, type FinishBoard } from '../src/shared/board.ts';
import { sameKey } from '../src/shared/names.ts';
import { REPLAY_VERSION } from '../src/shared/replay.ts';
import type { Best, Bests, Person, RunStore } from './store.ts';

/** 메모리에 두는 사람 수 */
export const KEEP = 10_000;
/** 이보다 오래된 사본은 주면서 뒤에서 다시 읽는다 (SQL 로 가린 것은 이만큼 지난 뒤 누가 한 번 연 다음부터 보인다) */
export const FRESH_MS = 5 * 60_000;
/** 읽지 못했으면 이만큼은 다시 두드리지 않는다 */
export const COOL_MS = 5_000;
/** 100줄 밖일 때 내 위아래로 보여 주는 줄 수 */
const AROUND = 2;

/**
 * 브라우저가 만든 열쇠(X-Player) → DB 에 적는 임자. 모양이 틀리면 없는 것으로 친다 (완주 저장은 그대로 된다).
 * SESSION_SECRET 을 섞지 않는다: 그 값이 바뀌면 모두가 자기 줄을 잃는다. 열쇠가 추측할 수 없는 128비트 이상이라 해시만으로 되돌릴 수 없다
 */
export const playerId = (key: unknown): string | null =>
  typeof key === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(key) ? createHash('sha256').update(`hotfix-reload/player/${key}`).digest('base64url').slice(0, 22) : null;

/** 판 번호 → 다시 보기를 청할 때 쓰는 값. 되돌릴 수 없고, 서버가 다시 떠도 같다 (판 번호는 추측할 수 없는 72비트다) */
export const filmId = (rid: string): string => createHash('sha256').update(`hotfix-reload/film/${rid}`).digest('base64url').slice(0, 16);
/** 남이 볼 수 있다고 알린 뒤(0.8.0)에 시작한 판인가. 버전은 서명한 토큰에서 온 것이고, 모르는 모양이면 보여 주지 않는다 */
const told = (version: string) => { const v = /^(\d+)\.(\d+)\./.exec(version); return !!v && (Number(v[1]) > 0 || Number(v[2]) >= 8); };

/** 한국 날짜 */
export const day = (at: number) => new Date(at + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 한 번 읽은 것으로 센 순위 */
export class Ranking {
  /** 순위에 있는 사람. 자리(번호)가 곧 놓는 차례다 */
  private seen: Best[]; private places: number[] = []; private dups = new Map<string, number>(); private seats = new Map<string, number>(); private out = new Map<string, Best>();
  /** 청하는 값. 보여 준 줄만 셈해 두고, 판을 찾을 때 나머지를 채운다: 1만 명을 순위를 읽을 때마다 셈하지 않게 */
  private ids: string[] = []; private films: Map<string, number> | null = null;
  constructor(private from: Bests) {
    this.seen = from.list.filter(b => b.hidden !== 'all' || !this.out.set(b.player, b));
    this.seen.forEach((b, i) => { this.places.push(i && this.seen[i - 1].record === b.record ? this.places[i - 1] : i + 1); this.seats.set(b.player, i); });
    const count = new Map<string, number>(), named = this.seen.filter(b => b.name !== null && b.hidden === null).sort((a, b) => (a.nameAt ?? 0) - (b.nameAt ?? 0) || (a.player < b.player ? -1 : 1));
    for (const b of named) { const k = sameKey(b.name!), n = (count.get(k) ?? 0) + 1; count.set(k, n); if (n > 1) this.dups.set(b.player, n); }
  }
  private label(b: Best) { const dup = this.dups.get(b.player); return { name: b.hidden === 'name' ? null : b.name, ...(dup ? { dup } : {}) }; }
  private id(i: number) { return this.ids[i] ??= filmId(this.seen[i].rid); }
  private row(i: number, mine: number): BoardRow {
    const b = this.seen[i];
    return { place: this.places[i], ...this.label(b), record: b.record, deaths: b.deaths, kills: b.kills, acts: b.splits && actTimes(b.splits), day: day(b.at), ...(i === mine ? { me: true as const } : {}), ...(i === mine || told(b.version) ? { film: this.id(i) } : {}) };
  }
  /** 순위에 있거나 순위에서 뺀 사람 */
  who(player: string): Best | undefined { const i = this.seats.get(player); return i === undefined ? this.out.get(player) : this.seen[i]; }
  me(player: string | null): BoardMe | null {
    if (player === null) return null;
    const i = this.seats.get(player), b = this.who(player);
    return b ? { place: i === undefined ? null : this.places[i], record: b.record, ...this.label(b), hidden: b.hidden } : null;
  }
  /** 완주 확인의 답에 붙일 것 */
  brief(player: string): FinishBoard { const me = this.me(player); return me && { me, total: this.seen.length }; }
  /** 줄에 붙여 준 film 으로 판을 찾는다. 줄에 붙지 않는 것(뺀 사람 · 더 빠른 판으로 바뀐 판 · 남에게 보이지 않는 판)은 null */
  film(id: string, player: string | null): Best | null {
    this.films ??= new Map(this.seen.map((_, i) => [this.id(i), i]));
    const b = this.seen[this.films.get(id) ?? -1]; return b && (b.player === player || told(b.version)) ? b : null;
  }
  view(player: string | null): Board {
    const n = this.seen.length, mine = (player !== null ? this.seats.get(player) : undefined) ?? -1, near: BoardRow[] = [];
    const rows = this.seen.slice(0, BOARD_TOP).map((_, i) => this.row(i, mine));
    if (mine >= BOARD_TOP) for (let i = Math.max(BOARD_TOP, mine - AROUND); i < Math.min(n, mine + AROUND + 1); i++) near.push(this.row(i, mine));
    return { total: n, rows, near, me: this.me(player), before: this.from.before };
  }
}

/** ms 안에 끝나지 않으면 거절한다 (하던 일은 그대로 간다) */
export async function within<T>(job: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([job, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`${ms / 1000}초 안에 끝나지 않았어요`)), ms); })]); } finally { clearTimeout(t); }
}

export class BoardCache {
  private copy: { gen: number; at: number; r: Ranking } | null = null;
  private gen = 0; private failedAt = -Infinity; private loading: Promise<Ranking> | null = null;
  constructor(private store: Pick<RunStore, 'bests'>, private now = () => Date.now()) {}

  /** 완주 저장 · 이름 바꾸기 뒤, 그리고 사본이 낡은 것을 알았을 때 부른다. 방금 DB 가 대답했으니 살아 있다: 쉬던 것도 그만둔다 */
  touch() { this.gen++; this.failedAt = -Infinity; }
  /**
   * 이름을 적거나 뺀 뒤에 부른다. 사본이 이미 그대로 말하고 있으면 버리지 않는다: 이름 없는 사람이 '빼기'를 되풀이할 때마다 순위를 다시 읽지 않게.
   * '바뀐 것이 없다'는 저장소의 말만으로는 모자란다: 적혔는데 답만 끊겨 다시 보낸 것이면, 바뀐 것은 없어도 사본은 낡았다
   */
  named(player: string, p: Person) {
    const c = this.copy, b = c?.r.who(player);
    if (c?.gen !== this.gen || this.loading || b?.name !== p.name || b.hidden !== p.hidden) this.touch();
  }

  private load(): Promise<Ranking> {
    return this.loading ??= (async () => {
      try {
        for (;;) { // 읽는 동안 쓰기가 있었으면 다시 읽는다
          const gen = this.gen, r = new Ranking(await this.store.bests(REPLAY_VERSION, KEEP)); this.copy = { gen, at: this.now(), r };
          if (gen === this.gen) return r;
        }
      } catch (e) { this.failedAt = this.now(); console.error('[db] 순위를 읽지 못했어요', (e as Error).message); throw e; } finally { this.loading = null; }
    })();
  }

  /** fresh: 지금까지의 쓰기가 모두 든 것인가. ms 안에 읽지 못하면 낡은 사본, 그것도 없으면 reject */
  async read(ms: number): Promise<{ r: Ranking; fresh: boolean }> {
    const c = this.copy, cooling = this.now() - this.failedAt <= COOL_MS;
    if (c?.gen === this.gen) { if (this.now() - c.at > FRESH_MS && !cooling) this.load().catch(() => { /* 있는 것을 계속 준다 */ }); return { r: c.r, fresh: true }; }
    try { if (cooling) throw new Error('방금 읽지 못해 잠시 쉬어요'); return { r: await within(this.load(), ms), fresh: true }; } catch (e) { if (c) return { r: c.r, fresh: false }; throw e; }
  }
}
