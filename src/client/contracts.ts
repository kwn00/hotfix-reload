// 화면 쪽 모듈들의 약속: 흐름(main.ts) · 화면 틀(ui) · 이야기(story) · 소리(audio) · 연습(practice)이 서로 주고받는 것.
import type { RoomMsg, SnapMsg } from '../shared/protocol.ts';

/** 지금 무엇을 하고 있는가. scene = 이야기 장면(컷신), hold = 틱을 멈추고 카드를 보여 주는 중, film = 끝난 판 다시 보기 */
export type Mode = 'title' | 'scene' | 'hold' | 'play' | 'pause' | 'result' | 'practice' | 'film';

// ---------- 소리 ----------
export interface Volumes { master: number; sfx: number; music: number; amb: number; mute: boolean }
export interface AudioFrame {
  mode: Mode; room: RoomMsg | null; s: SnapMsg | null; prev: SnapMsg | null;
  /** 이번 프레임까지 쌓인 시뮬레이션 사건 (game.ts 의 events) */
  events: readonly string[]; dt: number;
}
export type UiSound = 'move' | 'ok' | 'back' | 'chat' | 'type' | 'card' | 'boss' | 'clock' | 'win' | 'tick' | 'read';
export interface GameAudio {
  /** 첫 클릭 · 키에서 부른다 (브라우저는 그 전에 소리를 막는다). 여러 번 불러도 된다 */
  unlock(): void;
  volumes(v: Volumes): void;
  /** 매 프레임. 사건 · 스냅샷의 변화로 효과음 · 발소리 · 환경음 · 음악을 정한다 */
  frame(f: AudioFrame): void;
  /** 방아쇠를 당긴 순간 (틱을 기다리지 않는다) */
  trigger(): void;
  ui(k: UiSound): void;
}

// ---------- 이야기 ----------
/** 말하는 사람: id 는 색 · 초상화를 고르는 데 쓴다 */
export interface ChatLine { who: string; text: string }
/** 이야기 장면의 한 컷. 방 하나를 무대로 세우고 카메라를 놓는다 (3D 화면 그대로 쓴다) */
export interface Shot {
  /** 컷의 이름 (이야기 문서의 panel id). 본 컷은 Director.saw 에 알린다 */
  id?: string;
  /** 무대로 쓸 방 (번호) · 불 */
  room: number; lights?: boolean;
  /** 주인공: x 는 타일, 없으면 보이지 않는다 */
  hero?: { x: number; row?: number; face?: 1 | -1; crouch?: boolean; aim?: number; walk?: number };
  /** 세워 둘 적 (x 는 타일) */
  foes?: { kind: string; x: number; row?: number; face?: 1 | -1; aim?: number; phase?: string }[];
  /** 싸우지 않는 사람들 (story/npc.ts 의 픽셀 그림. 총을 들지 않은 신입도 여기). x · row 는 타일 */
  cast?: { id: 'sin' | 'narae' | 'han' | 'monday'; x: number; row?: number; face?: 1 | -1; pose?: string }[];
  /** 방 대신 배경으로 쓸 그림 (story/sets.ts: 엘리베이터 안 · 통신실 · 손목시계 …) */
  set?: string;
  /** 도는 벽시계의 글자 (k: 0 → 1). 화면이 크게 보여 준다. 없어도 방 4 · 9 의 뒷벽 시계에는 보스가 쓰러진 뒤의 시각이 보인다 */
  clock?: (k: number) => string;
  /** 배포하기 전인가: 1F 사무실의 모니터에 '99%' 가 아직 없다 */
  before?: boolean;
  /** 카메라: 가운데에 둘 타일 · 배율, to 까지 천천히 움직인다 */
  cam: { x: number; row?: number; zoom: number; to?: { x: number; row?: number; zoom: number } };
  /** 컷의 길이(초). 글을 다 보여 준 뒤에도 이만큼은 머문다 */
  time: number;
  lines: ChatLine[];
  /** 그림 속 화면에 적힌 글 (벽시계 · 승인 창 …) */
  screen?: string[];
  /** 화면 효과 */
  fx?: 'flash' | 'blackout' | 'alarm' | 'clock' | 'rewind' | 'sunrise';
}
export interface Card { over: string; title: string; sub: string; line?: string }
