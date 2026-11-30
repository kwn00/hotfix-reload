import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS } from './level.ts';
import { checkAll } from './levelcheck.ts';

test('모든 방: 모양 규칙 · 시작 자리에서 문까지 물리로 갈 수 있음 · 탄이 모자라지 않음', () => {
  const issues = checkAll(ROOMS);
  assert.deepEqual(issues, [], issues.map(i => `${i.room} ${i.name}: ${i.problem}`).join('\n'));
});

test('검사 도구는 넘을 수 없는 벽 · 공중의 적 · 탄 부족을 잡아낸다', () => {
  const wall = (h: number) => {
    const rows = Array.from({ length: 12 }, (_, y) => (y === 0 || y === 11 ? '#'.repeat(34) : '#' + ' '.repeat(32) + '#'));
    const set = (x: number, y: number, c: string) => { rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
    for (let y = 11 - h; y < 11; y++) set(16, y, '#');
    set(2, 10, 'P'); set(33, 10, 'D'); set(33, 9, 'D');
    return rows;
  };
  assert.equal(checkAll([{ name: '낮은 벽', act: 1, rows: wall(2) }]).length, 0, '2칸 벽은 점프로 넘는다 (최대 점프 90px)');
  const high = checkAll([{ name: '높은 벽', act: 1, rows: wall(3) }]);
  assert.ok(high.some(i => i.problem.includes('문까지 갈 수 없음')), '3칸 벽은 못 넘는다');
  const rows = wall(0); rows[4] = rows[4].slice(0, 10) + 'b' + rows[4].slice(11);
  assert.ok(checkAll([{ name: '공중 적', act: 1, rows }]).some(i => i.problem.includes('공중')));
  const many = wall(0).map((r, y) => (y === 10 ? r.slice(0, 5) + 't'.repeat(20) + r.slice(25) : r));
  assert.ok(checkAll([{ name: '적 많음', act: 1, rows: many }]).some(i => i.problem.includes('탄이 모자랄')));
});
