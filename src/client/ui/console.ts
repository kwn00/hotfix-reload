// 띠 가운데의 상황 콘솔: 말하는 사람의 얼굴 + 채널 글 · 시스템 줄 (최대 네 줄), 그리고 git status (남은 탄 확인).
import type { AmmoView, SnapMsg } from '../../shared/protocol.ts';
import type { ChatLine } from '../contracts.ts';
import { SPEAKERS } from '../story/index.ts';
import { beep, cls, el, show } from './dom.ts';
import { faceOf } from './sprites.ts';

const MAX = 4, FRESH = 5, GONE = 10;
interface Line { e: HTMLElement; t: number }
export const speaker = (id: string) => SPEAKERS[id] ?? (id === 'maru' ? { name: '마루', color: '#fab387' } : { name: id, color: '#a6adc8' });

export class Console {
  readonly root = el('div.console');
  private face = el('div.face'); private lines = el('div.lines'); private all: Line[] = []; private faceT = 0; private faceId = '';
  private bar = el('i.fill'); private table = el('div.ammo');
  private git = el('div.git.hidden', el('div.ghead', el('b', '$ git status'), el('div.focus', this.bar)), this.table); private gitKey = '';
  constructor(parent: HTMLElement) { this.root.append(this.face, this.lines, this.git); parent.append(this.root); this.idle(); }

  /** 주머니와 총 사이에 놓는다. 자리가 좁으면 왼쪽 위로 옮긴다 */
  layout(left: number, right: number) {
    const w = right - left, narrow = w < 320; cls(this.root, 'narrow', narrow);
    this.root.style.left = narrow ? '' : `${Math.round(left)}px`; this.root.style.width = narrow ? '' : `${Math.round(Math.min(w, 820))}px`;
  }
  clear() { this.all.forEach(l => l.e.remove()); this.all = []; this.idle(); }
  private idle() { this.faceId = ''; this.face.replaceChildren(el('i.noise')); cls(this.face, 'live', false); }

  chat(l: ChatLine) {
    const p = speaker(l.who);
    if (this.faceId !== l.who) { this.faceId = l.who; this.face.replaceChildren(faceOf(l.who, 2)); this.face.style.setProperty('--who', p.color); }
    cls(this.face, 'live', true); this.faceT = FRESH + 1.5;
    const n = el('b', p.name), e = el('div.line', n, el('span', l.text)); n.style.color = p.color;
    if (l.who === 'sys') e.classList.add(/읽은 사람 [1-9]/.test(l.text) ? 'loud' : 'sys'); // 10년 만에 누가 읽었다
    this.push(e); beep.play('chat');
  }
  log(t: string) { this.push(el('div.line.log', el('b', '>'), el('span', t))); }
  private push(e: HTMLElement) { this.lines.append(e); this.all.push({ e, t: 0 }); while (this.all.length > MAX) this.all.shift()!.e.remove(); }

  frame(s: SnapMsg | null, dt: number) {
        for (const l of this.all) { l.t += dt; cls(l.e, 'old', l.t > FRESH); }
    while (this.all.length && this.all[0].t > GONE) this.all.shift()!.e.remove();
    if (this.faceId && (this.faceT -= dt) <= 0) this.idle();
    const on = !!s && (s.checking > 0 || !!s.ammo); show(this.git, on); cls(this.root, 'checking', on); cls(this.root, 'empty', !on && !this.all.length); if (!on || !s) return;
    this.bar.style.width = `${s.ammo ? 100 : Math.floor(s.checking * 8) * 12.5}%`;
    const key = JSON.stringify(s.ammo); if (key !== this.gitKey) { this.gitKey = key; this.table.replaceChildren(...(s.ammo ? count(s.ammo) : [])); }
  }
}
/** 남은 탄: 탄 하나를 막대 하나로 그린다 */
function count(a: AmmoView) {
  const row = (name: string, v: number | null, max: number) => {
    const pips = el('span.pipsrow'); if (v !== null) for (let i = 0; i < max; i++) pips.append(el(i < v ? 'i.on' : 'i'));
    const r = el('div.arow', el('span.lab', name), v === null ? el('span.none', '없음') : pips, el('b', v === null ? '' : String(v))); return r;
  };
  return [row('약실', a.chamber, 1), row('총', a.mag, 8), row('손', a.grip, 8), el('i'), ...a.slots.map((v, i) => row(`${i + 1}번 칸`, v, 8))];
}
