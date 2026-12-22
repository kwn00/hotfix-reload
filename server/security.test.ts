import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressGroup, TokenBucket, originAllowed } from './security.ts';
import type { IncomingMessage } from 'node:http';

test('토큰 버킷은 한도를 넘으면 막고 시간이 지나면 다시 채운다', () => {
  let now = 0;
  const b = new TokenBucket(3, 1, () => now);
  assert.deepEqual([b.take(), b.take(), b.take(), b.take()], [true, true, true, false]);
  now = 1000;
  assert.equal(b.take(), true);
});

test('다른 사이트의 Origin 은 거부한다', () => {
  const req = (origin: string | undefined, host: string) => ({ headers: { origin, host } }) as unknown as IncomingMessage;
  assert.equal(originAllowed(req('https://game.onrender.com', 'game.onrender.com')), true);
  assert.equal(originAllowed(req('https://evil.example', 'game.onrender.com')), false);
});

test('IPv6 는 앞 64비트로 묶어 센다', () => {
  assert.equal(addressGroup('203.0.113.9'), '203.0.113.9'); assert.equal(addressGroup('::ffff:203.0.113.9'), '203.0.113.9'); assert.equal(addressGroup('?'), '?');
  assert.equal(addressGroup('2001:db8:1:2:aaaa::1'), '2001:db8:1:2'); assert.equal(addressGroup('2001:0DB8:0001:0002:0:0:0:9'), '2001:db8:1:2'); assert.notEqual(addressGroup('2001:db8:1:3::1'), addressGroup('2001:db8:1:2::1'));
  assert.equal(addressGroup('2001:db8::1'), '2001:db8:0:0'); assert.equal(addressGroup('::1'), '0:0:0:0'); assert.equal(addressGroup('fe80::1%eth0'), 'fe80:0:0:0');
});
