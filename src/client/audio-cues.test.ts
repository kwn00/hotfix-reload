import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CueTracker, GUN_AT, MUFFLE, ambientOf, place, sirenGap, TELL_LEAD, spaceOf, surfaceOf, type Cue } from './audio/cues.ts';
import { LAST_CALL } from './gfx/aim.ts';
import { SOUND_IDS } from './audio/synth.ts';
import { ROOMS } from '../shared/level.ts';
import { ENEMY, SIREN, TICK, enterRoom, makeEnemy, newGame, type State } from '../shared/game.ts';
import { roomMsg, snapshot, type SnapMsg } from '../shared/protocol.ts';
import { NO_INPUT, Runner, type TickInput } from '../shared/runner.ts';
import type { AudioFrame, Mode } from './contracts.ts';

const DT = TICK;
const names = (c: readonly Cue[]) => c.map(q => q.sound);
/** 스냅샷을 차례로 보여 주며 신호를 모은다 */
class Player {
  t = new CueTracker(); all: (Cue & { at: number })[] = []; stops: string[] = []; now = 0;
  constructor(public st: State = newGame(3), public mode: Mode = 'play') { this.show(); }
  show(over: Partial<SnapMsg> = {}, events: string[] = [], dt = DT) {
    const s = { ...snapshot(this.st), ...over } as SnapMsg, f: AudioFrame = { mode: this.mode, room: roomMsg(this.st), s, prev: null, events, dt };
    const r = this.t.update(f); this.all.push(...r.cues.map(c => ({ ...c, at: this.now + c.delay }))); this.stops.push(...r.stops); this.now += dt; return r;
  }
  p(over: Partial<SnapMsg['p']>, events: string[] = []) { return this.show({ p: { ...snapshot(this.st).p, ...over } }, events); }
}
const find = (c: readonly Cue[], id: string) => c.find(q => q.sound === id);

test('방마다 바닥 · 울림 · 환경음이 정해진다', () => {
  const r = (room: number) => ({ room, theme: ROOMS[room].theme ?? 'office', dark: !!ROOMS[room].dark } as const);
  assert.deepEqual([0, 1, 6, 11, 14].map(i => surfaceOf(r(i))), ['Hard', 'Carpet', 'Metal', 'Hard', 'Gravel']);
  assert.deepEqual([0, 6, 11, 14].map(i => spaceOf(r(i))), ['office', 'server', 'stair', 'roof']);
  assert.deepEqual([0, 1, 5, 7, 8, 11, 14].map(i => ambientOf(r(i))), ['pantry', 'office', 'server', 'control', 'dark', 'stair', 'roof']);
});
test('쏘기: 총성 → 0.045초에 물러남 → 0.125초에 닫힘 → 탄피. 화면의 총과 같은 시간이다', () => {
  const c = new Player().show({}, ['fire']).cues;
  assert.equal(find(c, 'shot')!.delay, 0);
  assert.ok(Math.abs(find(c, 'slideBack')!.delay - 0.045) < 1e-9 && Math.abs(find(c, 'slideFwd')!.delay - 0.125) < 1e-9);
  assert.ok(find(c, 'casing')!.delay > 0.4);
  assert.ok(c.filter(q => q.sound === 'shot' || q.sound.startsWith('slide')).every(q => q.bus === 'gun' && q.pan === 0));
});
test('쏘기: 뒤로 멈추면 닫히는 소리 대신 멈춤쇠, 걸리면 둔탁하게 막히고 탄피가 떨어지지 않는다', () => {
  const lock = names(new Player().show({}, ['fire', 'slide-lock']).cues), jam = names(new Player().show({}, ['jam']).cues);
  assert.ok(lock.includes('slideLock') && !lock.includes('slideFwd'));
  assert.ok(jam.includes('slideJam') && !jam.includes('slideFwd') && !jam.includes('casing'));
});
test('슬라이드 당기기: 0.09초에 끝까지, 0.29초에 닫힌다. 슬로모션이면 모두 느려진다', () => {
  const c = new Player().show({}, ['rack']).cues, slow = new Player().show({ slowmo: true }, ['rack']).cues;
  assert.ok(Math.abs(find(c, 'slideFwd')!.delay - 0.29) < 1e-9);
  assert.ok(Math.abs(find(slow, 'slideFwd')!.delay - 0.29 / 0.6) < 1e-9);
  assert.ok(find(new Player().show({}, ['rack', 'slide-lock']).cues, 'slideLock')!.delay < GUN_AT.rackFwd);
});
test('탄 수가 소리로 새지 않는다: 탄이 몇 발 남았든 신호가 똑같다', () => {
  const run = (mag: number, slots: number[]) => {
    const st = newGame(3); st.gun.mag = mag; st.gun.slots = [slots[0], slots[1], null, null]; st.gun.grip = 1 + slots[0] % 8; const p = new Player(st);
    for (const e of ['fire', 'eject', 'grab', 'insert', 'stow', 'pickup', 'rack']) p.show({ ammo: { chamber: 1, mag, slots, grip: mag } }, [e]);
    return JSON.stringify(p.all);
  };
  assert.equal(run(8, [8, 8]), run(1, [1, 0]));
});
test('같은 스냅샷을 여러 번 보여 주어도 소리가 겹치지 않는다', () => {
  const p = new Player(), n = p.all.length;
  for (let i = 0; i < 30; i++) p.show({}, [], 1 / 120);
  assert.equal(p.all.length, n);
});
test('발소리: 걸으면 42px 마다, 숙이면 작고 잦게, 방에 맞는 바닥으로', () => {
  const walk = (room: number, crouch: boolean) => {
    const st = newGame(3); enterRoom(st, room); const p = new Player(st), x = st.p.x; for (let i = 1; i <= 60; i++) p.p({ x: x + i * 5, crouch });
    return p.all.filter(q => q.sound.startsWith('step'));
  };
  assert.equal(walk(0, false).length, 7); assert.ok(walk(0, false).every(q => q.sound === 'stepHard'));
  // 화면은 틱보다 자주 그려진다 (60 · 120프레임): 그 사이 멈춘 것으로 보지 않는다
  const st = newGame(3), p = new Player(st), x = st.p.x, view = (i: number) => ({ p: { ...snapshot(st).p, x: x + i * 5 } });
  for (let i = 1; i <= 60; i++) for (let k = 0; k < 4; k++) p.show(view(i), [], DT / 4);
  assert.equal(p.all.filter(q => q.sound === 'stepHard').length, 7);
  const low = walk(6, true); assert.equal(low.length, 11); assert.ok(low.every(q => q.sound === 'stepMetal' && q.gain < 0.5));
});
test('착지: 떨어진 빠르기만큼 크다. 살짝 내려선 것은 소리가 없다', () => {
  const land = (vy: number) => { const p = new Player(); p.p({ ground: false, vy, y: 300 }); return find(p.p({ ground: true, vy: 0 }).cues, 'land')?.gain ?? 0; };
  assert.equal(land(120), 0); assert.ok(land(900) > land(400) && land(400) > 0);
});
test('순간이동(방이 바뀜 · 다시 시작)은 발소리나 쓰러지는 소리가 아니다', () => {
  const p = new Player(newGame(3)); enterRoom(p.st, 1); const c = p.show({}, ['door']).cues;
  assert.deepEqual(names(c), ['door']);
  p.show({ dead: true }, ['hit', 'dead']); const r = names(p.show().cues); assert.deepEqual(r, ['restore']);
});

function withFoe(kind: 'bug' | 'qa' | 'drone' | 'legacy', dx: number) {
  const st = newGame(3); enterRoom(st, 1); st.enemies = [makeEnemy(st, kind, st.p.x + dx, st.p.y)]; return st;
}
test('적의 총소리: 쏜 자리에서, 멀수록 작게, 벽 너머면 먹먹하게', () => {
  const shot = (dx: number, seen: boolean) => {
    const p = new Player(withFoe('qa', dx)), e = snapshot(p.st).enemies[0];
    return find(p.show({ enemies: [{ ...e, seen, wind: 1, aim: 0 }], flashes: [{ x: e.x, y: e.y - 40, enemy: true }] }, ['enemy-fire']).cues, 'qaShot')!;
  };
  assert.ok(shot(200, true).pan > 0 && shot(-60, true).pan < 0);
  assert.ok(shot(100, true).gain > shot(600, true).gain);
  assert.equal(shot(200, true).lowpass, 0); assert.equal(shot(200, false).lowpass, MUFFLE);
  assert.ok(Math.abs(place({ x: 0, y: 0 }, 9999, 0).pan) <= 0.85);
});
test('조준 예고: 조준선이 하얗게 깜빡이기 시작하는 때(쏘기 0.5초 전)에 울리고, 조준이 풀리면 끊긴다', () => {
  assert.equal(TELL_LEAD, LAST_CALL, '소리와 깜빡임이 같은 때를 알린다');
  const p = new Player(withFoe('bug', 200)), e = snapshot(p.st).enemies[0], tele = ENEMY.bug.telegraph; let told = 0, at = 0;
  for (let t = 0; t < tele; t += DT) {
    const r = p.show({ enemies: [{ ...e, aim: 3, wind: Math.round(t / tele * 100) / 100 }] }); const c = find(r.cues, 'aimTell');
    if (c) { told++; at = p.now - DT + c.delay; }
  }
  assert.equal(told, 1); assert.ok(Math.abs(tele - at - TELL_LEAD) < 0.04, `예고 ${at} / 발사 ${tele}`);
  p.stops = []; p.show({ enemies: [{ ...e, aim: 3, wind: 0.9 }] }); p.show({ enemies: [{ ...e, aim: null, wind: 0 }] }); assert.deepEqual(p.stops, [`aim${e.id}`]);
});
test('쓰러뜨림: 있던 자리에서 소리가 나고, 아직 산 적을 맞히면 맞은 소리', () => {
  const p = new Player(withFoe('drone', 260)), e = snapshot(p.st).enemies[0], hit = p.show({ enemies: [{ ...e, hp: 0.5 }] }).cues;
  assert.ok(find(hit, 'foeHit')); const c = find(p.show({ enemies: [] }, ['kill']).cues, 'killDrone')!; assert.ok(c.pan > 0.4);
});
test('경보: 남은 시간을 따라 촘촘해지고, 부수면 바로 끊긴다', () => {
  const st = newGame(3); enterRoom(st, 7); const p = new Player(st), a = st.sirens[0], at = (t: number, alive = true) => [{ id: a.id, x: a.x, y: a.y, alive, t }];
  let t = SIREN.time; for (; t > 1; t -= DT) p.show({ sirens: at(t) });
  const beeps = p.all.filter(q => q.sound === 'siren'); assert.ok(beeps.length >= 7 && beeps.length <= 11, String(beeps.length));
  const gaps = beeps.slice(1).map((q, i) => q.at - beeps[i].at); assert.ok(gaps[0] > gaps.at(-1)!, gaps.join()); assert.ok(gaps.every(g => g > 0.12 && g < 0.31));
  assert.deepEqual(beeps.slice(0, 4).map(q => q.variant), [0, 1, 0, 1]); assert.ok(sirenGap(3) > sirenGap(0));
  const r = p.show({ sirens: at(-1, false) }, ['siren-off']); assert.ok(r.stops.includes('siren')); assert.equal(r.siren, false);
  const n = p.all.filter(q => q.sound === 'siren').length; for (let i = 0; i < 30; i++) p.show({ sirens: at(-1, false) });
  assert.equal(p.all.filter(q => q.sound === 'siren').length, n);
});
test('심장: 체력이 한 칸 남으면 뛰고, 멈춤 · 타이틀에서는 조용하다', () => {
  const p = new Player(), beat = () => { const n = p.all.length; for (let i = 0; i < 90; i++) p.p({ hp: 1 }); return p.all.slice(n).filter(q => q.sound === 'heart').length; };
  assert.ok(beat() >= 3); p.mode = 'pause'; assert.equal(beat(), 0); p.mode = 'title'; assert.equal(beat(), 0);
});
test('보스의 단계: 모놀리스의 조준 · 통풍구, 월요일 아침의 순간이동', () => {
  const st = newGame(3); enterRoom(st, 9);
  const p = new Player(st), b = snapshot(st).enemies.find(e => e.kind === 'monolith')!,
    go = (phase: string) => names(p.show({ enemies: [{ ...b, phase: phase as 'idle' }] }).cues);
  assert.deepEqual(go('charge'), ['charge']); go('fire'); assert.deepEqual(go('vent'), ['ventOpen']); assert.deepEqual(go('cool'), ['ventClose']);
});
test('실제로 돌린 판: 모든 방에서 신호가 온전하고, 한 프레임에 너무 많지 않다', () => {
  const r = new Runner(11), t = new CueTracker(); let seen = 0;
  for (let room = 0; room < ROOMS.length; room++) {
    enterRoom(r.state, room);
    for (let i = 0; i < 240; i++) {
      const inp: TickInput = { ...NO_INPUT, mx: i % 80 < 60 ? 1 : -1, jump: i % 37 === 0, fire: i % 9 === 0, slowmo: i % 100 > 80, aim: (i % 40) / 40 - 0.5,
        act: i % 50 === 0 ? 'eject' : i % 50 === 10 ? 'grab1' : i % 50 === 25 ? 'insert' : i % 50 === 40 ? 'rack' : null };
      r.tick(inp); r.state.p.hp = 2;
      const q = t.update({ mode: 'play', room: roomMsg(r.state), s: snapshot(r.state), prev: null, events: r.state.events, dt: DT }); seen += q.cues.length;
      assert.ok(q.cues.length <= 24, `한 틱에 ${q.cues.length}개`);
      for (const c of q.cues) {
        assert.ok(SOUND_IDS.includes(c.sound), c.sound); assert.ok([c.gain, c.pan, c.delay, c.lowpass, c.rate].every(Number.isFinite), c.sound);
        assert.ok(c.gain >= 0 && c.gain <= 1.2 && Math.abs(c.pan) <= 1 && c.delay >= 0 && c.delay < 2 && c.rate > 0.2 && c.rate < 2, JSON.stringify(c));
      }
    }
  }
  assert.ok(seen > 1000);
});
test('소리를 내지 않던 동안(다시 보기의 4배속 · 옮기기)의 일은 다시 들릴 때 한꺼번에 나지 않는다', () => {
  const st = newGame(3), p = new Player(st); st.enemies = [makeEnemy(st, 'debt', st.p.x + 200, st.p.y)]; p.show(); const e = snapshot(st).enemies[0], n = p.all.length;
  p.mode = 'hold'; p.show({ enemies: [{ ...e, x: e.x - 20, hp: e.hp - 1, alert: true }] }); p.show({ enemies: [{ ...e, x: e.x - 120, hp: e.hp - 2, alert: true, phase: 'charge' }] }); assert.equal(p.all.length, n);
  p.mode = 'play'; p.show({ enemies: [{ ...e, x: e.x - 121, hp: e.hp - 2, alert: true, phase: 'charge' }] }); assert.deepEqual(names(p.all.slice(n)).filter(x => ['foeHit', 'spot', 'foeStep', 'ventOpen', 'charge'].includes(x)), []);
  // 경보: 지나간 박자를 몰아서 내지 않는다. 그사이에 부서졌으면 끊는다
  const s7 = newGame(3); enterRoom(s7, 7); const q = new Player(s7), a = s7.sirens[0], at = (t: number, alive = true) => ({ sirens: [{ id: a.id, x: a.x, y: a.y, alive, t }] }), count = () => q.all.filter(c => c.sound === 'siren').length;
  q.show(at(SIREN.time)); q.mode = 'hold'; for (let t = SIREN.time; t > 0.8; t -= 0.1) q.show(at(t)); q.show(at(0.78)); const was = count(); q.mode = 'play'; q.show(at(0.75)); assert.ok(count() - was <= 1, String(count() - was));
  q.mode = 'hold'; const r = q.show(at(-1, false)); assert.ok(r.stops.includes('siren')); assert.equal(r.siren, false);
});
