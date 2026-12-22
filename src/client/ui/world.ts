// 방 안의 자리에 붙는 표시: E 안내 · 처음 본 적의 이름표 · 읽을거리 카드 · 화면 밖에서 겨누는 적의 화살표.
import type { SnapMsg } from '../../shared/protocol.ts';
import { ENEMY } from '../../shared/game.ts';
import type { Scene3D } from '../scene.ts';
import type { Director } from '../story/index.ts';
import { beep, cap, cls, el, show, text } from './dom.ts';
import { ICON, sprite } from './sprites.ts';

const PROMPT = { door: '문 열기', locked: '잠겨 있어요', mag: '탄창 줍기' } as const;
type Box = { x: number; y: number; w: number; h: number }; type At = (x: number, y: number) => { x: number; y: number };
const over = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const put = (e: HTMLElement, x: number, y: number) => { e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };

export class World {
  readonly root = el('div.world');
  private pText = el('span'); private prompt = el('div.prompt.hidden', cap('E'), sprite(ICON.lock), this.pText);
  private tName = el('b'); private tHint = el('span'); private tag = el('div.tag.hidden', this.tName, this.tHint); private tagId = -1;
  private rTitle = el('h3'); private rBody = el('div.rbody'); private read = el('div.read.hidden', el('div.rhead', sprite(ICON.note), this.rTitle), this.rBody);
  private readId = '';
  private arrows = Array.from({ length: 4 }, () => el('div.edge.hidden', sprite(ICON.arrow, 2)));
  constructor(parent: HTMLElement) { this.root.append(...this.arrows, this.tag, this.read, this.prompt); this.root.setAttribute('aria-hidden', 'true'); parent.append(this.root); }
  reset() { this.tagId = -1; for (const e of [this.prompt, this.tag, this.read, ...this.arrows]) show(e, false); this.readId = ''; }

  /** quiet: 카드를 보여 주는 중 (안내 · 이름표를 띄우지 않는다) */
  frame(s: SnapMsg, scene: Scene3D, w: number, h: number, dir: Director | null, quiet: boolean) {
    const at: At = (x, y) => scene.worldToScreen(x, y, w, h), head = at(s.p.x, s.p.y - (s.p.crouch ? 40 : 66)), foot = at(s.p.x, s.p.y);
    // E 로 할 수 있는 일
    const q = quiet ? null : s.prompt; show(this.prompt, !!q);
    if (q) {
      text(this.pText, q.kind === 'switch' ? (s.lights ? '불 끄기' : '불 켜기') : PROMPT[q.kind]); cls(this.prompt, 'locked', q.kind === 'locked');
      const p = q.kind === 'switch' ? at(q.x, q.y - 22) : head, half = this.prompt.offsetWidth / 2;
      put(this.prompt, Math.max(8, Math.min(w - half * 2 - 8, p.x - half)), Math.max(8, p.y - this.prompt.offsetHeight - 8));
    }
    this.names(s, dir, at, w);
    this.reading(dir, at, w, h, { x: head.x - 40, y: head.y - 14, w: 80, h: foot.y - head.y + 18 });
    // 화면 밖에서 겨누는 적
    let n = 0;
    if (!quiet) for (const e of s.enemies) if (e.aim !== null && n < this.arrows.length) {
      const c = at(e.x, e.y - ENEMY[e.kind].h * 0.6); if (c.x > -6 && c.x < w + 6) continue;
      const a = this.arrows[n++], left = c.x < 0; show(a, true); cls(a, 'left', left); cls(a, 'soon', e.wind > 0.7);
      put(a, left ? 14 : w - 14 - a.offsetWidth, Math.max(110, Math.min(h - 60, c.y - a.offsetHeight / 2)));
    }
    for (; n < this.arrows.length; n++) show(this.arrows[n], false);
  }

  /** 처음 또렷이 본 적: 이름과 한 줄을 잠깐 붙인다 (고르는 것은 이야기 쪽이 한다) */
  private names(s: SnapMsg, dir: Director | null, at: At, w: number) {
    const g = dir?.tag ?? null, e = g && s.enemies.find(q => q.id === g.id); show(this.tag, !!e); if (!g || !e) return;
    if (this.tagId !== g.id) { this.tagId = g.id; text(this.tName, g.name); text(this.tHint, g.tip); show(this.tHint, !!g.tip); beep.play('tick'); }
    const p = at(e.x, e.y - ENEMY[e.kind].h - 8), tw = this.tag.offsetWidth;
    put(this.tag, Math.max(8, Math.min(w - tw - 8, p.x - tw / 2)), Math.max(8, p.y - this.tag.offsetHeight - 8));
  }

  /** 읽을거리: 물건 가까이에, 주인공을 가리지 않는 자리를 고른다 */
  private reading(dir: Director | null, at: At, w: number, h: number, me: Box) {
    const r = dir?.reading ?? null; show(this.read, !!r); if (!r) { this.readId = ''; return; }
    const fresh = r.id !== this.readId;
    if (fresh) { this.readId = r.id; text(this.rTitle, r.title); this.rBody.replaceChildren(...r.lines.slice(0, 3).map(t => el('p', t))); beep.play('read'); }
    const p = at(r.x, r.y), cw = this.read.offsetWidth, ch = this.read.offsetHeight,
      fit = (x: number, y: number): Box => ({ x: Math.max(12, Math.min(w - cw - 12, x)), y: Math.max(120, Math.min(h - ch - 40, y)), w: cw, h: ch });
    let best = fit(p.x - cw / 2, me.y - ch - 26), cost = over(best, me) * 10;
    for (const [dx, dy] of [[0.1, -1.4], [-1.1, -1.4], [0.18, -0.6], [-1.18, -0.6]]) {
      const b = fit(p.x + cw * dx, p.y + ch * dy), c = over(b, me) * 10 + cw * 0.5 + Math.abs(b.y + ch - me.y) * 0.3; if (c < cost) { cost = c; best = b; }
    }
    put(this.read, best.x, best.y);
  }
}
