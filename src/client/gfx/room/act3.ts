// 3막의 방 다섯 개
import { MOODS } from './moods.ts';
import type { Dress } from './types.ts';

const none = () => { /* 아직 없음 */ };
export const act3: Dress[] = Array.from({ length: 5 }, () => ({
  mood: MOODS.office, floor: { kind: 'carpet', color: '#4c5578', rough: 0.9 }, wall: { kind: 'panel', color: '#6a7298', trim: '#8890b8' }, ceiling: { color: '#4a5070' },
  platform: 'mezz', column: 'cabinet', lamp: 'panel', desk: 'office', lampColor: '#e8eeff', lampPower: 1.5, sky: 'night', build: none,
}));
