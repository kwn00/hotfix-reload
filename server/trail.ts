// 이름 없이 세기: 화면이 보낸 자국을 모았다가 한꺼번에 적고, '읽는 법'의 표로 센다 (docs/design/trail-0.9.md).
// 올 때마다 적지 않는 까닭: 무료 DB(Neon)는 쿼리 하나에 5분을 깨어 있고, 깨어 있는 시간을 다 쓰면 다음 달까지 순위도 함께 멈춘다.
import { REPLAY_VERSION } from '../src/shared/replay.ts';
import { AT, OPENS, type Open, type Trail } from '../src/shared/trail.ts';
import { day, within } from './board.ts';
import type { RunStore } from './store.ts';

/** day: 서버가 이 판을 처음 받은 한국 날짜. 몇 시였는지는 적지 않는다 */
export interface TrailRow extends Trail { day: string }
/** 그날 그 화면으로 게임을 연 횟수 */
export interface OpenRow { day: string; kind: Open; n: number }
/** 감추기 전의 셈 (밖으로 내보내지 않는다). since: 가장 오래된 자국의 날 · began: 게임을 처음 연 날 (4주를 세는 첫날) · asks: 표의 1 ~ 6번 줄마다 [바탕, 그런 판] · sent: 끝까지 깼고 판 토큰이 있던 판 · saved: since 부터 시작해 runs 에 저장된 완주 */
export interface TrailSums { since: string | null; began: string | null; pressed: number; opens: Record<Open, number>; asks: [of: number, n: number][]; sent: number; saved: number }

/** 마지막 소식에서 이만큼 조용하면 적는다. 무료 서버는 15분 동안 접속이 없으면 잠들므로 그보다 짧아야 한다 */
export const QUIET_MS = 10 * 60_000;
/** 소식이 끊이지 않아도 처음 것에서 이만큼 지나면 적는다: 아무리 붐벼도 DB 를 한 시간에 한 번만 깨운다 */
export const LONG_MS = 60 * 60_000;
/** 적지 못했을 때 다시 하는 사이. 처음은 짧게(잠들던 DB 가 깨는 동안), 갈수록 길게: 고장 난 DB 를 자꾸 두드려 깨워 두지 않게 */
export const RETRY_MS = [1, 4, 16, 60].map(m => m * 60_000);
/** 모아 두는 판 수. 넘치면 새 판을 세지 않는다 (셈이 서버를 죽이지 않게) */
export const MAX_BOX = 2000;
/** 센 표를 다시 세는 사이 · 세지 못했으면 이만큼은 다시 두드리지 않는다 */
export const COUNT_MS = 60 * 60_000, COOL_MS = 60_000;

/** 한국 날짜에서 n일 앞 · 열두 달 앞 (이보다 앞은 지운다) */
export const ago = (today: string, n: number) => new Date(Date.parse(today) - n * 24 * 60 * 60_000).toISOString().slice(0, 10);
export const yearAgo = (today: string) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y - 1, m - 1, d)).toISOString().slice(0, 10); };
/** 표가 보는 날. settled: 시작한 지 사흘이 지났으면 멈춘 판이다 · month: 4주의 첫날 · landed: 이틀이 지났으면 완주가 저장됐어야 한다 */
export const spans = (today: string) => ({ settled: ago(today, 3), month: ago(today, 27), landed: ago(today, 2) });

/** 한 판의 두 소식을 하나로. 어떤 차례로 와도 더 나아간 (at, ticks) 가 남는다. 판 토큰도 그 소식의 것이다: 하루를 넘겨 이어서 하면 빠지고, 그 완주는 저장되지 않는 것이 맞다. 날짜 · 버전 · first 는 먼저 온 것 (저장소의 WALK 와 같은 규칙) */
export function merged(a: TrailRow, b: TrailRow): TrailRow {
  const later = b.at > a.at || (b.at === a.at && b.ticks > a.ticks); return later ? { ...a, rec: b.rec, at: b.at, ticks: b.ticks, rooms: b.rooms } : a;
}

/** 표의 1 ~ 6번 줄 (저장소의 ASKS 와 같은 셈. 두 저장소가 같은 답을 주는지는 시험이 본다). 읽는 것: 처음 온 사람의 첫 판 가운데 멈춘 것 */
export function asks(rows: readonly TrailRow[]): TrailSums['asks'] {
  const count = (f: (t: TrailRow, here: number) => boolean) => rows.reduce((n, t) => (f(t, t.rooms[t.at]?.[1] ?? 0) ? n + 1 : n), 0), sum = (t: TrailRow, i: 1 | 2) => t.rooms.reduce((n, r) => n + r[i], 0);
  const in3to5 = (t: TrailRow, here: number) => t.at >= 2 && t.at <= 4 && here >= 3, far = count(t => t.at >= 2), stuck = count(in3to5);
  return [
    [rows.length, count(t => t.at < 0)], [count(t => t.at >= 0), count((t, here) => (t.at === 0 || t.at === 1) && here < 3)], [far, stuck],
    // 시도(방의 수 + 쓰러진 수) 셋에 하나꼴 아래
    [stuck, count((t, here) => in3to5(t, here) && sum(t, 2) * 100 < 34 * (sum(t, 1) + t.rooms.length))],
    [far, count((t, here) => t.at >= 2 && t.at < AT.won && here < 3)], [count(t => t.at >= 10), count((t, here) => t.at >= 10 && t.at < AT.won && here >= 3)],
  ];
}

/** 바탕이 이만큼은 돼야 말한다 · 이보다 작은 수는 감춘다: 사람이 적을 때 한 번 읽어서는 한 사람이 보이지 않게 (자주 읽어 빼는 것까지 막지는 못한다: 결정 문서의 '남은 약점') */
const BASE = 10, FEW = 5;
const WHY = { base: '바탕이 10 아래예요', few: '5 아래예요', near: '앞 줄의 바탕에서 빼면 감춘 수가 나와요' };
type Hid = Record<string, string>;
/** GET /api/trails 의 답. null 인 수는 hidden 의 같은 이름에 까닭이 있다. over: 이 줄의 문턱을 넘었나 (null = 아직 말할 수 없다) */
export interface TrailTable {
  rules: number; day: string; since: string | null; help: string;
  start: { weeks4: boolean; pressed: number | null; over: boolean | null; opens: Record<Open, number | null>; hidden: Hid };
  rows: { no: number; what: string; of: number | null; n: number | null; over: boolean | null; hidden: Hid }[];
  wins: { sent: number | null; saved: number | null; lost: boolean; hidden: Hid };
}
const HELP = '화면이 보낸 값이라 어림이에요. rows 는 처음 온 사람의 첫 판 가운데 시작한 지 사흘이 지난 것만 세요. of = 바탕, n = 그런 판, over = 문턱(바탕 10 ~ 19 면 열에 여섯, 20 부터 열에 넷)을 넘음. '
  + 'start 는 4주 동안 시작을 누른 새 사람과 게임을 연 횟수, wins 는 끝까지 깬 판(sent)과 서버에 저장된 완주(saved)예요. 읽는 법은 docs/design/trail-0.9.md';
const ROWS = ['시작을 눌렀지만 첫 방에 못 들어옴', '1 · 2번 방에서 세 번 미만 쓰러지고 멈춤', '3 ~ 5번 방에서 세 번 이상 쓰러지고 멈춤', '3 의 사람들이 탄창을 거의 안 주움', '3번 방부터 세 번 미만 쓰러지고 멈춤', '11 ~ 15번 방에서 세 번 이상 쓰러지고 멈춤'];

/** 센 것 → 밖에 주는 표: 적은 수를 감추고, 감췄다고 말한다 */
export function table(s: TrailSums, today: string): TrailTable {
  const few = (hidden: Hid, name: string, n: number) => { if (n >= FEW) return n; hidden[name] = WHY.few; return null; };
  const rows = s.asks.map(([of, n], i): TrailTable['rows'][number] => {
    const no = i + 1, what = ROWS[i], hidden: Hid = {}; if (of < BASE) return { no, what, of: null, n: null, over: null, hidden: { of: WHY.base, n: WHY.base } };
    // 2번 줄의 바탕(첫 방에 든 판) = 1번 줄의 바탕 - 1번 줄의 수: 그 수를 감췄으면 함께 감춘다
    const near = i === 1 && s.asks[0][1] < FEW; if (near) hidden.of = WHY.near;
    return { no, what, of: near ? null : of, n: few(hidden, 'n', n), over: n * 10 >= of * (of < 20 ? 6 : 4), hidden };
  });
  const weeks4 = s.began !== null && s.began <= spans(today).month, sh: Hid = {}, wh: Hid = {}, scarce = OPENS.reduce((n, k) => n + s.opens[k], 0) < BASE; if (s.pressed < BASE) sh.pressed = WHY.base;
  const opens = Object.fromEntries(OPENS.map(k => [k, scarce ? (sh[k] = WHY.base, null) : few(sh, k, s.opens[k])])) as TrailTable['start']['opens'];
  return {
    rules: REPLAY_VERSION, day: today, since: s.since, help: HELP, rows,
    start: { weeks4, pressed: s.pressed < BASE ? null : s.pressed, over: weeks4 ? s.pressed < BASE : null, opens, hidden: sh },
    // 바탕을 따지지 않는다: 하나라도 사라졌으면 무엇보다 먼저 고칠 일이다
    wins: { sent: few(wh, 'sent', s.sent), saved: few(wh, 'saved', s.saved), lost: s.sent > s.saved, hidden: wh },
  };
}

/** DB 의 오류에는 적으려던 값의 조각이 들 수 있어 번호만 남긴다. 닿지 못한 까닭은 그대로 */
const told = (e: unknown) => { const { code, message } = e as { code?: unknown; message?: string }; return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? `SQLSTATE ${code}` : message; };

/** 모았다가 적는 상자. 센 표의 사본도 여기 둔다 */
export class TrailBox {
  private box = new Map<string, TrailRow>(); private opens = new Map<string, OpenRow>();
  /** 상자에 처음 넣은 때 · 마지막에 넣은 때 · 잇달아 적지 못한 횟수 · 그때 다시 할 때 */
  private first = 0; private last = 0; private fails = 0; private again = 0;
  private job: Promise<void> | null = null; private swept = '';
  private copy: { at: number; t: TrailTable } | null = null; private failedAt = -Infinity; private counting: Promise<TrailTable> | null = null;
  constructor(private store: Pick<RunStore, 'walk' | 'sweep' | 'trails'>, private now = () => Date.now()) {}

  /** 적기를 기다리는 판 수 */
  get size() { return this.box.size; }
  private get empty() { return !this.box.size && !this.opens.size; }
  private touch() { this.last = this.now(); if (this.empty) this.first = this.last; }

  add(t: Trail) {
    const was = this.box.get(t.id); if (!was && this.box.size >= MAX_BOX) return;
    this.touch(); const r = { ...t, day: day(this.now()) }; this.box.set(t.id, was ? merged(was, r) : r);
  }
  open(kind: Open) { this.touch(); this.pour({ day: day(this.now()), kind, n: 1 }); }
  private pour(o: OpenRow) { const k = `${o.day} ${o.kind}`; this.opens.set(k, { ...o, n: o.n + (this.opens.get(k)?.n ?? 0) }); }

  /** 적을 때가 됐으면 적는다 (1분마다 부른다) */
  tick() { const t = this.now(); if (!this.empty && !this.job && (this.fails ? t >= this.again : t - this.last >= QUIET_MS || t - this.first >= LONG_MS)) void this.flush(); }

  /** 모은 것을 모두 적는다. 적지 못하면 도로 넣고 다음에 다시 한다. 거절하지 않는다 */
  flush(): Promise<void> {
    if (this.job) return this.job.then(() => this.flush()); if (this.empty) return Promise.resolve();
    return this.job = this.write().finally(() => { this.job = null; });
  }
  private async write() {
    const rows = [...this.box.values()], opens = [...this.opens.values()]; this.box = new Map(); this.opens = new Map();
    try { await this.store.walk(rows, opens); this.fails = 0; } catch (e) {
      // 그사이에 온 것과 합친다. 적혔는데 답만 끊긴 것이면 판은 한 번만 세어지고(번호가 같다) 연 횟수는 두 번 더해질 수 있다: 드물고, 어림이다
      const news = [...this.box.values()], more = [...this.opens.values()]; this.box = new Map(rows.map(r => [r.id, r])); this.opens = new Map(opens.map(o => [`${o.day} ${o.kind}`, o]));
      for (const r of news) { const was = this.box.get(r.id); if (was || this.box.size < MAX_BOX) this.box.set(r.id, was ? merged(was, r) : r); } for (const o of more) this.pour(o);
      this.again = this.now() + RETRY_MS[Math.min(this.fails++, RETRY_MS.length - 1)]; console.error('[db] 세기를 적지 못했어요', told(e)); return;
    }
    // DB 를 깨운 김에, 하루에 한 번 (서버가 다시 뜨면 한 번 더) 오래된 줄을 지운다
    const today = day(this.now()); if (this.swept === today) return;
    try { await this.store.sweep(yearAgo(today)); this.swept = today; } catch (e) { console.error('[db] 오래된 세기를 지우지 못했어요', told(e)); }
  }

  /** 한 시간에 한 번만 DB 에서 센다. 그사이에는 여럿이 물어도 한 번이고, 어차피 깨웠으니 모은 것도 적는다 */
  async read(ms: number): Promise<TrailTable> {
    const c = this.copy, t = this.now(); if (c && t - c.at < COUNT_MS) return c.t;
    try {
      if (!this.counting && t - this.failedAt < COOL_MS) throw new Error('방금 세지 못해 잠시 쉬어요');
      return await within(this.counting ??= this.count(), ms);
    } catch (e) { if (c) return c.t; throw e; }
  }
  private async count() {
    try { await this.flush(); const today = day(this.now()), t = table(await this.store.trails(REPLAY_VERSION, today), today); this.copy = { at: this.now(), t }; return t; }
    catch (e) { this.failedAt = this.now(); console.error('[db] 세기를 읽지 못했어요', told(e)); throw e; } finally { this.counting = null; }
  }
}
