// 이야기: 등장인물 · 방마다의 목표와 시각 · 막 카드 · 보스 카드 · 장면(프롤로그 · 막 사이 · 결말) · 사건 기록(도감) · 상황 대사.
// (임시: 모양만 있는 뼈대. 글은 data.ts, 진행은 director.ts · stage.ts 로 채운다)
import type { BossKind } from '../../shared/level.ts';
import type { SnapMsg } from '../../shared/protocol.ts';
import type { Scene3D } from '../scene.ts';
import type { RunStats } from '../session.ts';
import type { Card, ChatLine, Shot } from '../contracts.ts';

export const SPEAKERS: Record<string, { name: string; color: string }> = { me: { name: '나', color: '#89b4fa' } };
/** 방마다의 시각 · 지금 할 일 한 줄 */
export const ROOM_INFO: { clock: string; goal: string }[] = Array.from({ length: 15 }, () => ({ clock: '금 23:47', goal: '옥상으로' }));
export const ACT_CARD: Record<1 | 2 | 3, Card> = { 1: { over: '1막', title: '금요일 밤 11:47', sub: '' }, 2: { over: '2막', title: '새벽 3:12', sub: '' }, 3: { over: '3막', title: '월요일 아침 6:58', sub: '' } };
export const BOSS_CARD: Record<BossKind, Card> = { merge: { over: '보스', title: '머지 지옥', sub: '' }, monolith: { over: '보스', title: '모놀리스', sub: '' }, monday: { over: '보스', title: '월요일 아침', sub: '' } };
export const PROLOGUE: Shot[] = [];
/** 그 방(번호)을 깨고 나갈 때의 장면 (없으면 null) */
export function interlude(_room: number): Shot[] | null { return null; }

export interface RunSummary { record: number; time: number; deaths: number; kills: number; splits: number[]; stats: RunStats; verified: boolean }
export interface Report { grade: string; title: string; rows: [label: string, value: string][]; body: string[] }
/** 결말 장면과 장애 보고서 (판의 기록에 따라 달라진다) */
export function ending(_r: RunSummary): { id: string; shots: Shot[] } { return { id: 'normal', shots: [] }; }
export function report(_r: RunSummary): Report { return { grade: 'B', title: '장애 보고서', rows: [], body: [] }; }

/** 사건 기록(도감) 한 항목. id 는 적 종류 · 보스 · 장치 이름. 만나면 열린다 */
export interface CodexEntry { id: string; group: '버그' | '보스' | '장치' | '사람'; name: string; body: string; hint?: string }
export const CODEX: CodexEntry[] = [];

/** 상황을 보고 대사를 고른다. 전투 중에는 말을 아낀다 */
export class Director {
  /** 지금 가까이에서 읽고 있는 소품 (없으면 null). x · y 는 시뮬레이션 자리 */
  reading: { id: string; title: string; lines: string[]; x: number; y: number } | null = null;
  constructor(private emit: (l: ChatLine) => void, private meet: (codexId: string) => void) {}
  /** 새 판 (이어서 하기면 이미 한 말은 되풀이하지 않는다) */
  reset(_room = 0) { this.reading = null; void this.emit; void this.meet; }
  /** 방에 들어왔다. attempt = 이 방에서 몇 번째 시도인가 (0 = 처음) */
  enter(_room: number, _attempt: number) { /* */ }
  frame(_s: SnapMsg, _events: readonly string[], _dt: number) { /* */ }
}

/** 이야기 장면 진행: 컷마다 무대를 세워 3D 화면에 그리고, 대사를 한 줄씩 넘긴다 */
export class Stage {
  active = false;
  constructor(private scene: Scene3D, private on: { line(l: ChatLine | null, index: number): void; shot(s: Shot, index: number, total: number): void; end(): void }) {}
  play(_shots: Shot[]) { void this.scene; this.active = false; this.on.end(); }
  /** 매 프레임: 무대를 그린다 */
  frame(_dt: number, _now: number) { /* */ }
  /** 다음 줄 (글이 다 안 나왔으면 화면이 먼저 다 보여 주고 부른다) */
  next() { /* */ }
  skip() { this.active = false; this.on.end(); }
}
