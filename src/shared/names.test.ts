import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameKey, shapeName } from './names.ts';

const ok = (raw: string, name = raw) => assert.deepEqual(shapeName(raw), { ok: true, name }, JSON.stringify(raw));
const no = (raw: unknown, why: string) => assert.deepEqual(shapeName(raw), { ok: false, why }, JSON.stringify(raw));

test('이름의 모양: 한글(낱자 포함) · 영문 · 숫자 · 빈칸 · _-.!?~ 로 1~10자', () => {
  for (const n of ['푸딩', 'ㅋㅋㅋ', 'kwn00', 'a', '야근하는 고양이', '신입개발자', '퇴근!?~', 'a_b-c.d', '똠방각하', '가나다라마바사아자차']) ok(n);
  ok('  야근   하는\t고양이 ', '야근 하는 고양이'); ok('야근하는고양이'.normalize('NFD'), '야근하는고양이'); ok('가\u200b나\u202e다', '가나다');
  ok('가나다라마바사아자차'.normalize('NFD'), '가나다라마바사아자차'); // 풀어진 글자 수로 세지 않는다
});
test('안 되는 이름은 까닭을 알려 준다', () => {
  for (const n of ['', '   ', '\u200b\u200d', '\n']) no(n, 'empty');
  for (const n of ['가나다라마바사아자차카', 'abcdefghijk', 'x'.repeat(5000)]) no(n, 'long');
  for (const n of ['...', '!?', 'аdmin', 'ａｄｍｉｎ', '😀', '가\u3164', '\u2800', 'a\u0301\u0301b', '(2)', '<b>', '#7K2', '가\ud800', null, 3, {}]) no(n, 'chars');
});
test('같은 이름: 대소문자 · 빈칸만 다르거나 똑같아 보이는 것은 같은 이름으로 본다', () => {
  assert.equal(sameKey('Pud ding'), sameKey('pudding')); assert.notEqual(sameKey('푸딩'), sameKey('푸딩2'));
  // 게임 글꼴에서 똑같아 보이는 것. 1 은 l · I 와 다르게 보여 남겨 둔다
  assert.equal(sameKey('kwn00'), sameKey('kwnOO')); assert.equal(sameKey('Bill'), sameKey('BiII')); assert.notEqual(sameKey('Kim1'), sameKey('Kimi'));
});
