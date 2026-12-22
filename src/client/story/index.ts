// 이야기: 등장인물 · 방마다의 목표와 시각 · 막 카드 · 보스 카드 · 장면(프롤로그 · 막 사이 · 결말) · 사건 기록(도감) · 상황 대사 · 벽시계.
// (임시: 모양만 있는 뼈대. 진짜는 이야기 쪽에서 채운다. 화면은 여기 적힌 이름과 모양만 쓴다)
import type { BossKind } from '../../shared/level.ts';
import type { SnapMsg } from '../../shared/protocol.ts';
import type { Scene3D } from '../scene.ts';
import type { RunStats } from '../session.ts';
import type { Card, ChatLine, Shot } from '../contracts.ts';

export const SPEAKERS: Record<string,
  { name: string; color: string }> = { sin: { name: '신입', color: '#89b4fa' }, narae: { name: '나래', color: '#a6e3a1' }, cap: { name: '', color: '#cdd6f4' } };
/** 방마다의 시각 · 지금 할 일 한 줄 */
export const ROOM_INFO: { clock: string; goal: string }[] = Array.from({ length: 15 }, () => ({ clock: '금 23:47', goal: '옥상으로' }));
export const ACT_CARD: Record<1 | 2 | 3,
  Card> = { 1: { over: '1막', title: '금요일 밤 11:47', sub: '' }, 2: { over: '2막', title: '새벽 3:12', sub: '' }, 3: { over: '3막', title: '월요일 아침 6:58', sub: '' } };
export const BOSS_CARD: Record<BossKind,
  Card> = { merge: { over: '보스', title: '머지 지옥', sub: '' }, monolith: { over: '보스', title: '모놀리스', sub: '' }, monday: { over: '보스', title: '월요일 아침', sub: '' } };
export const PROLOGUE: Shot[] = [];
/** 한 번 끝까지 깬 브라우저에서 PROLOGUE 대신 보이는 한 장 */
export const PROLOGUE_AGAIN: Shot[] = [];
export const COOKIES: Shot[] = [];
/** 프롤로그에서 서버를 기다릴 때 */
export const PRO_WAIT = '서버를 깨우는 중이에요. 금요일 밤이라 서버도 졸려요.';
/** 그 방(번호)을 깨고 나갈 때의 장면 (없으면 null). record = 그때의 기록 시간 */
export function interlude(_room: number, _record = 0): Shot[] | null { return null; }

export interface RunSummary { record: number; time: number; deaths: number; kills: number; splits: number[]; stats: RunStats; verified: boolean }
export type Verify = 'checking' | 'ok' | 'ok-unsaved' | 'failed' | 'offline';
export interface Report {
  title: string; head: [string, string][]; timeline: [string, string, string][]; sections: { title: string; lines: string[] }[]; stamps: string[]; coffee: string;
  comment: string; columns: [string, string, string]; sign: string
}
/** 결말 장면과 장애 보고서 (판의 기록에 따라 달라진다) */
export function ending(_r: RunSummary): { id: string; shots: Shot[] } { return { id: 'normal', shots: [] }; }
export function report(_r: RunSummary & { marks: ClockMarks; verify: Verify; date: string }): Report {
  return { title: '장애 보고서', head: [], timeline: [], sections: [], stamps: [], coffee: '', comment: '', columns: ['진짜 시각', '벽시계', '일어난 일'], sign: '' };
}
/** 두고 온 커피가 얼마나 식었나: [한 마디, 한 줄] */
export function coffee(_record: number): [string, string] { return ['딱 좋음', '']; }

/** 사건 기록(도감) 한 항목. id 는 적 종류 · 보스 · 장치 이름. 만나면 열린다. hint = 열리는 때 */
export interface CodexEntry { id: string; group: '버그' | '보스' | '장치' | '사람'; name: string; body: string; hint?: string; after?: string }
export const CODEX: CodexEntry[] = [];
export const CODEX_GROUP: Record<CodexEntry['group'], string> = { 버그: '버그와 봇', 보스: '큰 것들', 장치: '물건과 장치', 사람: '사람' };
/** 쓰러졌을 때의 두 줄 */
export function deathText(_room: number, _offline: boolean): [string, string] { return ['Segmentation fault (core dumped)', '나래가 되살리는 중 · 스톱워치 +10초']; }

/** 벽시계가 뛴 순간들 (보스를 쓰러뜨린 때의 기록 시간) */
export class ClockMarks {
  mergeAt: number | null = null; monolithAt: number | null = null;
  frame(_s: Pick<SnapMsg, 'record' | 'room'>, _events: readonly string[], _dt: number) { /* */ }
}
/** 건물이 믿는 시각. blink = 쌍점이 깜빡이는가 (멈추면 켜진 채로), strike = 가운데 줄, spin = 숫자가 도는 중 */
export interface WallClock { text: string; blink: boolean; strike: boolean; spin: boolean }
export function wallClock(_s: Pick<SnapMsg, 'record'>, _room: number, _marks: ClockMarks): WallClock { return { text: '금 23:47', blink: true, strike: false, spin: false }; }
/** 진짜 시각: '금 23:58' · '토 00:04' */
export const realShort = (_record: number) => '금 23:47';
/** 3막: 모놀리스가 다시 켜진 정도 (없으면 null) */
export function restartPercent(_room: number): number | null { return null; }

/** 상황을 보고 대사를 고른다. 전투 중에는 말을 아낀다 */
export class Director {
  /** 지금 가까이에서 읽고 있는 소품 (없으면 null). x · y 는 시뮬레이션 자리 */
  reading: { id: string; title: string; lines: string[]; x: number; y: number } | null = null;
  /** 처음 본 적의 이름표. id = 스냅샷의 적 번호 */
  tag: { id: number; kind: string; name: string; tip: string; left: number } | null = null;
  /** 나래가 끊겼는가 */
  offline = false;
  constructor(
    private emit: (l: ChatLine) => void, private meet: (codexId: string) => void,
    private store: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null = null
  ) {}
  /** 새 판 (이어서 하기면 이미 한 말은 되풀이하지 않는다) */
  reset(_room = 0) { this.reading = null; void this.emit; void this.meet; void this.store; }
  /** 방에 들어왔다. attempt = 이 방에서 몇 번째 시도인가 (0 = 처음) */
  enter(_room: number, _attempt: number) { /* */ }
  /** 이야기 장면의 컷을 봤다 */
  saw(_shotId: string | undefined) { /* */ }
  frame(_s: SnapMsg, _events: readonly string[], _dt: number) { /* */ }
  /** 이야기 켜기 · 끄기 */
  setEnabled(_on: boolean) { /* */ }
}

/** 이야기 장면 진행: 컷마다 무대를 세워 3D 화면에 그리고, 대사를 한 줄씩 넘긴다 */
export class Stage {
  active = false;
  /** 지금 그림 속 화면에 보일 글 · 크게 보여 줄 벽시계 글자 */
  screen: string[] = []; clock: { text: string; done: boolean } | null = null;
  /** 이 이름의 컷에서는 open() 이 불릴 때까지 넘어가지 않는다 · 넘기려다 막혔는가 */
  gate: string | null = null; stuck = false;
  constructor(private scene: Scene3D, private on: { line(l: ChatLine | null, index: number): void; shot(s: Shot, index: number, total: number): void; end(): void }) {}
  play(_shots: Shot[]) { void this.scene; this.active = false; this.on.end(); }
  /** 매 프레임: 무대를 그린다 */
  frame(_dt: number, _now: number) { /* */ }
  /** 다음 줄 (글이 다 안 나왔으면 화면이 먼저 다 보여 주고 부른다) */
  next() { /* */ }
  open() { this.gate = null; this.stuck = false; }
  skip() { this.active = false; this.on.end(); }
}

/** 말하는 사람의 초상화 (16 × 16 점) */
export function portrait(_id: string): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d')!;
  g.fillStyle = '#a6adc8'; g.fillRect(4, 2, 8, 9); g.fillRect(2, 12, 12, 4); return cv;
}
