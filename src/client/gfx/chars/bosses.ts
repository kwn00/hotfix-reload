// merge,monolith,monday
import type { EnemyKind } from '../../../shared/game.ts';
import type { CharModel } from './types.ts';
import { makeStub } from './stub.ts';

export const bosses: Partial<Record<EnemyKind, () => CharModel>> = {
  merge: () => makeStub('merge'),
  monolith: () => makeStub('monolith'),
  monday: () => makeStub('monday'),
};
