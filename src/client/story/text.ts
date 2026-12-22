// 글 자료를 화면이 쓰는 모양으로: '이름: 말' → { who, text }, 도감 항목, 쓰러짐 화면.
import type { ChatLine } from '../contracts.ts';
import { CHAT_RAW } from './data-chat.ts';
import { BOSSES, FOES, PEOPLE, THINGS } from './data-codex.ts';
import { DEATH, DEATH_AUTO, SPEAKERS } from './data-text.ts';

const ID = new Map(Object.entries(SPEAKERS).filter(([, v]) => v.name).map(([id, v]) => [v.name, id]));
/** '나래: 들려?' → { who: 'narae', text: '들려?' }. 아는 이름이 아니면 자막('cap')이다 */
export function lineOf(raw: string): ChatLine {
  const i = raw.indexOf(': '), who = i > 0 ? ID.get(raw.slice(0, i)) : undefined;
  return who ? { who, text: raw.slice(i + 2) } : { who: 'cap', text: raw };
}
export const CHAT: Record<string, ChatLine[]> = Object.fromEntries(Object.entries(CHAT_RAW).map(([id, ls]) => [id, ls.map(lineOf)]));

/** 사건 기록(도감) 한 항목. hint = 열리는 때. after = 어느 항목에 덧붙는 글인가 */
export interface CodexEntry { id: string; group: '버그' | '보스' | '장치' | '사람'; name: string; body: string; hint?: string; after?: string }
/** 도감의 묶음 제목 */
export const CODEX_GROUP: Record<CodexEntry['group'], string> = { 버그: '버그와 봇', 보스: '큰 것들', 장치: '물건과 장치', 사람: '사람' };
const entries = (group: CodexEntry['group'], rows: readonly (readonly [string, string, string, string])[]) =>
  rows.map(([id, name, hint, body]): CodexEntry => ({ id, group, name, body, hint, ...(id.endsWith('.after') ? { after: id.slice(0, -6) } : {}) }));
export const CODEX: CodexEntry[] = [...entries('버그', FOES), ...entries('보스', BOSSES), ...entries('장치', THINGS), ...entries('사람', PEOPLE)];

/** 쓰러짐 화면의 두 줄. readRoof = 옥상 단말기 사용법을 읽어 나래가 끊긴 뒤인가 (Director.offline) */
export const deathText = (room: number, readRoof: boolean): [string, string] => [...(room >= 14 || readRoof ? DEATH_AUTO : DEATH)];
