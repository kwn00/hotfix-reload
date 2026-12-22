// 이야기 장면의 틀: 아래 띠에 말하는 사람과 글(한 글자씩), 위에는 그림 속 화면의 글과 도는 벽시계. 장면의 진행 · 빛은 story 의 Stage 가 한다.
import type { ChatLine, Shot } from '../contracts.ts';
import { button } from './dialog.ts';
import { beep, cap, cls, el, show, text } from './dom.ts';
import { speaker } from './console.ts';
import { WallFace } from './hud.ts';
import { faceOf, ICON, sprite } from './sprites.ts';

/** 한 글자를 찍는 시간(초) */
const CHAR = 0.034;
/** 채널에 보이는 이름 → 말하는 사람 */
const NAMES: Record<string, string> = { 마루: 'maru', 나래: 'narae', 신입: 'sin', 안내: 'pa', 채널: 'sys' };

export class SceneView {
  readonly root = el('div.story.hidden');
  private face = el('div.sface'); private name = el('b.sname'); private old = el('div.sold'); private body = el('p.stext');
  private more = el('span.more', sprite(ICON.next)); private pips = el('div.spips');
  private clock = new WallFace(); private rows = el('div.mrows');
  private monitor = el('div.monitor.hidden', el('div.mhead', el('i'), el('i'), el('i')), this.clock.root, this.rows); private noteText = el('p');
  private note = el('div.snote.hidden', this.noteText);
  private full = ''; private n = 0; private t = 0; private lineKey = ''; private capped = false;
  /** 대사 없는 컷에서 다 올라와야 하는 화면 글의 줄 수 · 벽에 진짜 시계가 있는 컷인가 · 지금 떠 있는 알림 */
  private rowsAll = 0; private wallShot = false; private waitKey = '';
  readonly skip = el('button.skip', '건너뛰기', cap('Esc'));
  constructor(parent: HTMLElement) {
    this.root.append(
      el('div.sbar'), el('div.mbox', this.monitor, this.note), el('div.sbox', this.face, el('div.sbody', this.name, this.old, this.body), this.more), this.pips, this.skip
    );
    parent.append(this.root); this.skip.type = 'button';
  }
  open() { show(this.root, true); this.lineKey = '-'; this.line(null); this.wait(null); }
  close() { show(this.root, false); this.live([], null, 0); this.wait(null); }

  shot(s: Shot, i: number, total: number) {
    // 방 안의 벽시계를 비추는 컷: 큰 숫자판은 두지 않고 글도 아래로 내려 벽시계를 가리지 않는다
    this.rowsAll = s.lines.length ? 0 : s.screen?.length ?? 0; this.wallShot = !!s.clock && !s.set; cls(this.root, 'low', this.wallShot);
    if (this.pips.childElementCount !== total) this.pips.replaceChildren(...Array.from({ length: total }, () => el('i')));
    Array.from(this.pips.children).forEach((e, k) => { e.className = k < i ? 'done' : k === i ? 'now' : ''; }); this.rows.replaceChildren(); this.old.replaceChildren();
  }
  /** 그림 속 화면의 글 (매 프레임. 줄이 늘거나 숫자가 바뀐다) · 도는 벽시계 */
  live(lines: readonly string[], clock: { text: string; done: boolean } | null, now: number) {
    show(this.monitor, lines.length > 0 || !!clock); show(this.clock.root, !!clock && !this.wallShot);
    if (this.rowsAll) show(this.more, lines.length >= this.rowsAll); // 화면 글이 다 올라온 뒤에 넘기라고 알린다
    if (clock) this.clock.set({ text: clock.text, spin: !clock.done, blink: false, strike: false }, now);
    while (this.rows.childElementCount > lines.length) this.rows.lastElementChild!.remove();
    lines.forEach((t, k) => {
      const old = this.rows.children[k] as HTMLElement | undefined; if (old?.dataset.t === t) return;
      const pct = /(\d+)%$/.exec(t);
      if (old && pct) {
        old.dataset.t = t; text(old.firstElementChild as HTMLElement, t); (old.lastElementChild!.firstElementChild as HTMLElement).style.width = `${pct[1]}%`; return;
      }
      // '이름: 글' 이면 얼굴을 붙이고 이름에 그 사람의 색을 칠한다
      const m = /^(\S{1,4}): (.+)$/.exec(t), id = m ? NAMES[m[1]] : undefined;
      if (old && !id && !old.childElementCount) { old.dataset.t = t; text(old, t); return; } // 도는 시계: 글만 바꾼다 (줄을 새로 만들면 올라오는 움직임이 되풀이된다)
      const e = el('p'); e.dataset.t = t; if (/^[~$]/.test(t)) e.className = 'cmd';
      if (m && id) {
        const b = el('b', m[1]); b.style.color = speaker(id).color; e.append(faceOf(id), b, el('span', m[2]));
      } else if (pct) { const f = el('i.fill'); f.style.width = `${pct[1]}%`; e.append(el('span', t), el('span.pbar', f)); } else e.textContent = t;
      if (old) old.replaceWith(e); else { this.rows.append(e); beep.play('chat'); }
    });
  }
  /** 그림 아래의 작은 알림 (서버를 기다리는 중). 매 프레임 부르므로 바뀌었을 때만 다시 만든다 (단추가 계속 갈리면 눌리지 않는다) */
  wait(t: string | null, act?: { label: string; on: () => void }) {
    const key = t ? `${t}|${act?.label ?? ''}` : ''; if (key === this.waitKey) return; this.waitKey = key;
    show(this.note, !!t); if (t) { text(this.noteText, t); this.note.replaceChildren(this.noteText, ...(act ? [button(act.label, act.on, 'small')] : [])); }
  }

  line(l: ChatLine | null) {
    const key = l ? `${l.who}|${l.text}` : ''; if (key === this.lineKey) return; this.lineKey = key;
    // 자막은 같은 컷 안에서 쌓인다 (앞줄은 흐리게)
    const cap = l?.who === 'cap'; if (cap && this.capped && this.full) this.old.append(el('p', this.full)); else if (!cap) this.old.replaceChildren(); this.capped = cap;
    this.full = l?.text ?? ''; this.n = 0; this.t = 0; text(this.body, ''); show(this.more, !l);
    const p = l ? speaker(l.who) : null, named = !!p && !!p.name && l!.who !== 'cap'; cls(this.root, 'narr', !named); text(this.name, named ? p.name : '');
    if (named) { this.name.style.color = p.color; this.face.replaceChildren(faceOf(l!.who, 3)); this.face.style.setProperty('--who', p.color); }
  }
  frame(dt: number) {
    if (this.n >= this.full.length) return;
    this.t += dt; const n = Math.min(this.full.length, Math.floor(this.t / CHAR)); if (n === this.n) return;
    if (n % 2 === 0 && this.full[n - 1] !== ' ') beep.play('type'); this.n = n; text(this.body, this.full.slice(0, n)); if (n >= this.full.length) show(this.more, true);
  }
  /** 글이 다 나왔으면 true. 아니면 다 보여 주고 false */
  finish(): boolean { if (this.n >= this.full.length) return true; this.n = this.full.length; text(this.body, this.full); show(this.more, true); return false; }
}
