// 창: 브라우저의 <dialog> 를 쓴다 (초점 가두기 · Esc 로 닫기 · 닫으면 부른 단추로 초점이 돌아간다). 모양은 픽셀 창틀.
import { arrows, beep, cap, el } from './dom.ts';
import { ICON, sprite } from './sprites.ts';

/** 한글을 조립하는 중에 누른 키는 글자를 끝내는 것이지 고르거나 닫는 것이 아니다 (229 는 조립이 끝난 것으로 먼저 알려 주는 브라우저) */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

/** 잇달아 누른 Esc 는 한 번으로 본다(ms): 창을 닫은 손이 그 뒤에 있던 것(보고서 · 멈춤 메뉴 · 밑의 창)까지 닫거나, Esc 로 연 창을 그 손이 도로 닫지 않게 */
const TWICE = 400; let esc: KeyboardEvent | null = null;
/** 마지막으로 받은 Esc 뒤로 창이 열리거나 닫혔는가. 창과 상관없는 Esc(장면 건너뛰기 등)는 건드리지 않는다 */
let turned = false;
globalThis.addEventListener?.('keydown', e => { // 시험(node)에는 없다
  if (e.code !== 'Escape' || e.repeat || composing(e)) return; if (turned && esc !== null && e.timeStamp - esc.timeStamp < TWICE) { e.preventDefault(); e.stopImmediatePropagation(); return; } // 듣지 않은 것은 세지 않는다: 계속 두드리면 0.4초마다 하나씩은 듣는다
  esc = e; turned = false;
}, true);

type Keys = readonly (readonly [key: string, does: string])[];
export class Dialog {
  readonly root = el('dialog.dlg'); readonly body = el('div.dbody'); private foot = el('div.dfoot');
  onClose: (() => void) | null = null;
  constructor(title: string, o: { cls?: string; hint?: string; close?: boolean; /** 아래 도움말: [키, 하는 일]. 없으면 고르기 · 확인 · 닫기(hint) */ keys?: Keys } = {}) {
    if (o.cls) this.root.classList.add(...o.cls.split(' '));
    const h = el('h2', title), id = `dlg-${Math.random().toString(36).slice(2, 8)}`; h.id = id; this.root.setAttribute('aria-labelledby', id);
    this.root.tabIndex = -1; // 창 안의 빈 곳을 눌러도 초점이 창에 남는다 (밖으로 나가면 화살표가 듣지 않는다)
    const bar = el('div.dhead', el('i.dots'), h, el('i.dz'));
    if (o.close !== false) {
      const x = el('button.x', sprite(ICON.cross)); x.type = 'button'; x.setAttribute('aria-label', '닫기');
      x.addEventListener('click', () => { beep.play('back'); this.close(); }); bar.append(x);
    }
    this.keys(o.keys ?? [['↑↓', '고르기'], ['Enter', '확인'], ['Esc', o.hint ?? '닫기']]); this.root.append(bar, this.body, this.foot);
    this.root.addEventListener('close', () => { turned = true; this.root.remove(); this.onClose?.(); });
    this.root.addEventListener('keydown', e => {
      e.stopPropagation(); if (composing(e)) { if (e.code === 'Escape') e.preventDefault(); return; }
      if (e.repeat && (e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); return; } // 창을 연 키를 계속 누르고 있는 것은 고른 것이 아니다
      if (e.code === 'Escape') beep.play('back'); else arrows(this.body, e, () => beep.play('move'));
    });
    // 창 바깥(어두운 곳)을 누르면 닫는다
    this.root.addEventListener(
      'mousedown',
      e => {
        if (e.target !== this.root || o.close === false || e.detail > 1) return; // 이 창을 연 단추를 두 번 누른 것은 바깥을 누른 것이 아니다
        const r = this.root.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close();
      }
    );
  }
  get isOpen() { return this.root.open; }
  /** 아래 도움말을 바꾼다 */
  keys(k: Keys) { this.foot.replaceChildren(...k.flatMap(([key, t]) => [cap(key), el('span', t)])); }
  open() {
    if (this.root.open) return; turned = true; esc?.preventDefault(); // 이 창을 연 Esc 가 하던 일(창 닫기)을 이 창에 하지 않게. 지난 것이면 아무 일도 없다
    document.body.append(this.root); this.root.showModal(); const at = (q: string) => this.body.querySelector<HTMLElement>(q);
    (at('[data-first]') ?? at('button:not([disabled]), input') ?? this.root).focus({ preventScroll: true }); // 한 번에 찾으면 처음 고를 것이 아니라 앞에 있는 것이 나온다
  }
  close() { if (this.root.open) this.root.close(); }
}

/** 메뉴 단추: 고르면 왼쪽에 탄 하나가 나타난다 */
export function item(label: string, on: () => void, o: { id?: string; cls?: string; note?: string; back?: boolean } = {}) {
  const b = el('button.mi', el('span.cur', sprite(ICON.round)), el('span.ml', label)); b.type = 'button'; if (o.note !== undefined) b.append(el('span.mn', o.note));
  if (o.id) b.id = o.id; if (o.cls) b.classList.add(...o.cls.split(' '));
  b.addEventListener('click', () => { beep.play(o.back ? 'back' : 'ok'); on(); });
  b.addEventListener(
    'mousemove', e => { if ((e.movementX || e.movementY) && document.activeElement !== b && !b.disabled) { b.focus({ preventScroll: true }); beep.play('move'); } }
  );
  return b;
}
export function button(label: string, on: () => void, cls = '') {
  const b = el('button.bt', label); b.type = 'button'; if (cls) b.classList.add(...cls.split(' ')); b.addEventListener('click', () => { beep.play('ok'); on(); }); return b;
}

/** 물어보는 창: 단추 여러 개 가운데 하나. 그냥 닫으면 cancel 을 부른다 */
export function ask(title: string, lines: string[], choices: { label: string; on: () => void; go?: boolean }[], cancel?: () => void) {
  const d = new Dialog(title, { cls: 'ask', hint: '취소' }); let picked = false;
  const row = el('div.btns', ...choices.map(c => button(c.label, () => { picked = true; d.close(); c.on(); }, c.go ? 'go' : ''))); row.dataset.row = '1';
  d.body.append(...lines.map(t => el('p', t)), row); d.onClose = () => { if (!picked) cancel?.(); }; d.open(); return d;
}
