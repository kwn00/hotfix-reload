import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtExact, fmtRecord, josa } from './format.ts';

test('기록 시간은 분:초.십분의일초, 59.95초 이상은 다음 분으로 넘어간다', () => {
  assert.equal(fmtRecord(0), '0:00.0');
  assert.equal(fmtRecord(5_040), '0:05.0');
  assert.equal(fmtRecord(59_940), '0:59.9');
  assert.equal(fmtRecord(59_967), '1:00.0');
  assert.equal(fmtRecord(119_960), '2:00.0');
  assert.equal(fmtRecord(754_321), '12:34.3');
  assert.equal(fmtRecord(-5), '0:00.0');
});

test('순위의 시간은 백분의일초까지: 틱(1/30초) 하나만 달라도 글자가 다르다', () => {
  assert.equal(fmtExact(0), '0:00.00'); assert.equal(fmtExact(300_123), '5:00.12'); assert.equal(fmtExact(59_994), '0:59.99'); assert.equal(fmtExact(59_996), '1:00.00');
  assert.equal(fmtExact(3_725_050), '62:05.05'); assert.equal(fmtExact(-5), '0:00.00');
  for (let t = 9000; t < 9100; t++) assert.notEqual(fmtExact(Math.round(t / 30 * 1000)), fmtExact(Math.round((t + 1) / 30 * 1000)));
});

test('숫자 뒤의 말은 읽는 소리에 맞춘다', () => {
  assert.equal(josa('판은 5:00.12 이에요/예요. 끝'), '판은 5:00.12 예요. 끝'); assert.equal(josa('5:00.10 이에요/예요.'), '5:00.10 이에요.');
  assert.deepEqual([...'0123456789'].map(d => josa(`${d} 은/는`).slice(2)).join(''), '은은는은는는은은은는');
});
