// 판을 시작하기 전후의 일: 판 토큰 청하기, 하던 판 되살리기, 조준 각도 재기.
import { TICK } from '../../shared/game.ts';
import { inputsOf } from '../../shared/replay.ts';
import type { Scene3D } from '../scene.ts';
import { Session, type SavedRun } from '../session.ts';
import { ClockMarks } from '../story/index.ts';
import type { Input } from './input.ts';
import { startRun, type Start } from './net.ts';

/** 판 토큰: 시작을 누르는 순간 청한다. 프롤로그가 흐르는 동안 자고 있던 서버가 깨어난다 */
export class Ticket {
  private ctl = new AbortController(); private answer: Start | null = null; private on: ((s: Start) => void) | null = null;
  constructor() { void startRun(this.ctl.signal).then(s => this.settle(s)); }
  private settle(s: Start) { if (this.answer) return; this.answer = s; const f = this.on; this.on = null; f?.(s); }
  get ready() { return this.answer !== null; }
  /** 답이 오면(이미 왔으면 바로) 부른다. 마지막에 청한 것 하나만 듣는다 */
  then(on: (s: Start) => void) { if (this.answer) on(this.answer); else this.on = on; }
  /** 더 기다리지 않는다: 기록 없이 시작한다 */
  giveUp() { this.settle({ kind: 'offline' }); this.ctl.abort(); }
  /** 시작하지 않는다 */
  drop() { this.on = null; this.giveUp(); }
}

/** 하던 판: 저장해 둔 입력을 처음부터 다시 넣어 같은 자리로 돌아온다. 화면이 멈추지 않게 조금씩 나눠서 한다 */
export async function bringBack(v: SavedRun, on: (percent: number) => void): Promise<{ run: Session; marks: ClockMarks }> {
  const run = new Session(v.seed, v.token, v.startedAt), marks = new ClockMarks(), it = inputsOf(v.log); let n = 0;
  for (;;) {
    const t0 = performance.now();
    while (performance.now() - t0 < 14) {
      const x = it.next(); if (x.done || run.won) return { run, marks };
      run.tick(x.value); marks.frame(run.snap, run.runner.state.events, TICK); n++;
    }
    on(Math.floor(n / v.log.ticks * 100)); await new Promise(f => requestAnimationFrame(f));
  }
}

/** 조준 각도. 화면이 흔들린 만큼은 뺀다: 흔들림이 조준을 밀지 않게 */
export function aimAngle(p: { x: number; y: number; crouch: boolean }, m: Input['mouse'], scene: Scene3D, cv: HTMLElement): number {
  const w = scene.aimPoint(m.x, m.y, cv.clientWidth, cv.clientHeight);
  return Math.atan2(w.y - (p.y - (p.crouch ? 18 : 36)), w.x - p.x);
}
