// 틱을 멈추고 보여 주는 카드: 방 이름 · 막 · 보스. 보여 주기만 하고, 언제 판을 다시 돌릴지는 main.ts 가 정한다.
import type { Card } from '../contracts.ts';
import { beep, cap, cls, el, show, text } from './dom.ts';

export type CardKind = 'room' | 'act' | 'boss';
export class Cards {
  readonly root = el('div.card.hidden');
  private over = el('p.over'); private title = el('h2'); private sub = el('p.sub'); private line = el('p.quote'); private fill = el('i.fill');
  private bar = el('div.bar', this.fill);
  private go = el('p.go', cap('아무 키'), '누르면 시작해요'); private kind: CardKind = 'room'; private t = 0;
  constructor(parent: HTMLElement) {
    this.root.append(el('i.dz.top'), el('div.cbody', this.over, this.title, this.bar, this.sub, this.line), this.go, el('i.dz.bot')); parent.append(this.root);
  }

  open(kind: CardKind, c: Card) {
    this.kind = kind; this.t = 0; this.root.className = `card ${kind}`; text(this.over, c.over); text(this.title, c.title); text(this.sub, c.sub); text(this.line, c.line ?? '');
    show(this.line, !!c.line); show(this.sub, !!c.sub); show(this.bar, kind === 'boss'); this.fill.style.width = '0%'; show(this.go, false);
    beep.play(kind === 'boss' ? 'boss' : 'card');
  }
  /** ready: 이제 키를 받는다 (안내를 띄운다) */
  frame(dt: number, ready: boolean) {
    if (!this.isOpen) return; this.t += dt;
    if (this.kind === 'boss') this.fill.style.width = `${Math.max(0, Math.min(14, Math.floor((this.t - 0.7) / 0.7 * 14))) / 14 * 100}%`;
    if (ready && this.go.classList.contains('hidden')) show(this.go, true);
  }
  get isOpen() { return !this.root.classList.contains('hidden') && !this.root.classList.contains('out'); }
  close() { if (!this.isOpen) return; cls(this.root, 'out', true); setTimeout(() => { if (this.root.classList.contains('out')) this.root.className = 'card hidden'; }, 220); }
  hide() { this.root.className = 'card hidden'; }
}
