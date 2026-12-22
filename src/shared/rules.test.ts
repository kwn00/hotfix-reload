// 규칙 지문: 같은 시드 + 같은 입력의 결과가 달라졌는데 REPLAY_VERSION 을 올리지 않으면 여기서 깨진다.
// 하던 판 · 올리지 못한 기록 · 순위표가 모두 이 번호를 믿으므로, 잊으면 정직한 판이 다른 결과로 저장된다.
// 판 끝의 결과만 견주면 작은 변화(걸림 확률 등)를 놓친다. 그래서 틱마다의 상태를 모두 더한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ACTION_LIST, mulberry32 } from './game.ts';
import { checkLog, inputsOf, Recorder, REPLAY_VERSION, replay, ReplayCursor, type ReplayLog } from './replay.ts';
import { NO_INPUT, Runner, type TickInput } from './runner.ts';

/** 규칙 3 으로 끝까지 깬 입력 네 판 (시험용 프로그램이 만들었다) */
const WINS = [12, 101, 202, 303].map(n => JSON.parse(readFileSync(new URL(`./testdata/win-${n}.json`, import.meta.url), 'utf8')) as { seed: number; log: ReplayLog });

/** 이리저리 움직이며 쏘고 쓰러지는 입력 (완주한 판에는 쓰러짐이 없다) */
function* wander(seed: number, n: number): Generator<TickInput> {
  const r = mulberry32(seed);
  for (let t = 0; t < n; t++) {
    const k = t % 300;
    yield { ...NO_INPUT, mx: k < 200 ? 1 : 0, aim: 0.05 + (r() - 0.5) * 0.2, fire: t % 9 === 0, crouch: k > 260, jump: t % 47 === 0, interact: t % 31 === 0, melee: r() < 0.01, slowmo: r() < 0.1, check: r() < 0.05,
      act: k === 210 ? 'eject' : k === 220 ? 'grab1' : k === 232 ? 'insert' : k === 250 ? 'rack' : r() < 0.01 ? ACTION_LIST[Math.floor(r() * ACTION_LIST.length)] : null };
  }
}
function print(seed: number, inputs: Iterable<TickInput>) {
  const r = new Runner(seed), h = createHash('sha256');
  for (const i of inputs) {
    if (r.state.won) break;
    r.tick(i); const s = r.state, p = s.p;
    h.update(JSON.stringify([
      s.room, p.x, p.y, p.vy, p.hp, p.crouch, p.face, p.invuln, p.melee, s.gun, s.enemies.map(e => [e.kind, e.x, e.y, e.hp, e.dir, e.phase]), s.bullets.map(b => [b.x, b.y, b.enemy]),
      s.mags.map(m => [m.x, m.rounds]), s.items.length, s.sirens.map(q => [q.alive, q.t]), s.broken.length, s.lights, s.meter, s.kills, s.deaths, s.time, s.dead, s.won,
    ]));
  }
  return { hash: h.digest('hex').slice(0, 16), state: r.state };
}

/** 규칙 번호마다의 지문: 완주 네 판 + 헤매는 두 판 */
const PRINTS: Record<number, string[]> = {
  3: ['f8bf51d6eb573430', 'b9dae9d90ab4eea8', 'ef15b04bd2e9b85a', 'd72374c045454c46', 'a5b2d5543b7b606f', '16368703987a01d4'],
};

test('규칙 지문: 결과가 달라지는 변경이면 REPLAY_VERSION 을 올린다', () => {
  const got = [...WINS.map(w => print(w.seed, inputsOf(w.log)).hash), ...[1, 5].map(q => { const w = print(q, wander(q, 30 * 240)); assert.ok(w.state.deaths > 0 && w.state.room > 0 && w.state.kills > 0, '헤매는 판이 충분히 진행됨'); return w.hash; })];
  assert.deepEqual(got, PRINTS[REPLAY_VERSION], [
    `규칙 ${REPLAY_VERSION} 의 지문이 달라졌습니다. 같은 입력의 결과를 바꾼 변경이면 replay.ts 의 REPLAY_VERSION 을 올리고, 여기에 새 번호의 지문을 더하세요`,
    '(올리면 순위표가 새로 시작하고, 배포할 때 하던 판의 기록은 확인받을 수 없습니다. testdata 의 완주 입력도 새 규칙의 것으로 바꿉니다).',
    `지금 지문: ${JSON.stringify(got)}`,
  ].join(' '));
});

test('완주 입력을 다시 돌리면 끝까지 깨고, 방마다의 기록이 차례로 늘어난다', () => {
  for (const { seed, log } of WINS) {
    const r = replay(seed, log); assert.ok(r.won); assert.equal(r.splits.length, 15); assert.equal(r.splits[14], r.record);
    for (let i = 1; i < 15; i++) assert.ok(r.splits[i] > r.splits[i - 1]);
  }
});

test('저장할 기록은 실제로 돌린 입력만 담는다: 이긴 뒤에 붙은 것 · 시간 0 짜리 채우기 · 모르는 이름이 남지 않는다', () => {
  const { seed, log } = WINS[0], clean = (l: ReplayLog) => { const c = new ReplayCursor(seed, l); while (!c.run(3000)) { /* 끝까지 */ } return c.clean(); };
  assert.deepEqual(clean(log), log);
  const junk = Array.from({ length: 5000 }, (_, k) => [0, (k % 3) - 1, k % 7, k % 128, k % 5] as [number, number, number, number, number]);
  const padded = { ...log, ticks: log.ticks + 900, e: [...log.e, ...junk, [900, 1, 0, 0, 0]], note: 'x'.repeat(1000) } as ReplayLog;
  assert.equal(checkLog(padded), null, '모양 검사만으로는 거를 수 없다'); assert.deepEqual(clean(padded), log);
  // 가운데에 끼운 것도 다시 적으면 바뀐 틱만 남는다
  const rec = new Recorder(); for (const i of inputsOf(log)) rec.add(i); assert.deepEqual(clean(rec.log()), log);
});
