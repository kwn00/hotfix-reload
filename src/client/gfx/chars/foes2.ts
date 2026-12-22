// legacy,qa,drone
import type { EnemyKind } from '../../../shared/game.ts';
import type { CharModel } from './types.ts';
import { makeStub } from './stub.ts';

export const foes2: Partial<Record<EnemyKind, () => CharModel>> = {
  legacy: () => makeStub('legacy'),
  qa: () => makeStub('qa'),
  drone: () => makeStub('drone'),
};
