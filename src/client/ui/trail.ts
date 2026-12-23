// 이름 없이 세기: 판마다 어디까지 갔는지 보낸다 (정한 것과 까닭은 docs/design/trail-0.9.md). 게임은 이것을 기다리지 않고, 닿지 않아도 아무 말 하지 않는다.
// 자국 하나에 그 판의 처음부터 지금까지가 모두 들어 있다: 잃어버려도 다음 것이 메우고, 여러 번 · 뒤바뀌어 닿아도 한 판이다.
// 보내는 것을 하나라도 늘리면 창의 글(story/data-text.ts 의 COUNT) · 문서 · README · 새 소식을 함께 고친다. 남은 탄 · 쏜 수 · 시드 · 토큰 · 열쇠 · 이름은 넣지 않는다
import { TICK } from '../../shared/game.ts';
import { APP_VERSION } from '../../shared/releases.ts';
import { REPLAY_VERSION } from '../../shared/replay.ts';
import { AT, readTrail, type Open, type Trail } from '../../shared/trail.ts';
import type { Mark, RoomCount, SavedRun, Session } from '../session.ts';
import { alive } from './net.ts';
import { best, get, getJson, K, PENDING_LIMIT, set } from './store.ts';

const nav = (globalThis.navigator ?? {}) as Partial<Navigator> & { globalPrivacyControl?: boolean };
/** 추적 거부(Global Privacy Control · Do Not Track)를 켠 브라우저는 게임 설정으로 덮어 켤 수 없다 */
const refused = () => nav.globalPrivacyControl === true || nav.doNotTrack === '1';
/** 저장이 막힌 브라우저는 끈 것을 기억하지 못하므로 세지 않는다 (한 번만 적어 본다) */
let works: boolean | null = null; const keeps = () => works ??= set(K.next + '-try', 'off') && set(K.next + '-try', null);
/** 껐는데 적지 못했다: 이 화면에서라도 세지 않는다 */
let hush = false;
/** hr-count: 없음 = 아직 말하지 않음 · on = 첫 방에서 말했거나 다시 켬 · off = 끔. 설정(hr-settings)에 두지 않는다: '처음 값으로' 와 깨진 설정이 꺼 둔 것을 말없이 켠다 */
export type Counting = 'on' | 'off' | 'refused' | 'blocked';
export const counting = (): Counting => (refused() ? 'refused' : !keeps() ? 'blocked' : hush || get(K.count) === 'off' ? 'off' : 'on');

const hears: (() => void)[] = [];
/** 켜거나 끈 것이 바뀌면 부른다 (다른 탭에서 바꾼 것도) */
export const onCount = (f: () => void) => { hears.push(f); };
/** 끄면 보내던 것도 기다리던 것도 그만두고, 하던 판과 다음 판의 번호를 지운다: 다시 켜도 그 판은 세지 않는다 */
function changed() {
  if (counting() !== 'on') { flying.forEach(c => c.abort()); last = null; owed = false; set(K.next, null); set(K.wonTrail, null); const r = getJson<SavedRun | null>(K.run, null, x => !!(x as SavedRun | null)?.count); if (r) set(K.run, JSON.stringify({ ...r, count: undefined })); }
  for (const f of hears) f();
}
export function setCounting(on: boolean) { hush = !set(K.count, on ? 'on' : 'off') && !on; changed(); }
globalThis.addEventListener?.('storage', e => { if (e.key === K.count) changed(); }); // 시험(node)에는 없다
/** 처음 세는 판의 첫 방에서 한 번만 말한다: 지금이 그때인가 */
export const firstCount = (s: Session) => !!s.mark && get(K.count) === null && set(K.count, 'on');

// ---------- 판의 번호 ----------
const ID = /^[\w-]{16}$/;
/** 판마다 새로 뽑는다 (96비트). 판 토큰 · 순위의 열쇠로 만들지 않아 번호로는 완주 기록과 이어지지 않는다 */
const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g, '-').replace(/\//g, '_');
/** 이 브라우저가 첫 방에 든 적이 있는가. 세기 전에 한 판과 꺼 둔 동안의 판은 게임이 남긴 것(본 카드 · 배운 것 · 하던 판 · 완주)으로 안다 */
export const played = () => !!best() || [K.played, K.learned, K.codex, K.oldScore, K.run, K.cleared].some(k => get(k) !== null) || getJson<string[]>(K.cards, [], Array.isArray).length > 0;
/** 적어 둔 다음 판의 번호. 규칙이 바뀌었으면 버린다: 새 규칙의 판이 옛 규칙의 줄에 세어지지 않게 */
const nextId = () => { const [v, id] = (get(K.next) ?? '').split('.'); return Number(v) === REPLAY_VERSION && ID.test(id ?? '') ? id : null; };
/** 이제 시작할 판의 번호. 첫 방에 들지 않은 번호가 있으면 이어 쓴다: 시작을 여러 번 누르거나 첫 장면에서 새로고침해도 한 판이다. 세지 않으면 null */
export function newMark(): Mark | null {
  if (counting() !== 'on') return null; let id = nextId();
  try { if (!id) { id = newId(); if (!set(K.next, `${REPLAY_VERSION}.${id}`)) return null; } return { id, first: !played() }; } catch { return null; }
}

// ---------- 보내기 ----------
/** 게임을 연 화면을 날마다의 합에 더해도 되는가 (판과 따로. 번호가 없다) */
export const opened = (kind: Open): Open | undefined => (counting() === 'on' && !nav.webdriver ? kind : undefined);
const trail = ({ id, first }: Mark, rec: boolean, at: number, ticks: number, rooms: readonly RoomCount[] = []): Trail =>
  ({ id, v: REPLAY_VERSION, app: APP_VERSION, first, rec, at, ticks, rooms: rooms.map(([t, falls, picks]) => [Math.round(t * TICK), falls, picks]) });
/** 첫 방 앞의 자리: 시작을 누름(AT.pressed) · 연습(AT.practice) · 첫 장면과 서버 기다림(AT.intro) */
export function stepped(at: number) { const m = newMark(); if (m) leave(trail(m, false, at, 0)); }
/** 하는 판의 지금까지: 방에 들어설 때 · 쓰러질 때 · 멈출 때 · 끝까지 깼을 때 · 페이지가 없어질 때(leaving) */
export function trace(s: Session, leaving = false) {
  const m = s.mark, room = s.rooms.length - 1; if (counting() !== 'on') return;
  if (get(K.played) === null) set(K.played, '1'); if (!m) return;
  if (nextId() === m.id) set(K.next, null); // 첫 방에 들었다: 다음 판은 새 번호를 뽑는다
  // 켜 둔 창에서 하루를 넘겨 깬 판은 토큰이 있어도 저장되지 않는다: '사라진 완주'(올리기의 고장)로 세지 않게
  leave(trail(m, s.token !== null && Date.now() - s.startedAt < PENDING_LIMIT, s.won ? AT.won : room, s.runner.ticks, s.rooms), leaving);
}
/** 타이틀에서: 닿지 않은 것과 하던 판(떠나며 보낸 것은 잃기 쉽다)을 한 번 더. 끝까지 깬 자국은 메워 줄 다음 것이 없어 닿을 때까지 적어 둔 것을 먼저 */
export function resend(v: SavedRun | null) {
  const w = counting() === 'on' ? readTrail(getJson<unknown>(K.wonTrail, null, x => !!x)) : null; if (w) leave(w); else set(K.wonTrail, null);
  if (v?.count) leave(trail(v.count, v.token !== null, v.count.rooms.length - 1, v.log.ticks, v.count.rooms)); else push();
}
/** 페이지를 떠난다: 차례를 기다리던 것을 두고 가지 않는다 */
export const flush = () => push(true);

/** 마지막으로 보내려 한 것 · 그것이 아직 나가지 못했는가 · 날아가는 것들 · 우리 서버가 모르는 주소라고 했는가(0.8 로 되돌림) */
let last: Trail | null = null, owed = false, gone = false; const flying = new Set<AbortController>();
/** 한 번에 하나만 날린다: 서버가 자고 있거나 그물이 멎어도 완주를 올리는 앞에 줄이 쌓이지 않게. 그사이에는 가장 새것 하나만 기다린다 */
function leave(t: Trail, leaving = false) {
  if (last && last.id !== t.id) push(true); // 새 판이 앞 판의 마지막 것을 밀어내지 않게 (처음부터 다시 · 닿지 않은 완주)
  if (last?.id !== t.id || t.at > last.at || (t.at === last.at && t.ticks > last.ticks)) { last = t; owed = true; if (t.at === AT.won) set(K.wonTrail, JSON.stringify(t)); } push(leaving);
}
function push(leaving = false) {
  if (!last || !owed || gone || nav.webdriver || counting() !== 'on' || (flying.size && !leaving)) return; // 떠날 때는 다음이 없으니 바로 보낸다. 자동으로 움직이는 브라우저는 세지 않는다
  const t = last, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 75_000); owed = false; flying.add(ctl);
  // keepalive: 페이지가 없어져도 보내던 것을 마친다. 토큰 · 열쇠의 머리글은 붙이지 않는다. 닿았다고 보는 것은 204 와, 다시 보내도 같을 우리 서버의 거절(JSON 인 4xx)뿐이다: 바쁘거나 닿지 않았거나 앞단이 대신 답한 것은 다음에 다시 보낸다
  const done = (ok: boolean) => { clearTimeout(timer); flying.delete(ctl); if (ok && t.at === AT.won && getJson<Trail | null>(K.wonTrail, null, x => !!x)?.id === t.id) set(K.wonTrail, null); if (last === t) owed ||= !ok; else push(); };
  fetch('/api/run/trail', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t), signal: ctl.signal })
    .then(r => {
      const c = r.status, ours = (r.headers.get('content-type') ?? '').includes('json'); if (c === 204) alive(); if (c === 404 && ours) gone = true;
      done(c === 204 || (ours && c >= 400 && c < 500 && c !== 404 && c !== 408 && c !== 429));
    }, () => done(false));
}
