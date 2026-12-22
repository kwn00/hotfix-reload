import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGun, fire, eject, insert, rack, grab, stow, tick, pickupMag, MAG_SIZE, totalRounds } from './gun.ts';

const ready = (g: ReturnType<typeof newGun>) => tick(g, 10);
const NOJAM = 0.99;

test('쏘면 탄창에서 다음 탄이 올라온다', () => {
  const g = newGun();
  assert.equal(fire(g, NOJAM), 'fire');
  assert.equal(g.chamber, true);
  assert.equal(g.mag, MAG_SIZE - 1);
});

test('9발 쏘면 탄이 떨어지고 슬라이드가 뒤로 멈춘다 (그 뒤로는 방아쇠가 먹히지 않는다)', () => {
  const g = newGun();
  for (let i = 0; i < MAG_SIZE + 1; i++) {
    ready(g); assert.equal(g.open, false, `${i + 1}발째 전에는 닫혀 있다`);
    assert.equal(fire(g, NOJAM), 'fire');
  }
  assert.equal(g.open, true); assert.equal(g.chamber, false); assert.equal(g.mag, 0);
  ready(g); assert.equal(fire(g, NOJAM), 'slide-open');
  assert.equal(g.open, true);
});

test('장전 순서: 빼기(바닥) → 쥐기 → 꽂기 → 당기기', () => {
  const g = newGun();
  for (let i = 0; i < MAG_SIZE + 1; i++) { ready(g); fire(g, NOJAM); }
  ready(g); assert.equal(insert(g), 'mag-in', '꽂힌 탄창을 빼지 않으면 못 꽂는다');
  ready(g); assert.equal(eject(g), 'eject');
  assert.equal(g.dropped, 0, '빈 탄창이 바닥에 떨어진다');
  ready(g); assert.equal(insert(g), 'no-grip', '손에 탄창이 없으면 못 꽂는다'); assert.equal(eject(g), 'no-mag', '뺄 탄창이 없다');
  ready(g); assert.equal(grab(g, 0), 'grab');
  assert.equal(g.grip, MAG_SIZE); assert.equal(g.slots[0], null);
  ready(g); assert.equal(insert(g), 'insert');
  assert.equal(g.open, true, '빼고 꽂는 동안 슬라이드는 뒤에 멈춰 있다');
  ready(g); assert.equal(fire(g, NOJAM), 'slide-open', '꽂기만 해서는 슬라이드가 열려 있고 약실이 비어 있다');
  ready(g); assert.equal(rack(g), 'rack');
  assert.equal(g.open, false); assert.equal(g.chamber, true); assert.equal(g.mag, MAG_SIZE - 1);
  ready(g); assert.equal(fire(g, NOJAM), 'fire');
});

test('탄창 없이 마지막 탄을 쏘면 슬라이드는 닫힌 채 헛방', () => {
  const g = newGun();
  eject(g);
  ready(g); assert.equal(fire(g, NOJAM), 'fire', '약실의 한 발은 나간다');
  assert.equal(g.open, false);
  ready(g); assert.equal(fire(g, NOJAM), 'dry');
});

test('빈 탄창으로 슬라이드를 당기면 다시 뒤로 멈추고, 탄창 없이 당기면 닫힌다', () => {
  const g = newGun();
  g.mag = 0;
  assert.equal(rack(g), 'rack-waste', '약실의 탄을 버리고');
  assert.equal(g.open, true, '빈 탄창이라 뒤로 멈춘다');
  ready(g); assert.equal(rack(g), 'rack');
  assert.equal(g.open, true, '빈 탄창이 꽂힌 채로는 당겨도 다시 멈춘다');
  ready(g); eject(g);
  ready(g); assert.equal(rack(g), 'rack');
  assert.equal(g.open, false, '탄창이 없으면 빈 채로 닫힌다');
  assert.equal(g.chamber, false);
});

test('탄창의 마지막 탄이 걸린 것을 풀면 슬라이드가 뒤로 멈춘다', () => {
  const g = newGun();
  g.mag = 1;
  assert.equal(fire(g, 0), 'jam');
  assert.equal(g.mag, 0); assert.equal(g.open, false);
  ready(g); assert.equal(rack(g), 'unjam');
  assert.equal(g.open, true); assert.equal(g.chamber, false);
});

test('빈 칸이나 손이 찬 상태로는 쥘 수 없다', () => {
  const g = newGun();
  assert.equal(grab(g, 3), 'empty-slot');
  grab(g, 0); ready(g);
  assert.equal(grab(g, 1), 'hand-full');
  ready(g); assert.equal(stow(g), 'stow');
  assert.deepEqual(g.slots, [MAG_SIZE, MAG_SIZE, null, null], '빈 첫 칸으로 돌아간다');
});

test('약실이 찬 채로 슬라이드를 당기면 한 발 버린다', () => {
  const g = newGun();
  const before = totalRounds(g);
  assert.equal(rack(g), 'rack-waste');
  assert.equal(totalRounds(g), before - 1);
});

test('걸리면 못 쏘고, 슬라이드를 당기면 걸린 탄을 버리고 풀린다', () => {
  const g = newGun();
  assert.equal(fire(g, 0), 'jam');
  ready(g); assert.equal(fire(g, NOJAM), 'jammed');
  const before = totalRounds(g);
  ready(g); assert.equal(rack(g), 'unjam');
  assert.equal(totalRounds(g), before - 1);
  ready(g); assert.equal(fire(g, NOJAM), 'fire');
});

test('순서를 틀리면 까닭을 가려서 알리고, 총은 그대로다: 꽂힌 채 또 꽂기 · 빈손으로 꽂기 · 빈손으로 넣기', () => {
  const g = newGun(); grab(g, 0); ready(g); const was = JSON.stringify(g);
  assert.equal(insert(g), 'mag-in', '쥐었지만 총에 이미 꽂혀 있다'); assert.equal(JSON.stringify(g), was, '손도 총도 그대로다');
  stow(g); ready(g); const now = JSON.stringify(g); assert.equal(stow(g), 'no-grip'); assert.equal(insert(g), 'mag-in'); assert.equal(JSON.stringify(g), now);
});

test('동작 중에는 다른 동작을 못 한다', () => {
  const g = newGun();
  eject(g);
  assert.equal(grab(g, 0), 'busy');
});

test('주운 탄창은 빈 칸 → 빈 손 순서로 들어간다', () => {
  const g = newGun();
  assert.equal(pickupMag(g, 3), true);
  assert.equal(pickupMag(g, 5), true);
  assert.deepEqual(g.slots, [MAG_SIZE, MAG_SIZE, 3, 5]);
  assert.equal(pickupMag(g, 2), true);
  assert.equal(g.grip, 2);
  assert.equal(pickupMag(g, 1), false);
});
