// 결말의 갈래와 장애 보고서. 값은 판의 기록으로만 정한다 (쏜 탄 · 남은 탄은 어디에도 넣지 않는다).
import { ClockMarks, fill, realShort, valuesOf } from './clock.ts';
import { BOARD, REPORT } from './data-text.ts';

export interface RunSummary { record: number; time: number; deaths: number; kills: number; splits: number[]; verified: boolean }
export interface Report {
  title: string;
  /** 머리: [이름, 값] · 시간표: [진짜 시각, 벽시계, 일어난 일] · 나머지: 제목과 줄들 */
  head: [string, string][]; timeline: [string, string, string][]; sections: { title: string; lines: string[] }[];
  stamps: string[]; coffee: string;
  /** 마루의 댓글 (1.5초 늦게) */
  comment: string;
  /** 시간표의 머리줄 · 맨 끝의 번호 */
  columns: [string, string, string]; sign: string;
}
export type Verify = keyof typeof REPORT.verify;

/** 자정(금 23:47 + 13분) 전에 끝냈는가 */
export const isFriday = (record: number) => record < 780_000;
export const endingOf = (r: Pick<RunSummary, 'record' | 'deaths'>) => ({
  when: isFriday(r.record) ? 'friday' : 'weekend', how: r.deaths === 0 ? 'clean' : r.deaths < 10 ? 'saved' : 'many' }) as const;

/** name = '쓴 사람' 칸에 적을 이름. 적지 않았으면 null */
export function report(r: RunSummary & { marks: ClockMarks; verify: Verify; date: string; name: string | null }): Report {
  const at = (ms: number | null | undefined) => (typeof ms === 'number' ? realShort(ms) : '-');
  const v = valuesOf(r.record, {
    deaths: r.deaths, kills: r.kills, date: r.date, verify: REPORT.verify[r.verify], writer: r.name === null ? REPORT.writer : fill(BOARD.box.writer, { name: r.name }),
    mergeAt: at(r.marks.mergeAt ?? r.splits[4]), monolithAt: at(r.marks.monolithAt ?? r.splits[9]),
  }), f = (t: string) => fill(t, v), end = endingOf(r);
  return {
    title: REPORT.title, head: REPORT.head.map(([a, b]) => [a, f(b)]), columns: [...REPORT.columns], timeline: REPORT.timeline.map(([a, b, c]) => [f(a), b, c]),
    sections: REPORT.sections.map(([title, ...lines]) => ({ title, lines })),
    stamps: [REPORT.stamps[end.when], ...(end.how === 'clean' ? [REPORT.stamps.clean] : [])],
    coffee: f(REPORT.coffee), sign: REPORT.sign, comment: REPORT.comment,
  };
}
