// 순위에 적는 이름의 모양. 화면과 서버가 같은 함수를 쓴다 (쓰면 안 되는 말은 서버만 본다: server/names.ts).
// 막을 것을 늘어놓지 않고 되는 글자만 정한다: 닮은 글자 · 쌓인 기호 · 그림 문자 · 빈칸처럼 보이는 글자가 저절로 걸린다.

export const NAME_MAX = 10;
const OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _\-.!?~]+$/;
const SOLID = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/;

/**
 * 이름을 하나의 모양으로 모은다: 풀어진 한글(맥에서 복사한 것)을 모으고(NFC), 보이지 않는 글자를 지우고, 빈칸을 정리한다.
 * NFKC 는 쓰지 않는다 ('ㅋㅋ' 가 조합용 자모로 바뀌어 깨진다)
 */
export const tidyName = (raw: string): string => raw.normalize('NFC').replace(/[\p{Cf}\p{Cc}]/gu, c => (/\s/.test(c) ? ' ' : '')).replace(/\s+/g, ' ').trim();

export type NameShape = { ok: true; name: string } | { ok: false; why: 'empty' | 'long' | 'chars' };
/** 글자 수는 모은 뒤에 센다 */
export function shapeName(raw: unknown): NameShape {
  if (typeof raw !== 'string') return { ok: false, why: 'chars' };
  if (raw.length > 200) return { ok: false, why: 'long' };
  const name = tidyName(raw);
  if (!name) return { ok: false, why: 'empty' };
  if (!OK.test(name)) return { ok: false, why: 'chars' };
  if (name.length > NAME_MAX) return { ok: false, why: 'long' };
  return SOLID.test(name) ? { ok: true, name } : { ok: false, why: 'chars' };
}
/** 같은 이름인지 견줄 때의 모양: 대소문자 · 빈칸은 같은 것으로 보고, 게임 글꼴(갈무리)에서 똑같아 보이는 0 과 O 도 하나로 본다.
 * l 과 I 는 그대로 둔다: 대소문자를 같게 보므로 묶으면 KIM 과 KLM 까지 같은 이름이 된다 */
export const sameKey = (name: string): string => name.toLowerCase().replace(/ /g, '').replace(/0/g, 'o');
