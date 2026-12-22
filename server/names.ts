// 순위에 적을 수 없는 말. 서버만 본다 (글자의 모양은 src/shared/names.ts).
// 평범한 이름을 막지 않는 것이 뻔한 욕을 막는 것만큼 중요하다. 짧은 토막은 다른 낱말 속에 흔하므로('2시발표' · '보지마' · '건강간식')
// 앞뒤 글자까지 보거나 통째로 같을 때만 막는다. 다 막지는 못한다: 새는 것은 운영하는 사람이 가린다 (README).
import { shapeName } from '../src/shared/names.ts';
import type { NameWhy } from '../src/shared/board.ts';

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
/** 흩어 적은 낱자를 모은다: '씨ㅂㅏㄹ' → '씨발' */
const compose = (s: string) => s.replace(/([ㄱ-ㅎ])([ㅏ-ㅣ])(?:([ㄱ-ㅎ])(?![ㅏ-ㅣ]))?/g, (all, c: string, v: string, t = '') => {
  const n = CHO.indexOf(c), k = t ? JONG.indexOf(t) + 1 : 0;
  return n < 0 ? all : String.fromCharCode(0xac00 + (n * 21 + JUNG.indexOf(v)) * 28 + k) + (t && !k ? t : '');
});
/** 늘여 적은 글자를 줄인다: '쉬바알' → '쉬발' */
function shorten(s: string): string {
  let out = '';
  for (const ch of s) {
    const a = out.charCodeAt(out.length - 1) - 0xac00, b = ch.charCodeAt(0) - 0xac00, syl = (n: number) => n >= 0 && n < 11172;
    if (syl(a) && syl(b) && a % 28 === 0 && Math.floor(b / 588) === 11 && Math.floor(a % 588 / 28) === Math.floor(b % 588 / 28)) out = out.slice(0, -1) + String.fromCharCode(0xac00 + a + b % 28);
    else out += ch;
  }
  return out;
}

/** '시 + 발' 뒤에 오면 다른 낱말인 것: 2시발표 · 1시발차 · 역시발라드 · 다시발견 · 시발점 · 시발택시 */
const FOOT = '(?![가각간걸견굴굽권급길끈끝냄다달동등랄레령로리매맞명목밑빠사생소송신악언역음작전점주차택톱판포표행화효휘]|라(?!면)|자국|바닥)';
const BAD_KO = new RegExp([
  `[시씨쉬쒸씌]발${FOOT}`, '[씨쉬쒸]팔(?![자기아찌이린개월순])', '^시팔$', '[시씨]빨(?![간강개갱라래리아])', '씨바[ㄱ-ㅎ]*$', '[시씨]바ㄹ', '[시씨]부[랄럴]', `쓰발${FOOT}`, '쓰벌(?![레꿀집떡써판컥])', '[시씨]펄(?![럭펄떡쩍스프])', '씨벌(?![레금집])', '[ㅅㅆ]발', '[시씨]ㅂ(?!ㅂ)',
  '병신(?![고화분청속병호세])', '^빙신$', '지랄', '[좆좃졷]', 'ㅈ[같까밥]', '^존나', '썅', '쌍[년놈]', '걸레년', '미친[년놈](?!도)', '씹[새년창할]', '십새끼', '화냥년', '^개[년놈]$', '(?<![합동고순평])창녀', '엠창',
  '개[새색][끼기키]', '^[이저그야]?새끼$', '[애인놈년친]새끼', '호로(?:새끼|자식)', '느금', '느개비', '니미럴', '^니미$', '(?<![애어])[니느][애에][미비]', '느그[애에]미', '[애에]미[뒤없창]',
  '^[내니네큰개]?[보자]지[ㄱ-ㅎ]*$', '[보자]지[털빨]', '보지년', '보빨(?![래리간강갛])', '(?<![에서니들])섹스(?![폰턴텟])', '(?<![건한])강간(?!식|다$)', '자살해', '한남충(?!전)', '김치녀', '맘충', '짱깨', '뻐큐', '섹쓰', '포르노', '히틀러', '^나치$', '쪽[바빠]리', '^ㅗ+$',
].join('|'));
/** 낱자로만 적은 욕: 이어진 낱자 덩이가 통째로 같을 때만 ('ㅅㅂ' 은 막고 이름의 첫 글자들 'ㅇㅅㅂ' 은 둔다) */
const BAD_JAMO = new Set(['ㅅㅂ', 'ㅆㅂ', 'ㅅㅂㄴ', 'ㅆㅂㄴ', 'ㅅㅂㄹㅁ', 'ㅆㅂㄹㅁ', 'ㅂㅅ', 'ㅄ', 'ㅈㄹ', 'ㄱㅅㄲ', 'ㄴㄱㅁ']);
/** 다른 낱말 속에 들어 있어도 막는 것 / 낱말이 통째로 같을 때만 막는 것 (Scunthorpe · Essex · grape · Matsushita 는 된다) */
const BAD_EN = /f+[uv]+c+k|(?<!s)nigg(?:er|a(?!rd))|faggot|bitch|asshole|hitler|pedophile|ssibal|tlqkf|qudtls/;
const BAD_WORD = new Set(['fuk', 'fck', 'fcuk', 'pussy', 'siut', 'shit', 'shits', 'shitty', 'shithead', 'bullshit', 'cunt', 'cunts', 'whore', 'whores', 'slut', 'sluts', 'fag', 'fags', 'nazi', 'nazis', 'rape', 'rapist', 'sex', 'penis', 'porn', 'porno', 'pornhub', 'dildo', 'pedo', 'sibal']);

const LEET: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
const leet = (s: string) => s.replace(/[013457]/g, c => LEET[c]);
/** 얼핏 보아 같은 이름은 같은 글자로: 'ADM1N' · 'admln' · '운 영ㅈㅏ' */
const face = (name: string) => compose(leet(name.toLowerCase().replace(/[^a-z0-9가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')).replace(/l/g, 'i'));
/** 화면이 쓰는 말이나 운영하는 사람으로 보이는 이름: 통째로 같을 때만 ('신입개발자' · '시스템고장' · '운영자싫어' 는 된다) */
const FOOLS = new Set(['나', '이름없는온콜', '이름없음', '가려진이름', '관리자', '운영자', '운영진', '운영팀', '시스템', '서버', '핫픽스리로드', 'admin', 'administrator', 'root', 'system', 'server', 'operator', 'moderator', 'official', 'hotfixreload'].map(face));

function words(low: string): string[] {
  const at = low.replace(/(?<=[a-z0-9])!(?=[a-z0-9])/g, 'i').replace(/([a-z])\1{2,}/g, '$1');
  return [at, leet(at)].flatMap(s => { const w = s.split(/[^a-z]+/).filter(Boolean); return w.every(x => x.length <= 2) ? [...w, w.join('')] : w; }); // 'f.u.c.k' 는 이어 보고 'bit chip' 은 따로 본다
}
export function badName(name: string): boolean {
  const low = name.toLowerCase(), ko = shorten(compose(low.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')));
  return FOOLS.has(face(name)) || BAD_KO.test(ko) || ko.split(/[^ㄱ-ㅎ]+/).some(r => BAD_JAMO.has(r.replace(/(.)\1+/g, '$1').replace(/(?<=.)[ㅋㅎ]+$/, ''))) || words(low).some(w => BAD_WORD.has(w) || BAD_EN.test(w));
}
/** 걸려도 어느 말 때문인지는 알려 주지 않는다 */
export const NAME_ERRORS: Record<NameWhy, string> = {
  empty: '이름을 적어 주세요', long: '10자까지 적을 수 있어요', chars: '한글, 영문, 숫자만 쓸 수 있어요', bad: '이 이름은 쓸 수 없어요. 다른 이름을 적어 주세요', none: '끝까지 깬 판이 저장된 뒤에 이름을 올릴 수 있어요',
};
export type NameCheck = { ok: true; name: string } | { ok: false; why: Exclude<NameWhy, 'none'> };
export function checkName(raw: unknown): NameCheck { const s = shapeName(raw); return s.ok && badName(s.name) ? { ok: false, why: 'bad' } : s; }
