// 1막의 방 다섯 개 (금요일 밤 11:47). 방마다 파일 하나: 점 그림 도구는 act1-paint.ts, 함께 쓰는 소품은 act1-props.ts.
import type { Dress } from './types.ts';
import { b1 } from './act1-b1.ts';
import { lobby } from './act1-lobby.ts';
import { office } from './act1-office.ts';
import { meeting } from './act1-meeting.ts';
import { hall } from './act1-hall.ts';

export const act1: Dress[] = [b1, lobby, office, meeting, hall];
