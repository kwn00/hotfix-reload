import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playAll } from './playbot.ts';

test('시험용 봇이 실제 총 규칙(탄 수 · 직접 장전 · 탄창 줍기)으로 15개 방과 보스 셋을 끝까지 깬다', () => {
  const r = playAll(7);
  const last = r.at(-1)!;
  assert.ok(r.length === 15 && r.every(x => x.cleared), `막힌 방: ${last.name} (${last.why})`);
  assert.ok(Math.min(...r.map(x => x.roundsLeft)) >= 8, `탄이 빠듯함: ${r.map(x => x.roundsLeft).join(' ')}`);
});
