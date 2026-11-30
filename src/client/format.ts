// 화면에 보여 줄 값의 모양

/** 기록 시간 표시: 분:초.십분의일초 (십분의일초로 먼저 반올림해서 나눈다. 59.96초가 0:60.0 이 되지 않게) */
export function fmtRecord(ms: number) {
  const d = Math.round(Math.max(0, ms) / 100), m = Math.floor(d / 600), r = d - m * 600;
  return `${m}:${String(Math.floor(r / 10)).padStart(2, '0')}.${r % 10}`;
}
