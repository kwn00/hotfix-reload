// 방 번호 → 꾸밈. 막마다의 파일(act1 · act2 · act3)이 방 다섯 개씩 맡는다.
import type { Dress } from './types.ts';
import { act1 } from './act1.ts';
import { act2 } from './act2.ts';
import { act3 } from './act3.ts';

const ALL: readonly Dress[] = [...act1, ...act2, ...act3];
export const dressOf = (room: number): Dress => ALL[room] ?? ALL[0];
