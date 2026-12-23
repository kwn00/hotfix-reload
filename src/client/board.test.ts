// 순위 창에서 글과 줄을 고르는 부분 (그리는 것은 dev/board.html 로 본다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Board, BoardMe, BoardRow } from '../shared/board.ts';
import { beforeText, compare, noteFor, sameRow } from './ui/board.ts';
import { BOARD } from './story/data-text.ts';
import { boxText } from './ui/rankbox.ts';
import { penName, type MyName } from './ui/ranks.ts';
import type { Rank } from './ui/verdict.ts';

const row = (place: number, record: number, o: Partial<BoardRow> = {}): BoardRow => ({ place, name: `사람${place}`, record, deaths: 1, kills: 50, acts: [record * 0.25, record * 0.25, record * 0.5], day: '2026-12-22', ...o });
const me = (o: Partial<BoardMe> = {}): BoardMe => ({ place: 2, record: 400_000, name: null, hidden: null, ...o });
const board = (rows: BoardRow[], o: Partial<Board> = {}): Board => ({ total: rows.length, rows, near: [], me: null, before: null, ...o });
const said = (r: BoardRow, b: Board) => compare(r, b).map(x => `${x.t}${x.c ? `(${x.c})` : ''}`).join(' · ');
const calm: MyName = { name: null, waiting: false, refused: null };

test('고른 줄: 내 기록이 있으면 내 쪽에서 견주고, 보이는 숫자를 빼 본 것과 같다', () => {
  const rows = [row(1, 300_133), row(2, 400_000, { me: true }), row(3, 420_067, { name: null, acts: null })], b = board(rows, { me: me() });
  assert.equal(said(rows[0], b), '사람1보다 1:39.87 늦어요 · 1막 ▲ 25.0(slow) · 2막 ▲ 25.0(slow) · 3막 ▲ 49.9(slow)');
  assert.equal(said(rows[1], b), '내 가장 빠른 복구예요 · 한 순위 위까지 1:39.87'); assert.equal(said(rows[2], b), '이름 없는 온콜보다 20.07초 빨라요'); // 막 시간을 모르면 뺀다
  assert.equal(said(rows[0], board(rows)), '1위 사람1 · 복구 시간 5:00.13');
});

test('고른 줄: 같은 기록 · 함께 1위 · 순위에서 빠진 나', () => {
  const tie = [row(1, 300_000), row(1, 300_000, { me: true }), row(3, 310_000)], b = board(tie, { me: me({ place: 1, record: 300_000 }) });
  assert.equal(said(tie[0], b), '사람1 · 나와 같은 기록이에요 · 1막 = · 2막 = · 3막 ='); assert.equal(said(tie[1], b), '내 가장 빠른 복구예요 · 지금 가장 빨라요');
  // 막 시간: 0.0 으로 보이는 차이는 같은 것이다. 빠르다 · 늦다고 하지 않는다
  const act = (d: number) => said(row(1, 300_000, { acts: [100_000 + d, null, 100_000] }), board([row(1, 300_000, { me: true, acts: [100_000, 1, 100_000] })], { me: me({ record: 300_000 }) })).split(' · ').slice(2);
  assert.deepEqual([0, 33, -49, 67, -67].map(d => act(d)[0]), ['1막 =', '1막 =', '1막 =', '1막 ▼ 0.1(good)', '1막 ▲ 0.1(slow)']); assert.equal(act(0).length, 2);
  assert.equal(said(row(1, 300_000, { name: '푸딩', dup: 2 }), board([], { me: me({ hidden: 'all', place: null }) })), '푸딩(2)보다 1:40.00 늦어요'); // 내 줄이 없어 막은 견주지 못한다
});

test('고른 줄: 100위 밖이면 바로 위는 내 둘레에서만 찾는다', () => {
  const rows = Array.from({ length: 100 }, (_, i) => row(i + 1, 300_000 + i * 1000)), mine = row(240, 800_000, { me: true }), b = (near: BoardRow[]) => board(rows, { total: 300, near, me: me({ place: 240, record: 800_000 }) });
  assert.equal(said(mine, b([row(239, 799_000), mine])), '내 가장 빠른 복구예요 · 한 순위 위까지 1.00초'); assert.equal(said(mine, b([mine])), '내 가장 빠른 복구예요'); // 모르면 말하지 않는다
});

test('한 줄 알림: 가장 중요한 것 하나만', () => {
  const say = (m: BoardMe | null, o: { mine?: Partial<MyName>; old?: number; unsaved?: boolean } = {}) => noteFor(m, { ...calm, ...o.mine }, o.old ?? 0, !!o.unsaved);
  assert.equal(say(me(), { old: 400_000 }), ''); assert.equal(say(null), ''); assert.match(say(me(), { old: 300_000 }), /^내 가장 빠른 복구 5:00\.0은 순위가 생기기 전/); assert.match(say(null, { old: 300_200 }), /5:00\.2는/);
  assert.match(say(me(), { old: 300_000, unsaved: true }), /아직 서버에 올리지 못한/); // 까닭이 다를 수 있을 때는 '순위가 생기기 전' 이라고 하지 않는다
  assert.match(say(me({ hidden: 'all', place: null }), { mine: { waiting: true }, old: 1 }), /^내 기록 6:40\.00 · .*순위에서 뺐어요/); assert.match(say(me({ hidden: 'name' })), /이름을 가렸어요/);
  assert.match(say(me({ hidden: 'name' }), { mine: { name: '푸딩', waiting: true } }), /적어 뒀어요/);
  // 뺀 이름이 서버에 아직 닿지 못함: 순위에 이름이 보일 때만 말한다
  assert.equal(say(me({ name: '홍길동' }), { mine: { waiting: true } }), '순위에는 아직 이름이 보여요. 서버에 닿으면 뺄게요.'); assert.equal(say(me(), { mine: { waiting: true } }), ''); assert.match(say(me({ hidden: 'name' }), { mine: { waiting: true } }), /이름을 가렸어요/); assert.match(say(me(), { mine: { refused: 'bad' } }), /쓸 수 없어요/); assert.equal(say(null, { mine: { waiting: true } }), '');
});

test('순위가 생기기 전의 판: 수와 가장 빠른 기록', () => {
  assert.equal(beforeText(null), ''); assert.match(beforeText({ count: 3, best: 300_120 }), /판 3개는 .*그중 가장 빠른 판은 5:00\.12예요\.$/); assert.match(beforeText({ count: 1, best: 300_100 }), /판 1개는 .*그 판은 5:00\.10이에요\.$/);
});

test('새로 가져온 표에서도 고르던 사람을 따라간다', () => {
  const old = [row(1, 300_000), row(2, 310_000, { name: null }), row(3, 320_000, { me: true }), row(4, 330_000)];
  const next = [row(1, 290_000, { name: '새 사람' }), row(2, 295_000, { me: true }), row(3, 300_000, { name: '사람1' }), row(4, 305_000, { name: '사람4' }), row(5, 310_000, { name: null })];
  assert.deepEqual(old.map((r, i) => sameRow(r, i, next)), [2, 4, 1, 3]); // 똑같은 줄 · 이름 없는 줄 · 나 · 기록을 줄인 사람
  assert.equal(sameRow(row(9, 1), 8, next), 4); assert.equal(sameRow(row(9, 1, { name: null }), 1, next), 1);
});

test('보고서의 순위 상자: 때마다 한 가지만 말하고, 순위가 없는 판에는 없다. 이름에 대해 할 말이 없으면 판이 남에게 보인다고 알린다', () => {
  const box = (state: Rank['state'], o: { me?: BoardMe | null; mine?: Partial<MyName>; verify?: 'checking' | 'ok' | 'ok-unsaved' | 'failed' | 'offline'; record?: number; naming?: boolean } = {}) => {
    const t = boxText({ rank: { state, me: o.me ?? null, total: 87 }, naming: !!o.naming, mine: { ...calm, ...o.mine } }, o.verify ?? 'ok', o.record ?? 400_000); return t && [t.big, t.side.join('/'), t.name === undefined ? '' : `${t.name}${t.dup ? `(${t.dup})` : ''} [${t.act}]`, t.note === BOARD.box.film ? '(보인다)' : t.note].filter(Boolean).join(' | ');
  };
  assert.equal(box('none', { verify: 'offline' }), null); assert.equal(box('none', { verify: 'failed' }), null); assert.equal(box('none', { verify: 'checking' }), null); assert.equal(box('none'), 'null [이름 적기]'); // 지난 보고서: 이름만
  assert.equal(box('wait', { verify: 'checking' }), '확인이 끝나면 순위가 나와요 | null [이름 적기] | (보인다)'); assert.equal(box('wait', { mine: { name: '푸딩', waiting: true } }), '순위를 가져오는 중… | 푸딩 [바꾸기] | (보인다)');
  assert.equal(box('ok', { me: me({ place: 12 }) }), '12위 | 87명 가운데 | null [이름 적기] | (보인다)'); assert.equal(box('ok', { me: me({ place: 1, name: '푸딩', dup: 2 }), mine: { name: '푸딩' } }), '1위 | 87명 가운데/지금 가장 빨라요 | 푸딩(2) [바꾸기] | (보인다)');
  assert.equal(box('ok', { me: me({ place: 1, record: 390_120 }) }), '1위 | 내 가장 빠른 기록 6:30.12의 순위예요 | null [이름 적기] | (보인다)'); // 이번 판의 순위인 척하지 않는다
  assert.equal(box('later', { mine: { name: '푸딩', waiting: true } }), '순위는 잠시 뒤에 볼 수 있어요 | 푸딩 [바꾸기] | 이름은 적어 뒀어요. 서버에 닿으면 순위에도 올릴게요.');
  assert.equal(box('ok', { me: me(), mine: { name: '푸딩', waiting: true }, naming: true }), '2위 | 87명 가운데 | 푸딩 [바꾸기] | (보인다)'); assert.match(box('ok', { me: me(), mine: { name: '푸딩', waiting: true } })!, /적어 뒀어요/);
  assert.equal(box('ok', { me: me({ name: '홍길동' }), mine: { waiting: true } }), '2위 | 87명 가운데 | null [이름 적기] | 순위에는 아직 이름이 보여요. 서버에 닿으면 뺄게요.'); assert.equal(box('later', { mine: { waiting: true } }), '순위는 잠시 뒤에 볼 수 있어요 | null [이름 적기] | (보인다)');
  assert.equal(box('ok', { me: me({ name: '앞' }), mine: { name: '욕', refused: 'bad' } }), '2위 | 87명 가운데 | 앞 [다시 적기] | 적어 둔 이름은 쓸 수 없어요. 다른 이름을 적어 주세요.');
  assert.equal(box('ok', { me: me({ hidden: 'name' }), mine: { name: '푸딩' } }), '2위 | 87명 가운데 | null [바꾸기] | 운영하는 사람이 이름을 가렸어요. 다른 이름을 적을 수 있어요.');
  assert.equal(box('ok', { me: me({ hidden: 'all', place: null }) }), '운영하는 사람이 이 기록을 순위에서 뺐어요.'); assert.equal(box('unsaved', { verify: 'ok-unsaved' }), '서버에 저장하지 못해 순위에는 없어요');
});

test('쓴 사람: 적은 이름. 거절된 이름은 찍지 않고, 브라우저가 잊었으면 순위에 있는 이름', () => {
  assert.equal(penName(calm, null), null); assert.equal(penName({ ...calm, name: '푸딩' }, me({ hidden: 'name' })), '푸딩'); assert.equal(penName(calm, me({ name: '앞' })), '앞');
  assert.equal(penName({ ...calm, waiting: true }, me({ name: '앞' })), null); // 뺀 이름이 서버에 아직 닿지 못함
  assert.equal(penName({ name: '욕', waiting: false, refused: 'bad' }, null), null); assert.equal(penName({ name: '욕', waiting: false, refused: 'bad' }, me({ name: '앞' })), '앞');
});
