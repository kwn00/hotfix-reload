import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDLE, Practice, STEPS } from './practice.ts';
import { NO_INPUT, type TickInput } from '../shared/runner.ts';

const run = (p: Practice, n: number, i: Partial<TickInput> = {}) => { for (let k = 0; k < n; k++) p.tick({ ...NO_INPUT, ...i }); };
const until = (p: Practice, id: string, i: Partial<TickInput>, max = 400) => {
  for (let k = 0; k < max && !p.done && p.step.id !== id; k++) p.tick({ ...NO_INPUT, ...i }); assert.equal(p.step.id, id);
};

test('장전 연습: 안내하는 키를 차례로 누르면 끝까지 간다 (걷기 → 뛰기 → 쏘기 → 장전 → 확인 → 문)', () => {
  const p = new Practice(), seen = [p.step.id as string], note = () => { if (seen.at(-1) !== p.step.id) seen.push(p.step.id); };
  until(p, 'jump', { mx: 1 }); note(); until(p, 'shoot', { mx: 1, jump: true }); note(); run(p, 20);
  p.tick({ ...NO_INPUT, fire: true }); note(); assert.equal(p.step.id, 'lock'); assert.ok(p.snap.gun.open, '빈 탄창이라 슬라이드가 뒤로 멈춘다');
  until(p, 'eject', {}); note();
  for (
    const [act, id] of [['eject', 'grab'], ['grab1', 'insert'], ['insert', 'rack'], ['rack', 'check']] as const
  ) { run(p, 16); p.tick({ ...NO_INPUT, act }); note(); assert.equal(p.step.id, id); }
  assert.ok(p.reload > 1 && p.reload < 3, String(p.reload)); assert.ok(!p.snap.gun.open);
  run(p, 25, { check: true }); note();
  if ((p.step.id as string) === 'again') { for (let k = 0; k < 400 && (p.step.id as string) === 'again'; k++) p.tick({ ...NO_INPUT, fire: k % 12 === 0, aim: 0 }); }
  note(); assert.equal(p.step.id, 'door');
  for (let k = 0; k < 900 && !p.done; k++) {
    if (k === 0) assert.deepEqual(p.view.keys, ['D']); p.tick({ ...NO_INPUT, mx: 1, jump: k % 20 === 0, interact: p.snap.prompt?.kind === 'door' });
  }
  assert.ok(p.done); assert.deepEqual(seen.filter(x => x !== 'again'), STEPS.map(x => x.id).filter(x => x !== 'again'));
});

test('틀린 키는 벌하지 않는다: 총이 그대로이고 단계도 그대로다. 오래 멈춰 있으면 키를 깜빡인다', () => {
  const p = new Practice();
  for (const act of ['rack', 'eject', 'grab1', 'insert', 'stow'] as const) { p.tick({ ...NO_INPUT, act, fire: true }); run(p, 20); }
  assert.equal(p.step.id, 'move'); const g = p.runner.state.gun;
  assert.deepEqual([g.chamber, g.mag, g.slots, g.grip], [true, 0, [8, 8, null, null], null]);
  assert.equal(p.blink, false); run(p, Math.ceil(IDLE * 30)); assert.equal(p.blink, true);
  assert.equal(p.snap.p.hp, 2, '버그는 쏘지 않는다');
});

test('안내를 다 읽기 전에 R 을 눌러도 이어진다', () => {
  const p = new Practice(); until(p, 'jump', { mx: 1 }); until(p, 'shoot', { mx: 1, jump: true }); run(p, 20); p.tick({ ...NO_INPUT, fire: true }); run(p, 6);
  p.tick({ ...NO_INPUT, act: 'eject' }); assert.equal(p.step.id, 'grab');
});
