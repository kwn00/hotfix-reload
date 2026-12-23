// 결과 = 장애 보고서. 한 줄씩 타자로 찍히고, 도장이 찍히고, 댓글이 늦게 달린다. 스스로 닫히지 않는다.
import { actTimes } from '../../shared/board.ts';
import { fmtRecord } from '../format.ts';
import { FILM, REPORT, type Report, type RunSummary, type Verify } from '../story/index.ts';
import { button } from './dialog.ts';
import { arrows, beep, el, show, text } from './dom.ts';
import { boxText, RankBox, type Placed } from './rankbox.ts';
import { faceOf } from './sprites.ts';

export interface ResultActs { again(): void; board(): void; codex(): void; home(): void; retry(): void; cookie(): void; name(): void; film(): void }
const B = REPORT.buttons;
const VERIFY: Record<Verify, string> = {
  checking: '서버가 기록을 다시 돌려 보고 있어요', ok: '확인된 기록이에요', 'ok-unsaved': '확인된 기록이에요 (서버에 저장하지는 못했어요)', failed: '서버가 기록을 확인하지 못했어요', offline: '기록 없이 한 판이라 남지 않아요'
};

/** 이만큼(초) Enter · Space · Esc 를 쉬어야 단추가 듣는다: 결말의 글을 넘기던 손이 보고서까지 넘기지 않게 */
const CALM = 0.8;
export interface Shown extends Placed { best: readonly number[]; cookie: boolean; why: string; newBest: boolean; canRetry: boolean; /** 다시 볼 수 있는가 (방금 끝낸 판) */ film: boolean }

export class Result {
  readonly root = el('div.result.hidden');
  private paper = el('div.paper'); private big = el('div.bigtime'); private isBest = el('p.newbest', '내 가장 빠른 복구!'); private acts = el('div.acts');
  private state = el('p.vstate', el('i.lamp'), el('span')); private why = el('p.dim.why');
  private box = new RankBox(() => this.on.name()); private retry = button(B.retry, () => this.on.retry()); private cookie = button(B.cookie, () => this.on.cookie()); private again: HTMLButtonElement;
  private film = button(B.film, () => { if (!this.busy) this.on.film(); }); private busy = false;
  private lines: HTMLElement[] = []; private n = 0; private t = 0; private late: HTMLElement[] = []; private marks: HTMLElement[] = []; private hush = 0; private fresh = 0;
  /** 확인받는 중에 편 보고서: '내 가장 빠른 복구!' 의 자리를 끝까지 비워 둔다. 답이 왔을 때 아래 단추가 밀리면 잘못 누른다 */
  private slot = false;
  /** 타이틀에서 다시 편 지난 보고서: 입력 기록이 남아 있지 않아 다시 볼 수 없다 (아직 확인받는 중이라 남아 있어도 같게) */
  private old = false;

  constructor(private on: ResultActs) {
    const two = (...b: HTMLElement[]) => { const r = el('div.two', ...b); r.dataset.row = '1'; return r; }; this.again = button(B.again, () => on.again(), 'go');
    const btns = el('div.vbtns', this.again, this.film, two(button(B.board, () => on.board()), button(B.codex, () => on.codex())), two(button(B.home, () => on.home()), this.cookie));
    this.root.append(this.paper, el('div.rail', el('span.lab', '복구 시간'), this.big, this.isBest, this.acts, this.state, this.why, this.box.root, this.retry, btns)); this.paper.tabIndex = 0;
    this.root.addEventListener('mousedown', () => this.finish());
    // 결말을 마우스로 넘기던 손도 같다: 보고서가 뜨자마자 그 자리에 있던 단추(다시 하기 · 이름 적기)를 누르지 않게
    this.root.addEventListener('click', e => { if (this.fresh > 0) { e.stopPropagation(); e.preventDefault(); this.fresh = CALM; } }, true);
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

  /** 위에 떴던 창이 닫혔다: 다시 쉬어야 단추가 듣는다. paper = 초점을 부른 단추가 아니라 종이로 (이름을 적은 Enter 의 다음 Enter 가 이름 창을 또 열지 않게) */
  calm(paper: boolean) { this.hush = CALM; if (paper || !this.root.contains(document.activeElement)) this.paper.focus({ preventScroll: true }); }

  /** all = 처음부터 다 찍힌 채로 (지난 보고서를 다시 볼 때) */
  open(sum: RunSummary, r: Report, verify: Verify, o: Shown, all = false) {
    this.old = all; show(this.root, true); this.slot = verify === 'checking'; this.update(sum, r, verify, o, false); this.lines = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-l]'));
    this.late = Array.from(this.paper.querySelectorAll<HTMLElement>('[data-late]'));
    for (const e of [...this.lines, ...this.late]) e.classList.add('wait'); this.n = 0; this.t = -0.4; this.paper.scrollTop = 0; this.hush = this.fresh = CALM;
    if (all) { for (const e of [...this.lines, ...this.late]) e.classList.remove('wait'); this.n = this.lines.length; }
    this.paper.focus({ preventScroll: true });
  }
  close() { show(this.root, false); }
  /** 이 판을 되살려 보는 중 (보통 눈 깜짝할 사이). 그동안 또 눌러도 처음부터 다시 하지 않는다 */
  opening(on: boolean) { this.busy = on; text(this.film, on ? FILM.open.wait : B.film); }

  /** 서버의 답이 오면 숫자 · 확인한 사람을 바꾼다. 이미 찍힌 줄은 그대로 둔다 */
  update(sum: RunSummary, r: Report, verify: Verify, o: Shown, keep = true) {
    const next = this.sheet(r), of = (l: ParentNode[], q: string) => l.flatMap(e => Array.from(e.querySelectorAll<HTMLElement>(q)));
    // 답은 여러 번 온다(확인 · 순위 · 이름). 글이 달라진 줄만 바꾼다: 종이를 새로 깔면 찍힌 도장이 그때마다 다시 찍힌다
    if (keep) { const hold = el('div', ...next); of([hold], '[data-l], [data-late]').forEach((e, i) => { const old = this.marks[i]; if (old && old.textContent !== e.textContent) { e.classList.toggle('wait', old.classList.contains('wait')); old.replaceWith(e); } }); }
    else this.paper.replaceChildren(...next);
    this.marks = of([this.paper], '[data-l], [data-late]'); this.lines = of([this.paper], '[data-l]'); this.late = of([this.paper], '[data-late]');
    text(this.big, fmtRecord(sum.record)); show(this.isBest, o.newBest || this.slot); this.isBest.classList.toggle('off', !o.newBest);
    const mine = actTimes(sum.splits), best = actTimes(o.best);
    this.acts.replaceChildren(
      ...mine.map(
        (v, i) => {
          const d = v !== null && best[i] !== null ? v - best[i]! : null, same = d !== null && Math.abs(d) < 50; // 0.0 으로 보일 만큼 같으면 빠르다고 하지 않는다 (순위 창과 같다)
          const e = el('b', d === null ? '' : same ? '=' : `${d < 0 ? '▼' : '▲'} ${(Math.abs(d) / 1000).toFixed(1)}`); if (d !== null && !same) e.className = d < 0 ? 'good' : 'slow'; return el('p', el('span.lab', `${i + 1}막`), el('span', v === null ? '-' : fmtRecord(v)), e);
        }
      )
    );
    const box = boxText(o, verify, sum.record); this.state.className = `vstate ${verify}`; text(this.state.querySelector('span')!, VERIFY[box && verify === 'ok-unsaved' ? 'ok' : verify]); // 저장하지 못한 것은 상자가 말한다
    text(this.why, verify === 'failed' ? o.why : '');
    show(this.why, !!this.why.textContent); show(this.retry, o.canRetry && (verify === 'failed' || verify === 'ok-unsaved')); text(this.retry, verify === 'failed' ? B.retry : B.resend); show(this.cookie, o.cookie); show(this.film, o.film && !this.old);
    this.box.update(box); const at = document.activeElement; if (at instanceof HTMLElement && this.root.contains(at) && at.offsetParent === null) this.paper.focus({ preventScroll: true }); // 고르고 있던 단추가 사라졌다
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
    if (!this.isOpen) return; this.t += dt; this.hush = Math.max(0, this.hush - dt); this.fresh = Math.max(0, this.fresh - dt);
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
