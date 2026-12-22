// 2막의 방 다섯 개 (새벽 3:12): 차가운 청록과 주황 배기열. 방마다 파일 하나.
import type { Dress } from './types.ts';
import { r5 } from './act2-r5.ts';
import { r6 } from './act2-r6.ts';
import { r7 } from './act2-r7.ts';
import { r8 } from './act2-r8.ts';
import { r9 } from './act2-r9.ts';

/** ROOMS 의 5 ~ 9번: 서버실 입구 · 서버실 · 관제실 · 불 꺼진 복도 · 데이터센터 코어 */
export const act2: Dress[] = [r5, r6, r7, r8, r9];
