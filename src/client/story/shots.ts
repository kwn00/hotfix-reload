// 이야기 장면의 무대: 컷마다 어느 방(또는 그림판)에 누구를 세우고 카메라를 어디에 두는지. 글은 data-panels.ts 에 있다.
import type { Shot } from '../contracts.ts';
import { fill, jumpText, rewindText, valuesOf } from './clock.ts';
import { PANELS } from './data-panels.ts';
import { endingOf, type RunSummary } from './report.ts';
import { lineOf } from './text.ts';

type Look = Omit<Shot, 'id' | 'lines' | 'screen'>;
/** 그림판 컷의 카메라: 그림판의 가운데 (dx 는 타일. 가장자리에서 가장자리로 천천히 민다) */
const still = (dx = 0, to = 0, zoom = 2, zoomTo = zoom): Look['cam'] => ({
  x: 10 + dx, row: 8.5, zoom, ...(dx !== to || zoom !== zoomTo ? { to: { x: 10 + to, row: 8.5, zoom: zoomTo } } : {}) });
/** 그림판의 점 자리(가운데 0) → 타일 */
const at = (dots: number) => 10 + dots / 24;

const WATCH: Look = { room: 0, set: 'watch', cam: still(0, 0.5, 2, 2.25), time: 3.2 };
const TOWER: Look = { room: 0, set: 'tower', cam: still(), time: 3.6, fx: 'rewind' };
const TOGETHER: Look = { room: 8, lights: true, set: 'liftopen', cam: { x: 29.4, row: 8.3, zoom: 1.9, to: { x: 29.7, row: 8.5, zoom: 2.2 } }, time: 4,
  cast: [{ id: 'han', x: 26.6, pose: 'mug' }, { id: 'sin', x: 28.4 }, { id: 'narae', x: 31, face: -1, pose: 'laptop' }] };

const LOOK: Record<string, Look> = {
  // ---------- 프롤로그 ----------
  'pro.1': { room: 2, lights: false, before: true, cam: { x: 19.6, row: 7.9, zoom: 2, to: { x: 19.5, row: 8.1, zoom: 2.8 } }, time: 4.5,
    cast: [{ id: 'sin', x: 19.45, row: 9.05, pose: 'chair' }] },
  'pro.2': { room: 2, lights: false, before: true, cam: { x: 19.5, row: 8, zoom: 3, to: { x: 19.5, row: 7.9, zoom: 3.6 } }, time: 4,
    cast: [{ id: 'sin', x: 19.45, row: 9.05, pose: 'chair' }] },
  'pro.3': { room: 0, cam: { x: 13, row: 8.4, zoom: 2.1, to: { x: 20.4, row: 8.4, zoom: 2.2 } }, time: 5, cast: [{ id: 'sin', x: 19.6 }] },
  'pro.4': { room: 0, cam: { x: 20.6, row: 8.4, zoom: 2.4, to: { x: 21, row: 8.5, zoom: 3 } }, time: 3.5, cast: [{ id: 'sin', x: 19.6, pose: 'phone' }] },
  'pro.5': { room: 0, cam: { x: 20.4, row: 8.2, zoom: 1.9 }, time: 3.5, fx: 'blackout', cast: [{ id: 'sin', x: 19.6, face: -1 }] },
  'pro.6': { room: 0, set: 'glass', cam: still(0, 0, 2, 2.3), time: 4 },
  'pro.7': WATCH, 'pro.again': WATCH,
  // ---------- 막 사이 ----------
  'act1.end.1': { room: 4, cam: { x: 46.6, row: 6.2, zoom: 1.2, to: { x: 46.6, row: 6.7, zoom: 1.42 } }, time: 4.5, cast: [{ id: 'sin', x: 43.4, row: 9.3, pose: 'back' }] },
  'act1.end.2': { room: 4, cam: { x: 35.4, row: 4, zoom: 1.9, to: { x: 35.4, row: 3, zoom: 3 } }, time: 2.6, fx: 'clock' },
  'act1.end.3': { room: 11, lights: false, cam: { x: 12, row: 8.4, zoom: 2.1, to: { x: 12.1, row: 8.9, zoom: 2.9 } }, time: 4.5, cast: [{ id: 'sin', x: 12, pose: 'phone' }] },
  'act2.end.1': { room: 9, lights: false, cam: { x: 46.5, row: 5, zoom: 1.6, to: { x: 45.4, row: 3.4, zoom: 2.8 } }, time: 2.6, fx: 'clock' },
  'act2.end.2': { room: 0, set: 'pane', cam: still(0, 0, 2.2, 1.95), time: 4.5, cast: [{ id: 'sin', x: at(-14), pose: 'back' }] },
  'act2.end.3': { room: 0, set: 'lift', cam: still(0.3, 0.3, 2, 2.3), time: 4, cast: [{ id: 'narae', x: at(-16), pose: 'floor' }] },
  // ---------- 결말 ----------
  'end.1': { room: 0, set: 'booth', cam: still(-0.6, 0, 2.1), time: 4, cast: [{ id: 'sin', x: at(-86) }, { id: 'han', x: at(-44), pose: 'sitmug', face: -1 }] },
  'end.2': { room: 0, set: 'booth', cam: still(0.2, 0.5, 2.2, 2.6), time: 4, cast: [{ id: 'sin', x: at(-6), pose: 'point' }, { id: 'han', x: at(-34), pose: 'mug' }] },
  'end.3': { room: 0, set: 'boothgo', cam: still(1, 1.1, 2.3, 2.8), time: 3.4,
    cast: [{ id: 'han', x: at(-14), pose: 'press' }, { id: 'sin', x: at(82), pose: 'press', face: -1 }] },
  'end.4.friday': TOWER, 'end.4.weekend': TOWER, 'end.5.clean': TOGETHER, 'end.5.saved': TOGETHER, 'end.5.many': TOGETHER,
  'end.6': { room: 0, set: 'desk', cam: still(0, 0, 1.95, 2.1), time: 5 },
  // ---------- 쿠키 ----------
  'cookie.1': { room: 0, set: 'morning', cam: still(0.8, 0, 2), time: 6, cast: [{ id: 'monday', x: at(-8), row: 9.17, pose: 'ledge' }] },
  'cookie.2': { room: 0, set: 'deskday', cam: still(0.8, 1.2, 2, 2.2), time: 4 },
  'cookie.3': { room: 0, set: 'cellar', cam: still(0, 0.2, 1.95, 2.5), time: 5 },
};
/** 컷 하나: 무대 + 글 (값이 있으면 {중괄호}를 채운다) */
function shot(id: string, v: Record<string, string | number> = {}, more: Partial<Shot> = {}): Shot {
  const p = PANELS[id], screen = p.screen.map(l => fill(l, v));
  return { ...LOOK[id], id, lines: p.lines.map(l => lineOf(fill(l, v))), ...(screen.length ? { screen } : {}), ...more };
}

export const PROLOGUE: Shot[] = [1, 2, 3, 4, 5, 6, 7].map(n => shot(`pro.${n}`));
/** 한 번 끝까지 깬 브라우저에서 PROLOGUE 대신 보이는 한 장 */
export const PROLOGUE_AGAIN: Shot[] = [shot('pro.again')];
/** 그 방(번호)을 깨고 나갈 때의 장면 (없으면 null). record = 그때의 기록 시간(ms): 장면 속 스톱워치와 벽시계가 쓴다. act2At = 2막에 들어선 때 (모르면 벽시계는 03:12 부터 돈다) */
export function interlude(room: number, record = 0, act2At = record): Shot[] | null {
  if (room !== 4 && room !== 9) return null;
  const v = valuesOf(record), clock = (k: number) => jumpText(room, record, k, act2At);
  return room === 4 ? [shot('act1.end.1', v), shot('act1.end.2', v, { clock }), shot('act1.end.3', v)] : [shot('act2.end.1', v, { clock }), shot('act2.end.2', v),
    shot('act2.end.3', v)];
}
/** 결말의 여섯 장 (판의 기록에 따라 4 · 5장이 달라진다). id 예: 'friday.clean' */
export function ending(r: RunSummary): { id: string; shots: Shot[] } {
  const { when, how } = endingOf(r), v = valuesOf(r.record, { deaths: r.deaths, kills: r.kills });
  return { id: `${when}.${how}`, shots: [shot('end.1', v), shot('end.2', v), shot('end.3', v), shot(`end.4.${when}`, v, { clock: k => rewindText(r.record, k) }),
    shot(`end.5.${how}`, v), shot('end.6', v)] };
}
export const COOKIES: Shot[] = [1, 2, 3].map(n => shot(`cookie.${n}`));
