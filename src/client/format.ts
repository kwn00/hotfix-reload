// 화면에 보여 줄 값의 모양

/** 기록 시간 표시: 분:초.십분의일초 (십분의일초로 먼저 반올림해서 나눈다. 59.96초가 0:60.0 이 되지 않게) */
export function fmtRecord(ms: number) {
  const d = Math.round(Math.max(0, ms) / 100), m = Math.floor(d / 600), r = d - m * 600;
  return `${m}:${String(Math.floor(r / 10)).padStart(2, '0')}.${r % 10}`;
}
/** 순위의 복구 시간만 분:초.백분의일초로. 0.1초 한 칸에 틱 셋이 들어가, 다른 순위가 같은 글자로 보인다 */
export function fmtExact(ms: number) {
  const d = Math.round(Math.max(0, ms) / 10), m = Math.floor(d / 6000), r = d - m * 6000;
  return `${m}:${String(Math.floor(r / 100)).padStart(2, '0')}.${String(r % 100).padStart(2, '0')}`;
}
/** 숫자 뒤의 ' 은/는' · ' 이에요/예요' 를 읽는 소리에 맞춰 골라 숫자에 붙인다 ('5:00.0은' 은 '영은', '5:00.12는' 은 '이는') */
export const josa = (t: string) => t.replace(/(\d) (?:(은)\/(는)|(이에요)\/(예요))/g, (_, d: string, a?: string, b?: string, c?: string, e?: string) => `${d}${'013678'.includes(d) ? a ?? c : b ?? e}`);
