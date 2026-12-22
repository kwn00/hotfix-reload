// 결과 = 장애 보고서. 한 줄씩 타자로 찍히고, 도장이 찍히고, 댓글이 늦게 달린다. 스스로 닫히지 않는다.
import { fmtRecord } from '../format.ts';
import type { Report, RunSummary, Verify } from '../story/index.ts';
import { button } from './dialog.ts';
import { arrows, beep, el, show, text } from './dom.ts';
import { faceOf } from './sprites.ts';

export interface ResultActs { again(): void; codex(): void; home(): void; retry(): void; cookie(): void }
/** 막의 마지막 방 번호: 막마다의 시간을 나누는 자리 */
const ACT_END = [4, 9, 14] as const;
/** 막마다 걸린 시간 (기록이 비어 있으면 null) */
export function actTimes(splits: readonly (number | null | undefined)[]): (number | null)[] {
  let from: number | null = 0; return ACT_END.map(i => { const at = splits[i] ?? null, v = at !== null && from !== null ? at - from : null; from = at; return v; });
}
const VERIFY: Record<Verify, string> = {
  checking: '서버가 기록을 처음부터 다시 돌려 보고 있어요', ok: '확인된 기록이에요', 'ok-unsaved': '확인된 기록이에요 (서버에 저장하지는 못했어요)', failed: '서버가 기록을 확인하지 못했어요', offline: '기록 없이 한 판이라 남지 않아요'
};

/** 이만큼(초) Enter · Space · Esc 를 쉬어야 단추가 듣는다: 결말의 글을 넘기던 손이 보고서까지 넘기지 않게 */
const CALM = 0.8;
export interface Shown { best: readonly number[]; cookie: boolean; why: string; newBest: boolean; canRetry: boolean }

export class Result {
  readonly root = el('div.result.hidden');
  private paper = el('div.paper'); private big = el('div.bigtime'); private isBest = el('p.newbest', '가장 빠른 복구!'); private acts = el('div.acts');
  private state = el('p.vstate', el('i.lamp'), el('span')); private why = el('p.dim.why');
  private retry = button('다시 확인받기', () => this.on.retry()); private cookie = button('쿠키 다시 보기', () => this.on.cookie()); private again: HTMLButtonElement;
  private lines: HTMLElement[] = []; private n = 0; private t = 0; private late: HTMLElement[] = []; private hush = 0;

  constructor(private on: ResultActs) {
    this.again = button('다시 하기', () => on.again(), 'go'); const btns = el('div.vbtns', this.again, button('사건 기록', () => on.codex()), button('퇴근하기', () => on.home()), this.cookie);
    this.root.append(this.paper, el('div.rail', el('span.lab', '복구 시간'), this.big, this.isBest, this.acts, this.state, this.why, this.retry, btns)); this.paper.tabIndex = 0;
    this.root.addEventListener('mousedown', () => this.finish());
  }
  get isOpen() { return !this.root.classList.contains('hidden'); }
  /** 다 찍혔는가 (도장 · 댓글까지) */
  private get done() { return this.n >= this.lines.length && !this.late.some(e => e.classList.contains('wait')); }
  /** 보고서가 떠 있는 동안의 키 (main.ts 가 넘겨 준다). 초점은 종이에 두고, 화살표 · Tab · Enter 로 단추에 간다 */
  key(e: KeyboardEvent) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'Escape') {
      const deaf = !this.done || this.hush > 0; if (deaf) { this.finish(); this.hush = CALM; }
      if (deaf || e.repeat) { e.preventDefault(); return; }
      if (e.code === 'Escape') { this.on.home(); return; }
      if (document.activeElement instanceof HTMLButtonElement) return; // 고른 단추가 눌린다
      e.preventDefault(); this.again.focus(); this.hush = CALM; return;
    }
    if (document.activeElement === this.paper) { // 위아래는 종이를 넘기고, 좌우는 단추로
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); this.again.focus(); beep.play('move'); }
    } else arrows(this.root.querySelector<HTMLElement>('.rail')!, e, () => beep.play('move'));
    this.finish();
  }

  /** all = 처음부터 다 찍힌 채로 (지난 보고서를 다시 볼 때) */
  open(sum: RunSummary, r: Report, verify: Verify, o: Shown, all = false) {
    show(this.root, true); this.update(sum, r, verify, o, false); this.lines = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-l]'));
    this.late = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-late]'));
    for (const e of [...this.lines, ...this.late]) e.classList.add('wait'); this.n = 0; this.t = -0.4; this.paper.scrollTop = 0; this.hush = CALM;
    if (all) { for (const e of [...this.lines, ...this.late]) e.classList.remove('wait'); this.n = this.lines.length; }
    this.paper.focus({ preventScroll: true });
  }
  close() { show(this.root, false); }

  /** 서버의 답이 오면 숫자 · 확인한 사람을 바꾼다. 이미 찍힌 줄은 그대로 둔다 */
  update(sum: RunSummary, r: Report, verify: Verify, o: Shown, keep = true) {
    const shown = keep ? this.n : 0, stamped = this.late.map(e => !e.classList.contains('wait')); this.paper.replaceChildren(...this.sheet(r));
    this.lines = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-l]')); this.late = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-late]'));
    if (keep) { this.lines.forEach((e, i) => e.classList.toggle('wait', i >= shown)); this.late.forEach((e, i) => e.classList.toggle('wait', !stamped[i])); }
    text(this.big, fmtRecord(sum.record)); show(this.isBest, o.newBest);
    const mine = actTimes(sum.splits), best = actTimes(o.best);
    this.acts.replaceChildren(
      ...mine.map(
        (v, i) => {
          const d = v !== null && best[i] !== null ? v - best[i]! : null, e = el('b', d === null ? '' : `${d <= 0 ? '▼' : '▲'} ${(Math.abs(d) / 1000).toFixed(1)}`);
          if (d !== null) e.className = d <= 0 ? 'good' : 'slow'; return el('p', el('span.lab', `${i + 1}막`), el('span', v === null ? '-' : fmtRecord(v)), e);
        }
      )
    );
    this.state.className = `vstate ${verify}`; text(this.state.querySelector('span')!, VERIFY[verify]); text(this.why, verify === 'failed' ? o.why : '');
    show(this.why, !!this.why.textContent); show(this.retry, verify === 'failed' && o.canRetry); show(this.cookie, o.cookie);
  }
  private sheet(r: Report): HTMLElement[] {
    const L = <T extends HTMLElement>(e: T) => { e.dataset.l = '1'; return e; }, late = <T extends HTMLElement>(e: T) => { e.dataset.late = '1'; return e; };
    const sec = (s: Report['sections'][number]) => el('section', L(el('h3', s.title)), ...s.lines.map(t => L(el('p', t))));
    return [
      L(el('h1', r.title)), el('div.stamps', ...r.stamps.map(t => late(el('b.stamp', t)))),
      el(
        'div.cols',
        el(
          'div', el('dl', ...r.head.map(([k, v]) => L(el('div', el('dt', k), el('dd', v))))),
          el(
            'section', L(el('h3', '시간표')), L(el('div.tl.th', ...r.columns.map(t => el('span', t)))),
            ...r.timeline.map(([a, b, c]) => L(el('div.tl', el('span', a), el('span.lie', b), el('span', c))))
          )
        ),
        el('div', ...r.sections.map(sec), ...(r.coffee ? [L(el('p.coffee', r.coffee))] : []))
      ),
      L(el('p.sign', r.sign)), ...(r.comment ? [late(el('div.comment', faceOf('maru'), el('span', r.comment)))] : []),
    ];
  }
  frame(dt: number) {
    if (!this.isOpen) return; this.t += dt; this.hush = Math.max(0, this.hush - dt);
    const n = Math.min(this.lines.length, Math.max(0, Math.floor(this.t / 0.075)));
    if (n > this.n) {
      for (let i = this.n; i < n; i++) this.lines[i].classList.remove('wait'); if (n % 2) beep.play('type'); this.n = n;
      if (n === this.lines.length) this.t = Math.max(this.t, 0);
    }
    if (this.n >= this.lines.length && this.late.some(e => e.classList.contains('wait'))) {
      const since = this.t - this.lines.length * 0.075;
      this.late.forEach(
        (e, i) => {
          const at = e.classList.contains('comment') ? 1.5 : 0.35 + i * 0.45;
          if (since > at && e.classList.contains('wait')) { e.classList.remove('wait'); beep.play(e.classList.contains('comment') ? 'chat' : 'card'); }
        }
      );
    }
  }
  /** 아무 데나 누르면 끝까지 보여 준다 */
  finish() { if (this.n < this.lines.length) this.t = this.lines.length * 0.075; }
}
