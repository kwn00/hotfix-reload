// '이름 없이 세기' 창: 무엇을 세는지 말하고, 그 자리에서 끄거나 다시 켠다 (타이틀의 '무엇을 세나요?'). 글은 모두 COUNT 에서 온다.
import { COUNT } from '../story/data-text.ts';
import { Dialog, button } from './dialog.ts';
import { el } from './dom.ts';
import { counting, setCounting } from './trail.ts';

export function openCount(): Dialog {
  const t = COUNT.box, on = counting() === 'on', d = new Dialog(t.title, { cls: 'counts' }), close = button(t.close, () => d.close(), 'go');
  close.dataset.first = ''; // 창을 연 Enter 를 한 번 더 눌러도 바뀌지 않게
  const row = el('div.btns', button(on ? t.off : t.on, () => { setCounting(!on); d.close(); }), close); row.dataset.row = '1';
  d.body.append(...[on ? t.why : t.rest, t.what, t.opens, t.keep, t.stop].map(x => el('p', x)), row); d.open(); return d;
}
