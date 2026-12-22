// bug,npe,conflict,debt
import type { EnemyKind } from '../../../shared/game.ts';
import type { CharModel } from './types.ts';
import { makeStub } from './stub.ts';

export const foes1: Partial<Record<EnemyKind, () => CharModel>> = {
  bug: () => makeStub('bug'),
  npe: () => makeStub('npe'),
  conflict: () => makeStub('conflict'),
  debt: () => makeStub('debt'),
};
