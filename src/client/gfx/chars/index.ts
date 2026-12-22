// 적 종류 → 모형
import type { EnemyKind } from '../../../shared/game.ts';
import type { CharModel } from './types.ts';
import { foes1 } from './foes1.ts';
import { foes2 } from './foes2.ts';
import { bosses } from './bosses.ts';

export { makePlayer } from './player.ts';
const ALL = { ...foes1, ...foes2, ...bosses } as Record<EnemyKind, () => CharModel>;
export function makeFoe(kind: EnemyKind): CharModel { return ALL[kind](); }
