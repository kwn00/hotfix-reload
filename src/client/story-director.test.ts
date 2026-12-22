// 이야기 진행: 언제 말하고 언제 참는가 (만든 스냅샷으로 하나씩, 그리고 실제 판을 끝까지 돌려서)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enterRoom, newGame, TILE, type State } from '../shared/game.ts';
import { ROOMS } from '../shared/level.ts';
import { reach } from '../shared/levelcheck.ts';
import { snapshot, type EnemyView, type SnapMsg } from '../shared/protocol.ts';
import { NO_INPUT, Runner } from '../shared/runner.ts';
import type { ChatLine } from './contracts.ts';
import { PROPS } from './story/data-props.ts';
import { RICOCHET } from './story/data-text.ts';
import { Director, HOLD_TIME, LINE_TIME, MUST, QUICK_TIME } from './story/director.ts';
import { CHAT, CODEX } from './story/text.ts';

const DT = 1 / 60;
const memory = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
/** 방 하나의 스냅샷을 원하는 대로 고쳐 가며 돌리는 틀 */
function rig(room = 0, store = memory()) {
  const lines: (ChatLine & { t: number })[] = [], met: string[] = [], g = newGame(1); if (room) enterRoom(g, room);
  let t = 0; const d = new Director(l => lines.push({ ...l, t }), id => met.push(id), store);
  let s: SnapMsg = { ...snapshot(g), enemies: [] };
  const run = (sec: number, over: Partial<SnapMsg> = {}, events: string[] = []) => { s = { ...s, ...over }; const n = Math.max(1, Math.round(sec / DT));
    for (let i = 0; i < n; i++) { t += DT; d.frame(s, i ? [] : events, DT); } };
  const go = (col: number, row = 10) => ({ p: { ...s.p, x: (col + 0.5) * TILE, y: (row + 1) * TILE } });
  const quiet = () => { run(30, { alarm: 'calm' }); lines.length = 0; };
  d.reset(0);
  return { d, lines, met, run, go, quiet, store, tag: () => d.tag, reading: () => d.reading, get s() { return s; }, set s(v) { s = v; }, texts: () => lines.map(l => l.text), g };
}
const foe = (kind: EnemyView['kind'], x: number, o: Partial<EnemyView> = {}): EnemyView => ({
  id: 77, kind, x, y: 352, dir: -1, aim: null, grabbed: false, seen: true, vuln: true, fade: 1, hp: 1, alert: false, phase: '', wind: 0, left: 0, ...o });
const said = (r: { texts(): string[] }, id: string) => CHAT[id].some(l => r.texts().includes(l.text));

test('방 입장: 한 줄에 2.6초, 다시 시도할 때는 되풀이하지 않는다', () => {
  const r = rig(); r.d.enter(0, 0); r.run(12);
  assert.deepEqual(r.texts(), CHAT['enter.00'].map(l => l.text)); assert.ok(Math.abs(r.lines[1].t - r.lines[0].t - LINE_TIME) < 0.05);
  r.d.enter(0, 1); r.run(12); assert.equal(r.lines.length, 3); assert.deepEqual(r.met.slice(0, 3), ['box', 'hotfix', 'channel']);
});

test('들킨 상태: 보통 말은 4초까지 미뤘다가 버리고, 뼈대는 조용해질 때까지 기다린다', () => {
  const a = rig(2); a.run(HOLD_TIME + 3, { alarm: 'alarmed' }); assert.equal(a.lines.length, 0); a.run(5, { alarm: 'calm' }); assert.equal(a.lines.length, 0);
  const b = rig(2); b.run(3, { alarm: 'alarmed' }); b.run(3, { alarm: 'calm' }); assert.ok(said(b, 'enter.02'));
  const c = rig(1); c.run(30, { alarm: 'alarmed' }); assert.equal(c.lines.length, 0); c.run(6, { alarm: 'calm' }); assert.deepEqual(c.texts(), CHAT['enter.01'].map(l => l.text));
  assert.ok(MUST.has('enter.13') && MUST.has('boss.monday.half') && !MUST.has('enter.02') && MUST.size === 14);
});

test('차례: 급한 것이 먼저 끼어들고, 하던 말은 이어서 마친다', () => {
  const r = rig(7); r.run(2); assert.equal(r.lines.length, 1); // enter.07 의 첫 줄
  r.run(1, { alarm: 'alarmed' }, ['siren']); assert.equal(r.lines[1].text, CHAT['siren.ring'][0].text); assert.ok(r.lines[1].t - r.lines[0].t < LINE_TIME);
  r.run(3); assert.equal(r.lines[2].text, CHAT['siren.ring'][1].text); r.run(5, { alarm: 'calm' }); assert.equal(r.lines[3].text, CHAT['enter.07'][1].text);
});

test('경보기: 처음 · 다음부터 · 울리던 것을 껐을 때만 · 지원 병력', () => {
  const r = rig(7); r.quiet(); const bell = (t: number, alive = true) => ({ sirens: [{ id: 5, x: 1, y: 1, alive, t }] });
  r.run(1, bell(-1)); r.run(6, bell(-1, false), ['siren-off']); assert.equal(r.lines.length, 0); // 울리기 전에 쐈다
  r.run(1, { ...bell(3), alarm: 'alarmed' }, ['siren']); r.run(9, bell(-1), ['reinforce']);
  assert.ok(said(r, 'siren.ring') && r.texts().includes(CHAT['siren.reinforce'][0].text));
  r.lines.length = 0; r.run(1, bell(3), ['siren']); r.run(6, { ...bell(-1, false), alarm: 'calm' }, ['siren-off']); assert.ok(said(r, 'siren.again/a') && said(r, 'siren.off'));
  r.lines.length = 0; r.run(4, bell(3), ['siren']); assert.equal(r.lines.length, 0); assert.ok(r.met.includes('siren'));
});

test('불 · 걸림 · 빈 총 · 커피 · 체력 1 은 한 판에 한 번', () => {
  const r = rig(8); r.quiet();
  for (let i = 0; i < 2;
    i++) for (const [ev, o] of [['switch', { lights: true }], ['switch', { lights: false }], ['jam', {}], ['slide-lock', {}], ['heal', {}],
    ['hit', { p: { ...r.s.p, hp: 1 } }]] as const) r.run(7, o as Partial<SnapMsg>, [ev]);
  assert.deepEqual(r.texts(), ['light.on/a', 'light.off/a', 'gun.jam/a', 'gun.slidelock/a', 'item.coffee', 'hp.1/a'].flatMap(id => CHAT[id].map(l => l.text)));
  assert.ok(r.met.includes('switch') && r.met.includes('coffee'));
  const z = rig(11); z.quiet(); z.run(7, {}, ['heal']); assert.deepEqual(z.texts(), CHAT['item.coffee.act3'].map(l => l.text));
});

test('쓰러짐: 1 · 3 · 7번째에만', () => {
  const r = rig(3); r.quiet();
  for (let n = 1; n <= 8; n++) { r.run(1.4, { dead: true, deaths: n }, ['hit', 'dead']); r.run(9, { dead: false }); }
  assert.deepEqual(r.texts(), [1, 3, 7].flatMap(n => CHAT[`death.${n}/a`].map(l => l.text))); assert.ok(r.met.includes('snapshot'));
});

test('변형: 이 브라우저에서 시작한 판 수로 고른다 (이어서 하기는 하던 판의 것)', () => {
  const store = memory(), pick = () => { const r = rig(3, store); r.quiet(); r.run(4, {}, ['jam']); return r; };
  assert.ok(said(pick(), 'gun.jam/a')); const two = pick(); assert.ok(two.texts().includes(CHAT['gun.jam/b'][1].text)); assert.equal(store.m.get('hr-story-runs'), '2');
  two.lines.length = 0; two.d.reset(3); two.run(1); two.run(4, {}, ['jam']); assert.ok(two.texts().includes(CHAT['gun.jam/b'][1].text));
  assert.equal(store.m.get('hr-story-runs'), '2');
});

test('처음 또렷이 본 적: 이름표는 브라우저마다, 대사는 판마다 한 번', () => {
  const store = memory(), r = rig(2, store); r.quiet();
  r.run(1, { enemies: [foe('npe', r.s.p.x + 200, { seen: false })] }); assert.equal(r.tag(), null); r.run(1, { enemies: [foe('npe', r.s.p.x + 700)] });
  assert.equal(r.tag(), null); // 가려졌거나 화면 밖
  r.run(1, { enemies: [foe('npe', r.s.p.x + 200)] }); assert.equal(r.tag()?.name, 'NullPointerException'); assert.equal(r.tag()?.id, 77); r.run(3); assert.equal(r.tag(), null);
  assert.ok(said(r, 'first.npe')); assert.ok(r.met.includes('npe'));
  const b = rig(2, store); b.quiet(); b.run(3, { enemies: [foe('npe', b.s.p.x + 200)] }); assert.equal(b.tag(), null); assert.ok(said(b, 'first.npe'));
  // 말할 틈이 없었으면 버리고, 다른 같은 적을 만났을 때 다시 해 본다
  const c = rig(2); c.quiet(); c.run(9, { alarm: 'alarmed', enemies: [foe('debt', c.s.p.x + 100)] }); c.run(3, { alarm: 'calm' }); assert.equal(c.lines.length, 0);
  c.run(6, { enemies: [foe('debt', c.s.p.x + 100, { id: 78 })] }); assert.ok(said(c, 'first.debt'));
});

test('소품: 가까이 서 있는 동안 읽히고, 대사는 처음 한 번. 다른 층에서는 읽히지 않는다', () => {
  const r = rig(7); r.quiet();
  r.run(0.5, r.go(8)); assert.equal(r.reading()?.id, 'ctrl.history'); assert.equal(r.reading()?.lines.length, 3); assert.equal(r.reading()?.y, 352); r.run(9);
  assert.ok(r.reading()); assert.deepEqual(r.texts(), CHAT['read.ctrl.history'].map(l => l.text));
  r.run(0.2, r.go(9)); assert.ok(r.reading()); r.run(0.2, r.go(10)); assert.equal(r.reading(), null); r.run(9, r.go(8)); assert.ok(r.reading()); assert.equal(r.lines.length, 3);
  const n = rig(4); n.quiet(); n.run(1, n.go(20, 10)); assert.equal(n.reading(), null); n.run(1, n.go(20, 6)); assert.equal(n.reading()?.id, 'note.04');
  assert.ok(n.met.includes('notes'));
  // 달려 지나가도 읽은 것이다
  const x = rig(12); x.quiet(); for (let c = 3; c < 6; c += 0.08) x.run(DT, x.go(c)); x.run(9); assert.ok(said(x, 'read.exec.order')); assert.ok(x.met.includes('clock.after'));
});

test('나래가 끊긴 뒤: 나래의 줄은 나오지 않고 자동 답장이 나온다', () => {
  const r = rig(13); r.run(12, { record: 552_000 }); assert.ok(r.texts().includes('9분 12초요.'), String(r.texts())); r.lines.length = 0;
  r.run(12, r.go(8)); assert.ok(r.d.offline); assert.deepEqual(r.texts(), CHAT['read.roof.rule'].map(l => l.text)); r.lines.length = 0;
  r.run(6, { sirens: [{ id: 1, x: 0, y: 0, alive: true, t: 3 }] }, ['siren']);
  assert.deepEqual(r.texts(), CHAT['siren.ring'].filter(l => l.who !== 'narae').map(l => l.text)); r.lines.length = 0;
  for (const [ev, o] of [['jam', {}], ['slide-lock', {}], ['heal', {}], ['switch', {}], ['hit', { p: { ...r.s.p, hp: 1 } }], ['dead', { deaths: 1 }]] as const) r.run(7,
    o as Partial<SnapMsg>, [ev]);
  r.run(4, { enemies: [foe('legacy', r.s.p.x + 90)] });
  assert.deepEqual(r.texts(), ['gun.jam.auto', 'gun.slidelock.auto', 'item.coffee.auto', 'hp.1.auto', 'death.1.auto'].flatMap(id => CHAT[id].map(l => l.text)));
  assert.ok(r.lines.every(l => l.who !== 'narae')); r.run(12, { room: 14 }); assert.equal(r.lines.at(-1)?.text, '읽은 사람 0');
});

test('보스: 절반 → 쓰러짐. 절반의 말은 엄폐할 틈을 4초까지 기다렸다가 한다', () => {
  const r = rig(14), boss = (hp: number) => ({ boss: hp > 0 ? { name: '월요일 아침', hp, max: 18 } : null }), m = foe('monday', r.s.p.x + 200); r.run(0.2);
  r.run(1, { ...boss(18), alarm: 'alarmed', enemies: [m] }); assert.ok(r.met.includes('monday'));
  r.run(1, boss(9)); assert.deepEqual(r.texts(), [CHAT['enter.14'][0].text]); r.run(16); // 들킨 채로도 '읽은 사람 0' 이 '읽은 사람 1' 보다 먼저 나온다
  assert.deepEqual(r.texts(), [...CHAT['enter.14'], ...CHAT['boss.monday.half']].map(l => l.text)); r.lines.length = 0;
  r.run(9, { ...boss(0), alarm: 'calm', enemies: [] }, ['kill', 'boss-down']); assert.deepEqual(r.texts(), CHAT['boss.monday.down'].map(l => l.text));
  const c = rig(9), half = { boss: { name: '모놀리스', hp: 8, max: 16 } }; c.quiet(); c.run(3, { ...half, alarm: 'alarmed' }); assert.equal(c.lines.length, 0); c.run(2);
  assert.ok(said(c, 'boss.monolith.half'));
  const q = rig(9); q.quiet(); q.run(1, { ...half, alarm: 'alarmed' }); q.run(1, { alarm: 'alert' }); assert.ok(said(q, 'boss.monolith.half'));
});

test('보스의 마지막 말: 뜸 없이 1.5초 간격으로, 누구보다 먼저 한다. 쓰러진 뒤에 맞지 않는 말은 버린다', () => {
  const r = rig(4), down = CHAT['boss.merge.down'].map(l => l.text), half = { boss: { name: '머지 지옥', hp: 7, max: 14 } };
  r.run(1); assert.deepEqual(r.texts(), [CHAT['enter.04'][0].text]); r.run(1.4, { ...half, alarm: 'alarmed' }); // 입장의 둘째 줄과 절반의 말이 줄 서 있다
  r.run(0.1, { boss: null, alarm: 'calm' }, ['kill', 'boss-down']); assert.equal(r.texts()[1], down[0]); r.run(2 * QUICK_TIME); r.run(20);
  assert.deepEqual(r.texts(), [CHAT['enter.04'][0].text, ...down]); assert.ok(r.lines[3].t - r.lines[1].t < 2 * QUICK_TIME + 0.1);
  assert.deepEqual(r.d.leftover(), []);
});

test('보스의 마지막 말을 다 하기 전에 문을 나서면 남은 줄만 꺼내 준다. 새 방에서 쏟아 내지 않는다', () => {
  const r = rig(9), down = CHAT['boss.monolith.down']; r.quiet(); assert.deepEqual(r.d.leftover(), []); r.run(1, {}, ['boss-down']); assert.equal(r.lines.length, 1);
  assert.deepEqual(r.d.leftover(), down.slice(1)); assert.deepEqual(r.d.leftover(), []);
  r.d.enter(10, 0); r.run(12, { room: 10 }); assert.ok(down.slice(1).every(l => !r.texts().includes(l.text)));
  // 꺼내 가지 않아도 새 방으로 따라오지 않는다 · 이야기를 끄면 남는 것도 없다
  const n = rig(4); n.quiet(); n.run(0.1, {}, ['boss-down']); n.d.enter(5, 0); n.run(20, { room: 5 }); assert.ok(!n.texts().includes(CHAT['boss.merge.down'][1].text));
  const off = rig(4); off.d.setEnabled(false); off.run(0.1, {}, ['boss-down']); assert.deepEqual(off.d.leftover(), []);
  // 다 말하기 전에 쓰러지면 보스도 되살아난다: 다시 쓰러뜨렸을 때 처음부터
  const d = rig(4); d.quiet(); d.run(0.1, {}, ['boss-down']); d.run(1, { dead: true, deaths: 2 }, ['hit', 'dead']); d.run(9, { dead: false }); assert.equal(d.lines.length, 1);
  d.lines.length = 0; d.run(9, {}, ['boss-down']); assert.deepEqual(d.texts(), CHAT['boss.merge.down'].map(l => l.text));
});

test("옥상: '읽은 사람 0 → 1' 을 다 말하기 전에 돌려보내도 빠지지 않는다", () => {
  const r = rig(14), all = ['enter.14', 'boss.monday.half', 'boss.monday.down'].flatMap(id => CHAT[id]).map(l => l.text);
  r.run(2, { boss: { name: '월요일 아침', hp: 18, max: 18 }, alarm: 'alarmed' }); r.run(3, { boss: { name: '월요일 아침', hp: 9, max: 18 } }); assert.equal(r.lines.length, 2);
  r.run(1, { boss: null }, ['kill', 'boss-down']); assert.deepEqual([...r.texts(), ...r.d.leftover().map(l => l.text)], all);
});

test("나래의 끊김: 옥상에 오면 남은 말을 들킨 채로도 서둘러 하고, '연결이 끊겼습니다' 뒤로는 말하지 않는다", () => {
  const start = () => { const r = rig(13); r.run(0.9); r.run(1, r.go(8)); r.run(0.1, { room: 14, alarm: 'alarmed' }); return r; }; // enter.13 은 한 줄, roof.rule 은 아직
  const a = start(), rest = [...CHAT['enter.13'].slice(1), ...CHAT['read.roof.rule'], ...CHAT['enter.14']].map(l => l.text);
  a.run(12); a.run(20, { alarm: 'calm' }); assert.deepEqual(a.texts().slice(1).filter(t => !t.endsWith('초요.')), rest.filter(t => !t.includes('{')));
  // 그 전에 보스의 체력이 절반이 되면 끊김이 먼저다: 남은 나래의 말은 버린다
  const b = start(), boss = (hp: number) => ({ boss: { name: '월요일 아침', hp, max: 18 } }); b.run(1, boss(18)); b.run(1, boss(9)); b.run(40, { alarm: 'calm' });
  const cut = b.texts().indexOf(CHAT['enter.14'][0].text); assert.ok(cut > 0); assert.ok(b.lines.slice(cut).every(l => l.who !== 'narae'), b.texts().join(' / '));
  assert.ok(b.texts().includes('읽은 사람 1'));
});

test("경보: 무엇을 쏠지부터 말하고, 도와줄 봇이 온 뒤에는 '쏴!' 를 하지 않는다", () => {
  const r = rig(7); r.quiet(); r.run(0.1, { alarm: 'alarmed', sirens: [{ id: 5, x: 1, y: 1, alive: true, t: 3 }] }, ['siren']); assert.equal(r.texts()[0], '벽에 빨간 거! 쏴!');
  const q = rig(7); q.run(1); q.run(0.3, { alarm: 'alarmed' }, ['siren']); q.run(12, {}, ['reinforce']); // 앞말에 밀려 아직 못 했다
  assert.ok(!said(q, 'siren.ring')); assert.ok(said(q, 'siren.reinforce'));
});

test('이야기 끄기: 채널 · 소품 · 이름표가 멈추고, 놓치면 안 되는 안내만 남는다', () => {
  const r = rig(7); r.d.setEnabled(false); r.run(9, { ...r.go(8), enemies: [foe('npe', r.s.p.x + 100)] }); assert.equal(r.reading(), null); assert.equal(r.tag(), null);
  assert.equal(r.lines.length, 0); assert.ok(r.met.includes('npe'));
  r.run(6, { alarm: 'alarmed' }, ['siren']); assert.ok(said(r, 'siren.ring')); r.run(6, {}, ['hit', 'ricochet']); assert.equal(r.lines.length, 2);
  assert.equal(r.d.takeHint(), RICOCHET.legacy); assert.equal(r.d.takeHint(), null);
});

test('이어서 하기: 지나온 방의 이야기는 되풀이하지 않는다', () => {
  const r = rig(10); r.d.reset(10); r.d.enter(10, 0); r.run(5, { enemies: [foe('legacy', r.s.p.x + 60)] }, ['siren']); assert.equal(said(r, 'enter.10'), false);
  assert.equal(said(r, 'first.legacy'), false); assert.equal(said(r, 'siren.ring'), false);
  const z = rig(14); z.d.reset(14); assert.ok(z.d.offline);
});

test('도감: 열 수 있는 항목이 빠짐없이 열린다', () => {
  const r = rig(), all = new Set<string>(); const d = new Director(() => {}, id => all.add(id));
  for (let room = 0; room < 15;
    room++) d.frame({ ...r.s, room, enemies: (['bug', 'npe', 'conflict', 'debt', 'legacy', 'qa', 'drone', 'merge', 'monolith', 'monday'] as const)
    .map((k, i) => foe(k, r.s.p.x, { id: i })), ammo: { chamber: 1, mag: 0, slots: [], grip: null }, slowmo: true }, ['pickup', 'heal', 'glass', 'switch', 'siren', 'dead'], DT);
  for (const p of PROPS) for (let i = 0; i < 2; i++) d.frame({ ...r.s, room: p.room, p: { ...r.s.p, x: (p.col + 0.5) * TILE, y: (p.row + 1) * TILE } }, [], 1);
  for (const id of ['act1.end.1', 'act1.end.2', 'act2.end.3', 'end.6', 'cookie.1', 'cookie.2']) d.saw(id);
  assert.deepEqual([...all].sort(), CODEX.map(c => c.id).sort());
});

test('실제 판: 열다섯 방을 걸어서 지나가면 뼈대가 빠짐없이 나오고, 같은 말을 두 번 하지 않는다', () => {
  const r = new Runner(11), s: State = r.state, lines: ChatLine[] = [], d = new Director(l => lines.push(l), () => {}, memory()); d.reset(0);
  const rng = s.rng, step = (ev: string[]) => { r.tick(NO_INPUT); ev.push(...s.events); };
  for (let room = 0; room < ROOMS.length; room++) {
    if (s.room !== room) enterRoom(s, room);
    const xs = reach(s.map).points.sort((a, b) => a.x - b.x), W = s.map.w * TILE; let hurt = false;
    // 걷는 빠르기로 왼쪽에서 오른쪽까지 (소품이 있는 층을 고른다). 보스는 가운데쯤에서 반을 깎고, 7초를 더 싸운 뒤 쓰러뜨린다
    for (let x = 60; x < W - 50; x += 5) {
      const want = PROPS.find(p => p.room === room && Math.abs((p.col + 0.5) * TILE - x) < 40), q = xs.filter(p => Math.abs(p.x - x) < 8)
        .sort((a, b) => Math.abs(a.y - (want ? (want.row + 1) * TILE : 352)) - Math.abs(b.y - (want ? (want.row + 1) * TILE : 352)))[0]; if (!q) continue;
      s.p.x = q.x; s.p.y = q.y; s.p.vy = 0; s.p.invuln = 9; const ev: string[] = [], b = s.enemies.find(e => ROOMS[room].boss === e.kind);
      if (b && x > W * 0.5) { b.hp = Math.min(b.hp, hurt ? 1 : 7);
        if (!hurt) for (let i = 0; i < 210; i++) { s.p.invuln = 9; const e: string[] = []; step(e); d.frame(snapshot(s), e, 1 / 30); } hurt = true;
        if (x > W * 0.8 && b.hp > 0) { b.phase = b.kind === 'monolith' ? 'vent' : 'stand'; b.phaseT = 9; b.vy = 0;
        s.bullets.push({ id: 9e5 + x, x: b.x - 1, y: b.y - 30, vx: 1, vy: 0, life: 1, enemy: false }); } }
      step(ev); d.frame(snapshot(s), ev, 1 / 30);
    }
    for (let i = 0; i < 400; i++) { s.p.invuln = 9; s.enemies = []; const ev: string[] = []; step(ev); d.frame(snapshot(s), ev, 1 / 30); }
  }
  const texts = lines.map(l => l.text), has = (id: string) => CHAT[id].every(l => l.text.includes('{') || texts.includes(l.text));
  for (const id of MUST) assert.ok(has(id), id);
  const count = new Map<string, number>(); for (const t of texts) count.set(t, (count.get(t) ?? 0) + 1);
  for (const [t, n] of count) assert.ok(n === 1 || Object.values(CHAT).flat().filter(l => l.text === t).length >= n, `${t} × ${n}`);
  assert.ok(texts.every(t => !/[{}]/.test(t))); assert.equal(s.rng, rng); assert.ok(texts.indexOf('읽은 사람 0') < texts.indexOf('읽은 사람 1'));
  const cut = texts.indexOf(CHAT['read.roof.rule'][2].text); assert.ok(lines.slice(cut + 1).every(l => l.who !== 'narae'));
  assert.ok(cut < texts.indexOf(CHAT['enter.14'][0].text));
});
