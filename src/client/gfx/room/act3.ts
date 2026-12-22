// 3막의 방 다섯 개. 6F 부터 8F 까지는 전자 창문의 아침이 한 층씩 밝아지고, 9F 에는 창이 없고, 옥상 문을 열면 진짜 하늘은 한밤이다.
import { ceo } from './act3-6f.ts';
import { stairs } from './act3-7f.ts';
import { boardroom } from './act3-8f.ts';
import { plant9 } from './act3-9f.ts';
import { roof } from './act3-rf.ts';
import type { Dress } from './types.ts';

export const act3: Dress[] = [ceo, stairs, boardroom, plant9, roof];
