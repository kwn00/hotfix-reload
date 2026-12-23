// 개발용: 순위 창 · 이름 창을 가짜 데이터로 상태마다 본다 (게임에는 들어가지 않는다. 여기 이름 · 기록은 모두 지어낸 것이다).
// /dev/board.html?state=full&focus=me      state = 아래 STATES 의 이름. focus = top · me · 줄의 film 값(film-0005). cleared=1 이면 끝까지 깬 사람, old = 순위가 생기기 전의 최고 기록(ms), unsaved=1
//   &film=busy&wait=900                     다시 보기의 답: ok · gone · bad · offline · db · busy · hang (기본 ok) 과 답까지의 시간(ms). 다섯 줄에 하나는 다시 보기가 생기기 전의 판이다
// /dev/board.html?sign=new                 sign = new(처음 적기) · old(바꾸기) · hidden(가려짐) · refused(거절됨). name = 답: ok · kept · bad · busy (기본 ok), wait = 답까지의 시간(ms)
import type { Board, BoardMe, BoardRow } from '../src/shared/board.ts';
import { shapeName } from '../src/shared/names.ts';
import { REPLAY_VERSION } from '../src/shared/replay.ts';
import { openBoard, type Ranks } from '../src/client/ui/board.ts';
import { applyScale, dotOf, scaleOf } from '../src/client/ui/px.ts';
import type { BoardAnswer, MyName } from '../src/client/ui/ranks.ts';
import { openSign } from '../src/client/ui/signbox.ts';
import { installCursors } from '../src/client/ui/sprites.ts';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const size = () => { applyScale(innerWidth, innerHeight, devicePixelRatio); installCursors(dotOf(scaleOf(innerWidth, innerHeight), devicePixelRatio)); }; size(); addEventListener('resize', size);

const NAMES = ['푸딩', '야근하는고양이', 'dev_00', null, '새벽3시', '똠방각하', 'merge_queen', null, '커피다섯잔', '빌드장인', 'QA봇피해다님', '야근하는고양이들과나', null, '배포금지~', 'Zz', '온콜2년차', null, '나중에할게요요요요', 'a', '초록후드티', 'ㅋㅋㅋ', '모니터네대', '반숙', null, '빌드깨짐!'];
const DEATHS = [0, 1, 0, 2, 3, 0, 5, 1, 4, 2, 0, 12];
/** i 번째 사람. 기록은 틱(1/30초)에 맞춘다 */
function person(i: number): BoardRow {
  const record = Math.round(Math.round((300_120 + i * 21_700 + (i * i * 977) % 9000) * 0.03) / 0.03), a = Math.round(record * 0.29), b = Math.round(record * 0.335);
  return { place: i + 1, name: NAMES[i % NAMES.length], record, deaths: DEATHS[i % 12], kills: 48 + (i * 7) % 15, acts: i % 17 === 7 ? null : [a, b, record - a - b], ...(i % 5 === 3 ? {} : { film: `film-${String(i).padStart(4, '0')}` }), day: `202${i % 9 === 8 ? 5 : 6}-${i % 3 ? '12' : '11'}-${String(2 + (i * 5) % 27).padStart(2, '0')}` };
}
const people = (n: number, from = 0) => Array.from({ length: n }, (_, i) => person(i + from));
/** at 번째 줄을 나로 */
function own(rows: BoardRow[], at: number, o: Partial<BoardRow> = {}): BoardMe {
  const r = rows[at]; Object.assign(r, { me: true, ...o }); return { place: r.place, record: r.record, name: r.name, ...(r.dup ? { dup: r.dup } : {}), hidden: null };
}
const make = (rows: BoardRow[], me: BoardMe | null = null, o: Partial<Board> = {}): Board => ({ total: rows.length, rows, near: [], me, before: { count: 3, best: 300_120 }, ...o });
const STATES: Record<string, () => BoardAnswer | 'wait' | 'asleep'> = {
  loading: () => 'wait', asleep: () => 'asleep', offline: () => ({ kind: 'offline' }), db: () => ({ kind: 'db' }), busy: () => ({ kind: 'busy' }),
  empty: () => ({ kind: 'ok', board: make([]) }), emptyplain: () => ({ kind: 'ok', board: make([], null, { before: null }) }),
  three: () => { const r = people(3); return { kind: 'ok', board: make(r, own(r, 1, { name: null }), { before: { count: 1, best: 412_300 } }) }; },
  full: () => { const r = people(87); return { kind: 'ok', board: make(r, own(r, 11)) }; }, nome: () => ({ kind: 'ok', board: make(people(100), null, { total: 340 }) }),
  first: () => { const r = people(40); return { kind: 'ok', board: make(r, own(r, 0)) }; },
  far: () => { const r = people(100), n = people(5, 238); return { kind: 'ok', board: make(r, own(n, 2), { total: 341, near: n }) }; },
  next: () => { const r = people(100), n = people(3, 100); return { kind: 'ok', board: make(r, own(n, 0), { total: 103, near: n }) }; },
  tie: () => { const r = people(30); for (const i of [1, 2, 11, 12, 13]) { const to = i < 5 ? 0 : 10; Object.assign(r[i], { record: r[to].record, place: to + 1 }); } return { kind: 'ok', board: make(r, own(r, 12)) }; },
  same: () => { const r = people(30); Object.assign(r[4], { name: '푸딩', dup: 2 }); Object.assign(r[16], { name: '야근하는고양이들과나', dup: 13 }); return { kind: 'ok', board: make(r, own(r, 9, { name: '푸딩', dup: 3 })) }; },
  // 다시 보기가 생기기 전의 판뿐: 모르는 서버(nofilm) · 내 것만 볼 수 있음(onlyme)
  nofilm: () => { const r = people(30); for (const x of r) delete x.film; return { kind: 'ok', board: make(r, own(r, 11)) }; },
  onlyme: () => { const r = people(30); r.forEach((x, i) => { if (i !== 11) delete x.film; }); return { kind: 'ok', board: make(r, own(r, 11)) }; },
  /** 막 시간이 같음 · 이름 없는 줄이 많음 */
  acts: () => { const r = people(30), me = own(r, 11), [a, b] = r[11].acts!; r.forEach((x, i) => { if (i % 3) x.name = null; x.acts = [a, b! + (i - 11) * 40, x.record - 1]; }); return { kind: 'ok', board: make(r, me) }; },
  hidden: () => { const r = people(30); return { kind: 'ok', board: make(r, { ...own(r, 11, { name: null }), hidden: 'name' }) }; },
  gone: () => ({ kind: 'ok', board: make(people(30), { place: null, record: 431_330, name: '푸딩', hidden: 'all' }) }),
  long: () => { const r = people(100); r.forEach((p, i) => { if (i > 40) p.record += 6_000_000; p.name = '야근하는고양이들과나'; p.dup = i ? i + 1 : undefined; }); return { kind: 'ok', board: make(r, own(r, 99), { total: 100, before: { count: 128, best: 300_120 } }) }; },
};
let name: string | null = q.get('mine'), state = STATES[q.get('state') ?? ''] ? q.get('state')! : 'full', renamed = false; const calls: string[] = [];
const fake: Ranks = {
  serverUp: () => (STATES[state]() === 'asleep' ? new Promise(() => {}) : Promise.resolve(true)),
  fetchBoard: async () => { calls.push('board'); await new Promise(f => setTimeout(f, num('delay', 0))); const a = STATES[state](); if (typeof a === 'string') return new Promise(() => {});
    if (a.kind === 'ok' && renamed && a.board.me) { a.board.me.name = name; for (const r of [...a.board.rows, ...a.board.near]) if (r.me) { r.name = name; delete r.dup; } } return a; },
  fetchFilm: async id => {
    calls.push(`film:${id}`); const a = q.get('film') ?? 'ok'; await (a === 'hang' ? new Promise(() => {}) : new Promise(f => setTimeout(f, num('wait', 150)))); if (a === 'gone') state = 'first';
    return a === 'ok' ? { kind: 'ok', film: { seed: 1, record: 300_133, log: { v: REPLAY_VERSION, ticks: 1, e: [[1, 0, 0, 0, 0]] } } } : { kind: a as 'busy' };
  },
  myName: (): MyName => ({ name: name ?? (state === 'full' && !renamed ? NAMES[11] : null), waiting: q.has('waiting'), refused: q.has('refused') ? 'bad' : null }),
  putName: async n => {
    calls.push(`name:${n}`); const s = n === null ? null : shapeName(n); if (s && !s.ok) return { kind: 'no', why: s.why }; await new Promise(f => setTimeout(f, num('wait', 150))); const a = q.get('name') ?? 'ok';
    if (a === 'bad') return { kind: 'no', why: 'bad' }; if (a === 'busy') return { kind: 'busy' }; if (a === 'kept') return { kind: 'kept' }; name = s?.ok ? s.name : null; renamed = true; return { kind: 'ok', me: null };
  },
};
const said: string[] = [], me: BoardMe = { place: 12, record: 540_120, name: null, hidden: null };
const SIGN: Record<string, () => { mine: MyName; me: BoardMe | null }> = {
  new: () => ({ mine: { name: null, waiting: false, refused: null }, me }), none: () => ({ mine: { name: null, waiting: false, refused: null }, me: null }),
  old: () => ({ mine: { name: '야근하는고양이들과나', waiting: false, refused: null }, me }), hidden: () => ({ mine: { name: '푸딩', waiting: false, refused: null }, me: { ...me, hidden: 'name' } }),
  refused: () => ({ mine: { name: null, waiting: false, refused: 'bad' }, me }),
};
void document.fonts.ready.then(() => {
  const sign = q.get('sign'), focus = q.get('focus') ?? 'top', view = sign
    ? { dlg: openSign({ ...SIGN[sign](), put: fake.putName, onName: r => said.push(`name:${r.kind}`), onClose: () => said.push('close') }), reload() {} }
    : openBoard({ focus: focus === 'me' || focus === 'top' ? focus : { film: focus }, old: num('old', 0), cleared: q.get('cleared') === '1', unsaved: q.has('unsaved'), onName: () => said.push('onName'), onClose: () => said.push('close'), onWatch: (f, r) => said.push(`watch:${r.film}:${f.record}`) }, fake);
  Object.assign(window, { __ready: true, __view: view, __calls: calls, __said: said, __state: (s: string) => { state = s; }, __states: Object.keys(STATES) });
});
