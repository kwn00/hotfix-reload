import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AimTrack, DOWN, LEAD, Playback, STAY, type Reel } from './playback.ts';
import { spent, SPEEDS, versus } from './ui/filmbar.ts';
import { FILM, REPORT } from './story/data-text.ts';
import { ROOMS } from '../shared/level.ts';
import { snapshot } from '../shared/protocol.ts';
import { inputsOf, replay, type ReplayLog } from '../shared/replay.ts';
import { Runner } from '../shared/runner.ts';

/** 끝까지 깬 네 판과 그 결과 */
const WINS = [12, 101, 202, 303].map(n => { const w = JSON.parse(readFileSync(new URL(`../shared/testdata/win-${n}.json`, import.meta.url), 'utf8')) as { seed: number; log: ReplayLog }; return { ...w, r: replay(w.seed, w.log) }; });
const reelOf = (w: { seed: number; log: ReplayLog }, record: number): Reel => ({ seed: w.seed, log: w.log, record, name: null, place: null, mine: false });
/** 나눠서 하는 일을 끝까지 */
function all<T>(g: Generator<number, T>): T { let x = g.next(); while (!x.done) x = g.next(); return x.value; }
const open = (w: (typeof WINS)[number]) => { const f = all(Playback.open(reelOf(w, w.r.record))); assert.ok(f); return f; };
/** 끝까지 튼 뒤의 결과 (replay() 의 결과와 견줄 것) */
function finish(f: Playback) {
  while (f.tick() !== 'end') { /* 끝까지 */ } const s = f.runner.state, { won, room, kills, deaths, record } = f.snap;
  return { won, room, kills, deaths, record, time: Math.floor(s.time), score: f.snap.score, ticks: f.runner.ticks, splits: [...f.runner.splits] };
}
const near = (a: number, b: number) => Math.abs(Math.cos(a) - Math.cos(b)) < 1e-5 && Math.abs(Math.sin(a) - Math.sin(b)) < 1e-5;

test('되살린 판은 서버가 다시 돌린 결과와 같다: 처음부터 봐도, 가운데로 갔다가 봐도, 뒤로 돌아와서 봐도', () => {
  for (const w of WINS) {
    const f = open(w), last = ROOMS.length - 1; assert.equal(f.at, 0); assert.equal(f.snap.room, 0); assert.equal(f.starts.length, ROOMS.length); assert.deepEqual([...f.splits], w.r.splits); assert.deepEqual(f.falls, []);
    assert.deepEqual(finish(f), w.r); assert.equal(f.tick(), 'end'); assert.equal(f.at, f.end); // 끝난 뒤에는 더 나아가지 않는다
    all(f.seek(f.starts[7])); assert.equal(f.room.room, 7); assert.equal(f.snap.room, 7); assert.equal(f.prev, null); assert.equal(f.goal, null); const at7 = f.snap; assert.deepEqual(finish(f), w.r);
    all(f.seek(f.starts[last])); all(f.seek(f.starts[7])); assert.deepEqual(f.snap, at7); assert.equal(f.at, f.starts[7]); assert.deepEqual(finish(f), w.r);
    all(f.seek(f.end)); assert.equal(f.snap.won, true); assert.equal(f.tick(), 'end');
  }
});

test('틱마다의 그림이 하던 판과 같다: 방이 바뀐 틱을 알리고, 그때는 앞 모습이 없다. 벽시계가 뛴 때는 옮겨도 남는다', () => {
  const w = WINS[0], f = open(w), r = new Runner(w.seed), rooms: number[] = [];
  for (const i of inputsOf(w.log)) {
    r.tick(i); const k = f.tick(); assert.deepEqual(f.snap, snapshot(r.state)); assert.equal(f.fired, i.fire);
    if (k === 'room') { rooms.push(f.at); assert.equal(f.prev, null); assert.equal(f.room.room, r.state.room); } if (r.state.won) { assert.equal(k, 'end'); break; }
  }
  assert.deepEqual(rooms, f.starts.slice(1)); const { mergeAt, monolithAt, act2At } = f.marks; assert.ok(mergeAt && monolithAt && act2At);
  all(f.seek(f.starts[12])); assert.deepEqual([f.marks.mergeAt, f.marks.monolithAt, f.marks.act2At], [mergeAt, monolithAt, act2At]); all(f.seek(0)); assert.equal(f.marks.mergeAt, null);
});

test('쏜 틱의 총은 시뮬레이션이 쏜 각도 그대로이고, 언제나 기록이 보는 쪽을 본다', () => {
  for (const w of WINS) {
    const f = open(w); let shots = 0;
    for (const i of inputsOf(w.log)) {
      if (f.tick() === 'end') break; const s = f.runner.state, mine = s.flashes.some(q => !q.enemy);
      for (const k of [0, 0.5, 1]) { const a = f.angle(k); assert.ok(Number.isFinite(a)); assert.equal(Math.cos(a) >= -1e-9, Math.cos(i.aim) >= 0, `${f.at}`); if (mine) assert.ok(near(a, s.aim), `${f.at}: ${a} ${s.aim}`); }
      if (mine) shots++;
    }
    assert.ok(shots > 20);
  }
});

test('총의 각도: 쏘기 전에 들고, 쏜 뒤 머물다가 내린다. 늦게 나간 발은 누른 때부터 나갈 때까지 그대로, 가까운 발은 곧바로 잇는다', () => {
  const make = (n: number, keys: [t: number, aim: number][], left: (t: number) => boolean = () => false, late = -1) => {
    const a = new AimTrack(n), m = new Map(keys); for (let t = 0; t < n; t++) a.add(t, m.get(t) ?? (left(t) ? Math.PI : 0), m.has(t), t === late); a.close(n); return a;
  };
  const one = make(100, [[40, 0.8]]); assert.equal(one.at(40 - LEAD, 0), 0); assert.ok(one.at(37, 0) > 0.2 && one.at(37, 0) < 0.8); for (let t = 40; t <= 40 + STAY; t++) assert.ok(near(one.at(t, 0), 0.8));
  assert.ok(Math.abs(one.at(40 + STAY + DOWN, 0)) < 1e-6); for (let t = 0; t < 99; t++) assert.ok(Math.abs(one.at(t + 1, 0) - one.at(t, 1)) < 1e-6); // 틱과 틱이 이어진다
  const late = make(80, [[20, -0.6], [45, -0.6]], undefined, 45); for (let t = 20; t <= 45 + STAY; t++) assert.ok(near(late.at(t, 0), -0.6), String(t));
  const pair = make(80, [[20, 0.5], [26, -0.7]]); assert.ok(near(pair.at(20, 1), 0.5)); assert.ok(near(pair.at(26, 0), -0.7)); assert.ok(pair.at(23, 0) < 0.5 && pair.at(23, 0) > -0.7); assert.ok(near(make(9, [[4, 0.5], [5, -0.5]]).at(4, 0), 0.5));
  // 왼쪽을 보다가 돌아서도 잇는 동안의 몸은 기록이 보는 쪽이다. 끝의 틱에서도 먼저 돌지 않는다
  const turn = make(60, [[20, Math.PI - 0.5], [30, 0.9]], t => t < 25); for (let t = 0; t < 60; t++) for (const k of [0, 0.99, 1]) assert.equal(Math.cos(turn.at(t, k)) < 0, t < 25, `${t} ${k}`);
  assert.equal(new AimTrack(1).at(-1, 0.5), 0);
});

test('틀지 않는 것: 기록 시간이 다름 · 끝까지 깨지 않음 · 모양이 틀림 · 다른 시드', () => {
  const w = WINS[0], half: ReplayLog = { ...w.log, ticks: 3000, e: w.log.e.slice(0, 200) }, no = (r: Reel) => assert.equal(all(Playback.open(r)), null);
  no(reelOf(w, w.r.record + 1)); no(reelOf(w, 0)); no(reelOf({ seed: w.seed, log: half }, replay(w.seed, half).record)); no(reelOf({ seed: w.seed + 1, log: w.log }, w.r.record));
  for (const log of [{ ...w.log, v: w.log.v + 1 }, { ...w.log, e: [] }, { ...w.log, ticks: 0 }, null, {}] as ReplayLog[]) no(reelOf({ seed: w.seed, log }, w.r.record));
});

test('여는 일은 나눠서 한다. 옮기는 동안에는 떠나온 그림 · 각도 그대로이고, 다시 누르면 가려던 곳에서 센다', () => {
  const w = WINS[1], g = Playback.open(reelOf(w, w.r.record)); let n = 0, x = g.next(); while (!x.done) { assert.ok(x.value > 0 && x.value < 1); n++; x = g.next(); } assert.ok(n >= Math.floor(w.r.ticks / 500));
  const f = x.value!; all(f.seek(f.starts[3] + 100)); const was = f.snap, angle = f.angle(0), job = f.seek(f.starts[13]); assert.equal(f.goal, f.starts[13]); job.next(); assert.ok(f.at > 0 && f.at < f.starts[13]);
  assert.equal(f.snap, was); assert.equal(f.room.room, 3); assert.equal(f.angle(0.7), angle); assert.equal(f.hop(1), f.starts[14]); assert.equal(f.hop(-1), f.starts[12]);
  all(f.seek(f.hop(-1))); assert.equal(f.room.room, 12); assert.equal(f.goal, null); // 하던 일을 버리고 새로 옮겨도 된다
});

test('방 옮기기: 뒤로는 2초 넘게 봤으면 그 방의 처음, 아니면 앞방. 처음과 끝을 넘지 않는다', () => {
  const f = open(WINS[2]), at = (t: number) => { all(f.seek(t)); return [f.hop(-1), f.hop(1)]; }, s = f.starts;
  assert.deepEqual(at(0), [0, s[1]]); assert.deepEqual(at(s[4] + 60), [s[3], s[5]]); assert.deepEqual(at(s[4] + 61), [s[4], s[5]]); assert.deepEqual(at(s[14]), [s[13], f.end]); assert.deepEqual(at(f.end), [s[14], f.end]);
  // 2초는 보는 사람의 시간이다: 4배속이면 네 배만큼 본 뒤다
  all(f.seek(s[4] + 240)); assert.deepEqual([f.hop(-1, 4), f.hop(-1, 2), f.hop(-1)], [s[3], s[4], s[4]]); all(f.seek(s[4] + 241)); assert.equal(f.hop(-1, 4), s[4]);
  assert.equal(f.roomAt(s[4] - 1), 3); assert.equal(f.roomAt(s[4]), 4); assert.equal(f.roomAt(f.end), 14);
});

test('되살아난 틱을 알리고, 쓰러진 자리에서 미끄러져 오지 않는다', () => {
  const f = open(WINS[0]); f.tick(); const s = f.runner.state; s.p.hp = 1; s.p.invuln = 0; s.p.x += 200; s.bullets.push({ id: 1e6, x: s.p.x, y: s.p.y - 20, vx: 0, vy: 0, life: 1, enemy: true });
  assert.equal(f.tick(), null); assert.ok(f.snap.dead && f.prev); let k = f.tick(); while (k === null) { assert.ok(f.prev); k = f.tick(); } assert.equal(k, 'back'); assert.equal(f.prev, null); assert.ok(!f.snap.dead); f.tick(); assert.ok(f.prev);
});

test('방마다의 견줌: 남의 판은 내 가장 빠른 판과, 내 판은 내 최고와. 내 가장 빠른 판 자체에는 적지 않는다', () => {
  const a = WINS[0].r.splits, b = WINS[2].r.splits, them = { mine: false, record: a[14] }, me = { mine: true, record: a[14] }; assert.equal(spent(a, 0), a[0]); assert.equal(spent(a, 4), a[4] - a[3]); assert.equal(spent([], 0), null); assert.equal(spent([1, null, 3], 2), null);
  // 방 5: 이 판 16.8초, 내 판 15.1초. 순위 창처럼 내가 빠르면 초록 ▼
  assert.deepEqual(versus(them, a, b, 4), { t: '▼ 내가 1.8초 빨라요', c: 'good' }); assert.deepEqual(versus({ ...them, record: b[14] }, b, a, 4), { t: '▲ 내가 1.8초 늦어요', c: 'slow' });
  // 내 판을 볼 때는 보고서의 막 비교와 같은 쪽: 이 판이 최고보다 늦으면 노랑 ▲
  assert.deepEqual(versus(me, a, b, 4), { t: '▲ 내 최고보다 1.8초 늦어요', c: 'slow' }); assert.equal(versus({ mine: true, record: b[14] }, b, b, 4), null); assert.equal(versus({ mine: true, record: b[14] }, b, a, 4), null); // 더 빠른 판도 이제 내 최고다
  assert.deepEqual(versus(them, a, a, 4), { t: '= 나와 같아요', c: '' }); assert.equal(versus(them, a, [], 4), null); assert.equal(versus(them, a, [1, 2], 4), null); assert.equal(versus(them, [0, 100_000], [0, 20_000], 1)!.t, '▼ 내가 1:20.0 빨라요');
  assert.deepEqual([...SPEEDS], [1, 2, 4]);
});

test('다시 보기는 저장을 부르지 않는다: playback.ts · filmbar.ts 가 불러오는 모든 파일에 저장 · 서버 · 하던 판이 없다', () => {
  const seen = new Set<string>(), walk = (u: URL) => {
    if (seen.has(u.pathname)) return; seen.add(u.pathname); const src = readFileSync(u, 'utf8');
    for (const m of src.matchAll(/^(?:import|export)\s+(type\s)?[^;]*?from\s+'(\.[^']+)'/gm)) if (!m[1]) walk(new URL(m[2], u)); // 모양만 가져오는 것은 실행할 때 없다
    assert.doesNotMatch(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /localStorage|sessionStorage|\bfetch\(/, u.pathname);
  };
  for (const f of ['./playback.ts', './ui/filmbar.ts']) walk(new URL(f, import.meta.url)); const names = [...seen].map(p => p.split('/src/')[1]); assert.ok(names.includes('shared/game.ts') && names.includes('client/ui/dom.ts'));
  for (const bad of ['client/ui/store.ts', 'client/ui/net.ts', 'client/ui/ranks.ts', 'client/ui/verdict.ts', 'client/session.ts', 'client/story/director.ts', 'client/guide.ts']) assert.ok(!names.includes(bad), bad);
});

test('다시 보기의 글은 문서와 같고, 결말 · 쏜 수 · 남은 탄을 말하지 않는다', () => {
  const doc = readFileSync(new URL('../../docs/design/story-0.6.md', import.meta.url), 'utf8'), blocks = new Map([...doc.matchAll(/^```text film\.(.+?)\n([\s\S]*?)\n```$/gm)].map(m => [m[1], m[2].split('\n')]));
  assert.deepEqual([...blocks.keys()], Object.keys(FILM)); for (const [k, o] of Object.entries(FILM)) assert.deepEqual(Object.entries(o).map(([a, t]) => `${a} | ${t}`), blocks.get(k), k);
  const text = Object.values(FILM).flatMap(o => Object.values(o)).join('\n'); assert.doesNotMatch(text, /금요일|주말|월요일|한기석|선배|옥상|롤백|탄창|탄|쏜|발\b|공식|인증|부정/); assert.equal(REPORT.buttons.film, '이 판 다시 보기');
  assert.doesNotMatch(readFileSync(new URL('./ui/filmbar.ts', import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /[가-힣]{2}/); // 글은 모두 FILM 에서 온다
});
