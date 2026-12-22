// 끝난 판의 뒤처리: 셈을 정리하고, 서버로 올려 확인받고, 확인되면 최고 기록을 바꾼다. 올리지 못한 기록은 브라우저에 남겨 다시 올린다.
import { APP_VERSION } from '../../shared/releases.ts';
import type { Session } from '../session.ts';
import { ClockMarks, coffee, dateText, report, type Report, type RunSummary, type Verify } from '../story/index.ts';
import { upload, type Upload } from './net.ts';
import { bestSplits, K, readLast, readPending, saveBest, set, get, type LastReport, type Pending } from './store.ts';

export const pendingRun = () => readPending(get(K.pending), APP_VERSION, Date.now());
/** 지금 올리는 중인 기록의 수 (타이틀은 그동안 '다시 올리기' 대신 '확인받는 중'으로 보인다) */
let busy = 0;
export const sending = () => busy > 0;
async function send(p: Pending, resent: boolean, waits?: readonly number[]): Promise<Upload> {
  busy++; try { return await upload(p.token, p.log, resent, waits); } finally { busy--; }
}

/** 보고서로 펴 볼 수 있는 것: 방금 끝난 판 또는 지난 판 */
export interface Filed {
  readonly sum: RunSummary; readonly verify: Verify; readonly why: string; readonly newBest: boolean;
  /** 이 판 앞의 내 최고 구간 (비교용) */
  readonly before: readonly number[];
  /** 다시 올리면 확인될 수 있는가 (서버가 거절한 것은 다시 올려도 같다) */
  readonly canRetry: boolean;
  report(): Report; retry(): void;
}

export class Verdict implements Filed {
  readonly sum: RunSummary; verify: Verify = 'offline'; why = ''; newBest = false;
  readonly before = bestSplits();
  private pending: Pending | null = null; private readonly date = dateText(new Date());
  constructor(run: Session, private marks: ClockMarks, private changed: () => void) {
    const s = run.snap; this.sum = { record: s.record, time: s.time, deaths: s.deaths, kills: s.kills, splits: [...run.splits], verified: false };
    set(K.run, null); set(K.cleared, '1');
    if (run.token) {
      this.verify = 'checking'; this.pending = { token: run.token, log: run.recorder.log(), sum: this.sum, startedAt: run.startedAt, version: APP_VERSION };
      set(K.pending, JSON.stringify(this.pending)); void this.send(false);
    }
    this.remember();
  }
  /** 다음에 타이틀에서 보여 줄 지난 보고서 */
  private remember() {
    const l: LastReport = { record: this.sum.record, deaths: this.sum.deaths, coffee: coffee(this.sum.record)[0],
      full: { sum: this.sum, mergeAt: this.marks.mergeAt, monolithAt: this.marks.monolithAt, verify: this.verify, date: this.date, before: this.before } };
    set(K.last, JSON.stringify(l));
  }
  retry() { if (this.pending && this.verify !== 'checking') { this.verify = 'checking'; this.changed(); void this.send(true); } }
  private async send(resent: boolean) {
    const r = await send(this.pending!, resent); this.why = '';
    if (r.kind === 'ok') {
      Object.assign(this.sum, { record: r.result.record, deaths: r.result.deaths, kills: r.result.kills, time: r.result.time, verified: true });
      this.verify = r.result.saved ? 'ok' : 'ok-unsaved'; this.newBest = r.result.won && saveBest(r.result.record, this.sum.splits);
    }
    else if (r.kind === 'dup') { this.verify = 'ok'; this.sum.verified = true; this.newBest = saveBest(this.sum.record, this.sum.splits); }
    else { this.verify = 'failed'; this.why = r.why; }
    if (settled(r)) { this.pending = null; set(K.pending, null); }
    this.remember(); this.changed();
  }
  get canRetry() { return !!this.pending; }
  report(): Report { return report({ ...this.sum, marks: this.marks, verify: this.verify, date: this.date }); }
}
/** 더 올려도 달라지지 않는가 */
const settled = (r: Upload) => r.kind !== 'retry';

/** 지난 보고서를 다시 편다. 올리다 만 것은 '확인하지 못함'이다 (다시 올리는 단추는 타이틀에 있다) */
export function lastReport(): Filed | null {
  const f = readLast(get(K.last))?.full; if (!f) return null;
  const marks = Object.assign(new ClockMarks(), { mergeAt: f.mergeAt, monolithAt: f.monolithAt }), verify = f.verify === 'checking' ? 'failed' : f.verify;
  return {
    sum: f.sum, verify, why: '', newBest: false, before: f.before, canRetry: false, report: () => report({ ...f.sum, marks, verify, date: f.date }), retry() { /* 타이틀에서 */ }
  };
}

/** 타이틀에서 다시 올리기 */
export async function resend(p: Pending): Promise<string> {
  const r = await send(p, true, []); if (settled(r)) set(K.pending, null);
  if (r.kind === 'ok' || r.kind === 'dup') { // 지난 보고서도 확인된 것으로 고친다
    const l = readLast(get(K.last)); if (l?.full && l.full.sum.record === p.sum.record) { l.full.verify = 'ok'; l.full.sum.verified = true; set(K.last, JSON.stringify(l)); }
  }
  if (r.kind === 'ok') return r.result.won && saveBest(r.result.record, p.sum.splits) ? '확인됐어요. 가장 빠른 복구예요!' : '확인됐어요.';
  if (r.kind === 'dup') { saveBest(p.sum.record, p.sum.splits); return '서버에 이미 도착해 있었어요.'; }
  return r.kind === 'refused' ? `확인받을 수 없는 기록이에요 (${r.why})` : `아직 올리지 못했어요. 잠시 뒤에 다시 해 주세요 (${r.why})`;
}
