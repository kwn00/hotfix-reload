// 방 꾸미기의 약속: 뼈대(shell.ts)가 벽 · 바닥 · 발판을 세우고, 방마다의 꾸밈(dress)이 분위기 · 소품 · 빛을 더한다.
import type { Kit, Atlas } from '../kit.ts';
import type { SurfaceKind } from './surfaces.ts';
import type { Practical } from '../bake.ts';
import type { RoomMsg } from '../../../shared/protocol.ts';

/** 뒷벽 · 앞 단면의 z (사람은 z = 0 에서 움직인다) */
export const BACK_Z = -118, FRONT_Z = 64;
/** 막힌 것(책상 · 기둥 · 발판 · 유리)의 앞면 z. 더 앞으로 나오면 원근 때문에 옆에 선 캐릭터를 가린다 */
export const SOLID_Z = 14;

/** 방의 분위기 (색 보정 · 안개 · 캐릭터를 비추는 빛) */
export interface Mood {
  /** 안개 · 배경색 */
  fog: string;
  /** 빛이 닿지 않는 곳의 밑바탕 (선형 RGB) */
  ambient: [number, number, number];
  /** 캐릭터를 비추는 앞쪽 큰 빛의 색 · 세기 (그림자를 만든다) */
  key: string; keyPower: number;
  /** 캐릭터 가장자리 빛 */
  rim: string; rimPower: number;
  exposure: number; lift: [number, number, number]; gain: [number, number, number]; sat: number;
  /** 바닥 반사 세기 (0 = 카펫, 1 = 물 고인 바닥) */
  reflect: number;
  /** 떠다니는 먼지의 색 */
  dust: string;
}

export type FloorKind = SurfaceKind;
export type WallKind = SurfaceKind;
/** 허공의 발판을 무엇으로 보일까: 2층 바닥 · 책장 · 철망 다리 · 환풍 덕트 · 콘크리트 턱 */
export type PlatformKind = 'mezz' | 'shelf' | 'grate' | 'duct' | 'ledge';
/** 바닥에서 솟은 1~2칸 기둥: 서버랙 · 캐비닛 · 나무 상자 · 환풍기 · 벽 */
export type ColumnKind = 'rack' | 'cabinet' | 'crate' | 'vent' | 'wall';
export type LampKind = 'panel' | 'tube' | 'pendant' | 'spot' | 'flood';
export type DeskKind = 'office' | 'meeting' | 'console' | 'counter' | 'exec' | 'crate';

/** 방 하나의 꾸밈 */
export interface Dress {
  mood: Mood;
  floor: { kind: FloorKind; color: string; rough: number };
  wall: { kind: WallKind; color: string; trim: string };
  ceiling: { color: string; open?: boolean };
  platform: PlatformKind; column: ColumnKind; lamp: LampKind; desk: DeskKind;
  lampColor: string; lampPower: number;
  /** 뒷벽의 창 (16px 격자에 맞춘다. y 는 바닥에서의 높이). 비우면 W 표시 자리에 기본 창을 낸다 */
  windows?: { x: number; y: number; w: number; h: number }[];
  /** 창밖 · 하늘 (없으면 창이 없는 방) */
  sky?: SkyKind;
  /** 소품 · 간판 · 빛 */
  build(c: DressCtx): void;
  /**
   * 막힌 것을 방에 맞게 직접 그린다 (true 를 돌려주면 기본 그림을 그리지 않는다).
   * 앞모습의 좌우 · 위아래는 반드시 칸(b)에 꼭 맞고, 앞면 z 는 SOLID_Z 를 넘지 않아야 한다: 보이는 대로 막힌다.
   */
  solid?(c: DressCtx, b: SolidBox): boolean;
}
/** 막힌 것 하나: x0 왼쪽 · y0 바닥 쪽 · w · h (px). tx · ty = 왼쪽 위 타일 */
export interface SolidBox { kind: 'platform' | 'column' | 'hang' | 'desk'; tall: boolean; tx: number; ty: number; x0: number; y0: number; w: number; h: number; cx: number; cy: number }
export type SkyKind = 'night' | 'late' | 'predawn' | 'violet' | 'dawn' | 'moon' | 'roof';

/** 꾸밈이 쓰는 도구. 좌표는 세계 좌표 (x 오른쪽, y 위: 바닥이 floorY, z 앞쪽) */
export interface DressCtx {
  r: RoomMsg;
  /** 방 크기 (px) · 바닥 높이 · 천장 높이 (y) */
  W: number; H: number; floorY: number; ceilY: number;
  /** 빛을 구워 받는 물건 */
  kit: Kit;
  /** 그림판의 그림을 붙인 판 (모니터 · 포스터 · 쪽지). kit 과 같은 빛을 받고, glow 를 주면 화면처럼 빛난다 */
  sign: Kit;
  /** 무늬가 있는 큰 면 ('wall:wood' · 'wall:concrete' · 'floor:tile' …, surfaces.ts 의 무늬 이름) */
  surf(name: string): Kit;
  /** 빛 번짐 · 빛줄기 (더해지는 반투명. 색 × glow 가 밝기) */
  glow: Kit;
  /** 유리 (반투명) */
  glass: Kit;
  atlas: Atlas;
  /** 빛 하나를 더한다 (구워진다 + 캐릭터를 비춘다) */
  light(p: Practical): void;
  /** 방마다 늘 같은 난수 (0~1) */
  rnd(): number;
  /** 타일 (0 빈칸, 1 벽, 2 책상, 3 문, 4 유리) */
  tile(tx: number, ty: number): number;
  /** 타일 칸의 왼쪽 x · 그 칸 바닥의 y */
  tx(col: number): number; ty(row: number): number;
}
