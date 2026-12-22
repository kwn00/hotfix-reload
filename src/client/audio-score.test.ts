import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALM_DOWN, Director, MOTIF, STEMS, TRACKS, barNotes, line, midi, type TrackId } from './audio/score.ts';
import { roomMsg, snapshot, type SnapMsg } from '../shared/protocol.ts';
import { enterRoom, newGame } from '../shared/game.ts';
import type { AudioFrame, Mode } from './contracts.ts';

const IDS = Object.keys(TRACKS) as TrackId[];
const all = (id: TrackId, bars: number, level = 3, seed = 9, hp = 1) => Array.from({ length: bars }, (_, n) => barNotes(id, n, { seed, level, hp }));

test('악보: 가락 한 줄은 한 마디(16칸)이고, 박자표도 16칸이다', () => {
  for (const id of IDS) {
    const T = TRACKS[id];
    for (const l of [T.lead, T.alt]) for (const b of l?.bars ?? []) {
      line(b); assert.ok(b.split(/\s+/).reduce((n, t) => n + Number(t.split(':')[1] ?? 1), 0) === 16, `${id}: ${b}`);
    }
    for (const p of [...(T.keys?.comp ?? []), ...(T.bass?.pats ?? []), ...(T.arp?.pats ?? [])]) assert.equal(p.length, 16, `${id}: ${p}`);
    for (const g of [...(T.drums?.grooves ?? []), ...(T.drums?.fills ?? [])]) for (const p of Object.values(g)) assert.equal(p.length, 16, `${id}: ${p}`);
    if (T.lead) assert.equal(T.lead.bars.length % T.chords.length, 0, `${id}: 가락과 화음의 길이`);
  }
});
test('모든 음은 마디 안에 있고 들을 수 있는 높이다', () => {
  for (const id of IDS) for (const [n, bar] of all(id, 40).entries()) for (const q of bar) {
    assert.ok(q.step >= 0 && q.step < 16 && q.len > 0 && q.step + q.len <= 16, `${id} ${n}마디 ${q.stem} ${q.step}+${q.len}`);
    assert.ok(q.vel > 0 && q.vel <= 1.2 && Math.abs(q.pan) <= 1, `${id} ${q.stem} 크기 ${q.vel}`);
    for (const m of q.midi) assert.ok(m >= 24 && m <= 108, `${id} ${q.stem} 음 ${m}`);
    assert.ok(q.drum || q.voice, `${id} ${q.stem}`);
  }
});
test('주제 선율이 타이틀 · 3막 · 마지막 보스 · 엔딩에 다시 나온다', () => {
  const shape = (id: TrackId, bars: number) => {
    const ns = TRACKS[id].lead!.bars.slice(0, bars).flatMap(b => line(b)).map(q => q.midi); return ns.slice(0, 7).map(m => m - ns[0]);
  };
  for (const [id, bars] of [['title', 2], ['act1', 1], ['act3', 1], ['merge', 1], ['monday', 1], ['ending', 1]] as const) assert.deepEqual(shape(id, bars), [...MOTIF], id);
  // 엔딩은 타이틀과 같은 음, 다른 화음 (다장조)
  assert.equal(line(TRACKS.ending.lead!.bars[0])[0].midi, line(TRACKS.title.lead!.bars[0])[0].midi);
  assert.equal(line(TRACKS.ending.lead!.bars.at(-1)!).at(-1)!.midi % 12, midi('C4') % 12, '으뜸음으로 끝난다');
});
test('센 박의 가락은 화음과 부딪히지 않는다 (머지 지옥의 두 번째 가락만 일부러 부딪힌다)', () => {
  for (const id of IDS) for (const bar of all(id, TRACKS[id].chords.length)) {
    const pads = bar.filter(q => q.stem === 'pad');
    for (const q of bar) if (q.stem === 'lead' && q.step % 8 === 0) {
      const under = [...pads].reverse().find(p => p.step <= q.step)!.midi;
      assert.ok(!under.some(m => ((q.midi[0] - m) % 12 + 12) % 12 === 1 && q.len >= 8), `${id}: ${q.midi[0]} / ${under}`);
    }
  }
});
test('되풀이가 티 나지 않는다: 한 바퀴 뒤의 같은 마디가 똑같지 않고, 같은 씨앗이면 언제나 같다', () => {
  for (const id of ['act1', 'act2', 'act3', 'merge', 'monday'] as const) {
    const n = TRACKS[id].chords.length, l = all(id, n * 3), key = (b: ReturnType<typeof barNotes>) => JSON.stringify(b.map(q => [q.stem, q.step, q.midi, q.drum]));
    for (let i = 0; i < n; i++) assert.notEqual(key(l[i]), key(l[i + n]), `${id} ${i}마디`);
    assert.deepEqual(all(id, 4), all(id, 4));
  }
});
test('머지 지옥: 체력이 줄수록 두 가락의 어긋남이 줄어 마지막에는 겹친다', () => {
  const gap = (hp: number) => {
    const b = barNotes('merge', 0, { seed: 1, level: 1, hp }), a = b.filter(q => q.stem === 'lead')[0], c = b.filter(q => q.stem === 'alt')[0];
    return [c.midi[0] - a.midi[0], c.step - a.step];
  };
  assert.deepEqual(gap(1), [1, 2]); assert.deepEqual(gap(0.5), [0, 1]); assert.deepEqual(gap(0.2), [0, 0]);
});
test('월요일 아침: 체력 절반에서 한 음(반음 둘) 올라간다', () => {
  const low = (hp: number) => barNotes('monday', 0, { seed: 1, level: 1, hp }).find(q => q.stem === 'pad')!.midi[0];
  assert.equal(low(0.5) - low(0.6), 2);
});
test('긴장이 오르면 층이 두꺼워지고, 고요에는 타악기가 없다', () => {
  for (const id of ['act1', 'act2', 'act3'] as const) {
    const sum = (l: number) => STEMS.reduce((a, k) => a + TRACKS[id].mix[k][l], 0);
    assert.ok(sum(0) < sum(1) && sum(1) < sum(2) && sum(2) < sum(3), id);
    assert.equal(TRACKS[id].mix.drums[0] + TRACKS[id].mix.hats[0], 0);
  }
});

// ---------- 감독 ----------
function scene(room: number, over: Partial<SnapMsg> = {}, mode: Mode = 'play', dt = 0.1): AudioFrame {
  const s = newGame(3); enterRoom(s, room); return { mode, room: roomMsg(s), s: { ...snapshot(s), ...over }, prev: null, events: [], dt };
}
test('감독: 장면마다 곡을 고른다', () => {
  const d = new Director(), go = (f: AudioFrame) => { const r = d.next(f); return [r.track, r.level]; };
  assert.deepEqual(go({ ...scene(0), mode: 'title', s: null, room: null }), ['title', 1]);
  assert.deepEqual(go(scene(0, {}, 'scene')), ['act1', 0]);
  assert.deepEqual(go(scene(0)), ['act1', 1]);
  assert.deepEqual(go(scene(6)), ['act2', 1]);
  assert.deepEqual(go(scene(11)), ['act3', 1]);
  assert.deepEqual(go(scene(11, {}, 'hold')), ['act3', 0]);
  assert.deepEqual(go(scene(9, {}, 'hold')), ['monolith', 0]);
  assert.deepEqual(go(scene(9)), ['monolith', 1]);
  assert.deepEqual(go(scene(9, {}, 'pause')), ['monolith', 1], '일시정지는 듣던 곡 그대로');
  assert.deepEqual(go(scene(14, { won: true, boss: null }, 'result')), ['ending', 1]);
});
test('감독: 긴장은 바로 오르고, 정상이 4초 이어진 뒤에 내려간다', () => {
  const d = new Director(), lv = (alarm: SnapMsg['alarm']) => d.next(scene(1, { alarm })).level;
  assert.equal(lv('calm'), 1); assert.equal(lv('alarmed'), 3);
  for (let t = 0; t < CALM_DOWN - 0.2; t += 0.1) assert.equal(lv('calm'), 3);
  for (let t = 0; t < 0.4; t += 0.1) lv('calm');
  assert.equal(lv('calm'), 2);
});
test('감독: 보스가 쓰러진 뒤의 음악이 보스마다 다르다', () => {
  const after = (room: number, sec: number) => {
    const d = new Director(); d.next(scene(room)); let r = d.next(scene(room, { boss: null, enemies: [] }));
    for (let t = 0; t < sec; t += 0.1) r = d.next(scene(room, { boss: null, enemies: [] })); return r.track;
  };
  assert.equal(after(4, 0), 'resolve'); assert.equal(after(4, 6), 'act1');
  assert.equal(after(9, 0), null); assert.equal(after(9, 5), 'act2');
  assert.equal(after(14, 0), null); assert.equal(after(14, 9), null, '문까지 걷는 동안은 바람 소리만');
});
