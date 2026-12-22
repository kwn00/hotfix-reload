// 벽시계와 스톱워치. 진짜 시각은 언제나 금요일 23:47 + 기록 시간이다. 벽시계는 보스가 쓰러질 때마다 뛴다 (연습용 시계).
// 화면에서만 쓰는 셈이다. 시뮬레이션은 이것을 모른다.
import type { SnapMsg } from '../../shared/protocol.ts';
import { fmtRecord } from '../format.ts';
import { COFFEE } from './data-text.ts';

const DAY = 1440;
/** 금요일 0시부터 잰 분 */
const START = 23 * 60 + 47, SAT = DAY + 3 * 60 + 12, MON = 3 * DAY + 6 * 60 + 58;
const SHORT = ['금', '토', '일', '월'], LONG = ['금요일', '토요일', '일요일', '월요일'];
const two = (n: number) => String(n).padStart(2, '0');
const minutes = (ms: number) => Math.floor(Math.max(0, ms) / 60_000);
const short = (m: number) => `${SHORT[Math.floor(m / DAY) % 7] ?? '월'} ${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;

/** 진짜 시각: '금 23:58' · '토 00:04' */
export const realShort = (record: number) => short(START + minutes(record));
/** 진짜 시각: '금요일 밤 11시 58분' · '토요일 0시 4분' */
export function realTime(record: number) {
  const m = START + minutes(record), h = Math.floor(m / 60) % 24, d = Math.floor(m / DAY);
  return d === 0 ? `금요일 밤 ${h - 12}시 ${m % 60}분` : `${LONG[d] ?? '월요일'} ${h}시 ${m % 60}분`;
}
/** 스톱워치를 말로: '11분 32초' · '9분 0초' · '1시간 4분 12초' */
export function elapsed(record: number) {
  const s = Math.floor(Math.max(0, record) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${h ? `${h}시간 ` : ''}${m}분 ${s % 60}초`;
}
/** 탕비실에 두고 온 커피: [한 마디, 한 줄] */
export function coffee(record: number): [word: string, line: string] { const c = COFFEE.find(r => record < r[0]) ?? COFFEE[COFFEE.length - 1]; return [c[1], c[2]]; }
/** 브라우저의 날짜: '2026년 12월 22일' */
export const dateText = (d: Date) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;

/** 기록 시간에서 나오는 값들 ({elapsed} · {realTime} · {realShort} · {record} · {coffee} · {coffeeLine}) */
export function valuesOf(record: number, more: Record<string, string | number> = {}): Record<string, string | number> {
  const [word, line] = coffee(record);
  return { record: fmtRecord(record), elapsed: elapsed(record), realTime: realTime(record), realShort: realShort(record), coffee: word, coffeeLine: line, ...more };
}
/** 글의 {중괄호}를 채운다. 모르는 이름은 그대로 둔다 */
export const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in v ? String(v[k]) : all));

/** 시계가 뛸 때 숫자가 도는 시간(초) */
export const SPIN = 1.2;
/** 시계가 뛴 때를 적어 둔다. 판마다 하나 만들고, 틱을 돌린 프레임마다 frame 을 부른다 */
export class ClockMarks {
  /** 방 4 · 방 9 의 보스를 쓰러뜨린 순간 · 2막에 들어선 순간의 기록 시간 (ms, 아직이면 null) */
  mergeAt: number | null = null; monolithAt: number | null = null; act2At: number | null = null;
  /** 숫자가 돌기 시작한 뒤 지난 시간(초). SPIN 이상이면 멈춰 있다 */
  spun = Infinity;
  frame(s: Pick<SnapMsg, 'record' | 'room'>, events: readonly string[], dt: number) {
    this.spun += dt;
    if (s.room >= 5 && this.act2At === null) this.act2At = s.record;
    if (!events.includes('boss-down')) return;
    if (s.room === 4 && this.mergeAt === null) { this.mergeAt = s.record; this.spun = 0; }
    if (s.room === 9 && this.monolithAt === null) { this.monolithAt = s.record; this.spun = 0; }
  }
  /** 이어서 하기: 방을 나간 때(Session.splits)로 어림한다 (보스를 쓰러뜨리고 문까지 걸어간 몇 초만큼 늦다) */
  resume(splits: readonly (number | undefined)[]) {
    this.mergeAt ??= splits[4] ?? null; this.act2At ??= splits[4] ?? null; this.monolithAt ??= splits[9] ?? null; this.spun = Infinity; return this;
  }
}

/** 벽시계에 보일 것. blink = 쌍점이 깜빡이는가 (멈추면 켜진 채로), strike = 가운데 줄 (옥상), spin = 숫자가 도는 중 */
export interface WallClock { text: string; blink: boolean; strike: boolean; spin: boolean }
const roll = (a: number, b: number, k: number) => Math.round(a + (b - a) * (1 - (1 - k) * (1 - k)));
export function wallClock(s: Pick<SnapMsg, 'record'>, room: number, marks: ClockMarks): WallClock {
  const real = START + minutes(s.record), act2 = SAT + minutes(s.record - (marks.act2At ?? s.record)), k = marks.spun / SPIN, spin = k < 1;
  const say = (m: number, blink = true, strike = false) => ({ text: short(m), blink, strike, spin });
  if (room < 4 || (room === 4 && marks.mergeAt === null)) return { ...say(real), spin: false };
  if (room === 4) return say(spin ? roll(START + minutes(marks.mergeAt!), SAT, k) : SAT);
  if (room < 9 || (room === 9 && marks.monolithAt === null)) return { ...say(act2), spin: false };
  if (room === 9) return say(spin ? roll(SAT + minutes(marks.monolithAt! - (marks.act2At ?? marks.monolithAt!)), MON, k) : MON, spin);
  return { ...say(MON, false, room === 14), spin: false };
}
/** 모놀리스가 다시 켜진 정도 (3막에만. 시간 제한이 아니라 이야기다) */
export const restartPercent = (room: number): number | null => [12, 40, 71, 98, 99][room - 10] ?? null;
/** 결말에서 벽시계가 거꾸로 돌아 진짜 시각에 선다 (k: 0 → 1) */
export const rewindText = (record: number, k: number) => short(k >= 1 ? START + minutes(record) : roll(MON + 1, START + minutes(record), Math.max(0, k)));
/** 막 사이에서 벽시계가 뛰는 모습 (k: 0 → 1) */
export const jumpText = (room: number, record: number, k: number, act2At = record) => (room === 9
  ? short(k >= 1 ? MON : roll(SAT + minutes(record - act2At), MON, Math.max(0, k))) : short(k >= 1 ? SAT : roll(START + minutes(record), SAT, Math.max(0, k))));
/** 막 사이의 장면에서 그 방의 뒷벽 시계에 보일 글자: 보스가 쓰러진 뒤의 시각 */
export const wallAfter = (room: number): string | null => (room === 4 ? short(SAT) : room === 9 ? short(MON) : null);
