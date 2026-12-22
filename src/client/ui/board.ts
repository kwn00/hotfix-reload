// 복구 순위 창: 끝까지 깬 판을 빠른 순서로. 표 하나 + 고른 줄의 설명 두 줄 + 한 줄 알림 + 단추. 글은 모두 BOARD(story/data-text.ts)에 있다.
// 처음 온 사람도 여는 창이라 결말을 말하지 않는다. 값은 서버가 준 것(Board)만 보여 주고 여기서 순위를 세지 않는다.
import type { Board, BoardMe, BoardRow } from '../../shared/board.ts';
import { fmtExact, fmtRecord, josa } from '../format.ts';
import { BOARD, COFFEE, coffee, dateText, fill } from '../story/index.ts';
import { button, Dialog } from './dialog.ts';
import { beep, el, show, text } from './dom.ts';
import { unsent, type MyName } from './ranks.ts';
import { openSign } from './signbox.ts';
import { sprite, type Rows } from './sprites.ts';

/** 순위 창이 쓰는 것. main.ts 는 ranks.ts 를 그대로 넘기고, dev/board.ts 는 가짜를 넘긴다 */
export type Ranks = Pick<typeof import('./ranks.ts'), 'fetchBoard' | 'serverUp' | 'myName' | 'putName'>;
export interface BoardOpts {
  /** 처음 고를 줄: 1위(타이틀에서) 또는 내 줄(보고서에서. 내 줄이 없으면 1위) */
  focus: 'top' | 'me';
  /** 순위가 생기기 전에 확인받은 이 브라우저의 최고 기록(ms, store.ts 의 bestBefore()). 없으면 0 */
  old: number;
  /** 한 번 끝까지 깼는가 */
  cleared: boolean;
  /** 아직 서버에 저장하지 못한 완주 기록이 있는가 */
  unsaved?: boolean;
  /** 이 창에서 이름을 적거나 바꾸거나 뺀 뒤 (보고서의 '쓴 사람' · 순위 상자를 맞추라고). 이름은 myName() 으로 읽는다 */
  onName?(me: BoardMe | null): void;
  onClose?(): void;
}
/** reload: 순위를 다시 가져온다. 고른 줄 · 스크롤은 그대로 (창을 띄워 둔 사이에 기록이 확인됐을 때) */
export interface BoardView { readonly dlg: Dialog; reload(): void }

const M = BOARD.main, COLS = BOARD.columns, T = BOARD.row, S = BOARD.state, N = BOARD.note, B = BOARD.buttons;
/** 두고 온 커피의 온도(COFFEE 의 다섯 단계): 김 셋 · 둘 · 하나 · 없음 · 찬 김 */
const STEAM: readonly Rows[] = [
  ['.W.W.W...', 'W.W.W....', '.W.W.W...', '.........'], ['.W...W...', '..W.W....', '.........', '.........'], ['...W.....', '..W......', '.........', '.........'],
  ['.........', '.........', '.........', '.........'], ['.........', '.c...c...', '..c.c....', '.........'],
];
const CUP: Rows = ['hUUUUUh..', 'uuuuuuuu.', 'uuuuuu.u.', 'uuuuuuu..', '.hhhhh...'], CLAY = { u: '#a5683f', U: '#6b4632' };
const mug = (record: number) => sprite([...STEAM[COFFEE.findIndex(c => record < c[0])], ...CUP], 1, CLAY);

const nameOf = (r: Pick<BoardRow, 'name' | 'dup'>) => `${r.name ?? M.anon}${r.dup ? `(${r.dup})` : ''}`;
/** 화면에 보이는 백분의일초끼리의 차이 (보이는 숫자를 빼 봤을 때 어긋나지 않게) */
const apart = (a: number, b: number) => (Math.round(a / 10) - Math.round(b / 10)) * 10;
const span = (ms: number) => (Math.abs(ms) < 60_000 ? `${(Math.abs(ms) / 1000).toFixed(2)}초` : fmtExact(Math.abs(ms)));
/** 100위와 내 둘레 사이에 보이지 않는 줄이 있는가 */
const cut = (b: Board) => b.near.length > 0 && b.near[0].place > b.rows.length + 1;

export interface Bit { t: string; c?: 'good' | 'slow' }
/** 고른 줄의 첫 줄: 내 기록이 있으면 내 쪽에서 본 비교 (화살표 · 색은 보고서의 막 비교와 같다: 초록 ▼ 내가 빠름, 노랑 ▲ 내가 늦음) */
export function compare(r: BoardRow, b: Board): Bit[] {
  if (r.me) {
    const up = (cut(b) ? b.near : [...b.rows, ...b.near]).filter(x => x.record < r.record).at(-1);
    return [{ t: T.mine }, ...(r.place === 1 ? [{ t: T.top }] : up ? [{ t: fill(T.up, { diff: span(apart(r.record, up.record)) }) }] : [])];
  }
  const name = nameOf(r); if (!b.me) return [{ t: fill(T.other, { place: r.place, name, record: fmtExact(r.record) }) }];
  const d = apart(b.me.record, r.record), mine = [...b.rows, ...b.near].find(x => x.me)?.acts ?? null, bits: Bit[] = [{ t: fill(d > 0 ? T.slow : d < 0 ? T.fast : T.same, { name, diff: span(d) }) }];
  [COLS.act1, COLS.act2, COLS.act3].forEach((act, i) => {
    const x = mine?.[i] ?? null, y = r.acts?.[i] ?? null; if (x === null || y === null) return;
    const v = Math.abs(x - y); bits.push({ t: `${act} ${x <= y ? '▼' : '▲'} ${v < 59_950 ? (v / 1000).toFixed(1) : fmtRecord(v)}`, c: x <= y ? 'good' : 'slow' });
  });
  return bits;
}
/** 표 아래에서 나에게 하는 말 하나. 여럿이면 가장 중요한 것만 (낮은 창에서 표가 줄지 않게) */
export function noteFor(me: BoardMe | null, mine: MyName, old: number, unsaved: boolean): string {
  if (me?.hidden === 'all') return fill(N.all, { record: fmtExact(me.record) });
  const late = me && unsent(mine, me); if (me && mine.refused) return N.refused; if (late) return N[late]; if (me?.hidden === 'name') return N.name;
  if (unsaved) return N.unsaved;
  return old > 0 && (!me || old < me.record) ? josa(fill(N.old, { best: fmtRecord(old) })) : '';
}
export const beforeText = (b: Board['before']) => (b ? josa(fill(b.count === 1 ? N.before1 : N.before, { count: b.count, best: fmtExact(b.best) })) : '');
/** 새로 가져온 표에서 고르고 있던 줄을 찾는다 (줄의 임자는 서버가 알려 주지 않는다): 나 → 똑같은 줄 → 이름이 같은 줄 → 같은 자리 */
export function sameRow(old: BoardRow, at: number, all: readonly BoardRow[]): number {
  const find = (f: (r: BoardRow) => boolean) => all.findIndex(f);
  const tries = old.me ? [find(r => !!r.me)] : [find(r => !r.me && r.name === old.name && r.dup === old.dup && r.record === old.record && r.day === old.day && r.kills === old.kills),
    old.name === null ? -1 : find(r => r.name === old.name && r.dup === old.dup)];
  return tries.find(i => i >= 0) ?? Math.max(0, Math.min(at, all.length - 1));
}

function row(r: BoardRow): HTMLButtonElement {
  const e = el('button.br', el('span.rk', String(r.place)), el('span.nm', el(r.name === null ? 'span.anon' : 'span', r.name ?? M.anon), r.dup ? el('span.dup', `(${r.dup})`) : null, r.me ? el('i.tagme', M.me) : null),
    mug(r.record), el('span.rec', fmtExact(r.record)), ...[0, 1, 2].map(i => { const v = r.acts?.[i] ?? null; return el('span.act', v === null ? '-' : fmtRecord(v)); }),
    el(r.deaths ? 'span' : 'span.zero', fill(M.deaths, { n: r.deaths })), el('span.act', r.day.slice(5).replace('-', '.')));
  e.type = 'button'; e.tabIndex = -1; e.setAttribute('role', 'option'); if (r.place <= 3) e.classList.add('top'); if (r.me) e.classList.add('me');
  e.setAttribute('aria-label', [`${r.place}위`, r.me ? M.me : '', nameOf(r), `${COLS.record} ${fmtExact(r.record)}`, `${COLS.deaths} ${fill(M.deaths, { n: r.deaths })}`].filter(Boolean).join(', '));
  return e;
}

/** 순위를 정하는 법 */
function openHow(): Dialog {
  const { title, check, ...rest } = BOARD.how, d = new Dialog(title, { cls: 'rules', keys: [['Esc', B.close]] });
  d.body.append(el('p.lead', check), el('ul', ...Object.values(rest).map(t => el('li', t))), el('div.btns', button(B.close, () => d.close(), 'go'))); d.open(); return d;
}

export function openBoard(o: BoardOpts, data: Ranks): BoardView {
  const d = new Dialog(M.title, { cls: 'board', keys: [['↑↓', B.pick], ['Home', B.top], ['Tab', B.tab], ['Esc', B.close]] });
  const sum = el('p.sum'), head = el('div.bcols', el('div.br', ...Object.entries(COLS).flatMap(([k, t]) => [el(k === 'name' ? 'span.nm' : 'span', t), k === 'name' ? el('span') : null]))), list = el('div.blist');
  const blank = el('div.bempty'), line1 = el('p'), line2 = el('p'), about = el('div.cmp', line1, line2), before = el('p.bnote'), note = el('p.bnote.mine');
  const sign = button(B.sign, () => openName()), how = button(B.how, () => openHow()), retry = button(B.retry, () => { shut.focus(); void load(true); }), shut = button(B.close, () => d.close(), 'go');
  const btns = el('div.btns', el('div.left', sign, how), retry, shut); btns.dataset.row = '1'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', M.title); blank.setAttribute('role', 'status'); note.setAttribute('role', 'status');
  let board: Board | null = null, all: BoardRow[] = [], els: HTMLButtonElement[] = [], sel = 0, turn = 0, stale = false;

  /** 줄이 놓인 자리. 내 줄은 끝에 붙어 있을 수 있어 offsetTop 을 믿을 수 없다: 줄의 높이가 모두 같으니 차례로 센다 */
  const topOf = (i: number) => Array.from(list.children).indexOf(els[i]) * els[i].getBoundingClientRect().height;
  const center = (i: number) => { list.scrollTop = topOf(i) - (list.clientHeight - els[i].getBoundingClientRect().height) / 2; };
  const pick = (i: number) => {
    els[sel]?.classList.remove('sel'); els[sel]?.setAttribute('tabindex', '-1'); els[sel]?.setAttribute('aria-selected', 'false'); sel = i;
    els[i].classList.add('sel'); els[i].tabIndex = 0; els[i].setAttribute('aria-selected', 'true'); const r = all[i];
    line1.replaceChildren(...compare(r, board!).flatMap((b, k) => [k ? ' · ' : '', el(b.c ? `span.${b.c}` : 'span', b.t)]));
    text(line2, fill(T.more, { coffee: coffee(r.record)[0], kills: r.kills, date: dateText(new Date(`${r.day}T00:00`)) }));
  };
  const notes = () => {
    text(before, beforeText(board?.before ?? null)); text(note, stale ? N.stale : board ? noteFor(board.me, data.myName(), o.old, !!o.unsaved) : ''); show(before, !!before.textContent); show(note, !!note.textContent);
    const me = board?.me ?? null; show(sign, !!me && me.hidden !== 'all'); text(sign, data.myName().name ?? me?.name ? B.rename : B.sign); show(retry, stale);
  };
  /** 표 대신 보이는 글. big 이 비면 틀만 (금방 오면 글이 번쩍이지 않게) */
  const say = (big: string, small = '', bar = false) => {
    show(head, false); show(list, false); show(about, false); show(blank, true); blank.replaceChildren(...[big ? el('p.big', big) : null, bar ? el('i.wake') : null, small ? el('p.dim', small) : null].filter(x => x !== null));
  };
  /** 초점을 창이 정해 둔 곳에 그대로 두고 있을 때만 옮긴다 (사람이 고른 단추에서 빼앗지 않는다) */
  const mine = () => { const at = document.activeElement; return at === shut || at === d.root || at === document.body; };
  const draw = (b: Board) => {
    const old = all[sel] as BoardRow | undefined, at = old && !list.classList.contains('hidden') ? topOf(sel) - list.scrollTop : null, focus = mine() || list.contains(document.activeElement);
    board = b; stale = false; all = [...b.rows, ...b.near]; els = all.map(row); text(sum, b.total ? (b.me?.place ? fill(M.mine, { total: b.total, place: b.me.place }) : fill(M.all, { total: b.total })) : ''); notes();
    if (!all.length) { list.replaceChildren(); say(S.empty, S.first); return; }
    const gap = () => { const g = el('div.br.gap', M.more); g.setAttribute('aria-hidden', 'true'); return g; }, rest = (all.at(-1)?.place ?? 0) < b.total && all.length < b.total;
    list.replaceChildren(...els.slice(0, b.rows.length), ...(cut(b) ? [gap()] : []), ...els.slice(b.rows.length), ...(rest ? [gap()] : [])); show(head, true); show(list, true); show(about, true); show(blank, false);
    els.forEach((e, i) => {
      e.addEventListener('focus', () => { if (sel !== i) pick(i); }); e.addEventListener('click', () => { e.focus(); if (all[i].me) center(i); beep.play('read'); });
      e.addEventListener('mousemove', ev => { if ((ev.movementX || ev.movementY) && document.activeElement !== e) e.focus({ preventScroll: true }); });
    });
    const start = o.focus === 'me' ? Math.max(0, all.findIndex(r => r.me)) : 0, i = old ? sameRow(old, sel, all) : start; sel = i; pick(i);
    if (at !== null) list.scrollTop = topOf(i) - at; else if (i) center(i); if (focus) els[i].focus({ preventScroll: true });
  };
  const load = async (again = false) => {
    const n = ++turn; let up = false, late = 0; const live = () => n === turn && d.isOpen;
    if (!board) { say(again ? S.loading : ''); show(retry, false); late = window.setTimeout(() => { if (live() && !board) { if (up) say(S.loading); else say(S.waking, S.leave, true); } }, again ? 0 : 300); }
    await data.serverUp(); up = true; if (!live()) return; if (!board && blank.querySelector('.wake')) say(S.loading);
    const a = await data.fetchBoard(); clearTimeout(late); if (!live()) return; if (a.kind === 'ok') { draw(a.board); return; }
    if (board) { stale = true; notes(); return; } // 먼저 본 표는 그대로 둔다
    say(S[a.kind], S[`${a.kind}.more`]); show(retry, true); if (mine()) retry.focus();
  };
  const openName = () => openSign({
    mine: data.myName(), me: board?.me ?? null, put: data.putName, onName: r => { o.onName?.(r.kind === 'ok' ? r.me : board?.me ?? null); notes(); if (r.kind === 'ok') void load(); },
    onClose: () => els[Math.max(0, all.findIndex(r => r.me))]?.focus(), // 이름을 적은 Enter 의 다음 Enter 가 이름 창을 다시 열지 않게, 단추가 아니라 내 줄로
  });
  // 줄이 백 개라 단추에서 화살표를 누르면 처음이 아니라 고르던 줄로 돌아간다. 줄 사이 · 단추로 나가는 것은 Dialog 의 화살표가 한다
  d.root.addEventListener('keydown', e => {
    if (!els.length || list.classList.contains('hidden')) return;
    const i = e.code === 'Home' ? 0 : e.code === 'End' ? els.length - 1 : (e.code === 'ArrowUp' || e.code === 'ArrowDown') && !list.contains(document.activeElement) ? sel : -1; if (i < 0) return;
    e.preventDefault(); e.stopPropagation(); els[i].focus(); if (e.code === 'Home') list.scrollTop = 0; else if (e.code === 'End') list.scrollTop = list.scrollHeight; beep.play('move');
  }, true);
  d.body.append(el('div.btop', el('p.rule', o.cleared ? M.after : M.rule), sum), head, list, blank, about, before, note, btns); notes(); say('');
  d.onClose = () => { turn++; o.onClose?.(); }; d.open(); shut.focus(); void load(); return { dlg: d, reload: () => { if (d.isOpen) void load(); } };
}
