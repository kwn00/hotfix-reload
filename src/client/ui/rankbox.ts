// 장애 보고서의 순위 상자: 이 판이 순위에서 어디쯤인가 + 거기에 적힌 이름. 글은 모두 BOARD(story/data-text.ts)에 있다.
// 확인을 받는 동안에도 자리를 잡고 있고 글만 바뀐다: 답이 왔을 때 아래 단추가 밀리면 잘못 누른다.
import { fmtExact } from '../format.ts';
import { BOARD, fill, type Verify } from '../story/index.ts';
import { button } from './dialog.ts';
import { el, show, text } from './dom.ts';
import { penName, unsent, type MyName } from './ranks.ts';
import type { Rank } from './verdict.ts';

const X = BOARD.box, N = BOARD.note;
/** naming: 이름을 보내는 중 (Filed.naming) */
export interface Placed { rank: Rank; naming: boolean; mine: MyName }
/** big = '12위' · side = 그 옆의 한두 줄 · name = 이름 줄 (undefined 면 줄이 없다, null 이면 이름을 적지 않음) · note = 이름에 대해 할 말. 없으면 판이 남에게 보인다는 말 (이름 창을 열지 않는 사람도 알게) */
export interface BoxText { big: string; side: string[]; name?: string | null; dup?: number; act: string; note: string }
/** 상자에 보일 글. 순위가 없는 판(기록 없이 · 확인 실패)이면 null: 까닭은 바로 위의 상태 줄이 말한다. 지난 보고서에는 이름만 (그사이 순위가 바뀌었을 수 있다) */
export function boxText({ rank, naming, mine }: Placed, verify: Verify, record: number): BoxText | null {
  const me = rank.me, only = (t: string): BoxText => ({ big: '', side: [t], act: '', note: '' });
  if (rank.state === 'none' && verify !== 'ok') return null;
  if (rank.state === 'unsaved') return only(X.unsaved); if (me?.hidden === 'all') return only(X.out);
  // '적어 뒀어요'는 저장된 완주가 있는데도 이름이 서버에 닿지 못했을 때만: 확인을 받는 중이면 이어서 저절로 간다
  const hidden = me?.hidden === 'name', name = hidden ? null : penName(mine, me), act = mine.refused ? X.again : name === null && !hidden ? BOARD.buttons.sign : X.change;
  const late = !naming && (me || rank.state === 'later') ? unsent(mine, me) : null, note = mine.refused ? N.refused : late ? N[late] : hidden ? N.name : rank.state === 'none' ? '' : X.film, who = { name, dup: name !== null && name === me?.name ? me.dup : undefined, act, note };
  if (rank.state === 'wait') return { big: '', side: [verify === 'ok' ? BOARD.state.loading : X.wait], ...who };
  if (rank.state === 'later') return { big: '', side: [X.later], ...who };
  if (!me || me.place === null) return { big: '', side: [], ...who };
  const of = fill(X.of, { total: rank.total });
  return { big: fill(X.place, { place: me.place }), side: me.record < record ? [fill(X.best, { record: fmtExact(me.record) })] : me.place === 1 ? [of, X.top] : [of], ...who };
}

export class RankBox {
  readonly root = el('div.rbox'); private big = el('b'); private side = el('span'); private top = el('div.rb1', this.big, this.side); private who = el('span'); private note = el('p.dim');
  private sign: HTMLButtonElement; private row: HTMLElement;
  constructor(onName: () => void) { this.sign = button(BOARD.buttons.sign, onName, 'small'); this.row = el('div.rb2', this.who, this.sign); this.root.append(this.top, this.row, this.note); }
  update(t: BoxText | null) {
    show(this.root, !!t); if (!t) return;
    text(this.big, t.big); show(this.big, !!t.big); this.side.replaceChildren(...t.side.map(s => el('span', s))); show(this.top, !!t.big || t.side.length > 0);
    show(this.row, t.name !== undefined); this.who.className = t.name ? '' : 'anon'; this.who.replaceChildren(t.name ?? BOARD.main.anon, ...(t.dup ? [el('span.dup', `(${t.dup})`)] : []));
    text(this.sign, t.act); this.sign.setAttribute('aria-label', t.act === X.change ? BOARD.buttons.rename : t.act); text(this.note, t.note); show(this.note, !!t.note);
  }
}
