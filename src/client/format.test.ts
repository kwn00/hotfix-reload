import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtRecord } from './format.ts';

test('기록 시간은 분:초.십분의일초, 59.95초 이상은 다음 분으로 넘어간다', () => {
  assert.equal(fmtRecord(0), '0:00.0');
  assert.equal(fmtRecord(5_040), '0:05.0');
  assert.equal(fmtRecord(59_940), '0:59.9');
  assert.equal(fmtRecord(59_967), '1:00.0');
  assert.equal(fmtRecord(119_960), '2:00.0');
  assert.equal(fmtRecord(754_321), '12:34.3');
  assert.equal(fmtRecord(-5), '0:00.0');
});
