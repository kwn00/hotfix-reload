// 개발용: 이야기 장면의 컷 하나를 게임 화면으로 세워 보거나, 방 하나를 처음부터 끝까지 펼쳐 본다 (게임에는 들어가지 않는다).
// /dev/stage.html?scene=prologue&i=0&t=2      scene = prologue · again · act1 · act2 · friday · weekend · clean · many · cookies · demo
//                                             i = 몇 번째 컷, t = 몇 초 뒤, bare=1 이면 글 없이, calm=1 이면 번쩍임 줄이기
// /dev/stage.html?room=3&x=10&zoom=1&lit=1    방 보기 (clock=토 03:12 면 벽시계의 글자. 방 4 · 5 · 9). x · row = 가운데에 둘 칸, zoom = 배율 (창을 넓게 열면 방 전체가 보인다)
import { Scene3D } from '../src/client/scene.ts';
import { COOKIES, ending, interlude, PROLOGUE, PROLOGUE_AGAIN, RoomClock, SPEAKERS, Stage, type RunSummary } from '../src/client/story/index.ts';
import type { Shot } from '../src/client/contracts.ts';
import { enterRoom, newGame, TILE } from '../src/shared/game.ts';
import { roomMsg, snapshot } from '../src/shared/protocol.ts';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const cv = document.getElementById('v') as HTMLCanvasElement, scene = new Scene3D(cv); scene.resize(innerWidth, innerHeight);
scene.calm = q.get('calm') === '1';
const run = (record: number, deaths: number): RunSummary => ({ record, time: record / 1000, deaths, kills: 61, splits: [], verified: true });
const SCENES: Record<string, () => Shot[]> = {
  prologue: () => PROLOGUE, again: () => PROLOGUE_AGAIN, act1: () => interlude(4, 262_000)!, act2: () => interlude(9, 541_000)!, cookies: () => COOKIES,
  // 주인공 · 적 · 효과가 모두 나오는 시험 컷
  demo: () => [{ room: 3, hero: { x: 22, walk: 60, aim: 0.05 }, foes: [{ kind: 'bug', x: 28, aim: 3.1 }, { kind: 'legacy', x: 31 }, { kind: 'drone', x: 27, row: 6 }],
    cam: { x: 25, row: 8, zoom: 1.7, to: { x: 26, row: 8, zoom: 2 } }, time: 2, fx: 'alarm', lines: [] }, {
    room: 14, hero: { x: 48 }, foes: [{ kind: 'monday', x: 55, phase: 'stand' }], cam: { x: 51, zoom: 1 }, time: 2, fx: 'flash', lines: [] }],
  friday: () => ending(run(692_400, 3)).shots, weekend: () => ending(run(912_000, 3)).shots, clean: () => ending(run(692_400, 0)).shots,
    many: () => ending(run(912_000, 12)).shots,
};
const text = document.getElementById('text')!, screen = document.getElementById('screen')!, bare = q.get('bare') === '1';
const done = (o: object = {}) => { document.title = 'ready'; Object.assign(window, { __ready: true, __scene: scene, ...o }); };
if (q.has('scene')) {
  const all: string[] = [], shots = SCENES[q.get('scene')!]();
  const stage = new Stage(scene, { line: l => { if (l?.text) all.push(`${SPEAKERS[l.who].name ? `${SPEAKERS[l.who].name}: ` : ''}${l.text}`); }, shot: () => { all.length = 0;
    }, end: () => {} });
  const from = performance.now(); stage.play(shots.slice(num('i', 0), num('i', 0) + 1)); const built = performance.now() - from;
  let now = 0; const T = num('t', 2), dt = num('dt', 0.1); while (now < T) { stage.frame(dt, (now += dt) * 1000); } stage.frame(0.001, now * 1000);
  for (let i = 1; i < (shots[num('i', 0)].lines.length || 1); i++) stage.next();
  if (q.has('after')) { stage.skip(); const s = newGame(1); enterRoom(s, 7); scene.setRoom(roomMsg(s));
    for (let i = 0; i < 12; i++) scene.draw(null, snapshot(s), 1, 0, 0.05, i * 50); text.textContent = ''; } // 장면이 끝난 뒤의 보통 방
  else if (!bare) { text.textContent = all.join('\n'); screen.textContent = stage.screen.join('\n'); }
  done({ __stage: stage, __built: built });
} else {
  const s = newGame(1), room = num('room', 0); if (room) enterRoom(s, room); if (q.has('lit')) s.lights = q.get('lit') === '1'; if (q.get('foes') !== '1') s.enemies = [];
  if (q.has('px')) { s.p.x = (num('px', 2) + 0.5) * TILE; s.p.y = (num('prow', 10) + 1) * TILE; }
  scene.setRoom(roomMsg(s));
  scene.shot = { x: (num('x', s.map.w / 2 - 0.5) + 0.5) * TILE, y: q.has('row') ? (num('row', 5) + 0.5) * TILE : undefined, zoom: num('zoom', 1), cut: true };
  if (q.has('clock')) new RoomClock(scene.scene).show(room, q.get('clock')!); // 벽시계 (방 4 · 5 · 9)
  for (let i = 0; i < 14; i++) scene.draw(null, snapshot(s), 1, 0.2, 0.05, i * 50); done();
}
