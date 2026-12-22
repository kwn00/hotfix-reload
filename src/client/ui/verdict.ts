// 끝난 판의 뒤처리: 셈을 정리하고, 서버로 올려 확인받고, 확인되면 최고 기록을 바꾼다. 올리지 못한 기록은 브라우저에 남겨 다시 올린다.
import { APP_VERSION } from '../../shared/releases.ts';
import type { Session } from '../session.ts';
import { coffee, report, type ClockMarks, type Report, type RunSummary, type Verify } from '../story/index.ts';
import { upload, type Upload } from './net.ts';
import { bestSplits, K, readPending, saveBest, set, get, type Pending } from './store.ts';

const today = () => { const d = new Date(); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
export const pendingRun = () => readPending(get(K.pending), APP_VERSION, Date.now());

export class Verdict {
  readonly sum: RunSummary; verify: Verify = 'offline'; why = ''; newBest = false;
  /** 이번 판 앞의 내 최고 구간 (비교용) */
  readonly before = bestSplits();
  private pending: Pending | null = null;
  constructor(run: Session, private marks: ClockMarks, private changed: () => void) {
    const s = run.snap; this.sum = { record: s.record, time: s.time, deaths: s.deaths, kills: s.kills, splits: [...run.splits], stats: { ...run.stats }, verified: false };
    set(K.run, null); set(K.cleared, '1'); this.remember();
    if (!run.token) return;
    this.verify = 'checking'; this.pending = { token: run.token, log: run.recorder.log(), sum: this.sum, at: Date.now(), version: APP_VERSION };
    set(K.pending, JSON.stringify(this.pending)); void this.send(false);
  }
  /** 다음에 타이틀에서 보여 줄 지난 보고서 */
  private remember() { set(K.last, JSON.stringify({ record: this.sum.record, deaths: this.sum.deaths, coffee: coffee(this.sum.record)[0] })); }
  retry() { if (this.pending) { this.verify = 'checking'; this.changed(); void this.send(true); } }
  private async send(resent: boolean) {
    const p = this.pending!, r = await upload(p.token, p.log, resent); this.why = '';
    if (r.kind === 'ok') {
      Object.assign(this.sum, { record: r.result.record, deaths: r.result.deaths, kills: r.result.kills, time: r.result.time, verified: true });
      this.verify = r.result.saved ? 'ok' : 'ok-unsaved'; this.newBest = r.result.won && saveBest(r.result.record, this.sum.splits); this.remember();
    }
    else if (r.kind === 'dup') { this.verify = 'ok'; this.sum.verified = true; this.newBest = saveBest(this.sum.record, this.sum.splits); }
    else { this.verify = 'failed'; this.why = r.why; }
    if (settled(r)) { this.pending = null; set(K.pending, null); }
    this.changed();
  }
  get canRetry() { return !!this.pending; }
  report(): Report { return report({ ...this.sum, marks: this.marks, verify: this.verify, date: today() }); }
}
/** 더 올려도 달라지지 않는가 */
const settled = (r: Upload) => r.kind !== 'retry';

/** 타이틀에서 다시 올리기 */
export async function resend(p: Pending): Promise<string> {
  const r = await upload(p.token, p.log, true, []); if (settled(r)) set(K.pending, null);
  if (r.kind === 'ok') return r.result.won && saveBest(r.result.record, p.sum.splits) ? '확인됐어요. 가장 빠른 복구예요!' : '확인됐어요.';
  if (r.kind === 'dup') { saveBest(p.sum.record, p.sum.splits); return '서버에 이미 도착해 있었어요.'; }
  return r.kind === 'refused' ? `확인받을 수 없는 기록이에요 (${r.why})` : `아직 올리지 못했어요. 잠시 뒤에 다시 해 주세요 (${r.why})`;
}
