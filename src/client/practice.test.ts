import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDLE, Practice, STEPS, TRIES } from './practice.ts';
import { NO_INPUT, type TickInput } from '../shared/runner.ts';

const run = (p: Practice, n: number, i: Partial<TickInput> = {}) => { for (let k = 0; k < n; k++) p.tick({ ...NO_INPUT, ...i }); };
const until = (p: Practice, id: string, i: Partial<TickInput>, max = 400) => {
  for (let k = 0; k < max && !p.done && p.step.id !== id; k++) p.tick({ ...NO_INPUT, ...i }); assert.equal(p.step.id, id);
};

test('장전 연습: 안내하는 키를 차례로 누르면 끝까지 간다 (걷기 → 뛰기 → 쏘기 → 장전 → 확인 → 피하기 → 문)', () => {
  const p = new Practice(), seen = [p.step.id as string], note = () => { if (seen.at(-1) !== p.step.id) seen.push(p.step.id); };
  until(p, 'jump', { mx: 1 }); note(); until(p, 'shoot', { mx: 1, jump: true }); note(); run(p, 20);
  p.tick({ ...NO_INPUT, fire: true }); note(); assert.equal(p.step.id, 'lock'); assert.ok(p.snap.gun.open, '빈 탄창이라 슬라이드가 뒤로 멈춘다');
  until(p, 'eject', {}); note();
  for (
    const [act, id] of [['eject', 'grab'], ['grab1', 'insert'], ['insert', 'rack'], ['rack', 'check']] as const
  ) { run(p, 16); p.tick({ ...NO_INPUT, act }); note(); assert.equal(p.step.id, id); }
  assert.ok(p.reload > 1 && p.reload < 3, String(p.reload)); assert.ok(!p.snap.gun.open);
  run(p, 25, { check: true }); note(); assert.equal(p.step.id, 'dodge'); assert.equal(p.snap.enemies.length, 1, '첫 발에 잡았어도 겨눌 버그가 있다');
  dodge(p, 10); note(); assert.equal(p.step.id, 'again'); assert.equal(p.tries, 0, '안내대로 뛰면 맞지 않는다');
  for (let k = 0; k < 400 && (p.step.id as string) === 'again'; k++) p.tick({ ...NO_INPUT, fire: k % 12 === 0, aim: p.snap.enemies[0]?.x < p.snap.p.x ? Math.PI : 0 });
  note(); assert.equal(p.step.id, 'door');
  for (let k = 0; k < 900 && !p.done; k++) {
    if (k === 0) assert.deepEqual(p.view.keys, ['D']); p.tick({ ...NO_INPUT, mx: 1, jump: k % 20 === 0, interact: p.snap.prompt?.kind === 'door' });
  }
  assert.ok(p.done); assert.deepEqual(seen, STEPS.map(x => x.id));
});

test('틀린 키는 벌하지 않는다: 총이 그대로이고 단계도 그대로다. 오래 멈춰 있으면 키를 깜빡인다', () => {
  const p = new Practice();
  for (const act of ['rack', 'eject', 'grab1', 'insert', 'stow'] as const) { p.tick({ ...NO_INPUT, act, fire: true }); run(p, 20); }
  assert.equal(p.step.id, 'move'); const g = p.runner.state.gun;
  assert.deepEqual([g.chamber, g.mag, g.slots, g.grip], [true, 0, [8, 8, null, null], null]);
  assert.equal(p.blink, false); run(p, Math.ceil(IDLE * 30)); assert.equal(p.blink, true);
  assert.equal(p.snap.p.hp, 2, '버그는 쏘지 않는다');
});

/** 키가 밝아지고 wait 틱 뒤에 뛴다 */
function dodge(p: Practice, wait: number, max = 900) {
  for (let k = 0, at = -1, was = false; k < max && p.step.id === 'dodge'; k++) { if (p.now && !was) at = k + wait; was = p.now; p.tick({ ...NO_INPUT, jump: k === at }); }
}
/** 피하기 단계까지. kill = 첫 발에 버그를 잡는다 */
function toDodge(kill: boolean) {
  const p = new Practice(); until(p, 'jump', { mx: 1 }); until(p, 'shoot', { mx: 1, jump: true }); run(p, 20); p.tick({ ...NO_INPUT, fire: true, aim: kill ? 0 : -1.3 });
  until(p, 'eject', {});
  for (const act of ['eject', 'grab1', 'insert', 'rack'] as const) { run(p, 16); p.tick({ ...NO_INPUT, act }); } until(p, 'dodge', { check: true }); return p;
}

test('피하기 단계: 버그가 정말 겨누고 쏘지만 다치지 않는다. 때맞춰 뛰면 넘어가고, 가만히 있으면 까닭을 알려 준다', () => {
  for (const kill of [true, false]) for (const tx of [12, 17, 21, 23, 26, 31]) {
    const p = toDodge(kill); p.runner.state.p.x = tx * 32; dodge(p, 9); assert.equal(p.step.id, 'again', `${kill} ${tx}`); assert.ok(p.tries <= 1, `${kill} ${tx}: ${p.tries}`);
  }
  const p = toDodge(true), first = p.view.sub; let fired = 0, hits = 0, now = 0;
  for (let k = 0; k < 900 && p.step.id === 'dodge'; k++) {
    run(p, 1); fired += +p.events.includes('enemy-fire'); hits += +p.events.includes('hit'); now += +p.now; assert.equal(p.snap.p.hp, 2, '체력은 그대로다');
    if (hits === 1) assert.notEqual(p.view.sub, first);
  }
  assert.deepEqual([fired, hits, p.tries], [TRIES, TRIES, TRIES]); assert.ok(now > TRIES * 5); assert.equal(p.step.id, 'again', '끝내 못 피해도 넘어간다'); run(p, 200);
  assert.ok(!p.events.includes('enemy-fire') && p.snap.enemies[0].aim === null);
});

test('바닥 탄창의 E 안내는 띄우지 않는다 (큰 안내와 다른 키를 권하지 않는다)', () => {
  const p = new Practice(), s = p.runner.state; s.p.x = s.mags[0].x; run(p, 1); assert.equal(p.snap.prompt, null); run(p, 1, { interact: true });
  assert.deepEqual(s.gun.slots, [8, 8, null, null]);
});

test('안내를 다 읽기 전에 R 을 눌러도 이어진다', () => {
  const p = new Practice(); until(p, 'jump', { mx: 1 }); until(p, 'shoot', { mx: 1, jump: true }); run(p, 20); p.tick({ ...NO_INPUT, fire: true }); run(p, 6);
  p.tick({ ...NO_INPUT, act: 'eject' }); assert.equal(p.step.id, 'grab');
});

test('마지막 단계: 문까지 가는 동안 탄창 줍는 법을 작은 글로 알려 주고, 그 말대로 하면 정말 주워진다. 막힌 데서는 뛰어넘는 법이 먼저다', () => {
  const p = toDodge(false); dodge(p, 9); const s = p.runner.state; assert.equal(p.step.id, 'again'); assert.equal(STEPS.length, 12, '단계는 늘지 않았다');
  s.p.x = 20 * 32; s.enemies = []; run(p, 2); assert.equal(p.step.id, 'door'); assert.match(p.view.sub, /노란 탄창도 E 로/);
  s.mags = [{ id: 900, x: s.p.x + 6, y: s.p.y, rounds: 4 }]; run(p, 1); assert.match(p.view.sub, /노란 탄창도 E 로/, '탄창 앞에서도 그대로다');
  const n = s.gun.slots.filter(v => v !== null).length; run(p, 1, { interact: true }); assert.equal(s.gun.slots.filter(v => v !== null).length, n + 1); assert.equal(s.mags.length, 0); assert.equal(p.step.id, 'door');
  s.p.x = 30.2 * 32; run(p, 1); assert.match(p.view.sub, /W 로 뛰어넘어요/); s.p.x = 32.6 * 32; run(p, 1); assert.deepEqual(p.view.keys, ['E'], '문 앞에서는 문을 여는 법');
});

test('마지막 단계: 방금 내가 뺀 빈 탄창은 치우고, 앞길에 주울 탄창이 하나는 있다 (다 빗맞힌 사람에게도)', () => {
  for (const kill of [true, false]) for (const miss of [true, false]) {
    const p = toDodge(kill); dodge(p, 9); const s = p.runner.state; assert.ok(s.mags.some(m => m.rounds === 0), '뺀 것이 발밑에 있다');
    for (let k = 0; k < 600 && p.step.id === 'again'; k++) p.tick({ ...NO_INPUT, fire: k % 12 === 0, aim: miss ? -1.3 : s.enemies[0]?.x < s.p.x ? Math.PI : 0 });
    assert.equal(p.step.id, 'door'); assert.ok(s.mags.every(m => m.rounds > 0)); let got = false, says = 0;
    for (let k = 0; k < 400 && !got; k++) { const m = s.mags.some(m => Math.abs(m.x - s.p.x) < 20 && Math.abs(m.y - s.p.y) < 24); if (m) says += +/노란 탄창도 E 로/.test(p.view.sub); p.tick({ ...NO_INPUT, mx: 1, jump: /뛰어넘어요/.test(p.view.sub), interact: m }); got = p.events.includes('pickup'); }
    assert.ok(got && says, `${kill} ${miss}`); assert.ok(s.gun.slots.every(v => v !== 0), '빈 탄창을 줍지 않았다');
  }
});
