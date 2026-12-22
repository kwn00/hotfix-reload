// 이야기 장면 진행: 줄 넘기기 · 건너뛰기 · 서버 기다리기 · 끝난 뒤 화면을 돌려놓는가 (화면은 흉내만 낸다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { Shot } from './contracts.ts';
import type { Scene3D } from './scene.ts';
import { COOKIES, ending, interlude, PROLOGUE } from './story/shots.ts';
import { Stage } from './story/stage.ts';

interface Drawn { p: { x: number }; enemies: { id: number }[]; lights: boolean }
function fake() {
  const kids = new Set<unknown>(), rooms: number[] = [],
    U = () => ({ uExposure: { value: 1.2 }, uSat: { value: 1.1 }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uFade: { value: 1 } }),
    u = U();
  const s = { scene: { add: (o: unknown) => kids.add(o), remove: (o: unknown) => kids.delete(o) }, engine: { u }, shot: null as unknown, drawn: 0, last: null as Drawn | null,
    setRoom: (r: { room: number }) => { rooms.push(r.room); u.uExposure.value = 1.2; },
    draw(_p: unknown, snap: Drawn) { s.drawn++; s.last = snap;
      }, built: { group: { visible: true }, baker: { probe: () => {} }, dress: { mood: { rim: '#ffffff', rimPower: 1 } } }, actors: new Map(), drop: () => {},
      alarmLight: new THREE.PointLight(0xffffff, 0), player: { root: { visible: true } }, lit: 1 };
  return { s, kids, rooms, scene: s as unknown as Scene3D };
}
function play(shots: Shot[]) {
  const f = fake(), log: string[] = [],
    st = new Stage(f.scene, { line: (l, i) => log.push(l ? `${i}:${l.text}` : 'null'), shot: (s, i, n) => log.push(`shot ${i}/${n} ${s.id}`), end: () => log.push('end') });
  st.play(shots); return { ...f, st, log };
}
const L = (text: string) => ({ who: 'cap', text }), A: Shot = { id: 'a', room: 0, cam: { x: 5, zoom: 2 }, time: 2, lines: [L('하나'), L('둘')] }, B: Shot = {
  id: 'b', room: 0, cam: { x: 9, zoom: 1 }, time: 1, lines: [] }, C: Shot = { id: 'c', room: 3, cam: { x: 9, zoom: 1 }, time: 1, lines: [L('셋')] };

test('한 줄씩 넘기고, 컷이 바뀔 때 줄을 비우고, 방이 바뀔 때만 다시 세운다', () => {
  const p = play([A, B, C]); assert.ok(p.st.active); for (let i = 0; i < 4; i++) { p.st.frame(0.05, i * 50); p.st.next(); }
  assert.deepEqual(p.log, ['shot 0/3 a', '0:하나', '1:둘', 'null', 'shot 1/3 b', 'null', 'null', 'shot 2/3 c', '0:셋', 'null', 'end']);
  assert.deepEqual(p.rooms, [0, 3]); assert.equal(p.st.active, false); assert.equal(p.s.drawn, 4); p.st.next(); p.st.frame(0.1, 0); assert.equal(p.log.at(-1), 'end');
  assert.equal(p.s.drawn, 4);
});
test('빈 장면은 바로 끝난다. 언제 건너뛰어도 무대를 치운다', () => {
  assert.deepEqual(play([]).log, ['end']);
  for (const shots of [PROLOGUE, interlude(4, 262_000)!, interlude(9, 541_000)!, COOKIES,
    ending({ record: 700_000, deaths: 0, kills: 1, time: 1, splits: [], stats: { shots: 0, hits: 0, reloads: 0, jams: 0, takedowns: 0 },
    verified: false }).shots]) for (let stop = 0; stop <= shots.length; stop++) {
    const p = play(shots); while (p.st.active && p.st.shot !== shots[stop]) { p.st.frame(0.4, 0); p.st.next(); } for (let i = 0; i < 6; i++) p.st.frame(0.4, i);
    if (p.st.active) { assert.ok(p.s.shot); p.st.skip(); }
    assert.equal(p.log.filter(l => l === 'end').length, 1); assert.equal(p.kids.size, 0); assert.equal(p.s.shot, null); assert.equal(p.s.engine.u.uFade.value, 1);
    assert.equal(p.s.engine.u.uExposure.value, 1.2); assert.equal(p.s.alarmLight.intensity, 0); assert.ok(p.s.built.group.visible && p.s.player.root.visible);
    assert.deepEqual(p.st.screen, []); assert.equal(p.st.clock, null);
  }
});
test('서버를 기다리는 컷: 열릴 때까지 넘어가지 않고, 넘기려 했으면 열리자마자 넘어간다', () => {
  const p = play(PROLOGUE); p.st.gate = 'pro.4'; for (let i = 0; i < 40; i++) { p.st.frame(0.1, i); p.st.next(); } assert.equal(p.st.shot?.id, 'pro.4'); assert.ok(p.st.stuck);
  assert.ok(p.st.screen.some(l => l === '배포 중… 99%')); p.st.open(); assert.equal(p.st.shot?.id, 'pro.5'); assert.equal(p.st.stuck, false);
  const q = play(PROLOGUE); q.st.gate = 'pro.4'; q.st.open(); while (q.st.active) q.st.next(); assert.equal(q.log.at(-1), 'end');
});
test('그림 속 글: 메신저는 한 줄씩, 막대는 차오르고, 벽시계는 돌다가 제 글자에 선다', () => {
  const p = play([PROLOGUE[1]]), n: number[] = []; for (let i = 0; i < 30; i++) { p.st.frame(0.1, i); n.push(p.st.screen.length); } assert.equal(n[0], 1);
  assert.equal(n.at(-1), 3);
  const b = play([PROLOGUE[3]]); b.st.frame(0.3, 0); assert.match(b.st.screen[1], /^배포 중… \d{1,2}%$/); assert.notEqual(b.st.screen[1], '배포 중… 99%');
  const c = play([interlude(4, 262_000)![1]]); c.st.frame(0.3, 0); assert.equal(c.st.clock?.text, '금 23:51'); assert.equal(c.st.screen[0], '벽시계 · 금 23:51'); c.st.frame(1, 0);
  assert.notEqual(c.st.clock?.text, '토 03:12'); c.st.frame(2, 0); assert.deepEqual(c.st.clock, { text: '토 03:12', done: true });
  assert.deepEqual(c.st.screen, ['벽시계 · 토요일 새벽 3시 12분', '스톱워치 · 4분 22초']);
});
test('주인공은 걷고, 적은 컷마다 새 번호를 받고, 꺼진 불은 꺼진 채로 그린다', () => {
  const p = play([{ ...C, hero: { x: 4, walk: 100 }, foes: [{ kind: 'bug', x: 8 }], lights: false }, { ...C, foes: [{ kind: 'npe', x: 8 }] }]); p.st.frame(0.1, 0);
  const x = p.s.last!.p.x, id = p.s.last!.enemies[0].id; assert.equal(p.s.last!.lights, false); p.st.frame(0.5, 0); assert.ok(p.s.last!.p.x > x + 40);
  p.st.next(); p.st.frame(0.1, 0); assert.notEqual(p.s.last!.enemies[0].id, id); assert.ok(p.s.last!.p.x < 0); assert.equal(p.s.last!.lights, true);
});
