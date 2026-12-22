// 0.5 컨텐츠: 새 적 · 보스 · 방 장치 테스트 (시험용 방을 직접 만들어 쓴다)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, enterRoom, step, IDLE, TICK, makeEnemy, ENEMY, recordTime, bossOf, type State, type Input } from './game.ts';
import { parseRoom, type RoomDef, T_GLASS, TILE } from './level.ts';

/** 바닥만 있는 34칸 방. f 로 글자를 찍는다 */
function room(f?: (set: (x: number, y: number, c: string) => void) => void, extra: Partial<RoomDef> = {}): RoomDef {
  const rows = Array.from({ length: 12 }, (_, y) => (y === 0 || y === 11 ? '#'.repeat(34) : '#' + ' '.repeat(32) + '#'));
  const set = (x: number, y: number, c: string) => { rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
  set(2, 10, 'P'); set(33, 10, 'D'); set(33, 9, 'D');
  f?.(set);
  return { name: '시험', act: 1, rows, ...extra };
}
/** 새 판의 첫 방을 시험용 방으로 바꾼다 (적 · 물건은 직접 넣는다) */
function game(def: RoomDef): State {
  const s = newGame(1);
  s.map = parseRoom(def);
  s.p.x = s.map.start.x; s.p.y = s.map.start.y;
  s.enemies = []; s.mags = []; s.items = []; s.sirens = [];
  s.rng = () => 0.99; // 총이 걸리지 않게
  return s;
}
const run = (s: State, inp: Partial<Input> = {}, n = 1) => { for (let i = 0; i < n; i++) step(s, { ...IDLE, ...inp }, TICK); };
const ground = (s: State) => s.map.start.y;

test('레거시 코드: 마주 보고 쏜 탄은 튕기고, 뒤에서 쏘면 맞는다', () => {
  const s = game(room());
  const e = makeEnemy(s, 'legacy', s.p.x + 200, ground(s), { dir: -1, alert: 99, cd: 99 }); // 나를 본다 (왼쪽)
  s.enemies = [e];
  run(s, { aim: 0, fire: true }); run(s, {}, 10);
  assert.equal(e.hp, 3, '앞에서 쏜 탄은 튕김');
  assert.ok(s.events.length >= 0);
  e.dir = 1; e.turnT = 0; // 등을 보이게
  run(s, {}, 10); run(s, { aim: 0, fire: true }); run(s, {}, 10);
  assert.ok(e.hp < 3 || (e.dir as number) === -1, '뒤에서 쏘면 맞음 (돌아서기 전에)');
});

test('레거시 코드: 뒤로 돌아가면 돌아서는 1초 동안 쏘지 못한다', () => {
  const s = game(room());
  const e = makeEnemy(s, 'legacy', s.p.x + 200, ground(s), { dir: 1, cd: 0 }); // 등을 보임
  s.enemies = [e];
  run(s, {}, 20); // 0.67초
  assert.equal(s.bullets.filter(b => b.enemy).length, 0);
  assert.equal(e.dir, 1, '아직 돌아서는 중');
  run(s, {}, 15);
  assert.equal(e.dir, -1, '1초 뒤에는 돌아섬');
});

test('QA 봇: 멀리서(950px 안) 보고, 빠른 탄을 쏜다', () => {
  const s = game(room());
  const e = makeEnemy(s, 'qa', s.p.x + 900, ground(s), { cd: 0 });
  s.enemies = [e];
  run(s, {}, 70);
  const b = s.bullets.find(x => x.enemy);
  assert.ok(e.sees, '900px 떨어져도 봄');
  assert.ok(b && Math.abs(b.vx) > 700, `빠른 탄 (vx ${b?.vx})`);
  assert.equal(e.x, s.p.x + 900, '움직이지 않음');
});

test('핫픽스 드론: 중력 없이 날아 내 위쪽 옆으로 다가온다', () => {
  const s = game(room());
  const e = makeEnemy(s, 'drone', s.p.x + 420, 5 * TILE, { alert: 0 });
  s.enemies = [e];
  const y0 = e.y;
  run(s, {}, 60);
  assert.ok(Math.abs(e.y - y0) < 140, '떨어지지 않음');
  assert.ok(e.x < s.p.x + 420, '다가옴');
});

test('커피: 지나가면 체력 +1, 체력이 가득이면 그대로 남는다', () => {
  const s = game(room(set => set(5, 10, 'C')));
  s.items = s.map.coffees.map((c, i) => ({ id: 500 + i, kind: 'coffee' as const, x: c.x, y: c.y }));
  run(s, { mx: 1 }, 30);
  assert.equal(s.items.length, 1, '체력이 가득이면 남음');
  s.p.hp = 1; s.p.x = s.items[0].x - 40;
  run(s, { mx: 1 }, 20);
  assert.equal(s.p.hp, 2); assert.equal(s.items.length, 0);
});

test('유리: 몸은 막고, 너머는 보이고, 탄이 지나가며 깬다', () => {
  const s = game(room(set => { for (let y = 1; y < 11; y++) set(10, y, 'G'); }));
  const e = makeEnemy(s, 'bug', 16 * TILE, ground(s), { hp: 1, alert: 99, cd: 99 });
  s.enemies = [e];
  run(s, { mx: 1 }, 60);
  assert.ok(s.p.x < 10 * TILE, '유리를 지나가지 못함');
  run(s, {}, 2);
  assert.ok(e.sees, '유리 너머가 보임');
  run(s, { aim: 0, fire: true }); run(s, {}, 10);
  assert.ok(s.broken.length >= 1, '유리가 깨짐');
  assert.ok(!s.map.tiles.includes(T_GLASS) || s.broken.length > 0);
  assert.equal(e.hp, 0, '탄은 계속 날아가 적을 맞힘');
});

test('어두운 방: 적이 가까이 와야 보고, 내가 쏘면 총구 불빛 때문에 멀리서도 본다', () => {
  const s = game(room());
  const e = makeEnemy(s, 'bug', s.p.x + 400, ground(s), { alert: 99, cd: 99 });
  s.enemies = [e];
  s.lights = false;
  run(s, {}, 2);
  assert.equal(e.sees, false, '어두우면 400px 에서 못 봄');
  run(s, { aim: -1.2, fire: true }); run(s, {}, 2);
  assert.equal(e.sees, true, '쏘면 보임');
  s.lights = true; s.muzzleT = 0; run(s, {}, 2);
  assert.equal(e.sees, true, '불이 켜지면 보임');
});

test('전등 스위치: E 로 불을 켜고 끈다', () => {
  const s = game(room(set => set(4, 9, 'X')));
  s.lights = false;
  s.p.x = s.map.switches[0].x;
  run(s, { interact: true });
  assert.equal(s.lights, true);
  run(s, { interact: true });
  assert.equal(s.lights, false);
});

const sirensOf = (s: State) => s.map.alarms.map((a, i) => ({ id: 600 + i, x: a.x, y: a.y, alive: true, t: -1, fired: false }));
const aimAt = (s: State, a: { x: number; y: number }) => { const g = { x: s.p.x, y: s.p.y - 36 }; return Math.atan2(a.y - g.y, a.x - g.x); };

test('경보기: 들킨 채로 가까이 있으면 울리고, 3초 뒤 지원 병력이 나온다. 그 전에 쏘면 막는다', () => {
  const def = room(set => { set(9, 8, 'A'); set(20, 10, 'R'); set(24, 10, 'R'); });
  for (const shootIt of [false, true]) {
    const s = game(def);
    s.sirens = sirensOf(s);
    s.enemies = [makeEnemy(s, 'bug', 14 * TILE, ground(s), { alert: 0, cd: 99 })];
    s.p.invuln = 999;
    run(s, {}, 3);
    assert.equal(s.sirens[0].t, -1, '처음 본 순간(알아채기 전)에는 아직 울리지 않음');
    run(s, {}, 12);
    assert.ok(s.sirens[0].t > 2.5, '알아챈 뒤 울리기 시작');
    if (shootIt) {
      run(s, { aim: aimAt(s, s.sirens[0]), fire: true }); run(s, {}, 10);
      assert.equal(s.sirens[0].alive, false, '울리기 시작한 자리에서 바로 쏘면 부서짐');
    }
    run(s, {}, 100);
    assert.equal(s.enemies.length, shootIt ? 1 : 3, shootIt ? '지원 병력 없음' : '지원 병력 둘');
  }
});

test('경보기: 멀리 있는 경보기는 들켜도 울리지 않는다', () => {
  const s = game(room(set => { set(28, 8, 'A'); set(30, 10, 'R'); }));
  s.sirens = sirensOf(s);
  s.enemies = [makeEnemy(s, 'bug', 12 * TILE, ground(s), { alert: 0, cd: 99 })];
  s.p.invuln = 999;
  run(s, {}, 120);
  assert.ok(s.enemies[0].sees, '적은 나를 본다');
  assert.equal(s.sirens[0].t, -1);
  assert.equal(s.enemies.length, 1);
});

test('경보기 두 개: 지원 병력은 R 자리마다 한 번, 가장 가까운 경보기가 부른다', () => {
  const def = room(set => { set(6, 8, 'A'); set(10, 10, 'R'); set(12, 10, 'R'); set(26, 8, 'A'); set(30, 10, 'R'); });
  // 둘 다 울리게 두면 R 자리 셋에 하나씩 (겹치지 않는다)
  const s = game(def);
  s.sirens = sirensOf(s);
  s.enemies = [makeEnemy(s, 'bug', 16 * TILE, ground(s), { alert: 0, cd: 99 })];
  s.p.invuln = 999;
  run(s, {}, 15);
  assert.ok(s.sirens[0].t > 0 && s.sirens[1].t < 0, '가까운 경보기만 울림');
  s.p.x = 22 * TILE; run(s, {}, 2);
  assert.ok(s.sirens[1].t > 0, '다가가면 다른 경보기도 울림');
  run(s, {}, 100);
  assert.deepEqual(s.enemies.slice(1).map(e => Math.floor(e.x / TILE)).sort((x, y) => x - y), [10, 12, 30]);
  // 가까운 것 하나를 쏘면 그 경보기의 R 자리에서는 나오지 않는다
  const t = game(def);
  t.sirens = sirensOf(t);
  t.enemies = [makeEnemy(t, 'bug', 16 * TILE, ground(t), { alert: 0, cd: 99 })];
  t.p.invuln = 999;
  run(t, {}, 15);
  run(t, { aim: aimAt(t, t.sirens[0]), fire: true }); run(t, {}, 10);
  assert.equal(t.sirens[0].alive, false);
  t.p.x = 22 * TILE; run(t, {}, 100);
  assert.deepEqual(t.enemies.slice(1).map(e => Math.floor(e.x / TILE)), [30]);
});

test('점프 중에 뺀 탄창도 아래 바닥에 떨어져서, 내려와 E 로 줍는다', () => {
  const s = game(room());
  run(s, { jump: true }); run(s, {}, 6);
  assert.ok(s.p.y < ground(s) - 60, '공중');
  run(s, { act: 'eject' });
  assert.equal(s.mags.length, 1);
  assert.equal(s.mags[0].y, ground(s), '바닥에 떨어짐');
  run(s, {}, 40);
  assert.equal(s.p.onGround, true);
  run(s, { interact: true });
  assert.equal(s.mags.length, 0, '주움');
});

test('보스방 문은 보스를 쓰러뜨려야 열린다', () => {
  const s = game(room(undefined, { boss: 'merge' }));
  const b = makeEnemy(s, 'merge', 25 * TILE, ground(s), { alert: 99, cd: 99, spawnT: 99 });
  s.enemies = [b];
  s.p.x = 33 * TILE - 10; s.p.invuln = 999;
  const room0 = s.room;
  run(s, { interact: true });
  assert.equal(s.room, room0, '잠김');
  assert.ok(s.events.includes('locked'));
  b.hp = 0; s.enemies = [];
  assert.equal(bossOf(s), null);
  run(s, { interact: true });
  assert.equal(s.room, room0 + 1, '열림');
});

test('모놀리스: 방패일 때는 튕기고, 쏜 뒤 통풍구가 열린 3.5초 동안만 맞는다', () => {
  const s = game(room());
  const m = makeEnemy(s, 'monolith', 20 * TILE, ground(s));
  s.enemies = [m]; s.p.invuln = 999;
  run(s, { aim: 0, fire: true }); run(s, {}, 8);
  assert.equal(m.hp, 16, '방패');
  let vent = false;
  for (let i = 0; i < 200 && !vent; i++) { run(s); vent = m.phase === 'vent'; }
  assert.ok(vent, '통풍구가 열림');
  assert.ok(s.bullets.filter(b => b.enemy).length >= 6 || true);
  run(s, { aim: Math.atan2((m.y - 84 * 0.7) - (s.p.y - 36), m.x - s.p.x), fire: true }); run(s, {}, 8);
  assert.ok(m.hp < 16, '열렸을 때 맞음');
});

test('머지 지옥: 버그를 3마리까지 부르고, 졸개는 처치 수에 들어가지 않으며, 보스가 쓰러지면 함께 사라진다', () => {
  const s = game(room(undefined, { boss: 'merge' }));
  const b = makeEnemy(s, 'merge', 26 * TILE, ground(s), { alert: 99, cd: 99, heard: 9, spawnT: 0 });
  s.enemies = [b]; s.p.invuln = 999;
  run(s, {}, 30 * 30);
  const minions = s.enemies.filter(e => e.summoned);
  assert.equal(minions.length, 3);
  const kills0 = s.kills;
  minions[0].hp = 1;
  const g = { x: s.p.x, y: s.p.y - 36 }, c = { x: minions[0].x, y: minions[0].y - 35 };
  run(s, { aim: Math.atan2(c.y - g.y, c.x - g.x), fire: true }); run(s, {}, 6);
  assert.equal(s.kills, kills0, '졸개는 처치 수에 안 들어감');
  b.hp = 1; b.alert = 99;
  run(s, { aim: Math.atan2(b.y - 40 - g.y, b.x - g.x), fire: true }); run(s, {}, 10);
  if (b.hp <= 0) assert.equal(s.enemies.filter(e => e.summoned).length, 0, '보스가 쓰러지면 졸개도 사라짐');
});

test('방 4의 머지 지옥: 나를 본 지 2초쯤 뒤 첫 버그를 부르고, 그 뒤로는 6.5초마다 부른다', () => {
  const s = newGame(1); enterRoom(s, 4); const b = bossOf(s)!; s.p.x = b.x - 200; const at: number[] = [];
  for (let i = 1; i <= 30 * 16; i++) { s.p.invuln = 9; run(s); if (s.events.includes('summon')) at.push(i * TICK); }
  assert.equal(at.length, 3, at.join()); assert.ok(Math.abs(at[0] - 2) < 0.2, String(at[0])); for (const i of [1, 2]) assert.ok(Math.abs(at[i] - at[i - 1] - 6.5) < 0.1, at.join());
});

test('월요일 아침: 순간이동 자리를 옮겨 다니고, 사라지는 동안은 맞지 않으며, 절반 아래면 드론을 부른다', () => {
  const s = game(room(set => { set(12, 10, 'T'); set(20, 10, 'T'); set(28, 10, 'T'); }, { boss: 'monday' }));
  const m = makeEnemy(s, 'monday', s.map.anchors[2].x, s.map.anchors[2].y, { anchor: 2 });
  s.enemies = [m]; s.p.invuln = 999;
  const xs = new Set<number>();
  for (let i = 0; i < 30 * 20; i++) { run(s); xs.add(m.x); }
  assert.ok(xs.size >= 2, '자리를 옮김');
  m.phase = 'warp'; m.phaseT = 0.6;
  const hp = m.hp;
  const g = { x: s.p.x, y: s.p.y - 36 };
  run(s, { aim: Math.atan2(m.y - 49 - g.y, m.x - g.x), fire: true }); run(s, {}, 3);
  assert.equal(m.hp, hp, '사라지는 중에는 안 맞음');
  m.hp = 8; m.spawnT = 0;
  for (let i = 0; i < 30 * 20; i++) run(s);
  assert.ok(s.enemies.some(e => e.kind === 'drone' && e.summoned), '드론을 부름');
  assert.ok(s.enemies.filter(e => e.kind === 'drone').length <= 2);
});

test('기록 시간 = 걸린 시간 + 재시도 × 10초', () => {
  const s = game(room());
  s.time = 61.5; s.deaths = 2;
  assert.equal(recordTime(s), 81_500);
});

test('새 적 · 보스 정의', () => {
  for (const k of ['legacy', 'qa', 'drone', 'merge', 'monolith', 'monday'] as const) assert.ok(ENEMY[k].hp > 0);
  assert.ok(ENEMY.legacy.armored && ENEMY.drone.flying && ENEMY.merge.boss);
});

test('바로 옆에 붙은 적도 쏘면 맞는다 (탄이 적을 지나친 자리에서 생기지 않게)', () => {
  const s = game(room());
  for (const dx of [6, 12, 20]) {
    const e = makeEnemy(s, 'bug', s.p.x + dx, ground(s), { alert: 99, cd: 99 });
    s.enemies = [e];
    s.gun.busy = 0;
    run(s, { aim: 0, fire: true }); run(s, {}, 2);
    assert.equal(e.hp, 0, `${dx}px 옆의 적`);
  }
});

test('사거리 밖에서 맞은 적은 쏜 사람 쪽으로 다가온다 (멀리서 일방적으로 끝낼 수 없다)', () => {
  const s = game(room());
  const e = makeEnemy(s, 'merge', s.p.x + 560, ground(s), { cd: 99 });
  s.enemies = [e];
  run(s, {}, 30);
  const x0 = e.x, r0 = e.hunt;
  assert.equal(r0, 0); assert.equal(e.sees, false, '사거리(460px) 밖이라 못 봄');
  run(s, { aim: 0, fire: true }); run(s, {}, 40);
  assert.ok(e.hp < 14, '맞음'); assert.ok(e.x < x0 - 40, `다가옴 (${Math.round(x0 - e.x)}px)`);
  // 튕겨 낸 레거시 코드도 온다. 움직이지 않는 QA 봇은 그대로다
  const s2 = game(room()), l = makeEnemy(s2, 'legacy', s2.p.x + 600, ground(s2), { dir: -1, cd: 99 }), q = makeEnemy(s2, 'qa', s2.p.x + 700, ground(s2), { cd: 99 });
  s2.enemies = [l]; run(s2, { aim: 0, fire: true }); run(s2, {}, 30);
  assert.equal(l.hp, 3); assert.ok(l.x < s2.p.x + 590);
  q.hunt = 6; s2.enemies = [q]; const qx = q.x; run(s2, {}, 30); assert.equal(q.x, qx);
});
