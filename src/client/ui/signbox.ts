// 이름 창: 장애 보고서의 '쓴 사람' 칸에 이름을 적는다. 저절로 뜨지 않는다. 이름은 이 브라우저의 줄에 붙고, 순위에도 보인다.
import type { BoardMe } from '../../shared/board.ts';
import { NAME_MAX, tidyName } from '../../shared/names.ts';
import { fmtExact } from '../format.ts';
import { BOARD, fill } from '../story/index.ts';
import { button, composing, Dialog } from './dialog.ts';
import { cls, el, text } from './dom.ts';
import type { MyName, NameResult } from './ranks.ts';

/** 이름이 바뀐 것: 순위에도 올라감(ok) 또는 브라우저에만 적어 둠(kept) */
export type Signed = Extract<NameResult, { kind: 'ok' | 'kept' }>;
export interface SignOpts {
  /** 브라우저에 적어 둔 이름 (ranks.ts 의 myName()) */
  mine: MyName;
  /** 서버에 있는 내 줄. 모르거나 없으면 null */
  me: BoardMe | null;
  /** ranks.ts 의 putName */
  put(name: string | null): Promise<NameResult>;
  /** 이름을 적었거나 바꾸거나 뺀 뒤 한 번. 기다리다 창을 닫았으면 닫힌 뒤에 올 수도 있다 */
  onName?(r: Signed): void;
  /** 창이 닫힌 뒤 한 번 (초점은 이미 부른 단추로 돌아가 있다) */
  onClose?(): void;
}

export function openSign(o: SignOpts): Dialog {
  const S = BOARD.sign, W = BOARD.why, had = o.mine.name ?? o.me?.name ?? null, yes = had ? S.change : S.put, no = had ? S.keep : S.later;
  const d = new Dialog(had ? S.rename : S.title, { cls: 'signer', keys: [['Enter', yes], ['Esc', no]] }), box = el('input'), tip = el('p'), count = el('span'); let busy = false;
  // maxLength 를 쓰지 않는다: 맥에서 붙여 넣은 풀어진 한글은 모으기 전의 글자 수로 잘린다. 글자 수는 모아서 세어 보여 주기만 한다
  box.type = 'text'; box.value = had ?? ''; box.placeholder = S.blank; box.autocomplete = 'off'; box.spellcheck = false; box.setAttribute('aria-label', S.who); tip.setAttribute('role', 'status');
  /** 입력 칸 아래 한 줄: 보통은 쓸 수 있는 글자, 안 되면 그 까닭 */
  const say = (t: string) => { text(tip, t || S.fits); cls(tip, 'over', !!t); }, tally = () => { const n = tidyName(box.value).length; text(count, fill(S.count, { n })); cls(count, 'over', n > NAME_MAX); };
  const fail = (t: string) => { say(t); box.focus(); box.select(); };
  const lock = (on: boolean) => { busy = on; box.readOnly = on; for (const b of [bye, off, go]) b.disabled = on; };
  const send = async (name: string | null) => {
    lock(true); say(S.sending); const r = await o.put(name); lock(false);
    if (r.kind === 'no' && r.why !== 'none') { if (d.isOpen) fail(W[r.why]); return; }
    o.onName?.(r.kind === 'ok' ? r : { kind: 'kept' }); if (r.kind === 'busy' && d.isOpen && (name !== null || o.me?.name)) fail(name === null ? W.busyOff : W.busy); else d.close(); // busy · none 도 브라우저에는 적혀 있고, 나중에 저절로 올라간다
  };
  const submit = () => {
    const name = tidyName(box.value); if (busy) return;
    if (!name) { if (had) fail(W.empty); else d.close(); return; }
    if (name !== had || o.mine.waiting || o.mine.refused) { void send(name); return; }
    if (o.me?.hidden === 'name') fail(W.same); else d.close(); // 가려진 이름은 같은 이름으로 풀리지 않는다
  };
  const bye = button(no, () => d.close()), off = button(S.off, () => void send(null), 'left'), go = button(yes, submit, 'go'), btns = el('div.btns', had ? off : null, bye, go); btns.dataset.row = '1';
  box.addEventListener('input', () => { say(''); tally(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !composing(e) && !e.repeat) { e.preventDefault(); go.click(); } });
  const about = o.me && o.me.hidden !== 'all' ? el('p', fill(had ? S.also : S.first, { record: fmtExact(o.me.record) })) : null;
  d.body.append(el('div.sheet', el('span.k', S.who), box, el('span', S.tail)), el('div.fits', tip, count), el('div.fine', about, el('p', S.open), el('p', S.film), el('p', S.next)), btns);
  say(o.mine.refused ? W.bad : ''); tally(); d.onClose = () => o.onClose?.(); d.open(); box.focus(); box.select(); return d;
}
