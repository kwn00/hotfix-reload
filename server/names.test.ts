import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkName } from './names.ts';

const all = (want: string, names: string[]) => { for (const n of names) { const r = checkName(n); assert.equal(r.ok ? 'ok' : r.why, want, n); } };

test('평범한 이름은 막지 않는다: 욕과 같은 글자가 낱말 속에 들어 있어도 된다', () => {
  all('ok', ['신입개발자', '야근개발자', '개발자김씨', '개발자', '비공식1위', '공식', '시스템고장', '시스템반도체', '운영자싫어', '금요일!', '퇴근~', '한기석', '한선배', '나래', '마루', 'a', '1', '신입', '온콜', '푸딩', 'kwn00', '야근하는 고양이']);
  all('ok', ['보지마세요', '보지못한', '자지마', '잠자지마', '새벽에자지', '노자지혜', '남자지', '안먹어보지', '아버지', '니미츠', '아니미안', '우리니미니', '애니에미상', '이시발리', '시발택시', '2시발표', '3시발표자', '1시발차', '24시발권', '역시발라드', '다시 발견', '역시 발빠른', '아저씨발냄새', '날씨발표', '솜씨발휘', '나시이발소', '김씨바보']);
  all('ok', ['시바견', '새끼고양이', '새끼손가락', '무지개새', '2개세기', '질병신고', '건강간식', '땅따먹기', '한남충전소', '합창녀', '섹스폰', '에섹스', '재미없음', '의미없다', '5개년계획', '미친속도', '다시팔기', 'ㅋㅋㅋ', 'ㅇㅅㅇ', 'ㅇㅅㅂ', '고ㅗㅗㅗ']);
  all('ok', ['Scunthorpe', 'Essex', 'sussex', 'grape', 'therapist', 'Matsushita', 'shiitake', 'cocktail', 'assassin', 'ashkenazi', 'peanazi', 'whoret', 'snigger', 'niggard', 'bit chip', 'Dick', 'Rooter', 'kkk', 'null']);
});
test('뻔한 욕은 띄어 쓰거나 흩어 적거나 숫자를 섞어도 막는다', () => {
  all('bad', ['시발', '씨발', '시 발', '시1발', '시x발', '씨ㅂㅏㄹ', '시바ㄹ', '쉬바알', '씨바', '아시발', '씨발놈아', '씨발라면', '병신', '병1신', '병신년', '개새끼', '개색기', '새끼', '장애인새끼', '미친년', '쌍년', '걸레년', '씹새', '지랄하네', '좆같네', 'ㅈ같네', '존나빠름', '느금마', '느개비', '니애미', '애미뒤짐', '니미', '엠창', '창녀', '보지', '자지', '보지ㅋㅋ', '섹스', '강간범', '자살해', '한남충', '짱깨', 'ㅅ.ㅂ', 'ㅅㅂㅋㅋ', 'ㅅㅅㅂㅂ', 'ㅂㅅ', 'ㅗㅗ']);
  all('bad', ['fuck', 'FUCK you', 'f.u.c.k', 'fuuuck', 'fvck', 'sh1t', 'sh!t', 'bullshit', 'bitch', 'cunt', 'whore', 'n1gger', 'nigga', 'faggot', 'nazi', 'hitler', 'rape', 'sex', 'penis', 'porn', 'tlqkf']);
});
test('화면을 속이는 이름은 통째로 같을 때만 막는다', () => {
  all('bad', ['나', '~나~', '이름 없는 온콜', '이름없는온콜', '이름 없음', '가려진 이름', '관리자', '운영자', '운 영 자', '운영ㅈㅏ', '시스템', '서버', 'admin', 'ADMIN', 'adm1n', 'admln', 'root', 'R00T']);
  all('ok', ['나나', '나무', '서버실', '1위', '내 줄', 'Badminton', 'Claude']);
});
test('모양이 틀린 이름은 모양의 까닭을 말한다', () => {
  all('chars', ['김철수(인턴)', "O'Neil", '고양이😺', '커피+1', '#1', 'dev@home', '3:18.1', '...', 'аdmin']); all('long', ['열글자가넘는긴이름이요']); all('empty', ['', '  ']);
  for (const x of [null, undefined, 3, ['a'], {}]) { const r = checkName(x); assert.ok(!r.ok && r.why === 'chars'); }
});
