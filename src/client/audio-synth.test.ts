import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_IDS, SPACES, bake, impulse, pinkLoop, rateOf, variants, type SoundId } from './audio/synth.ts';
import type { Buf } from './audio/dsp.ts';
import { loud, softClip } from './audio/engine.ts';

const peak = (b: Buf) => b.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const mean = (b: Buf) => b.reduce((m, x) => m + x, 0) / b.length;
/** 처음으로 최고값의 절반을 넘는 때 (ms) */
const onset = (id: SoundId, from = 0) => {
  const b = bake(id, 0), sr = rateOf(id), i = b.findIndex((x, k) => k >= from * sr && Math.abs(x) > peak(b) * 0.5); return i / sr * 1000;
};

test('구운 소리는 모두 온전하다: 숫자가 아닌 값 · 넘침 · 직류 성분 · 양 끝의 딱 소리가 없다', () => {
  for (const id of SOUND_IDS) for (let v = 0; v < variants(id); v++) {
    const b = bake(id, v), name = `${id}#${v}`;
    assert.ok(b.every(Number.isFinite), `${name}: 숫자가 아닌 값`);
    assert.ok(peak(b) > 0.1 && peak(b) <= 0.95, `${name}: 최고값 ${peak(b)}`);
    assert.ok(Math.abs(mean(b)) < peak(b) * 0.002, `${name}: 직류 ${mean(b)}`);
    assert.ok(b[0] === 0, `${name}: 0 에서 시작`);
    assert.ok(Math.abs(b[b.length - 1]) < 1e-4, `${name}: 0 으로 끝`);
    // 마지막 1ms 는 거의 들리지 않는다 (끊긴 자리가 없다)
    assert.ok(peak(b.slice(-Math.round(rateOf(id) / 1000)) as Buf) < peak(b) * 0.12, `${name}: 끝이 잘렸다`);
  }
});
test('같은 소리는 언제나 똑같이 구워지고, 변형끼리는 다르다', () => {
  assert.deepEqual(bake('shot', 1), bake('shot', 1));
  for (const id of SOUND_IDS) if (variants(id) > 1) assert.notDeepEqual(bake(id, 0), bake(id, 1), id);
});
test('총성은 곧바로 터지고, 손으로 다루는 소리는 화면의 총과 같은 때에 걸린다', () => {
  assert.ok(onset('shot') < 5, `총성 ${onset('shot')}ms`);
  for (const id of ['slideBack', 'slideFwd', 'slideLock', 'dry', 'trigger'] as const) assert.ok(onset(id) < 3, `${id} ${onset(id)}ms`);
  assert.ok(Math.abs(onset('rackBack') - 90) < 3, `당기기 ${onset('rackBack')}ms`);
  assert.ok(Math.abs(onset('magIn') - 140) < 4, `꽂기 ${onset('magIn')}ms`);
});
test('울림: 두 귀가 다르고, 옥상은 0.18초 뒤에 한 번 되울린다', () => {
  for (const s of SPACES) { const l = impulse(s, 0), r = impulse(s, 1); assert.ok(l.every(Number.isFinite) && peak(l) > 0.5 && peak(l) <= 1, s); assert.notDeepEqual(l, r); }
  const b = impulse('roof', 0), e = (a: number, z: number) => b.slice(a * 48, z * 48).reduce((m, x) => m + x * x, 0);
  assert.ok(e(178, 200) > 5 * e(60, 170), '되울림');
  assert.equal(impulse('hall', 0, 44100).length, Math.ceil((1.7 + 0.02) * 44100), '스피커의 표본 수를 따른다');
});
test('환경음 바탕은 이음매 없이 돈다', () => {
  const b = pinkLoop(1, 3), step = b.slice(1).reduce((m, x, i) => Math.max(m, Math.abs(x - b[i])), 0);
  assert.ok(Math.abs(b[0] - b[b.length - 1]) <= step, '끝과 처음이 이어진다');
  assert.ok(peak(b) <= 1 && Math.abs(mean(b)) < 1e-3);
});
test('마지막 제한: 작은 소리는 그대로, 아무리 커도 0.95 를 넘지 않는다', () => {
  const c = softClip(), at = (x: number) => c[Math.round((x / 2 + 1) / 2 * (c.length - 1))];
  assert.ok(Math.abs(at(0.5) - 0.5) < 0.002 && Math.abs(at(-0.25) + 0.25) < 0.002);
  assert.ok(peak(c) <= 0.95); assert.ok(c.every((x, i) => i === 0 || x >= c[i - 1]), '줄어드는 곳이 없다');
});
test('음량 막대: 끝은 0 과 1, 절반은 네 배 작은 힘 (귀에는 절반쯤)', () => { assert.deepEqual([0, 50, 100, 140].map(loud), [0, 0.25, 1, 1]); });
