// 끝난 판의 뒤처리: 셈을 정리하고, 서버로 올려 확인받고, 확인되면 최고 기록을 바꾸고 순위를 알아 온다.
// 서버에 저장되지 않은 기록은 브라우저에 남겨 다시 올린다. 답은 한참 뒤(타이틀 · 다음 판)에 올 수도 있어, 모든 일은 토큰으로 '그 판'에만 한다.
import type { Board, BoardMe, FinishBoard } from '../../shared/board.ts';
import type { Reel } from '../playback.ts';
import type { Session } from '../session.ts';
import { ClockMarks, coffee, dateText, report, type Report, type RunSummary, type Verify } from '../story/index.ts';
import { upload, type Upload } from './net.ts';
import { fetchBoard, myName, onBoard, onNamed, penName, sendName } from './ranks.ts';
import { bestSplits, dropPending, K, keepPending, pendings, readLast, saveBest, set, setFiled, get, type LastReport, type Pending } from './store.ts';

/** none: 기록 없이 한 판 · 확인 실패 · 지난 보고서, wait: 확인받는 중, later: 저장됐지만 순위를 못 받음, unsaved: 확인됐지만 저장하지 못함 (다시 올릴 수 있다) */
export interface Rank { state: 'none' | 'wait' | 'ok' | 'later' | 'unsaved'; me: BoardMe | null; total: number }
const rank = (state: Rank['state'], b: FinishBoard = null): Rank => ({ state, me: b?.me ?? null, total: b?.total ?? 0 });

/** 지금 올리는 중인 기록 (토큰 → 그 답). 타이틀은 그동안 '다시 올리기' 대신 '확인받는 중'으로 보인다 */
const flying = new Map<string, Promise<Upload>>();
export const sending = () => flying.size > 0;
/** 끝나지 않은 판의 결과: 보고서에서 올리든 타이틀에서 올리든 답을 듣는다 */
const open = new Map<string, Verdict>();
/** 서버에 저장까지 됐는가 · 더 올려도 달라지지 않는가 */
const stored = (r: Upload) => r.kind === 'dup' || (r.kind === 'ok' && r.result.saved), settled = (r: Upload) => stored(r) || r.kind === 'refused';
/** 서버가 보기에도 끝까지 깬 판인가 */
const won = (r: Upload) => r.kind === 'dup' || (r.kind === 'ok' && r.result.won);
/** 한 번 확인된 판은 저장에 거듭 실패해도 '확인하지 못함'으로 돌아가지 않는다 */
const verifyOf = (r: Upload, was: boolean): Verify => (stored(r) ? 'ok' : r.kind === 'ok' || was ? 'ok-unsaved' : 'failed');
function apply(sum: RunSummary, r: Upload) {
  if (r.kind === 'ok') { const { record, deaths, kills, time } = r.result; Object.assign(sum, { record, deaths, kills, time, verified: true }); } else if (r.kind === 'dup') sum.verified = true;
}

interface Sent { r: Upload; newBest: boolean }
/** 기록 하나를 올리고(같은 판을 이미 올리는 중이면 부르지 않는다), 답에 따라 목록 · 최고 기록 · 지난 보고서를 고친다 */
async function post(p: Pending, resent: boolean, waits?: readonly number[]): Promise<Sent> {
  keepPending(p, t => t === p.token || flying.has(t)); open.get(p.token)?.begin();
  const job = upload(p.token, p.log, resent, waits); flying.set(p.token, job); const r = await job; flying.delete(p.token);
  const was = p.sum.verified; apply(p.sum, r);
  if (settled(r)) dropPending(p.token); else keepPending(p, t => flying.has(t));
  const newBest = won(r) && saveBest(p.sum.record, p.sum.splits), l = readLast(get(K.last)), f = l?.full;
  // 그사이 새 판을 끝냈으면 지난 보고서는 그 판의 것이다: 건드리지 않는다
  if (l && f && (f.at === undefined ? f.sum.record === p.sum.record : f.at === p.startedAt)) {
    apply(f.sum, r); f.verify = verifyOf(r, was); set(K.last, JSON.stringify({ ...l, record: f.sum.record, deaths: f.sum.deaths, coffee: coffee(f.sum.record)[0] }));
  }
  const v = open.get(p.token), filed = won(r) && stored(r); if (filed) setFiled(true); if (settled(r)) open.delete(p.token);
  v?.got(r, verifyOf(r, was), newBest, filed); if (filed) void sendName().then(() => v?.look()); // 이름은 저장된 뒤에만 보낸다
  return { r, newBest };
}

/** 보고서로 펴 볼 수 있는 것: 방금 끝난 판 또는 지난 판 */
export interface Filed {
  readonly sum: RunSummary; readonly verify: Verify; readonly why: string; readonly newBest: boolean; readonly rank: Rank;
  /** 저장된 뒤 이름을 보내는 중: '서버에 아직 닿지 못한 이름'이라고 말하지 않는다 */
  readonly naming: boolean;
  /** 이 판 앞의 내 최고 구간 (비교용) */
  readonly before: readonly number[];
  /** 다시 올리면 달라질 수 있는가: 닿지 못했거나 저장하지 못한 판 (서버가 거절한 것은 다시 올려도 같다) */
  readonly canRetry: boolean;
  /** 다시 보기로 틀 것. 방금 끝낸 판에만 있다: 지난 보고서의 입력 기록은 브라우저에 남아 있지 않다 */
  readonly reel: Reel | null;
  report(): Report; retry(): void;
}

export class Verdict implements Filed {
  readonly sum: RunSummary; verify: Verify = 'offline'; why = ''; newBest = false; naming = false; rank = rank('none'); readonly before = bestSplits();
  private pending: Pending | null = null; private readonly tape: Pick<Reel, 'seed' | 'log' | 'record'>; private readonly date = dateText(new Date());
  /** changed: 보이는 것이 달라졌다 (여러 번 온다: 확인 → 순위 → 이름). v = 이 판에 대한 서버의 답이 왔을 때만 */
  constructor(run: Session, private marks: ClockMarks, private changed: (v?: Verdict) => void) {
    const s = run.snap; this.sum = { record: s.record, time: s.time, deaths: s.deaths, kills: s.kills, splits: [...run.splits], verified: false };
    this.tape = { seed: run.seed, log: run.recorder.log(), record: s.record }; set(K.run, null); set(K.cleared, '1'); if (run.token) { this.verify = 'checking'; this.rank = rank('wait'); }
    const l: LastReport = { record: this.sum.record, deaths: this.sum.deaths, coffee: coffee(this.sum.record)[0], full: {
      sum: this.sum, mergeAt: marks.mergeAt, monolithAt: marks.monolithAt, verify: this.verify, date: this.date, before: this.before, at: run.startedAt } };
    set(K.last, JSON.stringify(l)); latest = this;
    if (run.token) { this.pending = { token: run.token, log: this.tape.log, sum: this.sum, startedAt: run.startedAt }; open.set(run.token, this); void post(this.pending, false); }
  }
  retry() { if (this.pending && this.verify !== 'checking') void post(this.pending, true); }
  begin() { if (this.verify === 'checking') return; this.verify = 'checking'; this.why = ''; this.rank = rank('wait'); this.changed(); }
  /** 답이 왔다. 저장됐는데 순위가 없으면 look() 이 한 번 더 묻는다 */
  got(r: Upload, verify: Verify, newBest: boolean, naming: boolean) { // naming = 이어서 이름도 보낸다
    apply(this.sum, r); this.verify = verify; this.naming = naming && myName().waiting; this.newBest ||= newBest; this.why = r.kind === 'retry' || r.kind === 'refused' ? r.why : ''; if (settled(r)) this.pending = null;
    const b = r.kind === 'ok' ? r.result.board : null; this.rank = verify === 'ok-unsaved' ? rank('unsaved') : verify !== 'ok' || !won(r) ? rank('none') : b ? rank('ok', b) : rank('wait');
    this.changed(this);
  }
  /** 이름까지 보냈다(닿았거나, 거절됐거나, 못 보냈거나). 순위를 못 받았으면 한 번 더 묻는다 */
  async look() {
    const named = this.naming; this.naming = false;
    if (this.rank.state === 'wait') { const a = await fetchBoard(); this.rank = (a.kind === 'ok' && this.place(a.board)) || rank('later'); this.changed(this); } else if (named) this.changed();
  }
  /** 순위에서 이 판이 들어간 내 자리. 이 판보다 느린 것이 내 최고라고 하면 아직 이 판이 들어가지 않은 순위다 */
  private place({ me, total }: Board): Rank | null { return me && me.record <= this.sum.record ? rank('ok', { me, total }) : null; }
  /** 순위 창이 새 순위를 받았다: 상자의 숫자도 맞춘다 */
  seen(b: Board) {
    const r = this.rank.state === 'ok' || this.rank.state === 'later' ? this.place(b) : null; if (r && JSON.stringify(r) !== JSON.stringify(this.rank)) { this.rank = r; this.changed(); }
  }
  /** 이름이 서버에 닿았다 */
  named(me: BoardMe) { if (this.rank.state === 'ok') { this.rank = { ...this.rank, me }; this.changed(); } }
  get canRetry() { return !!this.pending; }
  /** 기록 없이 한 판 · 확인받지 못한 판도 볼 수 있다. 순위는 내 자리가 이 판의 것일 때만 붙인다 */
  get reel(): Reel {
    const me = this.rank.me, name = penName(myName(), me), top = me?.record === this.tape.record; return { ...this.tape, name, dup: name !== null && name === me?.name ? me.dup : undefined, place: top ? me.place : null, mine: true };
  }
  report(): Report { return report({ ...this.sum, marks: this.marks, verify: this.verify, date: this.date, name: penName(myName(), this.rank.me) }); }
}
/** 마지막으로 끝낸 판: 이름을 바꾸면 여기 적힌 내 자리도 바뀐다 */
let latest: Verdict | null = null;
onNamed(me => latest?.named(me)); onBoard(b => latest?.seen(b));

/** 지난 보고서를 다시 편다. 펴 둔 동안 확인되면 그 자리에서 바뀐다. 올리다 만 것은 '확인하지 못함'이다 (다시 올리는 단추는 타이틀에 있다) */
export function lastReport(): Filed | null {
  let f = readLast(get(K.last))?.full; if (!f) return null;
  const first = f, marks = Object.assign(new ClockMarks(), { mergeAt: f.mergeAt, monolithAt: f.monolithAt });
  const now = () => { const n = readLast(get(K.last))?.full; if (n && n.at === first.at && n.date === first.date) f = n; return f!; };
  const verify = (): Verify => (pendings().some(p => p.startedAt === first.at && flying.has(p.token)) ? 'checking' : now().verify === 'checking' ? 'failed' : now().verify);
  return {
    get sum() { return now().sum; }, get verify() { return verify(); }, why: '', newBest: false, naming: false, rank: rank('none'), before: f.before, canRetry: false, reel: null,
    report: () => report({ ...now().sum, marks, verify: verify(), date: first.date, name: penName(myName(), null) }), retry() { /* 타이틀에서 */ }
  };
}

/** 뒤늦게 온 답을 타이틀에서 한 줄로 */
export function lateText(v: Filed): string {
  return v.verify !== 'ok' ? '' : `지난 판이 확인됐어요.${v.newBest ? ' 내 가장 빠른 복구예요!' : ''}${placeText(v.rank.me, v.sum.record)}`;
}
/** record = 이 판의 기록. 내 자리가 이 판의 것이 아니면 어느 기록의 순위인지 말한다 (순위 상자와 같다) */
export const placeText = (me: BoardMe | null | undefined, record: number) => (me && me.place !== null ? `${me.record < record ? ' 내 가장 빠른 기록은' : ''} 지금 ${me.place}위예요.` : '');
function sentText({ r, newBest }: Sent, n: number): string {
  if (r.kind === 'dup') return '서버에 이미 도착해 있었어요.';
  if (r.kind === 'refused') return `확인받을 수 없는 기록이에요 (${r.why})`;
  if (r.kind === 'retry') return `아직 올리지 못했어요. 잠시 뒤에 다시 해 주세요 (${r.why})`;
  return r.result.saved ? `${n > 1 ? `기록 ${n}개가 ` : ''}확인됐어요.${newBest ? ' 내 가장 빠른 복구예요!' : ''}${placeText(r.result.board?.me, r.result.record)}` : '확인됐지만 서버에 저장하지 못했어요. 잠시 뒤에 다시 올려 주세요.';
}
/** 저절로 올릴 때의 다시 시도: 짧게. 그래도 안 되면 단추가 보이고, 타이틀로 돌아올 때 또 한다 */
const SHORT = [2000, 6000] as const;
let round: Promise<string> | null = null;
/** 타이틀에서 남은 것을 올리는 중인가 (기록 사이의 틈 · 이름을 보내는 동안까지) */
export const leaving = () => round !== null;
/**
 * 타이틀에서: 남은 기록을 하나씩 올리고, 서버에 닿지 못한 이름을 보낸다. on = 보이는 것이 달라졌을 때. 돌려주는 값은 타이틀에 보일 한 줄이다.
 * auto = 저절로 하는 것: 올리거나 저장하지 못했으면 말하지 않는다 (올리지 못한 기록이 있다는 줄이 이미 있다)
 */
export function sendLeft(auto: boolean, on: () => void): Promise<string> {
  return round ??= (async () => {
    const done: Sent[] = [];
    for (const { token } of pendings()) {
      while (flying.size) await Promise.all(flying.values()); // 서버는 한 주소에서 하나씩만 받는다
      const p = pendings().find(x => x.token === token); if (!p) continue; // 앞의 것이 오가는 사이에 끝났다
      const job = post(p, true, auto ? SHORT : []); on(); done.push(await job); on();
    }
    if (auto) await sendName();
    // 새 최고 기록이 여럿이면 마지막 것이 가장 빠르고, 그 답의 순위가 지금 내 자리다
    const good = done.filter(s => stored(s.r)), show = good.filter(s => s.newBest).at(-1) ?? good.at(-1) ?? done.find(s => s.r.kind === 'refused' || (s.r.kind === 'ok' && !auto)) ?? (auto ? undefined : done[0]);
    return show ? sentText(show, good.length) : '';
  })().finally(() => { round = null; });
}
