// 사건 기록(도감) · 조작 방법 창
import { CODEX, CODEX_GROUP } from '../story/index.ts';
import { Dialog } from './dialog.ts';
import { beep, cap, el, text } from './dom.ts';
import { PICTURE } from './pictures.ts';
import { faceOf, ICON, sprite } from './sprites.ts';
import type { NameSet } from './store.ts';

/** 항목의 그림. 못 만난 것은 물음표 */
const picture = (id: string, open: boolean) => (!open ? el('span.q', '?') : PICTURE[id] ? sprite(PICTURE[id]) : faceOf(id));

export function openCodex(met: NameSet): Dialog {
  const d = new Dialog('사건 기록', { cls: 'codex' }), name = el('h3'), body = el('div.cbody2'), hint = el('p.chint'), pic = el('div.cpic'),
    all = CODEX.filter(c => !c.after), got = all.filter(c => met.has(c.id)).length;
  const show = (i: number) => {
    // 나중에 알게 된 것은 같은 쪽에 덧붙인다
    const c = all[i], open = met.has(c.id), more = CODEX.filter(q => q.after === c.id && met.has(q.id)).map(q => q.body);
    text(name, open ? c.name : '???'); text(hint, !open && c.hint ? `열리는 때: ${c.hint}` : ''); pic.replaceChildren(picture(c.id, open));
    body.replaceChildren(...(open ? [c.body, ...more] : ['아직 만나지 못했어요.']).map((t, k) => el(k ? 'p.after' : 'p', t)));
  };
  const list = el('div.clist'); let group = '', first = true;
  all.forEach((c, i) => {
    if (c.group !== group) { group = c.group; list.append(el('h4', CODEX_GROUP[c.group] ?? group)); }
    const open = met.has(c.id), b = el('button.ci', picture(c.id, open), el('span', open ? c.name : '???')); b.type = 'button'; if (!open) b.classList.add('locked');
    if (first && open) { b.dataset.first = '1'; first = false; }
    b.addEventListener('focus', () => show(i));
    b.addEventListener('mousemove', e => { if ((e.movementX || e.movementY) && document.activeElement !== b) b.focus({ preventScroll: true }); });
    b.addEventListener('click', () => { b.focus(); beep.play('read'); }); list.append(b);
  });
  if (CODEX.length) {
    d.body.append(list, el('div.cpage', pic, name, body, hint, el('p.count', `모은 기록 ${got} / ${all.length}`))); show(Math.max(0, all.findIndex(c => met.has(c.id))));
  }
  else d.body.append(el('p', '아직 적힌 것이 없어요.'));
  d.open(); list.querySelector('[data-first]')?.scrollIntoView({ block: 'center' }); return d; // 처음 고르는 것은 만난 것이다: 앞쪽이 모두 잠겨 있으면 목록 아래에 있다
}

const HOW: { title: string; rows: [string[], string][] }[] = [
  { title: '움직이기', rows: [[['A', 'D'], '걷기'], [['W'], '뛰기'], [['S'], '숙이기 · 책상 뒤에 숨기'], [['E'], '문 · 불 · 탄창 줍기']] },
  { title: '싸우기', rows: [[['클릭'], '쏘기'], [['V'], '붙어서 제압 (우클릭도 돼요)'], [['Shift', 'C'], '집중: 누르는 동안 느려져요'], [['Q'], '꾹 눌러 남은 탄 보기']] },
];
/** 조작 방법: 장전 순서를 한눈에 */
export function openControls(): Dialog {
  const d = new Dialog('조작 방법', { cls: 'how' }), step = (k: string, t: string) => el('div.hs', cap(k), el('span', t));
  const to = () => sprite(ICON.arrow, 1, { r: '#f9e2af' }), seq = el('div.seq', step('R', '빼기'), to(), step('1~4', '쥐기'), to(), step('F', '꽂기'), to(), step('Space', '당기기'));
  d.body.append(el('div.hgrid', ...HOW.map(g => el('section', el('h3', g.title), ...g.rows.map(([k, t]) => el('div.hr', el('span.keys', ...k.map(cap)), el('span', t)))))),
    el('h3', '장전하기'), seq, el('p.dim', '슬라이드가 뒤로 멈추면 탄창이 빈 거예요. 총이 걸리면 Space 로 당겨서 풀어요. G 는 쥔 탄창을 칸에 다시 넣어요.'), el('p.dim', '붉은 선이 겨누면, 선이 하얘지기 직전에 뛰어요. 앞에 책상이 있으면 숙여서 숨어요.'),
    el('p.dim', '두 방 맞으면 그 방 처음부터예요. 남은 탄은 화면에 안 나와요. 직접 세세요.'));
  const x = el('button.bt.go', '닫기'); x.type = 'button'; x.addEventListener('click', () => { beep.play('back'); d.close(); }); d.body.append(el('div.btns', x)); d.open(); return d;
}
