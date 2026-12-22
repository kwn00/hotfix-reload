// 서버를 기다리는 화면: 배포 막대가 99% 에 서 있다. 오래 걸리면 기록 없이 바로 시작할 수 있다.
import { button } from './dialog.ts';
import { el, show } from './dom.ts';

export class Wait {
  readonly root = el('div.waiting.hidden'); private fill = el('i.fill'); private btns = el('div.btns.hidden'); private timer = 0;
  constructor(parent: HTMLElement) {
    this.root.append(
      el('div.wbox', el('p.cmd', '~/prod (main) $ deploy'), el('div.bar', this.fill), el('p', '배포 중… 99%'), el('p.dim', '서버를 깨우는 중이에요. 금요일 밤이라 서버도 졸려요.'), this.btns)
    );
    this.root.setAttribute('role', 'status'); parent.append(this.root);
  }
  open(offline: () => void, cancel: () => void) {
    show(this.root, true); show(this.btns, false); this.btns.replaceChildren(button('기록 없이 바로 시작', offline, 'go'), button('취소', cancel)); this.btns.dataset.row = '1';
    clearTimeout(this.timer); this.timer = window.setTimeout(() => { show(this.btns, true); this.btns.querySelector('button')?.focus(); }, 4000);
  }
  close() { clearTimeout(this.timer); show(this.root, false); }
}
