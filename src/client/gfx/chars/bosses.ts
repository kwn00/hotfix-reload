// 보스 셋: 머지 지옥 · 모놀리스 · 월요일 아침 (저마다 bosses-*.ts, 그리는 도구는 bosses-ink.ts)
import type { EnemyKind } from '../../../shared/game.ts';
import type { CharModel } from './types.ts';
import { makeMerge } from './bosses-merge.ts';
import { makeMonolith } from './bosses-monolith.ts';
import { makeMonday } from './bosses-monday.ts';

export const bosses: Partial<Record<EnemyKind, () => CharModel>> = {
  merge: makeMerge,
  monolith: makeMonolith,
  monday: makeMonday,
};
