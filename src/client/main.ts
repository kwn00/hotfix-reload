// 화면의 흐름: 타이틀 → (장전 연습) → 프롤로그 → 판 → 막 사이 → 결말 → 장애 보고서.
// 게임은 브라우저에서 돈다(지연 없음). 틱마다의 입력을 기록해 두었다가 판이 끝나면 서버로 보내 확인받는다 (session.ts · ui/verdict.ts).
// 카드 · 멈춤 · 타격 멈춤은 모두 '틱을 늦게 돌리는 것'으로만 만든다. 진짜 판의 시뮬레이션 상태는 화면이 절대 바꾸지 않는다.
import type { SnapMsg } from '../shared/protocol.ts';
import { ENEMY, TICK, TILE } from '../shared/game.ts';
import type { Mode, Shot, UiSound } from './contracts.ts';
import { audio } from './audio/index.ts';
import { Guide } from './guide.ts';
import { fmtRecord } from './format.ts';
import { PREVENT } from './keys.ts';
import { hasNews, openNews } from './news.ts';
import { Practice } from './practice.ts';
import { GunRig } from './rig.ts';
import { Scene3D } from './scene.ts';
import { readSaved, Session, type SavedRun } from './session.ts';
import { AutoQuality, loadSettings, storeSettings, volumesOf, type Settings } from './settings.ts';
import {
  ACT_CARD, BOSS_CARD, ClockMarks, COOKIES, deathText, Director, ending, interlude, PROLOGUE, PROLOGUE_AGAIN, PRO_WAIT, realShort, restartPercent, ROOM_INFO, RoomClock, Stage,
  wallClock
} from './story/index.ts';
import { Backdrop } from './ui/backdrop.ts';
import { openBoard, type BoardView } from './ui/board.ts';
import { aimAngle, bringBack, Ticket } from './ui/boot.ts';
import { Cards } from './ui/cards.ts';
import { openCodex, openControls } from './ui/codexview.ts';
import { Console } from './ui/console.ts';
import { ask } from './ui/dialog.ts';
import { $, beep, cls, show, text } from './ui/dom.ts';
import { Culprit, newLines, quiet } from './ui/feed.ts';
import { Hud } from './ui/hud.ts';
import { HOLD, Input } from './ui/input.ts';
import { serverUp, wake, type Start } from './ui/net.ts';
import { openPause } from './ui/pause.ts';
import { applyScale, dotOf, scaleOf } from './ui/px.ts';
import * as ranks from './ui/ranks.ts';
import { Result, type Shown } from './ui/result.ts';
import { SceneView } from './ui/sceneview.ts';
import { openSettings } from './ui/settingsview.ts';
import { openSign } from './ui/signbox.ts';
import { installCursors } from './ui/sprites.ts';
import { bestBefore, claimRun, get, getJson, K, NameSet, ownsRun, pendings, set } from './ui/store.ts';
import { Title, type TitleState } from './ui/title.ts';
import { lastReport, lateText, leaving, placeText, sending, sendLeft, Verdict, type Filed } from './ui/verdict.ts';
import { Wait } from './ui/wait.ts';
import { World } from './ui/world.ts';

/** 개발 모드의 시험용 표시: 이야기 · 카드 없이 바로 판으로 들어간다 */
const FAST = import.meta.env.DEV && get(K.skip) === '1';
const cv = $<HTMLCanvasElement>('c'), rigCv = $<HTMLCanvasElement>('rig'), band = $('letterbox'), layer = $('ui'), live = $('live'), cross = $('crosshair');
const settings = loadSettings(), auto = new AutoQuality(), input = new Input(settings);
/** 3D 화면을 켤 수 없으면(하드웨어 가속 끔 · 막힌 드라이버) 빈 화면 대신 까닭을 보여 주고 멈춘다 */
function open3d() { try { return { scene: new Scene3D(cv), rig: new GunRig(rigCv) }; } catch (e) { show($('nogl'), true); throw e; } }
const { scene, rig } = open3d(), backdrop = new Backdrop(scene);
const met = new NameSet(K.codex), cardsSeen = new NameSet(K.cards);
const hud = new Hud(layer), chat = new Console(layer), world = new World(layer), cards = new Cards(layer), view = new SceneView(document.body), wait = new Wait(document.body);
const roomClock = new RoomClock(scene.scene), guide = new Guide(), culprit = new Culprit(); guide.done = getJson(K.learned, {}, x => typeof x === 'object' && x !== null);
const director = new Director(l => { chat.chat(l); say(`${l.text}`); }, id => met.add(id), { getItem: get, setItem: (k, v) => { set(k, v); } });

// ---------- 상태 ----------
let mode: Mode = 'title', run: Session | null = null, prac: Practice | null = null, verdict: Filed | null = null, attempt = 0, marks = new ClockMarks();
/** 틱을 멈추고 카드를 보여 주는 중. min 이 지나면 키를 받고(needInput) 또는 저절로(auto) 풀린다. closing = 카드를 걷고 카메라가 돌아오는 중 */
interface Hold { kind: 'room' | 'act' | 'boss' | 'respawn' | 'ready'; t: number; min: number; auto: boolean; closing: number; seen: boolean }
let hold: Hold | null = null, paused: { from: Mode; dlg: ReturnType<typeof openPause> } | null = null, stop = 0, acc = 0, sceneDone: (() => void) | null = null;
/** 이번 프레임까지 쌓인 사건 · 화염 · 맞은 자리 (틱 여러 번에 걸친 것) */
let events: string[] = [], flashes: SnapMsg['flashes'] = [], impacts: SnapMsg['impacts'] = [];
const sim = (): Session | Practice | null => prac ?? run;
const aim = (s: Session | Practice) => aimAngle(s.runner.state.p, input.mouse, scene, cv);
const say = (t: string) => text(live, t);
const motionOff = () => settings.motion === 'on' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);

function go(m: Mode) {
  const full = (x: Mode) => x === 'title' || x === 'result', was = mode; mode = m; document.body.dataset.mode = m;
  if (full(m) !== full(was) || m === 'scene' || was === 'scene') resize();
}
function apply(s: Settings, k?: keyof Settings) {
  storeSettings(s); audio.volumes(volumesOf(s)); scene.shakeScale = motionOff() ? 0 : s.shake / 100; scene.calm = s.calm;
  if (!k || k === 'quality' || k === 'v') scene.setQuality(s.quality === 'auto' ? auto.level : s.quality);
  document.body.dataset.cross = String(s.cross); cls(document.body, 'still', motionOff()); cls(document.body, 'softflash', s.calm); director.setEnabled(s.story);
  title.setStory(s.story);
  if (k === 'story' && !s.story) chat.clear();
}

// ---------- 크기 ----------
const slotBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#slots button'));
function resize() {
  const dot = dotOf(scaleOf(innerWidth, innerHeight), devicePixelRatio); applyScale(innerWidth, innerHeight, devicePixelRatio); installCursors(dot);
  // 총 · 칸 · 글은 16:9 안에 모은다 (넓은 화면에서 양 끝으로 흩어지지 않게)
  const side = Math.max(0, Math.round((innerWidth - innerHeight * 16 / 9) / 2)); document.documentElement.style.setProperty('--side', `${side}px`);
  title.resize(innerWidth, innerHeight, dot, side);
  scene.resize(cv.clientWidth, cv.clientHeight); rig.resize(rigCv.clientWidth, rigCv.clientHeight, band.clientHeight);
  slotBtns.forEach((b, i) => { const p = i < 4 ? rig.layout.slots[i] : rig.layout.grip; b.style.left = `${p.x}px`; });
  const [, , c, d] = rig.layout.slots, l = side + d.x + (d.x - c.x), r = side + rig.layout.grip.x - (d.x - c.x) * 0.7; chat.layout(l, r); hud.layout(l, r);
}

// ---------- 타이틀 ----------
const saved = (): SavedRun | null => readSaved(get(K.run), Date.now());
const title = new Title({
  start: () => fresh(offer),
  resume: () => { const s = saved(); if (s) void resumeRun(s); else toTitle(); },
  practice: () => startPractice('title'), board: () => openRanks('top'), codex: () => openCodex(met), settings: () => openSettings(settings, apply), news: () => openNews(() => title.refresh(titleState())),
  story: () => { settings.story = !settings.story; apply(settings, 'story'); },
  replay: () => play(PROLOGUE, () => toTitle()),
  retry: () => { title.say(''); void sendRest(false); },
  // 아직 확인받는 중이면 살아 있는 것을 편다 (답이 오면 그 자리에서 바뀐다)
  last: () => { const v = sending() && verdict ? verdict : lastReport(); if (v) { title.close(); openReport(v, true); } },
});
document.body.append(title.root);
const titleState = (): TitleState => ({
  saved: saved(), pending: sending() || leaving() ? 'sending' : pendings().length ? 'waiting' : 'no', news: hasNews(), replay: !!get(K.story) && PROLOGUE.length > 0
});
function toTitle() { roomClock.hide(); run = null; prac = null; hold = null; scene.shot = null; backdrop.open('23:46'); go('title'); title.open(titleState()); if (missed) title.say(lateText(missed)); missed = null; void serverUp().then(catchUp); }
/** 남은 것을 올리는 사이에 온, 방금 나온 판의 답: 다 끝난 뒤 한 번만 말한다 */
let held = '';
/** 서버에 저장되지 않은 기록을 하나씩 다시 올린다. 저절로(auto) 하는 것은 타이틀에서만: 판을 하는 중에는 건드리지 않는다 */
async function sendRest(auto: boolean) {
  const t = await sendLeft(auto, () => answered()) || held; held = ''; if (t) table?.reload(); if (mode === 'title') { title.refresh(titleState()); title.answer(t, !auto); } if (await serverUp()) title.setServer('ready'); // 처음에 닿지 않던 서버가 대답했다
}
const catchUp = (up: boolean) => { if (up && mode === 'title') void sendRest(true); };
/** 서버를 깨운다: 화면이 뜰 때, 그리고 완주가 가까워질 때(3막 · 마지막 보스방). 끝낸 판을 자고 있는 서버에 올리지 않게 */
const wakeUp = () => void wake(s => title.setServer(s)).then(catchUp);

// ---------- 판 시작 ----------
/** 새 판을 열기 전에: 하던 판이 있으면 지워도 되는지 먼저 묻는다 */
function fresh(open: () => void, cancel?: () => void) {
  const s = saved(); if (!s) { open(); return; }
  ask('하던 판이 있어요', [`${s.room} · ${fmtRecord(s.record)}`, '새로 시작하면 하던 판은 지워져요.'], [
    // 이 창을 띄워 둔 사이에 다른 탭이 더 나아갔을 수 있다: 누른 때의 것을 다시 읽는다 (옛것으로 이어서 하면 그사이의 진행과 벌점이 지워진다)
    { label: '이어서 하기', on: () => { if (mode !== 'title') toTitle(); const now = saved(); if (now) void resumeRun(now); }, go: true }, { label: '새로 시작', on: open },
  ], cancel);
}
/** 처음 온 사람에게는 장전 연습을 한 번 권한다 */
function offer() {
  if (FAST || get(K.practice)) { begin(); return; }
  set(K.practice, '0');
  ask('총은 직접 장전해요', ['탄창을 빼고, 쥐고, 꽂고, 슬라이드를 당겨요.', '1분만 연습해 볼까요? 언제든 건너뛸 수 있어요.'], [
    { label: '연습하기', on: () => startPractice('run'), go: true }, { label: '바로 시작', on: begin },
  ]);
}
/** 시작: 토큰을 청해 두고 프롤로그를 보여 준 뒤 판을 연다 */
function begin() {
  ticket?.drop(); title.busy(true); run = null; set(K.run, null); const t = ticket = new Ticket();
  const ready = (s: Start) => {
    wait.close(); if (s.kind !== 'old') { launch(s.kind === 'ok' ? new Session(s.seed, s.token, s.at) : new Session(Math.floor(Math.random() * 2 ** 31), null)); return; }
    toTitle(); ask('새 버전이 나왔어요', ['새로고침하면 바로 할 수 있어요.'], [{ label: '새로고침', on: () => location.reload(), go: true }]);
  };
  // 한 번 끝까지 깬 사람에게는 한 장만, 처음 온 사람에게는 일곱 장. 네 번째 장(배포 99%)에서 서버를 기다린다
  const shots = FAST || !settings.story ? [] : get(K.cleared) ? PROLOGUE_AGAIN : get(K.story) ? [] : PROLOGUE;
  stage.gate = shots.length ? 'pro.4' : null; t.then(() => stage.open());
  play(shots, () => {
    if (shots.length) set(K.story, '1');
    if (!t.ready) wait.open(() => t.giveUp(), () => { t.drop(); wait.close(); toTitle(); });
    t.then(ready);
  });
}
let ticket: Ticket | null = null, stuckT = 0;
async function resumeRun(v: SavedRun) {
  title.busy(true); claimRun(); // 되살리는 동안 다른 탭이 이 판을 더 나아가게 두지 않는다
  const back = await bringBack(v, n => title.say(`하던 자리로 돌아가는 중… ${n}%`));
  if (!title.isOpen) return; // 되돌아오는 동안 다른 것을 골랐다
  marks = back.marks; launch(back.run, v);
}
function launch(s: Session, from?: SavedRun) {
  title.close(); prac = null; run = s; attempt = 0; missed = null; if (!from) marks = new ClockMarks(); clearFrame(); chat.clear(); guide.reset(); culprit.reset();
  director.reset(s.room.room);
  if (!s.token) chat.log(from?.late ? '시작한 지 하루가 지났어요. 기록 없이 이어서 해요' : from ? '이 판은 기록이 남지 않아요' : '서버 없이 시작했어요. 이번 판은 기록이 남지 않아요');
  claimRun(); save(); enter();
}
/** 하던 판을 적어 둔다. 다른 탭이 이어서 하고 있는 판은 건드리지 않는다 */
const save = () => { if (run && !run.won && !run.snap.won && ownsRun()) set(K.run, JSON.stringify(run.save())); };
/** 다른 탭이 이 판을 이어서 하거나 새 판을 열었다: 이 탭의 판은 그만둔다 */
function yieldRun() {
  sceneDone = null; stage.skip(); paused?.dlg.leave(); paused = null; document.querySelectorAll('dialog').forEach(d => d.close()); cards.hide(); chat.clear();
  toTitle(); title.say('다른 탭에서 하고 있어요. 여기서 이어서 하면 그 탭은 멈춰요');
}
for (const k of ['storage', 'focus', 'pageshow'] as const) addEventListener(k, () => {
  if (run && !run.won && !ownsRun()) yieldRun(); else if (k === 'storage' && mode === 'title') title.refresh(titleState());
});
/** 쌓인 것을 비운다. all 이 아니면 누르고 있는 키는 그대로 둔다 (걷던 채로 문을 지나거나 되살아나면 이어서 걷는다) */
function clearFrame(all = true) { events = []; flashes = []; impacts = []; acc = 0; stop = 0; input.clear(all); }

// ---------- 방 ----------
/** 진짜 시각의 시 · 분 */
const hhmm = (record: number) => realShort(record).split(' ')[1];
/** 방에 들어왔다: 무대를 세우고 카드를 보여 준다 */
function enter() {
  const s = run!, r = s.room; scene.shot = null; scene.setRoom(r); rig.reset(); world.reset(); guide.reset(); culprit.reset();
  clearFrame(false); attempt = 0; go('play'); director.enter(r.room, 0);
  if (s.token && ((r.act === 3 && r.intro) || r.room === r.rooms - 1)) wakeUp();
  if (FAST) return;
  const kind = r.boss && s.snap.boss ? 'boss' : r.intro ? 'act' : 'room', id = kind === 'boss' ? r.boss! : `act${r.act}`, seen = kind === 'room' || !cardsSeen.add(id);
  const c = kind === 'boss' ? BOSS_CARD[r.boss!] : kind === 'act' ? ACT_CARD[r.act as 1 | 2 | 3] : {
    over: `벽시계 ${wallClock(s.snap, r.room, marks).text}`, title: r.name, sub: ROOM_INFO[r.room]?.goal ?? ''
  };
  hold = { kind, t: 0, min: kind === 'room' ? 0.6 : seen ? 0.7 : 1.6, auto: false, closing: 0, seen }; cards.open(kind, c); say(`${c.title}. ${c.sub}`); go('hold');
}
function release() { if (!hold || hold.closing) return; hold.closing = 0.001; cards.close(); scene.shot = null; input.clear(false); }
function holdFrame(dt: number) {
  const h = hold!; h.t += dt;
  if (h.closing) { h.closing += dt; if (h.closing > (h.kind === 'boss' ? 0.4 : 0.12)) { hold = null; if (h.kind !== 'ready') acc = 0; go(prac ? 'practice' : 'play'); } return; }
  // 보스: 카메라가 천천히 보스에게 갔다가, 누르면 돌아온다
  const b = h.kind === 'boss' ? run!.snap.enemies.find(e => ENEMY[e.kind].boss) : null; if (b && h.t > 0.12) scene.shot = { x: b.x, y: b.y - ENEMY[b.kind].h * 0.6, zoom: 1.5 };
  cards.frame(dt, !h.auto && h.t > h.min); if (h.auto && h.t > h.min) release();
}
/** 보스의 마지막 말을 다 듣기 전에 방을 나섰으면, 나서던 자리(문 앞)를 무대로 한 컷에 담아 다음 장면 앞에 붙인다 */
function lastWords(was: SnapMsg): Shot[] {
  const lines = director.leftover(), x = was.p.x / TILE - 0.5, row = Math.round(was.p.y / TILE) - 1;
  return lines.length ? [{ room: was.room, lights: was.lights, hero: { x, row, face: was.p.face }, cam: { x, row: row - 2, zoom: 1.7 }, time: 1.5, lines }] : [];
}
/** 방을 나가거나 끝까지 깬 뒤의 장면 */
function story(was: SnapMsg, shots: Shot[], done: () => void) {
  const all = [...lastWords(was), ...shots]; for (const s of shots) director.saw(s.id); play(settings.story && !FAST ? all : [], done);
}
function nextRoom(was: SnapMsg) { clearFrame(false); save(); story(was, interlude(was.room, run!.splits[was.room] ?? 0) ?? [], enter); }
function won() {
  if (!ownsRun()) { yieldRun(); return; }
  clearFrame(); const v = verdict = new Verdict(run!, marks, answered); story(run!.snap, ending(v.sum).shots, () => openReport(v));
}

// ---------- 이야기 장면 ----------
const stage = new Stage(scene, {
  line: l => { view.line(l); if (l) say(l.text); }, shot: (s, i, n) => view.shot(s, i, n),
  end: () => { const f = sceneDone; sceneDone = null; view.close(); scene.shot = null; f?.(); },
});
function play(shots: Shot[], done: () => void) { title.close(); if (!shots.length) { done(); return; } sceneDone = done; roomClock.hide(); chat.clear(); go('scene'); view.open(); stage.play(shots); }
view.skip.addEventListener('click', () => { beep.play('back'); stage.skip(); });
const nextLine = () => { if (view.finish()) { beep.play('tick'); stage.next(); } };

// ---------- 결과 ----------
/** 보고서 뒤의 옥상: 전광판에 되돌린 시각을 띄운다 */
const roof = () => { roomClock.hide(); backdrop.open(hhmm(verdict!.sum.record)); };
const extra = (v: Filed): Shown => ({ rank: v.rank, naming: v.naming, mine: ranks.myName(), best: v.before, cookie: !!get(K.cookie) && COOKIES.length > 0, why: v.why, newBest: v.newBest, canRetry: v.canRetry });
/** 보고서를 편다: 방금 끝난 판, 또는 타이틀에서 다시 보는 지난 판(again) */
function openReport(v: Filed, again = false) {
  verdict = v; missed = null; roof(); go('result'); result.open(v.sum, v.report(), v.verify, extra(v), again); told = placeText(v.rank.me, v.sum.record); say(`장애 보고서. 복구 시간 ${fmtRecord(v.sum.record)}.${told}`);
}
/** 순위가 나왔다: 한 번만 소리 내고 읽어 준다 (이름만 바뀐 것은 다시 읽지 않는다) */
let told = '';
function tell(v: Filed) { const t = placeText(v.rank.me, v.sum.record); if (!t || t === told) return; told = t; beep.play('card'); say(t.trim()); }
/** 보고서를 닫고 쿠키를 보는 사이에 온 답: 타이틀에 닿으면 말한다. 다음 판을 시작하면 잊는다 */
let missed: Verdict | null = null;
/** 서버의 답이 왔다: 지금 보이는 화면에 반영한다 (쿠키 장면을 보는 중이면 보고서로 돌아올 때) */
function answered(late?: Verdict) {
  if (late) table?.reload();
  const v = verdict; if (result.isOpen && v) { result.update(v.sum, v.report(), v.verify, extra(v)); tell(v); missed = null; return; } if (mode !== 'title') { if (late && mode === 'scene') missed = late; return; }
  title.refresh(titleState()); const t = late && lateText(late); if (t) { if (leaving()) held = t; else title.answer(t, false); }
}
/** 복구 순위 창. 떠 있는 동안 기록이 확인되면 그 자리에서 새로 가져온다 */
let table: BoardView | null = null;
function openRanks(focus: 'top' | 'me', closed?: () => void) {
  table = openBoard({ focus, cleared: !!get(K.cleared), get old() { return bestBefore(); }, get unsaved() { return pendings().length > 0; }, onName: () => answered(), onClose: () => { table = null; closed?.(); } }, ranks);
}
/** 이름 창은 저절로 뜨지 않는다: 순위 상자와 순위 창(ui/board.ts)의 단추로만 연다 */
const openName = () => { openSign({ mine: ranks.myName(), me: verdict!.rank.me, put: ranks.putName, onName: () => answered(), onClose: () => result.calm(true) }); };
/** 처음 완주했을 때 한 번은 쿠키를 보고 나간다 */
function leave(then: () => void) {
  result.close(); if (get(K.cookie) || !settings.story || !COOKIES.length) { then(); return; }
  set(K.cookie, '1'); for (const s of COOKIES) director.saw(s.id); play(COOKIES, then);
}
const result = new Result({
  again: () => leave(() => fresh(begin, toTitle)), home: () => leave(toTitle), codex: () => openCodex(met), retry: () => verdict?.retry(), name: openName,
  board: () => openRanks('me', () => result.calm(false)),
  cookie: () => { result.close(); play(COOKIES, () => { roof(); go('result'); show(result.root, true); answered(); result.calm(true); }); }, // 장면을 넘기던 손이 보고서까지 넘기지 않게
});
document.body.append(result.root);

// ---------- 장전 연습 ----------
function startPractice(then: 'run' | 'title') {
  title.close(); run = null; prac = new Practice(); hold = null; after = then; clearFrame(); chat.clear(); world.reset(); scene.shot = null; scene.setRoom(prac.room);
  rig.reset(); go('practice');
}
let after: 'run' | 'title' = 'title';
function endPractice(skip: boolean) {
  const p = prac!; set(K.practice, '1'); hud.setPractice(null); clearFrame();
  go('pause'); if (skip) { if (after === 'run') begin(); else toTitle(); return; }
  beep.play('win'); let picked = false; const pick = (f: () => void) => () => { picked = true; f(); };
  ask('연습 끝!', [`탄창을 빼고 다시 쏠 수 있기까지 ${p.reload.toFixed(1)}초 걸렸어요.`, '익숙해지면 1.3초까지 줄어요.'], [
    { label: '승인하고 시작하기', on: pick(after === 'run' ? begin : () => fresh(begin, toTitle)), go: true }, { label: '한 번 더', on: pick(() => startPractice(after)) },
  ], () => { if (!picked) toTitle(); });
}

// ---------- 멈춤 ----------
function pause() {
  if (paused || !(mode === 'play' || mode === 'hold' || mode === 'practice')) return;
  save(); const from = mode, s = run?.snap, line = s && run ? `${run.room.name} · 스톱워치 ${fmtRecord(s.record)} · 고친 것 ${s.kills} · 되살리기 ${s.deaths}` : ''; input.clear();
  go('pause'); beep.play('back');
  const quit = (t: string, l: string[], yes: string, f: () => void) => ask(t, l, [
    { label: '돌아가기', on: () => { /* 멈춤 메뉴로 */ }, go: true }, { label: yes, on: () => { paused = null; dlg.leave(); cards.hide(); hold = null; f(); } },
  ]);
  const dlg = openPause(line, !!prac, {
    resume: () => {
      paused = null; if (from === 'hold' && hold && hold.kind !== 'ready') { go('hold'); return; }
      hold = { kind: 'ready', t: 0, min: motionOff() ? 0.3 : 0.6, auto: true, closing: 0, seen: true }; go('hold');
    },
    controls: openControls, settings: () => openSettings(settings, apply),
    restart: () => quit('처음부터 다시 할까요?', ['지금까지 한 것은 지워져요.'], '처음부터 다시', begin),
    quit: () => {
      if (prac) { paused = null; endPractice(true); return; }
      quit('타이틀로 나갈까요?', ['하던 판은 이 브라우저에 남아요. 타이틀에서 이어서 할 수 있어요.', '기록은 시작한 지 하루 동안 확인받을 수 있어요.'], '타이틀로', toTitle);
    },
  });
  paused = { from, dlg };
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); pause(); } });
addEventListener('blur', () => { input.clear(); if (!FAST) pause(); });
addEventListener('pagehide', save);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => apply(settings, 'motion'));
const small = matchMedia('(max-width: 767px)'); small.addEventListener('change', () => { if (small.matches) pause(); });
for (const c of [cv, rigCv]) c.addEventListener('webglcontextlost', pause); // 화면이 끊기면(드라이버 재시작 등) 보이지 않는 채로 돌리지 않는다

// ---------- 입력 ----------
for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, () => audio.unlock(), { capture: true });
addEventListener('keydown', e => {
  if (e.code === 'KeyM' && !e.repeat) { settings.mute = !settings.mute; apply(settings, 'mute'); chat.log(settings.mute ? '소리를 껐어요 (M)' : '소리를 켰어요 (M)'); return; }
  if (document.querySelector('dialog[open]')) return;
  if (mode === 'scene') {
    if (e.code === 'Escape') { if (!e.repeat) { beep.play('back'); stage.skip(); } return; }
    const press = e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space'); // 단추를 누른 것
    if (!e.repeat && !press) { nextLine(); e.preventDefault(); } return;
  }
  if (mode === 'title') { if (e.code.startsWith('Arrow')) title.start.focus(); return; }
  if (mode === 'result') { if (result.isOpen) result.key(e); return; }
  if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Slash') { e.preventDefault(); if (!e.repeat) pause(); return; }
  if (e.code === 'Enter' && mode === 'practice') { e.preventDefault(); if (!e.repeat) endPractice(true); return; }
  if (PREVENT.has(e.code)) e.preventDefault(); const k = input.down(e);
  // 카드: 새로 누른 키, 또는 계속 누르고 있던 걷기 키로 시작한다
  if (mode === 'hold' && hold && !hold.auto && hold.t > hold.min && (!e.repeat || (k !== null && HOLD.has(k)))) release();
});
addEventListener('keyup', e => input.up(e));
addEventListener('mousemove', e => {
  input.mouse.x = e.clientX; input.mouse.y = e.clientY; cross.style.transform = `translate(${Math.round(e.clientX)}px, ${Math.round(e.clientY)}px)`;
});
// 창 전체에서 받는다: 아래 띠 위에서 눌러도 총이 나간다 (단추 · 창 위에서는 아니다)
addEventListener('mousedown', e => {
  if ((e.target as Element | null)?.closest?.('button, dialog, input, .title, .result, .waiting')) return;
  if (mode === 'scene') { nextLine(); return; }
  if (mode === 'hold') { if (hold && !hold.auto && hold.t > hold.min) release(); return; }
  if (mode !== 'play' && mode !== 'practice') return;
  if (e.button === 2) { input.press('melee'); return; } if (e.button !== 0) return;
  input.press('fire'); rig.trigger(); audio.trigger(); cls(cross, 'fire', true); setTimeout(() => cls(cross, 'fire', false), 90); // 누르는 순간 조준점이 반응한다
});
addEventListener('contextmenu', e => { if (mode !== 'title' && mode !== 'result') e.preventDefault(); });
// 칸 이름을 누르면 그 칸의 탄창을 쥔다. 손을 누르면 쥔 탄창을 총에 꽂는다
for (const b of slotBtns) b.addEventListener('mousedown', e => {
  e.preventDefault(); if (mode === 'play' || mode === 'practice') input.press(b.dataset.slot === 'grip' ? 'insert' : `grab${b.dataset.slot}`);
});

// ---------- 루프 ----------
/** 하는 동안에도 3초마다 적어 둔다: 창 두 개나 강제 종료로 방 입구까지 되감지 못하게 */
const SAVE_TICKS = 90;
/** 고정 30틱. 화면이 느려도 실제 흐른 시간만큼 돌린다 (최대 0.25초까지 따라잡음) */
function simulate(raw: number) {
  const s = sim()!; if (stop > 0) { stop -= raw; return; }
  acc = Math.min(acc + Math.min(raw, 0.25), 0.25);
  while (acc >= TICK) {
    acc -= TICK;
    const was = s.snap, changed = s.tick(input.take(aim(s), was.meter <= 0.01)),
      ev = (s instanceof Practice ? s.events : s.runner.state.events) as string[];
    events.push(...ev); flashes.push(...s.runner.state.flashes); impacts.push(...s.runner.state.impacts);
    if (s instanceof Practice) { if (s.done) { endPractice(false); return; } }
    else {
      for (const t of newLines(was.log, s.snap.log)) if (!quiet(t)) chat.log(t);
      culprit.tick(s.snap, ev); marks.frame(s.snap, ev, TICK);
      if (s.won) { won(); return; } if (changed) { nextRoom(was); return; }
      if (ev.includes('dead') || s.runner.ticks % SAVE_TICKS === 0) save();
      if (was.dead && !s.snap.dead) {
        attempt++; clearFrame(false); scene.restart(); rig.reset(); culprit.reset(); guide.reset(); world.reset(); director.enter(s.room.room, attempt);
        hold = { kind: 'respawn', t: 0, min: 0.35, auto: true, closing: 0, seen: true }; go('hold'); return;
      }
    }
    // 맞힌 손맛: 아주 잠깐 멈춘다
    if (ev.includes('boss-down')) { stop = 0.35; return; } if (ev.includes('kill') || ev.includes('takedown')) { stop = 0.045; return; }
  }
}

let last = performance.now(), learnedAt = 0, later: UiSound[] = [];
function frame(now: number) {
  requestAnimationFrame(frame); const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  if (settings.quality === 'auto' && !document.hidden && auto.add(raw * 1000, mode === 'play' || mode === 'practice')) scene.setQuality(auto.level);
  if (mode === 'play' || mode === 'practice') simulate(raw); else if (mode === 'hold') holdFrame(Math.min(raw, 0.25));
  if (mode === 'title' || mode === 'result') { backdrop.frame(dt, now, motionOff()); if (mode === 'title') title.frame(dt, motionOff()); else result.frame(Math.min(raw, 0.25)); }
  else if (mode === 'scene') sceneFrame(dt, Math.min(raw, 0.25), now);
  else game(dt, now);
  // 소리는 어느 화면에서나 한 프레임에 한 번. 보스 카드의 소리는 그 방을 한 번 알린 뒤에 낸다
  const s = sim();
  const heard = s && { ...s.snap, events: events as SnapMsg['events'], flashes, impacts };
  audio.frame({ mode, room: s?.room ?? null, s: heard, prev: s?.prev ?? null, events, dt: raw });
  for (const k of later) audio.ui(k); later = []; events = []; flashes = []; impacts = [];
  if (import.meta.env.DEV) Object.assign(window, { __runner: s?.runner, __recorder: run?.recorder, __token: run?.token, __scene: scene, __rig: rig }); // 개발 모드에서만 (시험용)
}
function sceneFrame(dt: number, raw: number, now: number) {
  stage.frame(dt, now); view.live(stage.screen, stage.clock, now); view.frame(raw);
  // 서버를 기다리느라 멈췄다. 오래 걸리면 기록 없이 시작할 수 있다
  stuckT = stage.stuck ? stuckT + dt : 0;
  view.wait(stage.stuck ? PRO_WAIT : null, stuckT > 4 ? { label: '기록 없이 바로 시작', on: () => ticket?.giveUp() } : undefined);
}
/** 판 · 연습 · 카드 · 멈춤: 같은 화면을 그린다 */
function game(dt: number, now: number) {
  const s = sim(); if (!s) return; const frozen = mode === 'pause' || stop > 0, angle = aim(s), v: SnapMsg = { ...s.snap, events: events as SnapMsg['events'], flashes, impacts };
  if (prac && (v.prompt?.kind === 'mag' || (v.prompt?.kind === 'door' && prac.step.id !== 'door'))) v.prompt = null;
  // 틱 사이의 자리(t): 얼어 있는 동안에는 acc 가 그대로라 그 자리에 멈춰 있다가 이어진다. 카드 · 되살아남 뒤에는 틱의 처음부터 다시 센다
  const running = mode === 'play' || mode === 'practice', t = hold && hold.kind !== 'ready' ? 0 : Math.min(1, acc / TICK);
  const wall = run ? wallClock(run.snap, run.room.room, marks) : null;
  // 창밖의 전광판은 벽시계를 따라간다 (건물 안의 창은 벽시계를 믿는 전자 창문이다). 옥상에서만 진짜 시각
  if (run && wall) scene.cityClock(run.room.room === 14 ? hhmm(run.snap.record) : wall.text.split(' ')[1]);
  scene.draw(s.prev, v, t, angle, frozen ? 0 : dt, now);
  rig.update(v, angle, frozen ? 0 : dt, now, events);
  const w = cv.clientWidth, h = cv.clientHeight, info = culprit.kind ? ENEMY[culprit.kind].label : null;
  roomClock.show(run ? run.room.room : -1, wall?.text ?? '');
  rig.clock = wall?.text.split(' ').at(-1) ?? ''; // 작업대의 호출기도 건물의 시각을 믿는다
  hud.frame(v, s.room, dt, now, {
    recorded: !prac, down: deathText(s.room.room, director.offline), cause: info, bossHidden: hold?.kind === 'boss', clock: wall, restart: run ? restartPercent(run.room.room) : null,
  });
  if (hud.setPractice(prac)) beep.play('ok');
  if (mode === 'play') {
    director.frame(v, events, dt); const tip = director.takeHint(), h = guide.update(v, events, dt, s.room, settings.hints); hud.setHint(h);
    if (tip && h?.id !== 'armor' && h?.id !== 'vent') chat.log(tip); // 같은 말이 안내 줄에 떠 있으면 되풀이하지 않는다
    if (now - learnedAt > 5000) { learnedAt = now; set(K.learned, JSON.stringify(guide.done)); }
  } else hud.setHint(null);
  world.frame(v, scene, w, h, mode === 'play' ? director : null, !running); chat.frame(v, mode === 'pause' ? 0 : dt); cls(cross, 'dim', v.gun.busy > 0.15);
  slotBtns.forEach((b, i) => cls(b, 'empty', i < 4 ? !v.gun.slots[i] : !v.gun.grip)); if (import.meta.env.DEV) Object.assign(window, { __view: v });
}

beep.play = k => { if (k === 'boss') later.push(k); else audio.ui(k); }; addEventListener('resize', resize); apply(settings); resize(); toTitle();
wakeUp(); requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { __app: {
  get mode() { return mode; }, get run() { return run; }, get prac() { return prac; }, get hold() { return hold; }, get verdict() { return verdict; }, get marks() { return marks; },
  chat, director, hud, world, cards, view, stage, title, result, settings, apply, play, met, toTitle, won, guide,
} }
);
