// 이야기 글: 문서(docs/design/story-0.6.md)와 똑같은가 · 길이 · 자리 · 서로 가리키는 이름
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRoom, ROOMS, T_GLASS, TILE } from '../shared/level.ts';
import { reach } from '../shared/levelcheck.ts';
import { ACT_CARD, BOARD, BOSS_CARD, COFFEE, DEATH, DEATH_AUTO, NAMETAG, PAUSE, PRO_WAIT, REPORT, RICOCHET, ROOM_INFO, SPEAKERS, TITLE } from './story/data-text.ts';
import { CHAT_RAW } from './story/data-chat.ts';
import { PROPS } from './story/data-props.ts';
import { PANELS } from './story/data-panels.ts';
import { BOSSES, FOES, PEOPLE, THINGS } from './story/data-codex.ts';
import { CHAT, CODEX, deathText } from './story/text.ts';
import { ClockMarks } from './story/clock.ts';
import { report, type RunSummary } from './story/report.ts';
import { MUST } from './story/director.ts';
import { COOKIES, ending, interlude, PROLOGUE, PROLOGUE_AGAIN } from './story/shots.ts';

const doc = readFileSync(new URL('../../docs/design/story-0.6.md', import.meta.url), 'utf8');
const blocks = [...doc.matchAll(/^```(chat|prop|panel|card|text) (.+?)\n([\s\S]*?)\n```$/gm)].map(m => ({ kind: m[1], head: m[2].split('|')
  .map(v => v.trim()), body: m[3].split('\n') }));
const of = (kind: string) => blocks.filter(b => b.kind === kind), text = (id: string) => of('text').find(b => b.head[0] === id)!.body;

test('채널의 대사는 문서와 같고, 38자 · 3줄을 넘지 않고, 말한 사람을 모두 안다', () => {
  assert.deepEqual(Object.keys(CHAT_RAW), of('chat').map(b => b.head[0]));
  for (const b of of('chat')) assert.deepEqual([...CHAT_RAW[b.head[0]]], b.body);
  for (const [id, ls] of Object.entries(CHAT)) { assert.ok(ls.length >= 1 && ls.length <= 3, id);
    for (const l of ls) { assert.notEqual(l.who, 'cap', `${id}: ${l.text}`); assert.ok([...l.text].length <= 38, `${id}: ${l.text}`); } }
  for (const id of MUST) assert.ok(CHAT[id], id);
});

test('읽는 소품은 문서와 같고, 34자 · 3줄을 넘지 않는다', () => {
  assert.deepEqual(PROPS.map(p => [p.id, String(p.col), String(p.row), p.kind, p.title, p.look, [...p.lines]]), of('prop').map(b => [...b.head, b.body]));
  for (const p of PROPS) { assert.ok(p.lines.length <= 3, p.id); for (const l of p.lines) assert.ok([...l].length <= 34, `${p.id}: ${l}`); }
  assert.equal(new Set(PROPS.map(p => p.id)).size, PROPS.length);
});

test('소품마다 그 자리에 실제로 걸어가 설 수 있다', () => {
  ROOMS.forEach((def, room) => {
    const m = parseRoom(def), open = parseRoom(def); open.tiles.forEach((t, i) => { if (t === T_GLASS) open.tiles[i] = 0; }); // 유리는 깨고 들어갈 수 있다
    const pts = [...reach(m).points, ...reach(open).points];
    for (const p of PROPS.filter(q => q.room === room)) {
      const x = (p.col + 0.5) * TILE, y = (p.row + 1) * TILE;
      assert.equal(m.tiles[p.row * m.w + p.col], 0, `${p.id}: 빈칸이 아니다`); assert.ok(pts.some(q => Math.abs(q.x - x) < 14 && Math.abs(q.y - y) < 2), `${p.id}: 갈 수 없는 자리`);
    }
  });
});

test('소품을 읽은 뒤의 대사와 방 입장 대사는 짝이 맞는다', () => {
  for (const id of Object.keys(CHAT)) if (id.startsWith('read.')) assert.ok(PROPS.some(p => `read.${p.id}` === id), id);
  for (let r = 0; r < ROOMS.length; r++) assert.ok(CHAT[`enter.${String(r).padStart(2, '0')}`], String(r));
  for (const k of Object.keys(NAMETAG)) assert.ok(CHAT[`first.${k}`], k);
});

test('카드 · 이름표 · 타이틀 · 쓰러짐 문구가 문서와 같다', () => {
  for (const b of of('card')) { const c = BOSS_CARD[b.head[0].split('.')[1] as 'merge']; assert.deepEqual([c.title, c.sub, c.line], b.body); }
  ([1, 2, 3] as const).forEach(a => { const c = ACT_CARD[a], s = `${c.over} · ${c.title} — ${c.sub}`; assert.deepEqual(text(`act.${a}`), [s]);
    assert.equal(ROOMS[(a - 1) * 5].intro, s); });
  assert.deepEqual(Object.entries(NAMETAG).map(([k, v]) => `${k} | ${v.name} | ${v.tip}`), text('nametag'));
  assert.deepEqual([DEATH, DEATH_AUTO], [text('death.overlay'), text('death.overlay.auto')]); assert.deepEqual([PRO_WAIT], text('pro.wait'));
  const T = TITLE, a = T.first, z = T.after;
  assert.deepEqual([T.name, a.line, T.badge, a.request, `[${T.more.open}]`, `[${a.start}]`, T.words, T.ammo], text('title.first'));
  assert.deepEqual([T.more.line, T.more.rest, `[${T.more.close}]`], text('title.more'));
  assert.deepEqual([T.name, z.line, T.badge, z.request, `[${z.start}]`, z.last], text('title.after')); assert.deepEqual([T.intro], text('intro'));
  for (const t of [T.startHint, ...Object.values(PAUSE), ...Object.values(RICOCHET), T.storyOn]) assert.ok(doc.includes(`\`${t}\``), t);
  assert.deepEqual(T.menu.map(r => r.join(' | ')), text('title.menu'));
  assert.deepEqual(deathText(3, false), DEATH); assert.deepEqual(deathText(13, true), DEATH_AUTO); assert.deepEqual(deathText(14, false), DEATH_AUTO);
  assert.equal(ROOM_INFO.length, ROOMS.length);
});

test('타이틀 · 멈춤 · 보고서 단추: 문서와 맞춘 글을 화면이 정말 쓴다', () => {
  // 화면이 상수를 가져다 쓰면 그것으로 되고, 따로 적었으면 글자가 같아야 한다. {값} 과 ${값} 은 같은 자리로 본다
  const same = (t: string) => t.replace(/\$\{[^{}]*\}|\{\w+\}/g, '#'), uses = (file: string, name: string, list: readonly string[]) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8'); if (new RegExp(`\\b${name}\\b`).test(src)) return;
    for (const t of list) assert.ok(same(src).includes(same(t)), `${file}: ${t}`); };
  const { first, after, more, name, intro, menu, ...rest } = TITLE;
  uses('./ui/title.ts', 'TITLE', [...[first, after, more].flatMap(o => Object.values(o)), ...menu.flat(), ...Object.values(rest)]); uses('../../index.html', 'TITLE', [name, intro]);
  uses('./ui/pause.ts', 'PAUSE', Object.values(PAUSE)); uses('./ui/result.ts', 'REPORT', Object.values(REPORT.buttons));
});

test('복구 순위: 글은 문서와 같고, 처음 온 사람에게 결말을 말하지 않는다', () => {
  for (const [k, o] of Object.entries(BOARD)) assert.deepEqual(Object.entries(o).map(([a, t]) => `${a} | ${t}`), text(`board.${k}`), k);
  assert.deepEqual(blocks.filter(b => b.head[0].startsWith('board.')).map(b => b.head[0].slice(6)), Object.keys(BOARD)); // 문서에만 남은 글이 없다
  const all = Object.values(BOARD).flatMap(o => Object.values(o)).join('\n');
  assert.doesNotMatch(all, /금요일|주말|월요일|한기석|선배|옥상|롤백|무중단|벽시계가|탄창|쏜|\d+발/); assert.doesNotMatch(all, /공식|인증|부정/); // 서버가 확인하는 것보다 크게 말하지 않는다
  for (const f of ['./ui/board.ts', './ui/signbox.ts', './ui/rankbox.ts']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /[가-힣]{2}/, f); // 글은 모두 BOARD 에서 온다
});

test('시스템 문구 표에 있는 글이 시뮬레이션에 그대로 있다', () => {
  const game = readFileSync(new URL('../shared/game.ts', import.meta.url), 'utf8');
  const table = doc.slice(doc.indexOf('### 시스템 문구'), doc.indexOf('### 소개 문장')).split('\n').filter(l => l.startsWith('| ') && !l.includes('---') && !l.startsWith('| 때'));
  for (const row of table) { const [when, says] = row.split('|').slice(1); if (/멈춤|튕김|경보/.test(when)) continue;
    for (const m of says.matchAll(/`([^`]+)`/g)) assert.ok(game.includes(m[1]), m[1]); }
});

test('사건 기록은 문서와 같고, 문장이 비지 않는다', () => {
  const join = (rows: readonly (readonly string[])[]) => rows.map(r => r.join(' | '));
  assert.deepEqual([join(FOES), join(BOSSES), join(THINGS), join(PEOPLE)], ['foes', 'bosses', 'things', 'people'].map(k => text(`codex.${k}`)));
  assert.equal(new Set(CODEX.map(c => c.id)).size, CODEX.length); for (const c of CODEX) if (c.after) assert.ok(CODEX.some(o => o.id === c.after), c.id);
  // '열리는 때' 는 못 만난 항목에 그대로 보인다: 게임에 나오는 말로만 쓴다
  for (const c of CODEX) { assert.ok(c.hint, c.id); assert.doesNotMatch(c.hint!, /방 ?\d|막간|쿠키|카드|결말/, `${c.id}: ${c.hint}`); }
});

test('장면: 모든 컷의 글이 문서와 같고, 방 · 자리가 실제로 있다', () => {
  const run: RunSummary = { record: 700_000, time: 700, deaths: 0, kills: 50, splits: [], verified: false };
  for (const b of of('panel')) assert.deepEqual([...PANELS[b.head[0]].screen.map(l => `화면> ${l}`), ...PANELS[b.head[0]].lines], b.body, b.head[0]);
  const all = [PROLOGUE, PROLOGUE_AGAIN, interlude(4, 1000)!, interlude(9, 1000)!, COOKIES,
    ...[[700_000, 0], [700_000, 3], [900_000, 12]].map(([record, deaths]) => ending({ ...run, record, deaths }).shots)].flat();
  assert.deepEqual(new Set(all.map(s => s.id)), new Set(Object.keys(PANELS))); // 빠진 컷이 없다
  for (const s of all) {
    const def = ROOMS[s.room]; assert.ok(def, s.id); const w = def.rows[0].length;
    for (const x of [s.cam.x, s.cam.to?.x ?? s.cam.x, ...(s.hero ? [s.hero.x] : []), ...(s.foes ?? []).map(f => f.x), ...(s.cast ?? [])
      .map(c => c.x)]) assert.ok(x >= 0 && x <= w, `${s.id}: ${x}`);
    for (const l of [...s.lines.map(q => q.text), ...(s.screen ?? [])]) assert.ok(!/[{}]/.test(l), `${s.id}: ${l}`); // 값이 모두 채워졌다
    for (const l of s.lines) assert.ok(SPEAKERS[l.who], l.who);
  }
  for (const r of [0, 3, 8, 14]) assert.equal(interlude(r), null);
  assert.equal(ending(run).id, 'friday.clean'); assert.equal(ending({ ...run, record: 780_000, deaths: 9 }).id, 'weekend.saved');
  assert.equal(ending({ ...run, deaths: 10 }).id, 'friday.many');
});

test('장애 보고서: 양식과 같고, 탄 이야기는 없다', () => {
  const marks = new ClockMarks(); marks.mergeAt = 250_000; marks.monolithAt = 500_000;
  const r = report({ record: 692_400, time: 600, deaths: 2, kills: 61, splits: [], verified: true, marks, verify: 'ok', date: '2026년 12월 22일', name: null }), named = report({ record: 1, time: 1, deaths: 0, kills: 0, splits: [], verified: false, marks, verify: 'ok', date: '', name: '푸딩' });
  const flat = [r.title, ...r.head.map(h => h.join(' ')), '시간표', r.columns.join(' '), ...r.timeline.map(t => t.join(' ')),
    ...r.sections.flatMap(s => (s.lines.length === 1 && s.title !== '잘못한 사람' ? [`${s.title} ${s.lines[0]}`] : [s.title, ...s.lines])), r.coffee, r.sign].join('\n');
  const v: Record<string, string> = { writer: REPORT.writer, verify: REPORT.verify.ok, date: '2026년 12월 22일', realTime: '금요일 밤 11시 58분', record: '11:32.4', deaths: '2', kills: '61',
    mergeAt: '금 23:51', monolithAt: '금 23:55', realShort: '금 23:58', coffeeLine: '미지근했다. 그래도 금요일 커피다.' };
  const tidy = (t: string) => t.split('\n').map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n');
  assert.equal(tidy(flat), tidy(text('report').join('\n').replace(/\{(\w+)\}/g, (_, k: string) => v[k])));
  assert.deepEqual([REPORT.writer], text('report.writer')); assert.deepEqual(named.head[1], ['쓴 사람', '푸딩 (신입, 그날 온콜)']); assert.deepEqual(r.stamps, ['금요일 안에 복구']); assert.equal(r.comment, text('report.comment')[0]);
  assert.doesNotMatch(flat, /탄창|쏜|맞힌|남은 탄|\d+발/);
  assert.deepEqual(Object.entries(REPORT.verify).map(([k, t]) => `${k} | ${t}`), text('report.verify'));
  assert.deepEqual(Object.entries(REPORT.buttons).map(([k, t]) => `${k} | ${t}`), text('report.buttons'));
  assert.deepEqual(COFFEE.map(([n, a, b]) => `${n === Infinity ? 'else' : `record < ${n}`} | ${a} | ${b}`), text('report.coffee'));
});


test('소품마다 방에 세울 그림이 있다', () => {
  const art = readFileSync(new URL('./gfx/room/readables-art.ts', import.meta.url), 'utf8');
  for (const p of PROPS) assert.ok(art.includes(`  '${p.id}': `), p.id);
});
