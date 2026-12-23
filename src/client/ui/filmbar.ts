// 다시 보기의 조작 막대: 누구의 몇 위 판인가 · 방 열다섯 칸 · 이 방에서 걸린 시간과 견줌 · 멈춤 · 방 옮기기 · 배속 · 나가기.
// 보이는 것과 멈춤 · 배속만 안다: 틱을 돌리고 옮기는 일은 main.ts, 되살리는 일은 playback.ts. 저장은 부르지 않는다 (견줄 내 기록은 main.ts 가 넘긴다).
import { ROOMS } from '../../shared/level.ts';
import { fmtRecord } from '../format.ts';
import type { Playback, Reel } from '../playback.ts';
import { fill } from '../story/clock.ts';
import { BOARD, FILM } from '../story/data-text.ts';
import { beep, cap, cls, el, show, text } from './dom.ts';

/** 더 빠르면 읽히지 않는다. 15분 판이 4배속으로 3분 45초다 */
export const SPEEDS = [1, 2, 4] as const;
export interface FilmActs { /** 그 틱으로 옮긴다 */ seek(tick: number): void; leave(): void; /** 소리로 읽어 준다 */ say(t: string): void }
const B = FILM.bar, R = FILM.room, S = FILM.say;

/** 방을 나갈 때마다의 기록 시간(ms). 모르는 방은 비어 있거나 null */
type Splits = readonly (number | null | undefined)[];
/** 그 방에서 걸린 시간(ms. 되살리기의 10초도 들어 있다). 모르면 null */
export function spent(s: Splits, room: number): number | null { const a = room ? s[room - 1] ?? null : 0, b = s[room] ?? null; return a === null || b === null ? null : b - a; }
const span = (ms: number) => (ms < 59_950 ? `${(ms / 1000).toFixed(1)}초` : fmtRecord(ms));
/**
 * 같은 방에서 나와 견준 말. 남의 판이면 내 가장 빠른 판이 '나'이고, 내 판이면 그 판이 '나'다 (보고서의 막 비교와 같은 쪽).
 * 내 가장 빠른 판 자체를 볼 때 · 견줄 것이 없을 때는 null
 */
export function versus(reel: Pick<Reel, 'mine' | 'record'>, splits: Splits, best: Splits, room: number): { t: string; c: '' | 'good' | 'slow' } | null {
  const top = best[ROOMS.length - 1] ?? null, a = spent(splits, room), b = spent(best, room); if (a === null || b === null || (reel.mine && top !== null && reel.record <= top)) return null;
  const d = reel.mine ? a - b : b - a, diff = span(Math.abs(d)); if (Math.abs(d) < 50) return { t: reel.mine ? R.bestSame : R.same, c: '' }; // 0.0 으로 보일 만큼 같으면 누가 빠르다고 하지 않는다
  return d < 0 ? { t: fill(reel.mine ? R.bestFast : R.fast, { diff }), c: 'good' } : { t: fill(reel.mine ? R.bestSlow : R.slow, { diff }), c: 'slow' };
}
/** 누구의 판인가 (순위는 따로). 이름이 없는 내 판은 '내 판' */
const nameOf = (r: Reel) => `${r.name ?? (r.mine ? B.mine : BOARD.main.anon)}`;

export class FilmBar {
  readonly root = el('div.film.hidden'); paused = false; speed: (typeof SPEEDS)[number] = 1;
  /** 끝까지 봤다: 멈춘 채로 있고, Space 가 '처음부터' 다 */
  ended = false;
  private who = el('span.fwho'); private me = el('i.tagme', BOARD.main.me); private rec = el('span'); private room = el('span.froom'); private track = el('div.ftrack'); private time = el('span'); private diff = el('b');
  private f: Playback | null = null; private best: Splits = []; private segs: { b: HTMLButtonElement; fill: HTMLElement; w: string }[] = [];
  /** 가리킨 칸(마우스를 움직여 올렸거나 초점이 간 칸): 누르기 전에 그 방의 이름과 시간을 보여 준다 */
  private peek = -1; private shown = '';
  /** 가리킨 것으로 치지 않는 칸: 방금 누른 칸(이제는 지금 보는 방을 말해야 한다). 마우스가 나갔다 들어오면 풀린다 */
  private mute = -1;
  private play = this.make(['Space'], B.pause, [() => this.toggle()]); private fast = this.make(['↓', '↑'], '', [() => this.faster(-1), () => this.faster(1)], [S.slower, S.faster]);

  constructor(parent: HTMLElement, private on: FilmActs) {
    const hop = this.make(['←', '→'], B.hop, [() => this.hop(-1), () => this.hop(1)], [S.prev, S.next]), leave = this.make(['Esc'], B.leave, [() => on.leave()]); leave.classList.add('fout');
    this.root.append(el('div.fhead', el('span.lab', B.title), this.who, this.me, this.rec, this.room), this.track, el('p.fcmp', this.time, this.diff), el('div.fkeys', this.play, hop, this.fast), leave);
    this.root.tabIndex = -1; this.root.setAttribute('role', 'group'); this.root.setAttribute('aria-label', B.title); parent.append(this.root);
  }
  /** 키 하나에 할 일 하나면 글까지 한 단추, 둘이면 키마다 한 단추. 마우스로 눌러도 초점이 옮겨 가지 않는다: 그다음의 Space 는 언제나 멈춤이다 */
  private make(keys: string[], label: string, on: (() => void)[], names?: readonly string[]): HTMLElement {
    const press = (b: HTMLButtonElement, f: () => void) => { b.type = 'button'; b.addEventListener('mousedown', e => e.preventDefault()); b.addEventListener('click', f); return b; };
    if (!names) return press(el('button.fk', cap(keys[0]), el('span', label)), on[0]);
    return el('div.fk', ...keys.map((k, i) => { const b = press(el('button', cap(k)), on[i]); b.setAttribute('aria-label', names[i]); return b; }), el('span', label));
  }

  /** best = 내 가장 빠른 판의 방마다의 기록 시간 (없으면 빈 것) */
  open(f: Playback, best: Splits) {
    this.f = f; this.best = best; this.paused = this.ended = false; this.speed = 1; this.peek = this.mute = -1; this.shown = ''; const r = f.reel, name = nameOf(r);
    this.who.replaceChildren(...(r.place === null ? [] : [el('b', fill(B.place, { place: r.place })), ' ']), el(r.name === null && !r.mine ? 'span.anon' : 'b', name), ...(r.dup ? [el('span.dup', `(${r.dup})`)] : [])); show(this.me, r.mine && r.name !== null);
    text(this.rec, fmtRecord(r.record));
    this.segs = f.starts.map((from, i) => {
      const len = (f.starts[i + 1] ?? f.end) - from, fillEl = el('i'), b = el('button.fseg', fillEl); b.type = 'button'; b.style.flexGrow = String(len); b.setAttribute('aria-label', fill(S.from, { room: ROOMS[i].name }));
      for (const d of f.falls) if (d >= from && d < from + len) { const m = el('u'); m.style.left = `${(d - from) / len * 100}%`; b.append(m); } // 쓰러진 자리. 쏜 자리는 찍지 않는다
      b.addEventListener('mousedown', e => e.preventDefault());
      // 순위 창의 [다시 보기]를 두 번 누른 손이 그 자리에 뜬 칸까지 누르지 않게 (마지막 방부터 틀게 된다)
      b.addEventListener('click', e => { if (e.detail > 1) return; this.peek = -1; this.mute = i; this.go(from); });
      // 막대가 뜬 자리에 마우스가 그대로 있던 것은 가리킨 것이 아니다: 정말 움직였을 때만
      b.addEventListener('mousemove', e => { if ((e.movementX || e.movementY) && this.mute !== i) this.peek = i; }); b.addEventListener('focus', () => { if (this.mute !== i) this.peek = i; });
      for (const k of ['mouseleave', 'blur'] as const) b.addEventListener(k, () => { this.peek = this.mute = -1; });
      return { b, fill: fillEl, w: '' };
    });
    this.track.replaceChildren(...this.segs.map(s => s.b)); show(this.root, true); this.label(); this.frame();
    this.on.say(fill(S.open, { who: `${r.place === null ? '' : `${fill(B.place, { place: r.place })} `}${name}`, record: fmtRecord(r.record) }));
  }
  close() { this.f = null; show(this.root, false); }
  /** 띠 가운데(콘솔 · 장전 연습과 같은 자리). 글이 다 들어갈 자리가 없으면 맨 위로 옮긴다. dot = 점 하나의 크기(px). 돌려주는 값 = 위에서 차지한 높이(px): 방은 그 아래에 그린다 */
  layout(l: number, r: number, dot: number): number {
    const e = this.root, top = r - l < 256 * dot; cls(e, 'top', top); e.style.left = top ? '' : `${Math.round(l)}px`; e.style.width = top ? '' : `${Math.round(Math.min(320 * dot, r - l))}px`; return top ? e.offsetHeight + 6 * dot : 0;
  }

  /** 밖에서 멈춘다 (탭을 떠남 · 창이 좁아짐 · 화면이 끊김) */
  pause() { if (!this.paused) { this.paused = true; this.label(); } }
  /** 끝까지 봤다 */
  end() { if (this.ended) return; this.ended = this.paused = true; this.label(); this.on.say(S.end); }
  toggle() { if (this.ended) { this.go(0); return; } this.paused = !this.paused; beep.play('tick'); this.label(); }
  faster(d: 1 | -1) { const v = SPEEDS[SPEEDS.indexOf(this.speed) + d]; if (!v) return; this.speed = v; beep.play('tick'); this.label(); }
  hop(d: 1 | -1) { if (this.f) { this.peek = -1; this.go(this.f.hop(d, this.speed)); } }
  /** 끝까지 본 뒤에 옮기면 거기서부터 다시 튼다. 멈춰 두고 옮기면 멈춘 채로 */
  private go(t: number) {
    const f = this.f; if (!f || t === (f.goal ?? f.at)) return; if (this.ended) { this.ended = this.paused = false; this.label(); } beep.play('tick'); this.on.seek(t);
  }
  private label() {
    text(this.play.lastElementChild as HTMLElement, this.ended ? B.again : this.paused ? B.play : B.pause); text(this.fast.lastElementChild as HTMLElement, fill(B.speed, { n: this.speed })); cls(this.root, 'paused', this.paused);
  }

  /** 매 프레임: 어디까지 봤는가 · 지금 방(또는 가리킨 칸)의 이름과 시간 */
  frame() {
    const f = this.f; if (!f) return; const t = f.goal ?? f.at, now = f.roomAt(t), at = this.peek >= 0 ? this.peek : now;
    this.segs.forEach((s, i) => {
      const from = f.starts[i], len = (f.starts[i + 1] ?? f.end) - from, w = `${(Math.max(0, Math.min(1, (t - from) / len)) * 100).toFixed(1)}%`; if (w !== s.w) s.fill.style.width = s.w = w;
      cls(s.b, 'now', i === now);
    });
    const key = `${at}|${at === now}`; if (key === this.shown) return; this.shown = key;
    text(this.room, fill(B.room, { room: ROOMS[at].name, n: at + 1, all: ROOMS.length })); cls(this.root, 'peek', at !== now);
    const ms = spent(f.splits, at), v = versus(f.reel, f.splits, this.best, at); text(this.time, ms === null ? '' : fill(R.time, { time: span(ms) })); text(this.diff, v?.t ?? ''); this.diff.className = v?.c ?? '';
  }

  /** 다시 보기에서 눌린 키 (main.ts 가 넘겨 준다). 막대의 단추에 초점이 있으면 Space · Enter 는 그 단추가 받는다 */
  key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; const c = e.code, at = document.activeElement;
    if ((c === 'Space' || c === 'Enter' || c === 'NumpadEnter') && at instanceof HTMLButtonElement && this.root.contains(at)) { if (e.repeat && c !== 'Space') e.preventDefault(); return; }
    const act = c === 'Space' ? () => this.toggle() : c === 'ArrowLeft' ? () => this.hop(-1) : c === 'ArrowRight' ? () => this.hop(1) : c === 'ArrowUp' ? () => this.faster(1) : c === 'ArrowDown' ? () => this.faster(-1)
      : c === 'Escape' ? () => this.on.leave() : null; if (!act) return;
    e.preventDefault(); if (!e.repeat) act();
  }
}
