// 이름 없이 세기: 무엇을 · 언제 보내고, 언제 보내지 않는가 (docs/design/trail-0.9.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOMS } from '../shared/level.ts';
import { APP_VERSION } from '../shared/releases.ts';
import { inputsOf, REPLAY_VERSION, type ReplayLog } from '../shared/replay.ts';
import { NO_INPUT } from '../shared/runner.ts';
import { AT, readTrail, type Trail } from '../shared/trail.ts';
import { readSaved, resume, Session, type Mark } from './session.ts';
import { DEFAULTS, parseSettings, storeSettings } from './settings.ts';
import { COUNT } from './story/data-text.ts';

// ---------- 브라우저 흉내 ----------
const box = new Map<string, string>(); let full = false, blocked = false;
const nav: { globalPrivacyControl?: boolean; doNotTrack?: string | null; webdriver?: boolean } = {}; let onStorage: (e: { key: string | null }) => void = () => {};
interface Req { url: string; init: RequestInit; t: Trail; answer(status: number, type?: string): Promise<void>; fail(): Promise<void> }
// 답을 주지 않은 자국의 75초짜리 타이머가 시험을 붙들지 않게
const later = globalThis.setTimeout; globalThis.setTimeout = ((f: () => void, ms?: number) => { const t = later(f, ms); if (ms! > 60_000) t.unref(); return t; }) as typeof setTimeout;
let sent: Req[] = []; const settle = () => new Promise<void>(f => setTimeout(f, 0));
Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() {
  if (blocked) throw new Error('막힘'); return { getItem: (k: string) => box.get(k) ?? null, removeItem: (k: string) => void box.delete(k), setItem: (k: string, v: string) => { if (full) throw new Error('꽉 참'); box.set(k, String(v)); } };
} });
Object.defineProperty(globalThis, 'addEventListener', { configurable: true, value: (k: string, f: typeof onStorage) => { if (k === 'storage') onStorage = f; } });
globalThis.fetch = ((url: string, init: RequestInit) => new Promise((ok, no) => {
  init.signal!.addEventListener('abort', () => no(new Error('그만둠')));
  sent.push({ url, init, t: JSON.parse(init.body as string) as Trail, answer: (s, type = 'application/json') => { ok({ status: s, ok: s >= 200 && s < 300, headers: { get: () => type } }); return settle(); }, fail: () => { no(new Error('닿지 않음')); return settle(); } });
})) as unknown as typeof fetch;
type T = typeof import('./ui/trail.ts'); let n = 0;
/** 새로 연 화면 (모듈 안의 상태까지 처음부터). keep 이 아니면 처음 온 브라우저다 */
async function open(keep = false): Promise<T> { if (!keep) box.clear(); full = blocked = false; for (const k of Object.keys(nav)) delete nav[k as 'webdriver']; sent = []; return await import(`./ui/trail.ts?${++n}`) as T; }
const ats = () => sent.map(r => r.t.at), start = (T: T, token: string | null = 'x.y', at = Date.now()) => new Session(9, token, at, T.newMark());
const walk = (s: Session, ticks: number) => { for (let i = 0; i < ticks; i++) s.tick(NO_INPUT); return s; };
const WINS = [12, 101, 202, 303].map(k => JSON.parse(readFileSync(new URL(`../shared/testdata/win-${k}.json`, import.meta.url), 'utf8')) as { seed: number; log: ReplayLog });

test('한 판의 번호는 하나: 시작 → 연습 → 첫 장면 → 첫 방. 첫 방에 들지 않은 번호는 다음 시작이 이어 쓰고, 들고 나면 새로 뽑는다', async () => {
  let T = await open(); T.stepped(AT.pressed); await sent[0].answer(204); T.stepped(AT.practice); await sent[1].answer(204); T.stepped(AT.intro); await sent[2].answer(204); const id = sent[0].t.id;
  assert.deepEqual(ats(), [-3, -2, -1]); assert.ok(sent.every(r => r.t.id === id && r.t.first && !r.t.rec && r.t.ticks === 0 && r.t.rooms.length === 0)); assert.match(id, /^[\w-]{16}$/);
  T = await open(true); T.stepped(AT.pressed); assert.equal(sent[0].t.id, id); await sent[0].answer(204); // 첫 장면에서 새로고침하고 다시 시작
  const s = start(T); T.trace(s); assert.equal(sent[1].t.id, id); assert.deepEqual([sent[1].t.at, sent[1].t.rec, sent[1].t.rooms], [0, true, [[0, 0, 0]]]); await sent[1].answer(204);
  T.trace(s); T.stepped(AT.pressed); assert.equal(sent.length, 3); assert.notEqual(sent[2].t.id, id); assert.equal(sent[2].t.first, false); assert.equal(s.mark!.first, true); // 달라진 것이 없으면 보내지 않는다. 하던 판의 first 는 시작하기 전의 값
});

test('보내는 것은 정해진 것뿐: 서버의 검사를 지나고, 토큰 · 시드 · 열쇠 · 이름의 머리글이 없다', async () => {
  const T = await open(); box.set('hr-player', 'P'.repeat(22)); box.set('hr-name', '{"name":"푸딩"}'); T.trace(walk(start(T, 'secret.token'), 95)); const { url, init, t } = sent[0];
  assert.equal(url, '/api/run/trail'); assert.equal(init.keepalive, true); assert.deepEqual(init.headers, { 'Content-Type': 'application/json' }); assert.deepEqual(readTrail(t), t);
  assert.deepEqual(Object.keys(t).sort(), ['app', 'at', 'first', 'id', 'rec', 'rooms', 'ticks', 'v']); assert.deepEqual([t.v, t.app, t.ticks, t.rooms], [REPLAY_VERSION, APP_VERSION, 95, [[3, 0, 0]]]);
  assert.doesNotMatch(init.body as string, /secret|token|seed|PPP|푸딩|shots|rounds|mag/);
});

test('끝까지 깬 네 판: 방마다의 틱의 합이 판의 틱과 같고, 자국은 서버의 검사를 지난다', async () => {
  for (const w of WINS) {
    const T = await open(), s = new Session(w.seed, 'x.y', 1000, T.newMark()); let picks = 0; for (const i of inputsOf(w.log)) { s.tick(i); picks += (s.runner.state.events as string[]).filter(e => e === 'pickup').length; if (s.won) break; }
    assert.ok(s.won); assert.equal(s.rooms.length, ROOMS.length); assert.equal(s.rooms.reduce((a, r) => a + r[0], 0), s.runner.ticks); assert.equal(s.rooms.reduce((a, r) => a + r[1], 0), s.snap.deaths); assert.equal(s.rooms.reduce((a, r) => a + r[2], 0), picks); assert.ok(picks > 0);
    T.trace(s); const t = sent[0].t; assert.equal(t.at, AT.won); assert.deepEqual(readTrail(t), t); assert.ok(Math.abs(t.rooms.reduce((a, r) => a + r[0], 0) - s.runner.ticks / 30) <= ROOMS.length / 2);
    assert.equal(T.played(), true);
    // 가운데에서 저장하고 이어서 해도 같은 자국이다
    const half = new Session(w.seed, 'x.y', 1000, s.mark), all = [...inputsOf(w.log)], cut = all.length >> 1; for (const i of all.slice(0, cut)) half.tick(i);
    const back = resume(readSaved(JSON.stringify(half.save()), 2000)!); assert.deepEqual([back.rooms, back.mark], [half.rooms, half.mark]); for (const i of all.slice(cut)) { if (back.won) break; back.tick(i); } assert.deepEqual(back.rooms, s.rooms);
  }
});

test('끄면 그 자리에서 멈춘다: 날아가던 것도 기다리던 것도 그만두고, 하던 판 · 다음 판의 번호를 지운다. 다시 켜면 다음 새 판부터', async () => {
  const T = await open(); let told = 0; T.onCount(() => told++); T.stepped(AT.intro); assert.ok(box.has('hr-count-next')); const s = walk(start(T), 10); T.trace(s); box.set('hr-run', JSON.stringify(s.save())); assert.ok(JSON.parse(box.get('hr-run')!).count);
  T.setCounting(false); await settle(); assert.equal(told, 1); assert.equal(T.counting(), 'off'); assert.ok(sent[0].init.signal!.aborted); assert.equal(sent.length, 1); assert.ok(!box.has('hr-count-next'));
  const v = readSaved(box.get('hr-run')!, 2000)!; assert.equal(v.count, undefined); assert.deepEqual(resume(v).snap, s.snap); // 이어서 하기는 그대로 된다
  T.trace(walk(s, 30)); T.stepped(AT.pressed); T.resend(v); T.flush(); assert.equal(sent.length, 1); assert.equal(T.newMark(), null); assert.equal(T.opened('play'), undefined); assert.ok(!box.has('hr-count-next'));
  T.setCounting(true); assert.equal(T.counting(), 'on'); T.trace(resume(v)); assert.equal(sent.length, 1); T.stepped(AT.intro); assert.equal(sent.length, 2); assert.notEqual(sent[1].t.id, sent[0].t.id); assert.equal(sent[1].t.first, false);
  onStorage({ key: 'hr-settings' }); assert.equal(told, 2); box.set('hr-count', 'off'); onStorage({ key: 'hr-count' }); assert.equal(told, 3); assert.ok(sent[1].init.signal!.aborted); // 다른 탭에서 껐다
});

test("'처음 값으로' 와 깨진 설정은 꺼 둔 것을 켜지 않는다. 끈 것을 적지 못했으면 이 화면에서라도 세지 않는다", async () => {
  const T = await open(); T.setCounting(false); const s = parseSettings('{'); Object.assign(s, DEFAULTS); storeSettings(s); assert.equal(T.counting(), 'off'); assert.ok(!Object.keys(DEFAULTS).some(k => /count|trail/.test(k)));
  assert.equal((await open(true)).counting(), 'off'); // 다시 열어도 꺼져 있다
  const F = await open(); assert.equal(F.counting(), 'on'); full = true; F.setCounting(false); full = false; assert.equal(F.counting(), 'off'); F.stepped(AT.pressed); assert.equal(sent.length, 0); F.setCounting(true); assert.equal(F.counting(), 'on');
});

test('추적 거부 · 막힌 저장 · 자동으로 움직이는 브라우저는 세지 않는다. 게임 설정으로 덮어 켤 수 없다', async () => {
  const none = (T: T) => { T.stepped(AT.pressed); T.trace(walk(start(T), 3), true); T.flush(); assert.equal(sent.length, 0); for (const k of ['play', 'small', 'nogl'] as const) assert.equal(T.opened(k), undefined); };
  let T = await open(); nav.globalPrivacyControl = true; assert.equal(T.counting(), 'refused'); T.setCounting(true); assert.equal(T.counting(), 'refused'); none(T);
  T = await open(); nav.doNotTrack = '1'; assert.equal(T.counting(), 'refused'); none(T); T = await open(); blocked = true; assert.equal(T.counting(), 'blocked'); none(T); T = await open(); full = true; assert.equal(T.counting(), 'blocked'); none(T);
  T = await open(); nav.webdriver = true; none(T); T = await open(); nav.doNotTrack = null; nav.globalPrivacyControl = false; assert.equal(T.counting(), 'on'); assert.deepEqual([T.opened('play'), T.opened('small')], ['play', 'small']);
});

test('0.8 까지에서 시작한 판은 이어서 해도 세지 않는다. 하루가 지나 토큰이 빠진 판은 센다. 타이틀에서 하던 판의 것을 한 번 더', async () => {
  const T = await open(), old = readSaved(JSON.stringify(walk(new Session(9, 'x.y', 1000), 40).save()), 2000)!; assert.equal(old.count, undefined); T.resend(old); T.trace(walk(resume(old), 5)); assert.equal(sent.length, 0); assert.ok(!('count' in resume(old).save()));
  const mark: Mark = { id: 'A'.repeat(16), first: true }, v = readSaved(JSON.stringify(walk(new Session(9, 'x.y', 1000, mark), 60).save()), 1000 + 30 * 3600e3)!; assert.equal(v.late, true);
  T.resend(v); assert.deepEqual([sent[0].t.id, sent[0].t.first, sent[0].t.rec, sent[0].t.at, sent[0].t.ticks, sent[0].t.rooms], [mark.id, true, false, 0, 60, [[2, 0, 0]]]); await sent[0].answer(204); T.resend(v); T.trace(resume(v)); assert.equal(sent.length, 1);
  for (const count of [1, {}, { ...v.count, id: 1 }, { ...v.count, first: 0 }, { ...v.count, rooms: [] }, { ...v.count, rooms: [[1, 2]] }, { ...v.count, rooms: [[1, -1, 0]] }]) { const r = readSaved(JSON.stringify({ ...v, count }), 2000); assert.ok(r); assert.equal(r.count, undefined); } // 모양이 틀리면 세지 않을 뿐 이어서 하기는 된다
});

test('한 번에 하나만 날리고 가장 새것 하나만 기다린다. 떠날 때는 바로. 바빴거나 닿지 않은 것은 다음에, 우리 서버의 404 면 그만', async () => {
  let T = await open(), s = start(T); T.trace(s); T.trace(walk(s, 30)); T.trace(walk(s, 30)); assert.equal(sent.length, 1); await sent[0].answer(204); assert.equal(sent.length, 2); assert.equal(sent[1].t.ticks, 60); await sent[1].answer(204); assert.equal(sent.length, 2);
  T.trace(walk(s, 30)); T.trace(walk(s, 1)); T.flush(); assert.deepEqual(sent.slice(2).map(r => r.t.ticks), [90, 91]); T.flush(); assert.equal(sent.length, 4); await sent[2].answer(204); await sent[3].answer(204); assert.equal(sent.length, 4);
  T.trace(walk(s, 1)); await sent[4].fail(); assert.equal(sent.length, 5); T.resend(null); assert.equal(sent.length, 6); assert.equal(sent[5].t.ticks, 92); await sent[5].answer(429); T.trace(s); assert.equal(sent.length, 7); await sent[6].answer(400); T.trace(s); assert.equal(sent.length, 7); // 모양이 틀렸다는 답은 다시 보내도 같다
  // 새 판이 앞 판의 마지막 것을 밀어내지 않는다 (처음부터 다시)
  T.trace(walk(s, 1)); T.trace(walk(s, 1)); T.stepped(AT.intro); assert.deepEqual(sent.slice(7).map(r => [r.t.id === s.mark!.id, r.t.ticks]), [[true, 93], [true, 94]]); await sent[7].answer(204); assert.equal(sent.length, 9); await sent[8].answer(204); assert.deepEqual([sent.length, sent[9].t.at], [10, AT.intro]);
  T = await open(); s = start(T); T.trace(s); await sent[0].answer(404); T.trace(walk(s, 30)); T.trace(walk(s, 30), true); T.resend(null); assert.equal(sent.length, 1); T = await open(true); T.stepped(AT.intro); assert.equal(sent.length, 1); // 새로 연 화면은 다시 해 본다
  T = await open(); s = start(T); T.trace(s); await sent[0].answer(404, 'text/html'); T.trace(walk(s, 30)); assert.deepEqual(ats(), [0, 0], '앞단(Render)의 404 에는 멈추지 않는다'); await sent[1].answer(204); T.trace(s); assert.equal(sent.length, 2);
});

test('처음 하는 판인가: 세기 전에 한 판은 게임이 남긴 것으로 안다. 연습과 첫 장면만 본 사람은 처음 온 사람이다', async () => {
  const T = await open(), been = (kv: Record<string, string>) => { box.clear(); for (const [k, v] of Object.entries(kv)) box.set(k, v); return T.played(); };
  for (const kv of [{}, { 'hr-practice-done': '1', 'hr-prologue-seen': '1', 'hr-news-seen': '0.9.0', 'hr-settings': '{}' }, { 'hr-cards-seen': '{' }, { 'hr-cards-seen': '[]' }] as Record<string, string>[]) assert.equal(been(kv), false, JSON.stringify(kv));
  for (const [k, v] of [['hr-guide-learned', '{}'], ['hr-cards-seen', '["act1"]'], ['hr-codex', '[]'], ['hr-run', '{}'], ['hr-cleared', '1'], ['hr-best-record', '700000'], ['hr-played', '1']]) assert.equal(been({ [k]: v }), true, k);
});

test('시작한 지 하루가 지난 판은 켜 둔 창에서 깨도 기록이 남지 않는다: 토큰이 있어도 rec 이 아니다', async () => {
  for (const [hours, rec] of [[23, true], [24.5, false]] as const) { const T = await open(), s = start(T, 'x.y', Date.now() - hours * 3600e3); T.trace(s); assert.equal(sent[0].t.rec, rec, `${hours}시간`); }
});

test('끝까지 깬 자국은 닿을 때까지 적어 둔다: 닿지 않은 채 창을 닫아도 다시 열면 한 번 더 보내고, 끄면 지운다', async () => {
  const w = WINS[0], win = (T: T) => { const s = new Session(w.seed, 'x.y', Date.now(), T.newMark()); for (const i of inputsOf(w.log)) { s.tick(i); if (s.won) break; } return s; };
  let T = await open(); const s = win(T); T.trace(s); assert.equal(sent[0].t.at, AT.won); await sent[0].fail(); const kept = sent[0].t; assert.ok(box.has('hr-count-won'));
  T = await open(true); T.resend(null); assert.deepEqual(sent.map(r => r.t), [kept]); await sent[0].answer(204); assert.ok(!box.has('hr-count-won')); T.resend(null); assert.equal(sent.length, 1);
  // 그사이에 새 판을 하고 있었으면 둘 다 간다. 모양이 틀린 것은 버린다
  T = await open(); T.trace(win(T)); await sent[0].fail(); T = await open(true); const v = readSaved(JSON.stringify(walk(start(T), 9).save()), Date.now())!; T.resend(v); assert.deepEqual(ats(), [AT.won]); await sent[0].answer(204); assert.deepEqual(ats(), [AT.won, 0]);
  // 우리 서버가 받았거나(204) 다시 보내도 같을 거절일 때만 지운다. 앞단이 대신 답한 것과 0.8 로 되돌린 서버의 404 에는 남긴다
  for (const [status, type, keep] of [[200, 'text/html', true], [403, 'text/html', true], [408, 'text/plain', true], [404, 'text/html', true], [404, 'application/json', true], [429, 'application/json', true], [502, 'text/html', true], [400, 'application/json', false], [403, 'application/json', false]] as const) {
    T = await open(); T.trace(win(T)); await sent[0].answer(status, type); assert.equal(box.has('hr-count-won'), keep, `${status} ${type}`); T = await open(true); T.resend(null); assert.equal(sent.length, +keep);
  }
  box.set('hr-count-won', '{"id":1}'); T = await open(true); T.resend(null); assert.equal(sent.length, 0); assert.ok(!box.has('hr-count-won'));
  T = await open(); T.trace(win(T)); await sent[0].fail(); T.setCounting(false); assert.ok(!box.has('hr-count-won')); T.setCounting(true); T.resend(null); assert.equal(sent.length, 1);
});

test('다음 판의 번호는 규칙이 바뀌면 새로 뽑는다: 새 규칙의 첫 판이 옛 규칙의 줄에 세어지지 않는다', async () => {
  const T = await open(); T.stepped(AT.pressed); const id = sent[0].t.id; assert.equal(box.get('hr-count-next'), `${REPLAY_VERSION}.${id}`); assert.equal(T.newMark()!.id, id);
  for (const x of [`${REPLAY_VERSION - 1}.${id}`, id, `${REPLAY_VERSION}.`, '.', '']) { box.set('hr-count-next', x); assert.notEqual(T.newMark()!.id, id, x); assert.match(box.get('hr-count-next')!, new RegExp(`^${REPLAY_VERSION}\\.[\\w-]{16}$`)); }
});

test('첫 방의 한 줄은 처음 세는 판에서 한 번만', async () => {
  const T = await open(); assert.equal(T.firstCount(new Session(1, null)), false); const s = start(T); assert.equal(T.firstCount(s), true); assert.equal(T.firstCount(s), false); T.setCounting(false); T.setCounting(true); assert.equal(T.firstCount(start(T)), false);
});

test('이름 없이 세기의 글: 문서와 같고, 창 · README · 결정 문서가 정말 보내는 것과 하나하나 맞는다', () => {
  const doc = readFileSync(new URL('../../docs/design/story-0.6.md', import.meta.url), 'utf8'), blocks = new Map([...doc.matchAll(/^```text count\.(.+?)\n([\s\S]*?)\n```$/gm)].map(m => [m[1], m[2].split('\n')]));
  assert.deepEqual([...blocks.keys()], Object.keys(COUNT)); for (const [k, o] of Object.entries(COUNT)) assert.deepEqual(Object.entries(o).map(([a, t]) => `${a} | ${t}`), blocks.get(k), k);
  // 보내는 칸이 늘면 이 표에서 타입 오류가 난다: 창의 글 · 문서 · README · 새 소식을 함께 고친다
  const says: Record<keyof Trail, string> = { id: '판마다 새로 뽑은 번호', v: '규칙 번호', app: '게임 버전', first: '처음 하는 판인지', rec: '기록이 남는 판인지', at: '시작 · 연습 · 첫 장면 · 방 · 끝', ticks: '모두 걸린 시간', rooms: '방마다 걸린 시간 · 쓰러진 횟수 · 주운 탄창 수' };
  const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'), tells = /^- 보내는 것: .*$/m.exec(read('README.md'))![0], table = [...read('docs/design/trail-0.9.md').matchAll(/^\| ((?:`\w+`(?: · )?)+) \|/gm)].flatMap(m => m[1].replaceAll('`', '').split(' · '));
  for (const t of Object.values(says)) { assert.ok(COUNT.box.what.includes(t), `창: ${t}`); assert.ok(tells.includes(t), `README: ${t}`); } assert.deepEqual(table.sort(), Object.keys(says).sort()); assert.match(tells, /연 횟수.*창이 좁거나 3D/); assert.match(COUNT.box.opens, /연 횟수.*창이 좁거나 3D/); assert.match(COUNT.box.keep, /날짜/);
  assert.doesNotMatch(Object.values(COUNT).flatMap(o => Object.values(o)).join('\n'), /익명|개인정보|남은 탄|쏜|공식|인증/); // 하는 일만 말한다
  for (const f of ['./ui/countbox.ts', './ui/trail.ts']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /[가-힣]{2}/, f); // 글은 모두 COUNT 에서 온다
});
